//! The outside entrance (docs/CONVERSATIONS.md, *The outside entrance, as built*): a session of a program
//! outside Meno, on this computer, joined to one conversation by a code the person gives it.
//!
//! Meno's backend listens on one local socket, and only while a conversation waits with a code or holds a
//! pair. A program's connection reaches nothing until it gives a live code; then one row - a pair - is
//! written, that connection to that conversation, and a key is given for it. Every later line for the pair
//! carries that key, and is matched against the keys of that connection's own rows alone: the backend, never
//! the program, says which conversation a call is for. One connection may hold several pairs - one for each
//! of the program's chats, each with its own key - and a conversation holds one at most.
//!
//! All of it is one value (`State`) behind one lock; each line is one call over it, with the clock given in.
//! A wrong code or key is answered after a second, waited for once the lock is let go.
//!
//! Windows: a named pipe open to the person alone is to come; until then every command says so (`NOT_YET`).

// (on Windows nothing listens, so what reads a connection is not used there yet)
#![cfg_attr(not(unix), allow(dead_code))]

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde_json::{json, Map, Value};

/// The role a plugin that lets a program outside Meno connect fills (lib/plugins/roles.ts).
pub const ROLE: &str = "outside-entrance";

/// What a command is told where no plugin in place fills the role.
pub const NOT_THE_ROLE: &str = "no plugin in place lets a program outside Meno connect";

/// Windows, for now: no named pipe yet, so nothing listens.
#[cfg(any(not(unix), test))]
pub const NOT_YET: &str = "A program outside Meno cannot connect on Windows yet";

/// What `entrance_code` is told where another Meno of this user's holds the place (its lock).
pub const ANOTHER_MENO: &str = "another Meno on this computer is taking sessions";

/// The largest whole number the page holds exactly (JavaScript's `Number.MAX_SAFE_INTEGER`).
const MAX_WHOLE: u64 = (1 << 53) - 1;

/// How many connections may be joined to nothing at once: one more is closed as it comes.
pub const MOST_WAITING: usize = 8;

/// How many connections there may be at once, joined or not: one more is closed as it comes.
pub const MOST_CONNECTIONS: usize = 64;

/// How many pairs one connection may hold at once - one for each of the program's chats.
pub const MOST_PAIRS: usize = 16;

/// The longest line read from a program, in bytes, its line's end not counted: a longer one closes its connection.
pub const LONGEST_LINE: usize = 1 << 20;

/// How long a code lives.
pub const LIFE: Duration = Duration::from_secs(300);

/// How long a wrong code, or a wrong key, waits for its answer.
pub const WAIT: Duration = Duration::from_secs(1);

/// The wrong code that closes its connection.
pub const MOST_WRONG: u32 = 5;

/// The longest label a program says of itself (`client`, `folder`), and a workspace's name, in characters.
const LABEL: usize = 200;

/// The signs of a code and of a key: no two that look alike (no 0 or O, 1 or I).
pub const ALPHABET: &[u8; 32] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

pub const NOT_GOOD: &str = "That code is not good. Ask the person for the code now shown on the conversation.";
pub const NOT_JOINED: &str = "This session is not joined to a conversation in Meno. Ask the person to press \"Join a session\" on one and give you its code, then call join.";
pub const NOT_THIS_CHAT: &str = "This chat is not the one joined here. If you are, give the key join gave this session, as \"key\".";
pub const PERSON_ENDED: &str = "The person ended this session's join in Meno.";
pub const GONE: &str = "The conversation this session was joined to is gone.";
pub const LEFT: &str = "Left.";

/// What a command is told where a conversation already holds a pair.
pub const PAIRED: &str = "a session is joined to this conversation already";

/// The events the page is told, each sent to the window the code was asked from.
pub const JOINED: &str = "entrance:joined";
pub const CALL: &str = "entrance:call";
pub const ENDED: &str = "entrance:ended";
pub const CODE_ENDED: &str = "entrance:code_ended";

/// Whether a plugin's manifest in place fills the outside entrance as Meno takes it (lib/plugins/manifest
/// `acceptManifest`): that role alone, naming no hosts - not even an empty list - and nothing else: no other
/// role, no step, no file read or written. Read from the manifest in place, never from the page, as
/// `model::hosted_of` reads a model's.
pub fn fills(manifest: &Value) -> bool {
    let Some(roles) = manifest.get("roles").and_then(Value::as_array) else { return false };
    let more = |k: &str| manifest.get(k).is_some_and(|v| v.as_array().is_none_or(|a| !a.is_empty()));
    roles.len() == 1 && roles[0].get("role").and_then(Value::as_str) == Some(ROLE) && roles[0].get("hosts").is_none() && !["steps", "reads", "writes"].into_iter().any(more)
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

/// A whole number from 0, as the page takes one.
fn whole(v: Option<&Value>) -> Option<u64> {
    js_whole(v).and_then(|i| u64::try_from(i).ok())
}

fn op(o: &Map<String, Value>) -> Option<&str> {
    o.get("op").and_then(Value::as_str)
}

/// A label a program says of itself: text, cut to `LABEL` characters; anything else, none.
fn label(v: Option<&Value>) -> String {
    v.and_then(Value::as_str).map(|s| s.chars().take(LABEL).collect()).unwrap_or_default()
}

/// What a conversation reaches: inside its frame, or the whole page.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Scope {
    Frame,
    Page,
}

impl Scope {
    /// As the page names it: `frame` or `page`.
    pub fn parse(name: &str) -> Option<Scope> {
        match name {
            "frame" => Some(Scope::Frame),
            "page" => Some(Scope::Page),
            _ => None,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Scope::Frame => "frame",
            Scope::Page => "page",
        }
    }

    /// As the join's answer says it to the session.
    fn words(self) -> &'static str {
        match self {
            Scope::Frame => "to a conversation that works inside its frame",
            Scope::Page => "to a conversation over the whole page",
        }
    }
}

/// What a command refuses where the page names no scope Meno knows.
pub const NO_SCOPE: &str = "a conversation's scope is frame or page";

/// The clock: the moment, for lives and waits, and the wall's time in milliseconds, for what the page is told.
#[derive(Clone, Copy, Debug)]
pub struct Now {
    pub at: Instant,
    pub wall: u64,
}

impl Now {
    pub fn system() -> Now {
        let wall = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX));
        Now { at: Instant::now(), wall }
    }
}

/// Eight signs of the alphabet, five random bits each from the system's generator (through a version-4 UUID's
/// first five bytes, which are random whole).
fn draw() -> [u8; 8] {
    let id = uuid::Uuid::new_v4();
    let bits = id.as_bytes()[..5].iter().fold(0u64, |n, &b| (n << 8) | u64::from(b));
    std::array::from_fn(|i| ALPHABET[((bits >> (35 - 5 * i)) & 31) as usize])
}

/// Eight signs as the person and the session read them: `K7Q2-M9XD`.
fn shown(signs: &[u8; 8]) -> String {
    let s: String = signs.iter().map(|&b| char::from(b)).collect();
    format!("{}-{}", &s[..4], &s[4..])
}

/// The eight signs of a code or a key as given: hyphens and spaces left out, letters taken in either case; and
/// for a key, `pair` before them too. None where eight are not left.
fn signs_of(text: &str, key: bool) -> Option<[u8; 8]> {
    let mut s: Vec<u8> = text.bytes().filter(|b| *b != b'-' && !b.is_ascii_whitespace()).map(|b| b.to_ascii_uppercase()).collect();
    // (no key's signs begin so: the alphabet has no I)
    if key && s.starts_with(b"PAIR") {
        s.drain(..4);
    }
    s.try_into().ok()
}

/// Whether two sets of signs are the same, in time that does not depend on where they differ.
fn same(a: &[u8; 8], b: &[u8; 8]) -> bool {
    let d = a.iter().zip(b).fold(0u8, |d, (x, y)| d | (x ^ y));
    std::hint::black_box(d) == 0
}

/// Signs no code or key is: compared in place of a given one that is not eight signs, so that every comparison is made.
const NONE: [u8; 8] = [0; 8];

/// An answer to a program's line `n`.
fn answer(n: u64, ok: bool, text: &str) -> String {
    json!({"op": "answer", "n": n, "ok": ok, "text": text}).to_string()
}

/// An event for the page, to the window `window`.
#[derive(Clone, Debug, PartialEq)]
pub struct Told {
    pub window: String,
    pub event: &'static str,
    pub payload: Value,
}

/// A live code: for one conversation of one window, until its time.
struct Code {
    signs: [u8; 8],
    window: String,
    workspace: String,
    conversation: u64,
    scope: Scope,
    until: Instant,
}

impl Code {
    fn ended(&self, why: &str) -> Told {
        Told { window: self.window.clone(), event: CODE_ENDED, payload: json!({"workspace": self.workspace, "conversation": self.conversation, "why": why}) }
    }
}

/// A pair: one connection's session joined to one conversation, by the code it gave, with its key.
#[derive(Clone, PartialEq)]
pub struct Row {
    pub pair: u64,
    pub conn: u64,
    pub window: String,
    pub workspace: String,
    pub conversation: u64,
    pub scope: Scope,
    key: [u8; 8],
    pub client: String,
    pub folder: String,
    pub code: String,
    pub at: u64,
}

/// Every field but the key.
impl std::fmt::Debug for Row {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Row")
            .field("pair", &self.pair)
            .field("conn", &self.conn)
            .field("window", &self.window)
            .field("workspace", &self.workspace)
            .field("conversation", &self.conversation)
            .field("scope", &self.scope)
            .field("client", &self.client)
            .field("folder", &self.folder)
            .field("code", &self.code)
            .field("at", &self.at)
            .finish_non_exhaustive()
    }
}

/// A program's connection: its wrong codes, the labels it said, and the pairs of its ended from Meno's side, by
/// their keys, with what its session's next line for one is told.
#[derive(Default)]
struct Conn {
    wrong: u32,
    client: String,
    folder: String,
    ended: Vec<([u8; 8], &'static str)>,
}

/// What a code made is given as: its signs, shown; its end, by the wall's clock in milliseconds.
#[derive(Debug)]
pub struct Made {
    pub code: String,
    pub until: u64,
    at: Instant,
}

/// What a line of a program's comes to: the answer to it, and when, at the soonest; whether its connection is
/// closed after; and what the page is told.
#[derive(Debug, Default)]
pub struct Heard {
    pub answer: Option<String>,
    pub not_before: Option<Instant>,
    pub close: bool,
    told: Vec<Told>,
}

/// The entrance's whole state: the live codes, the connections, the pairs, and the calls of each pair waiting
/// for the page's answer (by their `n`, and whether each is `joined`).
#[derive(Default)]
pub struct State {
    codes: Vec<Code>,
    conns: HashMap<u64, Conn>,
    rows: HashMap<u64, Row>,
    asked: HashMap<u64, Vec<(u64, bool)>>,
    next_conn: u64,
    next_pair: u64,
}

impl State {
    /// Whether anything is there to listen for: a live code or a pair.
    fn live(&self) -> bool {
        !self.codes.is_empty() || !self.rows.is_empty()
    }

    /// The codes whose time is over taken away, each said.
    fn expire(&mut self, now: Now, told: &mut Vec<Told>) {
        self.codes.retain(|c| {
            let alive = now.at < c.until;
            if !alive {
                told.push(c.ended("timed out"));
            }
            alive
        });
    }

    /// The pairs of a connection, in the order they were made.
    fn pairs_of(&self, conn: u64) -> Vec<u64> {
        let mut pairs: Vec<u64> = self.rows.values().filter(|r| r.conn == conn).map(|r| r.pair).collect();
        pairs.sort_unstable();
        pairs
    }

    fn code(&mut self, window: &str, workspace: &str, conversation: u64, scope: Scope, now: Now, told: &mut Vec<Told>) -> Result<Made, String> {
        if workspace.chars().count() > LABEL {
            return Err(format!("a workspace's name is at most {LABEL} characters"));
        }
        if conversation > MAX_WHOLE {
            return Err("not a conversation's number".into());
        }
        self.expire(now, told);
        let this = |w: &str, ws: &str, c: u64| w == window && ws == workspace && c == conversation;
        if self.rows.values().any(|r| this(&r.window, &r.workspace, r.conversation)) {
            return Err(PAIRED.into());
        }
        // (one live code a conversation: a new one replaces the old)
        if let Some(i) = self.codes.iter().position(|c| this(&c.window, &c.workspace, c.conversation)) {
            told.push(self.codes.remove(i).ended("replaced"));
        }
        let signs = loop {
            let s = draw();
            if !self.codes.iter().any(|c| c.signs == s) {
                break s;
            }
        };
        let until = now.at + LIFE;
        self.codes.push(Code { signs, window: window.into(), workspace: workspace.into(), conversation, scope, until });
        Ok(Made { code: shown(&signs), until: now.wall + LIFE.as_millis() as u64, at: until })
    }

