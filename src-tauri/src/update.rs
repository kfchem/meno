//! Keeping Meno up to date, by itself: a newer Meno is looked for on the
//! project's GitHub Releases, downloaded in the background, and installed
//! as Meno quits - or when the user asks to restart into it.
//!
//! It goes on the network only as Meno's network lets it (net.rs): as a
//! task with the "app-update" purpose - refused when Meno is offline, or
//! until the user has allowed it - whose requests go through Meno's proxy,
//! to the hosts its consent named alone, so that each connection is shown
//! as it is made and kept on the record.
//! The download is checked against the signing key in tauri.conf.json
//! before anything is installed. A development build, one made to be tried
//! before a release (`made_to_try`), and a Meno Windows started for Office
//! neither look nor install.
//!
//! On Windows an update waits for Meno's jobs: installing ends every process
//! of Meno's executable, the jobs' runners among them, so while any job
//! waits or runs it is installed neither as Meno quits nor by a restart into
//! it - at a later quit, with none (docs/WORKFLOWS.md, *When Meno closes*).

use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::net::Net;

/// The purpose Meno's network knows updating by.
pub const PURPOSE: &str = "app-update";

/// Where the updater is, as the page shows it ("update:state").
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateState {
    /// This Meno's version.
    pub current: String,
    /// "idle", "checking", "downloading", "ready" (installed as Meno quits),
    /// "current" (nothing newer), "failed", or "unavailable" (this Meno
    /// does not update itself).
    pub phase: &'static str,
    /// The newer version, once one is found.
    pub version: Option<String>,
    /// What its release says about it.
    pub notes: Option<String>,
    /// When GitHub was last asked (milliseconds since the epoch).
    pub checked: Option<u64>,
    /// Why the last look failed.
    pub error: Option<String>,
    /// How many jobs wait or run that installing the update downloaded
    /// would stop: it waits for them (`INSTALL_STOPS_JOBS`).
    pub held: u32,
}

/// The updater's state, managed by the app.
pub struct Updates {
    /// Whether this Meno updates itself (`updates_itself`).
    itself: bool,
    state: Mutex<UpdateState>,
    /// A newer Meno, downloaded and checked, waiting to be installed.
    ready: Mutex<Option<(Update, Vec<u8>)>>,
    /// Whether a look is under way.
    busy: AtomicBool,
    /// Whether Meno is quitting to restart into the update (`update_restart`):
    /// set only as the window is left for good.
    restart: AtomicBool,
}

impl Updates {
    pub fn new(current: String) -> Self {
        let itself = updates_itself(&current);
        let phase = if itself { "idle" } else { "unavailable" };
        Self {
            itself,
            state: Mutex::new(UpdateState { current, phase, version: None, notes: None, checked: None, error: None, held: 0 }),
            ready: Mutex::new(None),
            busy: AtomicBool::new(false),
            restart: AtomicBool::new(false),
        }
    }
}

/// Whether this Meno, of `version`, updates itself: not a development build,
/// not one made to be tried, and not one Windows started for Office (it goes
/// again as the document is done).
fn updates_itself(version: &str) -> bool {
    #[cfg(windows)]
    if crate::ole::started_for_office() {
        return false;
    }
    !cfg!(debug_assertions) && !made_to_try(version)
}

/// Whether `version` is that of a Meno made to be tried before a release,
/// from any branch: its last number is 99, which no release has
/// (docs/RELEASING.md). It stays the Meno it was made as while it is tried,
/// and asks nothing about keeping itself up to date.
fn made_to_try(version: &str) -> bool {
    // (what follows a hyphen or a plus is no part of its three numbers)
    let numbers = version.split(['-', '+']).next().unwrap_or(version);
    numbers.split('.').nth(2) == Some("99")
}

/// Whether installing an update stops Meno's jobs. On Windows the installer
/// ends every process of Meno's executable before it puts the new one in
/// place - the jobs' runners among them (`Meno.exe --job`), and with each
/// the program it runs, which its job object takes with it (jobs.rs). On a
/// Mac a runner goes on from the executable it was started from.
const INSTALL_STOPS_JOBS: bool = cfg!(windows);

/// How many jobs an update waits for: those waiting or running
/// (`under_way`, counted only where it matters), where installing stops
/// them; none elsewhere.
fn waits_for(install_stops_jobs: bool, under_way: impl FnOnce() -> u32) -> u32 {
    if install_stops_jobs {
        under_way()
    } else {
        0
    }
}

/// How many jobs the update downloaded waits for now.
fn held_now(app: &AppHandle) -> u32 {
    waits_for(INSTALL_STOPS_JOBS, || crate::jobs::under_way_now(app))
}

fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Changes the state - with how many jobs an update downloaded waits for,
/// as they are now - without telling the page.
fn changed(app: &AppHandle, change: impl FnOnce(&mut UpdateState)) -> UpdateState {
    let updates = app.state::<Updates>();
    let mut s = updates.state.lock().unwrap();
    change(&mut s);
    s.held = if s.phase == "ready" { held_now(app) } else { 0 };
    s.clone()
}

/// Changes the state, and tells the page.
fn set(app: &AppHandle, change: impl FnOnce(&mut UpdateState)) -> UpdateState {
    let state = changed(app, change);
    let _ = app.emit("update:state", state.clone());
    state
}

/// Where the updater is - and, with an update downloaded, how many jobs it
/// waits for now: the page asks again while one is ready.
#[tauri::command]
pub fn update_state(app: AppHandle) -> UpdateState {
    changed(&app, |_| {})
}

/// Asks GitHub for a newer Meno, through Meno's network - to the hosts the
/// consent to keep Meno up to date named (`hosts`, lib/update.ts) alone -
/// and downloads it when there is one, to be installed as Meno quits.
#[tauri::command]
pub async fn update_check(app: AppHandle, hosts: Option<Vec<String>>) -> UpdateState {
    let updates = app.state::<Updates>();
    if !updates.itself || updates.ready.lock().unwrap().is_some() || updates.busy.swap(true, Ordering::SeqCst) {
        return updates.state.lock().unwrap().clone();
    }
    let state = look(&app, hosts).await;
    app.state::<Updates>().busy.store(false, Ordering::SeqCst);
    state
}

async fn look(app: &AppHandle, hosts: Option<Vec<String>>) -> UpdateState {
    let failed = |app: &AppHandle, e: String| {
        set(app, |s| {
            s.phase = "failed";
            s.error = Some(e);
        })
    };
    // (refused here when Meno is offline, or updating is not allowed)
    let task = match app.state::<Net>().begin(PURPOSE, "Keeping Meno up to date", hosts) {
        Ok(task) => task,
        Err(e) => return failed(app, e),
    };
    set(app, |s| {
        s.phase = "checking";
        s.error = None;
    });
    let Some(proxy) = task.proxy_url().and_then(|p| tauri::Url::parse(&p).ok()) else {
        return failed(app, "Meno's network is not up".into());
    };
    let updater = match app.updater_builder().proxy(proxy).build() {
        Ok(updater) => updater,
        Err(e) => return failed(app, e.to_string()),
    };
    let found = updater.check().await;
    set(app, |s| s.checked = Some(now_ms()));
    let update = match found {
        Ok(Some(update)) => update,
        // (nothing newer - or no release published at all yet: the endpoint
        // answered, with nothing to offer)
        Ok(None) | Err(tauri_plugin_updater::Error::ReleaseNotFound) => {
            task.finish(true);
            return set(app, |s| s.phase = "current");
        }
        Err(e) => {
            task.finish(false);
            return failed(app, e.to_string());
        }
    };
    set(app, |s| {
        s.phase = "downloading";
        s.version = Some(update.version.clone());
        s.notes = update.body.clone();
    });
    // (checked against the signing key as it is downloaded)
    match update.download(|_, _| {}, || {}).await {
        Ok(bytes) => {
            task.finish(true);
            *app.state::<Updates>().ready.lock().unwrap() = Some((update, bytes));
            set(app, |s| s.phase = "ready")
        }
        Err(e) => {
            task.finish(false);
            failed(app, e.to_string())
        }
    }
}

/// Whether the user may restart into the update downloaded now: refused
/// while jobs wait or run that installing would stop. Asked as *Restart now*
/// is pressed, before the window is closed (lib/update.ts).
#[tauri::command]
pub fn update_restart_check(app: AppHandle) -> Result<(), String> {
    let held = set(&app, |_| {}).held;
    if held > 0 {
        let jobs = if held == 1 { "a job waits or runs".to_string() } else { format!("{held} jobs wait or run") };
        return Err(format!("{jobs}: installing the update would stop {}", if held == 1 { "it" } else { "them" }));
    }
    Ok(())
}

/// Meno restarts into the update downloaded: it quits - the update installed
/// as it does (`install_on_exit`) - and is started again. The page asks for
/// this once its window is left for good, any unsaved work asked about
/// first (lib/update.ts, `windowLeft`).
///
/// Meno is started again by the quit itself (Tauri's restart, as the quit
/// ends), not by the install: so it starts again whatever the install comes
/// to - the new version once it went in; the version it was where it could
/// not (a job begun since, an install refused). On Windows the installer
/// starts the new Meno itself, this process having ended for it.
#[tauri::command]
pub fn update_restart(app: AppHandle) {
    app.state::<Updates>().restart.store(true, Ordering::SeqCst);
    app.request_restart();
}

