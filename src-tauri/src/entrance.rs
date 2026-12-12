//! The outside entrance's gate (docs/CONVERSATIONS.md, *Connections* and
//! *The outside entrance, as built*): a program outside Meno, on this
//! computer, reaching one conversation's tools through the worker of a plugin
//! that fills the `outside-entrance` role (docs/PLUGINS.md, *The contract*:
//! `listen` and its events).
//!
//! The worker holds no judgement. The backend makes the place it listens at,
//! when the page asks (`entrance_listen`) - on macOS and Linux a folder that is
//! the person's alone (mode 0700), made afresh for each listening, the worker's
//! local socket to be made inside it - and a worker listens nowhere else. The
//! page asks on the person's click; the backend does not see the click, and
//! takes the page's word for it, as it does for every command. Once the worker
//! says it listens, the backend checks what it made there before the page is
//! told: a local socket, the person's own, no one else's to open, with no
//! access list besides its mode, in that folder still theirs alone. Then it is the gate for what the worker
//! says: a program's connection reaches the page as the worker announces it
//! (`open`), and a call (`call`) only from a connection core answered with
//! `opened`, ok, on that very listening - never one before, after a refusal,
//! after it closed, for another listening, or from another worker. A key is
//! used once on a worker, and a connection once on a listening. When the
//! listening stops - asked to (`unlisten`, `entrance_stop`), its worker gone,
//! the page loaded anew, Meno quit - its folder and socket are taken away and
//! its connections forgotten; at start, what a Meno that ended without that
//! left is taken away.
//!
//! No token: the boundary is the system's own between users - the folder and
//! the socket open to the person alone - with the person's switch for one
//! conversation, its frame and rights, and *Keep* and *Discard*. A program
//! running as the person can connect, as the card says.
//!
//! Windows: a named pipe open to the person alone is to come; until then
//! nothing listens there, said so (`NOT_YET`).

use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde_json::{json, Map, Value};

/// The role a plugin whose worker listens for a program outside Meno fills (lib/plugins/roles.ts).
pub const ROLE: &str = "outside-entrance";

/// What the page is told where a worker that fills no such role is asked to listen.
pub const NOT_THE_ROLE: &str = "Not the worker of a plugin through which a program outside Meno connects";

/// What the page is told where it asks a worker to listen anywhere but at the place the backend made for it.
pub const NOT_MADE: &str = "Meno listens only at the place it made for this worker, and once";

/// What the page is told where it writes the worker anything but whole lines, each a JSON object.
pub const WHOLE_LINES: &str = "Only whole lines, each a JSON object, are written to this worker";

/// Windows, for now: no named pipe yet, so nothing listens.
#[cfg(not(unix))]
pub const NOT_YET: &str = "A program outside Meno cannot connect on Windows yet";

/// The largest whole number the page holds exactly (JavaScript's `Number.MAX_SAFE_INTEGER`).
const MAX_WHOLE: u64 = (1 << 53) - 1;

/// How many connections to one listening may wait for core's verdict at once: past it, a program's `open`
/// is not given, so that no worker can queue questions without end.
pub const MOST_WAITING: usize = 8;

/// How many connections one listening keeps track of, the ones gone included (each is used once): past it,
/// a program's `open` is not given; the person listens again.
pub const MOST_CONNECTIONS: usize = 1024;

/// The longest line read from such a worker, in bytes: a longer one is not given, nor held whole.
pub const LONGEST_LINE: usize = 1 << 20;

/// Whether a plugin's manifest in place fills the outside entrance as Meno takes it (lib/plugins/manifest
/// `acceptManifest`): that role alone, naming no hosts - not even an empty list - and nothing else: no other
/// role, no step, no file read or written. Read from the manifest in place, never from the page, as
/// `model::hosted_of` reads a model's.
pub fn fills(manifest: &Value) -> bool {
    let Some(roles) = manifest.get("roles").and_then(Value::as_array) else { return false };
    let more = |k: &str| manifest.get(k).is_some_and(|v| v.as_array().is_none_or(|a| !a.is_empty()));
    roles.len() == 1 && roles[0].get("role").and_then(Value::as_str) == Some(ROLE) && roles[0].get("hosts").is_none() && !["steps", "reads", "writes"].into_iter().any(more)
}

/// Where one listening is: its folder, and the path of the local socket its worker makes in it (`at`).
#[cfg_attr(not(unix), allow(dead_code))]
#[derive(Debug)]
pub struct Place {
    pub dir: PathBuf,
    pub at: String,
}

/// Where listenings are made, checked and taken away: the system's in Meno (`LocalSockets`; on Windows, not
/// yet); one in memory in a test.
pub trait Places: Send + Sync {
    /// A place for one listening, made afresh, the person's alone.
    fn make(&self) -> Result<Place, String>;
    /// Whether what the worker made at the place is what it was asked to make: a local socket, the person's
    /// own, no one else's to open, its folder still theirs alone. In words where not.
    fn check(&self, place: &Place) -> Result<(), String>;
    /// The place taken away, with whatever is in it.
    fn remove(&self, place: &Place);
    /// At start: the places left by a Meno that ended without taking them away, taken away; how many.
    fn sweep(&self) -> usize;
}

/// How far a listening has come: its place made, as the page asked (`entrance_listen`); its `listen`
/// written to the worker, by that request's id; listening, its place checked.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Stage {
    Made,
    Asked(i64),
    Listening,
}

/// A program's connection to a listening: announced by the worker (`open`), waiting for core's verdict;
/// opened by core; refused by it; or gone (`closed`). Refused and gone, it is kept - never announced again.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Conn {
    Waiting,
    Opened,
    Refused,
    Gone,
}

struct Listening {
    place: Place,
    stage: Stage,
    conns: HashMap<u64, Conn>,
}

/// A worker of a plugin that fills the role, as Meno started it: its listenings, by their keys, and every
/// key it has been given - each is used once.
#[derive(Default)]
struct Worker {
    listenings: HashMap<u64, Listening>,
    used: HashSet<u64>,
}

/// The gate: the workers of plugins that fill the role, by their sidecars' ids, and where their listenings
/// are made.
pub struct Entrance {
    places: Box<dyn Places>,
    workers: Mutex<HashMap<String, Worker>>,
}

impl Default for Entrance {
    /// The system's places: local sockets on macOS and Linux; none yet on Windows.
    fn default() -> Self {
        #[cfg(unix)]
        let places: Box<dyn Places> = Box::new(LocalSockets::system());
        #[cfg(not(unix))]
        let places: Box<dyn Places> = Box::new(NotYet);
        Entrance::new(places)
    }
}

/// A number as the page reads it (JavaScript's): whole - `5`, `5.0` or `5e0` alike - and within what it holds
/// exactly. None for any other value.
fn js_whole(v: Option<&Value>) -> Option<i64> {
    let v = v?;
    if let Some(i) = v.as_i64() {
        return (i.unsigned_abs() <= MAX_WHOLE).then_some(i);
    }
    let f = v.as_f64()?;
    (f.fract() == 0.0 && f.abs() <= MAX_WHOLE as f64).then_some(f as i64)
}

/// A whole number from 0, as the page takes a listening's key, a connection and a call's number (lib/plugins/process `whole`).
fn whole(v: Option<&Value>) -> Option<u64> {
    js_whole(v).and_then(|i| u64::try_from(i).ok())
}

fn op(o: &Map<String, Value>) -> Option<&str> {
    o.get("op").and_then(Value::as_str)
}

impl Entrance {
    pub fn new(places: Box<dyn Places>) -> Self {
        Entrance { places, workers: Mutex::new(HashMap::new()) }
    }

    fn workers(&self) -> MutexGuard<'_, HashMap<String, Worker>> {
        self.workers.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// A worker of a plugin that fills the role started, as `sidecar`, before its streams are read.
    pub fn started(&self, sidecar: &str) {
        self.workers().insert(sidecar.into(), Worker::default());
    }

