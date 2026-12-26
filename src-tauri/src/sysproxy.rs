//! The proxy this computer's own settings send connections by, where they
//! name one: an institute's or a company's network lets nothing out
//! otherwise. Meno's proxy (net.rs) opens each connection it carries by it,
//! having decided first, as ever, whether the connection may be made at all.
//!
//! Read as each connection is made, so that a computer moved from one
//! network to another needs no restart: from the variables programs share
//! (`HTTPS_PROXY`, `ALL_PROXY`), where Meno was started with them; else from
//! the system - Windows' proxy settings of the person, the Mac's of the
//! network in use. What `NO_PROXY` names goes straight there with either. Only a proxy spoken to in plain HTTP, as
//! those settings name. A setting that names a proxy and cannot be read as
//! one is said to be so, and never gone round (`NotRead`). One found by a
//! script is not read (`Rules::script`): a connection that then fails says so.
//!
//! A connection to this computer itself never goes by a proxy.

use std::fmt;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::time::Duration;

use base64::Engine;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

/// The most a proxy's answer may say before the connection it opens begins.
const ANSWER_MOST: usize = 16 * 1024;

/// A proxy a connection goes by; said as `host:port`, never with what it was given to say who asks.
#[derive(Clone, PartialEq, Eq)]
pub struct Via {
    host: String,
    port: u16,
    /// A name and a password, where its address in a variable has them: base64, as they are sent.
    known_as: Option<String>,
}

impl Via {
    /// Where it is: its host, a name or an address, and its port.
    pub fn place(&self) -> (&str, u16) {
        (&self.host, self.port)
    }

    /// Whether it is Meno's own proxy, at `port` of this computer: Meno started by something of its own, with the variables that has.
    pub fn is_meno(&self, port: u16) -> bool {
        self.port == port && this_computer(&self.host)
    }
}

/// Whether `host` is this computer itself, however it is written: `localhost` and the names under it, a loopback
/// address or the one that stands for every address here, in IPv6 or short (`127.1`) too.
fn this_computer(host: &str) -> bool {
    let host = host.trim_end_matches('.').to_ascii_lowercase();
    let address = host.parse::<IpAddr>().ok().or_else(|| short(&host).map(IpAddr::V4)).map(|a| a.to_canonical());
    host == "localhost" || host.ends_with(".localhost") || address.is_some_and(|a| a.is_loopback() || a.is_unspecified())
}

/// An IPv4 address as the system's own look-up takes one written short: one to four numbers, decimal, octal (`0177`) or
/// hexadecimal (`0x7f`), the last standing for all that is left.
fn short(host: &str) -> Option<Ipv4Addr> {
    let mut parts = Vec::new();
    for part in host.split('.') {
        let (digits, radix) = match part.strip_prefix("0x") {
            Some(hex) => (hex, 16),
            None if part.len() > 1 && part.starts_with('0') => (part, 8),
            None => (part, 10),
        };
        parts.push(digits.bytes().all(|b| b.is_ascii_alphanumeric()).then(|| u32::from_str_radix(digits, radix).ok()).flatten()?);
    }
    let last = parts.pop().filter(|_| parts.len() < 4)?;
    if parts.iter().any(|p| *p > 255) || u64::from(last) >= 1u64 << (8 * (4 - parts.len())) {
        return None;
    }
    Some(Ipv4Addr::from(parts.iter().enumerate().fold(last, |all, (i, p)| all | p << (24 - 8 * i))))
}

/// The settings name a proxy, and it could not be read as one. Said as that alone: a setting may hold a password, and
/// what could not be read cannot be told from it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct NotRead;

impl fmt::Display for NotRead {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "this computer's proxy setting could not be read")
    }
}

impl fmt::Display for Via {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", authority(&self.host, self.port))
    }
}

impl fmt::Debug for Via {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{self}{}", if self.known_as.is_some() { " (with a name)" } else { "" })
    }
}

/// What goes straight there all the same, as the settings say.
#[derive(Clone, Debug, PartialEq, Eq)]
enum Except {
    /// A name with no dot in it: one of this network's own.
    Local,
    /// A name, `*` in it any run of characters.
    Like(String),
    /// A name, and every name under it.
    Under(String),
    /// The addresses of a network, as they are written (never looked up).
    Net(IpAddr, u8),
}

/// What this computer's settings say of its connections.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Rules {
    /// The proxy they name, where they name one.
    by: Option<Result<Via, NotRead>>,
    /// What goes straight there all the same - at one port alone, where one is said with it.
    except: Vec<(Except, Option<u16>)>,
    /// Whether the settings have a script find the proxy, and name none themselves.
    pub script: bool,
}

impl Rules {
    /// As this computer has them now.
    pub fn read() -> Self {
        use std::env::VarError;
        // (one that is no text cannot be read: said so, as any other that cannot)
        let variable = |name: &str| std::env::var(name).or_else(|e| if e == VarError::NotPresent { Err(e) } else { Ok("\u{fffd}".into()) }).ok();
        Rules::by(variable, from_system)
    }

    /// The proxy the variables name, else the system's; what `NO_PROXY` names goes straight there with either.
    fn by(of: impl Fn(&str) -> Option<String>, system: impl FnOnce() -> Rules) -> Self {
        from_variables(&of).unwrap_or_else(|| {
            let mut system = system();
            system.except.extend(straight(&of));
            system
        })
    }

    /// Settings that are there, or may be, and could not be read.
    pub fn not_read() -> Self {
        Rules { by: Some(Err(NotRead)), ..Default::default() }
    }

    /// Rules a test sets, written as the variables programs share write them.
    #[cfg(test)]
    pub fn of(proxy: &str, straight: &str) -> Self {
        from_variables(|name| match name {
            "HTTPS_PROXY" => Some(proxy.to_string()),
            "NO_PROXY" => Some(straight.to_string()),
            _ => None,
        })
        .expect("a proxy")
    }

    /// Rules of a computer whose proxy a script finds.
    #[cfg(test)]
    pub fn by_script() -> Self {
        Rules { script: true, ..Default::default() }
    }

    /// The proxy a connection to `host` at `port` goes by; none, straight there. Not made at all where it would go by one
    /// that could not be read.
    pub fn via(&self, host: &str, port: u16) -> Result<Option<&Via>, NotRead> {
        let Some(by) = &self.by else { return Ok(None) };
        if this_computer(host) {
            return Ok(None);
        }
        let host = host.trim_end_matches('.').to_ascii_lowercase();
        let address = host.parse::<IpAddr>().ok();
        let named = |e: &Except| match e {
            Except::Local => address.is_none() && !host.contains('.'),
            Except::Like(pattern) => like(pattern, &host),
            Except::Under(name) => host == *name || host.strip_suffix(name.as_str()).is_some_and(|h| h.ends_with('.')),
            Except::Net(net, bits) => address.is_some_and(|a| within(a, *net, *bits)),
        };
        let excepted = self.except.iter().any(|(e, at)| at.is_none_or(|at| at == port) && named(e));
        if excepted { Ok(None) } else { by.as_ref().map(Some).map_err(|n| *n) }
    }
}

