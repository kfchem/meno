//! Every connection Meno makes, seen, logged and answerable for.
//!
//! The web view makes none: its content security policy keeps it to the app
//! itself. What does reach the network - uv downloading Python and packages,
//! Python code run in the console - is started by the app as a child
//! process, and is pointed at a proxy the app runs on the loopback address.
//! The proxy lets a connection through only for a task the app began (the
//! task's token rides in the proxy credentials), only for a purpose the user
//! has allowed, only to a host the task's consent named, and not at all in
//! offline mode; it records each one - where to, for what, how much, how it
//! ended - in the app's data folder, and tells the window as it goes. Where
//! the computer's own settings name a proxy, the connection is opened by it
//! (sysproxy.rs).

use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

/// The most hosts a task's consent may name.
const MOST_HOSTS: usize = 64;

/// How long an idle connection is kept open.
const IDLE: Duration = Duration::from_secs(120);

/// How long a connection on a task begun at rest may be quiet, with no
/// request of its worker's waiting, before it lets go of its run
/// (`Holding::let_go`). Kept open for reuse after an answer, it would
/// otherwise hold the run - its notice pulsing as under way - with nothing
/// moving, till the server closes it or `IDLE` passes. Two seconds: four
/// of the proxy's half-second reports to the window (`pipe`), so the last
/// bytes of a reply that trail its answer stay in its run, and short
/// beside the while a finished notice lingers (NetworkToasts.tsx
/// `LINGER_MS`, 6 s), so the notice goes much as it would had the
/// connection closed. Bytes on it again begin a run of their own.
const QUIET: Duration = Duration::from_secs(2);

/// How long a few bytes from the host that come on a connection let go of
/// (`Holding::let_go`) - no more than `CLOSING_MOST` - are held back to see
/// whether its end follows them: a server closing a connection kept open
/// says a few bytes as it does (an encrypted connection's notice that it
/// closes) and closes. Its end following, nothing is passed on: the
/// worker's side is simply closed, as a server's end closes it, and the
/// closing is on the record as its own closed line, its bytes counted, no
/// notice begun for it (`pipe`). Otherwise they go as any bytes do
/// (`Holding::moved`).
const CLOSING: Duration = Duration::from_millis(250);

/// How often a connection being opened looks whether it may still go, while it waits for an answer (`step`): what it
/// waits for is given up then. Nothing goes out meanwhile: each step looks for itself before it begins.
const LOOK: Duration = Duration::from_millis(50);

/// The most a closing may say (`CLOSING`): a closing notice is tens of
/// bytes; more is no closing, and goes as any bytes do.
const CLOSING_MOST: usize = 256;

/// How the window is told of a task or a connection: an event and its payload.
type Tell = Box<dyn Fn(&str, serde_json::Value) + Send + Sync>;

/// The network as Meno sees it: managed by the app, shared with the proxy.
#[derive(Default, Clone)]
pub struct Net(Arc<Inner>);

#[derive(Default)]
struct Inner {
    offline: AtomicBool,
    granted: Mutex<HashSet<String>>,
    /// Tasks under way, by token.
    tasks: Mutex<HashMap<String, Task>>,
    /// Tasks at rest, by token: a worker's that nothing holds under way
    /// (`Spell`) - its last spell ended, as the window was told, its way
    /// out still standing for when it is asked again, or reaches out.
    resting: Mutex<HashMap<String, Task>>,
    /// The spells of the tasks begun at rest (`begin_resting`), by token -
    /// those alone. Locks, where more than one is held: `tasks`, then
    /// `resting`, then this.
    spells: Mutex<HashMap<String, Spell>>,
    /// `QUIET`, in milliseconds, where a test sets a shorter while (0: `QUIET`).
    quiet_ms: AtomicU64,
    /// Counted up each time a yes is withdrawn (`revoke`), and each time a
    /// task begun at rest ends (`end`): a connection looks at its purpose's
    /// yes, or at its task, again only when one has moved (`Holding::moved`).
    withdrawn: AtomicU64,
    ends: AtomicU64,
    /// Recent connections, newest last.
    recent: Mutex<Vec<Connection>>,
    port: OnceLock<u16>,
    /// What this computer's settings say of a proxy, where a test sets it (none: as they are, `sysproxy::Rules::read`).
    rules: OnceLock<crate::sysproxy::Rules>,
    /// Tells the window: set when the app starts. Kept apart from the app
    /// itself so that nothing here that the tests reach draws in the
    /// window's code - a test binary on Windows cannot load what that needs.
    tell: OnceLock<Tell>,
    log: OnceLock<PathBuf>,
    /// One writer at a time, so that entries from connections ending
    /// together do not run into one another.
    log_lock: Mutex<()>,
    next: AtomicU64,
    /// What a test has in this computer's place.
    #[cfg(test)]
    stand: Stand,
}

/// What a test has in this computer's place: the names it looks up - no name but these is looked up in a test, whatever
/// it does, so none leaves this computer - and whether its settings, or a name, are waited for.
#[cfg(test)]
#[derive(Default)]
struct Stand {
    names: Mutex<HashMap<String, Vec<std::net::IpAddr>>>,
    slow_rules: AtomicBool,
    slow_names: AtomicBool,
    /// How often one of them has been.
    waited: AtomicU64,
    /// How many names have been looked up.
    looked_up: AtomicU64,
    /// The most a step may take, in milliseconds, where it is not to be waited for (0: as it is).
    most_ms: AtomicU64,
}

#[cfg(test)]
impl Stand {
    /// Waits for as long as `slow` is set.
    async fn wait(&self, slow: &AtomicBool) {
        if slow.load(Ordering::SeqCst) {
            self.waited.fetch_add(1, Ordering::SeqCst);
        }
        while slow.load(Ordering::SeqCst) {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    }
}

/// Something the app does that may need the network.
#[derive(Clone, Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    /// What it is for, as consent is given: "python-env:plugin-rdkit".
    pub purpose: String,
    /// What it is, in words: "Setting up RDKit".
    pub label: String,
    /// The hosts it may reach: those its consent named, each exact
    /// (`pypi.org`) or a leading dot for any host under one (`.hf.co`) -
    /// always some: no purpose goes out without asking, to any host.
    pub hosts: Option<Vec<String>>,
    pub started: u64,
    pub ended: Option<u64>,
    /// "done" or "failed" once ended.
    pub outcome: Option<String>,
    /// Why it failed, where it said: "model.bin stopped after 422.0 MB of 1134.3 MB (the server ended it early)".
    pub reason: Option<String>,
    /// Where the chemist stopped it - Meno set to work offline ("offline"), or
    /// its yes withdrawn ("withdrawn") while it was under way: it ends
    /// "done", its reason saying what stopped it, its notice going as a
    /// finished one's does (NetworkToasts.tsx); the connection cut is on the
    /// record as refused all the same. Or what it was asked taken back
    /// ("person": Stop, Escape, another name typed): it ends "done" too, its
    /// notice going at once, and its connection is on the record as stopped,
    /// not refused.
    pub stopped: Option<String>,
}

/// One connection, or one refused.
#[derive(Clone, Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Connection {
    pub id: u64,
    pub task_id: Option<String>,
    pub purpose: Option<String>,
    pub label: Option<String>,
    pub host: String,
    pub port: u16,
    /// The proxy of this computer's settings it goes by, `host:port`; none, straight there.
    pub via: Option<String>,
    pub started: u64,
    pub ended: Option<u64>,
    /// Bytes to the host, and from it.
    pub sent: u64,
    pub received: u64,
    /// "open", "done", "failed" or "blocked".
    pub outcome: String,
    /// Why it was blocked, or how it ended (`Ended`): "the server closed it", "nothing came either way for 120 s".
    pub reason: Option<String>,
    /// Cut as the chemist stopped its task ("offline", "withdrawn", "person": `Task::stopped`).
    pub stopped: Option<String>,
}

/// What the person took back, by its kind and in the record's words (`Net::take_back`).
const TAKEN_BACK: (&str, &str) = ("person", "stopped by you");

/// Why nothing more goes for a task that is over.
const TASK_ENDED: &str = "its task had ended";

/// What the chemist stopped, by its kind and in words (`Task::stopped`).
type Stop = (&'static str, &'static str);

/// Why a connection is not made, or given up as it was being made (`Net::refused`).
#[derive(Clone, Copy, Debug, PartialEq)]
struct Refusal {
    /// What the proxy answers.
    status: &'static str,
    /// In words, for the record.
    why: &'static str,
    /// Where it is the chemist's own doing.
    stop: Option<Stop>,
}

/// Why a connection did not open.
#[derive(Debug, PartialEq)]
enum NotOpened {
    /// It may not go, or no longer.
    Refused(Refusal),
    /// It could not be made, in words.
    Failed(String),
}

impl NotOpened {
    /// A failure in the words `why` puts it; a refusal keeps its own.
    fn said(self, why: impl FnOnce(&str) -> String) -> Self {
        match self {
            NotOpened::Failed(w) => NotOpened::Failed(why(&w)),
            refused => refused,
        }
    }
}

/// One step of opening a connection - the settings read, a name looked up, a host reached, a proxy's answer - taken only
/// while the connection may go: looked at right before the step begins, again as it waits (`LOOK`), and once it is done,
/// before anything comes of it. No longer allowed, the step is given up where it stands.
async fn step<T>(refused: &(impl Fn() -> Option<Refusal> + Sync), taking: impl std::future::Future<Output = Result<T, String>>) -> Result<T, NotOpened> {
    tokio::pin!(taking);
    loop {
        if let Some(refusal) = refused() {
            return Err(NotOpened::Refused(refusal));
        }
        tokio::select! {
            biased;
            taken = &mut taking => return match refused() {
                Some(refusal) => Err(NotOpened::Refused(refusal)),
                None => taken.map_err(NotOpened::Failed),
            },
            _ = tokio::time::sleep(LOOK) => {}
        }
    }
}

/// A connection to one of `to`, each tried in its turn, each a step of its own.
async fn dial(refused: &(impl Fn() -> Option<Refusal> + Sync), to: &[std::net::SocketAddr]) -> Result<TcpStream, NotOpened> {
    let mut last = NotOpened::Failed("no address".into());
    for a in to {
        match step(refused, async { TcpStream::connect(a).await.map_err(|e| e.to_string()) }).await {
            Err(NotOpened::Failed(why)) => last = NotOpened::Failed(why),
            opened_or_refused => return opened_or_refused,
        }
    }
    Err(last)
}

/// What holds a task begun at rest under way, in its spell: each request
/// its worker has yet to answer counts one, taken by the worker's handle
/// (`TaskHandle::resume`), each connection open on it one more, taken by
/// the proxy as it is opened - so nothing goes out on its token unshown or
/// off the record. The last let go, the spell ends: failed where anything
/// in it did (`Net::spoil`) - a connection that failed or was refused, an
/// answer that said it could not, a request made while Meno is offline -
/// done where nothing did.
#[derive(Default)]
struct Spell {
    holds: usize,
    /// Whether its worker's hold is among them: a request waits.
    asked: bool,
    /// Where the chemist stopped it ("offline", "withdrawn", why): `Task::stopped`.
    stopped: Option<(&'static str, &'static str)>,
    /// Set once the person has taken back what its worker was asked
    /// (`Net::take_back`): one for all the task's spells, and shared with its
    /// connections, which end after the task does (`Holding::taken_back`).
    taken_back: Arc<AtomicBool>,
    failed: bool,
    why: Option<String>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

impl Net {
    pub fn offline(&self) -> bool {
        self.0.offline.load(Ordering::SeqCst)
    }

    /// Offline mode and the purposes allowed, as the settings saved them
    /// (`settings.json`, the window's: `{"network": {"offline", "granted"}}`),
    /// read as the app starts so that they hold before the window has loaded
    /// and said so itself. Taken as the window takes them (`acceptNetwork`,
    /// lib/settings/appSettings.ts): offline only when it says `true`, and
    /// purposes only as Meno names them. A file that cannot be read leaves
    /// the defaults: online, nothing allowed but the user's own code.
    pub fn load_settings(&self, path: &Path) {
        let Ok(text) = std::fs::read_to_string(path) else { return };
        let Ok(settings) = serde_json::from_str::<serde_json::Value>(&text) else { return };
        let network = &settings["network"];
        if let Some(offline) = network["offline"].as_bool() {
            self.0.offline.store(offline, Ordering::SeqCst);
        }
        if let Some(granted) = network["granted"].as_array() {
            let mut held = self.0.granted.lock().unwrap();
            // (a plugin's role names its hosts in its purpose - `lookup:<id>@<hosts>`, `model:<id>@<hosts>` - so `@.,` too)
            let named = |p: &&str| {
                (1..=4096).contains(&p.len())
                    && p.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b":-@.,".contains(&b))
            };
            held.extend(granted.iter().filter_map(|p| p.as_str()).filter(named).map(String::from));
        }
    }

    /// The proxy's port - or, should it not be up, 0: a connection there is
    /// refused at once, so a child pointed at it reaches nothing rather than
    /// going out on its own.
    pub(crate) fn proxy_port(&self) -> u16 {
        self.0.port.get().copied().unwrap_or(0)
    }

    /// Whether the user has allowed `purpose`: every one is asked for.
    fn allowed(&self, purpose: &str) -> bool {
        self.0.granted.lock().unwrap().contains(purpose)
    }

    /// Begins a task that may use the network, to reach `hosts` alone - the
    /// hosts its consent named (`host_named`). Refused in offline mode, when
    /// its purpose has not been allowed, or when it names no hosts, or a
    /// pattern that is not a host's.
    pub fn begin(&self, purpose: &str, label: &str, hosts: Option<Vec<String>>) -> Result<TaskHandle, String> {
        self.open(purpose, label, hosts, true)
    }

    /// Begins a task, as `begin` does, at rest: its way out stands, but
    /// nothing is under way till it is asked for something (`resume`) - so
    /// the window is told of nothing yet. A worker's, started before it is
    /// asked anything, that lives on between what it is asked.
    pub fn begin_resting(&self, purpose: &str, label: &str, hosts: Option<Vec<String>>) -> Result<TaskHandle, String> {
        self.open(purpose, label, hosts, false)
    }

    fn open(&self, purpose: &str, label: &str, hosts: Option<Vec<String>>, under_way: bool) -> Result<TaskHandle, String> {
        if self.offline() {
            return Err(format!("{label}: Meno is offline"));
        }
        if !self.allowed(purpose) {
            return Err(format!("{label}: not allowed to use the network"));
        }
        match &hosts {
            None => return Err(format!("{label}: its consent named no hosts")),
            Some(h) if h.is_empty() || h.len() > MOST_HOSTS => return Err(format!("{label}: its consent named no hosts, or too many")),
            Some(h) => {
                if let Some(bad) = h.iter().find(|p| !pattern_ok(p)) {
                    return Err(format!("{label}: not a host: {bad}"));
                }
            }
        }
        let task = Task {
            id: uuid::Uuid::new_v4().to_string(),
            purpose: purpose.into(),
            label: label.into(),
            hosts,
            started: now_ms(),
            ended: None,
            outcome: None,
            reason: None,
            stopped: None,
        };
        let token = uuid::Uuid::new_v4().simple().to_string();
        if under_way {
            self.0.tasks.lock().unwrap().insert(token.clone(), task.clone());
            self.emit("net:task", &task);
            self.write_log(&serde_json::json!({ "task": task }));
        } else {
            self.0.resting.lock().unwrap().insert(token.clone(), task);
            self.0.spells.lock().unwrap().insert(token.clone(), Spell::default());
        }
        Ok(TaskHandle {
            net: self.clone(),
            token,
            ended: false,
        })
    }

    /// Ends a task, its way out with it: the window told, where it was
    /// under way - one at rest had its end told as it came to rest. A spell
    /// something in which went wrong ends failed, saying why, however its
    /// worker ended. What its program says went wrong once the chemist had
    /// stopped it is kept in the record's file alone.
    fn end(&self, token: &str, outcome: &str, reason: Option<&str>) {
        // (the window told under the tasks' lock: each task's beginning and end told in turn - `hold`, `release`)
        let mut tasks = self.0.tasks.lock().unwrap();
        self.0.resting.lock().unwrap().remove(token);
        let spell = self.0.spells.lock().unwrap().remove(token);
        if spell.is_some() {
            self.0.ends.fetch_add(1, Ordering::SeqCst);
        }
        let Some(task) = tasks.remove(token) else {
            return;
        };
        match &spell {
            Some(s) if s.failed => self.ended(task, "failed", s.why.as_deref().or(reason), None),
            Some(Spell { stopped: Some((kind, why)), .. }) => {
                let mut task = task;
                task.stopped = Some((*kind).into());
                self.ended(task, "done", Some(why), None);
            }
            // (begun under way, and nothing came of it once the chemist had stopped it: `stop`)
            None if outcome == "failed" && task.stopped.is_some() => {
                let why = task.reason.clone();
                self.ended(task, "done", why.as_deref(), reason);
            }
            _ => self.ended(Task { stopped: None, ..task }, outcome, reason, None),
        }
    }

    /// Ends a task under way as the person stopped it: done, saying so (`TAKEN_BACK`), its way out with it.
    fn end_stopped(&self, token: &str) {
        let mut tasks = self.0.tasks.lock().unwrap();
        let Some(mut task) = tasks.remove(token) else { return };
        task.stopped = Some(TAKEN_BACK.0.into());
        self.ended(task, "done", Some(TAKEN_BACK.1), None);
    }

    /// `failed`: what its program says went wrong, where the card says something else - in the file, beside the task.
    fn ended(&self, mut task: Task, outcome: &str, reason: Option<&str>, failed: Option<&str>) {
        task.ended = Some(now_ms());
        task.outcome = Some(outcome.into());
        task.reason = reason.map(str::to_string);
        self.emit("net:task", &task);
        let mut entry = serde_json::json!({ "task": task });
        if let Some(failed) = failed {
            entry["failed"] = failed.into();
        }
        self.write_log(&entry);
    }

    /// One more hold on a task begun at rest (`Spell`): where it was at
    /// rest, a spell of its own begun - a new task as the window and the
    /// record see it, told as any task begun. The spell under way; none
    /// where the task was not begun at rest, or has ended.
    fn hold(&self, token: &str) -> Option<Task> {
        let mut tasks = self.0.tasks.lock().unwrap();
        let mut resting = self.0.resting.lock().unwrap();
        let mut spells = self.0.spells.lock().unwrap();
        let spell = spells.get_mut(token)?;
        if let Some(last) = resting.remove(token) {
            let task = Task { id: uuid::Uuid::new_v4().to_string(), started: now_ms(), ended: None, outcome: None, reason: None, stopped: None, ..last };
            tasks.insert(token.into(), task.clone());
            *spell = Spell { holds: 1, taken_back: spell.taken_back.clone(), ..Spell::default() };
            self.emit("net:task", &task);
            self.write_log(&serde_json::json!({ "task": task }));
            return Some(task);
        }
        spell.holds += 1;
        tasks.get(token).cloned()
    }

    /// A hold let go (`hold`): the last of them, and the spell ends - done,
    /// or failed where something in it went wrong - the task at rest, its
    /// way out kept.
    fn release(&self, token: &str) {
        let mut tasks = self.0.tasks.lock().unwrap();
        let mut resting = self.0.resting.lock().unwrap();
        let mut spells = self.0.spells.lock().unwrap();
        let Some(spell) = spells.get_mut(token) else { return };
        if !tasks.contains_key(token) {
            return;
        }
        spell.holds = spell.holds.saturating_sub(1);
        if spell.holds > 0 {
            return;
        }
        let Some(mut task) = tasks.remove(token) else { return };
        task.ended = Some(now_ms());
        task.outcome = Some(if spell.failed { "failed" } else { "done" }.into());
        task.reason = spell.why.take();
        // (stopped by the chemist, nothing having gone wrong before: done, saying what stopped it)
        if let (false, Some((kind, why))) = (spell.failed, spell.stopped.take()) {
            task.stopped = Some(kind.into());
            task.reason = Some(why.into());
        }
        spell.failed = false;
        spell.stopped = None;
        resting.insert(token.into(), task.clone());
        self.emit("net:task", &task);
        self.write_log(&serde_json::json!({ "task": task }));
    }

    /// A yes withdrawn: nothing more goes for it, open connections included (`Holding::moved`).
    pub fn revoke(&self, purpose: &str) {
        self.0.granted.lock().unwrap().remove(purpose);
        self.0.withdrawn.fetch_add(1, Ordering::SeqCst);
    }