    /// A place made for one listening, `key`, of `sidecar`'s, as the page asks on the person's click - the
    /// path its worker is to listen at, which the page passes on in `listen`. Refused where the sidecar is no
    /// worker of a plugin filling the role, the key is no whole number or has been used on that worker
    /// already, or no place can be made.
    pub fn listen(&self, sidecar: &str, key: u64) -> Result<String, String> {
        if key > MAX_WHOLE {
            return Err(format!("A listening's key is a whole number the page holds, not {key}"));
        }
        let mut workers = self.workers();
        let w = workers.get_mut(sidecar).ok_or(NOT_THE_ROLE)?;
        if w.used.contains(&key) {
            return Err(format!("Key {key} has been used for a listening on this worker already"));
        }
        let place = self.places.make()?;
        let at = place.at.clone();
        w.used.insert(key);
        w.listenings.insert(key, Listening { place, stage: Stage::Made, conns: HashMap::new() });
        Ok(at)
    }

    /// What the page writes `sidecar`, before it is written (`ext_stdin`). To a worker of a plugin filling
    /// the role, only whole lines, each a JSON object - read here as the worker reads them, line by line, so
    /// that none is read otherwise there - and `listen` only at a place made for it (`listen`), once:
    /// refused, nothing written, otherwise. Then what core decides is taken note of on the way, before the
    /// worker can act on it: a `listen` asked; core's verdict on a connection (`opened`), so that its calls
    /// pass once it is opened and never where it is refused; a listening stopped (`unlisten`), its place
    /// taken away and its connections forgotten. Any other worker's lines are written as before.
    pub fn writes(&self, sidecar: &str, data: &str) -> Result<(), String> {
        let mut workers = self.workers();
        let Some(w) = workers.get_mut(sidecar) else { return Ok(()) };
        // (a raw carriage return is a line's end to a reader in text mode: never written, so that the lines read here are the worker's)
        if !data.ends_with('\n') || data.contains('\r') {
            return Err(WHOLE_LINES.into());
        }
        let mut asked = Vec::new();
        for line in data.lines().filter(|l| !l.trim().is_empty()) {
            match serde_json::from_str::<Value>(line) {
                Ok(Value::Object(o)) => asked.push(o),
                _ => return Err(WHOLE_LINES.into()),
            }
        }
        // (every listen checked before anything is taken note of: one at a place made for it, not yet asked, each once)
        let mut listens: Vec<(u64, i64)> = Vec::new();
        for o in asked.iter().filter(|o| op(o) == Some("listen")) {
            let key = whole(o.get("key")).ok_or(NOT_MADE)?;
            let at = o.get("at").and_then(Value::as_str).ok_or(NOT_MADE)?;
            let id = js_whole(o.get("id")).ok_or(NOT_MADE)?;
            let made = w.listenings.get(&key).is_some_and(|l| l.stage == Stage::Made && l.place.at == at);
            if !made || listens.iter().any(|(k, _)| *k == key) {
                return Err(NOT_MADE.into());
            }
            listens.push((key, id));
        }
        for o in &asked {
            match op(o) {
                Some("listen") => {
                    let (key, id) = listens.remove(0);
                    if let Some(l) = w.listenings.get_mut(&key) {
                        l.stage = Stage::Asked(id);
                    }
                }
                Some("opened") => {
                    let (Some(key), Some(conn)) = (whole(o.get("key")), whole(o.get("conn"))) else { continue };
                    let Some(l) = w.listenings.get_mut(&key).filter(|l| l.stage == Stage::Listening) else { continue };
                    if let Some(c) = l.conns.get_mut(&conn).filter(|c| **c == Conn::Waiting) {
                        *c = if o.get("ok") == Some(&Value::Bool(true)) { Conn::Opened } else { Conn::Refused };
                    }
                }
                Some("unlisten") => {
                    if let Some(l) = whole(o.get("key")).and_then(|key| w.listenings.remove(&key)) {
                        self.places.remove(&l.place);
                    }
                }
                _ => {}
            }
        }
        Ok(())
    }

    /// A line `sidecar` said on its output, as the page is to be given it - or None, and it is not given. For
    /// any worker, an event of the entrance's (`open`, `call`, `closed`) passes only for a listening of that
    /// worker's that is checked and listening: `open` - a connection never known on it, now waiting for
    /// core's verdict, given as an event of that listening and that connection alone, while fewer than
    /// `MOST_WAITING` wait and it knows fewer than `MOST_CONNECTIONS`; `call` - only from a connection core
    /// opened; `closed` - of a connection known and not gone, kept as gone. The answer to a listening's `listen`, ok, is
    /// given once its place is checked; where it fails, as an answer that is not ok, saying why, and the
    /// listening stops. A line of such a worker's that looks to be JSON and cannot be read as JSON is not
    /// given. Every other line is given as it is.
    pub fn heard<'a>(&self, sidecar: &str, line: &'a str) -> Option<Cow<'a, str>> {
        let mut workers = self.workers();
        let worker = workers.get_mut(sidecar);
        // (only a JSON object can be an answer or an event: another worker's read where it may name an event at all, a name escaped too)
        let may_be = if worker.is_some() { line.trim_start().starts_with('{') } else { line.contains("event") || line.contains("\\u") };
        if !may_be {
            return Some(Cow::Borrowed(line));
        }
        let o = match serde_json::from_str::<Value>(line) {
            Ok(Value::Object(o)) => o,
            // (its own worker's line that Meno cannot read as the page might: never given)
            _ if worker.is_some() => return None,
            _ => return Some(Cow::Borrowed(line)),
        };
        // (an answer - as the page takes any line with an id: the answer to a listen, given only once its place is checked)
        if o.contains_key("id") {
            if let (Some(w), Some(id)) = (worker, js_whole(o.get("id"))) {
                return Some(self.answered(w, &o, id).map_or(Cow::Borrowed(line), Cow::Owned));
            }
            return Some(Cow::Borrowed(line));
        }
        let event = o.get("event").and_then(Value::as_str);
        if !matches!(event, Some("open" | "call" | "closed")) {
            return Some(Cow::Borrowed(line));
        }
        let (key, conn) = (whole(o.get("key"))?, whole(o.get("conn"))?);
        let l = worker?.listenings.get_mut(&key).filter(|l| l.stage == Stage::Listening)?;
        match event {
            Some("open") => {
                let waiting = l.conns.values().filter(|c| **c == Conn::Waiting).count();
                if l.conns.contains_key(&conn) || waiting >= MOST_WAITING || l.conns.len() >= MOST_CONNECTIONS {
                    return None;
                }
                l.conns.insert(conn, Conn::Waiting);
                Some(Cow::Owned(json!({"event": "open", "key": key, "conn": conn}).to_string()))
            }
            Some("call") => (l.conns.get(&conn) == Some(&Conn::Opened)).then_some(Cow::Borrowed(line)),
            // (gone, it is kept - refused or not - so that it is never announced, nor opened, again)
            _ => {
                let c = l.conns.get_mut(&conn).filter(|c| **c != Conn::Gone)?;
                *c = Conn::Gone;
                Some(Cow::Owned(json!({"event": "closed", "key": key, "conn": conn}).to_string()))
            }
        }
    }

    /// An answer of `w`'s, `o`, to request `id`: where it answers a listening's `listen` - not a part of it -
    /// that listening is checked, and listens, or stops. The line the page is to be given instead, where the
    /// check failed; None where it is given as it is.
    fn answered(&self, w: &mut Worker, o: &Map<String, Value>, id: i64) -> Option<String> {
        let key = w.listenings.iter().find(|(_, l)| l.stage == Stage::Asked(id)).map(|(k, _)| *k)?;
        if !o.contains_key("ok") {
            return None;
        }
        if o.get("ok") == Some(&Value::Bool(true)) {
            let l = w.listenings.get_mut(&key)?;
            match self.places.check(&l.place) {
                Ok(()) => {
                    l.stage = Stage::Listening;
                    return None;
                }
                Err(why) => {
                    crate::logfile::line("meno", &format!("outside entrance: not listening: {why}"));
                    if let Some(l) = w.listenings.remove(&key) {
                        self.places.remove(&l.place);
                    }
                    return Some(json!({"id": o.get("id"), "ok": false, "error": format!("Not listening: {why}")}).to_string());
                }
            }
        }
        // (it could not listen: its place taken away)
        if let Some(l) = w.listenings.remove(&key) {
            self.places.remove(&l.place);
        }
        None
    }

    /// One listening stopped from Meno's side (`entrance_stop`): its place taken away, its connections forgotten.
    pub fn stop(&self, sidecar: &str, key: u64) {
        if let Some(l) = self.workers().get_mut(sidecar).and_then(|w| w.listenings.remove(&key)) {
            self.places.remove(&l.place);
        }
    }

    /// A worker gone, or stopped: every listening of its stopped, and the worker forgotten.
    pub fn ended(&self, sidecar: &str) {
        if let Some(w) = self.workers().remove(sidecar) {
            for l in w.listenings.into_values() {
                self.places.remove(&l.place);
            }
        }
    }

    /// Every listening stopped - the page loaded anew, Meno quitting - the workers still known as the role's.
    pub fn end_all(&self) {
        for w in self.workers().values_mut() {
            for (_, l) in w.listenings.drain() {
                self.places.remove(&l.place);
            }
        }
    }

    /// At start: the places a Meno left that ended without taking them away, taken away; how many.
    pub fn sweep(&self) -> usize {
        self.places.sweep()
    }

    /// The longest line read from `sidecar`'s streams: `LONGEST_LINE` for a worker of a plugin filling the
    /// role, no bound for any other.
    pub fn longest_line(&self, sidecar: &str) -> usize {
        if self.workers().contains_key(sidecar) {
            LONGEST_LINE
        } else {
            usize::MAX
        }
    }
}