/// `host:port`, an IPv6 address in its brackets.
pub fn authority(host: &str, port: u16) -> String {
    if host.contains(':') { format!("[{host}]:{port}") } else { format!("{host}:{port}") }
}

/// Whether `host` is as `pattern` has it, `*` any run of characters.
fn like(pattern: &str, host: &str) -> bool {
    let mut parts = pattern.split('*');
    let first = parts.next().unwrap_or("");
    let Some(mut rest) = host.strip_prefix(first) else { return false };
    let mut parts: Vec<&str> = parts.collect();
    // (no `*` in it: the name itself)
    let Some(last) = parts.pop() else { return rest.is_empty() };
    for part in parts {
        let Some(at) = rest.find(part) else { return false };
        rest = &rest[at + part.len()..];
    }
    rest.ends_with(last)
}

/// Whether `a` is an address of the network `net`, `bits` of it said.
fn within(a: IpAddr, net: IpAddr, bits: u8) -> bool {
    let same = |a: u128, b: u128, width: u32| {
        let left = width.saturating_sub(bits as u32);
        left >= width || a >> left == b >> left
    };
    match (a, net) {
        (IpAddr::V4(a), IpAddr::V4(b)) => same(u32::from(a) as u128, u32::from(b) as u128, 32),
        (IpAddr::V6(a), IpAddr::V6(b)) => same(u128::from(a), u128::from(b), 128),
        _ => false,
    }
}

/// The addresses `text` says, as `192.0.2.0/24`, or - as a Mac writes it - `169.254/16`.
fn network(text: &str) -> Option<Except> {
    let (net, bits) = text.split_once('/')?;
    let bits: u8 = bits.parse().ok()?;
    if let Ok(net) = net.parse::<IpAddr>() {
        return (bits <= if net.is_ipv4() { 32 } else { 128 }).then_some(Except::Net(net, bits));
    }
    let mut octets = [0u8; 4];
    let parts: Vec<&str> = net.split('.').collect();
    if parts.len() > 4 || bits > 32 {
        return None;
    }
    for (o, p) in octets.iter_mut().zip(&parts) {
        *o = p.parse().ok()?;
    }
    Some(Except::Net(IpAddr::from(octets), bits))
}

/// The proxy `text` names, where it says anything at all.
fn named(text: &str) -> Option<Result<Via, NotRead>> {
    (!text.trim().is_empty()).then(|| proxy(text).ok_or(NotRead))
}

/// A proxy as settings write it: `proxy.example.org:8080`, or `http://name:password@proxy.example.org:8080/`. None,
/// where it is of another kind than one spoken to in plain HTTP, or not written so: a host is taken only where nothing
/// of a password can stand in its place.
fn proxy(text: &str) -> Option<Via> {
    let text = text.trim();
    let text = match text.split_once("://") {
        Some((scheme, rest)) if scheme.eq_ignore_ascii_case("http") => rest,
        Some(_) => return None,
        None => text,
    };
    let (text, after) = text.split_at(text.find(['/', '?', '#']).unwrap_or(text.len()));
    if signed(after) {
        // (the sign that ended it stands in a name or a password, not written as `%23`: what is before it is a part of them)
        return None;
    }
    let (who, at) = match text.rsplit_once('@') {
        Some((who, at)) => (Some(who), at),
        None => (None, text),
    };
    let (host, port) = place(at)?;
    let known_as = who.map(|who| {
        let (name, password) = who.split_once(':').unwrap_or((who, ""));
        let mut both = plain(name);
        both.push(b':');
        both.extend(plain(password));
        base64::engine::general_purpose::STANDARD.encode(both)
    });
    Some(Via { host, port, known_as })
}

/// Whether an `@` stands in `text`, the sign after a name and a password: as itself, as its `%40`, or as the wide one of
/// some keyboards - by which no host is found, and yet what is before it is a name and a password.
fn signed(text: &str) -> bool {
    text.contains(['@', '\u{ff20}']) || text.contains("%40")
}

/// A proxy's host and port as they are written, and nothing else beside them: `host`, `host:8080`, an IPv6 address in
/// its brackets; port 80 where none is said.
fn place(at: &str) -> Option<(String, u16)> {
    let (host, after) = match at.strip_prefix('[') {
        Some(rest) => rest.split_once(']').filter(|(host, _)| host.parse::<Ipv6Addr>().is_ok())?,
        None => at.split_at(at.find(':').unwrap_or(at.len())),
    };
    let named = host.bytes().all(|b| b.is_ascii_alphanumeric() || b"-._".contains(&b)) || at.starts_with('[');
    let port = match after.strip_prefix(':') {
        Some(port) if port.bytes().all(|b| b.is_ascii_digit()) => port.parse().ok()?,
        None if after.is_empty() => 80,
        _ => return None,
    };
    (!host.is_empty() && named && port > 0).then(|| (host.to_string(), port))
}

/// What `text` says with its `%40`s read.
fn plain(text: &str) -> Vec<u8> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let read = (bytes[i] == b'%').then(|| text.get(i + 1..i + 3)).flatten().filter(|h| h.bytes().all(|b| b.is_ascii_hexdigit())).and_then(|h| u8::from_str_radix(h, 16).ok());
        out.push(read.unwrap_or(bytes[i]));
        i += if read.is_some() { 3 } else { 1 };
    }
    out
}

/// What the variable `name` says, of those programs share: in capitals, or - where that is not set, or set to nothing -
/// in small letters.
fn said(of: &impl Fn(&str) -> Option<String>, name: &str) -> Option<String> {
    [name.to_string(), name.to_ascii_lowercase()].iter().find_map(|n| of(n).filter(|v| !v.trim().is_empty()))
}

/// The rules those variables say, where one names a proxy: `HTTPS_PROXY`, else `ALL_PROXY`, and `NO_PROXY`'s names.
fn from_variables(of: impl Fn(&str) -> Option<String>) -> Option<Rules> {
    let by = named(&said(&of, "HTTPS_PROXY").or_else(|| said(&of, "ALL_PROXY"))?)?;
    Some(Rules { by: Some(by), except: straight(of), script: false })
}

/// What `NO_PROXY` names: each, and every name under it - at one port alone, where one is said with it.
fn straight(of: impl Fn(&str) -> Option<String>) -> Vec<(Except, Option<u16>)> {
    let each = said(&of, "NO_PROXY").unwrap_or_default().to_ascii_lowercase();
    each.split(|c: char| c == ',' || c.is_whitespace())
        .filter(|e| !e.is_empty())
        .map(|e| match at_port(e) {
            ("*", port) => (Except::Like("*".into()), port),
            (host, port) => (network(host).unwrap_or_else(|| Except::Under(host.trim_start_matches("*.").trim_start_matches('.').to_string())), port),
        })
        .collect()
}

