//! The proxy this computer's own settings send connections by, where they
//! name one: an institute's or a company's network lets nothing out
//! otherwise. Meno's proxy (net.rs) opens each connection it carries by it,
//! having decided first, as ever, whether the connection may be made at all.
//!
//! Read as each connection is made, so that a computer moved from one
//! network to another needs no restart: from the variables programs share
//! (`HTTPS_PROXY`, `ALL_PROXY`, `NO_PROXY`), where Meno was started with
//! them; else from the system - Windows' proxy settings of the person, the
//! Mac's of the network in use. Only a proxy spoken to in plain HTTP, as
//! those settings name. One found by a script is not (`Rules::script`): a
//! connection that then fails says so.
//!
//! A connection to this computer itself never goes by a proxy.

use std::fmt;
use std::net::IpAddr;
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
    /// Whether it is Meno's own proxy, at `port` of this computer: Meno started by something of its own, with the variables that has.
    pub fn is_meno(&self, port: u16) -> bool {
        self.port == port && (self.host.eq_ignore_ascii_case("localhost") || self.host.parse::<IpAddr>().is_ok_and(|a| a.is_loopback()))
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
    by: Option<Via>,
    except: Vec<Except>,
    /// Whether the settings have a script find the proxy, and name none themselves.
    pub script: bool,
}