/// Windows, for now: nothing is made, so nothing listens.
#[cfg(not(unix))]
struct NotYet;

#[cfg(not(unix))]
impl Places for NotYet {
    fn make(&self) -> Result<Place, String> {
        Err(NOT_YET.into())
    }

    fn check(&self, _place: &Place) -> Result<(), String> {
        Err(NOT_YET.into())
    }

    fn remove(&self, _place: &Place) {}

    fn sweep(&self) -> usize {
        0
    }
}

#[cfg(unix)]
pub use local::LocalSockets;

#[cfg(unix)]
mod local {
    use std::fs::{self, DirBuilder, Metadata};
    use std::os::unix::fs::{DirBuilderExt, FileTypeExt, MetadataExt};
    use std::path::{Path, PathBuf};

    use uuid::Uuid;

    use super::{Place, Places};

    /// The folder Meno's listenings are kept in, in the person's temporary folder, named with the user's number
    /// (`meno-entrance-501`) so that where that folder is shared no other user's folder stands in its way: one
    /// folder in it for each running Meno, by its process's number, so that one Meno's start never takes away
    /// another's.
    const ROOT: &str = "meno-entrance";

    /// The socket's name, in its listening's folder.
    const SOCKET: &str = "socket";

    /// How long a local socket's path may be, its ending zero included (`sockaddr_un`'s `sun_path`).
    #[cfg(any(target_os = "macos", target_os = "ios", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd"))]
    const SUN_PATH: usize = 104;
    #[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd")))]
    const SUN_PATH: usize = 108;

    /// Local sockets, on macOS and Linux: `<temporary folder>/meno-entrance-<user>/<Meno's process>/<12 random
    /// digits>/socket`, each folder the person's alone (mode 0700), with no access list besides its mode. The
    /// temporary folder is the person's own on macOS; on Linux, their runtime folder where the system gives
    /// one, and the shared temporary folder where it does not.
    pub struct LocalSockets {
        root: PathBuf,
        pid: u32,
        me: u32,
    }

    impl LocalSockets {
        pub fn system() -> Self {
            // SAFETY: geteuid has no preconditions and cannot fail.
            let me = unsafe { libc::geteuid() };
            LocalSockets { root: base().join(format!("{ROOT}-{me}")), pid: std::process::id(), me }
        }

        #[cfg(test)]
        pub fn root(&self) -> &Path {
            &self.root
        }

        /// Places in `root`, for the Meno of process `pid`, run by user `me`.
        #[cfg(test)]
        pub fn at(root: PathBuf, pid: u32, me: u32) -> Self {
            LocalSockets { root, pid, me }
        }

        /// This Meno's own folder, in the root: each made the person's alone where it is not there, and
        /// refused where it is anything but a folder of theirs alone - a link above all.
        fn own(&self) -> Result<PathBuf, String> {
            private_dir(&self.root, self.me)?;
            let own = self.root.join(self.pid.to_string());
            private_dir(&own, self.me)?;
            Ok(own)
        }
    }

    /// The folder temporary things are kept in: on Linux the runtime folder the system gives the person, where it gives one.
    fn base() -> PathBuf {
        #[cfg(target_os = "linux")]
        if let Some(run) = std::env::var_os("XDG_RUNTIME_DIR").map(PathBuf::from).filter(|p| p.is_absolute()) {
            return run;
        }
        std::env::temp_dir()
    }

