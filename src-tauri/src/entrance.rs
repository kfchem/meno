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
//! All of it is one value (`State`) behind one lock; each line is read and checked whole first (`Line`), then
//! one call over it, with the clock given in. The page is told of each change before the lock is let go, so
//! that it hears in the state's order. A wrong code or key is answered after a second, waited for once the lock
//! is let go.
//!
//! The place is a local socket in a folder of the person's alone on macOS and Linux (`Local`), and a named pipe open to
//! the person alone on Windows (`Pipe`); nothing above the place knows the system.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, Sender, SyncSender, TrySendError};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde_json::{json, Map, Value};

/// The role a plugin that lets a program outside Meno connect fills (lib/plugins/roles.ts).
pub const ROLE: &str = "outside-entrance";

/// What a command is told where no plugin in place fills the role.
pub const NOT_THE_ROLE: &str = "no plugin in place lets a program outside Meno connect";

/// What `entrance_code` is told where another Meno of this user's holds the place (its lock; on Windows, its pipe).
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

/// How long a code lives, by the wall's clock: time the computer sleeps counts.
pub const LIFE: Duration = Duration::from_secs(300);

/// How many answers may wait to be written to one connection. One more, and the program is not reading what it
/// is told: its connection is closed, its pairs ended, each said.
pub const MOST_QUEUED: usize = 64;

/// How many of one pair's calls may wait for the page's answer at once: one more is refused, saying so.
pub const MOST_ASKED: usize = 64;

/// How long a connection may hold no pair - since it was taken, or since its last pair ended - before it is closed.
pub const UNJOINED: Duration = LIFE;

/// How often the clock looks, while a code is live or a connection holds no pair.
const TICK: Duration = Duration::from_secs(1);

/// The folder in Meno's local data folder the bridge is copied to; the page may not write there (capabilities/main.json).
pub const FOLDER: &str = "entrance";

/// How long a wrong code, or a wrong key, waits for its answer.
pub const WAIT: Duration = Duration::from_secs(1);

/// The wrong codes one connection may give while a code waits: with the last of them that code is shut to it - the right
/// one given after it is refused as a wrong one is - and only the person's press, making a new code, opens the
/// conversation to it again. Counted for each code by itself, since a connection may be several chats' (a program's, all
/// over one): a chat's wrong codes shut what was waiting then, and end no pair. A connection that holds no pair is
/// closed with its last, having nothing to lose.
pub const MOST_WRONG: u32 = 5;

/// The longest label a program says of itself (`client`, `folder`), and a workspace's name, in characters.
const LABEL: usize = 200;

/// The signs of a code and of a key: no two that look alike (no 0 or O, 1 or I).
pub const ALPHABET: &[u8; 32] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

pub const NOT_GOOD: &str = "That code is not good. Ask the person for the code now shown on the conversation.";
pub const TOO_MANY: &str = "Too many wrong codes were given here. Ask the person to press \"Join a session\" again on the conversation, and join with the new code.";
pub const NOT_JOINED: &str = "This session is not joined to a conversation in Meno. Ask the person to press \"Join a session\" on one and give you its code, then call join.";
pub const NOT_THIS_CHAT: &str = "This call carries no key of a session joined here. If this session has joined, give the key join gave it, as \"key\"; if not, ask the person for a code and call join.";
pub const PERSON_ENDED: &str = "The person ended this session's join in Meno.";
/// What it is told where the page itself was closed: the person closed a page, not this join.
pub const PAGE_CLOSED: &str = "The page this session was joined to was closed in Meno.";
pub const GONE: &str = "The conversation this session was joined to is gone.";
pub const LEFT: &str = "Left.";
/// The answer to a call that waited on a pair the session itself left.
pub const LEFT_BEFORE: &str = "This session left this conversation before the call was answered.";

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

/// The clock: the moment, for waits and how long a connection holds no pair; and the wall's time in
/// milliseconds, for a code's life - so that time the computer sleeps counts - and for what the page is told.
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

/// `text` with each key in it put as `pair-(left out)`, each a word of its own: `own` - the line's own key - however
/// written (in either case, with `pair` before it or not, a hyphen or a space before each four signs or not); and
/// any key in the form `join` gives (`pair-7H2Q-X9DN`, in either case). So ordinary words are kept, as in *a base
/// pair sequence*. None where it holds none.
fn keyless(text: &str, own: Option<&[u8; 8]>) -> Option<String> {
    let b = text.as_bytes();
    let sign = |i: usize| b.get(i).is_some_and(|c| ALPHABET.contains(&c.to_ascii_uppercase()));
    let word = |i: usize| b.get(i).is_some_and(u8::is_ascii_alphanumeric);
    let mut out = String::new();
    let (mut from, mut i) = (0, 0);
    while i < b.len() {
        if i == 0 || !word(i - 1) {
            let named = b.len() >= i + 4 && b[i..i + 4].eq_ignore_ascii_case(b"pair");
            let mut j = if named { i + 4 } else { i };
            let (mut signs, mut hyphens) = (Vec::with_capacity(8), 0);
            for fours in 0..2 {
                if (named || fours == 1) && b.get(j).is_some_and(|c| *c == b'-' || *c == b' ') {
                    hyphens += usize::from(b[j] == b'-');
                    j += 1;
                }
                if !(j..j + 4).all(sign) {
                    break;
                }
                signs.extend(b[j..j + 4].iter().map(u8::to_ascii_uppercase));
                j += 4;
            }
            let given = <[u8; 8]>::try_from(signs).ok().filter(|_| !word(j));
            // (`pair` and the signs are ASCII, so both ends fall between characters)
            if given.is_some_and(|g| own == Some(&g) || (named && hyphens == 2)) {
                out.push_str(&text[from..i]);
                out.push_str("pair-(left out)");
                (from, i) = (j, j);
                continue;
            }
        }
        i += 1;
    }
    (from > 0).then(|| out + &text[from..])
}

/// A value of a call's arguments, and all within it - texts and names, at any depth - with no key left in.
fn unkeyed(v: &mut Value, own: Option<&[u8; 8]>) {
    match v {
        Value::String(s) => {
            if let Some(t) = keyless(s, own) {
                *s = t;
            }
        }
        Value::Array(a) => a.iter_mut().for_each(|v| unkeyed(v, own)),
        Value::Object(o) => unkeyed_names(o, own),
        _ => {}
    }
}

fn unkeyed_names(o: &mut Map<String, Value>, own: Option<&[u8; 8]>) {
    let named: Vec<String> = o.keys().filter(|k| keyless(k, own).is_some()).cloned().collect();
    for name in named {
        if let (Some(v), Some(to)) = (o.remove(&name), keyless(&name, own)) {
            o.insert(to, v);
        }
    }
    o.values_mut().for_each(|v| unkeyed(v, own));
}

/// A call's arguments as the page is to be told them, with no key in them: `key`, where it is the line's own key
/// (`own`), taken out, and every key elsewhere left out (`keyless`). The key is given as the line's own `key`, never
/// in its arguments.
fn without_key(args: &mut Map<String, Value>, own: Option<&[u8; 8]>) {
    if args.get("key").and_then(Value::as_str).and_then(|k| signs_of(k, true)).is_some_and(|k| own == Some(&k)) {
        args.remove("key");
    }
    unkeyed_names(args, own);
}

/// What kind of line a `call`, `joined` or `leave` is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Kind {
    Call,
    Joined,
    Leave,
}

/// A program's line, read and checked whole before the lock is taken: under it nothing of a line is parsed or
/// copied, only looked up and written.
enum Line {
    /// Past its form: its connection is closed.
    Bad,
    /// Of a kind Meno does not know: dropped.
    Other,
    Hello { client: String, folder: String },
    /// `code`: its eight signs, or `NONE` where it is not eight.
    Join { n: u64, code: [u8; 8] },
    /// `key`: none where none is given; `NONE` where what is given is not eight signs. A call's tool and its
    /// arguments, with no key in them (`without_key`); `joined` the tool `joined`, with none.
    Keyed { n: u64, kind: Kind, key: Option<[u8; 8]>, tool: String, args: Map<String, Value> },
}

impl Line {
    fn parse(text: &str) -> Line {
        let Ok(Value::Object(mut o)) = serde_json::from_str::<Value>(text) else { return Line::Bad };
        let kind = match op(&o) {
            Some("hello") => {
                if whole(o.get("v")) != Some(1) {
                    return Line::Bad;
                }
                return Line::Hello { client: label(o.get("client")), folder: label(o.get("folder")) };
            }
            Some("join") => {
                let Some(n) = whole(o.get("n")) else { return Line::Bad };
                let code = o.get("code").and_then(Value::as_str).and_then(|c| signs_of(c, false)).unwrap_or(NONE);
                return Line::Join { n, code };
            }
            Some("call") => Kind::Call,
            Some("joined") => Kind::Joined,
            Some("leave") => Kind::Leave,
            _ => return Line::Other,
        };
        let Some(n) = whole(o.get("n")) else { return Line::Bad };
        let key = o.get("key").filter(|k| !k.is_null()).map(|k| k.as_str().and_then(|k| signs_of(k, true)).unwrap_or(NONE));
        let (tool, args) = match kind {
            Kind::Call => {
                let Some(tool) = o.get("tool").and_then(Value::as_str).map(str::to_string) else { return Line::Bad };
                let mut args = match o.remove("args") {
                    None => Map::new(),
                    Some(Value::Object(a)) => a,
                    Some(_) => return Line::Bad,
                };
                without_key(&mut args, key.as_ref());
                (tool, args)
            }
            Kind::Joined => ("joined".to_string(), Map::new()),
            Kind::Leave => ("leave".to_string(), Map::new()),
        };
        Line::Keyed { n, kind, key, tool, args }
    }
}

/// What a change comes to besides its own answer: the events for the page, in order; and lines for connections -
/// the answers to calls that waited on a pair now ended.
#[derive(Default)]
struct Said {
    told: Vec<Told>,
    written: Vec<(u64, String)>,
}

/// An event for the page, to the window `window`.
#[derive(Clone, Debug, PartialEq)]
pub struct Told {
    pub window: String,
    pub event: &'static str,
    pub payload: Value,
}

/// A live code: for one conversation of one window, until its time by the wall's clock, in milliseconds.
struct Code {
    signs: [u8; 8],
    window: String,
    workspace: String,
    conversation: u64,
    scope: Scope,
    until: u64,
    /// The wrong codes given while it waits, by connection.
    wrong: HashMap<u64, u32>,
}

impl Code {
    /// Whether it is shut to connection `conn`: as many wrong codes given over it, while this one waits, as may be.
    fn shut_to(&self, conn: u64) -> bool {
        self.wrong.get(&conn).is_some_and(|n| *n >= MOST_WRONG)
    }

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

/// A program's connection: its wrong codes since it last held a pair, the labels it said, the pairs of its ended from Meno's side, by
/// their keys, with what its session's next line for one is told; and since when it has held no pair.
struct Conn {
    wrong: u32,
    client: String,
    folder: String,
    ended: Vec<([u8; 8], &'static str)>,
    since: Instant,
}

/// What a code made is given as: its signs, shown; its end, by the wall's clock in milliseconds.
#[derive(Debug)]
pub struct Made {
    pub code: String,
    pub until: u64,
}

/// What a line of a program's comes to: the answer to it, and when, at the soonest; and whether its connection
/// is closed after.
#[derive(Default)]
pub struct Heard {
    pub answer: Option<String>,
    pub not_before: Option<Instant>,
    pub close: bool,
}

/// Every field but the answer, which may hold a key.
impl std::fmt::Debug for Heard {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Heard").field("not_before", &self.not_before).field("close", &self.close).finish_non_exhaustive()
    }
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

    /// Whether connection `conn` holds a pair.
    fn holds(&self, conn: u64) -> bool {
        self.rows.values().any(|r| r.conn == conn)
    }

    /// Whether the clock has anything to keep: a live code, or a connection that holds no pair.
    fn timed(&self) -> bool {
        !self.codes.is_empty() || self.conns.keys().any(|c| !self.holds(*c))
    }

    /// The codes whose time is over by the wall's clock taken away, each said.
    fn expire(&mut self, now: Now, told: &mut Vec<Told>) {
        self.codes.retain(|c| {
            let alive = now.wall < c.until;
            if !alive {
                told.push(c.ended("timed out"));
            }
            alive
        });
    }

    /// The connections that have held no pair for `UNJOINED` at `now`, in their order.
    fn idle(&self, now: Now) -> Vec<u64> {
        let mut idle: Vec<u64> = self.conns.iter().filter(|(c, k)| !self.holds(**c) && now.at.saturating_duration_since(k.since) >= UNJOINED).map(|(c, _)| *c).collect();
        idle.sort_unstable();
        idle
    }

    /// The pairs of a connection, in the order they were made.
    fn pairs_of(&self, conn: u64) -> Vec<u64> {
        let mut pairs: Vec<u64> = self.rows.values().filter(|r| r.conn == conn).map(|r| r.pair).collect();
        pairs.sort_unstable();
        pairs
    }

    fn code(&mut self, window: &str, workspace: &str, conversation: u64, scope: Scope, now: Now, out: &mut Said) -> Result<Made, String> {
        if workspace.chars().count() > LABEL {
            return Err(format!("a workspace's name is at most {LABEL} characters"));
        }
        if conversation > MAX_WHOLE {
            return Err("not a conversation's number".into());
        }
        self.expire(now, &mut out.told);
        let this = |w: &str, ws: &str, c: u64| w == window && ws == workspace && c == conversation;
        if self.rows.values().any(|r| this(&r.window, &r.workspace, r.conversation)) {
            return Err(PAIRED.into());
        }
        // (one live code a conversation: a new one replaces the old)
        if let Some(i) = self.codes.iter().position(|c| this(&c.window, &c.workspace, c.conversation)) {
            out.told.push(self.codes.remove(i).ended("replaced"));
        }
        let signs = loop {
            let s = draw();
            if !self.codes.iter().any(|c| c.signs == s) {
                break s;
            }
        };
        let until = now.wall.saturating_add(LIFE.as_millis() as u64);
        self.codes.push(Code { signs, window: window.into(), workspace: workspace.into(), conversation, scope, until, wrong: HashMap::new() });
        Ok(Made { code: shown(&signs), until })
    }

    fn cancel(&mut self, window: &str, workspace: &str, conversation: u64) {
        self.codes.retain(|c| !(c.window == window && c.workspace == workspace && c.conversation == conversation));
    }

    /// What one conversation of `window`'s reaches, changed by the person while a code of its waits or a pair of its
    /// holds: the code's and the pair's scope set to it, so that the join's answer and the answer to `joined` say what
    /// it reaches now. Nothing else of either is touched, and nothing is told.
    fn rescope(&mut self, window: &str, workspace: &str, conversation: u64, scope: Scope) {
        let this = |w: &str, ws: &str, c: u64| w == window && ws == workspace && c == conversation;
        for code in self.codes.iter_mut().filter(|c| this(&c.window, &c.workspace, c.conversation)) {
            code.scope = scope;
        }
        for row in self.rows.values_mut().filter(|r| this(&r.window, &r.workspace, r.conversation)) {
            row.scope = scope;
        }
    }

    /// Pair `pair` ended at `now`, said to the page once, `why`; each of its calls that waited for the page's
    /// answer answered, not done, saying why; and where it was ended from Meno's side, what its session's next
    /// line for it is told (`note`).
    fn end_row(&mut self, pair: u64, why: &str, note: Option<&'static str>, now: Instant, out: &mut Said) {
        let Some(row) = self.rows.remove(&pair) else { return };
        let waiting = self.asked.remove(&pair).unwrap_or_default();
        let alone = !self.holds(row.conn);
        if let Some(c) = self.conns.get_mut(&row.conn) {
            if let Some(note) = note {
                c.ended.push((row.key, note));
                if c.ended.len() > MOST_PAIRS {
                    c.ended.remove(0);
                }
            }
            for (n, _) in waiting {
                out.written.push((row.conn, answer(n, false, note.unwrap_or(LEFT_BEFORE))));
            }
            if alone {
                c.since = now;
            }
        }
        out.told.push(Told { window: row.window, event: ENDED, payload: json!({"pair": row.pair, "workspace": row.workspace, "conversation": row.conversation, "why": why}) });
    }