    fn cancel(&mut self, window: &str, workspace: &str, conversation: u64) {
        self.codes.retain(|c| !(c.window == window && c.workspace == workspace && c.conversation == conversation));
    }

    /// Pair `pair` ended, said to the page once, `why`; where it was ended from Meno's side, what its session's
    /// next line for it is told (`note`).
    fn end_row(&mut self, pair: u64, why: &str, note: Option<&'static str>, told: &mut Vec<Told>) {
        let Some(row) = self.rows.remove(&pair) else { return };
        self.asked.remove(&pair);
        if let (Some(note), Some(c)) = (note, self.conns.get_mut(&row.conn)) {
            c.ended.push((row.key, note));
            if c.ended.len() > MOST_PAIRS {
                c.ended.remove(0);
            }
        }
        told.push(Told { window: row.window, event: ENDED, payload: json!({"pair": row.pair, "workspace": row.workspace, "conversation": row.conversation, "why": why}) });
    }

    /// The pair of one conversation of one window, ended by the person.
    fn end(&mut self, window: &str, workspace: &str, conversation: u64, told: &mut Vec<Told>) {
        let mut pairs: Vec<u64> = self.rows.values().filter(|r| r.window == window && r.workspace == workspace && r.conversation == conversation).map(|r| r.pair).collect();
        pairs.sort_unstable();
        for pair in pairs {
            self.end_row(pair, "ended", Some(PERSON_ENDED), told);
        }
    }

    /// A window's codes and pairs ended: its page loaded anew (`reset`), or the window closed (`window`).
    fn window_gone(&mut self, window: &str, why: &str, told: &mut Vec<Told>) {
        self.codes.retain(|c| c.window != window);
        let mut pairs: Vec<u64> = self.rows.values().filter(|r| r.window == window).map(|r| r.pair).collect();
        pairs.sort_unstable();
        for pair in pairs {
            self.end_row(pair, why, Some(GONE), told);
        }
    }

    /// Meno quitting: every code and pair ended.
    fn quit(&mut self, told: &mut Vec<Told>) {
        self.codes.clear();
        let mut pairs: Vec<u64> = self.rows.keys().copied().collect();
        pairs.sort_unstable();
        for pair in pairs {
            self.end_row(pair, "quit", Some(GONE), told);
        }
    }

    /// A program's connection taken, given a number of the backend's own - or None, and it is closed at once:
    /// as many joined to nothing as may be, or as many in all.
    fn accept(&mut self) -> Option<u64> {
        let unjoined = self.conns.keys().filter(|c| !self.rows.values().any(|r| r.conn == **c)).count();
        if unjoined >= MOST_WAITING || self.conns.len() >= MOST_CONNECTIONS {
            return None;
        }
        self.next_conn += 1;
        self.conns.insert(self.next_conn, Conn::default());
        Some(self.next_conn)
    }

    /// A connection closed: every pair of its ended, each said.
    fn closed(&mut self, conn: u64, told: &mut Vec<Told>) {
        self.conns.remove(&conn);
        for pair in self.pairs_of(conn) {
            self.end_row(pair, "closed", None, told);
        }
    }

    /// The page's answer to call `n` of pair `pair`, from the window the pair is of: the line for its connection,
    /// and the connection; None where no such call waits - the pair gone, or never asked.
    fn answer(&mut self, window: &str, pair: u64, n: u64, ok: bool, text: &str, picture: Option<Value>) -> Option<(u64, String)> {
        let row = self.rows.get(&pair).filter(|r| r.window == window)?;
        let asked = self.asked.get_mut(&pair)?;
        let (_, joined) = asked.remove(asked.iter().position(|(m, _)| *m == n)?);
        let mut line = json!({"op": "answer", "n": n, "ok": ok, "text": text});
        if let Some(picture) = picture {
            line["picture"] = picture;
        }
        // (`joined`'s answer says too what the conversation reaches, as the row has it)
        if joined {
            line["scope"] = json!(row.scope.name());
        }
        Some((row.conn, line.to_string()))
    }

    /// A line of connection `conn`'s, whole, as read at `now`.
    fn read(&mut self, conn: u64, line: &str, now: Now) -> Heard {
        let mut heard = Heard::default();
        let close = Heard { close: true, ..Heard::default() };
        if !self.conns.contains_key(&conn) {
            return close;
        }
        let Ok(Value::Object(o)) = serde_json::from_str::<Value>(line) else { return close };
        match op(&o) {
            Some("hello") => {
                if whole(o.get("v")) != Some(1) {
                    return close;
                }
                if let Some(c) = self.conns.get_mut(&conn) {
                    c.client = label(o.get("client"));
                    c.folder = label(o.get("folder"));
                }
            }
            Some("join") => {
                let Some(n) = whole(o.get("n")) else { return close };
                let code = o.get("code").and_then(Value::as_str).unwrap_or("");
                self.join(conn, n, code, now, &mut heard);
            }
            Some(kind @ ("call" | "joined" | "leave")) => {
                let Some(n) = whole(o.get("n")) else { return close };
                let (tool, args) = if kind == "call" {
                    let Some(tool) = o.get("tool").and_then(Value::as_str) else { return close };
                    let args = match o.get("args") {
                        None => Value::Object(Map::new()),
                        Some(Value::Object(a)) => Value::Object(a.clone()),
                        Some(_) => return close,
                    };
                    (tool.to_string(), args)
                } else {
                    (kind.to_string(), Value::Object(Map::new()))
                };
                let key = o.get("key").filter(|k| !k.is_null());
                self.keyed(conn, n, kind, key, tool, args, now, &mut heard);
            }
            // (any other kind of line: dropped)
            _ => {}
        }
        heard
    }

    /// The live code equal to `code`, by its place: compared with every one, each in full.
    fn find(&self, code: &str) -> Option<usize> {
        let given = signs_of(code, false).unwrap_or(NONE);
        let mut found = None;
        for (i, c) in self.codes.iter().enumerate() {
            if same(&c.signs, &given) && found.is_none() {
                found = Some(i);
            }
        }
        found
    }

    /// `join`: in one call, under the one lock - the code found and taken, the pair written.
    fn join(&mut self, conn: u64, n: u64, code: &str, now: Now, heard: &mut Heard) {
        self.expire(now, &mut heard.told);
        let Some(i) = self.find(code) else {
            let Some(c) = self.conns.get_mut(&conn) else { return };
            c.wrong += 1;
            heard.answer = Some(answer(n, false, NOT_GOOD));
            heard.not_before = Some(now.at + WAIT);
            heard.close = c.wrong >= MOST_WRONG;
            return;
        };
        if self.pairs_of(conn).len() >= MOST_PAIRS {
            heard.answer = Some(answer(n, false, &format!("This program holds {MOST_PAIRS} joins in Meno over one connection, the most there may be. Leave one, then join again.")));
            return;
        }
        let code = self.codes.remove(i);
        let key = loop {
            let k = draw();
            if !self.rows.values().any(|r| r.key == k) {
                break k;
            }
        };
        self.next_pair += 1;
        let (client, folder) = self.conns.get(&conn).map(|c| (c.client.clone(), c.folder.clone())).unwrap_or_default();
        let row = Row {
            pair: self.next_pair,
            conn,
            window: code.window,
            workspace: code.workspace,
            conversation: code.conversation,
            scope: code.scope,
            key,
            client,
            folder,
            code: shown(&code.signs),
            at: now.wall,
        };
        heard.told.push(Told {
            window: row.window.clone(),
            event: JOINED,
            payload: json!({"pair": row.pair, "workspace": row.workspace, "conversation": row.conversation, "scope": row.scope.name(), "client": row.client, "folder": row.folder, "code": row.code, "at": row.at}),
        });
        heard.answer = Some(answer(
            n,
            true,
            &format!(
                "Joined with the code {} {}. This session's key is pair-{}. Give it as \"key\" in every call to Meno's tools from now on. Keep it to this session; a helper working for this session may use it. Call joined to see what this session may do here.",
                row.code,
                row.scope.words(),
                shown(&key)
            ),
        ));
        self.rows.insert(row.pair, row);
    }

    /// The note of a pair of `conn`'s ended from Meno's side whose key is `key`, taken: said once.
    fn note(&mut self, conn: u64, key: &[u8; 8]) -> Option<&'static str> {
        let c = self.conns.get_mut(&conn)?;
        let mut found = None;
        for (i, (k, _)) in c.ended.iter().enumerate() {
            if same(k, key) && found.is_none() {
                found = Some(i);
            }
        }
        found.map(|i| c.ended.remove(i).1)
    }

    /// `call`, `joined`, `leave`: the pair is the one of this connection's own whose key is given - compared with
    /// each of them, each in full; no other connection's.
    #[allow(clippy::too_many_arguments)]
    fn keyed(&mut self, conn: u64, n: u64, kind: &str, key: Option<&Value>, tool: String, args: Value, now: Now, heard: &mut Heard) {
        let given = key.map(|k| k.as_str().and_then(|k| signs_of(k, true)));
        let probe = given.flatten().unwrap_or(NONE);
        let mine = self.pairs_of(conn);
        let mut found = None;
        for pair in &mine {
            if self.rows.get(pair).is_some_and(|r| same(&r.key, &probe)) && found.is_none() {
                found = Some(*pair);
            }
        }
        let Some(pair) = found else {
            let text = if let Some(note) = self.note(conn, &probe) {
                note
            } else if mine.is_empty() {
                NOT_JOINED
            } else {
                // (a key given that is none of this connection's: after a second - one at a time, as its lines are read)
                if given.is_some() {
                    heard.not_before = Some(now.at + WAIT);
                }
                NOT_THIS_CHAT
            };
            heard.answer = Some(answer(n, false, text));
            return;
        };
        if kind == "leave" {
            self.end_row(pair, "left", None, &mut heard.told);
            heard.answer = Some(answer(n, true, LEFT));
            return;
        }
        let Some(row) = self.rows.get(&pair) else { return };
        self.asked.entry(pair).or_default().push((n, kind == "joined"));
        // (from the row, and the line's number, tool and arguments alone)
        heard.told.push(Told {
            window: row.window.clone(),
            event: CALL,
            payload: json!({"pair": row.pair, "workspace": row.workspace, "conversation": row.conversation, "n": n, "tool": tool, "args": args}),
        });
    }
}