/// A host written with a port after it or none, apart; an IPv6 address out of its brackets.
fn at_port(text: &str) -> (&str, Option<u16>) {
    let whole = |host: &str| host.is_empty() || (host.contains(':') && !host.ends_with(']'));
    let (host, port) = match text.rsplit_once(':').and_then(|(host, port)| Some((host, port.parse().ok()?))) {
        Some((host, port)) if !whole(host) => (host, Some(port)),
        _ => (text, None),
    };
    (host.strip_prefix('[').and_then(|h| h.strip_suffix(']')).unwrap_or(host), port)
}

/// The kinds of address Windows' settings may name a proxy each for.
const WINDOWS_KINDS: [&str; 5] = ["http", "https", "ftp", "gopher", "socks"];

/// The proxy Windows' settings name for `https`, of all in their list: one with its kind before it (`https=b:8080`), or
/// one for every kind that has none of its own (`a:80`) - the first, where there are several. Parted by semicolons or
/// blanks, blanks round the `=` too. What parts the list, a kind and its `=` too, may stand in a password as well: all
/// that is before the list's last `@` may be one name and one password (`http=ann:pw;24@a:80`, as
/// `http=ann:pw@b:81;https=bob:pz@a:80`). So the one chosen is read only where it comes after that `@`, or is the first
/// of all and has it itself; else it, or what it is known as, may be a piece of a password, and is not read.
fn from_windows_list(list: &str) -> Option<Result<Via, NotRead>> {
    let of_kind = |entry: &str| -> Option<&'static str> {
        let (kind, _) = entry.split_once('=')?;
        WINDOWS_KINDS.into_iter().find(|k| k.eq_ignore_ascii_case(kind.trim()))
    };
    let alone = |word: &str| WINDOWS_KINDS.iter().any(|k| k.eq_ignore_ascii_case(word));
    let mut each: Vec<String> = Vec::new();
    for part in list.split(';') {
        let from = each.len();
        for word in part.split_whitespace() {
            match each[from..].last_mut() {
                Some(last) if (word.starts_with('=') && alone(last)) || last.strip_suffix('=').is_some_and(alone) => last.push_str(word),
                _ => each.push(word.into()),
            }
        }
    }
    let last = each.iter().rposition(|e| signed(e));
    // (one with its kind and nothing after it names none)
    let at = |kind: Option<&str>| each.iter().position(|e| of_kind(e) == kind && !e.strip_suffix('=').is_some_and(alone));
    if let Some(i) = at(Some("https")).or_else(|| at(None)) {
        let entry = &each[i];
        let certain = last.is_none_or(|last| i > last || (i, last) == (0, 0));
        return if certain { named(if of_kind(entry).is_some() { &entry["https=".len()..] } else { entry }) } else { Some(Err(NotRead)) };
    }
    // (a SOCKS proxy takes what has none of its own: named, and not one Meno speaks to)
    at(Some("socks")).map(|_| Err(NotRead))
}

/// The rules Windows' settings say: the proxy used, if one is (`from_windows_list`), what goes straight there
/// (`*.example.org;198.51.100.*;<local>`), and a script's address.
#[cfg_attr(not(windows), allow(dead_code))]
fn from_windows(server: &str, except: &str, script: &str) -> Rules {
    let by = from_windows_list(server);
    let except = except
        .to_ascii_lowercase()
        .split(|c: char| c == ';' || c.is_whitespace())
        .filter_map(|e| match e {
            "" => None,
            "<local>" => Some((Except::Local, None)),
            e if e.starts_with('<') => None,
            e => {
                // (one for another kind of address than Meno's connections, which are all of `https`, says nothing of them)
                let at = match e.split_once("://") {
                    Some(("https", at)) => at,
                    Some(_) => return None,
                    None => e,
                };
                let (host, port) = at_port(at.trim_end_matches('/'));
                Some((Except::Like(host.to_string()), port))
            }
        })
        .collect();
    Rules { script: by.is_none() && !script.trim().is_empty(), by, except }
}

/// The rules a Mac's `scutil --proxy` prints: a key and its value a line, the exceptions a list of theirs. Its own keys
/// alone: a key may hold a list of others in braces - the settings of one of its networks (`__SCOPED__`) - which are not
/// those in use.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn from_scutil(said: &str) -> Rules {
    let mut keys = std::collections::HashMap::new();
    let mut except = Vec::new();
    // (the lists the line stands in, by their keys; the whole's own has none)
    let mut within: Vec<&str> = Vec::new();
    for line in said.lines() {
        if line.trim() == "}" {
            within.pop();
            continue;
        }
        let (key, value) = line.split_once(" : ").map_or(("", line.trim()), |(key, value)| (key.trim(), value.trim()));
        if value == "<dictionary> {" || value == "<array> {" {
            within.push(key);
        } else if within == [""] {
            keys.insert(key, value);
        } else if within == ["", "ExceptionsList"] {
            let e = value.to_ascii_lowercase();
            except.push((network(&e).unwrap_or(Except::Like(e)), None));
        }
    }
    let on = |key: &str| keys.get(key) == Some(&"1");
    // (its host and its port each in a field of its own: an IPv6 address there has no brackets)
    let https = || {
        let host = *keys.get("HTTPSProxy")?;
        let by = proxy(&if host.parse::<Ipv6Addr>().is_ok() { format!("[{host}]") } else { host.to_string() })?;
        let port = keys.get("HTTPSPort").map_or(Some(by.port), |port| port.parse().ok().filter(|p| *p > 0))?;
        Some(Via { port, ..by })
    };
    let by = if on("HTTPSEnable") {
        Some(https().ok_or(NotRead))
    } else {
        // (a SOCKS proxy takes what has none of its own: named, and not one Meno speaks to)
        on("SOCKSEnable").then_some(Err(NotRead))
    };
    if on("ExcludeSimpleHostnames") {
        except.push((Except::Local, None));
    }
    Rules { script: by.is_none() && (on("ProxyAutoConfigEnable") || on("ProxyAutoDiscoveryEnable")), by, except }
}

#[cfg(windows)]
fn from_system() -> Rules {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{GlobalFree, ERROR_FILE_NOT_FOUND, HGLOBAL};
    use windows::Win32::Networking::WinHttp::{WinHttpGetIEProxyConfigForCurrentUser, WINHTTP_CURRENT_USER_IE_PROXY_CONFIG};

    // What Windows gave, taken: its own room for it let go.
    let taken = |text: PWSTR| -> String {
        if text.is_null() {
            return String::new();
        }
        // SAFETY: a string of Windows' own, ended as it ends them, and let go once, as its call asks.
        unsafe {
            let said = String::from_utf16_lossy(text.as_wide());
            let _ = GlobalFree(Some(HGLOBAL(text.0.cast())));
            said
        }
    };
    let mut set = WINHTTP_CURRENT_USER_IE_PROXY_CONFIG::default();
    // SAFETY: the room for its answer is this function's own. (it reads the settings alone: nothing goes out)
    if let Err(e) = unsafe { WinHttpGetIEProxyConfigForCurrentUser(&mut set) } {
        // (not found: none is set. anything else: whether one is set is not known)
        return if e.code() == ERROR_FILE_NOT_FOUND.to_hresult() { Rules::default() } else { Rules::not_read() };
    }
    from_windows(&taken(set.lpszProxy), &taken(set.lpszProxyBypass), &taken(set.lpszAutoConfigUrl))
}