    /// The pair of one conversation of one window, ended from the page: `note` is what its session is told, that the person
    /// ended it, or that its page was closed.
    fn end(&mut self, window: &str, workspace: &str, conversation: u64, note: &'static str, now: Now, out: &mut Said) {
        let mut pairs: Vec<u64> = self.rows.values().filter(|r| r.window == window && r.workspace == workspace && r.conversation == conversation).map(|r| r.pair).collect();
        pairs.sort_unstable();
        for pair in pairs {
            self.end_row(pair, "ended", Some(note), now.at, out);
        }
    }

    /// A window's codes and pairs ended: its page loaded anew (`reset`), or the window closed (`window`).
    fn window_gone(&mut self, window: &str, why: &str, now: Now, out: &mut Said) {
        self.codes.retain(|c| c.window != window);
        let mut pairs: Vec<u64> = self.rows.values().filter(|r| r.window == window).map(|r| r.pair).collect();
        pairs.sort_unstable();
        for pair in pairs {
            self.end_row(pair, why, Some(GONE), now.at, out);
        }
    }

    /// Meno quitting: every code and pair ended.
    fn quit(&mut self, out: &mut Said) {
        self.codes.clear();
        let mut pairs: Vec<u64> = self.rows.keys().copied().collect();
        pairs.sort_unstable();
        for pair in pairs {
            self.end_row(pair, "quit", Some(GONE), Instant::now(), out);
        }
    }

    /// A program's connection taken at `now`, given a number of the backend's own - or None, and it is closed at
    /// once: as many joined to nothing as may be, or as many in all.
    fn accept(&mut self, now: Now) -> Option<u64> {
        let unjoined = self.conns.keys().filter(|c| !self.holds(**c)).count();
        if unjoined >= MOST_WAITING || self.conns.len() >= MOST_CONNECTIONS {
            return None;
        }
        self.next_conn += 1;
        self.conns.insert(self.next_conn, Conn { wrong: 0, client: String::new(), folder: String::new(), ended: Vec::new(), since: now.at });
        Some(self.next_conn)
    }