/// How the page is told an event: to a window, by its label.
pub type Tell = Box<dyn Fn(&str, &'static str, Value) + Send + Sync>;

/// Where Meno listens: a local socket of the person's alone on macOS and Linux (`Local`); nowhere yet on Windows
/// (`NotYet`); in memory in a test.
pub trait Place: Send + Sync {
    /// Whether a program outside Meno can connect here at all: in words where not.
    fn here(&self) -> Result<(), String>;
    /// Where it is, for the bridge: given without anything made.
    fn root(&self) -> String;
    /// Listening begun: each connection taken handed to `e`. Listening ends as what it gives is dropped.
    fn open(&self, e: &Entrance) -> Result<Box<dyn Open>, String>;
    /// At start: what a Meno that ended left, where no other Meno holds the place, taken away.
    fn sweep(&self);
}

/// Listening, while it is held.
pub trait Open: Send {}

struct Inner {
    state: Mutex<State>,
    place: Box<dyn Place>,
    open: Mutex<Option<Box<dyn Open>>>,
    writers: Mutex<HashMap<u64, Sender<String>>>,
    tell: Tell,
    timers: bool,
}

/// The entrance: its state, where it listens, and how it tells the page. A clone shares them.
///
/// Locks: `open` before `state`, never the other way; `writers` alone. The page is told after both are let go.
#[derive(Clone)]
pub struct Entrance(Arc<Inner>);

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Entrance {
    /// `timers`: whether each code's end is kept by a timer of its own (Meno), or only seen as the clock given
    /// in passes it (a test).
    pub fn new(place: Box<dyn Place>, tell: Tell, timers: bool) -> Self {
        Entrance(Arc::new(Inner { state: Mutex::new(State::default()), place, open: Mutex::new(None), writers: Mutex::new(HashMap::new()), tell, timers }))
    }

    /// The system's place: a local socket on macOS and Linux; none yet on Windows.
    pub fn system(tell: Tell) -> Self {
        #[cfg(unix)]
        let place: Box<dyn Place> = Box::new(Local::system());
        #[cfg(not(unix))]
        let place: Box<dyn Place> = Box::new(NotYet);
        Entrance::new(place, tell, true)
    }

    pub fn here(&self) -> Result<(), String> {
        self.0.place.here()
    }

    pub fn root(&self) -> String {
        self.0.place.root()
    }

    pub fn sweep(&self) {
        if self.here().is_ok() {
            self.0.place.sweep();
        }
    }

    fn state(&self) -> MutexGuard<'_, State> {
        lock(&self.0.state)
    }

    fn tell(&self, told: Vec<Told>) {
        for t in told {
            (self.0.tell)(&t.window, t.event, t.payload);
        }
    }

    /// Listening while there is anything to listen for, and only then.
    fn tend(&self) {
        let mut open = lock(&self.0.open);
        let live = self.state().live();
        if !live {
            // (dropped: the socket closed and taken away, the lock let go)
            *open = None;
        } else if open.is_none() {
            match self.0.place.open(self) {
                Ok(o) => *open = Some(o),
                Err(why) => crate::logfile::line("meno", &format!("outside entrance: not listening: {why}")),
            }
        }
    }

    /// A code for one conversation of `window`'s, asked on the person's press: listening begun where it was not.
    pub fn code(&self, window: &str, workspace: &str, conversation: u64, scope: Scope, now: Now) -> Result<Made, String> {
        self.here()?;
        let mut told = Vec::new();
        let made = {
            let mut open = lock(&self.0.open);
            if open.is_none() {
                *open = Some(self.0.place.open(self)?);
            }
            let made = self.state().code(window, workspace, conversation, scope, now, &mut told);
            let live = self.state().live();
            if !live {
                *open = None;
            }
            made
        };
        self.tell(told);
        if let (Ok(m), true) = (&made, self.0.timers) {
            let (e, until) = (self.clone(), m.at);
            let _ = std::thread::Builder::new().name("entrance-code".into()).spawn(move || {
                std::thread::sleep(until.saturating_duration_since(Instant::now()));
                e.expire(Now::system());
            });
        }
        made
    }

    /// The codes whose time is over at `now` taken away, each said.
    pub fn expire(&self, now: Now) {
        let mut told = Vec::new();
        self.state().expire(now, &mut told);
        self.tell(told);
        self.tend();
    }

    /// The live code of one conversation of `window`'s taken away, as the person cancels it.
    pub fn cancel(&self, window: &str, workspace: &str, conversation: u64) -> Result<(), String> {
        self.here()?;
        self.state().cancel(window, workspace, conversation);
        self.tend();
        Ok(())
    }

    /// The pair of one conversation of `window`'s ended by the person.
    pub fn end(&self, window: &str, workspace: &str, conversation: u64) -> Result<(), String> {
        self.here()?;
        let mut told = Vec::new();
        self.state().end(window, workspace, conversation, &mut told);
        self.tell(told);
        self.tend();
        Ok(())
    }

    /// The page's answer to call `n` of pair `pair`, written to that pair's connection: whether it was. Dropped
    /// where no such call of that window's waits - the pair gone above all.
    pub fn answer(&self, window: &str, pair: u64, n: u64, ok: bool, text: &str, picture: Option<Value>) -> Result<bool, String> {
        self.here()?;
        let picture = match picture {
            None | Some(Value::Null) => None,
            Some(p) if p.get("mime").is_some_and(Value::is_string) && p.get("base64").is_some_and(Value::is_string) => Some(json!({"mime": p["mime"], "base64": p["base64"]})),
            Some(_) => return Err("a picture is {mime, base64}".into()),
        };
        let line = self.state().answer(window, pair, n, ok, text, picture);
        Ok(line.is_some_and(|(conn, line)| self.send(conn, line)))
    }

    /// `window`'s page loaded anew: its codes and pairs ended.
    pub fn reset(&self, window: &str) -> Result<(), String> {
        self.here()?;
        self.window_ends(window, "reset");
        Ok(())
    }

    /// `window` closed: its codes and pairs ended.
    pub fn window_gone(&self, window: &str) {
        if self.here().is_ok() {
            self.window_ends(window, "window");
        }
    }

    fn window_ends(&self, window: &str, why: &str) {
        let mut told = Vec::new();
        self.state().window_gone(window, why, &mut told);
        self.tell(told);
        self.tend();
    }

    /// Meno quitting: every code and pair ended, and listening stopped.
    pub fn quit(&self) {
        let mut told = Vec::new();
        self.state().quit(&mut told);
        self.tell(told);
        *lock(&self.0.open) = None;
    }

    /// A program's connection taken, its answers to go to `out`: its number, or None, and it is closed at once.
    pub fn admit(&self, out: Sender<String>) -> Option<u64> {
        let conn = self.state().accept()?;
        lock(&self.0.writers).insert(conn, out);
        Some(conn)
    }

    /// A line of connection `conn`'s, whole, as read at `now`: what it comes to, the page told already.
    pub fn read(&self, conn: u64, line: &str, now: Now) -> Heard {
        let mut heard = self.state().read(conn, line, now);
        self.tell(std::mem::take(&mut heard.told));
        self.tend();
        heard
    }

    /// A line written to connection `conn`: whether it was handed on.
    fn send(&self, conn: u64, line: String) -> bool {
        lock(&self.0.writers).get(&conn).is_some_and(|w| w.send(line).is_ok())
    }

    /// Connection `conn` closed: its pairs ended, each said.
    pub fn closed(&self, conn: u64) {
        lock(&self.0.writers).remove(&conn);
        let mut told = Vec::new();
        self.state().closed(conn, &mut told);
        self.tell(told);
        self.tend();
    }

    #[cfg(test)]
    fn rows(&self) -> Vec<Row> {
        let mut rows: Vec<Row> = self.state().rows.values().cloned().collect();
        rows.sort_by_key(|r| r.pair);
        rows
    }

    #[cfg(test)]
    fn connections(&self) -> usize {
        self.state().conns.len()
    }
}

/// A connection's lines read, one at a time, each whole: a longer line than `LONGEST_LINE`, one cut short, or one
/// not in UTF-8 closes it, as what `read` says does. A wrong code's or key's answer waits here, the lock let go,
/// before the next line is read. Its pairs ended as it closes.
fn serve(e: &Entrance, conn: u64, input: impl Read) {
    let mut input = BufReader::new(input);
    let mut line = Vec::new();
    loop {
        line.clear();
        match (&mut input).take(LONGEST_LINE as u64 + 1).read_until(b'\n', &mut line) {
            Ok(0) | Err(_) => break,
            Ok(_) => {}
        }
        let Some(body) = line.strip_suffix(b"\n") else { break };
        let Ok(text) = std::str::from_utf8(body) else { break };
        let heard = e.read(conn, text, Now::system());
        if let Some(answer) = heard.answer {
            if let Some(t) = heard.not_before {
                std::thread::sleep(t.saturating_duration_since(Instant::now()));
            }
            e.send(conn, answer);
        }
        if heard.close {
            break;
        }
    }
    e.closed(conn);
}

/// Windows, for now: nothing listens, and every command says so.
#[cfg(any(not(unix), test))]
pub struct NotYet;

#[cfg(any(not(unix), test))]
impl Place for NotYet {
    fn here(&self) -> Result<(), String> {
        Err(NOT_YET.into())
    }

    fn root(&self) -> String {
        String::new()
    }

    fn open(&self, _e: &Entrance) -> Result<Box<dyn Open>, String> {
        Err(NOT_YET.into())
    }

    fn sweep(&self) {}
}