    /// What the chemist has switched off, if they have - all of it, or what `purpose` is for: why nothing goes, in the
    /// proxy's words for a connection refused, and what they stopped.
    fn off(&self, purpose: Option<&str>) -> Option<(&'static str, Stop)> {
        if self.offline() {
            Some(("Meno is offline", ("offline", "stopped: Meno is offline")))
        } else if purpose.is_some_and(|p| !self.allowed(p)) {
            Some(("not allowed to use the network", ("withdrawn", "stopped: no longer allowed")))
        } else {
            None
        }
    }

    /// Whether a connection may be made for `request`, or go on being made: why not, if not. The one decision, asked as
    /// the request comes and again at each step of its opening (`step`), so that nothing goes out for what has been
    /// withdrawn since.
    fn refused(&self, request: &ProxyRequest, task: Option<&Task>, holding: &Holding) -> Option<Refusal> {
        let no = |status, why| Some(Refusal { status, why, stop: None });
        if request.method != "CONNECT" {
            return no("405 Method Not Allowed", "only encrypted connections go through Meno");
        }
        if let Some((why, stop)) = self.off(task.map(|t| t.purpose.as_str())) {
            return Some(Refusal { status: "403 Forbidden", why, stop: Some(stop) });
        }
        let (Some(task), Some(token)) = (task, request.token.as_deref()) else {
            return no("407 Proxy Authentication Required", "not from a task Meno began");
        };
        if holding.taken_back.load(Ordering::SeqCst) {
            return Some(Refusal { status: "403 Forbidden", why: TAKEN_BACK.1, stop: Some(TAKEN_BACK) });
        }
        if !self.stands(token) {
            return no("403 Forbidden", TASK_ENDED);
        }
        // (a host or a port its consent did not name)
        task.refuses(&request.host, request.port).and_then(|why| no("403 Forbidden", why))
    }

    /// Whether the task of `token` is still there, under way or at rest.
    fn stands(&self, token: &str) -> bool {
        let tasks = self.0.tasks.lock().unwrap();
        tasks.contains_key(token) || self.0.resting.lock().unwrap().contains_key(token)
    }

    /// Whether a task begun at rest is still there, under way or at rest.
    fn known(&self, token: &str) -> bool {
        self.0.spells.lock().unwrap().contains_key(token)
    }

    /// Whether a request of its worker's waits in the task's run (`Spell`).
    fn waits(&self, token: &str) -> bool {
        self.0.spells.lock().unwrap().get(token).is_some_and(|s| s.asked)
    }

    fn asked(&self, token: &str, asked: bool) {
        if let Some(s) = self.0.spells.lock().unwrap().get_mut(token) {
            s.asked = asked;
        }
    }

    /// How long a connection may be quiet before it lets go of its run (`QUIET`).
    fn quiet(&self) -> Duration {
        match self.0.quiet_ms.load(Ordering::Relaxed) {
            0 => QUIET,
            ms => Duration::from_millis(ms),
        }
    }

    /// Something in the spell under way went wrong, saying why where it
    /// said: it ends failed. The first reason kept. Nothing once the chemist
    /// has stopped it (`stop`): what goes wrong after - its worker's answer
    /// that it could not - comes of the stop.
    fn spoil(&self, token: &str, why: Option<&str>) {
        let mut spells = self.0.spells.lock().unwrap();
        let Some(spell) = spells.get_mut(token).filter(|s| s.holds > 0 && s.stopped.is_none()) else { return };
        spell.failed = true;
        if spell.why.is_none() {
            spell.why = why.map(str::to_string);
        }
    }

    /// The spell under way stopped by the chemist (`Task::stopped`): it ends
    /// done, saying so - unless something had gone wrong in it before. A task
    /// begun under way ends so where it fails after (`end`).
    fn stop(&self, token: &str, kind: &'static str, why: &'static str) {
        let mut tasks = self.0.tasks.lock().unwrap();
        let mut spells = self.0.spells.lock().unwrap();
        match (spells.get_mut(token), tasks.get_mut(token)) {
            (Some(spell), _) if spell.holds > 0 && spell.stopped.is_none() => spell.stopped = Some((kind, why)),
            (None, Some(task)) => (task.stopped, task.reason) = (Some(kind.into()), Some(why.into())),
            _ => {}
        }
    }

    /// A connection open again on a task begun under way: what the chemist had stopped, and let go on since, was not its end.
    fn goes_on(&self, token: &str) {
        if let Some(task) = self.0.tasks.lock().unwrap().get_mut(token) {
            (task.stopped, task.reason) = (None, None);
        }
    }

    /// What its worker was asked taken back by the person, the worker about to
    /// be stopped for it: the spell under way ends as stopped by them,
    /// whatever had gone wrong in it before - they ask no more of it - and so
    /// does each connection still open on it.
    fn take_back(&self, token: &str) {
        let mut spells = self.0.spells.lock().unwrap();
        let Some(spell) = spells.get_mut(token) else { return };
        spell.taken_back.store(true, Ordering::SeqCst);
        if spell.holds > 0 {
            (spell.failed, spell.why) = (false, None);
            spell.stopped.get_or_insert(TAKEN_BACK);
        }
    }

    fn emit<T: Serialize>(&self, event: &str, payload: &T) {
        if let (Some(tell), Ok(value)) = (self.0.tell.get(), serde_json::to_value(payload)) {
            tell(event, value);
        }
    }

    fn write_log(&self, entry: &serde_json::Value) {
        let Some(path) = self.0.log.get() else { return };
        // the whole line in one write, one writer at a time
        let line = format!("{entry}\n");
        let _one = self.0.log_lock.lock().unwrap_or_else(|e| e.into_inner());
        append(path, &line, crate::logfile::MOST);
    }

    /// Keeps a connection's latest state among the recent ones and tells the
    /// window; a finished one also goes into the log.
    fn record(&self, c: &Connection) {
        {
            let mut recent = self.0.recent.lock().unwrap();
            match recent.iter_mut().find(|r| r.id == c.id) {
                Some(r) => *r = c.clone(),
                None => recent.push(c.clone()),
            }
            let over = recent.len().saturating_sub(1000);
            recent.drain(..over);
        }
        self.emit("net:connection", c);
        if c.outcome != "open" {
            self.write_log(&serde_json::json!({ "connection": c }));
        }
    }

    /// A connection refused before it was made, as the web view reports one.
    pub fn note_blocked(&self, host: &str, purpose: Option<&str>, reason: &str) {
        let c = Connection {
            id: self.0.next.fetch_add(1, Ordering::SeqCst),
            task_id: None,
            purpose: purpose.map(Into::into),
            label: None,
            host: host.into(),
            port: 0,
            via: None,
            started: now_ms(),
            ended: Some(now_ms()),
            sent: 0,
            received: 0,
            outcome: "blocked".into(),
            reason: Some(reason.into()),
            stopped: None,
        };
        self.record(&c);
    }
}

/// The port HTTPS takes: the only one a connection goes to, unless a host is
/// named with another (`host:port`).
const HTTPS_PORT: u16 = 443;

impl Task {
    /// Why it may not reach `host` at `port`, if it may not: a host its
    /// consent did not name - the user's own code reaches any - or a port
    /// not named for it, only HTTPS's where none is.
    fn refuses(&self, host: &str, port: u16) -> Option<&'static str> {
        let Some(named) = self.hosts.as_deref() else {
            return (port != HTTPS_PORT).then_some("not the port HTTPS takes");
        };
        if !host_named(named, host, None) {
            Some("not a host its consent named")
        } else if !host_named(named, host, Some(port)) {
            Some("not a port its consent named")
        } else {
            None
        }
    }
}

/// A pattern's name and port: `host` alone is HTTPS's port; `host:port`
/// that one - a number from 1 to 65535, written as such.
fn pattern_parts(pattern: &str) -> Option<(&str, u16)> {
    match pattern.rsplit_once(':') {
        None => Some((pattern, HTTPS_PORT)),
        Some((name, port)) => {
            let n: u16 = port.parse().ok()?;
            (n > 0 && port == n.to_string()).then_some((name, n))
        }
    }
}

/// Whether a pattern names a host: its name - lower-case letters, digits
/// and hyphens, in labels between dots - or, after a leading dot, the name
/// any host under which is meant, of two labels at least (`.hf.co`; never a
/// whole top-level domain, `.co`); and, after a colon, a port other than
/// HTTPS's where the host needs one.
fn pattern_ok(pattern: &str) -> bool {
    let Some((pattern, _)) = pattern_parts(pattern) else { return false };
    let (under, name) = match pattern.strip_prefix('.') {
        Some(name) => (true, name),
        None => (false, pattern),
    };
    let label_ok = |l: &str| {
        (1..=63).contains(&l.len())
            && l.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
            && !l.starts_with('-')
            && !l.ends_with('-')
    };
    (1..=253).contains(&name.len()) && name.split('.').all(label_ok) && (!under || name.split('.').count() >= 2)
}

/// Whether `host` is one of those `named` - at `port`, where one is given:
/// one named as it is, or one under a name given with a leading dot -
/// `us.aws.cdn.hf.co` under `.hf.co`, but not `hf.co` itself, nor
/// `evilhf.co`. Whatever its case, and with or without the dot that may
/// end a name; a host that is not a name - one with any other character in
/// it - is none of them.
fn host_named(named: &[String], host: &str, port: Option<u16>) -> bool {
    let host = host.strip_suffix('.').unwrap_or(host).to_ascii_lowercase();
    if host.is_empty() || !host.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'.') {
        return false;
    }
    named.iter().filter_map(|p| pattern_parts(p)).any(|(p, at)| {
        port.is_none_or(|port| port == at)
            && match p.strip_prefix('.') {
                Some(_) => host.strip_suffix(p).is_some_and(|sub| !sub.is_empty() && !sub.starts_with('.') && !sub.ends_with('.')),
                None => host == p,
            }
    })
}

/// Sets a child's proxy variables to `proxy`, both cases, and lets it reach
/// only the machine itself directly.
fn point_at_proxy(cmd: &mut Command, proxy: &str) {
    for key in ["HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY"] {
        cmd.env(key, proxy).env(key.to_lowercase(), proxy);
    }
    for key in ["NO_PROXY", "no_proxy"] {
        cmd.env(key, "localhost,127.0.0.1,::1");
    }
}

/// Points a child at the proxy on `port` with no task's token
/// (`Net::route_nowhere`): what a job is given, as its runner checks it.
pub fn route_nowhere_at(cmd: &mut Command, port: u16) {
    point_at_proxy(cmd, &format!("http://127.0.0.1:{port}"));
}

impl Net {
    /// Points a child that may not use the network - a plugin's worker, or
    /// a job - at the proxy with no task's token: whatever it reaches for is
    /// refused, and goes on the record.
    pub fn route_nowhere(&self, cmd: &mut Command) {
        route_nowhere_at(cmd, self.proxy_port());
    }

    /// Binds the proxy's port on the loopback address, and knows it from
    /// then on.
    fn bind(&self) -> Option<std::net::TcpListener> {
        let listener = std::net::TcpListener::bind(("127.0.0.1", 0)).ok()?;
        let _ = self.0.port.set(listener.local_addr().ok()?.port());
        listener.set_nonblocking(true).ok()?;
        Some(listener)
    }
}

/// A task under way. Ended - as failed, unless said otherwise - when dropped.
pub struct TaskHandle {
    net: Net,
    token: String,
    ended: bool,
}

impl TaskHandle {
    /// Points a child process's connections at the proxy, as this task's.
    pub fn route(&self, cmd: &mut Command) {
        // The token as the password: Python's urllib sends proxy
        // credentials only when there is one.
        let port = self.net.proxy_port();
        point_at_proxy(cmd, &format!("http://meno:{}@127.0.0.1:{port}", self.token));
    }

    /// The proxy, as this task's, for a request Meno makes itself (the
    /// updater's): the URL a client is pointed at, credentials and all.
    pub fn proxy_url(&self) -> Option<String> {
        self.net.0.port.get().map(|port| format!("http://meno:{}@127.0.0.1:{port}", self.token))
    }

    pub fn finish(mut self, ok: bool) {
        self.net.end(&self.token, if ok { "done" } else { "failed" }, None);
        self.ended = true;
    }

    /// Ended as failed, saying why: kept in the network's record, where it is found again.
    pub fn fail(mut self, why: &str) {
        self.net.end(&self.token, "failed", Some(why));
        self.ended = true;
    }

    /// Ended as the person stopped it (`Task::stopped`): a set-up they took back, what it ran ended for it.
    pub fn stopped(mut self) {
        self.net.end_stopped(&self.token);
        self.ended = true;
    }

    /// Its worker's requests all answered: their hold let go (`Spell`) -
    /// the spell ends where nothing else holds it, and its notice goes as
    /// any finished task's does; its way out kept.
    pub fn rest(&self) {
        self.net.asked(&self.token, false);
        self.net.release(&self.token);
    }

    /// Its worker asked something: held under way till it is answered
    /// (`rest`), a spell of its own where it was at rest - failed, where
    /// Meno is offline: nothing goes out for it.
    pub fn resume(&self) {
        if self.net.hold(&self.token).is_some() {
            self.net.asked(&self.token, true);
            if self.net.offline() {
                self.net.spoil(&self.token, Some("Meno is offline"));
            }
        }
    }

    /// What its worker was asked taken back by the person (`Net::take_back`).
    pub fn take_back(&self) {
        self.net.take_back(&self.token);
    }

    /// Something in its spell under way went wrong - an answer that said it
    /// could not: the spell ends failed.
    pub fn spoil(&self) {
        self.net.spoil(&self.token, None);
    }
}

impl Drop for TaskHandle {
    fn drop(&mut self) {
        if !self.ended {
            self.net.end(&self.token, "failed", None);
        }
    }
}

/// Starts the proxy on the loopback address, and the log in `data`, with
/// the network's settings as they were saved. Both are in place when this
/// returns - before anything the window asks for can start a process: a
/// child begun earlier would have gone out on its own, past offline mode.
pub fn start(app: &AppHandle) {
    let net = app.state::<Net>().inner().clone();
    let window = app.clone();
    let _ = net.0.tell.set(Box::new(move |event, payload| {
        let _ = window.emit(event, payload);
    }));
    if let Ok(data) = app.path().app_data_dir() {
        let _ = std::fs::create_dir_all(&data);
        let _ = net.0.log.set(data.join("network-log.jsonl"));
        net.load_settings(&data.join("settings.json"));
    }
    // (bound here, its port known at once; served on the async runtime)
    let Some(listener) = net.bind() else { return };
    tauri::async_runtime::spawn(async move {
        let Ok(listener) = TcpListener::from_std(listener) else {
            return;
        };
        while let Ok((stream, _)) = listener.accept().await {
            let net = net.clone();
            tauri::async_runtime::spawn(async move { net.serve(stream).await });
        }
    });
}

/// A request to the proxy, as far as it matters here.
#[derive(Debug, PartialEq)]
pub struct ProxyRequest {
    pub method: String,
    pub host: String,
    pub port: u16,
    /// The token of the task it comes from, from the proxy credentials.
    pub token: Option<String>,
}

/// Reads the head of a request to the proxy: its method, where to, and the
/// token in its credentials (Basic: the password, or the user name when
/// there is no password).
pub fn parse_request(head: &str) -> Option<ProxyRequest> {
    let mut lines = head.split("\r\n");
    let mut first = lines.next()?.split_whitespace();
    let method = first.next()?.to_string();
    let target = first.next()?;
    let (host, port) = if method == "CONNECT" {
        split_host_port(target, 443)?
    } else {
        // an absolute URL: http://host[:port]/path
        let rest = target.split_once("://").map(|(_, r)| r).unwrap_or(target);
        let authority = rest.split('/').next()?;
        split_host_port(authority, 80)?
    };
    let token = lines.find_map(|line| {
        let (name, value) = line.split_once(':')?;
        if !name.trim().eq_ignore_ascii_case("proxy-authorization") {
            return None;
        }
        let encoded = value.trim().strip_prefix("Basic ")?;
        let decoded = decode_base64(encoded.trim())?;
        let text = String::from_utf8(decoded).ok()?;
        let (user, password) = text.split_once(':').unwrap_or((&text, ""));
        Some(if password.is_empty() { user } else { password }.to_string())
    });
    Some(ProxyRequest {
        method,
        host,
        port,
        token,
    })
}

/// Why a host's address could not be looked up here - and, where the connection would go by this computer's proxy, that Meno looks it up all the same.
fn not_looked_up(why: &str, by_proxy: bool, rules: &crate::sysproxy::Rules) -> String {
    if by_proxy { format!("{why}; Meno looks this host up itself, by a proxy too, to keep off this network's own computers") } else { straight_failed(why, rules) }
}

/// Why a connection straight to its host failed - and, where this computer finds its proxy by a script, that Meno does not.
fn straight_failed(why: &str, rules: &crate::sysproxy::Rules) -> String {
    if rules.script { format!("{why}; this computer finds its proxy by a script, which Meno does not read") } else { why.to_string() }
}

pub(crate) fn split_host_port(authority: &str, default: u16) -> Option<(String, u16)> {
    if let Some(rest) = authority.strip_prefix('[') {
        // [v6]:port
        let (host, after) = rest.split_once(']')?;
        let port = after.strip_prefix(':').map(str::parse).transpose().ok()?;
        return Some((host.to_string(), port.unwrap_or(default)));
    }
    match authority.rsplit_once(':') {
        Some((host, port)) => Some((host.to_string(), port.parse().ok()?)),
        None => Some((authority.to_string(), default)),
    }
}

fn decode_base64(text: &str) -> Option<Vec<u8>> {
    let value = |c: u8| -> Option<u32> {
        Some(match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' | b'-' => 62,
            b'/' | b'_' => 63,
            _ => return None,
        } as u32)
    };
    let bytes: Vec<u8> = text.bytes().filter(|&c| c != b'=').collect();
    let mut out = Vec::with_capacity(bytes.len() * 3 / 4);
    for chunk in bytes.chunks(4) {
        let mut n = 0u32;
        for (i, &c) in chunk.iter().enumerate() {
            n |= value(c)? << (18 - 6 * i);
        }
        let take = chunk.len().saturating_sub(1);
        out.extend_from_slice(&n.to_be_bytes()[1..1 + take]);
    }
    Some(out)
}

/// An address on this computer or its own network, or none at all:
/// loopback, private, shared, link-local, site-local, unspecified, broadcast
/// or multicast. An IPv4 address an IPv6 one stands for is read as itself:
/// mapped (`::ffff:0:0/96`), compatible (`::/96`), translated
/// (`::ffff:0:0:0/96`), as a translator writes it (`64:ff9b::/96`), and the
/// one a 6to4 network is behind (`2002::/16`). What a network's own
/// translator writes (`64:ff9b:1::/48`) is of that network, whatever it
/// stands for.
fn inward(ip: std::net::IpAddr) -> bool {
    use std::net::IpAddr;
    match ip {
        IpAddr::V4(a) => {
            let [o0, o1, ..] = a.octets();
            a.is_loopback() || a.is_private() || a.is_link_local() || a.is_unspecified() || a.is_broadcast() || a.is_multicast() || o0 == 0 || (o0 == 100 && (64..128).contains(&o1))
        }
        IpAddr::V6(a) => match a.to_ipv4_mapped() {
            Some(v4) => inward(IpAddr::V4(v4)),
            None => {
                let s = a.segments();
                let stands_for = |high: u16, low: u16| inward(IpAddr::V4(((u32::from(high) << 16) | u32::from(low)).into()));
                a.is_loopback()
                    || a.is_unspecified()
                    || a.is_multicast()
                    || (s[0] & 0xfe00) == 0xfc00
                    || matches!(s[0] & 0xffc0, 0xfe80 | 0xfec0)
                    || s[..3] == [0x64, 0xff9b, 1]
                    || (matches!(s[..6], [0, 0, 0, 0, 0, 0] | [0, 0, 0, 0, 0xffff, 0] | [0x64, 0xff9b, 0, 0, 0, 0]) && stands_for(s[6], s[7]))
                    || (s[0] == 0x2002 && stands_for(s[1], s[2]))
            }
        },
    }
}