/// What becomes of the update downloaded as Meno quits.
#[derive(Debug, PartialEq)]
enum AtQuit {
    /// Nothing: none downloaded, or jobs wait or run that installing would
    /// stop (it goes in at a later quit, downloaded again after Meno next
    /// starts).
    Nothing,
    /// Installed - quietly - and, on Windows, Meno started again by the
    /// installer when `started_again`.
    Install { started_again: bool },
}

/// What becomes of the update as Meno quits: `ready` whether one is
/// downloaded, `held` how many jobs it waits for (asked only with one
/// ready), `restart` whether the user restarts into it.
fn at_quit(ready: bool, held: impl FnOnce() -> u32, restart: bool) -> AtQuit {
    if !ready || held() > 0 {
        AtQuit::Nothing
    } else {
        AtQuit::Install { started_again: restart }
    }
}

/// As Meno quits: the update downloaded, if there is one, is installed -
/// quietly. Starting Meno again, where the user restarts into it, is the
/// quit's own (`update_restart`).
pub fn install_on_exit(app: &AppHandle) {
    let updates = app.state::<Updates>();
    if !updates.itself {
        return;
    }
    let ready = updates.ready.lock().unwrap().is_some();
    let AtQuit::Install { started_again } = at_quit(ready, || held_now(app), updates.restart.load(Ordering::SeqCst)) else { return };
    let Some((update, bytes)) = updates.ready.lock().unwrap().take() else { return };
    // (on Windows the installer is started and this process ends here)
    if let Err(e) = update.restart_after_install(started_again).install(bytes) {
        crate::logfile::logged!("the update could not be installed: {e}");
    }
}

/// What updating leaves behind, taken away (Windows). The updater writes
/// the installer into a folder of its own in the temporary directory -
/// "Meno-0.1.2-updater-sAjw4i", holding "Meno-0.1.2-installer.exe" - and
/// Meno ends at once to let it run, so nothing removes it: some 17 MB an
/// update. A Meno that updates itself clears those folders as it starts:
/// only folders named so, holding nothing but that installer, and only once
/// they are some minutes old.
#[cfg(windows)]
pub fn tidy_after_updates(app: &AppHandle) {
    if !app.state::<Updates>().itself {
        return;
    }
    let name = app.package_info().name.clone();
    std::thread::spawn(move || tidy_in(&std::env::temp_dir(), &name, LEFT_FOR));
}

/// How long an update's folder is left alone: its installer may still be
/// running, or about to be started by another Meno.
#[cfg(windows)]
const LEFT_FOR: std::time::Duration = std::time::Duration::from_secs(10 * 60);

/// Takes away, from `dir`, the folders updates of `app` left there that are
/// older than `older_than`. What cannot be removed (an installer still
/// running) stays for another time.
#[cfg(windows)]
fn tidy_in(dir: &std::path::Path, app: &str, older_than: std::time::Duration) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(version) = name.to_str().and_then(|n| left_by_an_update(n, app)) else { continue };
        let path = entry.path();
        // (a folder, not a link to one)
        let Ok(meta) = std::fs::symlink_metadata(&path) else { continue };
        let age = meta.modified().ok().map(|m| m.elapsed().unwrap_or_default());
        if !meta.is_dir() || !age.is_some_and(|age| age >= older_than) {
            continue;
        }
        let installers = [format!("{app}-{version}-installer.exe"), format!("{app}-{version}-installer.msi")];
        let Ok(inside) = std::fs::read_dir(&path) else { continue };
        let inside: Vec<_> = inside.flatten().collect();
        let only_the_installer = inside.iter().all(|f| {
            f.file_type().is_ok_and(|t| t.is_file()) && installers.iter().any(|i| f.file_name() == i.as_str())
        });
        if !only_the_installer {
            continue;
        }
        for f in &inside {
            let _ = std::fs::remove_file(f.path());
        }
        let _ = std::fs::remove_dir(&path);
    }
}