#[cfg(target_os = "macos")]
fn from_system() -> Rules {
    // (the system's own program for it, by its place: the settings of the network in use, as they are now)
    match std::process::Command::new("/usr/sbin/scutil").arg("--proxy").stdin(std::process::Stdio::null()).output() {
        Ok(out) if out.status.success() => from_scutil(&String::from_utf8_lossy(&out.stdout)),
        _ => Rules::not_read(),
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
fn from_system() -> Rules {
    Rules::default()
}

/// The proxy, reached by `stream`, asked for a connection to `to` (`host:port`): what the stream carries from then on goes
/// to `to` and comes from it. Why not, in words for the record, where the proxy does not let it.
pub async fn ask(mut stream: TcpStream, via: &Via, to: &str) -> Result<TcpStream, String> {
    let known_as = via.known_as.as_ref().map(|k| format!("Proxy-Authorization: Basic {k}\r\n")).unwrap_or_default();
    let gone = |e: std::io::Error| format!("this computer's proxy, {via}, did not answer: {e}");
    stream.write_all(format!("CONNECT {to} HTTP/1.1\r\nHost: {to}\r\n{known_as}\r\n").as_bytes()).await.map_err(gone)?;
    // (a byte at a time, to the end of its answer: what comes after it is the connection's own)
    let mut answer = Vec::new();
    while !answer.ends_with(b"\r\n\r\n") {
        let mut byte = [0u8; 1];
        if stream.read(&mut byte).await.map_err(gone)? == 0 || answer.len() >= ANSWER_MOST {
            return Err(format!("this computer's proxy, {via}, did not answer as a proxy does"));
        }
        answer.push(byte[0]);
    }
    let answer = String::from_utf8_lossy(&answer);
    let code = answer.strip_prefix("HTTP/1.").and_then(|a| a.split_whitespace().nth(1)).and_then(|c| c.parse::<u16>().ok());
    match code {
        Some(200..=299) => Ok(stream),
        Some(407) if via.known_as.is_some() => Err(format!("this computer's proxy, {via}, did not take the name and password it is set with")),
        Some(407) => Err(format!("this computer's proxy, {via}, asks for a sign-in, which Meno cannot give")),
        Some(code) => Err(format!("this computer's proxy, {via}, refused it ({code})")),
        None => Err(format!("this computer's proxy, {via}, did not answer as a proxy does")),
    }
}

/// How long a connection by the proxy may take to open: as one straight there may.
pub const OPEN_MOST: Duration = Duration::from_secs(20);

/// The ways a proxy is written in settings, right and wrong, and what of each is read: for the tests here and net.rs's.
#[cfg(test)]
pub mod forms {
    /// Where the proxy of the forms is, in the tests here; net.rs has one of its own there.
    pub const HERE: &str = "127.0.0.1:8080";
    const SIX: &str = "[::1]:8080";

    pub struct Written {
        pub text: String,
        /// The name and the password in it, made up, as they are written.
        pub secret: &'static str,
        /// The proxy as it is said, and what is sent to it - none, where it is not read.
        pub read: Option<(String, Option<&'static str>)>,
    }

    /// Every form, its proxy at `at` (`AT` in the text; `SIX` an IPv6 address).
    pub fn written(at: &str) -> Vec<Written> {
        let read = [
            ("AT", "", None),
            ("http://AT", "", None),
            ("HTTP://AT", "", None),
            ("Http://AT/", "", None),
            ("  http://AT/  ", "", None),
            ("\thttp://AT", "", None),
            ("http://AT/path", "", None),
            ("http://AT?x=1", "", None),
            ("http://AT#x", "", None),
            ("SIX", "", None),
            ("http://SIX/", "", None),
            ("http://jqx:2024@AT", "jqx:2024", Some("jqx:2024")),
            ("jqx:2024@AT", "jqx:2024", Some("jqx:2024")),
            ("HTTP://jqx:Zq7!Wv@AT/", "jqx:Zq7!Wv", Some("jqx:Zq7!Wv")),
            ("  jqx:Zqv7W@AT  ", "jqx:Zqv7W", Some("jqx:Zqv7W")),
            ("JQX:ZQV7W@SIX", "JQX:ZQV7W", Some("JQX:ZQV7W")),
            ("http://jqx:2024%23Zqv@AT", "jqx:2024%23Zqv", Some("jqx:2024#Zqv")),
            ("http://jqx:2024%2FZqv@AT", "jqx:2024%2FZqv", Some("jqx:2024/Zqv")),
            ("http://jqx:2024%2fZqv@AT", "jqx:2024%2fZqv", Some("jqx:2024/Zqv")),
            ("http://jqx:2024%3FZqv@AT", "jqx:2024%3FZqv", Some("jqx:2024?Zqv")),
            ("http://jqx:Zq%40Wv7@AT", "jqx:Zq%40Wv7", Some("jqx:Zq@Wv7")),
            ("http://jqx:Zq%2540v@AT", "jqx:Zq%2540v", Some("jqx:Zq%40v")),
            ("http://jqx:Zq%v7@AT", "jqx:Zq%v7", Some("jqx:Zq%v7")),
            ("http://jqx:Zq%+4v@AT", "jqx:Zq%+4v", Some("jqx:Zq%+4v")),
            ("http://jqx:Zqv%@AT", "jqx:Zqv%", Some("jqx:Zqv%")),
            ("http://jqx:Zq@Wv7@AT", "jqx:Zq@Wv7", Some("jqx:Zq@Wv7")),
            ("jqx:20@24@AT", "jqx:20@24", Some("jqx:20@24")),
            ("http://jqx:@@Zqv@@AT", "jqx:@@Zqv@", Some("jqx:@@Zqv@")),
            ("http://jqx:Zq:Wv:7@AT", "jqx:Zq:Wv:7", Some("jqx:Zq:Wv:7")),
            ("http://jqx@AT", "jqx", Some("jqx:")),
            ("http://jqx:@AT", "jqx:", Some("jqx:")),
            ("http://:Zqv7W@AT", ":Zqv7W", Some(":Zqv7W")),
            ("http://jqx:Zq v 7@AT", "jqx:Zq v 7", Some("jqx:Zq v 7")),
            ("http://jqx:2024 Zqv@AT", "jqx:2024 Zqv", Some("jqx:2024 Zqv")),
            ("http://jqx:Zq=v7=@AT", "jqx:Zq=v7=", Some("jqx:Zq=v7=")),
            ("jqx:2024;Zqv&W@AT", "jqx:2024;Zqv&W", Some("jqx:2024;Zqv&W")),
            ("http://LAB\\jqx:Zqv7W@AT", "LAB\\jqx:Zqv7W", Some("LAB\\jqx:Zqv7W")),
            ("http://jqx:[Zqv]7@AT", "jqx:[Zqv]7", Some("jqx:[Zqv]7")),
            ("http://jqx:Zq\u{fc}7@AT", "jqx:Zq\u{fc}7", Some("jqx:Zq\u{fc}7")),
        ];
        let not_read = [
            ("http://jqx:2024#pZw@AT", "jqx:2024#pZw"),
            ("http://jqx:2024/pZw@AT", "jqx:2024/pZw"),
            ("http://jqx:2024?pZw@AT", "jqx:2024?pZw"),
            ("jqx:2024#pZw@AT", "jqx:2024#pZw"),
            ("HTTP://jqx:2024#pZw@AT/", "jqx:2024#pZw"),
            ("  http://jqx:2024/pZw@AT  ", "jqx:2024/pZw"),
            ("http://jqx:2024#pZw@SIX", "jqx:2024#pZw"),
            ("http://jqx:#2024Zq@AT", "jqx:#2024Zq"),
            ("http://jqx:20@24#Zqv@AT", "jqx:20@24#Zqv"),
            ("http://jqx:2024%23/Zqv@AT", "jqx:2024%23/Zqv"),
            ("http://2024#Zqv:Wx7@AT", "2024#Zqv:Wx7"),
            ("http://jqx:Zqv7W@AT/@", "jqx:Zqv7W"),
            ("jqx:2024://Zqv@AT", "jqx:2024://Zqv"),
            ("http//jqx:2024@AT", "jqx:2024"),
            ("http:/jqx:2024@AT", "jqx:2024"),
            ("//jqx:2024@AT", "jqx:2024"),
            ("AT:jqx:2024", "jqx:2024"),
            ("AT:2024", "2024"),
            ("http://jqx:2024AT", "jqx:2024"),
            ("http://jqx:2024%40AT", "jqx:2024"),
            ("http://jqx:2024/Zqv%40AT", "jqx:2024/Zqv"),
            ("jqx:2024/Zqv\u{ff20}AT", "jqx:2024/Zqv"),
            ("http://jqx:2024\u{ff20}AT", "jqx:2024"),
            ("http://[jqx:2024]:80", "jqx:2024"),
            ("http://[::1]2024", "2024"),
            ("http://[::1]:2024Zq", "2024Zq"),
            ("http://jqx:2024@", "jqx:2024"),
            ("http://jqx:2024@:8080", "jqx:2024"),
            ("http://jqx:2024@AT Zqv", "jqx:2024 Zqv"),
            ("http://jqx:Zqv7W@2001:db8::7:80", "jqx:Zqv7W"),
            ("https://jqx:2024@AT", "jqx:2024"),
            ("socks5://jqx:2024@AT", "jqx:2024"),
        ];
        let put = |text: &str| text.replace("AT", at).replace("SIX", SIX);
        let read = read.into_iter().map(|(text, secret, sent)| Written { text: put(text), secret, read: Some((if text.contains("SIX") { SIX } else { at }.to_string(), sent)) });
        read.chain(not_read.into_iter().map(|(text, secret)| Written { text: put(text), secret, read: None })).collect()
    }

    /// The pieces of three signs of `secret`, as it is written and as it is meant, that stand in `said`.
    pub fn pieces_in(secret: &str, said: &str) -> Vec<String> {
        let meant = String::from_utf8_lossy(&super::plain(secret)).into_owned();
        let signs = |text: &str| text.chars().collect::<Vec<_>>();
        let of = |text: String| signs(&text).windows(3).map(|w| w.iter().collect::<String>()).filter(|w| said.contains(w.as_str())).collect::<Vec<_>>();
        [of(secret.to_string()), of(meant)].concat()
    }
}

#[cfg(test)]
mod tests {
    use super::forms::{pieces_in, written, Written, HERE};
    use super::*;

    fn by(host: &str, port: u16) -> Via {
        Via { host: host.into(), port, known_as: None }
    }

    /// The proxy `rules` have a connection to `host` go by, as it is said.
    fn way(rules: &Rules, host: &str) -> Option<String> {
        rules.via(host, 443).unwrap().map(|v| v.to_string())
    }

    #[test]
    fn a_proxy_is_read_as_settings_write_it_and_one_of_another_kind_is_not() {
        assert_eq!(proxy("proxy.example.org:8080"), Some(by("proxy.example.org", 8080)));
        assert_eq!(proxy(" http://proxy.example.org:3128/ "), Some(by("proxy.example.org", 3128)));
        assert_eq!(proxy("HTTP://192.0.2.7"), Some(by("192.0.2.7", 80)));
        assert_eq!(proxy("[2001:db8::7]:8080").map(|v| v.to_string()).as_deref(), Some("[2001:db8::7]:8080"));
        for other in ["", "socks5://proxy.example.org:1080", "https://proxy.example.org", "proxy.example.org:port", ":8080", "a b:80", "proxy.example.org:0"] {
            assert_eq!(proxy(other), None, "{other}");
        }
        // (a name and a password, sent as they are written, and never said)
        let known = proxy("http://ann:p%40ss@proxy.example.org:8080").unwrap();
        assert_eq!(known.known_as.as_deref(), Some("YW5uOnBAc3M="));
        for here in ["127.0.0.1", "LocalHost", "localhost.", "127.1", "127.0.1", "0x7f.1", "0177.0.0.1", "2130706433", "0.0.0.0", "0", "::1", "::", "::ffff:127.0.0.1", "::ffff:0.0.0.0"] {
            assert!(by(here, 4567).is_meno(4567), "{here}");
        }
        for there in ["10.1", "128.1", "127.1.example.org", "127.0.0.0.1", "1.2.3.256", "127.99999999999", "0x", "localhost.example.org", "::ffff:192.0.2.7", "2001:db8::1"] {
            assert!(!by(there, 4567).is_meno(4567), "{there}");
        }
        assert!(!by("127.0.0.1", 4568).is_meno(4567) && !by("proxy.example.org", 4567).is_meno(4567));
        assert_eq!(format!("{known} {known:?}"), "proxy.example.org:8080 proxy.example.org:8080 (with a name)");
    }

    #[test]
    fn of_every_way_a_name_and_a_password_are_written_the_proxy_alone_is_said_or_that_it_could_not_be_read() {
        let forms = written(HERE);
        assert!(forms.len() >= 60);
        for Written { text, secret, read } in &forms {
            let is = proxy(text);
            let sent = is.as_ref().map(|v| (v.to_string(), v.known_as.clone().map(|k| String::from_utf8(base64::engine::general_purpose::STANDARD.decode(k).unwrap()).unwrap())));
            assert_eq!(sent, read.clone().map(|(at, sent)| (at.to_string(), sent.map(str::to_string))), "{text}");
            // (as a variable, as Windows has it for all kinds of address or for one, as a Mac has it: said alike, and nothing of the secret)
            let one = from_variables(|n| (n == "HTTPS_PROXY").then(|| text.clone())).unwrap();
            assert_eq!(one.via("pypi.org", 443), is.as_ref().map(Some).ok_or(NotRead), "{text}");
            // (Windows' list is parted by semicolons and blanks: one with such a sign in its password is not read there, and
            // what one parts from it after its host is another proxy's)
            let parts = |c: char| c == ';' || c.is_whitespace();
            let parted = text.trim().rsplit_once('@').is_some_and(|(who, _)| who.contains(parts));
            let first = proxy(text.trim().split(parts).next().unwrap());
            assert_eq!(from_windows(text, "", "").via("pypi.org", 443), if parted { Err(NotRead) } else { first.as_ref().map(Some).ok_or(NotRead) }, "{text}");
            let mac = format!("<dictionary> {{\n  HTTPSEnable : 1\n  HTTPSPort : 9\n  HTTPSProxy : {}\n}}\n", text.trim());
            let at = text.trim();
            for rules in [one, from_windows(&format!("http=a.example.org:80;https={at}"), "", ""), from_windows(&format!("https={at};http=a.example.org:80"), "", ""), from_scutil(&mac)] {
                let said = match rules.via("pypi.org", 443) {
                    Ok(via) => format!("{via:?} {}", via.unwrap()),
                    Err(not_read) => {
                        assert_eq!(not_read.to_string(), "this computer's proxy setting could not be read");
                        not_read.to_string()
                    }
                };
                assert_eq!(pieces_in(secret, &said.replace(HERE, "")), Vec::<String>::new(), "{text}: {said}");
            }
        }
    }

    #[test]
    fn windows_settings_name_one_proxy_for_all_or_one_for_each_kind_and_what_goes_straight_there() {
        let rules = from_windows("proxy.example.org:8080", "*.lab.example.org;198.51.100.*;files.example.org;<local>;https://direct.example.org:443", "");
        let via = |host: &str| way(&rules, host);
        let there = Some("proxy.example.org:8080".to_string());
        assert_eq!([via("pypi.org"), via("github.com"), via("lab.example.org"), via("192.0.2.1")], [there.clone(), there.clone(), there.clone(), there]);
        for straight in ["a.lab.example.org", "B.LAB.example.org", "198.51.100.20", "files.example.org", "instrument", "direct.example.org"] {
            assert_eq!(via(straight), None, "{straight}");
        }
        // (this computer itself, whatever the settings say)
        for here in ["localhost", "127.0.0.1", "127.8.9.1", "::1", "app.localhost", "localhost.", "127.1", "::ffff:127.0.0.1"] {
            assert_eq!(way(&from_windows("proxy.example.org:8080", "", ""), here), None, "{here}");
        }
        assert_eq!(from_windows("http=a.example.org:80;https=b.example.org:8443;socks=c.example.org:1080", "", "").by, Some(Ok(by("b.example.org", 8443))));
        // (one for other kinds alone; none)
        assert_eq!(from_windows("http=a.example.org:80", "", ""), Rules::default());
        assert_eq!(from_windows("", "", ""), Rules::default());
        // (one a script finds: known, not read - unless one is named too)
        assert!(from_windows("", "", "http://proxy.example.org/proxy.pac").script);
        assert!(!from_windows("proxy.example.org:8080", "", "http://proxy.example.org/proxy.pac").script);
    }

    #[test]
    fn a_macs_settings_are_read_from_what_it_prints() {
        let said = "<dictionary> {\n  ExceptionsList : <array> {\n    0 : *.local\n    1 : 169.254/16\n    2 : files.example.org\n  }\n  ExcludeSimpleHostnames : 1\n  FTPPassive : 1\n  HTTPEnable : 1\n  HTTPPort : 80\n  HTTPProxy : a.example.org\n  HTTPSEnable : 1\n  HTTPSPort : 8443\n  HTTPSProxy : b.example.org\n}\n";
        let rules = from_scutil(said);
        let there = Some("b.example.org:8443".to_string());
        assert_eq!(way(&rules, "pypi.org"), there);
        for straight in ["printer.local", "169.254.3.4", "files.example.org", "instrument", "127.0.0.1"] {
            assert_eq!(way(&rules, straight), None, "{straight}");
        }
        assert_eq!(way(&rules, "169.253.3.4"), there);
        // (none; one set and not used; one a script finds)
        assert_eq!(from_scutil("<dictionary> {\n  FTPPassive : 1\n}\n"), Rules::default());
        assert_eq!(from_scutil("<dictionary> {\n  HTTPSEnable : 0\n  HTTPSPort : 8443\n  HTTPSProxy : b.example.org\n}\n"), Rules::default());
        // (its host and its port are fields of their own)
        for (host, port, shown) in [("2001:db8::7", "8443", "[2001:db8::7]:8443"), ("http://b.example.org/", "8443", "b.example.org:8443"), ("b.example.org", "", "b.example.org:80")] {
            let port = if port.is_empty() { String::new() } else { format!("  HTTPSPort : {port}\n") };
            assert_eq!(way(&from_scutil(&format!("<dictionary> {{\n  HTTPSEnable : 1\n{port}  HTTPSProxy : {host}\n}}\n")), "pypi.org").as_deref(), Some(shown));
        }
        for (host, port) in [("socks5://b.example.org", "1080"), ("b.example.org", "0"), ("b.example.org", "x"), ("b example org", "80")] {
            assert_eq!(from_scutil(&format!("<dictionary> {{\n  HTTPSEnable : 1\n  HTTPSPort : {port}\n  HTTPSProxy : {host}\n}}\n")).via("pypi.org", 443), Err(NotRead), "{host} {port}");
        }
        assert!(from_scutil("<dictionary> {\n  ProxyAutoConfigEnable : 1\n  ProxyAutoConfigURLString : http://proxy.example.org/proxy.pac\n}\n").script);
    }

    #[test]
    fn of_windows_list_the_one_for_https_is_read_else_the_one_for_all_and_socks_alone_is_said_not_to_be() {
        let by_it = |list: &str| from_windows(list, "", "").via("pypi.org", 443).map(|v| v.map(|v| v.to_string()));
        for (list, at) in [
            ("a.example.org:80;b.example.org:81", "a.example.org:80"),
            ("a.example.org:80 b.example.org:81", "a.example.org:80"),
            (" ;a.example.org:80; ", "a.example.org:80"),
            ("https = b.example.org:81", "b.example.org:81"),
            ("https= b.example.org:81;http =a.example.org:80", "b.example.org:81"),
            ("http = a.example.org:80 https =b.example.org:81", "b.example.org:81"),
            ("HTTPS=http://b.example.org:81/", "b.example.org:81"),
            ("a.example.org:80;https=b.example.org:81", "b.example.org:81"),
            ("http=https://a.example.org other.example.org", "other.example.org:80"),
            ("https=;http=a.example.org:80;other.example.org", "other.example.org:80"),
            ("socks=c.example.org:1080;https=b.example.org:81", "b.example.org:81"),
            (" ;http://jqx:Zqv7=x@b.example.org:81; ", "b.example.org:81"),
        ] {
            assert_eq!(by_it(list), Ok(Some(at.to_string())), "{list}");
        }
        // (one for all beside one with its kind, before it and after it: a name and a password go with their own proxy, and to no other)
        for (list, is) in [
            ("http=ann:pw@b.example.org:81;a.example.org:80", "a.example.org:80"),
            ("ann:pw@a.example.org:80;http=b.example.org:81", "ann:pw@a.example.org:80"),
            ("https=ann:pw@b.example.org:81;a.example.org:80", "ann:pw@b.example.org:81"),
            ("https=ann:pw@b.example.org:81;http=a.example.org:80", "ann:pw@b.example.org:81"),
            // (two without a kind: the first, with what it is known as)
            ("ann:pw@a.example.org:80;b.example.org:81", "ann:pw@a.example.org:80"),
            ("ann:pw@a.example.org:80 b.example.org:81", "ann:pw@a.example.org:80"),
            ("http=ann:pw@b.example.org:81;https=a.example.org:80", "a.example.org:80"),
        ] {
            assert_eq!(from_windows(list, "", "").by, Some(Ok(proxy(is).unwrap())), "{list}");
        }
        for list in ["", " ; ", "http=a.example.org:80", "http=a.example.org:80;https=;ftp=c.example.org:21", "https = "] {
            assert_eq!(by_it(list), Ok(None), "{list}");
        }
        for list in [
            "socks=c.example.org:1080",
            "http=a.example.org:80;socks=c.example.org:1080",
            "https=https://b.example.org:81",
            "https=socks://b.example.org:81",
            "telnet=b.example.org:81",
            // (parted within a password: what stands before is a piece of it)
            "https=http://jqx:2024;Zqv@b.example.org:81",
            "https=jqx:2024 Zqv@b.example.org:81",
            "http=a.example.org:80;http://jqx:2024;Zqv@b.example.org:81",
            "http=http://jqx:Zqv;pZw;24@a.example.org:80",
            "jqx:Zqv;http=24@b.example.org:81",
            "a.example.org:80;jqx:Zqv@c.example.org:82;http=b.example.org:81",
            // (none with its kind, and an `@` after the first: neither that, nor the last with all before it for a name and a password)
            "a.example.org:80;ann:pw@b.example.org:81",
            "a.example.org:80 ann:pw@b.example.org:81",
            "ann:pw@a.example.org:80;bob:pz@b.example.org:81",
            "http://jqx:Zq;v 7=x@b.example.org:81",
            // (and by what looks like the next with its kind: a port may be the beginning of a password)
            "ann:2024;http=pw@b.example.org:81",
            "https=ann:2024;http=pw@b.example.org:81",
            "ann:2024 http = pw@b.example.org:81",
            "ann:2024;ftp=p;socks=w@b.example.org:81",
            // (so neither is one that is a proxy, with a name and a password after it that are another's)
            "a.example.org:80;http=ann:pw@b.example.org:81",
            "a.example.org:80 http = ann:pw@b.example.org:81",
            "a.example.org:80;http=ann:p;w@b.example.org:81",
            "a.example.org:80;ftp=c.example.org:21;socks=ann:pw@b.example.org:81",
            "https=a.example.org:80;http=ann:pw@b.example.org:81",
            // (nor one with an `@` of its own after another, or before one: `24` or `ann:Zq` may be a piece of a password)
            "http=jqx:Zqv;24@a.example.org:80",
            "http=jqx:Zqv/7;24@a.example.org:80",
            "http=jqx:Zqv;https=24@a.example.org:80",
            "https=;Zqv24@a.example.org:80",
            "ann:Zq@Wv7;http=24@b.example.org:81",
            "https=ann:Zq@Wv7;http=24@b.example.org:81",
            "http=bob:pz@b.example.org:81;ann:pw@a.example.org:80",
            "a.example.org:80;https=ann:pw@b.example.org:81",
            // (the `@` not written as itself)
            "http=a.example.org:80;jqx:2024;Zqv%40b.example.org:81",
            "jqx:2024;Zqv\u{ff20}b.example.org:81",
        ] {
            assert_eq!(by_it(list), Err(NotRead), "{list}");
        }
    }

    #[test]
    fn a_password_with_what_parts_windows_list_in_it_is_never_taken_for_a_proxy() {
        // (one proxy, its name and password in two or three pieces, each of which would do as a proxy with its port)
        let parted = [";", " ", "; ", ";http=", ";HTTPS=", ";ftp=", " socks=", " https = ", ";gopher="];
        for of in ["", "http=", "https=", "socks="] {
            for first in parted {
                for then in parted.into_iter().map(Some).chain([None]) {
                    let more = then.map(|t| format!("{t}2025:26")).unwrap_or_default();
                    // (and one with an `@` of its own, before what parts it or after)
                    for (name, end) in [("jqx:2024", ""), ("jqx:20@24", ""), ("jqx:2024", "Zq@Wv7"), ("jqx:20/24", ""), ("jqx:2024", "Zq/Wv7")] {
                        let list = format!("{of}{name}{first}Zqv:81{more}{end}@b.example.org:82");
                        let rules = from_windows(&list, "", "");
                        assert!(matches!(rules.via("pypi.org", 443), Err(NotRead) | Ok(None)), "{list}: {rules:?}");
                    }
                }
            }
        }
    }

    #[test]
    fn an_exception_is_of_its_kind_of_address_and_of_its_port_where_it_says_one() {
        let goes = |rules: &Rules, host: &str, port: u16| rules.via(host, port).unwrap().is_some();
        // (Windows' own: what is for http alone says nothing of https)
        let rules = from_windows("b.example.org:81", "http://files.example.org;http://*;ftp://*;https://data.example.org/;lab.example.org:8443;*.example.net:443 [2001:db8::7]:443;2001:db8::8", "");
        for (host, port) in [("data.example.org", 443), ("data.example.org", 8443), ("lab.example.org", 8443), ("a.example.net", 443), ("2001:db8::7", 443), ("2001:db8::8", 443)] {
            assert!(!goes(&rules, host, port), "{host} {port}");
        }
        for (host, port) in [("files.example.org", 443), ("pypi.org", 443), ("lab.example.org", 443), ("a.example.net", 8443), ("2001:db8::7", 8443)] {
            assert!(goes(&rules, host, port), "{host} {port}");
        }
        // (the variables')
        let rules = Rules::of("b.example.org:81", "files.example.org:443, .example.net:8443\t*.example.com 198.51.100.0/24 [2001:db8::7]:443,2001:db8::8");
        for (host, port) in [("files.example.org", 443), ("eu.files.example.org", 443), ("a.example.net", 8443), ("a.example.com", 443), ("198.51.100.7", 443), ("2001:db8::7", 443), ("2001:db8::8", 8443)] {
            assert!(!goes(&rules, host, port), "{host} {port}");
        }
        for (host, port) in [("files.example.org", 8443), ("a.example.net", 443), ("198.51.101.7", 443), ("2001:db8::7", 8443), ("pypi.org", 443)] {
            assert!(goes(&rules, host, port), "{host} {port}");
        }
        assert!(!goes(&Rules::of("b.example.org:81", "*:8443"), "pypi.org", 8443) && goes(&Rules::of("b.example.org:81", "*:8443"), "pypi.org", 443));
    }

    #[test]
    fn what_a_variable_says_and_cannot_be_read_is_said_and_one_set_to_nothing_is_as_one_not_set() {
        let system = || from_windows("system.example.org:80", "lab.example.org", "");
        let by = |set: &[(&str, &str)]| Rules::by(|name| set.iter().find(|(n, _)| *n == name).map(|(_, v)| v.to_string()), system);
        let to = |rules: &Rules, host: &str| rules.via(host, 443).map(|v| v.map(|v| v.to_string()));
        let at = |host: &str| Ok(Some(host.to_string()));
        // (another kind of proxy, though another variable or the system names one that could be used)
        for not_read in ["socks5://a.example.org:1080", "https://a.example.org:443", "a b", "\u{fffd}"] {
            for set in [&[("HTTPS_PROXY", not_read), ("ALL_PROXY", "b.example.org:80")][..], &[("https_proxy", not_read)][..], &[("ALL_PROXY", not_read)][..]] {
                assert_eq!(to(&by(set), "pypi.org"), Err(NotRead), "{set:?}");
            }
        }
        // (excepted, it does not go by it all the same)
        assert_eq!(to(&by(&[("HTTPS_PROXY", "socks5://a.example.org:1080"), ("NO_PROXY", "pypi.org")]), "pypi.org"), Ok(None));
        assert_eq!(to(&by(&[("HTTPS_PROXY", ""), ("https_proxy", "a.example.org:80")]), "pypi.org"), at("a.example.org:80"));
        assert_eq!(to(&by(&[("HTTPS_PROXY", " "), ("https_proxy", ""), ("ALL_PROXY", "b.example.org:80")]), "pypi.org"), at("b.example.org:80"));
        assert_eq!(to(&by(&[("HTTPS_PROXY", "")]), "pypi.org"), at("system.example.org:80"));
        // (`NO_PROXY` alone: with what the system excepts)
        let alone = by(&[("NO_PROXY", "files.example.org")]);
        assert_eq!([to(&alone, "files.example.org"), to(&alone, "lab.example.org"), to(&alone, "pypi.org")], [Ok(None), Ok(None), at("system.example.org:80")]);
        // (the system's own not read)
        let unknown = Rules::by(|_| None, Rules::not_read);
        assert_eq!([to(&unknown, "pypi.org"), to(&unknown, "127.0.0.1")], [Err(NotRead), Ok(None)]);
    }

    #[test]
    fn a_macs_proxy_of_another_kind_alone_is_said_not_to_be_read() {
        let of = |lines: &str| from_scutil(&format!("<dictionary> {{\n{lines}}}\n")).via("pypi.org", 443).map(|v| v.map(|v| v.to_string()));
        let socks = "  SOCKSEnable : 1\n  SOCKSPort : 1080\n  SOCKSProxy : c.example.org\n";
        assert_eq!(of(socks), Err(NotRead));
        assert_eq!(of(&format!("  HTTPSEnable : 1\n  HTTPSPort : 81\n  HTTPSProxy : b.example.org\n{socks}")), Ok(Some("b.example.org:81".into())));
        assert_eq!(of("  HTTPSEnable : 1\n"), Err(NotRead));
        assert_eq!(of("  HTTPEnable : 1\n  HTTPPort : 80\n  HTTPProxy : a.example.org\n  SOCKSEnable : 0\n"), Ok(None));
    }

    #[test]
    fn of_a_macs_settings_those_in_use_are_read_and_none_kept_for_one_of_its_networks() {
        // (the settings in use, before and after a list that has each network's own, with the same keys)
        let own = "  HTTPSEnable : 1\n  HTTPSPort : 8443\n  HTTPSProxy : used.example.org\n  ExceptionsList : <array> {\n    0 : files.example.org\n  }\n";
        let scoped = "  __SCOPED__ : <dictionary> {\n    en0 : <dictionary> {\n      ExceptionsList : <array> {\n        0 : *.example.net\n      }\n      ExcludeSimpleHostnames : 1\n      HTTPSEnable : 0\n      HTTPSPort : 1111\n      HTTPSProxy : other.example.org\n    }\n    HTTPSEnable : 0\n    HTTPSProxy : other.example.org\n  }\n";
        for said in [format!("<dictionary> {{\n{own}{scoped}}}\n"), format!("<dictionary> {{\n{scoped}{own}}}\n")] {
            let rules = from_scutil(&said);
            assert_eq!([way(&rules, "pypi.org"), way(&rules, "a.example.net"), way(&rules, "instrument")], [(); 3].map(|_| Some("used.example.org:8443".to_string())), "{said}");
            assert_eq!(way(&rules, "files.example.org"), None, "{said}");
        }
        // (one set for a network not in use alone: none)
        assert_eq!(from_scutil(&format!("<dictionary> {{\n{}  FTPPassive : 1\n}}\n", scoped.replace("HTTPSEnable : 0", "HTTPSEnable : 1"))), Rules::default());
    }

    #[test]
    fn the_variables_programs_share_are_read_first_in_either_case() {
        let of = |set: &[(&str, &str)]| {
            let set: Vec<(String, String)> = set.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect();
            from_variables(move |name| set.iter().find(|(k, _)| k == name).map(|(_, v)| v.clone()))
        };
        assert_eq!(of(&[]), None);
        assert_eq!(of(&[("HTTPS_PROXY", " ")]), None);
        assert_eq!(of(&[("HTTP_PROXY", "http://a.example.org:80")]), None);
        // (one that cannot be read is not passed over for what else is set)
        assert_eq!(of(&[("ALL_PROXY", "socks5://a.example.org:1080")]).unwrap().via("pypi.org", 443), Err(NotRead));
        assert_eq!(of(&[("https_proxy", "http://b.example.org:3128"), ("ALL_PROXY", "http://a.example.org:80")]).unwrap().by, Some(Ok(by("b.example.org", 3128))));
        let rules = of(&[("ALL_PROXY", "a.example.org:80"), ("NO_PROXY", "example.net, .example.com,198.51.0.0/16,*.example.edu")]).unwrap();
        for straight in ["example.net", "files.example.net", "example.com", "a.example.com", "198.51.3.4", "a.example.edu"] {
            assert_eq!(way(&rules, straight), None, "{straight}");
        }
        for by_it in ["notexample.net", "198.52.3.4", "pypi.org"] {
            assert!(way(&rules, by_it).is_some(), "{by_it}");
        }
        assert_eq!(way(&of(&[("ALL_PROXY", "a.example.org:80"), ("NO_PROXY", "*")]).unwrap(), "pypi.org"), None);
    }

    #[test]
    fn a_pattern_holds_each_part_in_its_turn() {
        for (pattern, host, holds) in [("*", "pypi.org", true), ("*.org", "pypi.org", true), ("*.org", "org", false), ("py*.org", "pypi.org", true), ("p*i*g", "pypi.org", true), ("p*x*g", "pypi.org", false), ("pypi.org", "pypi.org", true), ("pypi.org", "a.pypi.org", false), ("198.51.100.*", "198.51.100.1", true), ("a*a", "a", false)] {
            assert_eq!(like(pattern, host), holds, "{pattern} {host}");
        }
    }

    #[test]
    fn this_computers_settings_are_read_without_harm() {
        // (whatever they are here)
        let _ = Rules::read();
        let _ = from_system();
    }
}