impl Net {
    async fn serve(&self, mut client: TcpStream) {
        // the request's head, up to its blank line
        let mut head = Vec::new();
        let mut buf = [0u8; 1024];
        while !head.windows(4).any(|w| w == b"\r\n\r\n") {
            let read = tokio::time::timeout(Duration::from_secs(10), client.read(&mut buf)).await;
            match read {
                Ok(Ok(n)) if n > 0 => head.extend_from_slice(&buf[..n]),
                _ => return,
            }
            if head.len() > 16 * 1024 {
                return;
            }
        }
        let Some(request) = parse_request(&String::from_utf8_lossy(&head)) else {
            let _ = client.write_all(b"HTTP/1.1 400 Bad Request\r\n\r\n").await;
            return;
        };
        // (one begun at rest is held under way while the connection is open - a spell begun where it rested: shown, on the record, its bytes counted in the spell they flow in)
        let (task, holding) = match request.token.as_deref() {
            None => (None, Holding::new(self, None, None, None)),
            Some(t) => match self.hold(t) {
                Some(task) => {
                    let holding = Holding::new(self, Some(t), None, Some(&task.purpose));
                    (Some(task), holding)
                }
                None => {
                    let task = self.0.tasks.lock().unwrap().get(t).cloned();
                    let holding = Holding::new(self, None, task.as_ref().map(|_| t), task.as_ref().map(|t| t.purpose.as_str()));
                    (task, holding)
                }
            },
        };
        let mut c = Connection {
            id: self.0.next.fetch_add(1, Ordering::SeqCst),
            task_id: task.as_ref().map(|t| t.id.clone()),
            purpose: task.as_ref().map(|t| t.purpose.clone()),
            label: task.as_ref().map(|t| t.label.clone()),
            host: request.host.clone(),
            port: request.port,
            via: None,
            started: now_ms(),
            ended: None,
            sent: 0,
            received: 0,
            outcome: "open".into(),
            reason: None,
            stopped: None,
        };
        let refused = || self.refused(&request, task.as_ref(), &holding);
        if let Some(refusal) = refused() {
            // (asked for while it may not go: refused, nothing stopped - but a task begun under way was begun while it might, and is stopped by what the chemist has switched off since)
            let stop = refusal.stop.filter(|_| holding.begun.is_some());
            return self.refuse(&mut client, c, &holding, Refusal { stop, ..refusal }).await;
        }
        let upstream = match self.reach(&request, task.as_ref(), &refused, &mut c).await {
            Ok(s) => s,
            Err(NotOpened::Refused(refusal)) => return self.refuse(&mut client, c, &holding, refusal).await,
            Err(NotOpened::Failed(why)) => return self.fail(&mut client, c, &holding, &why).await,
        };
        // (looked at once more as its last step was done, nothing waited for since: only now is it said to be there)
        if client
            .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            .await
            .is_err()
        {
            return self.fail(&mut client, c, &holding, "the connection to the client broke").await;
        }
        if let Some(t) = &holding.begun {
            self.goes_on(t);
        }
        self.pipe(client, upstream, c, holding).await;
    }

    /// The connection to where `request` asks, opened: straight there, or by the proxy this computer's settings name.
    /// Reading them, looking up a name, reaching a host and a proxy's answer may each take a while: each is a `step`,
    /// so that nothing goes out for what is withdrawn meanwhile.
    async fn reach(&self, request: &ProxyRequest, task: Option<&Task>, refused: &(impl Fn() -> Option<Refusal> + Sync), c: &mut Connection) -> Result<TcpStream, NotOpened> {
        let rules = step(refused, async { Ok(self.rules().await) }).await?;
        // (a setting that names a proxy and cannot be read is said to be so: never gone round)
        let via = self.by_way_of(&rules, &request.host, request.port).map_err(|n| NotOpened::Failed(n.to_string()))?;
        // (a plugin's role that goes out reaches the web alone: its host's name
        //  is looked up here, and an address on this computer or its own
        //  network refused - the tunnel goes to the addresses checked, not to
        //  the name looked up again)
        let mut checked = None;
        if task.is_some_and(|t| crate::model::goes_out_for_a_role(&t.purpose)) {
            let found = tokio::time::timeout(self.most(Duration::from_secs(20)), step(refused, self.look_up(&request.host, request.port))).await;
            let found = found.unwrap_or_else(|_| Err(NotOpened::Failed("timed out".into()))).map_err(|n| n.said(|why| not_looked_up(why, via.is_some(), &rules)))?;
            if found.is_empty() {
                return Err(NotOpened::Failed("no address".into()));
            }
            if found.iter().any(|a| inward(a.ip())) {
                return Err(NotOpened::Refused(Refusal { status: "403 Forbidden", why: "an address on this computer or its own network", stop: None }));
            }
            checked = Some(found);
        }
        // (on the record as open, and by what, from here on: nothing has gone towards it before)
        c.via = via.as_ref().map(|v| v.to_string());
        self.record(c);
        let opening = async {
            let Some(via) = &via else {
                let straight = async {
                    let to = match &checked {
                        Some(to) => to.clone(),
                        None => step(refused, self.look_up(&request.host, request.port)).await?,
                    };
                    dial(refused, &to).await
                };
                return straight.await.map_err(|n| n.said(|why| straight_failed(why, &rules)));
            };
            // (by the proxy of this computer's settings: to the host by its name, which the proxy looks up - or, where its address was checked here, to that address)
            let to = match &checked {
                None => crate::sysproxy::authority(&request.host, request.port),
                Some(to) => to.iter().find(|a| a.is_ipv4()).unwrap_or(&to[0]).to_string(),
            };
            let there = async {
                let (host, port) = via.place();
                let at = step(refused, self.look_up(host, port)).await?;
                dial(refused, &at).await
            };
            let stream = there.await.map_err(|n| n.said(|why| format!("this computer's proxy, {via}, could not be reached: {why}")))?;
            step(refused, crate::sysproxy::ask(stream, via, &to)).await
        };
        tokio::time::timeout(self.most(crate::sysproxy::OPEN_MOST), opening).await.unwrap_or_else(|_| {
            Err(NotOpened::Failed(match &via {
                Some(via) => format!("this computer's proxy, {via}, did not answer: timed out"),
                None => straight_failed("timed out", &rules),
            }))
        })
    }

    /// The addresses of `host`, looked up.
    async fn look_up(&self, host: &str, port: u16) -> Result<Vec<std::net::SocketAddr>, String> {
        #[cfg(test)]
        if host != "localhost" && host.parse::<std::net::IpAddr>().is_err() {
            self.0.stand.wait(&self.0.stand.slow_names).await;
            let names = self.0.stand.names.lock().unwrap();
            self.0.stand.looked_up.fetch_add(1, Ordering::SeqCst);
            return names.get(host).map(|found| found.iter().map(|a| (*a, port).into()).collect()).ok_or_else(|| "no such name in this test".into());
        }
        tokio::net::lookup_host((host, port)).await.map(|a| a.collect()).map_err(|e| e.to_string())
    }

    /// What this computer's settings say of a proxy, as they are now. Not known in time, they are as ones that could not
    /// be read: a connection does not go straight there without a word.
    async fn rules(&self) -> crate::sysproxy::Rules {
        let reading = async {
            #[cfg(test)]
            self.0.stand.wait(&self.0.stand.slow_rules).await;
            match self.0.rules.get() {
                Some(rules) => rules.clone(),
                // (off the thread that carries the connections: a Mac asks a program of its own)
                None => tokio::task::spawn_blocking(crate::sysproxy::Rules::read).await.unwrap_or_else(|_| crate::sysproxy::Rules::not_read()),
            }
        };
        tokio::time::timeout(self.most(Duration::from_secs(5)), reading).await.unwrap_or_else(|_| crate::sysproxy::Rules::not_read())
    }

    /// The most a step may take: `most`, or as a test has it (`Stand`).
    fn most(&self, most: Duration) -> Duration {
        #[cfg(test)]
        if let ms @ 1.. = self.0.stand.most_ms.load(Ordering::Relaxed) {
            return Duration::from_millis(ms);
        }
        most
    }

    /// The proxy a connection to `host` at `port` goes by, as `rules` have it - never by Meno's own.
    fn by_way_of(&self, rules: &crate::sysproxy::Rules, host: &str, port: u16) -> Result<Option<crate::sysproxy::Via>, crate::sysproxy::NotRead> {
        Ok(rules.via(host, port)?.filter(|v| !v.is_meno(self.proxy_port())).cloned())
    }

    /// A connection not made, or given up as it was being made: the client told, and why on the record. Where the chemist
    /// stopped it under way, its run ends as stopped by them; refused otherwise, its run fails.
    async fn refuse(&self, client: &mut TcpStream, mut c: Connection, holding: &Holding, Refusal { status, why, stop }: Refusal) {
        // (its task over as it was being opened: it ended with its task, as an open one does - nobody refused it)
        c.outcome = if why == TASK_ENDED { "done" } else { "blocked" }.into();
        c.reason = Some(why.into());
        c.stopped = stop.map(|(kind, _)| kind.into());
        c.ended = Some(now_ms());
        holding.said_taken_back(&mut c);
        self.record(&c);
        match stop {
            Some(stop) => holding.stop(stop),
            None => holding.spoil(why),
        }
        // (told last: its program may end its task the moment it hears it, as failed, and what stopped it is known by then)
        let _ = client.write_all(format!("HTTP/1.1 {status}\r\n\r\n").as_bytes()).await;
    }

    async fn fail(&self, client: &mut TcpStream, mut c: Connection, holding: &Holding, why: &str) {
        let _ = client.write_all(b"HTTP/1.1 502 Bad Gateway\r\n\r\n").await;
        c.outcome = "failed".into();
        c.reason = Some(why.into());
        c.ended = Some(now_ms());
        holding.said_taken_back(&mut c);
        self.record(&c);
        holding.spoil(why);
    }

    /// Carries the connection both ways, counting, and telling the window
    /// how it goes twice a second - and, ended, how (`Ended`).
    ///
    /// On a task begun at rest, quiet for `QUIET` with no request waiting,
    /// it lets go of its run - the run ends, its notice going - and is on
    /// the record as done for now; bytes on it again begin a run of their
    /// own (`Holding::moved`, before they are carried), and from then it is
    /// on the record again, as a connection of that run's, its bytes
    /// counted from there.
    async fn pipe(&self, client: TcpStream, upstream: TcpStream, mut c: Connection, holding: Arc<Holding>) {
        let sent = Arc::new(AtomicU64::new(0));
        let received = Arc::new(AtomicU64::new(0));
        let done = carry(client, upstream, sent.clone(), received.clone(), IDLE, Some(holding.clone()));
        tokio::pin!(done);
        let quiet = self.quiet();
        let tick = Duration::from_millis(500).min(quiet / 2);
        // (what was counted before the part of it on the record now; whether that part has ended, let go)
        let (mut sent_before, mut received_before) = (0, 0);
        let mut let_go = false;
        let ended = loop {
            tokio::select! {
                ended = &mut done => break ended,
                _ = tokio::time::sleep(tick) => {
                    let (s, r) = (sent.load(Ordering::Relaxed), received.load(Ordering::Relaxed));
                    if let Some(task) = holding.again() {
                        // (bytes again, after it let go: on the record anew, under the run they began - counted from where it let go, nothing having been carried since)
                        c = Connection {
                            id: self.0.next.fetch_add(1, Ordering::SeqCst),
                            task_id: Some(task.id),
                            purpose: Some(task.purpose),
                            label: Some(task.label),
                            started: now_ms(),
                            ended: None,
                            sent: 0,
                            received: 0,
                            outcome: "open".into(),
                            reason: None,
                            ..c
                        };
                        let_go = false;
                    }
                    if let_go {
                        continue;
                    }
                    c.sent = s - sent_before;
                    c.received = r - received_before;
                    // (what it is for taken back by the person, its worker stopped: a service that says nothing would hold it open - closed now, both ways)
                    if holding.said_taken_back(&mut c) {
                        c.ended = Some(now_ms());
                        self.record(&c);
                        return;
                    }
                    if holding.let_go(quiet) {
                        c.outcome = "done".into();
                        c.reason = Some(format!("nothing came either way for {} s; kept open", quiet.as_secs_f64()));
                        c.ended = Some(now_ms());
                        (sent_before, received_before) = (s, r);
                        let_go = true;
                    }
                    self.record(&c);
                }
            }
        };
        if let Some(task) = holding.again() {
            c = Connection { id: self.0.next.fetch_add(1, Ordering::SeqCst), task_id: Some(task.id), purpose: Some(task.purpose), label: Some(task.label), started: now_ms(), ended: None, outcome: "open".into(), reason: None, ..c };
            let_go = false;
        }
        if let Some(why) = holding.cut() {
            // (bytes on it that could not go: not carried, the connection cut - on the record as refused, saying why: under the run it held, which fails, or - let go of - a line of its own, kept from the network; what went since counted either way)
            if let_go {
                c = Connection { id: self.0.next.fetch_add(1, Ordering::SeqCst), task_id: None, started: now_ms(), ..c };
            }
            c.sent = sent.load(Ordering::Relaxed) - sent_before;
            c.received = received.load(Ordering::Relaxed) - received_before;
            c.outcome = "blocked".into();
            c.reason = Some(why);
            c.stopped = holding.stopped().map(str::to_string);
            c.ended = Some(now_ms());
            // (bytes on their way as its worker was stopped by the person: cut for that)
            if !let_go {
                holding.said_taken_back(&mut c);
            }
            self.record(&c);
            return;
        }
        if let_go {
            // (it went quiet, let go, and closed - with a few closing bytes, or none: its closing a line of its own on the record, of no run, so no notice comes for it)
            c = Connection {
                id: self.0.next.fetch_add(1, Ordering::SeqCst),
                task_id: None,
                started: now_ms(),
                ended: Some(now_ms()),
                sent: sent.load(Ordering::Relaxed) - sent_before,
                received: received.load(Ordering::Relaxed) - received_before,
                outcome: "done".into(),
                reason: Some(holding.said(ended)),
                ..c
            };
            self.record(&c);
            return;
        }
        c.sent = sent.load(Ordering::Relaxed) - sent_before;
        c.received = received.load(Ordering::Relaxed) - received_before;
        c.outcome = "done".into();
        c.reason = Some(holding.said(ended));
        c.ended = Some(now_ms());
        holding.said_taken_back(&mut c);
        self.record(&c);
    }
}

/// A connection's hold on the run of the task begun at rest it goes out
/// under (`Net::hold`): let go as the connection ends, however it ends, or
/// once it has been quiet a while with no request waiting (`let_go`) -
/// taken again, a run of its own, as bytes move on it once more (`moved`).
struct Holding {
    net: Net,
    token: Option<String>,
    /// The token of a task begun under way, which nothing holds: told what the chemist stopped (`stop`).
    begun: Option<String>,
    /// The purpose of its task, its consent looked at again where bytes wake it (`moved`).
    purpose: String,
    /// Whether what its worker was asked has been taken back (`Spell::taken_back`).
    taken_back: Arc<AtomicBool>,
    stir: Mutex<Stir>,
}

/// How a connection's hold stands: whether it is held, when bytes last
/// moved on it, and the run they began where they moved after it let go -
/// till `pipe` puts it on the record anew (`again`).
struct Stir {
    held: bool,
    last: Instant,
    again: Option<Task>,
    /// Chunks on their way, read and not yet written out (`moved`, `wrote`): never let go mid-way.
    writing: usize,
    /// Why it was cut, where bytes on it could not go (`moved`).
    cut: Option<String>,
    /// `Inner::withdrawn` and `Inner::ends` as it last looked.
    withdrawn: u64,
    ends: u64,
    /// The bytes of a closing not passed on (`CLOSING`).
    withheld: u64,
    /// Whether the last chunk carried came from the host: only then is
    /// what the host says next, with its end, a closing (`CLOSING`) - where
    /// the worker said last, it may be the answer it waits for.
    host_last: bool,
    /// Where the chemist cut it ("offline", "withdrawn": `Task::stopped`).
    stopped: Option<&'static str>,
}

impl Holding {
    /// `token`'s run held - one begun at rest, its hold taken - or none, on a task `begun` under way.
    fn new(net: &Net, token: Option<&str>, begun: Option<&str>, purpose: Option<&str>) -> Arc<Holding> {
        let (withdrawn, ends) = (net.0.withdrawn.load(Ordering::SeqCst), net.0.ends.load(Ordering::SeqCst));
        let stir = Stir { held: token.is_some(), last: Instant::now(), again: None, writing: 0, cut: None, withdrawn, ends, withheld: 0, host_last: false, stopped: None };
        let taken_back = token.and_then(|t| net.0.spells.lock().unwrap().get(t).map(|s| s.taken_back.clone())).unwrap_or_default();
        Arc::new(Holding { net: net.clone(), token: token.map(str::to_string), begun: begun.map(str::to_string), taken_back, purpose: purpose.unwrap_or_default().to_string(), stir: Mutex::new(stir) })
    }

    /// The chemist stopped it: its run ends as stopped by them (`Net::stop`).
    fn stop(&self, (kind, why): Stop) {
        if let Some(t) = self.token.as_ref().or(self.begun.as_ref()) {
            self.net.stop(t, kind, why);
        }
    }

    /// The connection failed, or was refused: so did its run.
    fn spoil(&self, why: &str) {
        if let Some(t) = &self.token {
            self.net.spoil(t, Some(why));
        }
    }

    /// Bytes about to be carried, either way: whether they may go. None
    /// where Meno is offline, the yes for its purpose has been withdrawn,
    /// or its task - one begun at rest - has ended: looked at for every chunk, held or not:
    /// then nothing goes, it is cut (`cut`), and a run it held fails. Where
    /// it had let go, a run of its own begun first, told to the window
    /// before they go.
    fn moved(&self, from_host: bool) -> bool {
        let Some(t) = &self.token else {
            // (a task begun under way: the chemist's own switches cut its connections as any; its end does not - its client may say its last after)
            let Some((why, stop)) = self.net.off(Some(&self.purpose)) else { return true };
            self.stop(stop);
            let mut stir = self.stir.lock().unwrap();
            (stir.cut, stir.stopped) = (Some(why.into()), Some(stop.0));
            return false;
        };
        let mut stir = self.stir.lock().unwrap();
        if stir.cut.is_some() {
            return false;
        }
        // (two counts read for each chunk: its yes and its task looked at again only when one has moved, or as it wakes)
        let (withdrawn, ends) = (self.net.0.withdrawn.load(Ordering::SeqCst), self.net.0.ends.load(Ordering::SeqCst));
        let look = !stir.held;
        let mut why = match self.net.off((look || withdrawn != stir.withdrawn).then_some(self.purpose.as_str())) {
            Some((why, stop)) => Some((why, Some(stop))),
            None => ((look || ends != stir.ends) && !self.net.known(t)).then_some((TASK_ENDED, None)),
        };
        (stir.withdrawn, stir.ends) = (withdrawn, ends);
        if why.is_none() && !stir.held {
            match self.net.hold(t) {
                Some(task) => {
                    stir.held = true;
                    stir.again = Some(task);
                }
                None => why = Some((TASK_ENDED, None)),
            }
        }
        if let Some((why, stop)) = why {
            // (the chemist's own switch stops a run it held; anything else fails it)
            if stir.held {
                match stop {
                    Some((kind, said)) => self.net.stop(t, kind, said),
                    None => self.net.spoil(t, Some(why)),
                }
                stir.stopped = stop.map(|(kind, _)| kind);
            }
            stir.cut = Some(why.into());
            return false;
        }
        stir.host_last = from_host;
        stir.last = Instant::now();
        stir.writing += 1;
        true
    }

    /// A closing not passed on (`CLOSING`): its bytes, for the record.
    fn withheld(&self, n: usize) {
        self.stir.lock().unwrap().withheld += n as u64;
    }

    /// A chunk `moved` let go written out: the connection quiet from now.
    fn wrote(&self) {
        if self.token.is_none() {
            return;
        }
        let mut stir = self.stir.lock().unwrap();
        stir.writing = stir.writing.saturating_sub(1);
        stir.last = Instant::now();
    }

    /// Whether what the host says now, with its end, may be a closing: it
    /// has let go, and the last chunk carried came from the host.
    fn may_close(&self) -> bool {
        let stir = self.stir.lock().unwrap();
        self.token.is_some() && !stir.held && stir.host_last
    }