impl Rules {
    /// As this computer has them now.
    pub fn read() -> Self {
        from_variables(|name| std::env::var(name).ok()).unwrap_or_else(from_system)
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

    /// The proxy a connection to `host` goes by; none, straight there.
    pub fn via(&self, host: &str) -> Option<&Via> {
        let by = self.by.as_ref()?;
        let host = host.trim_end_matches('.').to_ascii_lowercase();
        let address = host.parse::<IpAddr>().ok();
        if host == "localhost" || host.ends_with(".localhost") || address.is_some_and(|a| a.is_loopback()) {
            return None;
        }
        let excepted = self.except.iter().any(|e| match e {
            Except::Local => address.is_none() && !host.contains('.'),
            Except::Like(pattern) => like(pattern, &host),
            Except::Under(name) => host == *name || host.strip_suffix(name.as_str()).is_some_and(|h| h.ends_with('.')),
            Except::Net(net, bits) => address.is_some_and(|a| within(a, *net, *bits)),
        });
        if excepted { None } else { Some(by) }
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

/// A proxy as settings write it: `proxy.example.org:8080`, or `http://name:password@proxy.example.org:8080/`. None,
/// where it is of another kind than one spoken to in plain HTTP.
fn proxy(text: &str) -> Option<Via> {
    let text = text.trim();
    let text = match text.split_once("://") {
        Some((scheme, rest)) if scheme.eq_ignore_ascii_case("http") => rest,
        Some(_) => return None,
        None => text,
    };
    let text = text.split(['/', '?', '#']).next()?;
    let (who, at) = match text.rsplit_once('@') {
        Some((who, at)) => (Some(who), at),
        None => (None, text),
    };
    let (host, port) = crate::net::split_host_port(at, 80)?;
    if host.is_empty() || port == 0 || !host.bytes().all(|b| b.is_ascii_alphanumeric() || b"-._:".contains(&b)) {
        return None;
    }
    let known_as = who.map(|who| {
        let (name, password) = who.split_once(':').unwrap_or((who, ""));
        let mut both = plain(name);
        both.push(b':');
        both.extend(plain(password));
        base64::engine::general_purpose::STANDARD.encode(both)
    });
    Some(Via { host, port, known_as })
}

/// What `text` says with its `%40`s read.
fn plain(text: &str) -> Vec<u8> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let read = (bytes[i] == b'%').then(|| text.get(i + 1..i + 3)).flatten().and_then(|h| u8::from_str_radix(h, 16).ok());
        out.push(read.unwrap_or(bytes[i]));
        i += if read.is_some() { 3 } else { 1 };
    }
    out
}

/// The rules the variables programs share say, where one names a proxy: `HTTPS_PROXY`, else `ALL_PROXY`, and
/// `NO_PROXY`'s names - each, and every name under it.
fn from_variables(of: impl Fn(&str) -> Option<String>) -> Option<Rules> {
    let said = |name: &str| of(name).or_else(|| of(&name.to_ascii_lowercase())).filter(|v| !v.trim().is_empty());
    let by = proxy(&said("HTTPS_PROXY").or_else(|| said("ALL_PROXY"))?)?;
    let except = said("NO_PROXY")
        .unwrap_or_default()
        .split([',', ' '])
        .map(|e| e.trim().to_ascii_lowercase())
        .filter(|e| !e.is_empty())
        .map(|e| match e.as_str() {
            "*" => Except::Like(e),
            _ => network(&e).unwrap_or_else(|| Except::Under(e.trim_start_matches("*.").trim_start_matches('.').to_string())),
        })
        .collect();
    Some(Rules { by: Some(by), except, script: false })
}

/// The rules Windows' settings say: the proxy used, if one is - one for all, or one for each kind of address
/// (`http=a:80;https=b:8080`) - what goes straight there (`*.example.org;198.51.100.*;<local>`), and a script's address.
#[cfg_attr(not(windows), allow(dead_code))]
fn from_windows(server: &str, except: &str, script: &str) -> Rules {
    let named = if server.contains('=') {
        server.split([';', ' ']).filter_map(|e| e.split_once('=')).find(|(kind, _)| kind.trim().eq_ignore_ascii_case("https")).map(|(_, at)| at)
    } else {
        Some(server)
    };
    let by = named.and_then(proxy);
    let except = except
        .split([';', ' ', '\t', '\r', '\n'])
        .map(|e| e.trim().to_ascii_lowercase())
        .filter(|e| !e.is_empty())
        .filter_map(|e| match e.as_str() {
            "<local>" => Some(Except::Local),
            e if e.starts_with('<') => None,
            e => Some(Except::Like(e.split_once("://").map_or(e, |(_, rest)| rest).trim_end_matches(":443").to_string())),
        })
        .collect();
    Rules { script: by.is_none() && !script.trim().is_empty(), by, except }
}

/// The rules a Mac's `scutil --proxy` prints: a key and its value a line, the exceptions a list of theirs.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn from_scutil(said: &str) -> Rules {
    let mut keys = std::collections::HashMap::new();
    let mut except = Vec::new();
    for line in said.lines() {
        let Some((key, value)) = line.split_once(" : ") else { continue };
        let (key, value) = (key.trim(), value.trim());
        if key.bytes().all(|b| b.is_ascii_digit()) {
            let e = value.to_ascii_lowercase();
            except.push(network(&e).unwrap_or(Except::Like(e)));
        } else {
            keys.insert(key, value);
        }
    }
    let on = |key: &str| keys.get(key) == Some(&"1");
    let by = match (on("HTTPSEnable"), keys.get("HTTPSProxy")) {
        (true, Some(host)) => proxy(&match keys.get("HTTPSPort") {
            Some(port) => format!("{host}:{port}"),
            None => host.to_string(),
        }),
        _ => None,
    };
    if on("ExcludeSimpleHostnames") {
        except.push(Except::Local);
    }
    Rules { script: by.is_none() && (on("ProxyAutoConfigEnable") || on("ProxyAutoDiscoveryEnable")), by, except }
}

#[cfg(windows)]
fn from_system() -> Rules {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{GlobalFree, HGLOBAL};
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
    if unsafe { WinHttpGetIEProxyConfigForCurrentUser(&mut set) }.is_err() {
        return Rules::default();
    }
    from_windows(&taken(set.lpszProxy), &taken(set.lpszProxyBypass), &taken(set.lpszAutoConfigUrl))
}