/// Plugin `id`'s folder, where its manifest in place fills the role.
fn role_dir(data: &Path, id: &str) -> Result<PathBuf, String> {
    let dir = crate::installed::dir(&crate::installed::root(data), id).map_err(|_| NOT_THE_ROLE.to_string())?;
    let manifest: Value = std::fs::read_to_string(dir.join("manifest.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).ok_or(NOT_THE_ROLE)?;
    if fills(&manifest) {
        Ok(dir)
    } else {
        Err(NOT_THE_ROLE.into())
    }
}

/// Whether any plugin in place in Meno's local data folder `data` fills the role: in words where none does.
pub fn any_fills(data: &Path) -> Result<(), String> {
    let root = crate::installed::root(data);
    if crate::installed::list(&root).iter().any(|p| role_dir(data, &p.id).is_ok()) {
        Ok(())
    } else {
        Err(NOT_THE_ROLE.into())
    }
}

/// `entrance_command`: plugin `plugin`'s bridge copied to `<data>/entrance/<plugin>/bridge.py`, and `tools`
/// written beside it as `tools.json` - the folder the person's alone (0700), each file written whole under another
/// name at 0600 and renamed into place; the bridge read without following a link. The copy's path.
#[cfg(unix)]
pub fn bridge(data: &Path, plugin: &str, tools: &Value) -> Result<PathBuf, String> {
    use std::io::Write;
    use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
    if !tools.is_object() {
        return Err("the tools are given as one JSON object".into());
    }
    let source = role_dir(data, plugin)?.join("bridge.py");
    let mut bytes = Vec::new();
    let mut f = std::fs::OpenOptions::new().read(true).custom_flags(libc::O_NOFOLLOW).open(&source).map_err(|e| local::said(&source, e))?;
    if !f.metadata().is_ok_and(|m| m.is_file()) {
        return Err(local::said(&source, "not a file"));
    }
    f.read_to_end(&mut bytes).map_err(|e| local::said(&source, e))?;
    let me = local::me();
    let folder = data.join("entrance");
    local::private_dir(&folder, me)?;
    let folder = folder.join(plugin);
    local::private_dir(&folder, me)?;
    let tools = serde_json::to_vec(tools).map_err(|e| e.to_string())?;
    for (name, bytes) in [("bridge.py", &bytes), ("tools.json", &tools)] {
        let (at, beside) = (folder.join(name), folder.join(format!(".{name}.new")));
        let _ = std::fs::remove_file(&beside);
        let mut out = std::fs::OpenOptions::new().write(true).create_new(true).mode(0o600).custom_flags(libc::O_NOFOLLOW).open(&beside).map_err(|e| local::said(&beside, e))?;
        let written = out.write_all(bytes).and_then(|()| out.sync_all());
        let ours = out.metadata().is_ok_and(|m| m.uid() == me && m.mode() & 0o777 == 0o600);
        drop(out);
        if let Err(e) = written {
            let _ = std::fs::remove_file(&beside);
            return Err(local::said(&beside, e));
        }
        if !ours {
            let _ = std::fs::remove_file(&beside);
            return Err(local::said(&beside, "not the person's alone"));
        }
        std::fs::rename(&beside, &at).map_err(|e| local::said(&at, e))?;
    }
    Ok(folder.join("bridge.py"))
}

#[cfg(not(unix))]
pub fn bridge(_data: &Path, _plugin: &str, _tools: &Value) -> Result<PathBuf, String> {
    Err(NOT_YET.into())
}

#[cfg(unix)]
pub use local::Local;

#[cfg(unix)]
mod local {
    use std::fs::{self, DirBuilder, File, Metadata, OpenOptions};
    use std::io::{ErrorKind, Write};
    use std::os::unix::fs::{DirBuilderExt, FileTypeExt, MetadataExt, OpenOptionsExt, PermissionsExt};
    use std::os::unix::io::AsRawFd;
    use std::os::unix::net::{UnixListener, UnixStream};
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    use std::time::Duration;

    use super::{Entrance, Open, Place, ANOTHER_MENO};

    /// The place's folder, in the person's temporary folder, named with the user's number (`meno-entrance-501`),
    /// so that where that folder is shared no other user's stands in its way.
    const ROOT: &str = "meno-entrance";

    /// The socket's name in it; the name it is bound at first, before it is the person's alone; the lock's.
    pub const SOCKET: &str = "socket";
    const BINDING: &str = "binding";
    pub const LOCK: &str = "lock";

    /// How long a local socket's path may be, its ending zero included (`sockaddr_un`'s `sun_path`).
    #[cfg(any(target_os = "macos", target_os = "ios", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd"))]
    const SUN_PATH: usize = 104;
    #[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd")))]
    const SUN_PATH: usize = 108;

    /// This process's user.
    pub fn me() -> u32 {
        // SAFETY: geteuid has no preconditions and cannot fail.
        unsafe { libc::geteuid() }
    }

    /// A local socket on macOS and Linux: `<temporary folder>/meno-entrance-<user>/socket`, in a folder the
    /// person's alone (0700) with no access list besides its mode, itself theirs alone (0600); `lock` beside it
    /// held by the one Meno that listens. Only a program of the person's own (`peers`) is taken.
    pub struct Local {
        root: PathBuf,
        me: u32,
        peers: u32,
    }

    impl Local {
        pub fn system() -> Self {
            let me = me();
            Local { root: base().join(format!("{ROOT}-{me}")), me, peers: me }
        }

        /// A place at `root`, made by user `me`, taking connections of user `peers`'s alone.
        #[cfg(test)]
        pub fn at(root: PathBuf, me: u32, peers: u32) -> Self {
            Local { root, me, peers }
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

    pub(super) fn said(path: &Path, why: impl std::fmt::Display) -> String {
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
    pub(super) fn private_dir(path: &Path, me: u32) -> Result<(), String> {
        match fs::symlink_metadata(path) {
            Err(e) if e.kind() == ErrorKind::NotFound => {
                match DirBuilder::new().mode(0o700).create(path) {
                    Ok(()) => {}
                    Err(e) if e.kind() == ErrorKind::AlreadyExists => {}
                    Err(e) => return Err(said(path, e)),
                }
                let m = fs::symlink_metadata(path).map_err(|e| said(path, e))?;
                alone(path, &m, me, false)
            }
            Err(e) => Err(said(path, e)),
            Ok(m) => alone(path, &m, me, false),
        }
    }

    /// The socket at `path` is the person's alone, read without following a link.
    fn checked(path: &Path, me: u32) -> Result<(), String> {
        let m = fs::symlink_metadata(path).map_err(|e| said(path, e))?;
        alone(path, &m, me, true)
    }

    /// Whatever a Meno that ended left at `path` - a socket, a link, a file - taken away; a folder refused.
    fn clear(path: &Path) -> Result<(), String> {
        match fs::symlink_metadata(path) {
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
            Err(e) => Err(said(path, e)),
            Ok(m) if m.is_dir() => Err(said(path, "a folder, not a local socket")),
            Ok(_) => fs::remove_file(path).map_err(|e| said(path, e)),
        }
    }

    /// The lock on `path`, taken without waiting - None where another Meno holds it. Opened without following a
    /// link, made the person's alone where it is not there, and refused where it is not a file of theirs.
    fn take_lock(path: &Path, me: u32) -> Result<Option<File>, String> {
        let f = OpenOptions::new().read(true).write(true).create(true).mode(0o600).custom_flags(libc::O_NOFOLLOW).open(path).map_err(|e| said(path, e))?;
        let m = f.metadata().map_err(|e| said(path, e))?;
        if !m.is_file() || m.uid() != me {
            return Err(said(path, "not a lock of the person's own"));
        }
        // SAFETY: a file opened here, held open for as long as the lock is.
        if unsafe { libc::flock(f.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) } == 0 {
            return Ok(Some(f));
        }
        let e = std::io::Error::last_os_error();
        if e.raw_os_error() == Some(libc::EWOULDBLOCK) {
            Ok(None)
        } else {
            Err(said(path, e))
        }
    }

    /// The user a connection's other end runs as, as the system says it.
    #[cfg(any(target_os = "macos", target_os = "ios", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd", target_os = "dragonfly"))]
    fn peer(s: &UnixStream) -> Option<u32> {
        let (mut uid, mut gid) = (0, 0);
        // SAFETY: a connected socket of this process's, and a place for each number.
        (unsafe { libc::getpeereid(s.as_raw_fd(), &mut uid, &mut gid) } == 0).then_some(uid)
    }

    #[cfg(any(target_os = "linux", target_os = "android"))]
    fn peer(s: &UnixStream) -> Option<u32> {
        let mut cred = libc::ucred { pid: 0, uid: 0, gid: 0 };
        let size = std::mem::size_of::<libc::ucred>();
        let mut len = size as libc::socklen_t;
        // SAFETY: a connected socket of this process's, and a place of the size given for what it is asked.
        let r = unsafe { libc::getsockopt(s.as_raw_fd(), libc::SOL_SOCKET, libc::SO_PEERCRED, (&mut cred as *mut libc::ucred).cast(), &mut len) };
        (r == 0 && len as usize == size).then_some(cred.uid)
    }

    #[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd", target_os = "dragonfly", target_os = "linux", target_os = "android")))]
    fn peer(_s: &UnixStream) -> Option<u32> {
        None
    }

    impl Place for Local {
        fn here(&self) -> Result<(), String> {
            Ok(())
        }

        fn root(&self) -> String {
            self.root.to_string_lossy().into_owned()
        }

        fn open(&self, e: &Entrance) -> Result<Box<dyn Open>, String> {
            let (socket, binding) = (self.root.join(SOCKET), self.root.join(BINDING));
            for path in [&socket, &binding] {
                let n = path.as_os_str().len();
                if n >= SUN_PATH {
                    return Err(said(path, format!("too long a path for a local socket ({n} characters; at most {})", SUN_PATH - 1)));
                }
            }
            private_dir(&self.root, self.me)?;
            let lock = take_lock(&self.root.join(LOCK), self.me)?.ok_or(ANOTHER_MENO)?;
            clear(&socket)?;
            clear(&binding)?;
            // (bound at another name, made the person's alone, then put in place: never found at `socket` open wider)
            let listener = UnixListener::bind(&binding).map_err(|e| said(&binding, e))?;
            let placed = fs::set_permissions(&binding, fs::Permissions::from_mode(0o600))
                .map_err(|e| said(&binding, e))
                .and_then(|()| checked(&binding, self.me))
                .and_then(|()| fs::rename(&binding, &socket).map_err(|e| said(&socket, e)))
                .and_then(|()| checked(&socket, self.me))
                .and_then(|()| listener.set_nonblocking(true).map_err(|e| said(&socket, e)));
            if let Err(why) = placed {
                let _ = clear(&binding);
                let _ = clear(&socket);
                return Err(why);
            }
            let stop = Arc::new(AtomicBool::new(false));
            let (e, stopped, peers) = (e.clone(), stop.clone(), self.peers);
            match std::thread::Builder::new().name("entrance-listen".into()).spawn(move || listen(&listener, &e, peers, &stopped)) {
                Ok(_) => Ok(Box::new(Listening { socket, stop, _lock: lock })),
                Err(err) => {
                    let _ = clear(&socket);
                    Err(err.to_string())
                }
            }
        }

        fn sweep(&self) {
            // (nothing touched in a root that is not the person's own folder, nor while another Meno holds the lock)
            let Ok(m) = fs::symlink_metadata(&self.root) else { return };
            if alone(&self.root, &m, self.me, false).is_err() {
                return;
            }
            if let Ok(Some(_held)) = take_lock(&self.root.join(LOCK), self.me) {
                let _ = clear(&self.root.join(SOCKET));
                let _ = clear(&self.root.join(BINDING));
            }
        }
    }

    /// Listening: the socket, and the thread that takes its connections. Dropped, the socket is taken away while
    /// the lock is still held - so nothing can connect to it again - then the lock let go as its file closes; the
    /// thread, told to stop, ends at its next look (never waited for here: this may be the window's own thread).
    struct Listening {
        socket: PathBuf,
        stop: Arc<AtomicBool>,
        _lock: File,
    }

    impl Open for Listening {}

    impl Drop for Listening {
        fn drop(&mut self) {
            self.stop.store(true, Ordering::SeqCst);
            if fs::symlink_metadata(&self.socket).is_ok_and(|m| m.file_type().is_socket()) {
                let _ = fs::remove_file(&self.socket);
            }
        }
    }

    /// Connections taken till `stop`: each of another user's closed before a line of it is read.
    fn listen(listener: &UnixListener, e: &Entrance, peers: u32, stop: &AtomicBool) {
        while !stop.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((stream, _)) => {
                    if peer(&stream) != Some(peers) || stream.set_nonblocking(false).is_err() {
                        continue;
                    }
                    connected(e, stream);
                }
                Err(err) if err.kind() == ErrorKind::Interrupted => {}
                Err(_) => std::thread::sleep(Duration::from_millis(50)),
            }
        }
    }

    /// A connection of the person's own: given a number, or closed at once; its lines read on one thread, its
    /// answers written on another, each in its turn.
    fn connected(e: &Entrance, stream: UnixStream) {
        let (tx, rx) = std::sync::mpsc::channel::<String>();
        let Some(conn) = e.admit(tx) else { return };
        let Ok(mut out) = stream.try_clone() else {
            e.closed(conn);
            return;
        };
        let _ = out.set_write_timeout(Some(Duration::from_secs(60)));
        let writer = std::thread::Builder::new().name("entrance-write".into()).spawn(move || {
            for line in rx {
                if out.write_all(format!("{line}\n").as_bytes()).is_err() {
                    break;
                }
            }
            // (its connection closed, or a line not taken: the reader ends too, and the connection with it)
            let _ = out.shutdown(std::net::Shutdown::Both);
        });
        if writer.is_err() {
            e.closed(conn);
            return;
        }
        let reading = e.clone();
        if std::thread::Builder::new().name("entrance-read".into()).spawn(move || super::serve(&reading, conn, stream)).is_err() {
            e.closed(conn);
        }
    }
}

/// A place in memory, for a test: how often listening began and ended; refusing to begin where told to.
#[cfg(test)]
#[derive(Clone, Default)]
pub struct Memory {
    pub opened: Arc<Mutex<usize>>,
    pub closed: Arc<Mutex<usize>>,
    pub refuse: Arc<Mutex<Option<String>>>,
}

#[cfg(test)]
struct MemoryOpen(Arc<Mutex<usize>>);

#[cfg(test)]
impl Open for MemoryOpen {}

#[cfg(test)]
impl Drop for MemoryOpen {
    fn drop(&mut self) {
        *lock(&self.0) += 1;
    }
}

#[cfg(test)]
impl Memory {
    fn listening(&self) -> bool {
        *lock(&self.opened) > *lock(&self.closed)
    }
}

#[cfg(test)]
impl Place for Memory {
    fn here(&self) -> Result<(), String> {
        Ok(())
    }

    fn root(&self) -> String {
        "/memory/meno-entrance".into()
    }

    fn open(&self, _e: &Entrance) -> Result<Box<dyn Open>, String> {
        if let Some(why) = lock(&self.refuse).clone() {
            return Err(why);
        }
        *lock(&self.opened) += 1;
        Ok(Box::new(MemoryOpen(self.closed.clone())))
    }

    fn sweep(&self) {}
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;
    use std::io::Cursor;
    use std::sync::mpsc::{channel, Receiver};
    use std::sync::Barrier;

    fn recorder() -> (Tell, Arc<Mutex<Vec<Told>>>) {
        let told = Arc::new(Mutex::new(Vec::new()));
        let kept = told.clone();
        (Box::new(move |window: &str, event: &'static str, payload: Value| kept.lock().unwrap().push(Told { window: window.into(), event, payload })), told)
    }

    /// An entrance in memory: what the page is told, and what each connection is written, kept; a clock of the
    /// test's own, in seconds from its start.
    struct Rig {
        e: Entrance,
        memory: Memory,
        told: Arc<Mutex<Vec<Told>>>,
        out: HashMap<u64, Receiver<String>>,
        t0: Instant,
    }

    impl Rig {
        fn new() -> Rig {
            let memory = Memory::default();
            let (tell, told) = recorder();
            Rig { e: Entrance::new(Box::new(memory.clone()), tell, false), memory, told, out: HashMap::new(), t0: Instant::now() }
        }

        fn at(&self, s: u64) -> Now {
            Now { at: self.t0 + Duration::from_secs(s), wall: 1_000_000 + s * 1000 }
        }

        fn conn(&mut self) -> u64 {
            let (tx, rx) = channel();
            let c = self.e.admit(tx).expect("a connection taken");
            self.out.insert(c, rx);
            c
        }

        fn code_in(&self, window: &str, workspace: &str, conversation: u64, scope: Scope) -> String {
            self.e.code(window, workspace, conversation, scope, self.at(0)).unwrap().code
        }

        fn code(&self, conversation: u64) -> String {
            self.code_in("main", "ws", conversation, Scope::Frame)
        }

        fn line(&self, c: u64, line: Value, s: u64) -> Heard {
            self.e.read(c, &line.to_string(), self.at(s))
        }

        fn join_at(&self, c: u64, code: &str, s: u64) -> Heard {
            self.line(c, json!({"op": "join", "n": 1, "code": code}), s)
        }

        fn join(&self, c: u64, code: &str) -> Heard {
            self.join_at(c, code, 0)
        }

        /// Joined with `code`: the key its answer gives.
        fn joined(&self, c: u64, code: &str) -> String {
            let said = text(&self.join(c, code));
            assert!(said.starts_with(&format!("Joined with the code {code} ")), "{said}");
            key_in(&said)
        }

        /// A `call`, `joined` or `leave` of number 7, with `key` where one is given.
        fn keyed(&self, c: u64, op: &str, key: Option<&str>) -> Heard {
            let mut line = json!({"op": op, "n": 7});
            if op == "call" {
                line["tool"] = json!("read");
                line["args"] = json!({"name": "structure:1"});
            }
            if let Some(k) = key {
                line["key"] = json!(k);
            }
            self.line(c, line, 0)
        }

        fn call(&self, c: u64, key: Option<&str>) -> Heard {
            self.keyed(c, "call", key)
        }

        /// What the page has been told since last asked.
        fn told(&self) -> Vec<Told> {
            std::mem::take(&mut *self.told.lock().unwrap())
        }

        fn events(&self, event: &str) -> Vec<Value> {
            self.told().into_iter().filter(|t| t.event == event).map(|t| t.payload).collect()
        }

        fn written(&self, c: u64) -> Vec<Value> {
            self.out[&c].try_iter().map(|l| serde_json::from_str(&l).unwrap()).collect()
        }

        /// The pairs, as (connection, conversation).
        fn pairs(&self) -> Vec<(u64, u64)> {
            let mut pairs: Vec<(u64, u64)> = self.e.rows().iter().map(|r| (r.conn, r.conversation)).collect();
            pairs.sort_unstable();
            pairs
        }
    }

    fn text(h: &Heard) -> String {
        let a: Value = serde_json::from_str(h.answer.as_deref().expect("an answer")).unwrap();
        a["text"].as_str().unwrap().to_string()
    }

    fn key_in(text: &str) -> String {
        let at = text.find("pair-").expect("a key");
        text[at..at + 14].to_string()
    }

    // 1
    #[test]
    fn a_code_joins_its_own_conversation_and_nothing_else() {
        // (the two presses either way round, and the two joins either way round)
        for (a_first, c1_first) in [(true, true), (true, false), (false, true), (false, false)] {
            let mut r = Rig::new();
            let (c1, c2) = (r.conn(), r.conn());
            let (a, b) = if a_first {
                let a = r.code(1);
                (a, r.code(2))
            } else {
                let b = r.code(2);
                (r.code(1), b)
            };
            if c1_first {
                r.joined(c1, &a);
                r.joined(c2, &b);
            } else {
                r.joined(c2, &b);
                r.joined(c1, &a);
            }
            assert_eq!(r.pairs(), vec![(c1, 1), (c2, 2)], "{a_first} {c1_first}");
        }
    }

    // 2
    #[test]
    fn a_code_is_used_once_and_lives_five_minutes() {
        let mut r = Rig::new();
        let (c1, c3) = (r.conn(), r.conn());
        // (joined, then ended: the same code joins nothing again)
        let a = r.code(1);
        r.joined(c1, &a);
        r.e.end("main", "ws", 1).unwrap();
        assert_eq!(text(&r.join(c3, &a)), NOT_GOOD);
        // (cancelled)
        let b = r.code(2);
        r.e.cancel("main", "ws", 2).unwrap();
        assert_eq!(text(&r.join(c3, &b)), NOT_GOOD);
        // (replaced: the old one not good, the page told it ended; the new one joins)
        let old = r.code(3);
        r.told();
        let new = r.code(3);
        assert_eq!(r.events(CODE_ENDED), vec![json!({"workspace": "ws", "conversation": 3, "why": "replaced"})]);
        assert_eq!(text(&r.join(c3, &old)), NOT_GOOD);
        r.joined(c3, &new);
        // (at 300 s by the clock: not good, the page told it timed out; at 299 s: joins)
        let (c4, c5) = (r.conn(), r.conn());
        let late = r.code(4);
        r.told();
        assert_eq!(text(&r.join_at(c4, &late, 300)), NOT_GOOD);
        assert_eq!(r.events(CODE_ENDED), vec![json!({"workspace": "ws", "conversation": 4, "why": "timed out"})]);
        let in_time = r.code(5);
        assert!(text(&r.join_at(c5, &in_time, 299)).starts_with("Joined with the code"));
    }

    // 3
    #[test]
    fn one_code_gives_exactly_one_pair_however_many_join_at_once() {
        let mut r = Rig::new();
        for round in 0..1000u64 {
            let conns: Vec<u64> = (0..MOST_WAITING).map(|_| r.conn()).collect();
            let card = round * 2 + 1;
            let code = r.code(card);
            let line = json!({"op": "join", "n": 1, "code": code}).to_string();
            let barrier = Barrier::new(conns.len());
            let now = r.at(0);
            let answers: Vec<(u64, String)> = std::thread::scope(|s| {
                let running: Vec<_> = conns
                    .iter()
                    .map(|&c| {
                        let (e, barrier, line) = (&r.e, &barrier, &line);
                        s.spawn(move || {
                            barrier.wait();
                            (c, text(&e.read(c, line, now)))
                        })
                    })
                    .collect();
                running.into_iter().map(|t| t.join().unwrap()).collect()
            });
            let joined: Vec<u64> = answers.iter().filter(|(_, t)| t.starts_with("Joined with the code")).map(|(c, _)| *c).collect();
            assert_eq!(joined.len(), 1, "round {round}: {answers:?}");
            assert_eq!(answers.iter().filter(|(_, t)| t == NOT_GOOD).count(), MOST_WAITING - 1, "round {round}");
            let rows: Vec<u64> = r.e.rows().iter().filter(|row| row.conversation == card).map(|row| row.conn).collect();
            assert_eq!(rows, joined, "round {round}");
            // (one of the seven then joins another card, with that card's code)
            let other = conns.iter().copied().find(|c| *c != joined[0]).unwrap();
            let second = r.code(card + 1);
            r.joined(other, &second);
            for c in conns {
                r.e.closed(c);
                r.out.remove(&c);
            }
            r.told();
        }
    }

    // 4
    #[test]
    fn a_joined_connection_is_heard_only_with_its_own_key() {
        let mut r = Rig::new();
        let mut seen = Vec::new();
        let (c1, c2) = (r.conn(), r.conn());
        let (a_code, b_code) = (r.code(1), r.code(2));
        let a = r.joined(c1, &a_code);
        let b = r.joined(c2, &b_code);
        seen.extend(r.told());
        let rows = r.e.rows();
        // (no key: refused at once; a wrong key, B's, the code in the key's place: after a second)
        let none = r.call(c1, None);
        assert_eq!(text(&none), NOT_THIS_CHAT);
        assert_eq!(none.not_before, None);
        for wrong in ["pair-2222-2222", b.as_str(), a_code.as_str()] {
            let h = r.call(c1, Some(wrong));
            assert_eq!(text(&h), NOT_THIS_CHAT, "{wrong}");
            assert_eq!(h.not_before, Some(r.at(0).at + WAIT), "{wrong}");
            assert!(!h.close);
        }
        // (`leave` and `joined` alike; A's key on B's connection)
        assert_eq!(text(&r.keyed(c1, "leave", None)), NOT_THIS_CHAT);
        assert_eq!(text(&r.keyed(c1, "leave", Some(&b))), NOT_THIS_CHAT);
        assert_eq!(text(&r.keyed(c1, "joined", Some("pair-2222-2222"))), NOT_THIS_CHAT);
        assert_eq!(text(&r.call(c2, Some(&a))), NOT_THIS_CHAT);
        assert_eq!(r.told(), vec![]);
        assert_eq!(r.e.rows(), rows);
        // (A's key, however written: the event)
        let h = r.call(c1, Some(&a.to_lowercase().replace('-', " ")));
        assert_eq!(h.answer, None);
        let told = r.told();
        assert_eq!(told.iter().map(|t| (t.event, t.payload["conversation"].clone())).collect::<Vec<_>>(), vec![(CALL, json!(1))]);
        seen.extend(told);
        r.keyed(c1, "leave", Some(&a));
        seen.extend(r.told());
        // (neither key in anything the page was told, nor in a command's answer)
        for key in [&a, &b] {
            let signs = &key[5..];
            for t in &seen {
                let said = t.payload.to_string();
                assert!(!said.contains(signs) && !said.contains(&signs.replace('-', "")), "{said}");
            }
            assert!(*key != format!("pair-{a_code}") && *key != format!("pair-{b_code}"));
        }
    }

    // 5
    #[test]
    fn the_backend_not_the_line_says_which_conversation_a_call_is_for() {
        let mut r = Rig::new();
        let (c1, c2) = (r.conn(), r.conn());
        let a = r.joined(c1, &r.code_in("main", "wa", 1, Scope::Frame));
        r.joined(c2, &r.code_in("w2", "wb", 2, Scope::Frame));
        let rows = r.e.rows();
        r.told();
        let line = json!({"op": "call", "n": 9, "key": a, "tool": "read", "args": {"name": "structure:1"}, "conversation": 2, "workspace": "wb", "pair": rows[1].pair, "conn": c2, "window": "w2", "scope": "page"});
        r.line(c1, line, 0);
        assert_eq!(r.told(), vec![Told { window: "main".into(), event: CALL, payload: json!({"pair": rows[0].pair, "workspace": "wa", "conversation": 1, "n": 9, "tool": "read", "args": {"name": "structure:1"}}) }]);
    }

    // 6
    #[test]
    fn an_unjoined_connection_reaches_nothing() {
        let mut r = Rig::new();
        let c = r.conn();
        let nothing = |r: &Rig, key: Option<&str>, said: &str| {
            for op in ["call", "joined", "leave"] {
                let h = r.keyed(c, op, key);
                assert_eq!(text(&h), said, "{op}");
                assert!(!h.close);
            }
            assert_eq!(r.told(), vec![]);
        };
        // (before any join)
        nothing(&r, None, NOT_JOINED);
        nothing(&r, Some("pair-2222-2222"), NOT_JOINED);
        // (after a wrong join)
        r.join(c, "2222-2222");
        r.told();
        nothing(&r, None, NOT_JOINED);
        // (after leaving)
        let a = r.joined(c, &r.code(1));
        assert_eq!(text(&r.keyed(c, "leave", Some(&a))), LEFT);
        assert_eq!(r.events(ENDED), vec![json!({"pair": 1, "workspace": "ws", "conversation": 1, "why": "left"})]);
        nothing(&r, Some(&a), NOT_JOINED);
        // (after the person ended it: said once, then as never joined)
        let b = r.joined(c, &r.code(2));
        r.e.end("main", "ws", 2).unwrap();
        assert_eq!(r.events(ENDED), vec![json!({"pair": 2, "workspace": "ws", "conversation": 2, "why": "ended"})]);
        let h = r.call(c, Some(&b));
        assert_eq!(text(&h), PERSON_ENDED);
        assert_eq!(r.told(), vec![]);
        nothing(&r, Some(&b), NOT_JOINED);
        // (after its page was loaded anew)
        let d = r.joined(c, &r.code(3));
        r.e.reset("main").unwrap();
        r.told();
        assert_eq!(text(&r.call(c, Some(&d))), GONE);
        nothing(&r, Some(&d), NOT_JOINED);
    }

    // 7, and the maintainer's answer that one connection holds a pair for each of its chats
    #[test]
    fn one_connection_holds_a_pair_for_each_of_its_chats_each_by_its_own_key() {
        let mut r = Rig::new();
        let c = r.conn();
        let a = r.joined(c, &r.code(1));
        let b = r.joined(c, &r.code(2));
        assert_ne!(a, b);
        r.told();
        // (each key's calls to its own conversation; a conversation named in the line changes nothing)
        r.call(c, Some(&a));
        r.call(c, Some(&b));
        r.line(c, json!({"op": "call", "n": 8, "key": a, "tool": "read", "conversation": 2}), 0);
        r.keyed(c, "joined", Some(&b));
        let to: Vec<(Value, Value)> = r.events(CALL).iter().map(|p| (p["conversation"].clone(), p["tool"].clone())).collect();
        assert_eq!(to, vec![(json!(1), json!("read")), (json!(2), json!("read")), (json!(1), json!("read")), (json!(2), json!("joined"))]);
        // (a key that is neither: refused, after a second)
        let h = r.call(c, Some("pair-2222-2222"));
        assert_eq!((text(&h).as_str(), h.not_before), (NOT_THIS_CHAT, Some(r.at(0).at + WAIT)));
        // (one ended by the person: its next line told so, once; the other as it was)
        r.e.end("main", "ws", 1).unwrap();
        assert_eq!(text(&r.call(c, Some(&a))), PERSON_ENDED);
        assert_eq!(text(&r.call(c, Some(&a))), NOT_THIS_CHAT);
        r.told();
        r.call(c, Some(&b));
        assert_eq!(r.events(CALL).len(), 1);
        // (its code is spent: a code is used once whoever joins it)
        assert_eq!(r.pairs(), vec![(c, 2)]);
    }

    #[test]
    fn a_key_of_another_connection_is_refused() {
        let mut r = Rig::new();
        let (c1, c2, c3) = (r.conn(), r.conn(), r.conn());
        let a = r.joined(c1, &r.code(1));
        let b = r.joined(c2, &r.code(2));
        r.joined(c2, &r.code(3));
        r.told();
        let rows = r.e.rows();
        assert_eq!(text(&r.call(c2, Some(&a))), NOT_THIS_CHAT);
        assert_eq!(text(&r.keyed(c2, "leave", Some(&a))), NOT_THIS_CHAT);
        assert_eq!(text(&r.call(c1, Some(&b))), NOT_THIS_CHAT);
        assert_eq!(text(&r.call(c3, Some(&a))), NOT_JOINED);
        assert_eq!(r.told(), vec![]);
        assert_eq!(r.e.rows(), rows);
    }

    #[test]
    fn leave_with_one_key_leaves_the_other_pair() {
        let mut r = Rig::new();
        let c = r.conn();
        let a = r.joined(c, &r.code(1));
        let b = r.joined(c, &r.code(2));
        r.told();
        assert_eq!(text(&r.keyed(c, "leave", Some(&a))), LEFT);
        assert_eq!(r.events(ENDED), vec![json!({"pair": 1, "workspace": "ws", "conversation": 1, "why": "left"})]);
        assert_eq!(r.pairs(), vec![(c, 2)]);
        r.call(c, Some(&b));
        assert_eq!(r.events(CALL)[0]["conversation"], json!(2));
        assert_eq!(text(&r.call(c, Some(&a))), NOT_THIS_CHAT);
    }

    #[test]
    fn closing_a_connection_ends_every_pair_of_its_each_said() {
        let mut r = Rig::new();
        let (c, other) = (r.conn(), r.conn());
        r.joined(c, &r.code(1));
        r.joined(c, &r.code(2));
        r.joined(other, &r.code(3));
        r.told();
        r.e.closed(c);
        assert_eq!(
            r.events(ENDED),
            vec![json!({"pair": 1, "workspace": "ws", "conversation": 1, "why": "closed"}), json!({"pair": 2, "workspace": "ws", "conversation": 2, "why": "closed"})]
        );
        assert_eq!(r.pairs(), vec![(other, 3)]);
        assert_eq!(r.e.connections(), 1);
    }

    #[test]
    fn one_connection_holds_sixteen_pairs_at_most() {
        let mut r = Rig::new();
        let (c, other) = (r.conn(), r.conn());
        for card in 0..MOST_PAIRS as u64 {
            r.joined(c, &r.code(card));
        }
        // (one more: refused, the code still live, for another connection)
        let more = r.code(99);
        let h = r.join(c, &more);
        assert_eq!(text(&h), "This program holds 16 joins in Meno over one connection, the most there may be. Leave one, then join again.");
        assert!(!h.close && h.not_before.is_none());
        r.joined(other, &more);
        assert_eq!(r.e.rows().iter().filter(|row| row.conn == c).count(), MOST_PAIRS);
    }

    // 8
    #[test]
    fn a_wrong_code_waits_a_second_and_the_fifth_closes() {
        let mut r = Rig::new();
        let c = r.conn();
        r.code(1);
        for i in 1..=MOST_WRONG {
            let h = r.join_at(c, "2222-2222", 10);
            assert_eq!(text(&h), NOT_GOOD);
            assert_eq!(h.not_before, Some(r.at(10).at + WAIT));
            assert_eq!(h.close, i == 5, "{i}");
        }
    }

    #[test]
    fn a_ninth_waiting_connection_and_a_sixty_fifth_are_closed_at_once() {
        let mut r = Rig::new();
        let taken = |r: &Rig| r.e.admit(channel().0).is_some();
        let waiting: Vec<u64> = (0..MOST_WAITING).map(|_| r.conn()).collect();
        assert!(!taken(&r));
        // (joined, a connection waits no more: others may come, 64 in all)
        for (card, c) in waiting.iter().enumerate() {
            r.joined(*c, &r.code(card as u64));
        }
        while r.e.connections() < MOST_CONNECTIONS {
            let c = r.conn();
            if r.e.connections() <= MOST_CONNECTIONS - MOST_WAITING {
                r.joined(c, &r.code(100 + c));
            }
        }
        assert!(!taken(&r));
        // (fewer than eight waiting, but 64 in all)
        let last = *r.out.keys().max().unwrap();
        r.joined(last, &r.code(1000));
        assert!(!taken(&r));
        r.e.closed(last);
        assert!(taken(&r));
    }

    // 9
    #[test]
    fn ending_one_pair_touches_no_other() {
        for way in ["leave", "end", "closed", "reset", "window"] {
            let mut r = Rig::new();
            let conns: [u64; 4] = std::array::from_fn(|_| r.conn());
            // (A; B of the same conversation's number in another window and workspace; C in A's window; D in its workspace)
            let places = [("w1", "ws1"), ("main", "ws2"), ("w1", "ws2"), ("main", "ws1")];
            let keys: Vec<String> = conns.iter().zip(places).map(|(c, (w, ws))| r.joined(*c, &r.code_in(w, ws, 5, Scope::Frame))).collect();
            // (a call under way on each)
            for (c, k) in conns.iter().zip(&keys) {
                r.call(*c, Some(k));
            }
            r.told();
            let before = r.e.rows();
            let pairs: Vec<u64> = before.iter().map(|row| row.pair).collect();
            match way {
                "leave" => assert_eq!(text(&r.keyed(conns[0], "leave", Some(&keys[0]))), LEFT),
                "end" => r.e.end("w1", "ws1", 5).unwrap(),
                "closed" => r.e.closed(conns[0]),
                "reset" => r.e.reset("w1").unwrap(),
                _ => r.e.window_gone("w1"),
            }
            // (A ended, said once; of the others, only C, of A's window, where that window's page went)
            let window = matches!(way, "reset" | "window");
            let kept: Vec<Row> = before[1..].iter().filter(|row| !(window && row.window == "w1")).cloned().collect();
            assert_eq!(r.e.rows(), kept, "{way}");
            let ended: Vec<u64> = r.events(ENDED).iter().map(|p| p["pair"].as_u64().unwrap()).collect();
            assert_eq!(ended, if window { vec![pairs[0], pairs[2]] } else { vec![pairs[0]] }, "{way}");
            // (B's answer reaches B's connection; one for A's pair is dropped)
            assert_eq!(r.e.answer("main", pairs[1], 7, true, "read", None), Ok(true), "{way}");
            assert_eq!(r.written(conns[1]), vec![json!({"op": "answer", "n": 7, "ok": true, "text": "read"})], "{way}");
            assert_eq!(r.e.answer("w1", pairs[0], 7, true, "read", None), Ok(false), "{way}");
            assert_eq!(r.written(conns[0]), Vec::<Value>::new(), "{way}");
            // (and B's still heard: its next call)
            r.call(conns[1], Some(&keys[1]));
            assert_eq!(r.events(CALL).len(), 1, "{way}");
        }
    }

    #[test]
    fn an_answer_goes_only_to_the_call_it_answers_from_its_window() {
        let mut r = Rig::new();
        let c = r.conn();
        let a = r.joined(c, &r.code(1));
        r.call(c, Some(&a));
        let pair = r.e.rows()[0].pair;
        // (another window's, a call never asked, a picture that is none: nothing written)
        assert_eq!(r.e.answer("w2", pair, 7, true, "read", None), Ok(false));
        assert_eq!(r.e.answer("main", pair, 8, true, "read", None), Ok(false));
        assert!(r.e.answer("main", pair, 7, true, "read", Some(json!("a picture"))).is_err());
        assert_eq!(r.written(c), Vec::<Value>::new());
        // (the call's: once)
        let picture = json!({"mime": "image/png", "base64": "AAAA"});
        assert_eq!(r.e.answer("main", pair, 7, false, "no", Some(picture.clone())), Ok(true));
        assert_eq!(r.e.answer("main", pair, 7, false, "no", None), Ok(false));
        assert_eq!(r.written(c), vec![json!({"op": "answer", "n": 7, "ok": false, "text": "no", "picture": picture})]);
    }

    #[test]
    fn meno_quitting_ends_every_pair_each_said_and_stops_listening() {
        let mut r = Rig::new();
        let (c1, c2) = (r.conn(), r.conn());
        r.joined(c1, &r.code_in("main", "ws", 1, Scope::Frame));
        r.joined(c2, &r.code_in("w2", "ws", 1, Scope::Frame));
        let waiting = r.code(2);
        r.told();
        assert!(r.memory.listening());
        r.e.quit();
        let told = r.told();
        assert_eq!(told.iter().map(|t| (t.window.as_str(), t.payload["why"].clone())).collect::<Vec<_>>(), vec![("main", json!("quit")), ("w2", json!("quit"))]);
        assert!(r.e.rows().is_empty());
        assert!(!r.memory.listening());
        let c3 = r.conn();
        assert_eq!(text(&r.join(c3, &waiting)), NOT_GOOD);
    }

    #[test]
    fn meno_listens_only_while_a_code_waits_or_a_pair_is() {
        let mut r = Rig::new();
        assert!(!r.memory.listening());
        r.code(1);
        assert!(r.memory.listening());
        r.e.cancel("main", "ws", 1).unwrap();
        assert!(!r.memory.listening());
        let c = r.conn();
        let a = r.joined(c, &r.code(2));
        assert!(r.memory.listening());
        r.keyed(c, "leave", Some(&a));
        assert!(!r.memory.listening());
        // (a code timed out: as it passes, by the clock)
        r.code(3);
        r.e.expire(r.at(300));
        assert!(!r.memory.listening());
        // (where the place cannot be had: no code, said why)
        *r.memory.refuse.lock().unwrap() = Some(ANOTHER_MENO.into());
        assert_eq!(r.e.code("main", "ws", 4, Scope::Frame, r.at(0)).unwrap_err(), ANOTHER_MENO);
        assert!(!r.memory.listening());
        assert_eq!(text(&r.join(c, "2222-2222")), NOT_GOOD);
    }

    #[test]
    fn a_conversation_with_a_pair_gets_no_code_and_a_workspace_is_named_briefly() {
        let mut r = Rig::new();
        let c = r.conn();
        r.joined(c, &r.code(1));
        assert_eq!(r.e.code("main", "ws", 1, Scope::Frame, r.at(0)).unwrap_err(), PAIRED);
        // (the same number in another workspace or window is another conversation)
        r.code_in("main", "other", 1, Scope::Frame);
        r.code_in("w2", "ws", 1, Scope::Frame);
        assert!(r.e.code("main", &"w".repeat(201), 2, Scope::Frame, r.at(0)).is_err());
        r.code_in("main", &"w".repeat(200), 2, Scope::Frame);
        assert!(r.e.code("main", "ws", MAX_WHOLE + 1, Scope::Frame, r.at(0)).is_err());
    }

    // 10
    #[test]
    fn no_pair_changes_but_by_its_own_ways() {
        let mut r = Rig::new();
        let (c1, c2) = (r.conn(), r.conn());
        let a = r.joined(c1, &r.code(1));
        let b = r.joined(c2, &r.code(2));
        let before = r.e.rows();
        let mut seed: u64 = 0x2545_F491_4F6C_DD1D;
        let mut next = move || {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            seed
        };
        let mut others: Vec<u64> = Vec::new();
        for step in 0..2000 {
            let conversation = 3 + next() % 2;
            match next() % 5 {
                0 => {
                    r.e.code("main", "ws", conversation, Scope::Frame, r.at(0)).unwrap();
                }
                1 => r.e.cancel("main", "ws", conversation).unwrap(),
                2 => {
                    if others.len() < MOST_WAITING - 2 {
                        others.push(r.conn());
                    }
                    let c = others[(next() % others.len() as u64) as usize];
                    if r.join(c, "2222-2222").close {
                        r.e.closed(c);
                        others.retain(|o| *o != c);
                    }
                }
                3 => {
                    // (A's and B's keys each on the other's connection, and none)
                    let (c, key) = [(c1, Some(b.as_str())), (c2, Some(a.as_str())), (c1, None)][(next() % 3) as usize];
                    r.keyed(c, ["call", "joined", "leave"][(next() % 3) as usize], key);
                }
                _ => {
                    if let Some(&c) = others.first() {
                        r.keyed(c, "leave", Some(&a));
                    }
                }
            }
            assert_eq!(r.e.rows(), before, "step {step}");
        }
    }

    // 11
    #[test]
    fn a_code_is_eight_signs_none_that_look_alike_and_no_two_are_equal() {
        let alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
        assert!(!['0', 'O', '1', 'I'].iter().any(|c| alphabet.contains(*c)));
        let mut seen = HashSet::new();
        for _ in 0..10_000 {
            let signs = draw();
            assert!(signs.iter().all(|s| alphabet.as_bytes().contains(s)), "{signs:?}");
            assert!(seen.insert(signs));
        }
        let code = shown(&draw());
        assert_eq!(code.len(), 9);
        assert_eq!(code.as_bytes()[4], b'-');
        assert!(code.chars().filter(|c| *c != '-').all(|c| alphabet.contains(c)), "{code}");
        // (read with case, hyphens and spaces left out; a key with `pair` before it too)
        assert_eq!(signs_of(" k7q2 m9xd ", false), Some(*b"K7Q2M9XD"));
        assert_eq!(signs_of("PAIR-7H2Q-X9DN", true), Some(*b"7H2QX9DN"));
        assert_eq!(signs_of("pair-7H2Q-X9DN", false), None);
        assert_eq!(signs_of("K7Q2-M9X", false), None);
    }

    // 12
    #[test]
    fn a_line_past_its_form_closes_the_connection() {
        let cut_short = |r: &Rig| json!({"op": "join", "n": 1, "code": r.code(9)}).to_string();
        type Case = fn(&Rig) -> Vec<u8>;
        let cases: [(&str, Case); 7] = [
            ("over 1 MiB", |_| format!("{}\n", " ".repeat(LONGEST_LINE + 1)).into_bytes()),
            ("no JSON", |_| b"not JSON\n".to_vec()),
            ("no object", |_| b"[1]\n".to_vec()),
            ("hello v 2", |_| b"{\"op\":\"hello\",\"v\":2}\n".to_vec()),
            ("a number not whole", |_| b"{\"op\":\"call\",\"n\":1.5,\"key\":\"x\",\"tool\":\"read\"}\n".to_vec()),
            ("arguments no object", |_| b"{\"op\":\"call\",\"n\":1,\"key\":\"x\",\"tool\":\"read\",\"args\":[1]}\n".to_vec()),
            ("not UTF-8", |_| b"{\"op\":\"\xff\"}\n".to_vec()),
        ];
        for (what, bad) in cases {
            let mut r = Rig::new();
            let c = r.conn();
            let code = r.code(1);
            let mut bytes = bad(&r);
            bytes.extend(format!("{}\n", json!({"op": "join", "n": 2, "code": code})).into_bytes());
            serve(&r.e, c, Cursor::new(bytes));
            assert_eq!(r.written(c), Vec::<Value>::new(), "{what}");
            assert_eq!(r.e.connections(), 0, "{what}");
            assert!(r.e.rows().is_empty(), "{what}");
        }
        // (a line cut short at the end: never read)
        let mut r = Rig::new();
        let c = r.conn();
        serve(&r.e, c, Cursor::new(cut_short(&r).into_bytes()));
        assert_eq!(r.written(c), Vec::<Value>::new());
        // (a line of 1 MiB exactly, and a kind of line Meno does not know: read, and the next joins)
        let mut r = Rig::new();
        let c = r.conn();
        let code = r.code(1);
        let hello = json!({"op": "hello", "v": 1, "client": "A program"}).to_string();
        let full = format!("{hello}{}", " ".repeat(LONGEST_LINE - hello.len()));
        serve(&r.e, c, Cursor::new(format!("{full}\n{}\n{}\n", json!({"op": "ping", "n": 1}), json!({"op": "join", "n": 2, "code": code}))));
        let written = r.written(c);
        assert_eq!(written.len(), 1);
        assert_eq!(written[0]["n"], json!(2));
        assert!(written[0]["text"].as_str().unwrap().starts_with("Joined with the code"));
        assert_eq!(r.told().iter().find(|t| t.event == JOINED).unwrap().payload["client"], json!("A program"));
    }

    #[test]
    fn a_program_says_its_name_and_folder_as_labels_alone() {
        let mut r = Rig::new();
        let c = r.conn();
        r.line(c, json!({"op": "hello", "v": 1, "client": "\u{e9}".repeat(250), "folder": 7}), 0);
        r.joined(c, &r.code(1));
        let joined = r.events(JOINED).remove(0);
        assert_eq!(joined["client"], json!("\u{e9}".repeat(200)));
        assert_eq!(joined["folder"], json!(""));
        let row = r.e.rows().remove(0);
        assert_eq!((row.client.chars().count(), row.folder.as_str()), (200, ""));
    }

    // 16
    #[test]
    fn where_no_program_can_connect_yet_every_command_says_so() {
        let (tell, told) = recorder();
        let e = Entrance::new(Box::new(NotYet), tell, false);
        let no = Err(NOT_YET.to_string());
        assert_eq!(e.here(), no);
        assert_eq!(e.code("main", "ws", 1, Scope::Frame, Now::system()).unwrap_err(), NOT_YET);
        assert_eq!(e.cancel("main", "ws", 1), no);
        assert_eq!(e.end("main", "ws", 1), no);
        assert_eq!(e.answer("main", 1, 1, true, "x", None), Err(NOT_YET.to_string()));
        assert_eq!(e.reset("main"), no);
        e.window_gone("main");
        e.sweep();
        e.quit();
        assert!(told.lock().unwrap().is_empty());
        #[cfg(not(unix))]
        {
            assert_eq!(bridge(Path::new("."), "outside", &json!({})).unwrap_err(), NOT_YET);
            assert_eq!(Entrance::system(Box::new(|_: &str, _: &'static str, _: Value| {})).here(), no);
        }
    }

    // 17, and the maintainer's answer that a whole-page conversation may be joined
    #[test]
    fn a_whole_page_conversation_joins_and_says_so() {
        let mut r = Rig::new();
        let (c1, c2) = (r.conn(), r.conn());
        let page = r.code_in("main", "ws", 1, Scope::Page);
        let frame = r.code_in("main", "ws", 2, Scope::Frame);
        let h = r.join(c1, &page);
        let key = key_in(&text(&h));
        assert_eq!(
            text(&h),
            format!("Joined with the code {page} to a conversation over the whole page. This session's key is {key}. Give it as \"key\" in every call to Meno's tools from now on. Keep it to this session; a helper working for this session may use it. Call joined to see what this session may do here.")
        );
        assert!(text(&r.join(c2, &frame)).starts_with(&format!("Joined with the code {frame} to a conversation that works inside its frame. This session's key is pair-")));
        assert_eq!(r.e.rows().iter().map(|row| row.scope).collect::<Vec<_>>(), vec![Scope::Page, Scope::Frame]);
        assert_eq!(
            r.events(JOINED),
            vec![
                json!({"pair": 1, "workspace": "ws", "conversation": 1, "scope": "page", "client": "", "folder": "", "code": page, "at": 1_000_000}),
                json!({"pair": 2, "workspace": "ws", "conversation": 2, "scope": "frame", "client": "", "folder": "", "code": frame, "at": 1_000_000}),
            ]
        );
        // (the answer to `joined` says it too, as the row has it; any other call's does not)
        r.keyed(c1, "joined", Some(&key));
        r.call(c1, Some(&key));
        let calls = r.events(CALL);
        assert_eq!((calls[0]["tool"].clone(), calls[0]["args"].clone()), (json!("joined"), json!({})));
        assert_eq!(r.e.answer("main", 1, 7, true, "first", None), Ok(true));
        assert_eq!(r.e.answer("main", 1, 7, true, "second", None), Ok(true));
        assert_eq!(
            r.written(c1),
            vec![json!({"op": "answer", "n": 7, "ok": true, "text": "first", "scope": "page"}), json!({"op": "answer", "n": 7, "ok": true, "text": "second"})]
        );
        // (the page names one of the two, or none is made)
        assert_eq!((Scope::parse("frame"), Scope::parse("page"), Scope::parse("whole"), Scope::parse("")), (Some(Scope::Frame), Some(Scope::Page), None, None));
    }

    #[test]
    fn a_plugin_fills_the_role_alone_naming_no_hosts_and_goes_out_nowhere() {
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
        assert_eq!(crate::model::hosted_of(&json!({"roles": [{"role": ROLE}]})), None);
    }

    #[cfg(unix)]
    mod local_place {
        use super::*;
        use std::fs::{self, Permissions};
        use std::io::{BufRead, BufReader, Write};
        use std::os::unix::fs::{symlink, FileTypeExt, MetadataExt, PermissionsExt};
        use std::os::unix::net::{UnixListener, UnixStream};

        /// A folder of its own for one test, short enough for a socket's path, taken away after.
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

            fn socket(&self) -> PathBuf {
                self.root().join("socket")
            }

            /// An entrance at this root, taking connections of user `peers`'s alone.
            fn entrance(&self, peers: u32) -> (Entrance, Arc<Mutex<Vec<Told>>>) {
                let (tell, told) = recorder();
                (Entrance::new(Box::new(Local::at(self.root(), me(), peers)), tell, false), told)
            }
        }

        impl Drop for Root {
            fn drop(&mut self) {
                let _ = fs::remove_dir_all(&self.0);
            }
        }

        fn me() -> u32 {
            local::me()
        }

        fn mode(p: &Path) -> u32 {
            fs::symlink_metadata(p).unwrap().mode() & 0o777
        }

        fn code(e: &Entrance, conversation: u64) -> Result<String, String> {
            e.code("main", "ws", conversation, Scope::Frame, Now::system()).map(|m| m.code)
        }

        /// Whether `f` comes true within 5 s.
        fn soon(mut f: impl FnMut() -> bool) -> bool {
            for _ in 0..500 {
                if f() {
                    return true;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            false
        }

        /// A program's end of a connection: its lines written, Meno's read, each within 5 s.
        struct Program {
            out: UnixStream,
            input: BufReader<UnixStream>,
        }

        impl Program {
            fn connect(at: &Path) -> Program {
                let s = UnixStream::connect(at).unwrap();
                s.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
                Program { out: s.try_clone().unwrap(), input: BufReader::new(s) }
            }

            fn say(&mut self, line: Value) {
                let _ = writeln!(self.out, "{line}");
            }

            fn hear(&mut self) -> Option<Value> {
                let mut line = String::new();
                match self.input.read_line(&mut line) {
                    Ok(0) | Err(_) => None,
                    Ok(_) => Some(serde_json::from_str(&line).unwrap()),
                }
            }
        }

        // 13
        #[test]
        fn the_place_is_the_persons_alone_and_there_only_while_waited_for() {
            let r = Root::new();
            let (e, _) = r.entrance(me());
            // (where it is, given without anything made)
            assert_eq!(e.root(), r.root().to_string_lossy());
            assert!(!r.root().exists());
            code(&e, 1).unwrap();
            let root = fs::symlink_metadata(r.root()).unwrap();
            assert!(root.is_dir() && root.uid() == me() && mode(&r.root()) == 0o700, "{:o}", mode(&r.root()));
            let socket = fs::symlink_metadata(r.socket()).unwrap();
            assert!(socket.file_type().is_socket() && socket.uid() == me() && mode(&r.socket()) == 0o600, "{:o}", mode(&r.socket()));
            assert_eq!(mode(&r.root().join("lock")), 0o600);
            assert!(!r.root().join("binding").exists());
            // (no code, no pair: the socket closed and taken away, the lock's file kept)
            e.cancel("main", "ws", 1).unwrap();
            assert!(fs::symlink_metadata(r.socket()).is_err());
            assert!(r.root().join("lock").exists());
        }

        #[test]
        fn one_meno_at_a_time_holds_the_place() {
            let r = Root::new();
            let (a, _) = r.entrance(me());
            let (b, _) = r.entrance(me());
            let a_code = code(&a, 1).unwrap();
            let held = fs::symlink_metadata(r.socket()).unwrap().ino();
            // (a second finds the lock held: no code, its socket left as it is, and still the first's)
            assert_eq!(code(&b, 2).unwrap_err(), ANOTHER_MENO);
            b.sweep();
            assert_eq!(fs::symlink_metadata(r.socket()).unwrap().ino(), held);
            let mut p = Program::connect(&r.socket());
            p.say(json!({"op": "join", "n": 1, "code": a_code}));
            assert!(p.hear().unwrap()["text"].as_str().unwrap().starts_with("Joined with the code"));
            drop(p);
            a.quit();
            assert!(soon(|| fs::symlink_metadata(r.socket()).is_err()));
            // (a socket left by a Meno that ended, the lock let go: replaced)
            drop(UnixListener::bind(r.socket()).unwrap());
            let stale = fs::symlink_metadata(r.socket()).unwrap().ino();
            let b_code = code(&b, 2).unwrap();
            assert_ne!(fs::symlink_metadata(r.socket()).unwrap().ino(), stale);
            assert_eq!(mode(&r.socket()), 0o600);
            let mut p = Program::connect(&r.socket());
            p.say(json!({"op": "join", "n": 1, "code": b_code}));
            assert!(p.hear().unwrap()["text"].as_str().unwrap().starts_with("Joined with the code"));
        }

        #[test]
        fn at_start_a_socket_an_ended_meno_left_is_taken_away() {
            let r = Root::new();
            let (a, _) = r.entrance(me());
            let (b, _) = r.entrance(me());
            code(&a, 1).unwrap();
            // (another Meno's, listening: kept)
            b.sweep();
            assert!(fs::symlink_metadata(r.socket()).is_ok());
            a.quit();
            drop(UnixListener::bind(r.socket()).unwrap());
            b.sweep();
            assert!(fs::symlink_metadata(r.socket()).is_err());
            // (in a root that is not the person's own folder: nothing touched)
            drop(UnixListener::bind(r.socket()).unwrap());
            fs::set_permissions(r.root(), Permissions::from_mode(0o755)).unwrap();
            b.sweep();
            assert!(fs::symlink_metadata(r.socket()).is_ok());
        }

        #[test]
        fn the_root_is_named_with_the_users_number() {
            let system = Local::system();
            assert!(system.root().ends_with(&format!("/meno-entrance-{}", me())), "{}", system.root());
        }

        #[test]
        fn a_root_others_may_open_or_that_is_anothers_is_refused() {
            // (open to the group or others)
            for loose in [0o750, 0o705, 0o755] {
                let r = Root::new();
                fs::create_dir(r.root()).unwrap();
                fs::set_permissions(r.root(), Permissions::from_mode(loose)).unwrap();
                let (e, _) = r.entrance(me());
                assert!(code(&e, 1).unwrap_err().ends_with("open to other users"), "{loose:o}");
                assert!(fs::read_dir(r.root()).unwrap().next().is_none());
            }
            // (another user's: read as a Meno run by another user reads it)
            let r = Root::new();
            fs::create_dir(r.root()).unwrap();
            fs::set_permissions(r.root(), Permissions::from_mode(0o700)).unwrap();
            let e = Entrance::new(Box::new(Local::at(r.root(), me() + 1, me() + 1)), recorder().0, false);
            assert!(code(&e, 1).unwrap_err().ends_with("another user's"));
            assert!(fs::read_dir(r.root()).unwrap().next().is_none());
            let m = fs::symlink_metadata(r.root()).unwrap();
            assert_eq!(local::theirs_alone(&m, me() + 1, false), Err("another user's"));
            assert_eq!(local::theirs_alone(&m, me(), false), Ok(()));
        }

        #[test]
        fn a_link_in_place_of_the_root_or_the_lock_is_refused() {
            // (the root a link to a folder of the person's own: refused, nothing made where it points)
            let r = Root::new();
            let elsewhere = r.0.join("elsewhere");
            fs::create_dir(&elsewhere).unwrap();
            fs::set_permissions(&elsewhere, Permissions::from_mode(0o700)).unwrap();
            symlink(&elsewhere, r.root()).unwrap();
            let (e, _) = r.entrance(me());
            assert!(code(&e, 1).unwrap_err().ends_with("a link, not a place Meno made"));
            assert!(fs::read_dir(&elsewhere).unwrap().next().is_none());
            // (the lock a link: refused, nothing bound, what it points to untouched)
            let r = Root::new();
            fs::create_dir(r.root()).unwrap();
            fs::set_permissions(r.root(), Permissions::from_mode(0o700)).unwrap();
            let target = r.0.join("target");
            fs::write(&target, "").unwrap();
            symlink(&target, r.root().join("lock")).unwrap();
            let (e, _) = r.entrance(me());
            assert!(code(&e, 1).is_err());
            assert!(fs::symlink_metadata(r.socket()).is_err());
            assert_eq!(fs::read(&target).unwrap(), b"");
            // (a folder where the socket goes: refused, left)
            let r = Root::new();
            fs::create_dir(r.root()).unwrap();
            fs::set_permissions(r.root(), Permissions::from_mode(0o700)).unwrap();
            fs::create_dir(r.socket()).unwrap();
            let (e, _) = r.entrance(me());
            assert!(code(&e, 1).unwrap_err().ends_with("a folder, not a local socket"));
            assert!(r.socket().is_dir());
        }

        #[cfg(target_os = "macos")]
        #[test]
        fn a_root_an_access_list_opens_to_others_is_refused() {
            let r = Root::new();
            fs::create_dir(r.root()).unwrap();
            fs::set_permissions(r.root(), Permissions::from_mode(0o700)).unwrap();
            assert_eq!(local::listed(&r.root()), Ok(false));
            assert!(std::process::Command::new("/bin/chmod").arg("+a").arg("everyone allow list,search,add_file").arg(r.root()).status().unwrap().success());
            assert_eq!(mode(&r.root()), 0o700);
            let (e, _) = r.entrance(me());
            assert!(code(&e, 1).unwrap_err().ends_with("open to others by an access list besides its mode"));
            assert!(fs::symlink_metadata(r.socket()).is_err());
        }

        #[test]
        fn a_path_too_long_for_a_socket_is_said_and_nothing_made() {
            let r = Root::new();
            let deep = r.0.join("a".repeat(60)).join("b".repeat(60));
            fs::create_dir_all(&deep).unwrap();
            let e = Entrance::new(Box::new(Local::at(deep.join("meno-entrance"), me(), me())), recorder().0, false);
            assert!(code(&e, 1).unwrap_err().contains("too long a path for a local socket"));
            assert!(!deep.join("meno-entrance").exists());
        }

        // 14
        #[test]
        fn another_users_program_is_closed_before_a_line_of_it_is_read() {
            let r = Root::new();
            // (Meno told to take another user's connections alone: to it, this test's program is another user's)
            let (e, told) = r.entrance(me() + 1);
            let first = code(&e, 1).unwrap();
            let mut p = Program::connect(&r.socket());
            p.say(json!({"op": "hello", "v": 1}));
            p.say(json!({"op": "join", "n": 1, "code": first}));
            assert_eq!(p.hear(), None);
            assert_eq!(e.connections(), 0);
            assert!(e.rows().is_empty());
            assert!(told.lock().unwrap().iter().all(|t| t.event != JOINED));
            e.quit();
            // (the person's own: taken)
            let (e, _) = r.entrance(me());
            let second = code(&e, 1).unwrap();
            let mut p = Program::connect(&r.socket());
            p.say(json!({"op": "join", "n": 1, "code": second}));
            assert!(p.hear().unwrap()["text"].as_str().unwrap().starts_with("Joined with the code"));
            // (in CI: a program run as another user indeed - the system's own, through sudo where it asks nothing)
            let sudo = || std::process::Command::new("sudo").args(["-n", "true"]).stdin(std::process::Stdio::null()).stderr(std::process::Stdio::null()).status().is_ok_and(|s| s.success());
            if std::env::var_os("CI").is_some() && me() != 0 && sudo() {
                let third = code(&e, 2).unwrap();
                let script = "import socket, sys\ns = socket.socket(socket.AF_UNIX)\ns.settimeout(5)\ns.connect(sys.argv[1])\ntry:\n    s.sendall(('{\"op\":\"join\",\"n\":1,\"code\":\"%s\"}\\n' % sys.argv[2]).encode())\n    got = s.recv(4096)\nexcept OSError:\n    got = b''\nprint(len(got))\n";
                let out = std::process::Command::new("sudo").args(["-n", "python3", "-c", script]).arg(r.socket()).arg(&third).output().unwrap();
                assert_eq!(String::from_utf8_lossy(&out.stdout).trim(), "0", "{}", String::from_utf8_lossy(&out.stderr));
                assert_eq!(e.rows().len(), 1);
            }
        }

        #[test]
        fn a_session_on_this_computer_end_to_end() {
            let r = Root::new();
            let (e, told) = r.entrance(me());
            let first = code(&e, 1).unwrap();
            let mut p = Program::connect(&r.socket());
            p.say(json!({"op": "hello", "v": 1, "client": "A program", "folder": "/somewhere"}));
            p.say(json!({"op": "join", "n": 1, "code": first}));
            let joined = p.hear().unwrap();
            assert_eq!((joined["op"].clone(), joined["n"].clone(), joined["ok"].clone()), (json!("answer"), json!(1), json!(true)));
            let key = key_in(joined["text"].as_str().unwrap());
            let event = |name: &str| told.lock().unwrap().iter().find(|t| t.event == name).map(|t| t.payload.clone());
            let j = event(JOINED).unwrap();
            assert_eq!((j["client"].clone(), j["folder"].clone(), j["code"].clone()), (json!("A program"), json!("/somewhere"), json!(first)));
            // (a call: to the page; its answer, picture and all, back to the program)
            p.say(json!({"op": "call", "n": 2, "key": key, "tool": "read", "args": {}}));
            assert!(soon(|| event(CALL).is_some()));
            let pair = event(CALL).unwrap()["pair"].as_u64().unwrap();
            let picture = json!({"mime": "image/png", "base64": "AAAA"});
            assert_eq!(e.answer("main", pair, 2, true, "one structure", Some(picture.clone())), Ok(true));
            assert_eq!(p.hear(), Some(json!({"op": "answer", "n": 2, "ok": true, "text": "one structure", "picture": picture})));
            // (a wrong key: answered after a second)
            let asked = Instant::now();
            p.say(json!({"op": "call", "n": 3, "key": "pair-2222-2222", "tool": "read"}));
            assert_eq!(p.hear().unwrap()["text"], json!(NOT_THIS_CHAT));
            assert!(asked.elapsed() >= WAIT);
            // (the program gone: its pair ended, said; nothing left to wait for - the socket taken away)
            drop(p);
            assert!(soon(|| event(ENDED).is_some_and(|p| p["why"] == json!("closed"))));
            assert!(soon(|| fs::symlink_metadata(r.socket()).is_err()));
            assert_eq!(e.connections(), 0);
        }

        // 15
        #[test]
        fn the_bridge_is_copied_the_persons_alone_with_its_tools_beside_it() {
            let r = Root::new();
            let data = r.0.join("data");
            fs::create_dir(&data).unwrap();
            let plugins = crate::installed::root(&data);
            // (no plugin of the role in place: refused)
            crate::installed::tests::in_place(&plugins, "smiles-x", "1.0.0", r#"{"roles":[{"role":"smiles"}]}"#);
            assert_eq!(bridge(&data, "smiles-x", &json!({})).unwrap_err(), NOT_THE_ROLE);
            assert_eq!(bridge(&data, "nothing", &json!({})).unwrap_err(), NOT_THE_ROLE);
            assert_eq!(any_fills(&data).unwrap_err(), NOT_THE_ROLE);
            assert!(!data.join("entrance").exists());
            // (the role's: copied, 0600 in a folder 0700, the tools beside it as given)
            let dir = crate::installed::tests::in_place(&plugins, "outside", "1.0.0", r#"{"roles":[{"role":"outside-entrance"}]}"#);
            let source = dir.join("bridge.py");
            fs::write(&source, "print('one')\n").unwrap();
            assert_eq!(any_fills(&data), Ok(()));
            let tools = json!({"greeting": "Meno", "tools": [{"name": "read"}]});
            let at = bridge(&data, "outside", &tools).unwrap();
            let folder = data.join("entrance").join("outside");
            assert_eq!(at, folder.join("bridge.py"));
            assert_eq!((mode(&data.join("entrance")), mode(&folder), mode(&at), mode(&folder.join("tools.json"))), (0o700, 0o700, 0o600, 0o600));
            assert_eq!(fs::read_to_string(&at).unwrap(), "print('one')\n");
            assert_eq!(serde_json::from_slice::<Value>(&fs::read(folder.join("tools.json")).unwrap()).unwrap(), tools);
            assert_eq!(fs::read_dir(&folder).unwrap().count(), 2);
            // (asked again: both replaced whole)
            fs::write(&source, "print('two')\n").unwrap();
            let fewer = json!({"greeting": "Meno", "tools": []});
            bridge(&data, "outside", &fewer).unwrap();
            assert_eq!(fs::read_to_string(&at).unwrap(), "print('two')\n");
            assert_eq!(serde_json::from_slice::<Value>(&fs::read(folder.join("tools.json")).unwrap()).unwrap(), fewer);
            // (a link in the source's place: refused, the copy as it was)
            fs::remove_file(&source).unwrap();
            let elsewhere = r.0.join("elsewhere.py");
            fs::write(&elsewhere, "print('three')\n").unwrap();
            symlink(&elsewhere, &source).unwrap();
            assert!(bridge(&data, "outside", &tools).is_err());
            assert_eq!(fs::read_to_string(&at).unwrap(), "print('two')\n");
            // (tools that are no JSON object: refused)
            fs::remove_file(&source).unwrap();
            fs::write(&source, "print('four')\n").unwrap();
            assert!(bridge(&data, "outside", &json!([1])).is_err());
            assert_eq!(fs::read_to_string(&at).unwrap(), "print('two')\n");
        }
    }
}