    /// Where the chemist cut it, if they did.
    fn stopped(&self) -> Option<&'static str> {
        self.stir.lock().unwrap().stopped
    }

    /// A connection ended as its worker was stopped, what it was asked taken
    /// back by the person: on the record as that, whatever closed it. Whether
    /// it was.
    fn said_taken_back(&self, c: &mut Connection) -> bool {
        let taken_back = self.taken_back.load(Ordering::SeqCst);
        if taken_back {
            c.outcome = "done".into();
            c.stopped = Some(TAKEN_BACK.0.into());
            c.reason = Some(TAKEN_BACK.1.into());
        }
        taken_back
    }

    /// How it ended, in words (`HowEnded::said`), and the bytes of a closing not passed on, where there were some.
    fn said(&self, ended: HowEnded) -> String {
        match self.stir.lock().unwrap().withheld {
            0 => ended.said(IDLE),
            n => format!("{}; the {n} bytes it said as it did were not passed on", ended.said(IDLE)),
        }
    }

    /// Why it was cut, if it was.
    fn cut(&self) -> Option<String> {
        self.stir.lock().unwrap().cut.clone()
    }

    /// Lets go where it is held, nothing has moved on it for `quiet`, and
    /// no request waits: whether it did.
    fn let_go(&self, quiet: Duration) -> bool {
        let Some(t) = &self.token else { return false };
        let mut stir = self.stir.lock().unwrap();
        if !stir.held || stir.writing > 0 || stir.last.elapsed() < quiet || self.net.waits(t) {
            return false;
        }
        stir.held = false;
        self.net.release(t);
        true
    }

    /// The run bytes began on it after it let go, once.
    fn again(&self) -> Option<Task> {
        self.stir.lock().unwrap().again.take()
    }
}

impl Drop for Holding {
    fn drop(&mut self) {
        let held = self.stir.get_mut().map(|s| s.held).unwrap_or(false);
        if let (Some(t), true) = (&self.token, held) {
            self.net.release(t);
        }
    }
}

/// How one way of a connection ended: the other end closed it, it broke,
/// or nothing came either way for the idle time.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Ended {
    Closed,
    Broke,
    Idle,
    /// Cut by Meno: bytes on it that could begin no run (`Holding::moved`).
    Cut,
}

/// How a connection ended, as the first of its two ways to end ended (`carry`).
#[derive(Clone, Copy, Debug, PartialEq)]
struct HowEnded {
    /// The way from the host (true), or to it (false).
    from_host: bool,
    how: Ended,
}

impl HowEnded {
    /// In words, for the network's record: "the server closed it", "the client closed it", "nothing came either way for 120 s".
    fn said(self, idle: Duration) -> String {
        let who = if self.from_host { "the server" } else { "the client" };
        match self.how {
            Ended::Closed => format!("{who} closed it"),
            Ended::Broke => format!("the connection to {who} broke"),
            Ended::Idle => format!("nothing came either way for {} s", idle.as_secs()),
            Ended::Cut => "Meno cut it".into(),
        }
    }
}

/// A connection carried both ways, counting: until each way has ended. A
/// way waits as long as the other still moves - a download's client says
/// nothing for minutes while the file comes to it, and that is no idle
/// connection: until 0.1.18 that way was ended after `IDLE` of its own
/// silence, the host told the client was done, and a large download cut
/// short after two minutes. Ended where nothing came either way for `idle`.
async fn carry(client: TcpStream, upstream: TcpStream, sent: Arc<AtomicU64>, received: Arc<AtomicU64>, idle: Duration, holding: Option<Arc<Holding>>) -> HowEnded {
    let (cr, cw) = client.into_split();
    let (ur, uw) = upstream.into_split();
    let start = Instant::now();
    let moved = Arc::new(AtomicU64::new(0));
    let up = tokio::spawn(copy(cr, uw, sent, moved.clone(), start, idle, holding.clone().map(|h| (h, false))));
    let down = tokio::spawn(copy(ur, cw, received, moved, start, idle, holding.map(|h| (h, true))));
    tokio::pin!(up, down);
    // (the first way to end says how the connection ended; the other is waited for - stopped, where Meno cut it)
    let first = tokio::select! {
        u = &mut up => {
            let how = u.unwrap_or(Ended::Broke);
            if how == Ended::Cut { down.abort(); }
            let _ = (&mut down).await;
            HowEnded { from_host: false, how }
        }
        d = &mut down => {
            let how = d.unwrap_or(Ended::Broke);
            if how == Ended::Cut { up.abort(); }
            let _ = (&mut up).await;
            HowEnded { from_host: true, how }
        }
    };
    first
}

async fn copy(
    mut from: tokio::net::tcp::OwnedReadHalf,
    mut to: tokio::net::tcp::OwnedWriteHalf,
    count: Arc<AtomicU64>,
    moved: Arc<AtomicU64>,
    start: Instant,
    idle: Duration,
    // (the connection's hold on its run, and whether this is the way from the host)
    holding: Option<(Arc<Holding>, bool)>,
) -> Ended {
    let from_host = holding.as_ref().is_some_and(|(_, f)| *f);
    let holding = holding.map(|(h, _)| h);
    let mut buf = vec![0u8; 16 * 1024];
    let ended = loop {
        let n = match tokio::time::timeout(idle, from.read(&mut buf)).await {
            Ok(Ok(n)) if n > 0 => n,
            Ok(Ok(_)) => break Ended::Closed,
            Ok(Err(_)) => break Ended::Broke,
            // (quiet this way: idle only where the other way has been quiet as long)
            Err(_) => {
                let last = Duration::from_millis(moved.load(Ordering::Relaxed));
                if start.elapsed().saturating_sub(last) < idle {
                    continue;
                }
                break Ended::Idle;
            }
        };
        let mut n = n;
        if from_host && n <= CLOSING_MOST && holding.as_ref().is_some_and(|h| h.may_close()) {
            // (a few bytes from the host, let go of: its end, following at once, makes them its closing - nothing passed on, the worker's side closed, the bytes counted)
            let more = tokio::time::timeout(CLOSING, from.read(&mut buf[n..])).await;
            if let Ok(Ok(0) | Err(_)) = more {
                if let Some(h) = &holding {
                    h.withheld(n);
                }
                count.fetch_add(n as u64, Ordering::Relaxed);
                break Ended::Closed;
            }
            if let Ok(Ok(m)) = more {
                n += m;
            }
        }
        // (no byte carried outside a run shown and on the record: none at all, where none may begin)
        if let Some(h) = &holding {
            if !h.moved(from_host) {
                break Ended::Cut;
            }
        }
        // (counted as it is let go: where this way is stopped mid-write - the other cut - it is on the record all the same)
        count.fetch_add(n as u64, Ordering::Relaxed);
        let wrote = to.write_all(&buf[..n]).await;
        if let Some(h) = &holding {
            h.wrote();
        }
        if wrote.is_err() {
            break Ended::Broke;
        }
        moved.store(start.elapsed().as_millis() as u64, Ordering::Relaxed);
    };
    let _ = to.shutdown().await;
    ended
}

// --- Commands --------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetState {
    offline: bool,
    granted: Vec<String>,
    tasks: Vec<Task>,
    connections: Vec<Connection>,
}

#[tauri::command]
pub fn net_state(net: tauri::State<'_, Net>) -> NetState {
    let mut granted: Vec<String> = net.0.granted.lock().unwrap().iter().cloned().collect();
    granted.sort();
    NetState {
        offline: net.offline(),
        granted,
        tasks: net.0.tasks.lock().unwrap().values().cloned().collect(),
        connections: net.0.recent.lock().unwrap().clone(),
    }
}

#[tauri::command]
pub fn net_set_offline(net: tauri::State<'_, Net>, offline: bool) {
    net.0.offline.store(offline, Ordering::SeqCst);
}

/// For other modules' tests: a purpose allowed, the tasks not yet ended, and what the window is told.
#[cfg(test)]
impl Net {
    pub fn allow(&self, purpose: &str) {
        self.0.granted.lock().unwrap().insert(purpose.into());
    }

    pub fn running(&self) -> usize {
        self.0.tasks.lock().unwrap().len()
    }


    /// What the window is told from now on, each event and its payload, in turn.
    pub fn told(&self) -> Arc<Mutex<Vec<(String, serde_json::Value)>>> {
        let heard = Arc::new(Mutex::new(Vec::new()));
        let kept = heard.clone();
        let _ = self.0.tell.set(Box::new(move |event, payload| kept.lock().unwrap().push((event.to_string(), payload))));
        heard
    }

    /// The tasks at rest: each one's purpose, and the hosts it may reach.
    pub fn tasks_resting(&self) -> Vec<(String, Option<Vec<String>>)> {
        self.0.resting.lock().unwrap().values().map(|t| (t.purpose.clone(), t.hosts.clone())).collect()
    }
}

#[tauri::command]
pub fn net_grant(net: tauri::State<'_, Net>, purpose: String) {
    net.0.granted.lock().unwrap().insert(purpose);
}

#[tauri::command]
pub fn net_revoke(net: tauri::State<'_, Net>, purpose: String) {
    net.revoke(&purpose);
}

/// A connection the web view was kept from making, for the record.
#[tauri::command]
pub fn net_note_blocked(net: tauri::State<'_, Net>, host: String, reason: String) {
    net.note_blocked(&host, Some("web-view"), &reason);
}