#[cfg(target_os = "macos")]
fn from_system() -> Rules {
    // (the system's own program for it, by its place: the settings of the network in use, as they are now)
    match std::process::Command::new("/usr/sbin/scutil").arg("--proxy").stdin(std::process::Stdio::null()).output() {
        Ok(out) if out.status.success() => from_scutil(&String::from_utf8_lossy(&out.stdout)),
        _ => Rules::default(),
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
fn from_system() -> Rules {
    Rules::default()
}

/// A connection to `to` (`host:port`) opened by the proxy: what it carries from then on goes to `to` and comes from it.
/// Why not, in words for the record, where the proxy is not there or does not let it.
pub async fn open(via: &Via, to: &str) -> Result<TcpStream, String> {
    let mut stream = TcpStream::connect((via.host.as_str(), via.port)).await.map_err(|e| format!("this computer's proxy, {via}, could not be reached: {e}"))?;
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

#[cfg(test)]
mod tests {
    use super::*;

    fn by(host: &str, port: u16) -> Via {
        Via { host: host.into(), port, known_as: None }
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
        assert!(by("127.0.0.1", 4567).is_meno(4567) && by("LocalHost", 4567).is_meno(4567));
        assert!(!by("127.0.0.1", 4568).is_meno(4567) && !by("proxy.example.org", 4567).is_meno(4567));
        assert_eq!(format!("{known} {known:?}"), "proxy.example.org:8080 proxy.example.org:8080 (with a name)");
    }

    #[test]
    fn windows_settings_name_one_proxy_for_all_or_one_for_each_kind_and_what_goes_straight_there() {
        let rules = from_windows("proxy.example.org:8080", "*.lab.example.org;198.51.100.*;files.example.org;<local>;https://direct.example.org:443", "");
        let via = |host: &str| rules.via(host).map(|v| v.to_string());
        let there = Some("proxy.example.org:8080".to_string());
        assert_eq!([via("pypi.org"), via("github.com"), via("lab.example.org"), via("192.0.2.1")], [there.clone(), there.clone(), there.clone(), there]);
        for straight in ["a.lab.example.org", "B.LAB.example.org", "198.51.100.20", "files.example.org", "instrument", "direct.example.org"] {
            assert_eq!(via(straight), None, "{straight}");
        }
        // (this computer itself, whatever the settings say)
        for here in ["localhost", "127.0.0.1", "127.8.9.1", "::1", "app.localhost", "localhost."] {
            assert_eq!(from_windows("proxy.example.org:8080", "", "").via(here), None, "{here}");
        }
        assert_eq!(from_windows("http=a.example.org:80;https=b.example.org:8443;socks=c.example.org:1080", "", "").by, Some(by("b.example.org", 8443)));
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
        assert_eq!(rules.via("pypi.org"), Some(&by("b.example.org", 8443)));
        for straight in ["printer.local", "169.254.3.4", "files.example.org", "instrument", "127.0.0.1"] {
            assert_eq!(rules.via(straight), None, "{straight}");
        }
        assert_eq!(rules.via("169.253.3.4"), Some(&by("b.example.org", 8443)));
        // (none; one set and not used; one a script finds)
        assert_eq!(from_scutil("<dictionary> {\n  FTPPassive : 1\n}\n"), Rules::default());
        assert_eq!(from_scutil("<dictionary> {\n  HTTPSEnable : 0\n  HTTPSPort : 8443\n  HTTPSProxy : b.example.org\n}\n"), Rules::default());
        assert!(from_scutil("<dictionary> {\n  ProxyAutoConfigEnable : 1\n  ProxyAutoConfigURLString : http://proxy.example.org/proxy.pac\n}\n").script);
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
        assert_eq!(of(&[("ALL_PROXY", "socks5://a.example.org:1080")]), None);
        assert_eq!(of(&[("https_proxy", "http://b.example.org:3128"), ("ALL_PROXY", "http://a.example.org:80")]).unwrap().by, Some(by("b.example.org", 3128)));
        let rules = of(&[("ALL_PROXY", "a.example.org:80"), ("NO_PROXY", "example.net, .example.com,198.51.0.0/16,*.example.edu")]).unwrap();
        for straight in ["example.net", "files.example.net", "example.com", "a.example.com", "198.51.3.4", "a.example.edu"] {
            assert_eq!(rules.via(straight), None, "{straight}");
        }
        for by_it in ["notexample.net", "198.52.3.4", "pypi.org"] {
            assert!(rules.via(by_it).is_some(), "{by_it}");
        }
        assert_eq!(of(&[("ALL_PROXY", "a.example.org:80"), ("NO_PROXY", "*")]).unwrap().via("pypi.org"), None);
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