/// The version an update's folder was made for, when `name` is one:
/// "<app>-<version>-updater-<random letters and digits>".
#[cfg(windows)]
fn left_by_an_update<'a>(name: &'a str, app: &str) -> Option<&'a str> {
    let rest = name.strip_prefix(app)?.strip_prefix('-')?;
    let (version, random) = rest.rsplit_once("-updater-")?;
    let a_version = version.starts_with(|c: char| c.is_ascii_digit())
        && version.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+'));
    let random = !random.is_empty() && random.chars().all(|c| c.is_ascii_alphanumeric());
    (a_version && random).then_some(version)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_development_build_does_not_update_itself() {
        // (tests are built with debug assertions, as a development build is)
        let updates = Updates::new("0.1.0".into());
        let state = updates.state.lock().unwrap();
        assert_eq!((state.phase, state.current.as_str(), state.held), ("unavailable", "0.1.0", 0));
        assert!(updates.ready.lock().unwrap().is_none());
    }

    #[test]
    fn a_meno_made_to_be_tried_is_told_by_its_last_number_and_no_release_is() {
        for tried in ["0.1.99", "0.2.99", "1.0.99", "0.1.99-rc.1", "0.1.99+4"] {
            assert!(made_to_try(tried), "{tried}");
            // (whatever it is built as)
            assert!(!updates_itself(tried), "{tried}");
        }
        for released in ["0.1.37", "0.1.9", "0.1.199", "0.1.990", "0.99.0", "99.0.1", "0.2.0", "0.1.37-rc.99", "0.99", "99", ""] {
            assert!(!made_to_try(released), "{released}");
        }
        // (the version this Meno is built as is one that is released)
        assert!(!made_to_try(env!("CARGO_PKG_VERSION")));
    }

    #[test]
    fn an_update_waits_for_jobs_only_where_installing_stops_them() {
        // (Windows: as many as wait or run - and none, once they are done)
        assert_eq!(waits_for(true, || 2), 2);
        assert_eq!(waits_for(true, || 0), 0);
        // (elsewhere none, and the jobs not even counted)
        let mut counted = false;
        assert_eq!(
            waits_for(false, || {
                counted = true;
                3
            }),
            0
        );
        assert!(!counted);
        assert_eq!(INSTALL_STOPS_JOBS, cfg!(windows));
    }

    #[test]
    fn as_meno_quits_an_update_ready_is_installed_unless_jobs_wait_and_started_again_only_when_asked() {
        // (none downloaded: nothing, and the jobs not even counted)
        let mut counted = false;
        let none = at_quit(
            false,
            || {
                counted = true;
                0
            },
            true,
        );
        assert_eq!(none, AtQuit::Nothing);
        assert!(!counted);
        // (one ready, no job: installed - started again only where the user restarts into it)
        assert_eq!(at_quit(true, || 0, true), AtQuit::Install { started_again: true });
        assert_eq!(at_quit(true, || 0, false), AtQuit::Install { started_again: false });
        // (jobs the install would stop: left for a later quit, restart asked or not)
        assert_eq!(at_quit(true, || 1, true), AtQuit::Nothing);
        assert_eq!(at_quit(true, || 3, false), AtQuit::Nothing);
    }

    #[cfg(windows)]
    #[test]
    fn an_update_folder_is_known_by_its_name() {
        assert_eq!(left_by_an_update("Meno-0.1.2-updater-sAjw4i", "Meno"), Some("0.1.2"));
        assert_eq!(left_by_an_update("Meno-1.0.0-beta.1-updater-AbC123", "Meno"), Some("1.0.0-beta.1"));
        for name in [
            "Meno-0.1.2-updater-",
            "Meno-updater-sAjw4i",
            "Meno-x-updater-sAjw4i",
            "Menos-0.1.2-updater-sAjw4i",
            "Meno-0.1.2-updater-sAj.w4",
            "Meno-0.1.2",
            "Meno",
        ] {
            assert_eq!(left_by_an_update(name, "Meno"), None, "{name}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn what_updates_left_is_taken_away_and_nothing_else() {
        use std::time::Duration;
        let dir = std::env::temp_dir().join(format!("meno-tidy-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let make = |folder: &str, files: &[&str]| {
            let path = dir.join(folder);
            std::fs::create_dir(&path).unwrap();
            for f in files {
                std::fs::write(path.join(f), b"MZ").unwrap();
            }
            path
        };
        let left = make("Meno-0.1.2-updater-sAjw4i", &["Meno-0.1.2-installer.exe"]);
        let emptied = make("Meno-0.1.3-updater-AbC123", &[]);
        let more = make("Meno-0.1.2-updater-5fQ9nM", &["Meno-0.1.2-installer.exe", "notes.txt"]);
        let another = make("Meno-0.1.2-updater-Zz9yX8", &["Meno-0.1.1-installer.exe"]);
        let other_app = make("Other-0.1.2-updater-sAjw4i", &["Other-0.1.2-installer.exe"]);
        let not_an_update = make("Meno-data", &[]);

        // (just made: left alone for now)
        tidy_in(&dir, "Meno", Duration::from_secs(3600));
        assert!(left.exists() && emptied.exists());

        tidy_in(&dir, "Meno", Duration::ZERO);
        assert!(!left.exists() && !emptied.exists());
        for kept in [&more, &another, &other_app, &not_an_update] {
            assert!(kept.exists(), "{}", kept.display());
        }
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