/// `line` added to the record at `path`, kept under `most` bytes as Meno's
/// log is (logfile.rs): past that it is begun again, the one before kept as
/// network-log.jsonl.1, one only.
fn append(path: &Path, line: &str, most: u64) {
    // (where it can be neither begun again nor emptied, added to all the same:
    // a connection is not left off the record while it can be written)
    let _ = crate::logfile::room_for(path, line.len() as u64, most);
    if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = file.write_all(line.as_bytes());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Two ends of one connection on this computer: the one accepted, and the one that connected.
    async fn pair() -> (TcpStream, TcpStream) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let (connected, accepted) = tokio::join!(TcpStream::connect(addr), listener.accept());
        (accepted.unwrap().0, connected.unwrap())
    }

    #[tokio::test]
    async fn carries_a_download_on_while_the_client_says_nothing_past_the_idle_time() {
        // (the client asks, then says nothing; the host sends a piece every 100 ms for over a second - past an idle time of
        //  300 ms on the client's way many times: all of it comes, and the host is never told the client is done)
        let idle = Duration::from_millis(300);
        let (client_in, mut client) = pair().await;
        let (mut host, host_out) = pair().await;
        let (sent, received) = (Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)));
        let carried = tokio::spawn(carry(client_in, host_out, sent.clone(), received.clone(), idle, None));
        client.write_all(b"GET").await.unwrap();
        let mut asked = [0u8; 3];
        host.read_exact(&mut asked).await.unwrap();
        let hosting = tokio::spawn(async move {
            for _ in 0..12 {
                host.write_all(&[7u8; 1000]).await.unwrap();
                tokio::time::sleep(Duration::from_millis(100)).await;
                // (nothing from the client - and no end of it either - all the while)
                let mut b = [0u8; 1];
                assert!(tokio::time::timeout(Duration::from_millis(1), host.read(&mut b)).await.is_err(), "the host was told the client was done");
            }
            host.shutdown().await.unwrap();
        });
        let mut got = Vec::new();
        client.read_to_end(&mut got).await.unwrap();
        hosting.await.unwrap();
        drop(client);
        assert_eq!(got.len(), 12_000);
        let how = carried.await.unwrap();
        assert_eq!(how, HowEnded { from_host: true, how: Ended::Closed });
        assert_eq!(how.said(IDLE), "the server closed it");
        assert_eq!((sent.load(Ordering::Relaxed), received.load(Ordering::Relaxed)), (3, 12_000));
    }

    #[tokio::test]
    async fn ends_a_connection_nothing_comes_by_either_way_for_the_idle_time() {
        let idle = Duration::from_millis(200);
        let (client_in, _client) = pair().await;
        let (_host, host_out) = pair().await;
        let started = Instant::now();
        let how = carry(client_in, host_out, Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)), idle, None).await;
        assert_eq!(how.how, Ended::Idle);
        assert!(started.elapsed() >= idle && started.elapsed() < Duration::from_secs(3));
        assert_eq!(how.said(Duration::from_secs(120)), "nothing came either way for 120 s");
    }

    #[test]
    fn reads_where_a_request_goes_and_whose_it_is() {
        // "token:" in base64 is dG9rZW46
        let head = "CONNECT pypi.org:443 HTTP/1.1\r\nHost: pypi.org:443\r\nProxy-Authorization: Basic dG9rZW46\r\n\r\n";
        assert_eq!(
            parse_request(head),
            Some(ProxyRequest {
                method: "CONNECT".into(),
                host: "pypi.org".into(),
                port: 443,
                token: Some("token".into()),
            })
        );
        let plain = parse_request("GET http://example.com/x HTTP/1.1\r\n\r\n").unwrap();
        assert_eq!((plain.method.as_str(), plain.host.as_str(), plain.port), ("GET", "example.com", 80));
        assert_eq!(plain.token, None);
        // the token as the password, as Meno gives it
        let as_password = "CONNECT pypi.org:443 HTTP/1.1\r\nProxy-Authorization: Basic bWVubzp0b2tlbg==\r\n\r\n";
        assert_eq!(parse_request(as_password).unwrap().token.as_deref(), Some("token"));
        let v6 = parse_request("CONNECT [2001:db8::1]:8443 HTTP/1.1\r\n\r\n").unwrap();
        assert_eq!((v6.host.as_str(), v6.port), ("2001:db8::1", 8443));
        assert_eq!(parse_request(""), None);
    }

    #[test]
    fn decodes_the_credentials() {
        assert_eq!(decode_base64("dG9rZW46").unwrap(), b"token:");
        assert_eq!(decode_base64("YQ==").unwrap(), b"a");
        assert_eq!(decode_base64("YWI=").unwrap(), b"ab");
        assert_eq!(decode_base64("!!"), None);
    }

    #[test]
    fn keeps_every_entry_whole_when_many_are_written_at_once() {
        let path = std::env::temp_dir().join(format!("meno-net-log-{}.jsonl", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let net = Net::default();
        let _ = net.0.log.set(path.clone());
        let threads: Vec<_> = (0..8)
            .map(|t| {
                let net = net.clone();
                std::thread::spawn(move || {
                    for i in 0..200 {
                        net.note_blocked(&format!("host-{t}-{i}.example"), None, "a reason long enough to be written in more than one piece");
                    }
                })
            })
            .collect();
        for t in threads {
            t.join().unwrap();
        }
        let text = std::fs::read_to_string(&path).unwrap();
        let _ = std::fs::remove_file(&path);
        let lines: Vec<_> = text.lines().collect();
        assert_eq!(lines.len(), 8 * 200);
        for line in lines {
            let entry: serde_json::Value = serde_json::from_str(line).expect(line);
            assert_eq!(entry["connection"]["outcome"], "blocked");
        }
    }

    #[test]
    fn the_record_is_begun_again_past_its_size_the_one_before_kept() {
        let dir = std::env::temp_dir().join(format!("meno-net-log-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("network-log.jsonl");
        let before = dir.join("network-log.jsonl.1");
        let entry = |i: usize| format!("{}\n", serde_json::json!({ "connection": { "host": format!("host-{i}.example") } }));
        let line = entry(0);
        let n = line.len() as u64;
        // (room for two lines and not three)
        let most = 2 * n + n / 2;
        append(&path, &entry(1), most);
        append(&path, &entry(2), most);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), entry(1) + &entry(2));
        // (a third would pass it: the two before go to network-log.jsonl.1)
        append(&path, &entry(3), most);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), entry(3));
        assert_eq!(std::fs::read_to_string(&before).unwrap(), entry(1) + &entry(2));
        // (and again: the oldest gone, one before kept)
        append(&path, &entry(4), most);
        append(&path, &entry(5), most);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), entry(5));
        assert_eq!(std::fs::read_to_string(&before).unwrap(), entry(3) + &entry(4));
        assert!(!dir.join("network-log.jsonl.2").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// Hosts, as a task's consent names them.
    fn named(hosts: &[&str]) -> Option<Vec<String>> {
        Some(hosts.iter().map(|h| h.to_string()).collect())
    }

    #[test]
    fn begins_a_task_only_when_allowed_and_online() {
        let net = Net::default();
        assert!(net.begin("python-env:plugin-rdkit", "Setting up", named(&["pypi.org"])).is_err());
        net.0.granted.lock().unwrap().insert("python-env:plugin-rdkit".into());
        let task = net.begin("python-env:plugin-rdkit", "Setting up", named(&["pypi.org"])).unwrap();
        assert_eq!(net.0.tasks.lock().unwrap().len(), 1);
        task.finish(true);
        assert!(net.0.tasks.lock().unwrap().is_empty());
        // offline, nothing goes, even what was allowed
        net.0.offline.store(true, Ordering::SeqCst);
        assert!(net.begin("python-env:plugin-rdkit", "Setting up", named(&["pypi.org"])).is_err());
    }

    #[test]
    fn needs_asking_for_every_purpose() {
        // (the console's code, which once needed none, went with the console)
        let net = Net::default();
        for purpose in ["python-code", "ccd", "app-update", "python-env:plugin-rdkit", ""] {
            assert!(!net.allowed(purpose), "{purpose}");
            assert!(net.begin(purpose, "Testing", named(&["pypi.org"])).is_err(), "{purpose}");
            assert!(net.begin(purpose, "Testing", None).is_err(), "{purpose}");
        }
    }

    #[test]
    fn begins_no_task_that_names_no_hosts() {
        let net = Net::default();
        net.0.granted.lock().unwrap().insert("python-env:console".into());
        // a set-up must name the hosts its consent named
        let none = net.begin("python-env:console", "Setting up", None).err().unwrap();
        assert_eq!(none, "Setting up: its consent named no hosts");
        assert!(net.begin("python-env:console", "Setting up", named(&[])).is_err());
        assert!(net.0.tasks.lock().unwrap().is_empty());
        // and only hosts: no pattern for a whole top-level domain, nor anything else
        for bad in [".co", "*.hf.co", "PyPI.org", "pypi.org:0", "pypi.org:65536", "pypi.org:", "pypi.org:0443", "https://pypi.org", "a..b", "-a.org", ""] {
            assert!(net.begin("python-env:console", "Setting up", named(&["pypi.org", bad])).is_err(), "{bad}");
        }
        let task = net.begin("python-env:console", "Setting up", named(&["pypi.org", ".hf.co", "127.0.0.1"])).unwrap();
        let held = net.0.tasks.lock().unwrap().values().next().unwrap().hosts.clone();
        assert_eq!(held, named(&["pypi.org", ".hf.co", "127.0.0.1"]));
        task.finish(true);
    }

    #[test]
    fn knows_a_host_named_and_one_under_a_name_given_with_a_leading_dot() {
        let hosts = named(&["pypi.org", ".hf.co"]).unwrap();
        for host in ["pypi.org", "PyPI.org", "pypi.org.", "us.aws.cdn.hf.co", "cas-bridge.xethub.hf.co"] {
            assert!(host_named(&hosts, host, Some(443)), "{host}");
        }
        // a host under one named exactly is not named; nor is the name a leading dot is put before
        for host in ["files.pypi.org", "hf.co", "evilhf.co", "hf.co.example.com", ".hf.co", "x..hf.co", "us.aws.cdn.hf.co\0", "pypi.org/", "", "example.com"] {
            assert!(!host_named(&hosts, host, None), "{host}");
        }
        assert!(pattern_ok("pypi.org") && pattern_ok(".hf.co") && pattern_ok("127.0.0.1") && pattern_ok("localhost") && pattern_ok("example.org:8443"));
        assert!(!pattern_ok(".co") && !pattern_ok(".") && !pattern_ok("hf.co.") && !pattern_ok("a_b.org"));
    }

    #[test]
    fn holds_a_task_to_the_port_https_takes_unless_its_host_is_named_with_another() {
        let hosts = named(&["pypi.org", ".hf.co", "example.org:8443"]).unwrap();
        // HTTPS's port alone, where none is named
        assert!(host_named(&hosts, "pypi.org", Some(443)) && host_named(&hosts, "us.aws.cdn.hf.co", Some(443)));
        for port in [80, 22, 8080] {
            assert!(!host_named(&hosts, "pypi.org", Some(port)), "{port}");
        }
        // another where it is named, and that one alone
        assert!(host_named(&hosts, "example.org", Some(8443)));
        assert!(!host_named(&hosts, "example.org", Some(443)) && !host_named(&hosts, "example.org", Some(80)));
        let task = Task { id: "t".into(), purpose: "python-env:test".into(), label: "Testing".into(), started: 0, ended: None, outcome: None, reason: None, stopped: None, hosts: Some(hosts) };
        assert_eq!(task.refuses("pypi.org", 443), None);
        assert_eq!(task.refuses("pypi.org", 80), Some("not a port its consent named"));
        assert_eq!(task.refuses("example.com", 443), Some("not a host its consent named"));
    }

    fn encode_base64(bytes: &[u8]) -> String {
        const A: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut out = String::new();
        for chunk in bytes.chunks(3) {
            let n = chunk.iter().enumerate().fold(0u32, |n, (i, &b)| n | (b as u32) << (16 - 8 * i));
            for i in 0..4 {
                out.push(if i <= chunk.len() { A[(n >> (18 - 6 * i) & 63) as usize] as char } else { '=' });
            }
        }
        out
    }

    /// Asks the proxy at `port` to connect to `to`, as `token`'s; the status line it answers.
    async fn ask(port: u16, to: u16, token: Option<&str>) -> (TcpStream, String) {
        ask_for(port, "127.0.0.1", to, token).await
    }

    /// Asks the proxy at `port` to connect to `host`'s port `to`, as `token`'s; the status line it answers.
    async fn ask_for(port: u16, host: &str, to: u16, token: Option<&str>) -> (TcpStream, String) {
        let mut c = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        let auth = token
            .map(|t| format!("Proxy-Authorization: Basic {}\r\n", encode_base64(format!("meno:{t}").as_bytes())))
            .unwrap_or_default();
        c.write_all(format!("CONNECT {host}:{to} HTTP/1.1\r\n{auth}\r\n").as_bytes())
            .await
            .unwrap();
        let mut head = Vec::new();
        let mut b = [0u8; 1];
        while !head.ends_with(b"\r\n\r\n") && c.read(&mut b).await.unwrap() == 1 {
            head.push(b[0]);
        }
        let status = String::from_utf8_lossy(&head).lines().next().unwrap_or("").to_string();
        (c, status)
    }

    /// Somewhere to go on the loopback address - it says back what it is
    /// told, once - and the proxy, served: the network, the proxy's port,
    /// and the port of the place to go.
    async fn proxy_and_echo() -> (Net, u16, u16) {
        let echo = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let to = echo.local_addr().unwrap().port();
        tokio::spawn(async move {
            while let Ok((mut s, _)) = echo.accept().await {
                tokio::spawn(async move {
                    let mut b = [0u8; 64];
                    let n = s.read(&mut b).await.unwrap_or(0);
                    let _ = s.write_all(&b[..n]).await;
                });
            }
        });
        let net = Net::default();
        let proxy = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = proxy.local_addr().unwrap().port();
        let _ = net.0.port.set(port);
        let serving = net.clone();
        tokio::spawn(async move {
            while let Ok((s, _)) = proxy.accept().await {
                let n = serving.clone();
                tokio::spawn(async move { n.serve(s).await });
            }
        });
        (net, port, to)
    }

    /// Says `hello` through a connection the proxy carries, and hears it back.
    async fn hello(c: &mut TcpStream) {
        c.write_all(b"hello").await.unwrap();
        let mut back = [0u8; 5];
        c.read_exact(&mut back).await.unwrap();
        assert_eq!(&back, b"hello");
    }

    fn runtime() -> tokio::runtime::Runtime {
        tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap()
    }

    #[test]
    fn carries_a_tasks_connection_counted_and_refuses_the_rest() {
        runtime().block_on(async {
            let (net, port, to) = proxy_and_echo().await;
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            // (the echo's port named: not HTTPS's)
            let task = net.begin("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();

            // the task's own: through, both ways, counted
            let (mut c, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            hello(&mut c).await;
            drop(c);
            let done = loop {
                let found = net.0.recent.lock().unwrap().iter().find(|c| c.outcome == "done").cloned();
                if let Some(c) = found {
                    break c;
                }
                tokio::time::sleep(Duration::from_millis(10)).await;
            };
            assert_eq!((done.sent, done.received), (5, 5));
            assert_eq!(done.purpose.as_deref(), Some("python-env:test"));
            assert_eq!(done.host, "127.0.0.1");

            // nobody's: refused
            let (_, status) = ask(port, to, None).await;
            assert_eq!(status, "HTTP/1.1 407 Proxy Authentication Required");
            // offline: refused, even the task's own
            net.0.offline.store(true, Ordering::SeqCst);
            let (_, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 403 Forbidden");
            let blocked = net.0.recent.lock().unwrap().iter().filter(|c| c.outcome == "blocked").count();
            assert_eq!(blocked, 2);
        });
    }

    /// A proxy of the computer's settings, at a port of its own: it keeps each request's head, answers `answer`, and
    /// - that a yes - carries the connection to the port `to` here, whatever host was asked for.
    async fn outer_proxy(answer: &'static str, to: u16) -> (u16, Arc<Mutex<Vec<String>>>) {
        let outer = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = outer.local_addr().unwrap().port();
        let heads = Arc::new(Mutex::new(Vec::new()));
        let kept = heads.clone();
        tokio::spawn(async move {
            while let Ok((mut s, _)) = outer.accept().await {
                let mut head = Vec::new();
                let mut b = [0u8; 1];
                while !head.ends_with(b"\r\n\r\n") && s.read(&mut b).await.unwrap_or(0) == 1 {
                    head.push(b[0]);
                }
                kept.lock().unwrap().push(String::from_utf8(head).unwrap());
                let _ = s.write_all(answer.as_bytes()).await;
                if answer.contains(" 200 ") {
                    let mut there = TcpStream::connect(("127.0.0.1", to)).await.unwrap();
                    tokio::spawn(async move { tokio::io::copy_bidirectional(&mut s, &mut there).await });
                }
            }
        });
        (port, heads)
    }

    /// The last connection on the record, ended.
    async fn last_ended(net: &Net, host: &str) -> Connection {
        for _ in 0..500 {
            let found = net.0.recent.lock().unwrap().iter().rev().find(|c| c.host == host && c.outcome != "open").cloned();
            if let Some(c) = found {
                return c;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        panic!("{host} did not end");
    }

    #[test]
    fn goes_by_the_proxy_of_this_computers_settings_and_says_so_on_the_record() {
        runtime().block_on(async {
            let (net, port, to) = proxy_and_echo().await;
            let (outer, heads) = outer_proxy("HTTP/1.1 200 OK\r\nVia: proxy\r\n\r\n", to).await;
            let _ = net.0.rules.set(crate::sysproxy::Rules::of(&format!("http://ann:secret@127.0.0.1:{outer}"), "straight.example.net"));
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin("python-env:test", "Testing", Some(vec!["files.example.org".into(), format!("127.0.0.1:{to}")])).unwrap();

            // a host of the web: by the proxy, asked for by its name; carried both ways, counted
            let (mut c, status) = ask_for(port, "files.example.org", 443, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            hello(&mut c).await;
            drop(c);
            let done = last_ended(&net, "files.example.org").await;
            assert_eq!((done.outcome.as_str(), done.sent, done.received), ("done", 5, 5));
            assert_eq!(done.via.as_deref(), Some(format!("127.0.0.1:{outer}").as_str()));
            // (what the settings give it to say, and nothing of Meno's own)
            let said = heads.lock().unwrap().clone();
            assert_eq!(said, ["CONNECT files.example.org:443 HTTP/1.1\r\nHost: files.example.org:443\r\nProxy-Authorization: Basic YW5uOnNlY3JldA==\r\n\r\n"]);

            // this computer: straight there
            let (mut c, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            hello(&mut c).await;
            drop(c);
            assert_eq!(last_ended(&net, "127.0.0.1").await.via, None);

            // what Meno refuses never reaches it: a host not named, no task, offline
            assert_eq!(ask_for(port, "elsewhere.example.org", 443, Some(&task.token)).await.1, "HTTP/1.1 403 Forbidden");
            assert_eq!(ask_for(port, "files.example.org", 443, None).await.1, "HTTP/1.1 407 Proxy Authentication Required");
            net.0.offline.store(true, Ordering::SeqCst);
            assert_eq!(ask_for(port, "files.example.org", 443, Some(&task.token)).await.1, "HTTP/1.1 403 Forbidden");
            assert_eq!(heads.lock().unwrap().len(), 1);
            assert!(net.0.recent.lock().unwrap().iter().filter(|c| c.outcome == "blocked").all(|c| c.via.is_none()));
        });
    }

    #[test]
    fn a_proxy_that_will_not_is_said_in_words() {
        for (answer, why) in [
            ("HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Negotiate\r\n\r\n", "asks for a sign-in, which Meno cannot give"),
            ("HTTP/1.0 403 Forbidden\r\n\r\n", "refused it (403)"),
            ("no proxy\r\n\r\n", "did not answer as a proxy does"),
        ] {
            runtime().block_on(async {
                let (net, port, to) = proxy_and_echo().await;
                let (outer, heads) = outer_proxy(answer, to).await;
                let _ = net.0.rules.set(crate::sysproxy::Rules::of(&format!("127.0.0.1:{outer}"), ""));
                net.0.granted.lock().unwrap().insert("python-env:test".into());
                let task = net.begin("python-env:test", "Testing", named(&["files.example.org"])).unwrap();
                assert_eq!(ask_for(port, "files.example.org", 443, Some(&task.token)).await.1, "HTTP/1.1 502 Bad Gateway");
                let c = last_ended(&net, "files.example.org").await;
                assert_eq!((c.outcome.as_str(), c.reason), ("failed", Some(format!("this computer's proxy, 127.0.0.1:{outer}, {why}"))));
                // (the task's own token stays in Meno)
                assert!(!heads.lock().unwrap()[0].contains("Authorization"));
            });
        }
    }

    /// A name looked up in a test (`Stand`).
    fn name(net: &Net, host: &str, at: &[&str]) {
        net.0.stand.names.lock().unwrap().insert(host.into(), at.iter().map(|a| a.parse().unwrap()).collect());
    }

    #[test]
    fn a_look_up_goes_by_the_proxy_to_the_address_checked_here_and_never_inward() {
        runtime().block_on(async {
            let (net, port, to) = proxy_and_echo().await;
            let (outer, heads) = outer_proxy("HTTP/1.1 200 OK\r\n\r\n", to).await;
            let _ = net.0.rules.set(crate::sysproxy::Rules::of(&format!("127.0.0.1:{outer}"), ""));
            // (names of the web; one of this network's own, as it is and as a translator writes it; one of both; one there is not)
            name(&net, "names.example.org", &["192.0.2.7"]);
            name(&net, "both.example.org", &["2001:db8::7", "192.0.2.8"]);
            name(&net, "six.example.org", &["2001:db8::7"]);
            name(&net, "inward.example.org", &["169.254.1.2"]);
            name(&net, "translated.example.org", &["64:ff9b::a01:203"]);
            name(&net, "one-inward.example.org", &["192.0.2.7", "169.254.1.2"]);
            name(&net, "nowhere.example.org", &[]);
            let hosts = ["names.example.org", "both.example.org", "six.example.org", "inward.example.org", "translated.example.org", "one-inward.example.org", "nowhere.example.org", "unknown.example.org"];
            let purpose = "lookup:finder@names.example.org";
            net.0.granted.lock().unwrap().insert(purpose.into());
            let task = net.begin(purpose, "Looking up", named(&hosts)).unwrap();
            for host in &hosts[..3] {
                let (mut c, status) = ask_for(port, host, 443, Some(&task.token)).await;
                assert_eq!(status, "HTTP/1.1 200 Connection Established", "{host}");
                hello(&mut c).await;
                drop(c);
                let done = last_ended(&net, host).await;
                assert_eq!((done.outcome.as_str(), done.via), ("done", Some(format!("127.0.0.1:{outer}"))), "{host}");
            }
            // (never by its name, which the proxy would look up anew: at the address checked, of IPv4 where it has one)
            let asked = || heads.lock().unwrap().iter().map(|h| h.lines().next().unwrap().to_string()).collect::<Vec<_>>();
            let went = ["CONNECT 192.0.2.7:443 HTTP/1.1", "CONNECT 192.0.2.8:443 HTTP/1.1", "CONNECT [2001:db8::7]:443 HTTP/1.1"];
            assert_eq!(asked(), went);
            assert!(heads.lock().unwrap().iter().all(|h| !h.contains("example.org")));
            // (refused, or not found: the proxy is not reached, and the record does not say it went through it)
            let to_itself = "; Meno looks this host up itself, by a proxy too, to keep off this network's own computers";
            for (host, status, why) in [
                ("inward.example.org", "403 Forbidden", "an address on this computer or its own network".to_string()),
                ("translated.example.org", "403 Forbidden", "an address on this computer or its own network".to_string()),
                ("one-inward.example.org", "403 Forbidden", "an address on this computer or its own network".to_string()),
                ("nowhere.example.org", "502 Bad Gateway", "no address".to_string()),
                ("unknown.example.org", "502 Bad Gateway", format!("no such name in this test{to_itself}")),
            ] {
                assert_eq!(ask_for(port, host, 443, Some(&task.token)).await.1, format!("HTTP/1.1 {status}"), "{host}");
                let c = last_ended(&net, host).await;
                assert_eq!((c.reason, c.via), (Some(why), None), "{host}");
            }
            assert_eq!(asked(), went);
        });
    }

    #[test]
    fn nothing_of_a_name_or_a_password_in_the_settings_is_shown_or_written_however_they_are_written() {
        use crate::sysproxy::forms::{pieces_in, written};
        runtime().block_on(async {
            let (outer, heads) = outer_proxy("HTTP/1.1 407 Proxy Authentication Required\r\n\r\n", 0).await;
            let here = format!("127.0.0.1:{outer}");
            let (mut read, mut not_read) = (0, 0);
            // (every connection is to this computer: none by a form that names another)
            for form in written(&here).into_iter().filter(|f| f.read.as_ref().is_none_or(|(at, _)| *at == here)) {
                let (net, port, _) = proxy_and_echo().await;
                let path = std::env::temp_dir().join(format!("meno-net-forms-{}.jsonl", uuid::Uuid::new_v4()));
                let _ = net.0.log.set(path.clone());
                let told = net.told();
                let rules = crate::sysproxy::Rules::of(&form.text, "");
                assert_eq!(rules.via("files.example.org", 443).map(|v| v.map(|v| v.to_string())).ok(), form.read.as_ref().map(|(at, _)| Some(at.clone())), "{}", form.text);
                let _ = net.0.rules.set(rules);
                net.0.granted.lock().unwrap().insert("python-env:test".into());
                let task = net.begin("python-env:test", "Testing", named(&["files.example.org"])).unwrap();
                let before = heads.lock().unwrap().len();
                assert_eq!(ask_for(port, "files.example.org", 443, Some(&task.token)).await.1, "HTTP/1.1 502 Bad Gateway", "{}", form.text);
                let c = last_ended(&net, "files.example.org").await;
                task.finish(false);
                let went = heads.lock().unwrap().len() - before;
                match &form.read {
                    Some((_, sent)) => {
                        let why = if sent.is_some() { "did not take the name and password it is set with" } else { "asks for a sign-in, which Meno cannot give" };
                        assert_eq!((c.reason, went), (Some(format!("this computer's proxy, {here}, {why}")), 1), "{}", form.text);
                        let head = heads.lock().unwrap().last().cloned().unwrap();
                        let known = sent.map(|s| format!("Proxy-Authorization: Basic {}\r\n", encode_base64(s.as_bytes()))).unwrap_or_default();
                        assert_eq!(head, format!("CONNECT files.example.org:443 HTTP/1.1\r\nHost: files.example.org:443\r\n{known}\r\n"), "{}", form.text);
                        read += 1;
                    }
                    // (not gone round either: nothing went out)
                    None => {
                        assert_eq!((c.outcome.as_str(), c.reason.as_deref(), c.via, went), ("failed", Some("this computer's proxy setting could not be read"), None, 0), "{}", form.text);
                        not_read += 1;
                    }
                }
                // (all the window was told and all that was written; the proxy itself, times and made-up numbers aside)
                let mut said = Vec::new();
                let log = std::fs::read_to_string(&path).unwrap();
                let _ = std::fs::remove_file(&path);
                let events: Vec<serde_json::Value> = told.lock().unwrap().iter().map(|(_, v)| v.clone()).collect();
                for line in log.lines().map(|l| serde_json::from_str::<serde_json::Value>(l).unwrap()).chain(events) {
                    let mut line = if let Some(c) = line.get("connection").or(line.get("task")) { c.clone() } else { line };
                    let line = line.as_object_mut().unwrap();
                    for number in ["id", "taskId", "started", "ended"] {
                        line.remove(number);
                    }
                    said.push(serde_json::to_string(line).unwrap().replace(&here, ""));
                }
                assert!(said.len() >= 5, "{said:?}");
                assert_eq!(pieces_in(form.secret, &said.join("\n")), Vec::<String>::new(), "{}: {said:?}", form.text);
            }
            assert!(read >= 30 && not_read >= 30, "{read} {not_read}");
        });
    }

    /// A proxy of the computer's settings that takes `wait` over its `answer`, and holds the connection after it: its
    /// port, and every connection to it, with all that was said on each and whether it has been closed.
    async fn slow_proxy(wait: Duration, answer: &'static str) -> (u16, Arc<Mutex<Vec<(Vec<u8>, bool)>>>) {
        let outer = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = outer.local_addr().unwrap().port();
        let heard = Arc::new(Mutex::new(Vec::new()));
        let kept = heard.clone();
        tokio::spawn(async move {
            while let Ok((s, _)) = outer.accept().await {
                let at = {
                    let mut kept = kept.lock().unwrap();
                    kept.push((Vec::new(), false));
                    kept.len() - 1
                };
                let (mut from, mut back) = s.into_split();
                let kept = kept.clone();
                tokio::spawn(async move {
                    let mut b = [0u8; 256];
                    while let Ok(n) = from.read(&mut b).await {
                        if n == 0 {
                            break;
                        }
                        kept.lock().unwrap()[at].0.extend_from_slice(&b[..n]);
                    }
                    kept.lock().unwrap()[at].1 = true;
                });
                tokio::spawn(async move {
                    tokio::time::sleep(wait).await;
                    let _ = back.write_all(answer.as_bytes()).await;
                    tokio::time::sleep(Duration::from_secs(5)).await;
                });
            }
        });
        (port, heard)
    }

    /// Meno's proxy with a task that may reach `files.example.org`, a name of this computer here, at any of `ports`; by
    /// the proxy at `outer`, where one is given.
    async fn by_outer(outer: Option<u16>, ports: &[u16]) -> (Net, u16, TaskHandle) {
        let (net, port, _) = proxy_and_echo().await;
        if let Some(outer) = outer {
            let _ = net.0.rules.set(crate::sysproxy::Rules::of(&format!("127.0.0.1:{outer}"), ""));
        }
        name(&net, "files.example.org", &["127.0.0.1"]);
        net.0.granted.lock().unwrap().insert("python-env:test".into());
        let task = net.begin("python-env:test", "Testing", Some(ports.iter().map(|p| format!("files.example.org:{p}")).collect())).unwrap();
        (net, port, task)
    }

    #[test]
    fn a_proxys_answer_is_read_to_its_end_and_no_further_and_one_without_an_end_is_given_up() {
        runtime().block_on(async {
            // (what the host says at once, in the same breath as the proxy's yes, is the connection's)
            let (outer, _) = slow_proxy(Duration::ZERO, "HTTP/1.1 200 OK\r\nVia: proxy\r\n\r\nfirst words").await;
            let (_net, port, task) = by_outer(Some(outer), &[443]).await;
            let (mut c, status) = ask_for(port, "files.example.org", 443, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            let mut first = [0u8; 11];
            tokio::time::timeout(Duration::from_secs(3), c.read_exact(&mut first)).await.expect("the host's first words").unwrap();
            assert_eq!(&first, b"first words");
            // (40 KB of an answer and no end to it, the proxy still there; an answer that is none yet, a yes behind it)
            let endless: &'static str = Box::leak(format!("HTTP/1.1 200 OK\r\n{}", "X-Long: 0123456789\r\n".repeat(2000)).into_boxed_str());
            for (answer, why) in [(endless, "did not answer as a proxy does"), ("HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 200 OK\r\n\r\n", "refused it (100)"), ("HTTP/1.1 199 Wait\r\n\r\n", "refused it (199)")] {
                let (outer, _) = slow_proxy(Duration::ZERO, answer).await;
                let (net, port, task) = by_outer(Some(outer), &[443]).await;
                net.0.stand.most_ms.store(3000, Ordering::Relaxed);
                assert_eq!(ask_for(port, "files.example.org", 443, Some(&task.token)).await.1, "HTTP/1.1 502 Bad Gateway", "{why}");
                assert_eq!(last_ended(&net, "files.example.org").await.reason, Some(format!("this computer's proxy, 127.0.0.1:{outer}, {why}")));
            }
        });
    }

    #[test]
    fn what_takes_too_long_is_given_up_and_said_and_settings_not_read_in_time_are_not_gone_round() {
        runtime().block_on(async {
            let script = "; this computer finds its proxy by a script, which Meno does not read";
            // (what each waits for does not come: it is given up)
            let late = |net: &Net| net.0.stand.most_ms.store(700, Ordering::Relaxed);
            let failed = |net: Net, port: u16, task: TaskHandle, to: u16| async move {
                let asked = tokio::time::timeout(Duration::from_secs(15), ask_for(port, "files.example.org", to, Some(&task.token))).await;
                assert_eq!(asked.expect("given up").1, "HTTP/1.1 502 Bad Gateway");
                let c = last_ended(&net, "files.example.org").await;
                (c.reason.unwrap(), c.via)
            };
            // the settings: the host is there to be reached, and is not
            let (host, heard) = slow_proxy(Duration::ZERO, "").await;
            let (net, port, task) = by_outer(None, &[host]).await;
            let _ = net.0.rules.set(Default::default());
            late(&net);
            net.0.stand.slow_rules.store(true, Ordering::SeqCst);
            assert_eq!(failed(net, port, task, host).await, ("this computer's proxy setting could not be read".into(), None));
            assert!(heard.lock().unwrap().is_empty(), "gone straight there");
            // the proxy's answer
            let (outer, _) = slow_proxy(Duration::from_secs(60), "HTTP/1.1 200 OK\r\n\r\n").await;
            let (net, port, task) = by_outer(Some(outer), &[443]).await;
            late(&net);
            let at = format!("127.0.0.1:{outer}");
            assert_eq!(failed(net, port, task, 443).await, (format!("this computer's proxy, {at}, did not answer: timed out"), Some(at)));
            // the host's name, straight there: a script's proxy, or none
            for (rules, why) in [(crate::sysproxy::Rules::by_script(), format!("timed out{script}")), (Default::default(), "timed out".into())] {
                let (net, port, task) = by_outer(None, &[443]).await;
                let _ = net.0.rules.set(rules);
                late(&net);
                net.0.stand.slow_names.store(true, Ordering::SeqCst);
                assert_eq!(failed(net, port, task, 443).await, (why, None));
            }
            // the name of a role's host, by a proxy
            let (net, port, _) = by_outer(Some(outer), &[443]).await;
            late(&net);
            net.0.stand.slow_names.store(true, Ordering::SeqCst);
            net.0.granted.lock().unwrap().insert("lookup:finder@files.example.org".into());
            let task = net.begin("lookup:finder@files.example.org", "Looking up", named(&["files.example.org"])).unwrap();
            let why = "timed out; Meno looks this host up itself, by a proxy too, to keep off this network's own computers";
            assert_eq!(failed(net, port, task, 443).await, (why.into(), None));
        });
    }

    #[test]
    fn a_connection_that_fails_straight_there_says_that_a_script_was_not_read_and_an_exception_holds_for_its_port() {
        runtime().block_on(async {
            for purpose in ["python-env:test", "lookup:finder@nowhere.example.org"] {
                let (net, port, _) = proxy_and_echo().await;
                let _ = net.0.rules.set(crate::sysproxy::Rules::by_script());
                net.0.granted.lock().unwrap().insert(purpose.into());
                let task = net.begin(purpose, "Testing", named(&["nowhere.example.org"])).unwrap();
                assert_eq!(ask_for(port, "nowhere.example.org", 443, Some(&task.token)).await.1, "HTTP/1.1 502 Bad Gateway");
                let c = last_ended(&net, "nowhere.example.org").await;
                assert_eq!(c.reason.as_deref(), Some("no such name in this test; this computer finds its proxy by a script, which Meno does not read"), "{purpose}");
            }
            // (excepted at the echo's port alone: straight there, and by the proxy at another)
            let (outer, heads) = outer_proxy("HTTP/1.1 503 Service Unavailable\r\n\r\n", 0).await;
            let to = echoes().await;
            let (net, port, task) = by_outer(None, &[to, 443]).await;
            let _ = net.0.rules.set(crate::sysproxy::Rules::of(&format!("127.0.0.1:{outer}"), &format!("files.example.org:{to}")));
            let (mut c, _) = ask_for(port, "files.example.org", to, Some(&task.token)).await;
            hello(&mut c).await;
            drop(c);
            assert_eq!((last_ended(&net, "files.example.org").await.via, heads.lock().unwrap().len()), (None, 0));
            assert_eq!(ask_for(port, "files.example.org", 443, Some(&task.token)).await.1, "HTTP/1.1 502 Bad Gateway");
            assert_eq!(heads.lock().unwrap().len(), 1);
        });
    }

    /// Where a connection being opened waits.
    #[derive(Clone, Copy, Debug, PartialEq)]
    enum Waits {
        /// For this computer's settings, which name a proxy; or name none.
        Settings,
        SettingsStraight,
        /// For its host's name, which a role has looked up here; or as it goes straight there.
        Name,
        NameStraight,
        /// For the name of the proxy.
        ProxysName,
        /// For the proxy's answer.
        Answer,
    }

    /// `withdraw` done during each wait of a connection being opened, on a task begun under way (not `at_rest`) or
    /// at rest: nothing goes out from then on, the client is told no at once, and the record says why - `ended`, its
    /// outcome, reason and what stopped it. Its run ends as `run` has it: that of a task at rest, and that of one begun
    /// under way, which its program then says has failed.
    fn nothing_goes_once(withdraw: fn(&Net, &mut Option<TaskHandle>), ended: (&'static str, &'static str, Option<&'static str>), at_rest: &'static [bool], run: Option<(&'static str, Option<&'static str>)>) {
        runtime().block_on(async {
            let mut all = Vec::new();
            for waits in [Waits::Settings, Waits::SettingsStraight, Waits::Name, Waits::NameStraight, Waits::ProxysName, Waits::Answer] {
                for &rests in at_rest {
                    all.push(tokio::spawn(async move {
                        let case = format!("{waits:?}, at rest: {rests}");
                        let (net, port, _) = proxy_and_echo().await;
                        let told = net.told();
                        let (outer, heard) = slow_proxy(Duration::from_secs(if waits == Waits::Answer { 60 } else { 0 }), "HTTP/1.1 200 OK\r\n\r\n").await;
                        let straight = matches!(waits, Waits::SettingsStraight | Waits::NameStraight);
                        // (going straight there, the host is where the slow proxy stands: whatever comes there is heard)
                        let to = if straight { outer } else { 443 };
                        let proxy = if waits == Waits::ProxysName { format!("proxy.example.org:{outer}") } else { format!("127.0.0.1:{outer}") };
                        let _ = net.0.rules.set(if straight { Default::default() } else { crate::sysproxy::Rules::of(&proxy, "") });
                        name(&net, "proxy.example.org", &["127.0.0.1"]);
                        name(&net, "files.example.org", &[if straight { "127.0.0.1" } else { "192.0.2.7" }]);
                        match waits {
                            Waits::Settings | Waits::SettingsStraight => net.0.stand.slow_rules.store(true, Ordering::SeqCst),
                            Waits::Answer => {}
                            _ => net.0.stand.slow_names.store(true, Ordering::SeqCst),
                        }
                        let purpose = if waits == Waits::Name { "lookup:finder@files.example.org" } else { "python-env:test" };
                        net.0.granted.lock().unwrap().insert(purpose.into());
                        let hosts = Some(vec![format!("files.example.org:{to}")]);
                        let mut task = Some(if rests { net.begin_resting(purpose, "Testing", hosts) } else { net.begin(purpose, "Testing", hosts) }.unwrap());
                        let token = task.as_ref().unwrap().token.clone();
                        if rests {
                            task.as_ref().unwrap().resume();
                        }
                        let asking = tokio::spawn(async move { ask_for(port, "files.example.org", to, Some(&token)).await });
                        // (waiting: the client told nothing yet, and nothing gone out but, where the proxy was asked, that)
                        let asked = b"CONNECT files.example.org:443 HTTP/1.1\r\nHost: files.example.org:443\r\n\r\n".to_vec();
                        let before = if waits == Waits::Answer { vec![asked] } else { Vec::new() };
                        let said = || heard.lock().unwrap().iter().map(|(said, _)| said.clone()).collect::<Vec<_>>();
                        till(|| if waits == Waits::Answer { said() == before } else { net.0.stand.waited.load(Ordering::SeqCst) == 1 }).await;
                        assert!(!asking.is_finished(), "{case}");
                        assert_eq!((said(), net.0.stand.waited.load(Ordering::SeqCst)), (before.clone(), (waits != Waits::Answer) as u64), "{case}");
                        withdraw(&net, &mut task);
                        let since = Instant::now();
                        let (mut c, status) = asking.await.unwrap();
                        assert_eq!(status, "HTTP/1.1 403 Forbidden", "{case}");
                        assert!(since.elapsed() < Duration::from_secs(15), "{case}: waited on for {:?}", since.elapsed());
                        // (what its client says after goes nowhere, and nothing comes of what was waited for, there now)
                        let _ = c.write_all(b"hello").await;
                        net.0.stand.slow_rules.store(false, Ordering::SeqCst);
                        net.0.stand.slow_names.store(false, Ordering::SeqCst);
                        till(|| heard.lock().unwrap().iter().all(|(_, closed)| *closed)).await;
                        tokio::time::sleep(Duration::from_millis(300)).await;
                        assert_eq!(said(), before, "{case}");
                        assert!(heard.lock().unwrap().iter().all(|(_, closed)| *closed), "{case}: the proxy still held");
                        let line = last_ended(&net, "files.example.org").await;
                        assert_eq!((line.outcome.as_str(), line.reason.as_deref().unwrap(), line.stopped.as_deref()), ended, "{case}");
                        assert_eq!((line.sent, line.received), (0, 0), "{case}");
                        // (by the proxy, only where it was gone to)
                        let by = matches!(waits, Waits::ProxysName | Waits::Answer).then_some(proxy);
                        assert_eq!(line.via, by, "{case}");
                        if let Some(run) = run {
                            match &task {
                                Some(task) if rests => task.rest(),
                                Some(_) => task.take().unwrap().finish(false),
                                None => {}
                            }
                            till(|| net.running() == 0).await;
                            let last = spells_told(&told).last().cloned().unwrap();
                            assert_eq!((last["outcome"].as_str().unwrap(), last["stopped"].as_str()), run, "{case}");
                        }
                    }));
                }
            }
            for one in all {
                one.await.unwrap();
            }
        });
    }

    #[test]
    fn nothing_goes_out_once_meno_is_offline_while_a_connection_is_being_opened() {
        nothing_goes_once(|net, _| net.0.offline.store(true, Ordering::SeqCst), ("blocked", "Meno is offline", Some("offline")), &[false, true], Some(("done", Some("offline"))));
    }

    #[test]
    fn nothing_goes_out_once_its_yes_is_withdrawn_while_a_connection_is_being_opened() {
        let withdraw = |net: &Net, _: &mut Option<TaskHandle>| {
            net.revoke("python-env:test");
            net.revoke("lookup:finder@files.example.org");
        };
        nothing_goes_once(withdraw, ("blocked", "not allowed to use the network", Some("withdrawn")), &[false, true], Some(("done", Some("withdrawn"))));
    }

    #[test]
    fn nothing_goes_out_once_its_task_has_ended_while_a_connection_is_being_opened() {
        // (it ended with its task: no refusal, as nobody refused it)
        nothing_goes_once(|_, task| task.take().unwrap().finish(true), ("done", "its task had ended", None), &[false, true], Some(("done", None)));
    }

    #[test]
    fn nothing_goes_out_once_what_was_asked_is_taken_back_while_a_connection_is_being_opened() {
        nothing_goes_once(|_, task| task.as_ref().unwrap().take_back(), ("done", "stopped by you", Some("person")), &[true], Some(("done", Some("person"))));
    }

    #[test]
    fn a_connection_asked_for_while_it_may_not_go_is_refused_and_its_run_failed_not_stopped() {
        runtime().block_on(async {
            for offline in [true, false] {
                let (net, port, to) = proxy_and_echo().await;
                let told = net.told();
                net.0.granted.lock().unwrap().insert("python-env:test".into());
                let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
                let why = if offline {
                    net.0.offline.store(true, Ordering::SeqCst);
                    "Meno is offline"
                } else {
                    net.revoke("python-env:test");
                    "not allowed to use the network"
                };
                assert_eq!(ask(port, to, Some(&task.token)).await.1, "HTTP/1.1 403 Forbidden");
                let line = last_ended(&net, "127.0.0.1").await;
                assert_eq!((line.outcome.as_str(), line.reason.as_deref(), line.stopped), ("blocked", Some(why), None));
                till(|| net.running() == 0).await;
                let last = spells_told(&told).last().cloned().unwrap();
                assert_eq!((last["outcome"].as_str(), last["stopped"].as_str()), (Some("failed"), None), "{last}");
            }
        });
    }

    #[test]
    fn a_task_under_way_that_fails_once_the_chemist_has_stopped_it_says_so_and_one_that_went_on_ends_as_it_did() {
        runtime().block_on(async {
            for offline in [true, false] {
                let (kind, said) = if offline { ("offline", "stopped: Meno is offline") } else { ("withdrawn", "stopped: no longer allowed") };
                // (what comes after the cut: it fails; it tries again and fails; it is let go on, and fails of itself; it did not need it)
                for (tries, goes_on, failed, ends) in [
                    (false, false, true, ("done", Some(said), Some(kind))),
                    (true, false, true, ("done", Some(said), Some(kind))),
                    (true, true, true, ("failed", Some("no room left"), None)),
                    (true, false, false, ("done", None, None)),
                ] {
                    let case = format!("offline: {offline}, tries again: {tries}, goes on: {goes_on}, failed: {failed}");
                    let (net, port, _) = proxy_and_echo().await;
                    let to = echoes().await;
                    let told = net.told();
                    let path = std::env::temp_dir().join(format!("meno-net-stopped-{}.jsonl", uuid::Uuid::new_v4()));
                    let _ = net.0.log.set(path.clone());
                    let allow = |yes: bool| {
                        net.0.offline.store(offline && !yes, Ordering::SeqCst);
                        if yes { net.allow("python-env:test") } else if !offline { net.revoke("python-env:test") }
                    };
                    allow(true);
                    let task = net.begin("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
                    let (mut c, _) = ask(port, to, Some(&task.token)).await;
                    hello(&mut c).await;
                    allow(false);
                    c.write_all(b"hello").await.unwrap();
                    assert!(cut(&mut c).await, "{case}");
                    // (its program tries again: not let out, and by the same switch - no refusal of anybody's on its card)
                    if tries {
                        assert_eq!(ask(port, to, Some(&task.token)).await.1, "HTTP/1.1 403 Forbidden", "{case}");
                    }
                    let cuts = 1 + tries as usize;
                    till(|| net.0.recent.lock().unwrap().iter().filter(|c| c.outcome == "blocked").count() == cuts).await;
                    let lines: Vec<_> = net.0.recent.lock().unwrap().iter().map(|c| (c.outcome.clone(), c.stopped.clone())).collect();
                    assert_eq!(lines, vec![("blocked".to_string(), Some(kind.to_string())); cuts], "{case}");
                    if goes_on {
                        allow(true);
                        let (mut c, _) = ask(port, to, Some(&task.token)).await;
                        hello(&mut c).await;
                    }
                    if failed { task.fail("no room left") } else { task.finish(true) }
                    let last = spells_told(&told).last().cloned().unwrap();
                    assert_eq!((last["outcome"].as_str().unwrap(), last["reason"].as_str(), last["stopped"].as_str()), ends, "{case}");
                    // (the file has the task as the window was told of it, and beside it what its program said went wrong, where that is not in it)
                    let log = std::fs::read_to_string(&path).unwrap();
                    let _ = std::fs::remove_file(&path);
                    let kept = log.lines().map(|l| serde_json::from_str::<serde_json::Value>(l).unwrap()).rfind(|l| l.get("task").is_some()).unwrap();
                    assert_eq!((&kept["task"], kept.get("failed").and_then(|f| f.as_str())), (&last, (failed && !goes_on).then_some("no room left")), "{case}");
                }
            }
        });
    }

    #[test]
    fn what_stopped_a_task_under_way_is_known_before_its_program_is_told_no() {
        runtime().block_on(async {
            // (many times over: the program, on a thread of its own, fails the moment it hears the no)
            for n in 0..60 {
                let (net, port, _) = proxy_and_echo().await;
                let told = net.told();
                net.allow("python-env:test");
                let task = net.begin("python-env:test", "Testing", named(&["files.example.org"])).unwrap();
                net.0.offline.store(true, Ordering::SeqCst);
                let program = std::thread::spawn(move || {
                    let mut c = std::net::TcpStream::connect(("127.0.0.1", port)).unwrap();
                    c.set_read_timeout(Some(Duration::from_secs(10))).unwrap();
                    let known = encode_base64(format!("meno:{}", task.token).as_bytes());
                    c.write_all(format!("CONNECT files.example.org:443 HTTP/1.1\r\nProxy-Authorization: Basic {known}\r\n\r\n").as_bytes()).unwrap();
                    let mut no = [0u8; 12];
                    std::io::Read::read_exact(&mut c, &mut no).unwrap();
                    task.fail("it could not be fetched");
                    no
                });
                till(|| program.is_finished()).await;
                assert_eq!(&program.join().unwrap(), b"HTTP/1.1 403");
                let last = spells_told(&told).last().cloned().unwrap();
                assert_eq!((last["outcome"].as_str(), last["reason"].as_str(), last["stopped"].as_str()), (Some("done"), Some("stopped: Meno is offline"), Some("offline")), "{n}");
            }
        });
    }

    /// Withdrawn in the moment the name of the host - or, `by_proxy`, that of the proxy - has been looked up: what was
    /// looked up is not reached. (the look-up's own last look lets it go; the look after it is the first that does not)
    fn not_reached_once_looked_up(by_proxy: bool) {
        runtime().block_on(async {
            let there = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
            there.set_nonblocking(true).unwrap();
            let at = there.local_addr().unwrap().port();
            let net = Net::default();
            let _ = net.0.rules.set(if by_proxy { crate::sysproxy::Rules::of(&format!("proxy.example.org:{at}"), "") } else { Default::default() });
            name(&net, if by_proxy { "proxy.example.org" } else { "files.example.org" }, &["127.0.0.1"]);
            let gone = Refusal { status: "403 Forbidden", why: "gone", stop: None };
            let looks = AtomicU64::new(0);
            let look = || (net.0.stand.looked_up.load(Ordering::SeqCst) == 1 && looks.fetch_add(1, Ordering::SeqCst) > 0).then_some(gone);
            let request = parse_request(&format!("CONNECT files.example.org:{at} HTTP/1.1\r\n\r\n")).unwrap();
            net.note_blocked("files.example.org", None, "");
            let mut c = net.0.recent.lock().unwrap().pop().unwrap();
            assert_eq!(net.reach(&request, None, &look, &mut c).await.err(), Some(NotOpened::Refused(gone)));
            assert_eq!((c.via.is_some(), net.0.stand.looked_up.load(Ordering::SeqCst)), (by_proxy, 1));
            assert!(there.accept().is_err(), "reached all the same");
        });
    }

    #[test]
    fn a_host_whose_name_was_looked_up_as_it_was_withdrawn_is_not_reached() {
        not_reached_once_looked_up(false);
    }

    #[test]
    fn a_proxy_whose_name_was_looked_up_as_it_was_withdrawn_is_not_reached() {
        not_reached_once_looked_up(true);
    }

    #[test]
    fn a_step_is_not_begun_where_it_may_not_go_and_nothing_comes_of_one_done_as_it_was_withdrawn() {
        runtime().block_on(async {
            let gone = Refusal { status: "403 Forbidden", why: "gone", stop: None };
            let off = AtomicBool::new(true);
            let refused = || off.load(Ordering::SeqCst).then_some(gone);
            // (not begun at all)
            let begun = AtomicBool::new(false);
            assert_eq!(step(&refused, async { begun.store(true, Ordering::SeqCst); Ok(1) }).await, Err(NotOpened::Refused(gone)));
            assert!(!begun.load(Ordering::SeqCst));
            // (withdrawn in the very moment it was done, well or not)
            for done in [Ok(1), Err("broke".to_string())] {
                off.store(false, Ordering::SeqCst);
                assert_eq!(step(&refused, async { off.store(true, Ordering::SeqCst); done }).await, Err(NotOpened::Refused(gone)));
            }
            off.store(false, Ordering::SeqCst);
            assert_eq!(step(&refused, async { Ok(1) }).await, Ok(1));
            assert_eq!(step(&refused, async { Err::<u8, _>("broke".to_string()) }).await, Err(NotOpened::Failed("broke".into())));
            // (each address tried only while it may go: the first refuses as it is withdrawn, the second is never reached)
            let there = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
            let shut = { TcpListener::bind(("127.0.0.1", 0)).await.unwrap().local_addr().unwrap() };
            let to = [shut, there.local_addr().unwrap()];
            assert!(dial(&refused, &to).await.is_ok(), "the second, where the first is shut");
            let looked = AtomicU64::new(0);
            // (the first look lets the first address go, the look after it no more)
            let after_one = || (looked.fetch_add(1, Ordering::SeqCst) > 0).then_some(gone);
            assert_eq!(dial(&after_one, &to).await.err(), Some(NotOpened::Refused(gone)));
        });
    }

    #[test]
    fn an_open_connection_of_a_task_under_way_carries_nothing_more_once_offline_or_its_yes_withdrawn_and_its_last_words_after_its_end() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let to = echoes().await;
            for offline in [true, false] {
                net.0.granted.lock().unwrap().insert("python-env:test".into());
                let task = net.begin("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
                let (mut c, _) = ask(port, to, Some(&task.token)).await;
                hello(&mut c).await;
                let (why, kind) = if offline {
                    net.0.offline.store(true, Ordering::SeqCst);
                    ("Meno is offline", "offline")
                } else {
                    net.revoke("python-env:test");
                    ("not allowed to use the network", "withdrawn")
                };
                c.write_all(b"hello").await.unwrap();
                assert!(cut(&mut c).await, "carried on (offline: {offline})");
                let line = last_ended(&net, "127.0.0.1").await;
                assert_eq!((line.outcome.as_str(), line.sent, line.received, line.reason.as_deref(), line.stopped.as_deref()), ("blocked", 5, 5, Some(why), Some(kind)));
                net.0.offline.store(false, Ordering::SeqCst);
                net.0.recent.lock().unwrap().clear();
            }
            // (its task ended, its client closing after it: as ever, and no refusal on the record)
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            let (mut c, _) = ask(port, to, Some(&task.token)).await;
            hello(&mut c).await;
            task.finish(true);
            hello(&mut c).await;
            drop(c);
            let line = last_ended(&net, "127.0.0.1").await;
            assert_eq!((line.outcome.as_str(), line.sent, line.received), ("done", 10, 10));
        });
    }

    #[test]
    fn a_proxy_that_is_meno_itself_is_passed_by_and_what_meno_does_not_read_is_said() {
        let net = Net::default();
        let _ = net.0.port.set(4567);
        let by = |proxy: &str| net.by_way_of(&crate::sysproxy::Rules::of(proxy, ""), "files.example.org", 443).unwrap().map(|v| v.to_string());
        for meno in ["http://meno:token@127.0.0.1:4567", "127.1:4567", "localhost.:4567", "0.0.0.0:4567", "[::ffff:127.0.0.1]:4567"] {
            assert_eq!(by(meno), None, "{meno}");
        }
        assert_eq!(by("127.0.0.1:4568").as_deref(), Some("127.0.0.1:4568"));
        let (named, by_script) = (Default::default(), crate::sysproxy::Rules::by_script());
        assert_eq!(straight_failed("timed out", &by_script), "timed out; this computer finds its proxy by a script, which Meno does not read");
        assert_eq!(straight_failed("timed out", &named), "timed out");
        assert_eq!(not_looked_up("no such host", false, &by_script), "no such host; this computer finds its proxy by a script, which Meno does not read");
        assert_eq!(not_looked_up("no such host", false, &named), "no such host");
        assert_eq!(not_looked_up("no such host", true, &named), "no such host; Meno looks this host up itself, by a proxy too, to keep off this network's own computers");
    }

    #[test]
    fn carries_a_task_only_to_the_hosts_its_consent_named() {
        runtime().block_on(async {
            let (net, port, to) = proxy_and_echo().await;
            net.0.granted.lock().unwrap().insert("python-env:test".into());

            // a host named: through
            let task = net.begin("python-env:test", "Testing", Some(vec!["pypi.org".into(), format!("127.0.0.1:{to}")])).unwrap();
            let (mut c, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            hello(&mut c).await;
            drop(c);
            task.finish(true);

            // one not named: refused before anything is reached, and on the record as blocked
            let task = net.begin("python-env:test", "Testing", named(&["pypi.org", ".hf.co"])).unwrap();
            let (_, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 403 Forbidden");
            // (nor the name a leading dot is put before: the hosts under it alone)
            let (_, status) = ask_for(port, "hf.co", 443, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 403 Forbidden");
            let blocked: Vec<Connection> = net.0.recent.lock().unwrap().iter().filter(|c| c.outcome == "blocked").cloned().collect();
            assert_eq!(blocked.len(), 2);
            for (c, host) in blocked.iter().zip(["127.0.0.1", "hf.co"]) {
                assert_eq!(c.host, host);
                assert_eq!(c.purpose.as_deref(), Some("python-env:test"));
                assert_eq!(c.reason.as_deref(), Some("not a host its consent named"));
            }
            task.finish(true);

            // a host named, at a port not named for it: refused
            let task = net.begin("python-env:test", "Testing", named(&["127.0.0.1"])).unwrap();
            let (_, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 403 Forbidden");
            let why: Vec<Option<String>> = net.0.recent.lock().unwrap().iter().filter(|c| c.outcome == "blocked").map(|c| c.reason.clone()).collect();
            assert_eq!(why[2..], [Some("not a port its consent named".to_string())]);
            task.finish(true);
        });
    }

    #[test]
    fn takes_a_plugins_role_that_goes_out_to_the_web_alone() {
        runtime().block_on(async {
            let (net, port, to) = proxy_and_echo().await;
            // (a lookup's task, its consent naming this computer by address and by name: neither reached)
            let purpose = crate::model::Hosted::Names.purpose("finder", &["names.example.org".into()]);
            net.0.granted.lock().unwrap().insert(purpose.clone());
            let task = net.begin(&purpose, "finder: looking names up", Some(vec![format!("127.0.0.1:{to}"), format!("localhost:{to}")])).unwrap();
            for host in ["127.0.0.1", "localhost"] {
                let (_, status) = ask_for(port, host, to, Some(&task.token)).await;
                assert_eq!(status, "HTTP/1.1 403 Forbidden", "{host}");
            }
            let why: Vec<Option<String>> = net.0.recent.lock().unwrap().iter().filter(|c| c.outcome == "blocked").map(|c| c.reason.clone()).collect();
            assert_eq!(why, vec![Some("an address on this computer or its own network".to_string()); 2]);
            task.finish(true);
            // (the same address for a task of Meno's own that names it: through, as before)
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            let (mut c, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            hello(&mut c).await;
            task.finish(true);
        });
    }

    #[test]
    fn knows_an_address_on_this_computer_or_its_own_network() {
        for a in ["127.0.0.1", "127.8.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "0.1.2.3", "100.64.0.1", "255.255.255.255", "224.0.0.1", "::1", "::", "fe80::1", "fd00::1", "fc00::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1"] {
            assert!(inward(a.parse().unwrap()), "{a}");
        }
        // (an IPv4 one of them inside an IPv6 one, and those of a site)
        for a in ["64:ff9b::a01:203", "64:ff9b::7f00:1", "64:ff9b::c0a8:101", "2002:a01:203::1", "2002:7f00:1::", "2002:c0a8:101:5::9", "::a01:203", "::c0a8:101", "::169.254.1.2", "fec0::1", "feff::1", "::ffff:0:a01:203", "::ffff:0:7f00:1", "::ffff:0:c0a8:101"] {
            assert!(inward(a.parse().unwrap()), "{a}");
        }
        // (all that a network's own translator writes, whatever it stands for)
        for a in ["64:ff9b:1::a01:203", "64:ff9b:1::c633:6407", "64:ff9b:1::", "64:ff9b:1:a01:2:300::", "64:ff9b:1:ffff:ffff:ffff:ffff:ffff"] {
            assert!(inward(a.parse().unwrap()), "{a}");
        }
        for a in ["198.51.100.7", "203.0.113.9", "100.128.0.1", "172.32.0.1", "2001:db8::1", "::ffff:198.51.100.7", "64:ff9b::c633:6407", "2002:c633:6407::1", "::198.51.100.7", "64:ff9c::a01:203", "ff:9b::a01:203", "2003:a01:203::1", "::ffff:0:c633:6407", "::fffe:0:a01:203", "::1:ffff:0:a01:203", "64:ff9b:2::a01:203", "64:ff9c:1::a01:203"] {
            assert!(!inward(a.parse().unwrap()), "{a}");
        }
    }

    #[test]
    fn puts_a_connection_refused_for_its_host_on_the_record_with_why() {
        let path = std::env::temp_dir().join(format!("meno-net-hosts-{}.jsonl", uuid::Uuid::new_v4()));
        runtime().block_on(async {
            let (net, port, to) = proxy_and_echo().await;
            let _ = net.0.log.set(path.clone());
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin("python-env:test", "Testing", named(&["pypi.org"])).unwrap();
            let (_, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 403 Forbidden");
            task.finish(true);
        });
        let text = std::fs::read_to_string(&path).unwrap();
        let _ = std::fs::remove_file(&path);
        let entries: Vec<serde_json::Value> = text.lines().map(|l| serde_json::from_str(l).unwrap()).collect();
        let c = entries.iter().find_map(|e| e.get("connection")).expect("the connection, on the record");
        assert_eq!((c["host"].as_str(), c["outcome"].as_str()), (Some("127.0.0.1"), Some("blocked")));
        assert_eq!(c["reason"], "not a host its consent named");
        // (and the task, with the hosts its consent named)
        assert_eq!(entries[0]["task"]["hosts"], serde_json::json!(["pypi.org"]));
    }

    #[test]
    fn routes_a_child_that_needs_no_network_to_the_proxy_without_a_token() {
        let net = Net::default();
        let _ = net.0.port.set(4567);
        let mut cmd = Command::new("true");
        net.route_nowhere(&mut cmd);
        let proxy = cmd
            .get_envs()
            .find(|(k, _)| k.to_string_lossy().eq_ignore_ascii_case("HTTPS_PROXY"))
            .and_then(|(_, v)| v)
            .map(|v| v.to_string_lossy().into_owned());
        assert_eq!(proxy.as_deref(), Some("http://127.0.0.1:4567"));
    }

    /// The proxy a command was pointed at, by `HTTPS_PROXY` whatever its case.
    fn proxy_of(cmd: &Command) -> Option<String> {
        cmd.get_envs()
            .find(|(k, _)| k.to_string_lossy().eq_ignore_ascii_case("HTTPS_PROXY"))
            .and_then(|(_, v)| v)
            .map(|v| v.to_string_lossy().into_owned())
    }

    #[test]
    fn points_a_child_at_no_port_at_all_while_the_proxy_is_not_up() {
        // (not left without a proxy, to go out on its own)
        let net = Net::default();
        let mut nowhere = Command::new("true");
        net.route_nowhere(&mut nowhere);
        assert_eq!(proxy_of(&nowhere).as_deref(), Some("http://127.0.0.1:0"));
        net.0.granted.lock().unwrap().insert("python-env:test".into());
        let task = net.begin("python-env:test", "Testing", named(&["pypi.org"])).unwrap();
        let mut routed = Command::new("true");
        task.route(&mut routed);
        assert!(proxy_of(&routed).unwrap().ends_with("@127.0.0.1:0"));
    }

    #[test]
    fn knows_its_port_once_bound() {
        let net = Net::default();
        let listener = net.bind().expect("a port on the loopback address");
        let port = listener.local_addr().unwrap().port();
        let mut cmd = Command::new("true");
        net.route_nowhere(&mut cmd);
        assert_eq!(proxy_of(&cmd), Some(format!("http://127.0.0.1:{port}")));
    }

    #[test]
    fn takes_offline_mode_and_what_was_allowed_from_the_saved_settings() {
        let dir = std::env::temp_dir().join(format!("meno-net-settings-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("settings.json");

        let offline = Net::default();
        std::fs::write(
            &path,
            r#"{"format":1,"network":{"offline":true,"granted":["app-update","python-env:chem","Not A Purpose!","lookup:finder@a.example.org,names.example.org","model:talker@api.example.com","lookup:finder@x y.org"]}}"#,
        )
        .unwrap();
        offline.load_settings(&path);
        assert!(offline.offline());
        assert!(offline.allowed("app-update") && offline.allowed("python-env:chem"));
        assert!(!offline.allowed("Not A Purpose!"));
        // a plugin's role's yes, its hosts in its purpose: kept as the window keeps it (appSettings `acceptNetwork`)
        assert!(offline.allowed("lookup:finder@a.example.org,names.example.org"));
        assert!(offline.allowed("model:talker@api.example.com"));
        assert!(!offline.allowed("lookup:finder@x y.org"));
        // offline, not even what was allowed goes out
        assert!(offline.begin("app-update", "Updating", named(&["github.com"])).is_err());

        // missing or unreadable: the defaults, as the window takes them
        for text in [None, Some("not json"), Some(r#"{"network":{"offline":"yes"}}"#)] {
            let net = Net::default();
            match text {
                Some(text) => std::fs::write(&path, text).unwrap(),
                None => {
                    let _ = std::fs::remove_file(&path);
                }
            }
            net.load_settings(&path);
            assert!(!net.offline(), "{text:?}");
            assert!(!net.allowed("app-update"), "{text:?}");
            assert!(net.begin("app-update", "Updating", named(&["github.com"])).is_err(), "{text:?}");
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn routes_a_child_through_the_proxy_with_its_token() {
        let net = Net::default();
        let _ = net.0.port.set(4567);
        net.0.granted.lock().unwrap().insert("python-env:test".into());
        let task = net.begin("python-env:test", "Testing", named(&["pypi.org"])).unwrap();
        let mut cmd = Command::new("true");
        task.route(&mut cmd);
        // by name, whatever its case: on Windows HTTPS_PROXY and
        // https_proxy are one variable
        let env: HashMap<_, _> = cmd
            .get_envs()
            .map(|(k, v)| {
                let name = k.to_string_lossy().to_uppercase();
                (name, v.map(|v| v.to_string_lossy().into_owned()))
            })
            .collect();
        let proxy = env["HTTPS_PROXY"].clone().unwrap();
        assert!(proxy.starts_with("http://meno:") && proxy.ends_with("@127.0.0.1:4567"));
        for name in ["HTTP_PROXY", "ALL_PROXY"] {
            assert_eq!(env[name].as_ref(), Some(&proxy), "{name}");
        }
        assert_eq!(env["NO_PROXY"].as_deref(), Some("localhost,127.0.0.1,::1"));
        // elsewhere the lower-case names are set too, as some programs read only those
        if !cfg!(windows) {
            let lower: Vec<_> = cmd.get_envs().map(|(k, _)| k.to_string_lossy().into_owned()).collect();
            assert!(lower.iter().any(|k| k == "https_proxy"));
        }
    }

    /// The tasks the window was told of, by id, each as last told, in the order they were first told.
    fn spells_told(told: &Mutex<Vec<(String, serde_json::Value)>>) -> Vec<serde_json::Value> {
        let mut out: Vec<serde_json::Value> = Vec::new();
        for (_, t) in told.lock().unwrap().iter().filter(|(e, _)| e == "net:task") {
            match out.iter_mut().find(|o| o["id"] == t["id"]) {
                Some(o) => *o = t.clone(),
                None => out.push(t.clone()),
            }
        }
        out
    }

    /// Waits, a little at a time, till `what` holds - or a while has gone.
    async fn till(what: impl Fn() -> bool) {
        for _ in 0..500 {
            if what() {
                return;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    }

    #[test]
    fn a_connection_on_a_task_at_rest_begins_a_spell_of_it_shown_and_on_the_record_till_it_closes() {
        runtime().block_on(async {
            let (net, port, to) = proxy_and_echo().await;
            let told = net.told();
            let path = std::env::temp_dir().join(format!("meno-net-rest-{}.jsonl", uuid::Uuid::new_v4()));
            let _ = net.0.log.set(path.clone());
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            assert_eq!((net.running(), spells_told(&told).len()), (0, 0));

            // (reached out unasked: a spell of its own, told as begun, the connection under it)
            let (mut c, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            let spells = spells_told(&told);
            assert_eq!((net.running(), spells.len()), (1, 1));
            assert!(spells[0]["ended"].is_null());
            let id = spells[0]["id"].as_str().unwrap().to_string();
            assert_eq!(net.0.recent.lock().unwrap()[0].task_id.as_deref(), Some(id.as_str()));
            // (closed, nothing asked: the spell ends, done - its bytes under it)
            hello(&mut c).await;
            drop(c);
            till(|| net.running() == 0).await;
            let spells = spells_told(&told);
            assert_eq!((spells.len(), spells[0]["outcome"].as_str()), (1, Some("done")), "{spells:?}");
            let conn = net.0.recent.lock().unwrap()[0].clone();
            assert_eq!((conn.task_id.as_deref(), conn.sent, conn.received, conn.outcome.as_str()), (Some(id.as_str()), 5, 5, "done"));
            // (on the record: the spell begun and ended, the connection under it)
            let log = std::fs::read_to_string(&path).unwrap();
            let entries: Vec<serde_json::Value> = log.lines().map(|l| serde_json::from_str(l).unwrap()).collect();
            let of_spell = entries.iter().filter(|e| e["task"]["id"] == id.as_str()).count();
            assert_eq!(of_spell, 2, "{log}");
            assert!(entries.iter().any(|e| e["connection"]["taskId"] == id.as_str() && e["connection"]["outcome"] == "done"), "{log}");

            // (a host its consent did not name: still refused - a spell of its own, failed, saying why)
            let (_, status) = ask_for(port, "elsewhere.example.org", 443, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 403 Forbidden");
            till(|| net.running() == 0).await;
            let spells = spells_told(&told);
            assert_eq!(spells.len(), 2);
            assert_eq!(spells[1]["outcome"], "failed");
            assert!(spells[1]["reason"].is_string(), "{spells:?}");
            assert_eq!(net.running(), 0);
            let _ = std::fs::remove_file(&path);
        });
    }

    #[test]
    fn bytes_count_under_the_spell_they_flow_in_a_connection_kept_open_holding_it_under_way() {
        runtime().block_on(async {
            let (net, port, to) = proxy_and_echo().await;
            let told = net.told();
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            // (asked; a connection opened for it, kept open past its answer)
            task.resume();
            let (mut c, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            task.rest();
            assert_eq!(net.running(), 1, "a connection still open: its spell still under way");
            // (asked again while it is open: the same spell, the bytes under it)
            task.resume();
            hello(&mut c).await;
            drop(c);
            till(|| net.0.recent.lock().unwrap()[0].outcome == "done").await;
            assert_eq!(net.running(), 1, "a request still waits");
            task.rest();
            till(|| net.running() == 0).await;
            let spells = spells_told(&told);
            assert_eq!(spells.len(), 1, "{spells:?}");
            assert_eq!(spells[0]["outcome"], "done");
            let conn = net.0.recent.lock().unwrap()[0].clone();
            assert_eq!((conn.task_id.as_deref(), conn.received), (spells[0]["id"].as_str(), 5));
        });
    }

    #[test]
    fn a_set_up_the_person_stopped_ends_stopped_by_them_and_nothing_more_goes_on_its_way_out() {
        let net = Net::default();
        let told = net.told();
        net.0.granted.lock().unwrap().insert("python-env:plugin-a".into());
        let begin = || net.begin("python-env:plugin-a", "Setting up A", Some(vec!["packages.example.org".into()])).unwrap();
        let last = || spells_told(&told).last().cloned().unwrap();
        let task = begin();
        let token = task.token.clone();
        task.stopped();
        assert_eq!((last()["outcome"].as_str(), last()["stopped"].as_str(), last()["reason"].as_str()), (Some("done"), Some("person"), Some("stopped by you")));
        assert!(!net.0.tasks.lock().unwrap().contains_key(&token));
        // (one that failed of itself: failed, and no word of a stop)
        drop(begin());
        assert_eq!((last()["outcome"].as_str(), last()["stopped"].is_null()), (Some("failed"), true));
    }

    #[test]
    fn what_the_person_took_back_ends_stopped_by_them_its_connection_too_and_a_worker_gone_of_itself_failed() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let told = net.told();
            // (a service that takes the connection and answers nothing; and a port nothing listens on)
            let silent = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
            let to = silent.local_addr().unwrap().port();
            tokio::spawn(async move {
                let mut kept = Vec::new();
                while let Ok((s, _)) = silent.accept().await {
                    kept.push(s);
                }
            });
            let dead = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap().local_addr().unwrap().port();
            net.0.granted.lock().unwrap().insert("lookup-like".into());
            let begin = || net.begin_resting("lookup-like", "Testing", Some(vec![format!("127.0.0.1:{to}"), format!("127.0.0.1:{dead}")])).unwrap();
            let last = || spells_told(&told).last().cloned().unwrap();
            let on_record = || net.0.recent.lock().unwrap().last().cloned().unwrap();

            // (asked, waiting on the service, taken back: the worker stopped, its connection closing after - both as stopped by the person)
            let task = begin();
            task.resume();
            let (mut c, _) = ask(port, to, Some(&task.token)).await;
            c.write_all(b"hello").await.unwrap();
            till(|| on_record().sent == 5).await;
            task.take_back();
            task.finish(false);
            assert_eq!((last()["outcome"].as_str(), last()["stopped"].as_str(), last()["reason"].as_str()), (Some("done"), Some("person"), Some("stopped by you")));
            // (its worker gone, the service still saying nothing: on the record at once, closed)
            drop(c);
            till(|| on_record().ended.is_some()).await;
            let conn = on_record();
            assert_eq!((conn.outcome.as_str(), conn.stopped.as_deref(), conn.reason.as_deref(), conn.sent), ("done", Some("person"), Some("stopped by you"), 5));

            // (the same with bytes still on their way as it is stopped: cut for that, and no refusal)
            let task = begin();
            task.resume();
            let (mut c, _) = ask(port, to, Some(&task.token)).await;
            task.take_back();
            task.finish(false);
            c.write_all(b"hello").await.unwrap();
            till(|| on_record().ended.is_some()).await;
            assert_eq!((on_record().outcome.as_str(), on_record().stopped.as_deref()), ("done", Some("person")));
            drop(c);

            // (the same, its worker gone of itself: failed, its connection as it ended)
            let task = begin();
            task.resume();
            let (c, _) = ask(port, to, Some(&task.token)).await;
            task.finish(false);
            assert_eq!((last()["outcome"].as_str(), last()["stopped"].is_null()), (Some("failed"), true));
            drop(c);
            till(|| on_record().ended.is_some()).await;
            assert_eq!((on_record().outcome.as_str(), on_record().stopped.as_deref()), ("done", None));

            // (a connection had failed before it was taken back: that one on the record as failed, what was taken back as stopped)
            let task = begin();
            task.resume();
            let (_, status) = ask(port, dead, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 502 Bad Gateway");
            till(|| on_record().ended.is_some()).await;
            assert_eq!(on_record().outcome, "failed");
            task.take_back();
            task.finish(false);
            assert_eq!((last()["outcome"].as_str(), last()["stopped"].as_str(), last()["reason"].as_str()), (Some("done"), Some("person"), Some("stopped by you")));

            // (nothing under way: nothing to take back, and nothing told)
            let task = begin();
            let before = spells_told(&told).len();
            task.take_back();
            task.finish(true);
            assert_eq!((spells_told(&told).len(), net.running()), (before, 0));
        });
    }

    #[test]
    fn a_spell_in_which_anything_went_wrong_ends_failed_saying_why() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let told = net.told();
            // (a port nothing listens on)
            let dead = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap().local_addr().unwrap().port();
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{dead}")])).unwrap();
            let last = || spells_told(&told).last().cloned().unwrap();
            // (its answer said it could not)
            task.resume();
            task.spoil();
            task.rest();
            assert_eq!(last()["outcome"], "failed");
            // (the next, where nothing went wrong: done - nothing carried over)
            task.resume();
            task.rest();
            assert_eq!(last()["outcome"], "done");
            // (a connection that failed)
            task.resume();
            let (_, status) = ask(port, dead, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 502 Bad Gateway");
            task.rest();
            till(|| net.running() == 0).await;
            assert_eq!(last()["outcome"], "failed");
            assert!(last()["reason"].is_string());
            // (asked while Meno is offline: failed, saying so - its connection refused under it)
            net.0.offline.store(true, Ordering::SeqCst);
            task.resume();
            let (_, status) = ask(port, dead, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 403 Forbidden");
            task.rest();
            till(|| net.running() == 0).await;
            assert_eq!((last()["outcome"].as_str(), last()["reason"].as_str()), (Some("failed"), Some("Meno is offline")));
            let refused = net.0.recent.lock().unwrap().last().cloned().unwrap();
            assert_eq!((refused.outcome.as_str(), refused.task_id.as_deref()), ("blocked", last()["id"].as_str()));
            // (its worker gone mid-spell, its answer having said it could not: failed, though nothing was left unanswered)
            net.0.offline.store(false, Ordering::SeqCst);
            task.resume();
            task.spoil();
            task.finish(true);
            assert_eq!(last()["outcome"], "failed");
            assert_eq!(spells_told(&told).len(), 5);
            assert_eq!(net.running(), 0);
        });
    }

    /// Somewhere to go on the loopback address that says back all it is told, till it is closed: its port.
    async fn echoes() -> u16 {
        let echo = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let to = echo.local_addr().unwrap().port();
        tokio::spawn(async move {
            while let Ok((mut s, _)) = echo.accept().await {
                tokio::spawn(async move {
                    let mut b = [0u8; 64];
                    while let Ok(n) = s.read(&mut b).await {
                        if n == 0 || s.write_all(&b[..n]).await.is_err() {
                            break;
                        }
                    }
                });
            }
        });
        to
    }

    #[test]
    fn a_connection_kept_open_and_quiet_after_the_answer_lets_go_of_its_run_and_bytes_on_it_again_begin_one_of_their_own() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let to = echoes().await;
            let told = net.told();
            let path = std::env::temp_dir().join(format!("meno-net-quiet-{}.jsonl", uuid::Uuid::new_v4()));
            let _ = net.0.log.set(path.clone());
            // (a shorter quiet while, for the test)
            net.0.quiet_ms.store(500, Ordering::Relaxed);
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            // (asked; its answer comes over a connection kept open for reuse)
            task.resume();
            let (mut c, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            hello(&mut c).await;
            task.rest();
            // (quiet, nothing waiting: the run ends, done, the connection open still)
            till(|| net.running() == 0).await;
            let spells = spells_told(&told);
            assert_eq!((spells.len(), spells[0]["outcome"].as_str()), (1, Some("done")), "{spells:?}");
            let first = net.0.recent.lock().unwrap()[0].clone();
            assert_eq!((first.task_id.as_deref(), first.sent, first.received, first.outcome.as_str()), (spells[0]["id"].as_str(), 5, 5, "done"));
            assert!(first.ended.is_some());
            // (bytes on it again: a run of their own, under way before they went, the connection on the record again under it)
            hello(&mut c).await;
            till(|| net.running() == 0).await;
            let spells = spells_told(&told);
            assert_eq!(spells.len(), 2, "{spells:?}");
            assert_eq!(spells[1]["outcome"], "done");
            let recent = net.0.recent.lock().unwrap().clone();
            assert_eq!(recent.len(), 2, "{recent:?}");
            assert_eq!((recent[1].task_id.as_deref(), recent[1].sent, recent[1].received, recent[1].outcome.as_str()), (spells[1]["id"].as_str(), 5, 5, "done"));
            // (closed with nothing more: no run begun again, its closing a line of its own, of no run)
            drop(c);
            till(|| net.0.recent.lock().unwrap().len() == 3).await;
            tokio::time::sleep(Duration::from_millis(100)).await;
            assert_eq!((spells_told(&told).len(), net.0.recent.lock().unwrap().len(), net.running()), (2, 3, 0));
            let closing = net.0.recent.lock().unwrap()[2].clone();
            assert_eq!((closing.task_id, closing.reason.as_deref()), (None, Some("the client closed it")));
            // (on the record: each run, and the connection under each)
            let log = std::fs::read_to_string(&path).unwrap();
            let entries: Vec<serde_json::Value> = log.lines().map(|l| serde_json::from_str(l).unwrap()).collect();
            for spell in &spells {
                assert!(entries.iter().any(|e| e["connection"]["taskId"] == spell["id"] && e["connection"]["received"] == 5), "{log}");
            }
            let _ = std::fs::remove_file(&path);
        });
    }

    #[test]
    fn a_quiet_connection_with_a_request_still_waiting_keeps_its_run() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let to = echoes().await;
            let told = net.told();
            net.0.quiet_ms.store(500, Ordering::Relaxed);
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            task.resume();
            let (mut c, _) = ask(port, to, Some(&task.token)).await;
            hello(&mut c).await;
            // (quiet past its while - a server thinking - the request unanswered: under way, the connection open on the record)
            tokio::time::sleep(Duration::from_millis(800)).await;
            assert_eq!(net.running(), 1);
            assert!(spells_told(&told)[0]["ended"].is_null());
            assert_eq!(net.0.recent.lock().unwrap()[0].outcome, "open");
            // (answered: then quiet, it lets go)
            task.rest();
            till(|| net.running() == 0).await;
            let spells = spells_told(&told);
            assert_eq!((spells.len(), spells[0]["outcome"].as_str()), (1, Some("done")));
            drop(c);
        });
    }

    /// Somewhere to go that says back what it is told once, then - bidden - says `last` and closes (or, not `close`, holds it open a while): its port, and the bidding.
    async fn closes_when_bidden(last: &'static [u8], close: bool) -> (u16, Arc<tokio::sync::Notify>) {
        let place = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let to = place.local_addr().unwrap().port();
        let bid = Arc::new(tokio::sync::Notify::new());
        let bidden = bid.clone();
        tokio::spawn(async move {
            let Ok((mut s, _)) = place.accept().await else { return };
            let mut b = [0u8; 64];
            let n = s.read(&mut b).await.unwrap_or(0);
            let _ = s.write_all(&b[..n]).await;
            bidden.notified().await;
            let _ = s.write_all(last).await;
            if !close {
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        });
        (to, bid)
    }

    /// A connection through the proxy on `task`'s token, asked for, answered, then quiet till it let go of its run.
    async fn let_go_of(net: &Net, port: u16, to: u16, task: &TaskHandle) -> TcpStream {
        task.resume();
        let (mut c, status) = ask(port, to, Some(&task.token)).await;
        assert_eq!(status, "HTTP/1.1 200 Connection Established");
        hello(&mut c).await;
        task.rest();
        // (its run ended, and the connection on the record as let go)
        till(|| net.running() == 0 && net.0.recent.lock().unwrap().last().is_some_and(|l| l.outcome != "open")).await;
        assert_eq!(net.running(), 0);
        c
    }

    /// Whether `c` was cut: nothing comes back on it but its end.
    async fn cut(c: &mut TcpStream) -> bool {
        let mut b = [0u8; 8];
        matches!(tokio::time::timeout(Duration::from_secs(5), c.read(&mut b)).await, Ok(Ok(0) | Err(_)))
    }

    #[test]
    fn bytes_on_a_connection_let_go_of_that_may_begin_no_run_are_not_carried_and_it_is_cut_on_the_record() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let to = echoes().await;
            let told = net.told();
            net.0.quiet_ms.store(500, Ordering::Relaxed);
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            let refused = |why: &str| {
                let last = net.0.recent.lock().unwrap().last().cloned().unwrap();
                last.outcome == "blocked" && last.reason.as_deref() == Some(why) && last.task_id.is_none()
            };
            // (Meno set to work offline while it was let go of)
            let mut c = let_go_of(&net, port, to, &task).await;
            net.0.offline.store(true, Ordering::SeqCst);
            c.write_all(b"hello").await.unwrap();
            assert!(cut(&mut c).await, "carried while offline");
            till(|| refused("Meno is offline")).await;
            assert!(refused("Meno is offline"));
            assert_eq!((spells_told(&told).len(), net.running()), (1, 0), "no run begun");
            net.0.offline.store(false, Ordering::SeqCst);
            // (its yes withdrawn)
            let mut c = let_go_of(&net, port, to, &task).await;
            net.revoke("python-env:test");
            c.write_all(b"hello").await.unwrap();
            assert!(cut(&mut c).await, "carried with its yes withdrawn");
            till(|| refused("not allowed to use the network")).await;
            assert!(refused("not allowed to use the network"));
            assert_eq!((spells_told(&told).len(), net.running()), (2, 0));
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            // (its task ended - its worker gone - the connection outliving it)
            let mut c = let_go_of(&net, port, to, &task).await;
            task.finish(true);
            c.write_all(b"hello").await.unwrap();
            assert!(cut(&mut c).await, "carried with its task ended");
            till(|| refused("its task had ended")).await;
            assert!(refused("its task had ended"));
            assert_eq!((spells_told(&told).len(), net.running()), (3, 0));
        });
    }

    #[test]
    fn a_server_closing_a_connection_let_go_of_has_its_closing_on_the_record_and_begins_no_notice() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let told = net.told();
            net.0.quiet_ms.store(500, Ordering::Relaxed);
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            for (last, before) in [(&b"bye"[..], 0), (&b""[..], 1)] {
                let (to, bid) = closes_when_bidden(last, true).await;
                let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
                let mut c = let_go_of(&net, port, to, &task).await;
                let lines = net.0.recent.lock().unwrap().len();
                // (the server closes it, saying a few bytes as it does, or none)
                bid.notify_one();
                let mut heard = Vec::new();
                let _ = tokio::time::timeout(Duration::from_secs(5), c.read_to_end(&mut heard)).await;
                assert_eq!(heard, b"", "nothing of its closing passed on");
                // (and the worker, told its end, closes its side)
                drop(c);
                till(|| net.0.recent.lock().unwrap().len() == lines + 1).await;
                let closing = net.0.recent.lock().unwrap().last().cloned().unwrap();
                let said = if last.is_empty() { "the server closed it".to_string() } else { format!("the server closed it; the {} bytes it said as it did were not passed on", last.len()) };
                assert_eq!((closing.task_id.as_deref(), closing.outcome.as_str(), closing.received, closing.reason.as_deref()), (None, "done", last.len() as u64, Some(said.as_str())), "{closing:?}");
                // (no run begun for it: no notice)
                tokio::time::sleep(Duration::from_millis(200)).await;
                assert_eq!((spells_told(&told).len(), net.running()), (before + 1, 0), "{:?}", spells_told(&told));
            }
        });
    }

    #[test]
    fn a_closing_is_passed_on_neither_offline_nor_with_its_yes_withdrawn_and_bytes_from_the_host_that_wake_it_offline_are_cut() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let told = net.told();
            net.0.quiet_ms.store(500, Ordering::Relaxed);
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            // (the server closes it, saying a few bytes as it does - while offline, then with the yes withdrawn: nothing passed on, the closing on the record)
            for offline in [true, false] {
                let (to, bid) = closes_when_bidden(b"bye", true).await;
                net.0.granted.lock().unwrap().insert("python-env:test".into());
                let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
                let mut c = let_go_of(&net, port, to, &task).await;
                let lines = net.0.recent.lock().unwrap().len();
                if offline {
                    net.0.offline.store(true, Ordering::SeqCst);
                } else {
                    net.revoke("python-env:test");
                }
                bid.notify_one();
                let mut heard = Vec::new();
                let _ = tokio::time::timeout(Duration::from_secs(5), c.read_to_end(&mut heard)).await;
                assert_eq!(heard, b"", "a closing passed on (offline: {offline})");
                drop(c);
                till(|| net.0.recent.lock().unwrap().len() == lines + 1).await;
                let closing = net.0.recent.lock().unwrap().last().cloned().unwrap();
                assert_eq!((closing.task_id.as_deref(), closing.received), (None, 3), "{closing:?}");
                net.0.offline.store(false, Ordering::SeqCst);
            }
            // (bytes from the host, not its end, waking it while offline: not passed on, cut, on the record)
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            let (to, bid) = closes_when_bidden(b"ping", false).await;
            let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            let mut c = let_go_of(&net, port, to, &task).await;
            let runs = spells_told(&told).len();
            net.0.offline.store(true, Ordering::SeqCst);
            bid.notify_one();
            let mut heard = Vec::new();
            let _ = tokio::time::timeout(Duration::from_secs(5), c.read_to_end(&mut heard)).await;
            assert_eq!(heard, b"");
            till(|| net.0.recent.lock().unwrap().last().is_some_and(|l| l.outcome == "blocked")).await;
            let cut = net.0.recent.lock().unwrap().last().cloned().unwrap();
            assert_eq!((cut.task_id.as_deref(), cut.reason.as_deref()), (None, Some("Meno is offline")));
            assert_eq!((spells_told(&told).len(), net.running()), (runs, 0));
        });
    }

    #[test]
    fn a_connection_holding_its_run_carries_nothing_more_once_meno_is_offline_or_its_yes_withdrawn() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let to = echoes().await;
            let told = net.told();
            for offline in [true, false] {
                net.0.granted.lock().unwrap().insert("python-env:test".into());
                let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
                task.resume();
                let (mut c, _) = ask(port, to, Some(&task.token)).await;
                hello(&mut c).await;
                let run = spells_told(&told).last().unwrap()["id"].as_str().unwrap().to_string();
                let (why, kind, said, lines) = if offline {
                    net.0.offline.store(true, Ordering::SeqCst);
                    ("Meno is offline", "offline", "stopped: Meno is offline", net.0.recent.lock().unwrap().len())
                } else {
                    net.revoke("python-env:test");
                    ("not allowed to use the network", "withdrawn", "stopped: no longer allowed", net.0.recent.lock().unwrap().len())
                };
                // (mid-way: nothing more carried, either way)
                c.write_all(b"hello").await.unwrap();
                assert!(cut(&mut c).await, "carried on (offline: {offline})");
                till(|| net.0.recent.lock().unwrap().last().is_some_and(|l| l.outcome == "blocked")).await;
                let line = net.0.recent.lock().unwrap().last().cloned().unwrap();
                // (on the record under its run, what went before counted)
                assert_eq!((line.task_id.as_deref(), line.sent, line.received, line.reason.as_deref(), line.stopped.as_deref()), (Some(run.as_str()), 5, 5, Some(why), Some(kind)), "{line:?}");
                assert_eq!(net.0.recent.lock().unwrap().len(), lines, "the same line, ended");
                // (its worker's answer that it could not, after the stop, is of the stop: the run ends done, saying the chemist stopped it)
                task.spoil();
                task.rest();
                till(|| net.running() == 0).await;
                let last = spells_told(&told).last().cloned().unwrap();
                assert_eq!((last["outcome"].as_str(), last["reason"].as_str(), last["stopped"].as_str()), (Some("done"), Some(said), Some(kind)));
                net.0.offline.store(false, Ordering::SeqCst);
            }
        });
    }

    #[test]
    fn a_small_reply_after_a_long_wait_to_what_the_worker_said_last_reaches_it_under_a_run() {
        runtime().block_on(async {
            let (net, port, _) = proxy_and_echo().await;
            let told = net.told();
            net.0.quiet_ms.store(300, Ordering::Relaxed);
            net.0.granted.lock().unwrap().insert("python-env:test".into());
            // (a server slower than the quiet while: a short reply, its end at once)
            let place = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
            let to = place.local_addr().unwrap().port();
            tokio::spawn(async move {
                let Ok((mut s, _)) = place.accept().await else { return };
                let mut b = [0u8; 64];
                let _ = s.read(&mut b).await;
                tokio::time::sleep(Duration::from_millis(1000)).await;
                let _ = s.write_all(b"HTTP/1.0 404 Not Found\r\n\r\n").await;
            });
            let task = net.begin_resting("python-env:test", "Testing", Some(vec![format!("127.0.0.1:{to}")])).unwrap();
            // (the worker reaches out unasked, and says last)
            let (mut c, status) = ask(port, to, Some(&task.token)).await;
            assert_eq!(status, "HTTP/1.1 200 Connection Established");
            c.write_all(b"GET / HTTP/1.0\r\n\r\n").await.unwrap();
            let mut heard = Vec::new();
            let _ = tokio::time::timeout(Duration::from_secs(5), c.read_to_end(&mut heard)).await;
            assert_eq!(heard, b"HTTP/1.0 404 Not Found\r\n\r\n", "the reply reached the worker");
            drop(c);
            till(|| net.running() == 0 && net.0.recent.lock().unwrap().last().is_some_and(|l| l.outcome == "done" && l.received > 0)).await;
            let spells = spells_told(&told);
            let line = net.0.recent.lock().unwrap().last().cloned().unwrap();
            assert_eq!(spells.len(), 2, "its first run let go while the server thought; the reply began another: {spells:?}");
            assert_eq!((line.task_id.as_deref(), line.received), (spells[1]["id"].as_str(), 26), "{line:?}");
        });
    }
}