    /// A connection closed: every pair of its ended, each said.
    fn closed(&mut self, conn: u64, out: &mut Said) {
        self.conns.remove(&conn);
        // (its number is never another's: what it was counted by goes with it)
        for code in &mut self.codes {
            code.wrong.remove(&conn);
        }
        for pair in self.pairs_of(conn) {
            self.end_row(pair, "closed", None, Instant::now(), out);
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

    /// A line of connection `conn`'s, read and checked already, as read at `now`. What is used of it is taken out
    /// of it, moved, never copied; what is not is left, to be let go after the lock is.
    fn read(&mut self, conn: u64, line: &mut Line, now: Now, out: &mut Said) -> Heard {
        let mut heard = Heard::default();
        let close = Heard { close: true, ..Heard::default() };
        if !self.conns.contains_key(&conn) {
            return close;
        }
        match line {
            Line::Bad => return close,
            // (any other kind of line: dropped)
            Line::Other => {}
            Line::Hello { client, folder } => {
                if let Some(c) = self.conns.get_mut(&conn) {
                    c.client = std::mem::take(client);
                    c.folder = std::mem::take(folder);
                }
            }
            Line::Join { n, code } => self.join(conn, *n, code, now, &mut heard, out),
            Line::Keyed { n, kind, key, tool, args } => self.keyed(conn, *n, *kind, *key, tool, args, now, &mut heard, out),
        }
        heard
    }

    /// The live code equal to `given`, by its place: compared with every one, each in full.
    fn find(&self, given: &[u8; 8]) -> Option<usize> {
        let mut found = None;
        for (i, c) in self.codes.iter().enumerate() {
            if same(&c.signs, given) && found.is_none() {
                found = Some(i);
            }
        }
        found
    }

    /// `join`: in one call, under the one lock - the code found and taken, the pair written.
    fn join(&mut self, conn: u64, n: u64, code: &[u8; 8], now: Now, heard: &mut Heard, out: &mut Said) {
        self.expire(now, &mut out.told);
        // (a code shut to this connection is not good, though it be the right one: answered in the same words, as late, and counted alike, so that nothing tells which it was)
        let Some(i) = self.find(code).filter(|i| !self.codes[*i].shut_to(conn)) else {
            let joined = self.holds(conn);
            let Some(c) = self.conns.get_mut(&conn) else { return };
            if !joined {
                c.wrong += 1;
            }
            heard.close = !joined && c.wrong >= MOST_WRONG;
            // (which conversation it was meant for is not known: counted for each that waits)
            for code in &mut self.codes {
                let given = code.wrong.entry(conn).or_default();
                *given = given.saturating_add(1);
            }
            let shut = self.codes.iter().any(|c| c.shut_to(conn));
            heard.answer = Some(answer(n, false, if shut { TOO_MANY } else { NOT_GOOD }));
            heard.not_before = Some(now.at + WAIT);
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
        let (client, folder) = self
            .conns
            .get_mut(&conn)
            .map(|c| {
                c.wrong = 0;
                (c.client.clone(), c.folder.clone())
            })
            .unwrap_or_default();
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
        out.told.push(Told {
            window: row.window.clone(),
            event: JOINED,
            payload: json!({"pair": row.pair, "workspace": row.workspace, "conversation": row.conversation, "scope": row.scope.name(), "client": row.client, "folder": row.folder, "code": row.code, "at": row.at}),
        });
        heard.answer = Some(answer(
            n,
            true,
            &format!(
                "Joined with the code {} {}. This session's key is pair-{}. Give it as \"key\" in every call to Meno's tools from now on. It is for this session's own calls and is not to be told to the person; a helper working for this session may use it. Call joined to see what this session may do here.",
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
    fn keyed(&mut self, conn: u64, n: u64, kind: Kind, key: Option<[u8; 8]>, tool: &mut String, args: &mut Map<String, Value>, now: Now, heard: &mut Heard, out: &mut Said) {
        let probe = key.unwrap_or(NONE);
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
                if key.is_some() {
                    heard.not_before = Some(now.at + WAIT);
                }
                NOT_THIS_CHAT
            };
            heard.answer = Some(answer(n, false, text));
            return;
        };
        if kind == Kind::Leave {
            self.end_row(pair, "left", None, now.at, out);
            heard.answer = Some(answer(n, true, LEFT));
            return;
        }
        let Some(row) = self.rows.get(&pair) else { return };
        let asked = self.asked.entry(pair).or_default();
        if asked.len() >= MOST_ASKED {
            heard.answer = Some(answer(n, false, &format!("This chat has {MOST_ASKED} calls waiting for Meno's answer, the most there may be. Wait for one, then call again.")));
            return;
        }
        asked.push((n, kind == Kind::Joined));
        // (from the row, and the line's number, tool and arguments alone: the arguments moved in, not copied)
        let mut payload = Map::new();
        payload.insert("pair".into(), json!(row.pair));
        payload.insert("workspace".into(), Value::String(row.workspace.clone()));
        payload.insert("conversation".into(), json!(row.conversation));
        payload.insert("n".into(), json!(n));
        payload.insert("tool".into(), Value::String(std::mem::take(tool)));
        payload.insert("args".into(), Value::Object(std::mem::take(args)));
        out.told.push(Told { window: row.window.clone(), event: CALL, payload: Value::Object(payload) });
    }
}

/// How the page is told an event: to a window, by its label.
pub type Tell = Box<dyn Fn(&str, &'static str, Value) + Send + Sync>;

/// Where Meno listens: a local socket of the person's alone on macOS and Linux (`Local`); a named pipe of the person's
/// alone on Windows (`Pipe`); in memory in a test.
pub trait Place: Send + Sync {
    /// Whether a program outside Meno can connect here at all: in words where not.
    fn here(&self) -> Result<(), String>;
    /// Where it is, for the bridge: given without anything made.
    fn root(&self) -> String;
    /// Listening begun: each connection taken handed to `e`. Listening ends as what it gives is dropped.
    fn open(&self, e: &Entrance) -> Result<Box<dyn Open>, String>;
    /// Meno quitting, its listening dropped: no listening begun before is taken up again.
    fn quit(&self) {}
    /// At start: what a Meno that ended left, where no other Meno holds the place, taken away.
    fn sweep(&self);
}

/// Listening, while it is held.
pub trait Open: Send {}

/// How a connection is shut from Meno's side.
pub type Shut = Box<dyn Fn() + Send>;

/// Where a connection's answers go: a queue of `MOST_QUEUED` at most, its writer taking from it; and how the
/// connection is shut.
struct Out {
    lines: SyncSender<String>,
    shut: Shut,
}

/// How the page is told: at once (a test); or through one queue, filled while the state is held and emptied in
/// order on a thread of its own (Meno). So every event reaches the page from that one thread, none the shorter
/// way an event sent from the window's own thread takes, and the page hears in the state's order.
enum Teller {
    Now(Arc<Tell>),
    Queue(Sender<Told>),
}

impl Teller {
    fn queue(tell: Tell) -> Teller {
        let tell = Arc::new(tell);
        let (queue, events) = std::sync::mpsc::channel::<Told>();
        let telling = tell.clone();
        match std::thread::Builder::new().name("entrance-tell".into()).spawn(move || {
            for t in events {
                (**telling)(&t.window, t.event, t.payload);
            }
        }) {
            Ok(_) => Teller::Queue(queue),
            Err(why) => {
                crate::logfile::line("meno", &format!("outside entrance: the page told from each thread: {why}"));
                Teller::Now(tell)
            }
        }
    }
}

struct Inner {
    state: Mutex<State>,
    place: Box<dyn Place>,
    open: Mutex<Option<Box<dyn Open>>>,
    writers: Mutex<HashMap<u64, Out>>,
    tell: Teller,
    /// Whether the entrance keeps time on threads of its own (Meno), or only by the clock given in (a test).
    threads: bool,
    /// Whether the clock's thread runs.
    ticking: Mutex<bool>,
    /// How often the clock's thread was started.
    #[cfg(test)]
    clocks: std::sync::atomic::AtomicUsize,
    /// Told each time a line has been read and checked, before the lock is taken.
    #[cfg(test)]
    parsed: Mutex<Option<Sender<()>>>,
}

/// The entrance: its state, where it listens, and how it tells the page. A clone shares them.
///
/// Locks: `open` before `state`, `ticking` before `state`, never the other way; `writers` alone. The place's own are taken
/// after `open`, and none of these while one of them is held (`Pipe`). The page is told
/// of a change while `state` is held; lines are written to connections after it is let go.
#[derive(Clone)]
pub struct Entrance(Arc<Inner>);

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Entrance {
    /// `threads`: whether the page is told through one queue on a thread of its own and the codes' and the
    /// connections' time kept by a clock of its own (Meno); or the page told at once, and time seen only as the
    /// clock given in passes it (a test: `tick`).
    pub fn new(place: Box<dyn Place>, tell: Tell, threads: bool) -> Self {
        let tell = if threads { Teller::queue(tell) } else { Teller::Now(Arc::new(tell)) };
        Entrance(Arc::new(Inner {
            state: Mutex::new(State::default()),
            place,
            open: Mutex::new(None),
            writers: Mutex::new(HashMap::new()),
            tell,
            threads,
            ticking: Mutex::new(false),
            #[cfg(test)]
            clocks: std::sync::atomic::AtomicUsize::new(0),
            #[cfg(test)]
            parsed: Mutex::new(None),
        }))
    }

    /// The system's place: a local socket on macOS and Linux; a named pipe on Windows.
    pub fn system(tell: Tell) -> Self {
        #[cfg(unix)]
        let place: Box<dyn Place> = Box::new(Local::system());
        #[cfg(windows)]
        let place: Box<dyn Place> = Box::new(Pipe::system());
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

    /// A change to the state, made under its lock; the page told of it - or the events queued, in order - before
    /// the lock is let go, so that the page hears every change in the order the state took them. The lines it
    /// writes to connections given back, to be written after.
    fn change<R>(&self, f: impl FnOnce(&mut State, &mut Said) -> R) -> (R, Vec<(u64, String)>) {
        let mut state = self.state();
        let mut said = Said::default();
        let r = f(&mut state, &mut said);
        self.tell(said.told);
        drop(state);
        (r, said.written)
    }

    fn tell(&self, told: Vec<Told>) {
        match &self.0.tell {
            Teller::Now(tell) => {
                for t in told {
                    (**tell)(&t.window, t.event, t.payload);
                }
            }
            Teller::Queue(queue) => {
                for t in told {
                    let _ = queue.send(t);
                }
            }
        }
    }

    fn write(&self, written: Vec<(u64, String)>) {
        for (conn, line) in written {
            self.send(conn, line);
        }
    }

    /// Listening while there is anything to listen for, and only then; the clock running while there is anything
    /// to time.
    fn tend(&self) {
        {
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
        self.clock();
    }

    /// The one clock started, where the entrance keeps time on threads of its own, something is to be timed - a
    /// live code, or a connection holding no pair - and it is not running already.
    fn clock(&self) {
        if !self.0.threads {
            return;
        }
        let mut ticking = lock(&self.0.ticking);
        if *ticking || !self.state().timed() {
            return;
        }
        let e = self.clone();
        if std::thread::Builder::new().name("entrance-clock".into()).spawn(move || e.ticks()).is_ok() {
            *ticking = true;
            #[cfg(test)]
            self.0.clocks.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        }
    }

    /// The clock: a look each second while anything is to be timed; then it stops, till `clock` starts it again.
    fn ticks(&self) {
        loop {
            std::thread::sleep(TICK);
            self.tick(Now::system());
            let mut ticking = lock(&self.0.ticking);
            if !self.state().timed() {
                *ticking = false;
                return;
            }
        }
    }

    /// What the clock does at `now`: the codes whose time is over taken away, each said; and each connection that
    /// has held no pair for `UNJOINED` shut.
    pub fn tick(&self, now: Now) {
        let (idle, written) = self.change(|s, out| {
            s.expire(now, &mut out.told);
            s.idle(now)
        });
        self.write(written);
        for conn in idle {
            self.shut(conn);
        }
        self.tend();
    }

    /// A code for one conversation of `window`'s, asked on the person's press: listening begun where it was not.
    pub fn code(&self, window: &str, workspace: &str, conversation: u64, scope: Scope, now: Now) -> Result<Made, String> {
        self.here()?;
        let made = {
            let mut open = lock(&self.0.open);
            if open.is_none() {
                *open = Some(self.0.place.open(self)?);
            }
            let (made, _) = self.change(|s, out| s.code(window, workspace, conversation, scope, now, out));
            let live = self.state().live();
            if !live {
                *open = None;
            }
            made
        };
        self.clock();
        made
    }

    /// The live code of one conversation of `window`'s taken away, as the person cancels it.
    pub fn cancel(&self, window: &str, workspace: &str, conversation: u64) -> Result<(), String> {
        self.here()?;
        self.change(|s, _| s.cancel(window, workspace, conversation));
        self.tend();
        Ok(())
    }

    /// What one conversation of `window`'s reaches, changed by the person while its code waits or its pair holds:
    /// the code and the pair go on, saying the new scope from then on.
    pub fn rescope(&self, window: &str, workspace: &str, conversation: u64, scope: Scope) -> Result<(), String> {
        self.here()?;
        self.change(|s, _| s.rescope(window, workspace, conversation, scope));
        Ok(())
    }

    /// The pair of one conversation of `window`'s ended by the person at `now`.
    pub fn end(&self, window: &str, workspace: &str, conversation: u64, now: Now) -> Result<(), String> {
        self.end_as(window, workspace, conversation, PERSON_ENDED, now)
    }

    /// The pair of one conversation of `window`'s ended as its page was closed at `now`.
    pub fn page_closed(&self, window: &str, workspace: &str, conversation: u64, now: Now) -> Result<(), String> {
        self.end_as(window, workspace, conversation, PAGE_CLOSED, now)
    }

    fn end_as(&self, window: &str, workspace: &str, conversation: u64, note: &'static str, now: Now) -> Result<(), String> {
        self.here()?;
        let ((), written) = self.change(|s, out| s.end(window, workspace, conversation, note, now, out));
        self.write(written);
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
        let (line, _) = self.change(|s, _| s.answer(window, pair, n, ok, text, picture));
        Ok(line.is_some_and(|(conn, line)| self.send(conn, line)))
    }

    /// `window`'s page loaded anew at `now`: its codes and pairs ended.
    pub fn reset(&self, window: &str, now: Now) -> Result<(), String> {
        self.here()?;
        self.window_ends(window, "reset", now);
        Ok(())
    }

    /// `window` closed at `now`: its codes and pairs ended.
    pub fn window_gone(&self, window: &str, now: Now) {
        if self.here().is_ok() {
            self.window_ends(window, "window", now);
        }
    }

    fn window_ends(&self, window: &str, why: &str, now: Now) {
        let ((), written) = self.change(|s, out| s.window_gone(window, why, now, out));
        self.write(written);
        self.tend();
    }

    /// Meno quitting: every code and pair ended, and listening stopped.
    pub fn quit(&self) {
        let ((), written) = self.change(|s, out| s.quit(out));
        self.write(written);
        let mut open = lock(&self.0.open);
        *open = None;
        self.0.place.quit();
    }

    /// A program's connection taken at `now`, shut by `shut`: its number, and the queue its writer takes its
    /// answers from (`MOST_QUEUED` at most); or None, and it is closed at once.
    pub fn admit(&self, shut: Shut, now: Now) -> Option<(u64, Receiver<String>)> {
        let (conn, _) = self.change(|s, _| s.accept(now));
        let conn = conn?;
        let (lines, queue) = std::sync::mpsc::sync_channel(MOST_QUEUED);
        lock(&self.0.writers).insert(conn, Out { lines, shut });
        self.clock();
        Some((conn, queue))
    }

    /// A line of connection `conn`'s, whole, as read at `now`: what it comes to, the page told already. It is read
    /// and checked before the lock is taken; under it, only looked up and written.
    pub fn read(&self, conn: u64, text: &str, now: Now) -> Heard {
        let mut line = Line::parse(text);
        #[cfg(test)]
        if let Some(parsed) = lock(&self.0.parsed).as_ref() {
            let _ = parsed.send(());
        }
        let (heard, written) = self.change(|s, out| s.read(conn, &mut line, now, out));
        // (what of the line was not used let go here, the lock let go)
        drop(line);
        self.write(written);
        self.tend();
        heard
    }

    /// A line written to connection `conn`: whether it was handed on. Where its queue is full - the program not
    /// reading what it is told - the connection is shut.
    fn send(&self, conn: u64, line: String) -> bool {
        let sent = match lock(&self.0.writers).get(&conn) {
            Some(out) => out.lines.try_send(line),
            None => return false,
        };
        match sent {
            Ok(()) => true,
            Err(TrySendError::Full(_)) => {
                self.shut(conn);
                false
            }
            Err(TrySendError::Disconnected(_)) => false,
        }
    }

    /// Connection `conn` shut from Meno's side - its answers not read, or no pair held for too long: closed, as
    /// if it had closed itself, its pairs ended, each said; its reader ends at its next read.
    fn shut(&self, conn: u64) {
        let out = lock(&self.0.writers).remove(&conn);
        if let Some(out) = out {
            (out.shut)();
        }
        self.closed(conn);
    }

    /// Connection `conn` closed: its pairs ended, each said.
    pub fn closed(&self, conn: u64) {
        lock(&self.0.writers).remove(&conn);
        let ((), written) = self.change(|s, out| s.closed(conn, out));
        self.write(written);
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
/// not in UTF-8 closes it, as what `read` says does, and as an answer that cannot be handed on does. A wrong
/// code's or key's answer waits here, the lock let go, before the next line is read. Its pairs ended as it closes.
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
            if !e.send(conn, answer) {
                break;
            }
        }
        if heard.close {
            break;
        }
    }
    e.closed(conn);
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
    let folder = data.join(FOLDER);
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

/// `entrance_command` on Windows: as on macOS and Linux, each file written whole under another name and renamed into
/// place, the bridge and each folder read without following a link (nor any other reparse point). No access list is
/// set: Meno's local data folder lies in the person's own profile, which the system makes theirs.
#[cfg(windows)]
pub fn bridge(data: &Path, plugin: &str, tools: &Value) -> Result<PathBuf, String> {
    use std::io::Write;
    use std::os::windows::fs::OpenOptionsExt;
    if !tools.is_object() {
        return Err("the tools are given as one JSON object".into());
    }
    let source = role_dir(data, plugin)?.join("bridge.py");
    let mut bytes = Vec::new();
    let mut f = std::fs::OpenOptions::new().read(true).custom_flags(pipe::NOT_FOLLOWED).open(&source).map_err(|e| pipe::said(&source, e))?;
    if !f.metadata().is_ok_and(|m| pipe::plain(&m, false)) {
        return Err(pipe::said(&source, "not a file"));
    }
    f.read_to_end(&mut bytes).map_err(|e| pipe::said(&source, e))?;
    let folder = data.join(FOLDER);
    pipe::own_dir(&folder)?;
    let folder = folder.join(plugin);
    pipe::own_dir(&folder)?;
    let tools = serde_json::to_vec(tools).map_err(|e| e.to_string())?;
    for (name, bytes) in [("bridge.py", &bytes), ("tools.json", &tools)] {
        let (at, beside) = (folder.join(name), folder.join(format!(".{name}.new")));
        let _ = std::fs::remove_file(&beside);
        let mut out = std::fs::OpenOptions::new().write(true).create_new(true).open(&beside).map_err(|e| pipe::said(&beside, e))?;
        let written = out.write_all(bytes).and_then(|()| out.sync_all());
        drop(out);
        if let Err(e) = written {
            let _ = std::fs::remove_file(&beside);
            return Err(pipe::said(&beside, e));
        }
        std::fs::rename(&beside, &at).map_err(|e| pipe::said(&at, e))?;
    }
    Ok(folder.join("bridge.py"))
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
    /// answers written on another, each in its turn, from a queue of `MOST_QUEUED` at most. Shut from Meno's
    /// side, both ways at once: the reader then reads its end, and the writer fails.
    fn connected(e: &Entrance, stream: UnixStream) {
        let (Ok(mut out), Ok(shut)) = (stream.try_clone(), stream.try_clone()) else { return };
        let shut: super::Shut = Box::new(move || {
            let _ = shut.shutdown(std::net::Shutdown::Both);
        });
        let Some((conn, queue)) = e.admit(shut, super::Now::system()) else { return };
        let _ = out.set_write_timeout(Some(Duration::from_secs(60)));
        let writer = std::thread::Builder::new().name("entrance-write".into()).spawn(move || {
            for line in queue {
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

#[cfg(windows)]
pub use pipe::Pipe;

/// Windows: a named pipe the person's alone.
#[cfg(windows)]
mod pipe {
    use std::ffi::c_void;
    use std::fs::{self, Metadata};
    use std::io::{self, ErrorKind, Read};
    use std::os::windows::fs::MetadataExt;
    use std::path::Path;
    use std::ptr::{null, null_mut};
    use std::sync::{Arc, Mutex};
    use std::thread::JoinHandle;
    use std::time::Duration;

    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, LocalFree, ERROR_ACCESS_DENIED, ERROR_BROKEN_PIPE, ERROR_IO_PENDING, ERROR_PIPE_CONNECTED, HANDLE, INVALID_HANDLE_VALUE, WAIT_OBJECT_0,
    };
    use windows_sys::Win32::Security::Authorization::{ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1};
    use windows_sys::Win32::Security::{CopySid, EqualSid, GetLengthSid, GetTokenInformation, IsValidSid, TokenUser, PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES, TOKEN_QUERY, TOKEN_USER};
    use windows_sys::Win32::Storage::FileSystem::{
        ReadFile, WriteFile, FILE_ATTRIBUTE_REPARSE_POINT, FILE_FLAG_FIRST_PIPE_INSTANCE, FILE_FLAG_OPEN_REPARSE_POINT, FILE_FLAG_OVERLAPPED, PIPE_ACCESS_DUPLEX,
    };
    use windows_sys::Win32::System::Pipes::{
        ConnectNamedPipe, CreateNamedPipeW, DisconnectNamedPipe, GetNamedPipeClientProcessId, PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES,
        PIPE_WAIT,
    };
    use windows_sys::Win32::System::Threading::{
        CreateEventW, GetCurrentProcess, OpenProcess, OpenProcessToken, ResetEvent, SetEvent, WaitForMultipleObjects, WaitForSingleObject, INFINITE, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::System::IO::{CancelIoEx, GetOverlappedResult, OVERLAPPED};

    use super::{lock, Entrance, Now, Open, Place, Shut, ANOTHER_MENO};

    /// The pipe's name, the user's security identifier after it (`\\.\pipe\meno-entrance-S-1-5-21-...`): pipes are
    /// named in one space for the whole computer, so the name says whose it is - and only the person's own Meno can make
    /// it theirs (`descriptor`).
    pub const ROOT: &str = r"\\.\pipe\meno-entrance-";

    /// What a command is told where the system did not say which user this Meno runs as.
    const NO_USER: &str = "the user this Meno runs as is not known";

    /// Each instance's buffers, each way, in bytes: what the system holds before a writer waits.
    const BUFFER: u32 = 64 * 1024;

    /// How long an answer's writing may wait on a program that does not read it, in milliseconds (as on macOS and Linux).
    const WRITE_WAIT: u32 = 60_000;

    /// A file opened as itself where it is a link or another reparse point, not where it points.
    pub(crate) const NOT_FOLLOWED: u32 = FILE_FLAG_OPEN_REPARSE_POINT;

    pub(crate) fn said(path: &Path, why: impl std::fmt::Display) -> String {
        format!("{}: {why}", path.display())
    }

    /// Whether what `m` says of a thing - read without following a link - makes it a plain file (or, `folder`, a plain
    /// folder): no link, nor any other reparse point.
    pub(crate) fn plain(m: &Metadata, folder: bool) -> bool {
        m.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT == 0 && if folder { m.is_dir() } else { m.is_file() }
    }

    /// A folder made where nothing is there, and refused where what is there is not a plain folder.
    pub(crate) fn own_dir(path: &Path) -> Result<(), String> {
        match fs::symlink_metadata(path) {
            Err(e) if e.kind() == ErrorKind::NotFound => match fs::create_dir(path) {
                Ok(()) => {}
                Err(e) if e.kind() == ErrorKind::AlreadyExists => {}
                Err(e) => return Err(said(path, e)),
            },
            Err(e) => return Err(said(path, e)),
            Ok(_) => {}
        }
        let m = fs::symlink_metadata(path).map_err(|e| said(path, e))?;
        if plain(&m, true) {
            Ok(())
        } else {
            Err(said(path, "not a folder Meno made"))
        }
    }

    /// `text`, as the system's functions take it: UTF-16, a zero after it.
    pub(crate) fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(Some(0)).collect()
    }

    /// A handle of the system's, closed as it is dropped.
    pub(crate) struct Handle(pub(crate) HANDLE);

    // SAFETY: a handle names a kernel object, which may be used and closed from any thread.
    unsafe impl Send for Handle {}
    unsafe impl Sync for Handle {}

    impl Drop for Handle {
        fn drop(&mut self) {
            // SAFETY: a handle this value alone holds, closed once.
            unsafe { CloseHandle(self.0) };
        }
    }

    /// An event of its own, to be told by when an operation is over: reset by hand, not set.
    pub(crate) fn event() -> io::Result<Handle> {
        // SAFETY: a nameless event, made with nothing else given.
        let h = unsafe { CreateEventW(null(), 1, 0, null()) };
        if h.is_null() {
            Err(io::Error::last_os_error())
        } else {
            Ok(Handle(h))
        }
    }

    /// A user's security identifier, copied whole from where the system gave it.
    #[derive(Clone)]
    pub struct Sid(Vec<u32>);

    impl Sid {
        /// The identifier at `sid`, where the system says it is one.
        ///
        /// # Safety
        /// `sid` is null or points at an identifier the system gave, alive for this call.
        pub(crate) unsafe fn copy(sid: *mut c_void) -> Option<Sid> {
            if sid.is_null() || IsValidSid(sid) == 0 {
                return None;
            }
            let n = GetLengthSid(sid);
            let mut words = vec![0u32; (n as usize).div_ceil(4)];
            (CopySid(n, words.as_mut_ptr().cast(), sid) != 0).then_some(Sid(words))
        }

        fn ptr(&self) -> *mut c_void {
            self.0.as_ptr() as *mut c_void
        }

        /// Whether it is the same user's as `other`.
        pub fn is(&self, other: &Sid) -> bool {
            // SAFETY: two whole identifiers, read alone.
            unsafe { EqualSid(self.ptr(), other.ptr()) != 0 }
        }

        /// Its standard form, `S-1-5-21-...`.
        pub fn text(&self) -> Option<String> {
            let mut s: *mut u16 = null_mut();
            // SAFETY: a whole identifier; the text the system gives freed below, once.
            if unsafe { ConvertSidToStringSidW(self.ptr(), &mut s) } == 0 {
                return None;
            }
            // SAFETY: text the system ended with a zero.
            let text = unsafe {
                let n = (0..).take_while(|&i| *s.add(i) != 0).count();
                String::from_utf16_lossy(std::slice::from_raw_parts(s, n))
            };
            unsafe { LocalFree(s.cast()) };
            Some(text)
        }

        /// From its standard form.
        #[cfg(test)]
        pub fn parse(text: &str) -> Option<Sid> {
            let w = wide(text);
            let mut sid = null_mut();
            // SAFETY: text ended with a zero; the identifier the system gives copied, then freed once.
            if unsafe { windows_sys::Win32::Security::Authorization::ConvertStringSidToSidW(w.as_ptr(), &mut sid) } == 0 {
                return None;
            }
            let copied = unsafe { Sid::copy(sid) };
            unsafe { LocalFree(sid) };
            copied
        }
    }

    /// The user `token` is for.
    fn token_user(token: HANDLE) -> Option<Sid> {
        let mut size = 0u32;
        // SAFETY: asked only how much room the answer takes; nothing written.
        unsafe { GetTokenInformation(token, TokenUser, null_mut(), 0, &mut size) };
        if size == 0 {
            return None;
        }
        let mut room = vec![0u64; (size as usize).div_ceil(8)];
        // SAFETY: room of the size asked for, aligned for what is written in it.
        if unsafe { GetTokenInformation(token, TokenUser, room.as_mut_ptr().cast(), size, &mut size) } == 0 {
            return None;
        }
        // SAFETY: the system wrote a TOKEN_USER at the start, its identifier within the same room.
        unsafe { Sid::copy((*room.as_ptr().cast::<TOKEN_USER>()).User.Sid) }
    }

    /// The user process `process` runs as.
    fn process_user(process: HANDLE) -> Option<Sid> {
        let mut token = null_mut();
        // SAFETY: a process handle of this process's; the token's handle closed as it drops.
        if unsafe { OpenProcessToken(process, TOKEN_QUERY, &mut token) } == 0 {
            return None;
        }
        let token = Handle(token);
        token_user(token.0)
    }

    /// The user this process runs as.
    pub fn me() -> Option<Sid> {
        // SAFETY: this process's own handle, which needs no closing.
        process_user(unsafe { GetCurrentProcess() })
    }

    /// The pipe's security descriptor, for user `me` (in its standard form): theirs, and its access list lets in no one
    /// else - one entry refusing all access to anyone logged on across a network, then one giving it to the person -
    /// protected from any entry it might inherit. Without one, Windows lets everyone read a pipe.
    pub(crate) fn descriptor(me: &str) -> String {
        format!("O:{me}D:P(D;;FA;;;NU)(A;;FA;;;{me})")
    }

    /// A security descriptor made from its text (`descriptor`), freed as it drops.
    pub(crate) struct Descriptor(PSECURITY_DESCRIPTOR);

    // SAFETY: read alone, by any thread, while it lives.
    unsafe impl Send for Descriptor {}
    unsafe impl Sync for Descriptor {}

    impl Descriptor {
        pub(crate) fn new(text: &str) -> io::Result<Descriptor> {
            let w = wide(text);
            let mut d = null_mut();
            // SAFETY: text ended with a zero; the descriptor the system gives freed as this drops.
            if unsafe { ConvertStringSecurityDescriptorToSecurityDescriptorW(w.as_ptr(), SDDL_REVISION_1, &mut d, null_mut()) } == 0 {
                return Err(io::Error::last_os_error());
            }
            Ok(Descriptor(d))
        }
    }

    impl Drop for Descriptor {
        fn drop(&mut self) {
            // SAFETY: the system's, freed once.
            unsafe { LocalFree(self.0) };
        }
    }

    /// An instance of the pipe `name` made: with `descriptor` (or as Windows makes one where none is given); the
    /// first of its name or refused (`first`); remote clients refused (`local`). Read and written as bytes, each
    /// operation on its own (overlapped), so that one connection is read and written at once. The system's error where
    /// it is not made.
    pub(crate) fn create(name: &[u16], descriptor: Option<&Descriptor>, first: bool, local: bool) -> Result<HANDLE, u32> {
        let attributes = descriptor.map(|d| SECURITY_ATTRIBUTES { nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32, lpSecurityDescriptor: d.0, bInheritHandle: 0 });
        let open = PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED | if first { FILE_FLAG_FIRST_PIPE_INSTANCE } else { 0 };
        let mode = PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | if local { PIPE_REJECT_REMOTE_CLIENTS } else { 0 };
        // SAFETY: a name ended with a zero, and attributes - where given - alive for the call.
        let h = unsafe { CreateNamedPipeW(name.as_ptr(), open, mode, PIPE_UNLIMITED_INSTANCES, BUFFER, BUFFER, 0, attributes.as_ref().map_or(null(), |a| a)) };
        if h == INVALID_HANDLE_VALUE {
            // SAFETY: no precondition.
            Err(unsafe { GetLastError() })
        } else {
            Ok(h)
        }
    }

    /// One overlapped operation on `h`, begun by `begin`, waited for - for `limit` ms at most, then cancelled -
    /// and over, whichever way, before what it was given goes: the bytes it moved.
    pub(crate) fn moved(h: HANDLE, ev: &Handle, limit: u32, begin: impl FnOnce(*mut OVERLAPPED) -> i32) -> io::Result<usize> {
        // SAFETY: an OVERLAPPED may be all zeros; its event set below.
        let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
        ov.hEvent = ev.0;
        // SAFETY: an event of the caller's own.
        unsafe { ResetEvent(ev.0) };
        if begin(&mut ov) == 0 {
            // SAFETY: no precondition.
            let error = unsafe { GetLastError() };
            if error != ERROR_IO_PENDING {
                return Err(io::Error::from_raw_os_error(error as i32));
            }
            // SAFETY: the operation's own event; cancelled where it is not over in time.
            if unsafe { WaitForSingleObject(ev.0, limit) } != WAIT_OBJECT_0 {
                unsafe { CancelIoEx(h, &ov) };
            }
        }
        let mut n = 0u32;
        // SAFETY: waits till the operation is over - done, failed or cancelled - so `ov` and its buffer outlive it.
        if unsafe { GetOverlappedResult(h, &ov, &mut n, 1) } == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(n as usize)
    }

    /// A named pipe on Windows: `\\.\pipe\meno-entrance-<the user's security identifier>`, owned by the person and open
    /// to them alone (`descriptor`), remote clients refused. The first instance is made only where no pipe of that name
    /// is there - another Meno's, or anyone's - so one Meno listens at a time. Only a program of the person's own
    /// (`peers`) is taken.
    ///
    /// Locks, in this order, each after the entrance's `open` where that is held: `last`, the listening's `turn`, `held`.
    /// Under them an instance is made, looked up or closed, and nothing is waited for.
    pub struct Pipe {
        name: String,
        /// This Meno's user, and in its standard form.
        me: Option<(Sid, String)>,
        peers: Option<Sid>,
        /// How many instances of the pipe this Meno holds - listening or connected: while it holds one, the pipe is
        /// its own, and the next is made as another of it.
        held: Arc<Mutex<usize>>,
        /// The listening begun last, and its thread: taken up again where that is not over yet (`open`).
        last: Mutex<Option<(Arc<Going>, JoinHandle<()>)>>,
        /// Where a test holds the thread that listens.
        #[cfg(test)]
        gate: Arc<Gate>,
    }

    impl Pipe {
        pub fn system() -> Self {
            let me = me();
            let text = me.as_ref().and_then(Sid::text);
            let name = text.as_ref().map(|t| format!("{ROOT}{t}")).unwrap_or_default();
            Pipe {
                name,
                peers: me.clone(),
                me: me.zip(text),
                held: Arc::default(),
                last: Mutex::default(),
                #[cfg(test)]
                gate: Arc::default(),
            }
        }

        /// A pipe named `name`, made by this user, taking connections of user `peers`'s alone.
        #[cfg(test)]
        pub fn at(name: String, peers: Sid) -> Self {
            let me = me().unwrap();
            let text = me.text().unwrap();
            Pipe { name, me: Some((me, text)), peers: Some(peers), held: Arc::default(), last: Mutex::default(), gate: Arc::default() }
        }

        /// The gate of its listening's thread, and the count of the instances held.
        #[cfg(test)]
        pub fn watched(&self) -> (Arc<Gate>, Arc<Mutex<usize>>) {
            (self.gate.clone(), self.held.clone())
        }
    }

    impl Place for Pipe {
        fn here(&self) -> Result<(), String> {
            Ok(())
        }

        fn root(&self) -> String {
            self.name.clone()
        }

        /// Where the thread of the listening before has been told to stop but is not over, that listening goes on, with
        /// the instance it waits with: were another made beside it, a program could connect to the old one still, and be
        /// closed with it unanswered.
        fn open(&self, e: &Entrance) -> Result<Box<dyn Open>, String> {
            let (Some((_, me)), Some(peers)) = (&self.me, &self.peers) else { return Err(NO_USER.into()) };
            let mut last = lock(&self.last);
            if let Some((going, _)) = last.as_ref().filter(|(going, thread)| !thread.is_finished() && going.again()) {
                return Ok(Box::new(Listening(going.clone())));
            }
            let at = Path::new(&self.name);
            let descriptor = Arc::new(Descriptor::new(&descriptor(me)).map_err(|e| said(at, e))?);
            let name = Arc::new(wide(&self.name));
            let waiting = Instance::make(&name, &descriptor, &self.held).map_err(|(error, first)| {
                if first && error == ERROR_ACCESS_DENIED {
                    ANOTHER_MENO.to_string()
                } else {
                    said(at, io::Error::from_raw_os_error(error as i32))
                }
            })?;
            let connecting = event().map_err(|e| e.to_string())?;
            let going = Arc::new(Going {
                stop: event().map_err(|e| e.to_string())?,
                turn: Mutex::default(),
                #[cfg(test)]
                gate: self.gate.clone(),
            });
            let (e, peers, held, its) = (e.clone(), peers.clone(), self.held.clone(), going.clone());
            let thread = std::thread::Builder::new()
                .name("entrance-listen".into())
                .spawn(move || listen(waiting, &connecting, &name, &descriptor, &held, &e, &peers, &its))
                .map_err(|e| e.to_string())?;
            *last = Some((going.clone(), thread));
            Ok(Box::new(Listening(going)))
        }

        fn quit(&self) {
            *lock(&self.last) = None;
        }

        /// Nothing to take away: a pipe is gone as its last handle closes, Meno's ending included.
        fn sweep(&self) {}
    }

    /// One instance of the pipe, counted among those this Meno holds while it is open.
    struct Instance {
        h: HANDLE,
        held: Arc<Mutex<usize>>,
    }

    // SAFETY: its handle may be used from any thread; it is closed once, as the last holder drops it.
    unsafe impl Send for Instance {}
    unsafe impl Sync for Instance {}

    /// How an instance's wait for a program ended.
    enum Wait {
        /// A program is connected - or, `false`, one came and went.
        Came(bool),
        /// Told to stop before one was.
        Told,
        /// The wait itself failed: the system's error.
        Failed(io::Error),
    }

    impl Instance {
        /// The next instance: the first of its name - refused where a pipe of that name is there - where this Meno holds
        /// none, another of its own pipe where it does. The count held while it is made, so that none of Meno's own
        /// closes in between. Where not made, the system's error, and whether it was to be the first.
        fn make(name: &[u16], descriptor: &Descriptor, held: &Arc<Mutex<usize>>) -> Result<Instance, (u32, bool)> {
            let mut n = lock(held);
            let first = *n == 0;
            let h = create(name, Some(descriptor), first, true).map_err(|error| (error, first))?;
            *n += 1;
            Ok(Instance { h, held: held.clone() })
        }

        /// Waits for a program to connect, or for `going` to be told to stop.
        fn connect(&self, connecting: &Handle, going: &Going) -> Wait {
            #[cfg(test)]
            going.gate.at(Step::Waits);
            // SAFETY: an OVERLAPPED may be all zeros; its event set below.
            let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
            ov.hEvent = connecting.0;
            // SAFETY: the event of this listening's own; `ov` outlives the operation, waited for below whichever way.
            unsafe { ResetEvent(connecting.0) };
            if unsafe { ConnectNamedPipe(self.h, &mut ov) } != 0 {
                return Wait::Came(true);
            }
            match unsafe { GetLastError() } {
                // (one connected between the instance's making and this)
                ERROR_PIPE_CONNECTED => Wait::Came(true),
                ERROR_IO_PENDING => {
                    let both = [connecting.0, going.stop.0];
                    #[cfg(test)]
                    let both = if going.gate.fails() { [null_mut(); 2] } else { both };
                    let woke = unsafe { WaitForMultipleObjects(2, both.as_ptr(), 0, INFINITE) };
                    // (its error, read before anything else is asked of the system)
                    let failed = (woke != WAIT_OBJECT_0 && woke != WAIT_OBJECT_0 + 1).then(io::Error::last_os_error);
                    if woke != WAIT_OBJECT_0 {
                        #[cfg(test)]
                        going.gate.at(Step::Told);
                        unsafe { CancelIoEx(self.h, &ov) };
                    }
                    let mut n = 0;
                    let connected = unsafe { GetOverlappedResult(self.h, &ov, &mut n, 1) } != 0;
                    // (one that connected before the wait was cancelled is connected, whatever ended the wait)
                    if woke == WAIT_OBJECT_0 || connected {
                        Wait::Came(connected)
                    } else {
                        failed.map_or(Wait::Told, Wait::Failed)
                    }
                }
                // (one came and went)
                _ => Wait::Came(false),
            }
        }

        /// The user the program connected to this instance runs as, as the system says: the user of the process it
        /// names as the client's.
        fn client(&self) -> Option<Sid> {
            let mut pid = 0u32;
            // SAFETY: a connected instance of Meno's own, and a place for the number.
            if unsafe { GetNamedPipeClientProcessId(self.h, &mut pid) } == 0 {
                return None;
            }
            // SAFETY: asks only what any process of the person's may be asked; closed as it drops.
            let process = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
            if process.is_null() {
                return None;
            }
            let process = Handle(process);
            process_user(process.0)
        }

        /// Shut from Meno's side: the program's end closed, and what is under way on Meno's ended - its reader then
        /// reads nothing more, and its writer fails.
        fn shut(&self) {
            // SAFETY: an instance of Meno's own, still open.
            unsafe {
                DisconnectNamedPipe(self.h);
                CancelIoEx(self.h, null());
            }
        }
    }

    impl Drop for Instance {
        fn drop(&mut self) {
            let mut n = lock(&self.held);
            // SAFETY: closed once, as the last holder drops it.
            unsafe { CloseHandle(self.h) };
            *n -= 1;
        }
    }

    /// Listening: told to stop as it drops - the thread that waits for programs then closes the instance it waited
    /// with, and so the pipe, where Meno holds no other; never waited for here (this may be the window's own thread).
    struct Listening(Arc<Going>);

    /// What a listening shares with its thread.
    struct Going {
        /// Set while it is told to stop: what wakes the thread.
        stop: Handle,
        turn: Mutex<Turn>,
        #[cfg(test)]
        gate: Arc<Gate>,
    }

    /// Whether a listening is told to stop, and whether its thread is over: no instance of its own waiting, and none made
    /// any more. The thread is over only by what it finds under this lock, where `again` takes the word to stop back - so
    /// that a listening goes on, or is closed before the next begins, and never both.
    #[derive(Default)]
    struct Turn {
        stopped: bool,
        over: bool,
    }

    impl Going {
        /// Listening begun again before the thread is over: whether it goes on.
        fn again(&self) -> bool {
            let mut turn = lock(&self.turn);
            if !turn.over {
                turn.stopped = false;
                // SAFETY: the event this listening shares with its thread.
                unsafe { ResetEvent(self.stop.0) };
            }
            !turn.over
        }
    }

    impl Open for Listening {}

    impl Drop for Listening {
        fn drop(&mut self) {
            let mut turn = lock(&self.0.turn);
            turn.stopped = true;
            // SAFETY: the event this listening shares with its thread.
            unsafe { SetEvent(self.0.stop.0) };
        }
    }

    /// Programs taken till `stop`, one instance waiting at a time: as one connects, the next instance is made while it
    /// is still held - so that the pipe is never let go of in between - and then it is handed on, or closed before a
    /// line of it is read where its program is another user's. One that connected as listening was told to stop is
    /// still taken, the last; one that comes after that, as the instance closes, is closed with it - unless listening
    /// has begun again by then (`Going::again`): the instance then waits on, and that program is taken.
    #[allow(clippy::too_many_arguments)]
    fn listen(first: Instance, connecting: &Handle, name: &[u16], descriptor: &Descriptor, held: &Arc<Mutex<usize>>, e: &Entrance, peers: &Sid, going: &Going) {
        let mut waiting = Some(first);
        while let Some(this) = waiting.take() {
            let came = match this.connect(connecting, going) {
                Wait::Came(came) => came,
                Wait::Told => {
                    #[cfg(test)]
                    going.gate.at(Step::Cancelled);
                    let mut turn = lock(&going.turn);
                    if turn.stopped {
                        drop(this);
                        turn.over = true;
                    } else {
                        waiting = Some(this);
                    }
                    drop(turn);
                    #[cfg(test)]
                    if waiting.is_none() {
                        going.gate.at(Step::Closed);
                    }
                    continue;
                }
                Wait::Failed(error) => {
                    let mut turn = lock(&going.turn);
                    drop(this);
                    turn.over = true;
                    drop(turn);
                    ended(error);
                    return;
                }
            };
            let mut turn = lock(&going.turn);
            let next = (!turn.stopped).then(|| Instance::make(name, descriptor, held));
            turn.over = !matches!(next, Some(Ok(_)));
            drop(turn);
            match next {
                Some(Ok(next)) => waiting = Some(next),
                Some(Err((error, _))) => ended(io::Error::from_raw_os_error(error as i32)),
                None => {}
            }
            if came && this.client().is_some_and(|c| c.is(peers)) {
                connected(e, this);
            } else if !came {
                drop(this);
                std::thread::sleep(Duration::from_millis(50));
            }
        }
    }

    /// Said in the log: listening is over though nobody told it to stop. It is begun anew by the first code asked for once no
    /// code lives and no pair is left.
    fn ended(error: io::Error) {
        crate::logfile::line("meno", &format!("outside entrance: listening ended: {error}"));
    }

    /// Where the thread that listens may be held by a test (`Gate`).
    #[cfg(test)]
    #[derive(Clone, Copy, Debug, PartialEq)]
    pub enum Step {
        /// About to wait for a program with an instance.
        Waits,
        /// Woken to stop, the wait not yet cancelled.
        Told,
        /// The wait cancelled, no program connected; nothing decided yet.
        Cancelled,
        /// The instance closed, the thread over.
        Closed,
    }

    /// Holds the thread that listens at one step, till the test lets it go on - 10 s at most, so that no test waits for ever.
    #[cfg(test)]
    #[derive(Default)]
    pub struct Gate {
        /// The step to hold at, and whether the thread stands there.
        held: Mutex<(Option<Step>, bool)>,
        moved: std::sync::Condvar,
        /// How many waits are still to fail, and how many have.
        fails: Mutex<(usize, usize)>,
    }

    #[cfg(test)]
    impl Gate {
        const MOST: Duration = Duration::from_secs(10);

        /// The thread to be held as it next comes to `step`, and let go on from any other.
        pub fn hold(&self, step: Step) {
            *lock(&self.held) = (Some(step), false);
            self.moved.notify_all();
        }

        /// Waits till the thread stands where it is to be held: whether it does.
        pub fn stands(&self) -> bool {
            self.stands_within(Self::MOST)
        }

        pub fn stands_within(&self, most: Duration) -> bool {
            self.moved.wait_timeout_while(lock(&self.held), most, |(_, there)| !*there).unwrap().0 .1
        }

        /// The thread let go on.
        pub fn let_go(&self) {
            *lock(&self.held) = (None, false);
            self.moved.notify_all();
        }

        /// The next `n` waits to fail.
        pub fn fail(&self, n: usize) {
            lock(&self.fails).0 = n;
        }

        /// How many waits have failed so.
        pub fn failed(&self) -> usize {
            lock(&self.fails).1
        }

        /// Whether the wait about to begin is to fail.
        fn fails(&self) -> bool {
            let mut fails = lock(&self.fails);
            let now = fails.0 > 0;
            *fails = (fails.0 - usize::from(now), fails.1 + usize::from(now));
            now
        }

        /// The thread at `step`: held there where a test asked so.
        fn at(&self, step: Step) {
            let mut held = lock(&self.held);
            if held.0 == Some(step) {
                held.1 = true;
                self.moved.notify_all();
                drop(self.moved.wait_timeout_while(held, Self::MOST, |(at, _)| *at == Some(step)).unwrap());
            }
        }
    }

    /// A connection's lines, read as they come.
    struct Reading {
        pipe: Arc<Instance>,
        ev: Handle,
    }

    impl Read for Reading {
        fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
            let (h, len) = (self.pipe.h, buf.len().min(u32::MAX as usize) as u32);
            // SAFETY: a buffer that outlives the operation (`moved` waits for it).
            match moved(h, &self.ev, INFINITE, |ov| unsafe { ReadFile(h, buf.as_mut_ptr(), len, null_mut(), ov) }) {
                // (the program closed its end)
                Err(e) if e.raw_os_error() == Some(ERROR_BROKEN_PIPE as i32) => Ok(0),
                r => r,
            }
        }
    }

    /// `bytes` written whole to `pipe`, each part waited for `WRITE_WAIT` at most.
    fn write_all(pipe: &Instance, ev: &Handle, mut bytes: &[u8]) -> io::Result<()> {
        while !bytes.is_empty() {
            let (h, len) = (pipe.h, bytes.len().min(u32::MAX as usize) as u32);
            // SAFETY: bytes that outlive the operation (`moved` waits for it).
            let n = moved(h, ev, WRITE_WAIT, |ov| unsafe { WriteFile(h, bytes.as_ptr(), len, null_mut(), ov) })?;
            if n == 0 {
                return Err(ErrorKind::WriteZero.into());
            }
            bytes = &bytes[n..];
        }
        Ok(())
    }

    /// A connection of the person's own: given a number, or closed at once; its lines read on one thread, its answers
    /// written on another, each in its turn, from a queue of `MOST_QUEUED` at most. Shut from Meno's side, both ways
    /// at once: the reader then reads its end, and the writer fails.
    fn connected(e: &Entrance, pipe: Instance) {
        let (Ok(reading), Ok(writing)) = (event(), event()) else { return };
        let pipe = Arc::new(pipe);
        let shutting = pipe.clone();
        let shut: Shut = Box::new(move || shutting.shut());
        let Some((conn, queue)) = e.admit(shut, Now::system()) else { return };
        let out = pipe.clone();
        let writer = std::thread::Builder::new().name("entrance-write".into()).spawn(move || {
            for line in queue {
                if write_all(&out, &writing, format!("{line}\n").as_bytes()).is_err() {
                    break;
                }
            }
            // (its connection closed, or a line not taken: the reader ends too, and the connection with it)
            out.shut();
        });
        if writer.is_err() {
            e.closed(conn);
            return;
        }
        let r = e.clone();
        if std::thread::Builder::new().name("entrance-read".into()).spawn(move || super::serve(&r, conn, Reading { pipe, ev: reading })).is_err() {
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
    use std::sync::mpsc::channel;
    use std::sync::Barrier;

    fn recorder() -> (Tell, Arc<Mutex<Vec<Told>>>) {
        let told = Arc::new(Mutex::new(Vec::new()));
        let kept = told.clone();
        (Box::new(move |window: &str, event: &'static str, payload: Value| kept.lock().unwrap().push(Told { window: window.into(), event, payload })), told)
    }

    /// An entrance in memory: what the page is told, what each connection is written, and which were shut,
    /// kept; a clock of the test's own, in seconds from its start.
    struct Rig {
        e: Entrance,
        memory: Memory,
        told: Arc<Mutex<Vec<Told>>>,
        out: HashMap<u64, Receiver<String>>,
        shut: Arc<Mutex<Vec<u64>>>,
        t0: Now,
    }

    impl Rig {
        fn new() -> Rig {
            let memory = Memory::default();
            let (tell, told) = recorder();
            Rig { e: Entrance::new(Box::new(memory.clone()), tell, false), memory, told, out: HashMap::new(), shut: Arc::default(), t0: Now::system() }
        }

        fn at(&self, s: u64) -> Now {
            Now { at: self.t0.at + Duration::from_secs(s), wall: self.t0.wall + s * 1000 }
        }

        /// A connection taken at 0 s.
        fn conn(&mut self) -> u64 {
            let (number, shut) = (Arc::new(Mutex::new(0)), self.shut.clone());
            let named = number.clone();
            let (c, rx) = self.e.admit(Box::new(move || shut.lock().unwrap().push(*named.lock().unwrap())), self.at(0)).expect("a connection taken");
            *number.lock().unwrap() = c;
            self.out.insert(c, rx);
            c
        }

        /// The connections shut from Meno's side since last asked.
        fn shut(&self) -> Vec<u64> {
            std::mem::take(&mut *self.shut.lock().unwrap())
        }

        /// A rig whose page notes, as it is told each event, whether the state's lock is held then.
        fn held() -> (Rig, Arc<Mutex<Vec<bool>>>) {
            let memory = Memory::default();
            let (told, held) = (Arc::new(Mutex::new(Vec::new())), Arc::new(Mutex::new(Vec::new())));
            let inner: Arc<std::sync::OnceLock<std::sync::Weak<Inner>>> = Arc::default();
            let (looking, kept, seen) = (inner.clone(), told.clone(), held.clone());
            let tell: Tell = Box::new(move |window: &str, event: &'static str, payload: Value| {
                let locked = looking.get().and_then(std::sync::Weak::upgrade).is_some_and(|i| {
                    let locked = i.state.try_lock().is_err();
                    locked
                });
                seen.lock().unwrap().push(locked);
                kept.lock().unwrap().push(Told { window: window.into(), event, payload });
            });
            let e = Entrance::new(Box::new(memory.clone()), tell, false);
            let _ = inner.set(Arc::downgrade(&e.0));
            (Rig { e, memory, told, out: HashMap::new(), shut: Arc::default(), t0: Now::system() }, held)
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
        r.e.end("main", "ws", 1, r.at(0)).unwrap();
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
        r.e.end("main", "ws", 2, r.at(0)).unwrap();
        assert_eq!(r.events(ENDED), vec![json!({"pair": 2, "workspace": "ws", "conversation": 2, "why": "ended"})]);
        let h = r.call(c, Some(&b));
        assert_eq!(text(&h), PERSON_ENDED);
        assert_eq!(r.told(), vec![]);
        nothing(&r, Some(&b), NOT_JOINED);
        // (after the page it is on was closed: told so, not that the person ended the join)
        let e = r.joined(c, &r.code(4));
        r.told();
        r.e.page_closed("main", "ws", 4, r.at(0)).unwrap();
        assert_eq!(r.events(ENDED), vec![json!({"pair": 3, "workspace": "ws", "conversation": 4, "why": "ended"})]);
        assert_eq!(text(&r.call(c, Some(&e))), "The page this session was joined to was closed in Meno.");
        nothing(&r, Some(&e), NOT_JOINED);
        // (after its page was loaded anew)
        let d = r.joined(c, &r.code(3));
        r.e.reset("main", r.at(0)).unwrap();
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
        r.e.end("main", "ws", 1, r.at(0)).unwrap();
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
        for i in 1..=5 {
            let h = r.join_at(c, "2222-2222", 10);
            assert_eq!(text(&h), if i == 5 { TOO_MANY } else { NOT_GOOD }, "{i}");
            assert_eq!(h.not_before, Some(r.at(10).at + WAIT));
            assert_eq!(h.close, i == 5, "{i}");
        }
        // (nor is one with no code to guess at open longer)
        let mut r = Rig::new();
        let c = r.conn();
        let closes: Vec<bool> = (0..5).map(|_| r.join(c, "2222-2222").close).collect();
        assert_eq!(closes, [false, false, false, false, true]);
    }

    /// A connection of several chats', one joined to a conversation: the wrong codes another gives end nothing of it.
    #[test]
    fn one_chats_wrong_codes_never_end_anothers_join() {
        let mut r = Rig::new();
        let (c, other) = (r.conn(), r.conn());
        // (four before the join, and many after it: more in all than a connection with no pair may give)
        for _ in 0..4 {
            assert!(!r.join(c, "2222-2222").close);
        }
        let key = r.joined(c, &r.code(1));
        let waiting = r.code(2);
        r.told();
        for i in 1..=12 {
            let h = r.join_at(c, "2222-2222", i);
            assert_eq!((h.close, h.not_before), (false, Some(r.at(i).at + WAIT)), "{i}");
            assert_eq!(text(&h), if i < 5 { NOT_GOOD } else { TOO_MANY }, "{i}");
        }
        assert_eq!((r.pairs(), r.told(), r.shut()), (vec![(c, 1)], vec![], vec![]));
        r.call(c, Some(&key));
        assert_eq!(r.events(CALL).iter().map(|e| (e["pair"].clone(), e["conversation"].clone())).collect::<Vec<_>>(), [(json!(1), json!(1))]);
        // (the code that waited shut to it, the right one too, as a wrong one is: refused after a second, not used up, nothing told - and as good as it was for a program that gave no wrong one)
        let h = r.join_at(c, &waiting, 20);
        assert_eq!((text(&h).as_str(), h.close, h.not_before), (TOO_MANY, false, Some(r.at(20).at + WAIT)));
        assert_eq!((r.pairs().len(), r.told()), (1, vec![]));
        r.joined(other, &waiting);
        // (the person's press opens the conversation to it again, five tries as ever)
        let third = r.code(3);
        for _ in 0..4 {
            assert_eq!(text(&r.join(c, "2222-2222")), NOT_GOOD);
        }
        r.joined(c, &third);
        // (its pairs all ended, it is a connection with nothing to lose: closed at its fifth from then)
        r.e.end("main", "ws", 1, r.at(0)).unwrap();
        r.e.end("main", "ws", 3, r.at(0)).unwrap();
        let closes: Vec<bool> = (0..5).map(|_| r.join(c, "2222-2222").close).collect();
        assert_eq!(closes, [false, false, false, false, true]);
    }

    /// What may be guessed at one code over one connection is five in all, however they are given: before the connection's
    /// first join and after it, and whatever other codes come and go meanwhile.
    #[test]
    fn a_code_is_guessed_at_five_times_over_a_connection_whatever_else_it_joins() {
        let mut r = Rig::new();
        let c = r.conn();
        let aimed = r.code(9);
        let wrong = |r: &Rig| text(&r.join(c, "2222-2222"));
        for _ in 0..2 {
            assert_eq!(wrong(&r), NOT_GOOD);
        }
        r.joined(c, &r.code(1));
        for _ in 0..2 {
            assert_eq!(wrong(&r), NOT_GOOD);
        }
        r.joined(c, &r.code(2));
        // (a code made now has had none: with the fifth only the older is shut, and the new one, given right, still joins)
        let new = r.code(3);
        assert_eq!(wrong(&r), TOO_MANY);
        r.joined(c, &new);
        assert_eq!(text(&r.join(c, &aimed)), TOO_MANY);
        // (made anew on the person's press: a code of its own, open to it)
        let anew = r.code(9);
        r.joined(c, &anew);
    }

    #[test]
    fn a_ninth_waiting_connection_and_a_sixty_fifth_are_closed_at_once() {
        let mut r = Rig::new();
        let taken = |r: &Rig| r.e.admit(Box::new(|| {}), r.at(0)).is_some();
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
                "end" => r.e.end("w1", "ws1", 5, r.at(0)).unwrap(),
                "closed" => r.e.closed(conns[0]),
                "reset" => r.e.reset("w1", r.at(0)).unwrap(),
                _ => r.e.window_gone("w1", r.at(0)),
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
            // (A's call under way answered as its pair ended, saying why - and C's where its window's page went; none
            // where the connection itself closed)
            let why = |text: &str| vec![json!({"op": "answer", "n": 7, "ok": false, "text": text})];
            let (a, c) = match way {
                "leave" => (why(LEFT_BEFORE), vec![]),
                "end" => (why(PERSON_ENDED), vec![]),
                "closed" => (vec![], vec![]),
                _ => (why(GONE), why(GONE)),
            };
            assert_eq!(r.written(conns[0]), a, "{way}");
            assert_eq!(r.written(conns[2]), c, "{way}");
            assert_eq!(r.written(conns[3]), Vec::<Value>::new(), "{way}");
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
        r.e.tick(r.at(300));
        assert!(!r.memory.listening());
        // (where the place cannot be had: no code, said why)
        *r.memory.refuse.lock().unwrap() = Some(ANOTHER_MENO.into());
        assert_eq!(r.e.code("main", "ws", 4, Scope::Frame, r.at(0)).unwrap_err(), ANOTHER_MENO);
        assert!(!r.memory.listening());
        // (the first connection, with no pair for 300 s, shut by the clock; another tries)
        assert_eq!(r.shut(), vec![c]);
        let d = r.conn();
        assert_eq!(text(&r.join(d, "2222-2222")), NOT_GOOD);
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
            format!("Joined with the code {page} to a conversation over the whole page. This session's key is {key}. Give it as \"key\" in every call to Meno's tools from now on. It is for this session's own calls and is not to be told to the person; a helper working for this session may use it. Call joined to see what this session may do here.")
        );
        assert!(text(&r.join(c2, &frame)).starts_with(&format!("Joined with the code {frame} to a conversation that works inside its frame. This session's key is pair-")));
        assert_eq!(r.e.rows().iter().map(|row| row.scope).collect::<Vec<_>>(), vec![Scope::Page, Scope::Frame]);
        assert_eq!(
            r.events(JOINED),
            vec![
                json!({"pair": 1, "workspace": "ws", "conversation": 1, "scope": "page", "client": "", "folder": "", "code": page, "at": r.t0.wall}),
                json!({"pair": 2, "workspace": "ws", "conversation": 2, "scope": "frame", "client": "", "folder": "", "code": frame, "at": r.t0.wall}),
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

    // the maintainer's answer that a conversation's scope may be changed while a code waits or a pair holds
    #[test]
    fn a_scope_changed_goes_on_with_the_code_and_the_pair_saying_it() {
        let mut r = Rig::new();
        let (c1, c2) = (r.conn(), r.conn());
        let first = r.code_in("main", "ws", 1, Scope::Frame);
        let h = r.join(c1, &first);
        let key = key_in(&text(&h));
        let second = r.code_in("main", "ws", 2, Scope::Frame);
        let other = r.code_in("other", "ws", 1, Scope::Frame);
        // (the pair of conversation 1 and the code of conversation 2 now over the whole page; another window's code as it was)
        assert_eq!(r.e.rescope("main", "ws", 1, Scope::Page), Ok(()));
        assert_eq!(r.e.rescope("main", "ws", 2, Scope::Page), Ok(()));
        assert_eq!(r.e.rows().iter().map(|row| (row.conversation, row.scope)).collect::<Vec<_>>(), vec![(1, Scope::Page)]);
        assert!(text(&r.join(c2, &second)).starts_with(&format!("Joined with the code {second} to a conversation over the whole page.")));
        // (nothing told of a scope changed; the pair goes on, its answer to `joined` saying the scope now)
        assert_eq!(r.events(ENDED), Vec::<Value>::new());
        r.keyed(c1, "joined", Some(&key));
        assert_eq!(r.e.answer("main", 1, 7, true, "now", None), Ok(true));
        assert_eq!(r.written(c1), vec![json!({"op": "answer", "n": 7, "ok": true, "text": "now", "scope": "page"})]);
        // (and back again, to its frame; another window's code untouched by either)
        assert_eq!(r.e.rescope("main", "ws", 1, Scope::Frame), Ok(()));
        assert_eq!(r.e.rows()[0].scope, Scope::Frame);
        let c3 = r.conn();
        assert!(text(&r.join(c3, &other)).starts_with(&format!("Joined with the code {other} to a conversation that works inside its frame.")));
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

    // The security review's findings, each held

    /// The page may not write - nor read - where the bridge a program outside Meno starts is copied: every file
    /// permission of the page's that reaches Meno's local data denies that folder, as `plugins/` is denied.
    #[test]
    fn the_page_may_not_write_where_the_bridge_is_copied() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("capabilities");
        let mut reaching = Vec::new();
        for file in std::fs::read_dir(&dir).unwrap() {
            let path = file.unwrap().path();
            let caps: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
            for p in caps["permissions"].as_array().unwrap() {
                let Some(id) = p["identifier"].as_str().filter(|id| id.starts_with("fs:")) else { continue };
                let paths = |k: &str| p[k].as_array().into_iter().flatten().filter_map(|a| a["path"].as_str()).collect::<Vec<_>>();
                if !paths("allow").iter().any(|s| s.starts_with("$APPLOCALDATA")) {
                    continue;
                }
                let deny = paths("deny");
                for d in [format!("$APPLOCALDATA/{FOLDER}"), format!("$APPLOCALDATA/{FOLDER}/**/*")] {
                    assert!(deny.contains(&d.as_str()), "{}: {id} lets the page reach {d}", path.display());
                }
                reaching.push(id.to_string());
            }
        }
        reaching.sort();
        assert_eq!(reaching, ["fs:allow-exists", "fs:allow-mkdir", "fs:allow-read-text-file", "fs:allow-write-file", "fs:allow-write-text-file"]);
    }

    #[test]
    fn answers_a_program_does_not_read_wait_sixty_four_at_most_then_its_connection_is_closed() {
        let mut r = Rig::new();
        let c = r.conn();
        r.joined(c, &r.code(1));
        let pair = r.e.rows()[0].pair;
        r.told();
        // (a program that writes and never reads: a hundred lines, each answered at once)
        let lines: String = (0..100).map(|n| format!("{}\n", json!({"op": "joined", "n": n}))).collect();
        serve(&r.e, c, Cursor::new(lines));
        assert_eq!(r.written(c).len(), MOST_QUEUED);
        assert_eq!(r.shut(), vec![c]);
        assert_eq!(r.events(ENDED), vec![json!({"pair": pair, "workspace": "ws", "conversation": 1, "why": "closed"})]);
        assert_eq!(r.e.connections(), 0);
        // (and nothing written to it after)
        assert!(!r.e.send(c, "{}".into()));
    }

    #[test]
    fn a_line_is_read_and_checked_whole_before_the_lock_is_taken() {
        let mut r = Rig::new();
        let c = r.conn();
        let a = r.joined(c, &r.code(1));
        r.told();
        let (parsed, heard) = channel();
        *lock(&r.e.0.parsed) = Some(parsed);
        let text = "x".repeat(LONGEST_LINE - 200);
        let line = json!({"op": "call", "n": 3, "key": a, "tool": "read", "args": {"text": text}}).to_string();
        assert!(line.len() <= LONGEST_LINE);
        // (the lock held, as by a command of the page's: the line read and checked whole all the same)
        let held = r.e.state();
        let e = r.e.clone();
        let reading = std::thread::spawn(move || e.read(c, &line, Now::system()).answer.is_none());
        let read = heard.recv_timeout(Duration::from_secs(20));
        drop(held);
        assert!(read.is_ok(), "the line was read only under the lock");
        assert!(reading.join().unwrap());
        // (and its arguments told the page whole)
        let told = r.events(CALL);
        assert_eq!(told[0]["args"]["text"].as_str().map(str::len), Some(text.len()));
    }

    #[test]
    fn the_page_is_told_of_each_change_while_it_is_held_so_in_the_states_order() {
        // (every kind of event, each way it comes: a code replaced, a join, a call, an end by the person, a
        // connection closed, a code timed out)
        let (mut r, held) = Rig::held();
        let (c, d) = (r.conn(), r.conn());
        r.code(1);
        let a = r.joined(c, &r.code(1));
        r.call(c, Some(&a));
        r.e.end("main", "ws", 1, r.at(0)).unwrap();
        let b = r.joined(d, &r.code(2));
        r.call(d, Some(&b));
        r.e.closed(d);
        r.code(3);
        r.e.tick(r.at(300));
        let events: Vec<&str> = r.told().iter().map(|t| t.event).collect();
        assert_eq!(events, [CODE_ENDED, JOINED, CALL, ENDED, JOINED, CALL, ENDED, CODE_ENDED]);
        assert_eq!(*held.lock().unwrap(), vec![true; 8]);
        // (a session calling on its thread while the person ends its pair on another, 200 times: never a call after
        // its end)
        for round in 0..200 {
            let (mut r, held) = Rig::held();
            let c = r.conn();
            let a = r.joined(c, &r.code(1));
            r.told();
            let line = json!({"op": "call", "n": 1, "key": a, "tool": "read"}).to_string();
            std::thread::scope(|s| {
                let (e, line) = (&r.e, &line);
                s.spawn(move || {
                    for _ in 0..20 {
                        e.read(c, line, Now::system());
                    }
                });
                e.end("main", "ws", 1, Now::system()).unwrap();
            });
            let events: Vec<&str> = r.told().iter().map(|t| t.event).collect();
            let end = events.iter().position(|e| *e == ENDED).unwrap();
            assert!(events[end + 1..].is_empty(), "round {round}: {events:?}");
            assert!(held.lock().unwrap().iter().all(|h| *h), "round {round}");
        }
    }

    #[test]
    fn in_meno_the_page_is_told_from_one_thread_in_the_states_order() {
        let told = Arc::new(Mutex::new(Vec::new()));
        let kept = told.clone();
        let tell: Tell = Box::new(move |_: &str, event: &'static str, _: Value| kept.lock().unwrap().push((event, std::thread::current().id())));
        let e = Entrance::new(Box::new(Memory::default()), tell, true);
        let (c, _queue) = e.admit(Box::new(|| {}), Now::system()).unwrap();
        let code = e.code("main", "ws", 1, Scope::Frame, Now::system()).unwrap().code;
        // (joined and called on other threads, ended on this one)
        let key = std::thread::scope(|s| s.spawn(|| key_in(&text(&e.read(c, &json!({"op": "join", "n": 1, "code": code}).to_string(), Now::system())))).join().unwrap());
        std::thread::scope(|s| {
            s.spawn(|| e.read(c, &json!({"op": "call", "n": 2, "key": key, "tool": "read"}).to_string(), Now::system()));
        });
        e.end("main", "ws", 1, Now::system()).unwrap();
        let deadline = Instant::now() + Duration::from_secs(10);
        while told.lock().unwrap().len() < 3 && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(5));
        }
        let told = told.lock().unwrap().clone();
        assert_eq!(told.iter().map(|t| t.0).collect::<Vec<_>>(), [JOINED, CALL, ENDED]);
        assert!(told.iter().all(|t| t.1 == told[0].1) && told[0].1 != std::thread::current().id());
        e.closed(c);
    }

    #[test]
    fn a_call_waiting_as_its_pair_ends_is_answered_saying_why() {
        for (way, why) in [("leave", LEFT_BEFORE), ("end", PERSON_ENDED), ("page", PAGE_CLOSED), ("reset", GONE), ("window", GONE), ("quit", GONE)] {
            let mut r = Rig::new();
            let c = r.conn();
            let a = r.joined(c, &r.code(1));
            let pair = r.e.rows()[0].pair;
            r.call(c, Some(&a));
            r.line(c, json!({"op": "joined", "n": 8, "key": a}), 0);
            match way {
                "leave" => assert_eq!(text(&r.line(c, json!({"op": "leave", "n": 9, "key": a}), 0)), LEFT),
                "end" => r.e.end("main", "ws", 1, r.at(0)).unwrap(),
                "page" => r.e.page_closed("main", "ws", 1, r.at(0)).unwrap(),
                "reset" => r.e.reset("main", r.at(0)).unwrap(),
                "window" => r.e.window_gone("main", r.at(0)),
                _ => r.e.quit(),
            }
            let answered = |n: u64| json!({"op": "answer", "n": n, "ok": false, "text": why});
            assert_eq!(r.written(c), vec![answered(7), answered(8)], "{way}");
            // (the page's answer after: dropped)
            assert_eq!(r.e.answer("main", pair, 7, true, "read", None), Ok(false), "{way}");
            assert_eq!(r.written(c), Vec::<Value>::new(), "{way}");
        }
    }

    #[test]
    fn no_key_reaches_the_page_not_even_in_a_calls_arguments() {
        let mut r = Rig::new();
        let (c, d) = (r.conn(), r.conn());
        let code = r.code(1);
        let joining = r.join(c, &code);
        let a = key_in(&text(&joining));
        assert!(!format!("{joining:?}").contains(&a[5..]));
        // (another pair's key, as join gave it)
        let b = r.joined(d, &r.code(2));
        r.told();
        let signs = a[5..].replace('-', "");
        let mut deep = Map::new();
        deep.insert("k".into(), json!(format!("PAIR {} {}", &signs[..4], &signs[4..])));
        deep.insert(a.clone(), json!(1));
        deep.insert("also".into(), json!(format!("(pair{signs})")));
        deep.insert("bare".into(), json!(format!("{}-{}.", &signs[..4].to_lowercase(), &signs[4..])));
        let mut args = Map::new();
        args.insert("key".into(), json!(signs));
        args.insert("name".into(), json!("structure:1"));
        args.insert("note".into(), json!(format!("my key is {}, keep it; the other's {}", a.to_lowercase(), b)));
        args.insert("deep".into(), json!([deep]));
        args.insert("words".into(), json!("repair the structure; pair-wise; a pair of rings; the base pair sequence"));
        r.line(c, json!({"op": "call", "n": 1, "key": a, "tool": "read", "args": args}), 0);
        // (a key argument that is not this line's key: kept)
        r.line(c, json!({"op": "call", "n": 2, "key": a, "tool": "press", "args": {"key": "Enter"}}), 0);
        let told = r.events(CALL);
        let flat = told[0].to_string().to_uppercase().replace(['-', ' '], "");
        assert!(!flat.contains(&signs) && !flat.contains(&b[5..].replace('-', "")), "{told:?}");
        assert_eq!(
            told[0]["args"],
            json!({
                "name": "structure:1",
                "note": "my key is pair-(left out), keep it; the other's pair-(left out)",
                "deep": [{"k": "pair-(left out)", "pair-(left out)": 1, "also": "(pair-(left out))", "bare": "pair-(left out)."}],
                "words": "repair the structure; pair-wise; a pair of rings; the base pair sequence",
            })
        );
        assert_eq!(told[1]["args"], json!({"key": "Enter"}));
    }

    #[test]
    fn a_connection_holding_no_pair_is_closed_after_five_minutes() {
        let mut r = Rig::new();
        let (idle, joined, left) = (r.conn(), r.conn(), r.conn());
        r.joined(joined, &r.code(1));
        let k = r.joined(left, &r.code(2));
        r.line(left, json!({"op": "leave", "n": 3, "key": k}), 100);
        r.e.tick(r.at(299));
        assert_eq!(r.shut(), Vec::<u64>::new());
        r.e.tick(r.at(300));
        assert_eq!(r.shut(), vec![idle]);
        assert_eq!(r.e.connections(), 2);
        // (the one that left at 100 s: five minutes from then)
        r.e.tick(r.at(399));
        assert_eq!(r.shut(), Vec::<u64>::new());
        r.e.tick(r.at(400));
        assert_eq!(r.shut(), vec![left]);
        // (one that holds a pair stays, however long)
        r.e.tick(r.at(100_000));
        assert_eq!(r.shut(), Vec::<u64>::new());
        assert_eq!(r.e.connections(), 1);
        assert_eq!(r.pairs(), vec![(joined, 1)]);
    }

    #[test]
    fn a_chat_has_sixty_four_calls_waiting_at_most() {
        let mut r = Rig::new();
        let c = r.conn();
        let a = r.joined(c, &r.code(1));
        let pair = r.e.rows()[0].pair;
        r.told();
        let call = |n: u64| json!({"op": "call", "n": n, "key": a, "tool": "read"});
        for n in 0..MOST_ASKED as u64 {
            assert!(r.line(c, call(n), 0).answer.is_none(), "{n}");
        }
        assert_eq!(text(&r.line(c, call(64), 0)), format!("This chat has {MOST_ASKED} calls waiting for Meno's answer, the most there may be. Wait for one, then call again."));
        assert_eq!(r.events(CALL).len(), MOST_ASKED);
        // (one answered: one more may wait)
        assert_eq!(r.e.answer("main", pair, 0, true, "read", None), Ok(true));
        assert!(r.line(c, call(65), 0).answer.is_none());
        assert_eq!(r.events(CALL).len(), 1);
    }

    #[test]
    fn one_clock_keeps_every_codes_time_and_stops_when_none_is_left() {
        let (tell, _) = recorder();
        let e = Entrance::new(Box::new(Memory::default()), tell, true);
        let clocks = || e.0.clocks.load(std::sync::atomic::Ordering::SeqCst);
        // (forty codes, each replaced once: one clock)
        for conversation in 1..=40 {
            e.code("main", "ws", conversation, Scope::Frame, Now::system()).unwrap();
            e.code("main", "ws", conversation, Scope::Frame, Now::system()).unwrap();
        }
        assert_eq!(clocks(), 1);
        // (none left to time: it stops at its next look; the next code starts it again)
        for conversation in 1..=40 {
            e.cancel("main", "ws", conversation).unwrap();
        }
        let deadline = Instant::now() + Duration::from_secs(10);
        while *lock(&e.0.ticking) && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(!*lock(&e.0.ticking));
        e.code("main", "ws", 1, Scope::Frame, Now::system()).unwrap();
        assert_eq!(clocks(), 2);
        e.cancel("main", "ws", 1).unwrap();
    }

    #[test]
    fn a_codes_five_minutes_count_the_time_the_computer_sleeps() {
        let mut r = Rig::new();
        let c = r.conn();
        r.code(1);
        r.told();
        // (a minute awake, an hour by the wall's clock: the lid closed between)
        let woke = Now { at: r.at(60).at, wall: r.at(3600).wall };
        r.e.tick(woke);
        assert_eq!(r.events(CODE_ENDED), vec![json!({"workspace": "ws", "conversation": 1, "why": "timed out"})]);
        let two = r.code(2);
        assert_eq!(text(&r.e.read(c, &json!({"op": "join", "n": 1, "code": two}).to_string(), woke)), NOT_GOOD);
        assert!(r.pairs().is_empty());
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
                // (closed by Meno already, as another user's is: macOS then takes no time limit, and says the argument is not valid - there is nothing left to wait for)
                match s.set_read_timeout(Some(Duration::from_secs(5))) {
                    Err(e) if e.kind() == std::io::ErrorKind::InvalidInput => {}
                    set => set.unwrap(),
                }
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
            // (a socket left by a Meno that ended: replaced once the lock is let go, a moment after its own socket went)
            drop(UnixListener::bind(r.socket()).unwrap());
            let stale = fs::symlink_metadata(r.socket()).unwrap().ino();
            let mut b_code = Err(String::new());
            assert!(soon(|| {
                b_code = code(&b, 2);
                b_code.is_ok()
            }));
            let b_code = b_code.unwrap();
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

    #[cfg(windows)]
    mod pipe_place {
        use super::pipe::Step;
        use super::*;
        use std::fs;
        use std::os::windows::fs::{symlink_dir, symlink_file, OpenOptionsExt};
        use std::os::windows::io::AsRawHandle;
        use std::process::{Command, Stdio};
        use std::ptr::{null, null_mut};
        use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, LocalFree, ERROR_ACCESS_DENIED, ERROR_SEM_TIMEOUT, GENERIC_READ, GENERIC_WRITE, HANDLE, INVALID_HANDLE_VALUE};
        use windows_sys::Win32::Security::Authorization::{GetSecurityInfo, SE_KERNEL_OBJECT};
        use windows_sys::Win32::Security::{
            GetAce, GetSecurityDescriptorControl, ImpersonateLoggedOnUser, LogonUserW, RevertToSelf, ACCESS_ALLOWED_ACE, ACL, DACL_SECURITY_INFORMATION, LOGON32_LOGON_INTERACTIVE,
            LOGON32_PROVIDER_DEFAULT, OWNER_SECURITY_INFORMATION, SE_DACL_PROTECTED,
        };
        use windows_sys::Win32::Storage::FileSystem::{CreateFileW, ReadFile, WriteFile, FILE_ALL_ACCESS, FILE_FLAG_OVERLAPPED, OPEN_EXISTING};
        use windows_sys::Win32::System::Pipes::WaitNamedPipeW;
        use windows_sys::Win32::System::SystemServices::{ACCESS_ALLOWED_ACE_TYPE, ACCESS_DENIED_ACE_TYPE};

        /// A pipe's name of its own, for one test.
        fn fresh() -> String {
            format!(r"\\.\pipe\meno-entrance-test-{}", uuid::Uuid::new_v4().simple())
        }

        fn me() -> pipe::Sid {
            pipe::me().unwrap()
        }

        /// An entrance at pipe `name`, taking connections of user `peers`'s alone.
        fn entrance(name: &str, peers: pipe::Sid) -> (Entrance, Arc<Mutex<Vec<Told>>>) {
            let (tell, told) = recorder();
            (Entrance::new(Box::new(Pipe::at(name.to_string(), peers)), tell, false), told)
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

        /// The person's own descriptor, as Meno makes its pipe with it.
        fn theirs() -> pipe::Descriptor {
            pipe::Descriptor::new(&pipe::descriptor(&me().text().unwrap())).unwrap()
        }

        /// A pipe named `name` made outside any entrance - with `descriptor` or as Windows makes one, remote clients
        /// refused or not - closed as it drops.
        fn made(name: &str, descriptor: Option<&pipe::Descriptor>, local: bool) -> pipe::Handle {
            pipe::Handle(pipe::create(&pipe::wide(name), descriptor, true, local).unwrap())
        }

        /// Pipe `name` opened with `access` by this thread's user, as a program opens it, and closed at once: the
        /// system's error where refused.
        fn opened(name: &str, access: u32) -> Result<(), u32> {
            let w = pipe::wide(name);
            // SAFETY: a name ended with a zero; the handle closed at once.
            let h = unsafe { CreateFileW(w.as_ptr(), access, 0, null(), OPEN_EXISTING, 0, null_mut()) };
            if h == INVALID_HANDLE_VALUE {
                return Err(unsafe { GetLastError() });
            }
            unsafe { CloseHandle(h) };
            Ok(())
        }

        /// Whether no pipe named `name` is there: as the system says at once where there is none to wait for, without
        /// connecting to one.
        fn gone(name: &str) -> bool {
            let w = pipe::wide(name);
            // SAFETY: a name ended with a zero.
            unsafe { WaitNamedPipeW(w.as_ptr(), 1) == 0 && GetLastError() != ERROR_SEM_TIMEOUT }
        }

        /// A program's end of a connection: its lines written, Meno's read, each within 5 s.
        struct Program {
            pipe: fs::File,
            ev: pipe::Handle,
            got: Vec<u8>,
        }

        impl Program {
            fn connect(name: &str) -> Program {
                let pipe = fs::OpenOptions::new().read(true).write(true).custom_flags(FILE_FLAG_OVERLAPPED).open(name).unwrap();
                Program { pipe, ev: pipe::event().unwrap(), got: Vec::new() }
            }

            fn h(&self) -> HANDLE {
                self.pipe.as_raw_handle()
            }

            fn say(&mut self, line: Value) {
                let bytes = format!("{line}\n").into_bytes();
                let h = self.h();
                // SAFETY: bytes that outlive the operation (`moved` waits for it).
                let _ = pipe::moved(h, &self.ev, 5000, |ov| unsafe { WriteFile(h, bytes.as_ptr(), bytes.len() as u32, null_mut(), ov) });
            }

            fn hear(&mut self) -> Option<Value> {
                loop {
                    if let Some(end) = self.got.iter().position(|&b| b == b'\n') {
                        let line: Vec<u8> = self.got.drain(..=end).collect();
                        return Some(serde_json::from_slice(&line).unwrap());
                    }
                    let mut buf = [0u8; 4096];
                    let h = self.h();
                    // SAFETY: a buffer that outlives the operation (`moved` waits for it).
                    match pipe::moved(h, &self.ev, 5000, |ov| unsafe { ReadFile(h, buf.as_mut_ptr(), buf.len() as u32, null_mut(), ov) }) {
                        Ok(0) | Err(_) => return None,
                        Ok(n) => self.got.extend_from_slice(&buf[..n]),
                    }
                }
            }
        }

        /// What pipe `name`'s security descriptor says, as a program that opened it reads it: its owner; whether its
        /// access list is kept from inheriting any entry; and each entry's kind, rights and user, in their order.
        fn guarded(name: &str) -> (pipe::Sid, bool, Vec<(u32, u32, String)>) {
            let p = Program::connect(name);
            let (mut owner, mut dacl, mut sd) = (null_mut(), null_mut::<ACL>(), null_mut());
            // SAFETY: an open handle; what the system gives read, then freed once.
            unsafe {
                assert_eq!(GetSecurityInfo(p.h(), SE_KERNEL_OBJECT, OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION, &mut owner, null_mut(), &mut dacl, null_mut(), &mut sd), 0);
                let owner = pipe::Sid::copy(owner).unwrap();
                let (mut control, mut revision) = (0u16, 0u32);
                assert_ne!(GetSecurityDescriptorControl(sd, &mut control, &mut revision), 0);
                assert!(!dacl.is_null());
                let mut entries = Vec::new();
                for i in 0..(*dacl).AceCount {
                    let mut ace = null_mut();
                    assert_ne!(GetAce(dacl, i.into(), &mut ace), 0);
                    // (an entry refusing is laid out as one allowing is: its kind, its rights, then its user)
                    let ace = ace.cast::<ACCESS_ALLOWED_ACE>();
                    let user = pipe::Sid::copy(std::ptr::addr_of_mut!((*ace).SidStart).cast()).unwrap();
                    entries.push(((*ace).Header.AceType.into(), (*ace).Mask, user.text().unwrap()));
                }
                LocalFree(sd);
                (owner, control & SE_DACL_PROTECTED != 0, entries)
            }
        }

        /// A local user of its own, made for one test and taken away after - where this test's user may make one, as
        /// in CI - and logged on as on this computer.
        struct Other {
            name: String,
            token: pipe::Handle,
        }

        impl Other {
            fn new() -> Other {
                let id = uuid::Uuid::new_v4().simple().to_string();
                let name = format!("menotest{}", &id[..8]);
                // (14 characters: so that `net` asks nothing more)
                let password = format!("Mn1!{}", &uuid::Uuid::new_v4().simple().to_string()[..10]);
                let net = Command::new("net").args(["user", &name, &password, "/add"]).stdin(Stdio::null()).output().unwrap();
                assert!(net.status.success(), "{}{}", String::from_utf8_lossy(&net.stdout), String::from_utf8_lossy(&net.stderr));
                let mut token = null_mut();
                let (user, at, word) = (pipe::wide(&name), pipe::wide("."), pipe::wide(&password));
                // SAFETY: names ended with a zero, and a place for the token, closed as it drops.
                let logged = unsafe { LogonUserW(user.as_ptr(), at.as_ptr(), word.as_ptr(), LOGON32_LOGON_INTERACTIVE, LOGON32_PROVIDER_DEFAULT, &mut token) };
                let why = std::io::Error::last_os_error();
                let other = Other { name, token: pipe::Handle(token) };
                assert_ne!(logged, 0, "{why}");
                other
            }

            /// `f` run as this user, on this thread; nothing in it may fail.
            fn run<T>(&self, f: impl FnOnce() -> T) -> T {
                // SAFETY: the user's own token; this thread itself again after.
                assert_ne!(unsafe { ImpersonateLoggedOnUser(self.token.0) }, 0, "{}", std::io::Error::last_os_error());
                let t = f();
                assert_ne!(unsafe { RevertToSelf() }, 0);
                t
            }
        }

        impl Drop for Other {
            fn drop(&mut self) {
                let _ = Command::new("net").args(["user", &self.name, "/delete"]).stdin(Stdio::null()).output();
            }
        }

        // 13, on Windows
        #[test]
        fn the_pipe_is_named_for_the_person_theirs_and_there_only_while_waited_for() {
            let me_text = me().text().unwrap();
            assert!(me_text.starts_with("S-1-5-"), "{me_text}");
            assert_eq!(Pipe::system().root(), format!(r"\\.\pipe\meno-entrance-{me_text}"));
            let name = fresh();
            let (e, _) = entrance(&name, me());
            // (where it is, given without anything made)
            assert_eq!(e.root(), name);
            assert!(gone(&name));
            code(&e, 1).unwrap();
            assert!(!gone(&name));
            // (the person's, protected from inheriting: anyone across a network refused all, the person given all)
            let mine = vec![(ACCESS_DENIED_ACE_TYPE, FILE_ALL_ACCESS, "S-1-5-2".to_string()), (ACCESS_ALLOWED_ACE_TYPE, FILE_ALL_ACCESS, me_text.clone())];
            let (owner, protected, entries) = guarded(&name);
            assert_eq!(owner.text(), Some(me_text.clone()));
            assert!(protected);
            assert_eq!(entries, mine);
            // (no code, no pair: the pipe gone)
            e.cancel("main", "ws", 1).unwrap();
            assert!(soon(|| gone(&name)));
            // (a pipe Windows makes where no descriptor is given reads otherwise: what is read above is Meno's own)
            let loose = fresh();
            let _h = made(&loose, None, true);
            let (_, protected, entries) = guarded(&loose);
            assert!(!protected || entries != mine, "{entries:?}");
        }

        #[test]
        fn another_user_on_this_computer_cannot_open_the_pipe_nor_make_one_of_its_instances() {
            // (in CI alone, where this test's user may make a user of its own)
            if std::env::var_os("CI").is_none() {
                return;
            }
            let other = Other::new();
            let name = fresh();
            let (e, _) = entrance(&name, me());
            code(&e, 1).unwrap();
            let loose = fresh();
            let _h = made(&loose, None, true);
            let (read, write, both, instance, loose_read) = other.run(|| {
                let instance = pipe::create(&pipe::wide(&name), None, false, true).map(|h| drop(pipe::Handle(h)));
                (opened(&name, GENERIC_READ), opened(&name, GENERIC_WRITE), opened(&name, GENERIC_READ | GENERIC_WRITE), instance, opened(&loose, GENERIC_READ))
            });
            let refused = Err(ERROR_ACCESS_DENIED);
            assert_eq!((read, write, both, instance), (refused, refused, refused, refused));
            assert_eq!(e.connections(), 0);
            // (a pipe as Windows makes it where no descriptor is given: theirs to read - so the refusals above are the
            // descriptor's)
            assert_eq!(loose_read, Ok(()));
            // (the person: let in)
            assert_eq!(opened(&name, GENERIC_READ | GENERIC_WRITE), Ok(()));
        }

        #[test]
        fn a_program_across_a_network_cannot_open_the_pipe() {
            // (in CI alone, where this computer's own pipes are reached across its network)
            if std::env::var_os("CI").is_none() {
                return;
            }
            let across = |name: &str| name.replacen(r"\\.\", r"\\localhost\", 1);
            let name = fresh();
            let (e, _) = entrance(&name, me());
            code(&e, 1).unwrap();
            let d = theirs();
            let (by_list, by_pipe, neither) = (fresh(), fresh(), fresh());
            let _held = [made(&by_list, Some(&d), false), made(&by_pipe, None, true), made(&neither, None, false)];
            let meno = opened(&across(&name), GENERIC_READ | GENERIC_WRITE);
            assert!(meno.is_err(), "{meno:?}");
            assert_eq!(e.connections(), 0);
            // (the refusal is the pipe's own, refusing remote clients: alone it refuses; Meno's access list without it
            // opens - an open through this computer's own share is not refused by the list's network entry, as
            // measured on CI's Windows - and with neither it opens)
            let flag = opened(&across(&by_pipe), GENERIC_READ);
            assert!(flag.is_err(), "{flag:?}");
            assert_eq!(opened(&across(&by_list), GENERIC_READ), Ok(()));
            assert_eq!(opened(&across(&neither), GENERIC_READ), Ok(()));
        }

        #[test]
        fn a_second_meno_does_not_take_the_firsts_pipe() {
            let name = fresh();
            let (a, _) = entrance(&name, me());
            let (b, _) = entrance(&name, me());
            let first = code(&a, 1).unwrap();
            // (a second finds the pipe there: no code, and nothing of it made)
            assert_eq!(code(&b, 2).unwrap_err(), ANOTHER_MENO);
            let mut p = Program::connect(&name);
            p.say(json!({"op": "join", "n": 1, "code": first}));
            assert!(p.hear().unwrap()["text"].as_str().unwrap().starts_with("Joined with the code"));
            // (made as another instance, not the first, it would be one more of the first's pipe, taking its programs:
            // what the rule keeps a second Meno from)
            let d = theirs();
            assert_eq!(pipe::create(&pipe::wide(&name), Some(&d), true, true).err(), Some(ERROR_ACCESS_DENIED));
            drop(pipe::Handle(pipe::create(&pipe::wide(&name), Some(&d), false, true).unwrap()));
            drop(p);
            a.quit();
            assert!(soon(|| gone(&name)));
            // (the first ended: the second takes it)
            let second = code(&b, 2).unwrap();
            let mut p = Program::connect(&name);
            p.say(json!({"op": "join", "n": 1, "code": second}));
            assert!(p.hear().unwrap()["text"].as_str().unwrap().starts_with("Joined with the code"));
        }

        #[test]
        fn listening_again_while_a_program_is_connected_is_not_taken_for_another_meno() {
            for step in [Step::Told, Step::Cancelled, Step::Closed] {
                let name = fresh();
                let at = Pipe::at(name.clone(), me());
                let (gate, held) = at.watched();
                let e = Entrance::new(Box::new(at), recorder().0, false);
                code(&e, 1).unwrap();
                // (a program connected, joined to nothing, as listening stops: its instance - so the pipe - still held)
                let mut idle = Program::connect(&name);
                idle.say(json!({"op": "hello", "v": 1}));
                assert!(soon(|| e.connections() == 1), "{step:?}");
                gate.hold(step);
                e.cancel("main", "ws", 1).unwrap();
                assert!(gate.stands(), "{step:?}");
                // (listening again, the thread held there: the instance that waited taken up again, or - that closed - the
                // next made as another of Meno's own pipe; one beside the connected one's either way)
                let second = code(&e, 2).unwrap();
                assert_eq!(*held.lock().unwrap(), 2, "{step:?}");
                let mut p = Program::connect(&name);
                gate.let_go();
                assert!(joins(&mut p, &second), "{step:?}");
                assert_eq!(e.connections(), 2, "{step:?}");
            }
        }

        /// An entrance at a pipe of its own for user `peers`'s connections, its first code given and its listening's thread
        /// held at `step` as that code is cancelled: the pipe's name, the entrance, what the page was told, the gate, the
        /// count of the instances held, and the cancelled code.
        #[allow(clippy::type_complexity)]
        fn stopping(step: Step, peers: pipe::Sid) -> (String, Entrance, Arc<Mutex<Vec<Told>>>, Arc<pipe::Gate>, Arc<Mutex<usize>>, String) {
            let name = fresh();
            let at = Pipe::at(name.clone(), peers);
            let (gate, held) = at.watched();
            let (tell, told) = recorder();
            let e = Entrance::new(Box::new(at), tell, false);
            gate.hold(step);
            let first = code(&e, 1).unwrap();
            // (about to wait: it stands there before the code is cancelled)
            assert!(step != Step::Waits || gate.stands());
            e.cancel("main", "ws", 1).unwrap();
            assert!(gate.stands(), "{step:?}");
            (name, e, told, gate, held, first)
        }

        fn joins(p: &mut Program, code: &str) -> bool {
            p.say(json!({"op": "join", "n": 1, "code": code}));
            p.hear().is_some_and(|a| a["text"].as_str().unwrap().starts_with("Joined with the code"))
        }

        #[test]
        fn a_new_code_as_the_last_ones_listening_ends_loses_no_program() {
            for step in [Step::Waits, Step::Told, Step::Cancelled, Step::Closed] {
                let (name, e, _, gate, held, first) = stopping(step, me());
                let closed = step == Step::Closed;
                assert_eq!((gone(&name), *held.lock().unwrap()), (closed, usize::from(!closed)), "{step:?}");
                let second = code(&e, 2).unwrap();
                // (one instance waits: the old one, or - that closed - a new one, never both)
                assert_eq!(*held.lock().unwrap(), 1, "{step:?}");
                // (a program connects before the thread goes on, one after)
                let mut before = Program::connect(&name);
                gate.let_go();
                assert!(joins(&mut before, &second), "{step:?}");
                let mut after = Program::connect(&name);
                // (the cancelled code: refused)
                assert!(!joins(&mut after, &first), "{step:?}");
                assert!(soon(|| e.connections() == 2), "{step:?}");
                // (two connected, one waiting)
                assert!(soon(|| *held.lock().unwrap() == 3), "{step:?}");
                drop((before, after));
                assert!(soon(|| gone(&name) && *held.lock().unwrap() == 0), "{step:?}");
            }
        }

        #[test]
        fn a_program_connected_as_the_old_listening_ends_joins_with_the_new_code_alone() {
            // (the program there before the new code is given)
            for step in [Step::Waits, Step::Told, Step::Cancelled] {
                let (name, e, _, gate, _, first) = stopping(step, me());
                let mut p = Program::connect(&name);
                p.say(json!({"op": "hello", "v": 1}));
                let second = code(&e, 2).unwrap();
                gate.let_go();
                assert!(!joins(&mut p, &first), "{step:?}");
                assert!(joins(&mut p, &second), "{step:?}");
                // (a second code beside it: the same listening)
                let third = code(&e, 3).unwrap();
                assert!(joins(&mut Program::connect(&name), &third), "{step:?}");
            }
        }

        #[test]
        fn the_listening_ends_where_no_new_code_is_asked_for() {
            for step in [Step::Waits, Step::Told, Step::Cancelled, Step::Closed] {
                let (name, e, _, gate, held, _) = stopping(step, me());
                gate.let_go();
                assert!(soon(|| gone(&name)), "{step:?}");
                assert_eq!((*held.lock().unwrap(), e.connections()), (0, 0), "{step:?}");
                // (begun again after: the first of its name, refused where another program holds a pipe of that name)
                let theirs = made(&name, None, true);
                assert_eq!(code(&e, 2).unwrap_err(), ANOTHER_MENO, "{step:?}");
                assert_eq!(*held.lock().unwrap(), 0, "{step:?}");
                drop(theirs);
                let second = code(&e, 2).unwrap();
                assert!(joins(&mut Program::connect(&name), &second), "{step:?}");
            }
        }

        #[test]
        fn a_program_there_as_listening_stops_is_taken_the_last() {
            for step in [Step::Waits, Step::Told, Step::Cancelled] {
                let (name, e, _, gate, _, first) = stopping(step, me());
                let mut p = Program::connect(&name);
                gate.let_go();
                p.say(json!({"op": "join", "n": 1, "code": first}));
                // (the cancelled code: refused in words - or, come after the wait was given up, closed with the instance)
                let heard = p.hear();
                assert_eq!(heard.is_some(), step != Step::Cancelled, "{step:?}");
                assert!(heard.is_none_or(|a| a["ok"] == json!(false)), "{step:?}");
                assert!(e.rows().is_empty(), "{step:?}");
                drop(p);
                assert!(soon(|| gone(&name)), "{step:?}");
            }
        }

        #[test]
        fn a_listening_taken_up_again_waits_and_is_not_woken_to_stop() {
            let (_, e, _, gate, _, _) = stopping(Step::Cancelled, me());
            code(&e, 2).unwrap();
            gate.hold(Step::Told);
            assert!(!gate.stands_within(Duration::from_millis(200)));
            e.cancel("main", "ws", 2).unwrap();
            assert!(gate.stands());
            gate.let_go();
        }

        #[test]
        fn a_wait_that_fails_ends_the_listening_and_is_not_tried_again() {
            let name = fresh();
            let at = Pipe::at(name.clone(), me());
            let (gate, held) = at.watched();
            let e = Entrance::new(Box::new(at), recorder().0, false);
            gate.fail(3);
            code(&e, 1).unwrap();
            assert!(soon(|| gone(&name) && *held.lock().unwrap() == 0));
            assert_eq!(gate.failed(), 1);
            // (begun anew by a code after it)
            gate.fail(0);
            e.cancel("main", "ws", 1).unwrap();
            let second = code(&e, 2).unwrap();
            assert!(joins(&mut Program::connect(&name), &second));
        }

        #[test]
        fn begun_and_ended_many_times_as_the_thread_stands_the_last_word_holds() {
            for step in [Step::Waits, Step::Told, Step::Cancelled] {
                for ends in [true, false] {
                    let (name, e, _, gate, held, _) = stopping(step, me());
                    for _ in 0..3 {
                        code(&e, 2).unwrap();
                        e.cancel("main", "ws", 2).unwrap();
                    }
                    let last = if ends { None } else { Some(code(&e, 2).unwrap()) };
                    assert_eq!(*held.lock().unwrap(), 1, "{step:?}");
                    gate.let_go();
                    if let Some(last) = last {
                        // (its program held till the pipe was looked for: the code is used, so the pipe is there for the
                        // pair alone, and goes a moment after the program does)
                        let mut p = Program::connect(&name);
                        assert!(joins(&mut p, &last), "{step:?}");
                        assert!(!gone(&name), "{step:?}");
                    }
                    assert!(soon(|| gone(&name) && *held.lock().unwrap() == 0), "{step:?}");
                }
            }
        }

        #[test]
        fn the_pipe_is_there_while_a_pairs_program_is_and_goes_after_it() {
            let name = fresh();
            let at = Pipe::at(name.clone(), me());
            let (gate, held) = at.watched();
            let e = Entrance::new(Box::new(at), recorder().0, false);
            let first = code(&e, 1).unwrap();
            let mut p = Program::connect(&name);
            assert!(joins(&mut p, &first));
            // (the code used, the pair alone keeps Meno listening: one instance connected, one waiting)
            assert_eq!((gone(&name), *held.lock().unwrap()), (false, 2));
            // (the program goes: its pair ended, and by that alone the thread told to stop, the instance it waits with still there)
            gate.hold(Step::Told);
            drop(p);
            assert!(gate.stands());
            assert!(e.rows().is_empty());
            assert!(!gone(&name));
            // (that instance closed, and with the connected one's the pipe)
            gate.hold(Step::Closed);
            assert!(gate.stands());
            assert!(soon(|| gone(&name) && *held.lock().unwrap() == 0));
            gate.let_go();
        }

        #[test]
        fn a_listening_that_was_quit_is_not_taken_up_again() {
            for step in [Step::Told, Step::Cancelled] {
                let (name, e, _, gate, held, _) = stopping(step, me());
                e.quit();
                // (a code after it: a listening of its own, beside the one that ends)
                code(&e, 2).unwrap();
                assert_eq!(*held.lock().unwrap(), 2, "{step:?}");
                gate.let_go();
                assert!(soon(|| *held.lock().unwrap() == 1), "{step:?}");
                e.quit();
                assert!(soon(|| gone(&name) && *held.lock().unwrap() == 0), "{step:?}");
            }
        }

        #[test]
        fn another_users_program_is_closed_unread_by_a_listening_taken_up_again() {
            for step in [Step::Waits, Step::Told, Step::Cancelled] {
                // (Meno told to take the system account's connections alone)
                let (name, e, told, gate, _, _) = stopping(step, pipe::Sid::parse("S-1-5-18").unwrap());
                let mut p = Program::connect(&name);
                let second = code(&e, 2).unwrap();
                p.say(json!({"op": "join", "n": 1, "code": second}));
                gate.let_go();
                assert_eq!(p.hear(), None, "{step:?}");
                assert_eq!(e.connections(), 0, "{step:?}");
                assert!(e.rows().is_empty() && told.lock().unwrap().iter().all(|t| t.event != JOINED), "{step:?}");
            }
        }

        #[test]
        fn a_program_that_says_nothing_to_a_listening_taken_up_again_is_closed_after_its_time() {
            for step in [Step::Waits, Step::Told, Step::Cancelled] {
                let (name, e, _, gate, _, _) = stopping(step, me());
                let mut p = Program::connect(&name);
                code(&e, 2).unwrap();
                gate.let_go();
                assert!(soon(|| e.connections() == 1), "{step:?}");
                let now = Now::system();
                e.tick(Now { at: now.at + UNJOINED, ..now });
                assert_eq!(p.hear(), None, "{step:?}");
                assert!(soon(|| e.connections() == 0), "{step:?}");
            }
        }

        // 14, on Windows
        #[test]
        fn another_users_program_is_closed_before_a_line_of_it_is_read() {
            let name = fresh();
            // (Meno told to take the system account's connections alone: to it, this test's program is another user's)
            let (e, told) = entrance(&name, pipe::Sid::parse("S-1-5-18").unwrap());
            let first = code(&e, 1).unwrap();
            let mut p = Program::connect(&name);
            p.say(json!({"op": "hello", "v": 1}));
            p.say(json!({"op": "join", "n": 1, "code": first}));
            assert_eq!(p.hear(), None);
            assert_eq!(e.connections(), 0);
            assert!(e.rows().is_empty());
            assert!(told.lock().unwrap().iter().all(|t| t.event != JOINED));
            e.quit();
            // (the person's own: taken)
            let name = fresh();
            let (e, _) = entrance(&name, me());
            let second = code(&e, 1).unwrap();
            let mut p = Program::connect(&name);
            p.say(json!({"op": "join", "n": 1, "code": second}));
            assert!(p.hear().unwrap()["text"].as_str().unwrap().starts_with("Joined with the code"));
        }

        #[test]
        fn a_session_on_this_computer_end_to_end() {
            let name = fresh();
            let (e, told) = entrance(&name, me());
            let first = code(&e, 1).unwrap();
            let mut p = Program::connect(&name);
            p.say(json!({"op": "hello", "v": 1, "client": "A program", "folder": r"C:\somewhere"}));
            p.say(json!({"op": "join", "n": 1, "code": first}));
            let joined = p.hear().unwrap();
            assert_eq!((joined["op"].clone(), joined["n"].clone(), joined["ok"].clone()), (json!("answer"), json!(1), json!(true)));
            let key = key_in(joined["text"].as_str().unwrap());
            let event = |name: &str| told.lock().unwrap().iter().find(|t| t.event == name).map(|t| t.payload.clone());
            let j = event(JOINED).unwrap();
            assert_eq!((j["client"].clone(), j["folder"].clone(), j["code"].clone()), (json!("A program"), json!(r"C:\somewhere"), json!(first)));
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
            // (the program gone: its pair ended, said; nothing left to wait for - the pipe gone)
            drop(p);
            assert!(soon(|| event(ENDED).is_some_and(|p| p["why"] == json!("closed"))));
            assert!(soon(|| gone(&name)));
            assert_eq!(e.connections(), 0);
        }

        /// A folder of its own for one test, taken away after.
        struct Top(PathBuf);

        impl Drop for Top {
            fn drop(&mut self) {
                let _ = fs::remove_dir_all(&self.0);
            }
        }

        // 15, on Windows
        #[test]
        fn the_bridge_is_copied_with_its_tools_beside_it() {
            let top = Top(std::env::temp_dir().join(format!("meno-entrance-{}", uuid::Uuid::new_v4().simple())));
            let data = top.0.join("data");
            fs::create_dir_all(&data).unwrap();
            let plugins = crate::installed::root(&data);
            // (no plugin of the role in place: refused)
            crate::installed::tests::in_place(&plugins, "smiles-x", "1.0.0", r#"{"roles":[{"role":"smiles"}]}"#);
            assert_eq!(bridge(&data, "smiles-x", &json!({})).unwrap_err(), NOT_THE_ROLE);
            assert_eq!(any_fills(&data).unwrap_err(), NOT_THE_ROLE);
            assert!(!data.join("entrance").exists());
            // (the role's: copied, the tools beside it as given)
            let dir = crate::installed::tests::in_place(&plugins, "outside", "1.0.0", r#"{"roles":[{"role":"outside-entrance"}]}"#);
            let source = dir.join("bridge.py");
            fs::write(&source, "print('one')\n").unwrap();
            let tools = json!({"greeting": "Meno", "tools": [{"name": "read"}]});
            let at = bridge(&data, "outside", &tools).unwrap();
            let folder = data.join("entrance").join("outside");
            assert_eq!(at, folder.join("bridge.py"));
            assert_eq!(fs::read_to_string(&at).unwrap(), "print('one')\n");
            assert_eq!(serde_json::from_slice::<Value>(&fs::read(folder.join("tools.json")).unwrap()).unwrap(), tools);
            assert_eq!(fs::read_dir(&folder).unwrap().count(), 2);
            // (asked again: both replaced whole)
            fs::write(&source, "print('two')\n").unwrap();
            let fewer = json!({"greeting": "Meno", "tools": []});
            bridge(&data, "outside", &fewer).unwrap();
            assert_eq!(fs::read_to_string(&at).unwrap(), "print('two')\n");
            assert_eq!(serde_json::from_slice::<Value>(&fs::read(folder.join("tools.json")).unwrap()).unwrap(), fewer);
            // (tools that are no JSON object: refused)
            assert!(bridge(&data, "outside", &json!([1])).is_err());
            assert_eq!(fs::read_to_string(&at).unwrap(), "print('two')\n");
            // (a link in the source's place, or in the folder's - where this test's user may make one, as in CI:
            // refused, the copy as it was, nothing written where the link points)
            let elsewhere = top.0.join("elsewhere");
            fs::create_dir(&elsewhere).unwrap();
            fs::write(elsewhere.join("bridge.py"), "print('three')\n").unwrap();
            fs::remove_file(&source).unwrap();
            match symlink_file(elsewhere.join("bridge.py"), &source) {
                Err(why) => assert!(std::env::var_os("CI").is_none(), "{why}"),
                Ok(()) => {
                    assert!(bridge(&data, "outside", &tools).is_err());
                    assert_eq!(fs::read_to_string(&at).unwrap(), "print('two')\n");
                    fs::remove_file(&source).unwrap();
                    fs::write(&source, "print('four')\n").unwrap();
                    fs::remove_dir_all(&folder).unwrap();
                    symlink_dir(&elsewhere, &folder).unwrap();
                    assert!(bridge(&data, "outside", &tools).is_err());
                    assert_eq!(fs::read_dir(&elsewhere).unwrap().count(), 1);
                }
            }
        }
    }
}