    /// Whether what `m` says of a thing makes it the person's alone (`me`): a folder, or a local socket
    /// (`socket`) - never a link, nor anything else - this user's, and opened by no one else (no bit for the
    /// group or others).
    pub(super) fn theirs_alone(m: &Metadata, me: u32, socket: bool) -> Result<(), &'static str> {
        let kind = m.file_type();
        if kind.is_symlink() {
            return Err("a link, not a place Meno made");
        }
        if socket && !kind.is_socket() {
            return Err("not a local socket");
        }
        if !socket && !kind.is_dir() {
            return Err("not a folder");
        }
        if m.uid() != me {
            return Err("another user's");
        }
        if m.mode() & 0o077 != 0 {
            return Err("open to other users");
        }
        Ok(())
    }

    fn said(path: &Path, why: impl std::fmt::Display) -> String {
        format!("{}: {why}", path.display())
    }

    /// Whether a thing carries an access list besides its mode (an extended ACL), read without following a
    /// link: on macOS such a list may let another user in whatever the mode says.
    #[cfg(target_os = "macos")]
    pub(super) fn listed(path: &Path) -> Result<bool, String> {
        use std::ffi::{c_char, c_int, c_void, CString};
        use std::os::unix::ffi::OsStrExt;
        // (sys/acl.h)
        const ACL_TYPE_EXTENDED: c_int = 0x0000_0100;
        const ACL_FIRST_ENTRY: c_int = 0;
        extern "C" {
            fn acl_get_link_np(path: *const c_char, kind: c_int) -> *mut c_void;
            fn acl_get_entry(acl: *mut c_void, entry_id: c_int, entry: *mut *mut c_void) -> c_int;
            fn acl_free(obj: *mut c_void) -> c_int;
        }
        let c = CString::new(path.as_os_str().as_bytes()).map_err(|e| e.to_string())?;
        // SAFETY: a path as a C string; the list the system gives is freed below.
        let acl = unsafe { acl_get_link_np(c.as_ptr(), ACL_TYPE_EXTENDED) };
        if acl.is_null() {
            // (none: ENOENT)
            let e = std::io::Error::last_os_error();
            return if e.raw_os_error() == Some(libc::ENOENT) { Ok(false) } else { Err(e.to_string()) };
        }
        let mut entry = std::ptr::null_mut();
        // SAFETY: a list the system gave, and a place for its first entry; then the list freed, once.
        let any = unsafe { acl_get_entry(acl, ACL_FIRST_ENTRY, &mut entry) } == 0;
        unsafe { acl_free(acl) };
        Ok(any)
    }

    /// Linux: an access list's mask is the mode's group bits, so a mode with none of them lets no one in by
    /// a list - the mode's check covers it.
    #[cfg(not(target_os = "macos"))]
    pub(super) fn listed(_path: &Path) -> Result<bool, String> {
        Ok(false)
    }

    /// What `m` says of `path` makes it the person's alone (`theirs_alone`), and no access list besides its
    /// mode lets anyone else in. In words, the path named, where not.
    fn alone(path: &Path, m: &Metadata, me: u32, socket: bool) -> Result<(), String> {
        theirs_alone(m, me, socket).map_err(|why| said(path, why))?;
        match listed(path) {
            Ok(false) => Ok(()),
            Ok(true) => Err(said(path, "open to others by an access list besides its mode")),
            Err(e) => Err(said(path, e)),
        }
    }

    /// A folder the person's alone, made so (mode 0700) where nothing is there - never made open and
    /// narrowed after - and checked as it is found: read without following a link.
    fn private_dir(path: &Path, me: u32) -> Result<(), String> {
        match fs::symlink_metadata(path) {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                match DirBuilder::new().mode(0o700).create(path) {
                    Ok(()) => {}
                    Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
                    Err(e) => return Err(said(path, e)),
                }
                let m = fs::symlink_metadata(path).map_err(|e| said(path, e))?;
                alone(path, &m, me, false)
            }
            Err(e) => Err(said(path, e)),
            Ok(m) => alone(path, &m, me, false),
        }
    }

    /// Whether process `pid` is running - or may be: one of another user's is taken for running.
    fn running(pid: u32) -> bool {
        let Ok(pid) = libc::pid_t::try_from(pid) else { return false };
        // SAFETY: signal 0 asks only whether the process is there; pid is above 0, so no group is named.
        pid > 0 && (unsafe { libc::kill(pid, 0) } == 0 || std::io::Error::last_os_error().raw_os_error() == Some(libc::EPERM))
    }

    impl Places for LocalSockets {
        fn make(&self) -> Result<Place, String> {
            let own = self.own()?;
            let name = Uuid::new_v4().simple().to_string();
            let dir = own.join(&name[..12]);
            let at = dir.join(SOCKET);
            if at.as_os_str().len() >= SUN_PATH {
                return Err(said(&at, format!("too long a path for a local socket ({} characters; at most {})", at.as_os_str().len(), SUN_PATH - 1)));
            }
            // (afresh: refused where anything is there already)
            DirBuilder::new().mode(0o700).create(&dir).map_err(|e| said(&dir, e))?;
            let m = fs::symlink_metadata(&dir).map_err(|e| said(&dir, e))?;
            let at = match alone(&dir, &m, self.me, false) {
                Ok(()) => at.into_os_string().into_string().map_err(|_| "The place to listen at is not a path in UTF-8".to_string()),
                Err(why) => Err(why),
            };
            match at {
                Ok(at) => Ok(Place { dir, at }),
                Err(why) => {
                    let _ = fs::remove_dir(&dir);
                    Err(why)
                }
            }
        }

        fn check(&self, place: &Place) -> Result<(), String> {
            let m = fs::symlink_metadata(&place.dir).map_err(|e| said(&place.dir, e))?;
            alone(&place.dir, &m, self.me, false)?;
            let at = Path::new(&place.at);
            let m = fs::symlink_metadata(at).map_err(|_| said(at, "nothing is listening there"))?;
            alone(at, &m, self.me, true)
        }

        fn remove(&self, place: &Place) {
            // (a link put in its place: the link alone taken away)
            let _ = match fs::symlink_metadata(&place.dir) {
                Ok(m) if m.file_type().is_dir() => fs::remove_dir_all(&place.dir),
                Ok(_) => fs::remove_file(&place.dir),
                Err(e) => Err(e),
            };
        }

        fn sweep(&self) -> usize {
            // (nothing touched in a root that is not the person's own folder)
            let Ok(m) = fs::symlink_metadata(&self.root) else { return 0 };
            if alone(&self.root, &m, self.me, false).is_err() {
                return 0;
            }
            let Ok(entries) = fs::read_dir(&self.root) else { return 0 };
            let mut n = 0;
            for entry in entries.flatten() {
                let Some(pid) = entry.file_name().to_str().and_then(|s| s.parse::<u32>().ok()) else { continue };
                if pid != self.pid && running(pid) {
                    continue;
                }
                let path = entry.path();
                let gone = match fs::symlink_metadata(&path) {
                    Ok(m) if m.file_type().is_dir() => fs::remove_dir_all(&path),
                    Ok(_) => fs::remove_file(&path),
                    Err(e) => Err(e),
                };
                n += usize::from(gone.is_ok());
            }
            n
        }
    }
}

/// Places in memory, for a test: each made is named by its number, and what was taken away is kept; the
/// check says what it is told to. A clone shares them.
#[cfg(test)]
#[derive(Clone, Default)]
pub struct MemoryPlaces {
    pub made: std::sync::Arc<Mutex<usize>>,
    pub removed: std::sync::Arc<Mutex<Vec<String>>>,
    pub refuse: std::sync::Arc<Mutex<Option<String>>>,
    /// How many places an ended Meno left, for the sweep to take away.
    pub left: std::sync::Arc<Mutex<usize>>,
}

#[cfg(test)]
impl Places for MemoryPlaces {
    fn make(&self) -> Result<Place, String> {
        let mut n = self.made.lock().unwrap();
        *n += 1;
        Ok(Place { dir: PathBuf::from(format!("/places/{n}")), at: format!("/places/{n}/socket") })
    }

    fn check(&self, _place: &Place) -> Result<(), String> {
        self.refuse.lock().unwrap().clone().map_or(Ok(()), Err)
    }

    fn remove(&self, place: &Place) {
        self.removed.lock().unwrap().push(place.at.clone());
    }

    fn sweep(&self) -> usize {
        std::mem::take(&mut *self.left.lock().unwrap())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entrance() -> (Entrance, MemoryPlaces) {
        let memory = MemoryPlaces::default();
        (Entrance::new(Box::new(memory.clone())), memory)
    }

    fn listen_line(id: i64, key: u64, at: &str) -> String {
        format!("{}\n", json!({"id": id, "op": "listen", "key": key, "at": at, "tools": [], "about": "a frame"}))
    }

    fn opened_line(id: i64, key: u64, conn: u64, ok: bool) -> String {
        format!("{}\n", json!({"id": id, "op": "opened", "key": key, "conn": conn, "ok": ok}))
    }

    fn call(key: u64, conn: u64, n: u64) -> String {
        json!({"event": "call", "key": key, "conn": conn, "n": n, "tool": "read", "args": {"name": "structure:1"}}).to_string()
    }

    fn open(key: u64, conn: u64) -> String {
        json!({"event": "open", "key": key, "conn": conn}).to_string()
    }

    /// A listening of worker `w1`, `key`, listening: its place made, its listen written and answered ok.
    fn listening(e: &Entrance, key: u64, id: i64) -> String {
        let at = e.listen("w1", key).unwrap();
        e.writes("w1", &listen_line(id, key, &at)).unwrap();
        let answer = json!({"id": id, "ok": true, "result": {}}).to_string();
        assert_eq!(e.heard("w1", &answer).as_deref(), Some(answer.as_str()));
        at
    }

    /// What the page is given of each line, in turn: the lines given, as given.
    fn given(e: &Entrance, sidecar: &str, lines: &[String]) -> Vec<String> {
        lines.iter().filter_map(|l| e.heard(sidecar, l).map(Cow::into_owned)).collect()
    }

    #[test]
    fn a_call_reaches_the_page_only_from_a_connection_core_opened_on_that_listening() {
        let (e, _) = entrance();
        e.started("w1");
        listening(&e, 1, 10);
        listening(&e, 2, 11);
        // (before its open, and once announced but before core's verdict: dropped)
        assert_eq!(given(&e, "w1", &[call(1, 5, 1)]), Vec::<String>::new());
        assert_eq!(given(&e, "w1", &[open(1, 5)]), vec![open(1, 5)]);
        assert_eq!(given(&e, "w1", &[call(1, 5, 1)]), Vec::<String>::new());
        // (opened: its calls pass, as the worker said them)
        e.writes("w1", &opened_line(12, 1, 5, true)).unwrap();
        assert_eq!(given(&e, "w1", &[call(1, 5, 1), call(1, 5, 2)]), vec![call(1, 5, 1), call(1, 5, 2)]);
        // (the same connection's number under another listening's key, or another worker's: dropped)
        assert_eq!(given(&e, "w1", &[call(2, 5, 3)]), Vec::<String>::new());
        e.started("w2");
        assert_eq!(given(&e, "w2", &[call(1, 5, 3)]), Vec::<String>::new());
        // (a worker of no plugin that fills the role: its events dropped too)
        assert_eq!(given(&e, "w9", &[open(1, 5), call(1, 5, 4)]), Vec::<String>::new());
        // (refused by core: its calls dropped, and its being announced again too)
        assert_eq!(given(&e, "w1", &[open(1, 6)]), vec![open(1, 6)]);
        e.writes("w1", &opened_line(13, 1, 6, false)).unwrap();
        assert_eq!(given(&e, "w1", &[call(1, 6, 1), open(1, 6), call(1, 6, 2)]), Vec::<String>::new());
        // (closed: kept as gone - its calls dropped from then on, never announced again, a second closed dropped)
        let closed = |conn: u64| json!({"event": "closed", "key": 1, "conn": conn}).to_string();
        assert_eq!(given(&e, "w1", &[closed(5)]), vec![closed(5)]);
        assert_eq!(given(&e, "w1", &[call(1, 5, 3), closed(5), open(1, 5), call(1, 5, 4)]), Vec::<String>::new());
        // (a refused one closed: still never announced again, nor opened)
        assert_eq!(given(&e, "w1", &[closed(6), open(1, 6)]), vec![closed(6)]);
        e.writes("w1", &opened_line(15, 1, 6, true)).unwrap();
        assert_eq!(given(&e, "w1", &[call(1, 6, 3)]), Vec::<String>::new());
        // (a closed of a connection never known: dropped)
        assert_eq!(given(&e, "w1", &[closed(9)]), Vec::<String>::new());
        // (core's verdict on a connection never announced opens nothing: announced after it, it still waits)
        e.writes("w1", &opened_line(14, 2, 7, true)).unwrap();
        assert_eq!(given(&e, "w1", &[open(2, 7), call(2, 7, 1)]), vec![open(2, 7)]);
    }

    #[test]
    fn a_listening_takes_only_so_many_connections_waiting_and_in_all() {
        let (e, _) = entrance();
        e.started("w1");
        listening(&e, 1, 10);
        // (so many waiting for core's verdict: one more not given, until one is decided)
        let opens: Vec<String> = (0..MOST_WAITING as u64).map(|c| open(1, c)).collect();
        assert_eq!(given(&e, "w1", &opens), opens);
        let past = MOST_WAITING as u64;
        assert_eq!(given(&e, "w1", &[open(1, past)]), Vec::<String>::new());
        e.writes("w1", &opened_line(11, 1, 0, false)).unwrap();
        assert_eq!(given(&e, "w1", &[open(1, past + 1)]), vec![open(1, past + 1)]);
        // (so many known in all, the ones refused included: no more, on that listening)
        for c in (1..past).chain([past + 1]) {
            e.writes("w1", &opened_line(12, 1, c, false)).unwrap();
        }
        let known = MOST_WAITING + 1;
        // (a bound on the tries, so that a listening taking any number fails here rather than runs on)
        let (mut conn, mut taken) = (past + 2, 0);
        while taken <= MOST_CONNECTIONS && given(&e, "w1", &[open(1, conn)]).len() == 1 {
            e.writes("w1", &opened_line(12, 1, conn, false)).unwrap();
            (conn, taken) = (conn + 1, taken + 1);
        }
        assert_eq!(taken, MOST_CONNECTIONS - known);
        listening(&e, 2, 13);
        assert_eq!(given(&e, "w1", &[open(2, 0)]), vec![open(2, 0)]);
    }

    #[test]
    fn an_event_reaches_the_page_only_as_the_page_reads_it() {
        let (e, _) = entrance();
        e.started("w1");
        listening(&e, 1, 10);
        // (an open with more in it: given as an event of that listening and that connection alone)
        let more = json!({"event": "open", "key": 1, "conn": 3, "token": "anything", "who": "a program"}).to_string();
        assert_eq!(given(&e, "w1", &[more]), vec![open(1, 3)]);
        e.writes("w1", &opened_line(12, 1, 3, true)).unwrap();
        // (numbers the page reads as whole: one connection, whatever their spelling)
        let spelt = r#"{"event":"call","key":1.0,"conn":3e0,"n":1,"tool":"read"}"#.to_string();
        assert_eq!(given(&e, "w1", std::slice::from_ref(&spelt)), vec![spelt]);
        // (a name escaped, as the page reads it: gated as any)
        let escaped = r#"{"\u0065vent":"call","key":1,"conn":4,"n":1,"tool":"read"}"#.to_string();
        assert_eq!(given(&e, "w1", std::slice::from_ref(&escaped)), Vec::<String>::new());
        assert_eq!(given(&e, "w9", &[escaped]), Vec::<String>::new());
        // (a line of its worker's that looks to be JSON and is not read as JSON here - a lone half of a pair, nested past reading: never given)
        let lone = r#"{"event":"call","key":1,"conn":4,"n":1,"tool":"\ud800"}"#.to_string();
        let deep = format!(r#"{{"event":"call","key":1,"conn":4,"n":1,"tool":"read","args":{{"x":{}1{}}}}}"#, "[".repeat(200), "]".repeat(200));
        assert_eq!(given(&e, "w1", &[lone, deep]), Vec::<String>::new());
        // (no key or connection the page takes - negative, a fraction, past what it holds: dropped)
        for bad in [json!({"event": "call", "key": 1, "conn": -1, "n": 1, "tool": "read"}), json!({"event": "call", "key": 1, "conn": 3.5, "n": 1, "tool": "read"}), json!({"event": "call", "key": 1, "conn": 9007199254740993u64, "n": 1, "tool": "read"})] {
            assert_eq!(given(&e, "w1", &[bad.to_string()]), Vec::<String>::new(), "{bad}");
        }
        // (its other lines as they are: ready, an answer, what its library printed, another event)
        let others = [r#"{"event": "ready", "version": "0.1.0"}"#, r#"{"id": 40, "ok": true, "result": {}}"#, "Loading...", r#"{"event": "progress"}"#].map(String::from);
        assert_eq!(given(&e, "w1", &others), others.to_vec());
        // (another worker's lines, an answer with "event" in its words among them, as they are)
        let words = [r#"{"id": 2, "ok": true, "result": {"text": "an event"}}"#, "not JSON with event in it"].map(String::from);
        assert_eq!(given(&e, "w9", &words), words.to_vec());
    }

    #[test]
    fn a_worker_of_the_role_listens_only_at_a_place_the_backend_made_for_it_once() {
        let (e, memory) = entrance();
        // (a worker of a plugin that does not fill the role: no place made)
        assert_eq!(e.listen("w9", 1).unwrap_err(), NOT_THE_ROLE);
        assert_eq!(*memory.made.lock().unwrap(), 0);
        // (a worker of the role, no place made for it: a listen of the page's own is refused - no place, an invented one, a place of another's)
        e.started("w1");
        e.started("w2");
        for (key, at) in [(1, "/places/1/socket"), (1, "/tmp/anywhere"), (1, "")] {
            assert_eq!(e.writes("w1", &listen_line(3, key, at)).unwrap_err(), NOT_MADE, "{at}");
        }
        let at = e.listen("w2", 1).unwrap();
        assert_eq!(e.writes("w1", &listen_line(3, 1, &at)).unwrap_err(), NOT_MADE);
        // (and nothing it says opens anything)
        assert_eq!(given(&e, "w1", &[json!({"id": 3, "ok": true, "result": {}}).to_string(), open(1, 1), call(1, 1, 1)]).len(), 1);
        // (a place made: listened at that place, once - not again, not at another key, not at the place under another key)
        let at = e.listen("w1", 7).unwrap();
        // (made, not yet listened at - and asked, not yet answered: nothing it says opens anything)
        assert_eq!(given(&e, "w1", &[open(7, 1)]), Vec::<String>::new());
        assert_eq!(e.writes("w1", &listen_line(4, 8, &at)).unwrap_err(), NOT_MADE);
        assert_eq!(e.writes("w1", &listen_line(4, 7, &format!("{at}/../x"))).unwrap_err(), NOT_MADE);
        assert_eq!(e.writes("w1", &format!("{}{}", listen_line(4, 7, &at), listen_line(5, 7, &at))).unwrap_err(), NOT_MADE);
        e.writes("w1", &listen_line(4, 7, &at)).unwrap();
        assert_eq!(given(&e, "w1", &[open(7, 1)]), Vec::<String>::new());
        assert_eq!(e.writes("w1", &listen_line(5, 7, &at)).unwrap_err(), NOT_MADE);
        assert!(e.listen("w1", 7).is_err(), "one listening a key");
        assert!(e.listen("w1", MAX_WHOLE + 1).is_err());
    }

    #[test]
    fn the_page_writes_a_worker_of_the_role_whole_lines_alone_each_read_as_the_worker_reads_it() {
        let (e, _) = entrance();
        e.started("w1");
        let at = e.listen("w1", 1).unwrap();
        let line = listen_line(4, 1, &at);
        // (split over two writes, a carriage return in it, not an object, NaN: refused - and none of it taken note of)
        let (a, b) = line.split_at(20);
        for bad in [a.to_string(), b.to_string(), line.replace(",\"key\"", ",\r\"key\""), "[1]\n".into(), "{\"id\":1,\"op\":\"ping\",\"x\":NaN}\n".into(), format!("{}{}", "{\"id\":1,\"op\":\"ping\"}\n", "{\"op\"\n")] {
            assert_eq!(e.writes("w1", &bad).unwrap_err(), WHOLE_LINES, "{bad:?}");
        }
        e.writes("w1", &line).unwrap();
        // (whole lines of any other request, and blank ones: written; another worker's as before)
        e.writes("w1", "{\"id\":9,\"op\":\"tools\",\"key\":1,\"tools\":[]}\n\n").unwrap();
        e.writes("w9", "anything").unwrap();
    }

    #[test]
    fn the_page_is_told_it_listens_only_once_the_place_is_checked() {
        let (e, memory) = entrance();
        e.started("w1");
        // (the check fails: the answer given as not ok, saying why; the listening stopped, its place taken away)
        *memory.refuse.lock().unwrap() = Some("/places/1/socket: open to other users".into());
        let at = e.listen("w1", 1).unwrap();
        e.writes("w1", &listen_line(4, 1, &at)).unwrap();
        // (a part of the answer as it comes decides nothing)
        let part = r#"{"id": 4, "partial": "binding"}"#;
        assert_eq!(e.heard("w1", part).as_deref(), Some(part));
        let told: Value = serde_json::from_str(&e.heard("w1", r#"{"id": 4.0, "ok": true, "result": {}}"#).unwrap()).unwrap();
        assert_eq!(told, json!({"id": 4.0, "ok": false, "error": "Not listening: /places/1/socket: open to other users"}));
        assert_eq!(*memory.removed.lock().unwrap(), vec![at.clone()]);
        assert_eq!(given(&e, "w1", &[open(1, 1)]), Vec::<String>::new());
        // (the worker could not listen: its answer given as it is, the place taken away)
        *memory.refuse.lock().unwrap() = None;
        let at = e.listen("w1", 2).unwrap();
        e.writes("w1", &listen_line(5, 2, &at)).unwrap();
        let no = r#"{"id": 5, "ok": false, "error": "could not bind"}"#;
        assert_eq!(e.heard("w1", no).as_deref(), Some(no));
        assert_eq!(memory.removed.lock().unwrap().last(), Some(&at));
        assert_eq!(given(&e, "w1", &[open(2, 1)]), Vec::<String>::new());
        // (checked: listening, and a program's open given)
        listening(&e, 3, 6);
        assert_eq!(given(&e, "w1", &[open(3, 1)]), vec![open(3, 1)]);
    }

    #[test]
    fn a_listening_stopped_is_dead_its_place_gone_its_connections_forgotten() {
        let (e, memory) = entrance();
        e.started("w1");
        let opened = |key: u64, id: i64| {
            let at = listening(&e, key, id);
            assert_eq!(given(&e, "w1", &[open(key, 1)]).len(), 1);
            e.writes("w1", &opened_line(id + 100, key, 1, true)).unwrap();
            assert_eq!(given(&e, "w1", &[call(key, 1, 1)]).len(), 1);
            at
        };
        let removed = || memory.removed.lock().unwrap().clone();
        // (unlisten written: its place gone before the worker reads it; its connection's calls and opens dropped)
        let first = opened(1, 10);
        e.writes("w1", "{\"id\":20,\"op\":\"unlisten\",\"key\":1}\n").unwrap();
        assert_eq!(removed(), vec![first.clone()]);
        assert_eq!(given(&e, "w1", &[call(1, 1, 2), open(1, 2)]), Vec::<String>::new());
        // (its key never used again on the worker; a listening again: a new key, a new place, never the old)
        assert!(e.listen("w1", 1).unwrap_err().contains("used"));
        let second = opened(2, 11);
        assert_ne!(second, first);
        // (stopped from Meno's side - its key not to be used again either)
        e.stop("w1", 2);
        assert_eq!(removed(), vec![first.clone(), second.clone()]);
        assert_eq!(given(&e, "w1", &[call(2, 1, 3)]), Vec::<String>::new());
        assert!(e.listen("w1", 2).is_err());
        // (the page loaded anew, Meno quitting: every listening stopped, the worker still the role's)
        let third = opened(3, 12);
        e.end_all();
        assert_eq!(removed().last(), Some(&third));
        assert_eq!(given(&e, "w1", &[call(3, 1, 2)]), Vec::<String>::new());
        assert!(e.listen("w1", 3).is_err());
        let fourth = opened(4, 13);
        // (the worker gone: its listenings stopped, and it forgotten)
        e.ended("w1");
        assert_eq!(removed().last(), Some(&fourth));
        assert_eq!(given(&e, "w1", &[call(4, 1, 2), open(4, 2)]), Vec::<String>::new());
        assert_eq!(e.listen("w1", 5).unwrap_err(), NOT_THE_ROLE);
        assert_eq!(removed().len(), 4);
    }

    #[test]
    fn a_plugin_fills_the_role_alone_naming_no_hosts_and_its_worker_goes_out_nowhere() {
        assert!(fills(&json!({"roles": [{"role": ROLE}]})));
        assert!(fills(&json!({"roles": [{"role": ROLE}], "steps": [], "reads": [], "writes": []})));
        for bad in [
            json!({"roles": [{"role": ROLE, "hosts": ["api.example.com"]}]}),
            json!({"roles": [{"role": ROLE, "hosts": []}]}),
            json!({"roles": [{"role": ROLE, "hosts": null}]}),
            json!({"roles": [{"role": ROLE}, {"role": "smiles"}]}),
            json!({"roles": [{"role": "smiles"}]}),
            json!({"roles": [{"role": ROLE}], "steps": [{"kinds": ["optimize"]}]}),
            json!({"roles": [{"role": ROLE}], "reads": ["xyz"]}),
            json!({"roles": [{"role": ROLE}], "writes": "xyz"}),
            json!({"roles": {"role": ROLE}}),
            json!({}),
        ] {
            assert!(!fills(&bad), "{bad}");
        }
        // (naming no hosts, its worker is given no network task: started pointed nowhere, as lib.rs starts every such worker)
        assert_eq!(crate::model::hosted_of(&json!({"roles": [{"role": ROLE}]})), None);
    }

    #[cfg(not(unix))]
    #[test]
    fn on_windows_nothing_listens_yet_and_says_so() {
        let e = Entrance::default();
        e.started("w1");
        assert_eq!(e.listen("w1", 1).unwrap_err(), NOT_YET);
        assert_eq!(e.writes("w1", &listen_line(1, 1, r"\\.\pipe\anything")).unwrap_err(), NOT_MADE);
        assert_eq!(given(&e, "w1", &[open(1, 1), call(1, 1, 1)]), Vec::<String>::new());
        assert_eq!(e.sweep(), 0);
    }

    #[cfg(unix)]
    mod local_sockets {
        use super::*;
        use std::ffi::CString;
        use std::fs::{self, Permissions};
        use std::os::unix::fs::{symlink, MetadataExt, PermissionsExt};
        use std::os::unix::net::UnixListener;
        use std::path::Path;

        /// A root of its own for one test, short enough for a socket's path, taken away after.
        struct Root(PathBuf);

        impl Root {
            fn new() -> Self {
                let top = PathBuf::from("/tmp").join(format!("me-{}", &uuid::Uuid::new_v4().simple().to_string()[..8]));
                fs::create_dir(&top).unwrap();
                fs::set_permissions(&top, Permissions::from_mode(0o700)).unwrap();
                Root(top)
            }

            fn root(&self) -> PathBuf {
                self.0.join("meno-entrance")
            }

            fn places(&self, pid: u32) -> LocalSockets {
                LocalSockets::at(self.root(), pid, me())
            }
        }

        impl Drop for Root {
            fn drop(&mut self) {
                let _ = fs::remove_dir_all(&self.0);
            }
        }

        fn me() -> u32 {
            // SAFETY: as in LocalSockets::system.
            unsafe { libc::geteuid() }
        }

        fn mode(p: &Path) -> u32 {
            fs::symlink_metadata(p).unwrap().mode() & 0o777
        }

        /// A local socket bound at `at`, the person's alone, as the worker is to make it.
        fn bound(at: &str) -> UnixListener {
            let l = UnixListener::bind(at).unwrap();
            fs::set_permissions(at, Permissions::from_mode(0o600)).unwrap();
            l
        }

        fn fifo(at: &str) {
            let c = CString::new(at).unwrap();
            // SAFETY: a path as a C string, and a mode.
            assert_eq!(unsafe { libc::mkfifo(c.as_ptr(), 0o600) }, 0);
        }

        #[test]
        fn each_listening_is_made_afresh_in_folders_the_persons_alone() {
            let r = Root::new();
            let places = r.places(std::process::id());
            let a = places.make().unwrap();
            let b = places.make().unwrap();
            // (the root, this Meno's folder, and each listening's: folders of this user's, 0700, read back without following links)
            let own = r.root().join(std::process::id().to_string());
            for dir in [r.root(), own.clone(), a.dir.clone(), b.dir.clone()] {
                let m = fs::symlink_metadata(&dir).unwrap();
                assert!(m.file_type().is_dir() && m.uid() == me() && mode(&dir) == 0o700, "{}: {:o}", dir.display(), mode(&dir));
            }
            assert_eq!(a.dir.parent(), Some(own.as_path()));
            assert_eq!(PathBuf::from(&a.at), a.dir.join("socket"));
            assert!(a.dir != b.dir, "each listening a folder of its own");
            // (nothing listening there yet)
            assert!(places.check(&a).unwrap_err().contains("nothing is listening there"));
            bound(&a.at);
            assert_eq!(places.check(&a), Ok(()));
            // (taken away, with what is in it)
            places.remove(&a);
            assert!(!a.dir.exists());
            assert!(places.check(&a).is_err());
        }

        #[test]
        fn the_root_is_named_with_the_users_number_so_no_other_user_stands_in_its_way() {
            let system = LocalSockets::system();
            assert_eq!(system.root().file_name().and_then(|n| n.to_str()), Some(format!("meno-entrance-{}", me()).as_str()));
            // (another user's folder of the plain name, or of their own number, is never this user's root)
            assert_ne!(system.root().file_name().and_then(|n| n.to_str()), Some("meno-entrance"));
        }

        #[cfg(target_os = "macos")]
        #[test]
        fn a_folder_or_socket_an_access_list_opens_to_others_is_refused() {
            let r = Root::new();
            let places = r.places(std::process::id());
            let give = |path: &Path, entry: &str| assert!(std::process::Command::new("/bin/chmod").arg("+a").arg(entry).arg(path).status().unwrap().success());
            // (the socket: everyone let read and write it by a list, its mode still 0600)
            let p = places.make().unwrap();
            let _held = bound(&p.at);
            assert_eq!(places.check(&p), Ok(()));
            give(Path::new(&p.at), "everyone allow read,write");
            assert_eq!(mode(Path::new(&p.at)), 0o600);
            assert!(places.check(&p).unwrap_err().ends_with("open to others by an access list besides its mode"));
            // (its folder, its mode still 0700)
            let q = places.make().unwrap();
            let _held = bound(&q.at);
            give(&q.dir, "everyone allow list,search,add_file");
            assert_eq!(mode(&q.dir), 0o700);
            assert!(places.check(&q).unwrap_err().ends_with("open to others by an access list besides its mode"));
            // (the root: nothing more made in it)
            give(&r.root(), "everyone allow list,search,add_subdirectory");
            assert!(places.make().unwrap_err().ends_with("open to others by an access list besides its mode"));
            assert_eq!(local::listed(&r.0), Ok(false));
        }

        #[test]
        fn only_a_local_socket_of_the_persons_own_is_taken() {
            let r = Root::new();
            let places = r.places(std::process::id());
            // (a socket of another family has no path: nothing there - and whatever is there that is no local socket: a pipe, a file, a folder)
            let nothing = places.make().unwrap();
            assert!(places.check(&nothing).unwrap_err().ends_with("nothing is listening there"));
            let pipe = places.make().unwrap();
            fifo(&pipe.at);
            assert!(places.check(&pipe).unwrap_err().ends_with("not a local socket"));
            let file = places.make().unwrap();
            fs::write(&file.at, "").unwrap();
            fs::set_permissions(&file.at, Permissions::from_mode(0o600)).unwrap();
            assert!(places.check(&file).unwrap_err().ends_with("not a local socket"));
            let dir = places.make().unwrap();
            fs::create_dir(&dir.at).unwrap();
            fs::set_permissions(&dir.at, Permissions::from_mode(0o700)).unwrap();
            assert!(places.check(&dir).unwrap_err().ends_with("not a local socket"));
            // (a link to a socket of the person's own, elsewhere: refused, never followed)
            let real = places.make().unwrap();
            let _held = bound(&real.at);
            assert_eq!(places.check(&real), Ok(()));
            let link = places.make().unwrap();
            symlink(&real.at, &link.at).unwrap();
            assert!(places.check(&link).unwrap_err().ends_with("a link, not a place Meno made"));
        }

        #[test]
        fn a_socket_or_folder_others_may_open_or_that_is_anothers_is_refused() {
            let r = Root::new();
            let places = r.places(std::process::id());
            // (a socket with a bit for the group, or for others)
            for loose in [0o660, 0o606, 0o640, 0o604] {
                let p = places.make().unwrap();
                let _held = bound(&p.at);
                fs::set_permissions(&p.at, Permissions::from_mode(loose)).unwrap();
                assert!(places.check(&p).unwrap_err().ends_with("open to other users"), "{loose:o}");
            }
            // (its folder opened to others after it was made)
            let p = places.make().unwrap();
            let _held = bound(&p.at);
            assert_eq!(places.check(&p), Ok(()));
            fs::set_permissions(&p.dir, Permissions::from_mode(0o755)).unwrap();
            assert_eq!(places.check(&p).unwrap_err(), format!("{}: open to other users", p.dir.display()));
            fs::set_permissions(&p.dir, Permissions::from_mode(0o700)).unwrap();
            // (another user's - the socket, the folder: read as Meno run by another user reads them)
            let other = LocalSockets::at(r.root(), std::process::id(), me() + 1);
            assert!(other.check(&p).unwrap_err().ends_with("another user's"));
            let m = fs::symlink_metadata(&p.at).unwrap();
            assert_eq!(local::theirs_alone(&m, me() + 1, true), Err("another user's"));
            assert_eq!(local::theirs_alone(&m, me(), true), Ok(()));
            // (a root another user made: nothing made in it)
            let fresh = Root::new();
            let theirs = LocalSockets::at(fresh.root(), 1234, me() + 1);
            assert!(theirs.make().unwrap_err().ends_with("another user's"));
            assert!(fs::read_dir(fresh.root()).unwrap().next().is_none());
        }

        #[test]
        fn a_link_in_place_of_any_folder_refuses_the_listening() {
            // (the root a link to a folder of the person's own: refused, nothing made where it points)
            let r = Root::new();
            let elsewhere = r.0.join("elsewhere");
            fs::create_dir(&elsewhere).unwrap();
            fs::set_permissions(&elsewhere, Permissions::from_mode(0o700)).unwrap();
            symlink(&elsewhere, r.root()).unwrap();
            assert!(r.places(4321).make().unwrap_err().ends_with("a link, not a place Meno made"));
            assert!(fs::read_dir(&elsewhere).unwrap().next().is_none());
            // (this Meno's folder a link)
            let r = Root::new();
            fs::create_dir(r.root()).unwrap();
            fs::set_permissions(r.root(), Permissions::from_mode(0o700)).unwrap();
            let elsewhere = r.0.join("elsewhere");
            fs::create_dir(&elsewhere).unwrap();
            fs::set_permissions(&elsewhere, Permissions::from_mode(0o700)).unwrap();
            symlink(&elsewhere, r.root().join("4321")).unwrap();
            assert!(r.places(4321).make().unwrap_err().ends_with("a link, not a place Meno made"));
            assert!(fs::read_dir(&elsewhere).unwrap().next().is_none());
            // (a root opened to others: refused, as a folder that is not the person's alone)
            let r = Root::new();
            fs::create_dir(r.root()).unwrap();
            fs::set_permissions(r.root(), Permissions::from_mode(0o755)).unwrap();
            assert!(r.places(4321).make().unwrap_err().ends_with("open to other users"));
            // (a listening's folder made a link after: refused at the check; taking it away takes the link alone)
            let r = Root::new();
            let places = r.places(std::process::id());
            let p = places.make().unwrap();
            let real = places.make().unwrap();
            let _held = bound(&real.at);
            fs::remove_dir(&p.dir).unwrap();
            symlink(&real.dir, &p.dir).unwrap();
            assert!(places.check(&p).unwrap_err().ends_with("a link, not a place Meno made"));
            places.remove(&p);
            assert!(fs::symlink_metadata(&p.dir).is_err());
            assert_eq!(places.check(&real), Ok(()));
        }

        #[test]
        fn a_path_too_long_for_a_socket_is_said_and_nothing_made() {
            let r = Root::new();
            let deep = r.0.join("a".repeat(60)).join("b".repeat(60));
            fs::create_dir_all(&deep).unwrap();
            let places = LocalSockets::at(deep.join("meno-entrance"), 1, me());
            assert!(places.make().unwrap_err().contains("too long a path for a local socket"));
            assert!(fs::read_dir(deep.join("meno-entrance").join("1")).unwrap().next().is_none());
        }

        #[test]
        fn at_start_what_an_ended_meno_left_is_taken_away_and_a_running_ones_kept() {
            let r = Root::new();
            // (a Meno running - this test's own process stands for it - and two ended: processes that were, waited for)
            let reaped = || {
                let mut gone = std::process::Command::new("true").spawn().unwrap();
                let pid = gone.id();
                gone.wait().unwrap();
                pid
            };
            let (ended, also) = (reaped(), reaped());
            let running = r.places(std::process::id());
            let left = r.places(ended);
            let kept = running.make().unwrap();
            let lost = left.make().unwrap();
            let _held = bound(&kept.at);
            let _dead = bound(&lost.at);
            // (a link named as an ended Meno's, to a folder of the person's: the link alone taken away; a name that is no process's kept)
            let target = r.0.join("target");
            fs::create_dir(&target).unwrap();
            symlink(&target, r.root().join(also.to_string())).unwrap();
            fs::create_dir(r.root().join("notes")).unwrap();
            // (swept by a new Meno, of another process)
            let new = r.places(u32::MAX - 1);
            assert_eq!(new.sweep(), 2);
            assert!(kept.dir.exists() && !lost.dir.exists());
            assert!(!r.root().join(ended.to_string()).exists());
            assert!(target.exists() && fs::symlink_metadata(r.root().join(also.to_string())).is_err());
            assert!(r.root().join("notes").exists());
            // (its own folder, left by an earlier Meno of the same number: taken away as it starts)
            assert_eq!(running.sweep(), 1);
            assert!(!kept.dir.exists());
            // (a root that is not the person's own folder: nothing touched)
            fs::set_permissions(r.root(), Permissions::from_mode(0o755)).unwrap();
            let p = r.root().join("1");
            fs::create_dir(&p).unwrap();
            assert_eq!(new.sweep(), 0);
            assert!(p.exists());
        }

        #[test]
        fn a_listening_on_this_computer_end_to_end() {
            let r = Root::new();
            let e = Entrance::new(Box::new(r.places(std::process::id())));
            e.started("w1");
            let at = e.listen("w1", 1).unwrap();
            e.writes("w1", &listen_line(4, 1, &at)).unwrap();
            // (the worker said it listens before it made its socket the person's alone: the page told it does not)
            let held = UnixListener::bind(&at).unwrap();
            fs::set_permissions(&at, Permissions::from_mode(0o666)).unwrap();
            let told: Value = serde_json::from_str(&e.heard("w1", r#"{"id":4,"ok":true,"result":{}}"#).unwrap()).unwrap();
            assert_eq!(told["ok"], json!(false));
            assert!(told["error"].as_str().unwrap().ends_with("open to other users"), "{told}");
            assert!(!Path::new(&at).exists());
            drop(held);
            // (as it is to: listening; a program connects, core opens it, its calls pass)
            let at = e.listen("w1", 2).unwrap();
            e.writes("w1", &listen_line(5, 2, &at)).unwrap();
            let _held = bound(&at);
            let ok = r#"{"id":5,"ok":true,"result":{}}"#;
            assert_eq!(e.heard("w1", ok).as_deref(), Some(ok));
            assert_eq!(given(&e, "w1", &[open(2, 1)]), vec![open(2, 1)]);
            e.writes("w1", &opened_line(6, 2, 1, true)).unwrap();
            assert_eq!(given(&e, "w1", &[call(2, 1, 1)]), vec![call(2, 1, 1)]);
            // (the worker gone: folder and socket gone, its calls dropped)
            let dir = Path::new(&at).parent().unwrap().to_path_buf();
            e.ended("w1");
            assert!(!dir.exists());
            assert_eq!(given(&e, "w1", &[call(2, 1, 2)]), Vec::<String>::new());
        }
    }
}
