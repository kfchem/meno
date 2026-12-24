//! A plugin's set-up, stopped as the person asks: *Stop* on the card that
//! sets chemistry up (lib/plugins/firstSetUp, `py_env_setup_stop`).
//!
//! A set-up is a run of steps - uv or pixi fetched, an environment made, its
//! packages installed, the plugin's files fetched - most of them minutes on
//! a slow line. Each is under way here, by what it is for (`SetUps`), and
//! runs only as long as nobody has stopped it: a download is let go of where
//! it is, and a program is ended with everything it started. What was
//! fetched whole by then is kept, and used where the plugin is set up again.

use std::collections::HashMap;
use std::future::Future;
use std::process::Command;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tokio::sync::watch;

use crate::jobs;

/// What a set-up that was stopped says. (The page knows one it stopped by having asked: lib/pyEnv `SetUpStopped`.)
pub const STOPPED: &str = "the set-up was stopped by you";

/// How long a program asked to end may take before it is made to (Windows asks nothing: jobs.rs `Program::stop`).
const ASKED: Duration = Duration::from_secs(2);
/// How often a program under way is looked at.
const LOOK: Duration = Duration::from_millis(50);

/// The set-ups under way: each with what it is for ("python-env:plugin-rdkit"), and whether it has been stopped.
#[derive(Default, Clone)]
pub struct SetUps(Arc<Mutex<Going>>);

#[derive(Default)]
struct Going {
    next: u64,
    under_way: HashMap<u64, (String, watch::Sender<bool>)>,
}

impl SetUps {
    fn lock(&self) -> MutexGuard<'_, Going> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// A set-up begun, under way until what is given back goes.
    pub fn begin(&self, purpose: &str) -> UnderWay {
        let (tell, told) = watch::channel(false);
        let mut going = self.lock();
        going.next += 1;
        let id = going.next;
        going.under_way.insert(id, (purpose.to_string(), tell));
        UnderWay { all: self.clone(), id, told }
    }

    /// Stops every set-up under way for `purpose` - and no other's. Whether there was one.
    pub fn stop(&self, purpose: &str) -> bool {
        let going = self.lock();
        let mut any = false;
        for (_, tell) in going.under_way.values().filter(|(p, _)| p == purpose) {
            tell.send_replace(true);
            any = true;
        }
        any
    }
}

/// A set-up under way (`SetUps::begin`).
pub struct UnderWay {
    all: SetUps,
    id: u64,
    told: watch::Receiver<bool>,
}

impl Drop for UnderWay {
    fn drop(&mut self) {
        self.all.lock().under_way.remove(&self.id);
    }
}

impl UnderWay {
    /// Whether it has been stopped.
    pub fn stopped(&self) -> bool {
        *self.told.borrow()
    }

    /// `STOPPED`, once it has been: before a step is begun.
    pub fn go_on(&self) -> Result<(), String> {
        if self.stopped() { Err(STOPPED.into()) } else { Ok(()) }
    }

    /// What `step` comes to - a download, say - or `STOPPED` as soon as it is stopped, `step` let go of where it is.
    pub async fn or_stopped<T>(&self, step: impl Future<Output = Result<T, String>>) -> Result<T, String> {
        let mut told = self.told.clone();
        tokio::select! {
            biased;
            // (the sender stands as long as this does: an end of it is no stop)
            Ok(_) = told.wait_for(|stopped| *stopped) => Err(STOPPED.into()),
            done = step => done,
        }
    }

    /// A program started as `cmd` says, waited for; stopped, it is ended with everything it started, and `STOPPED`
    /// said once it has gone - so that what comes after finds none of its files held. `begun` is given the program as
    /// it has started, to read what it says.
    pub async fn run(&self, cmd: &mut Command, begun: impl FnOnce(&mut std::process::Child)) -> Result<std::process::ExitStatus, String> {
        self.go_on()?;
        let mut program = jobs::start_program(cmd).map_err(|e| e.to_string())?;
        begun(&mut program.child);
        // (looked at now and then, not waited for on a thread that would hold it: it is to be ended from here)
        let mut asked: Option<Instant> = None;
        loop {
            if let Some(ended) = program.child.try_wait().map_err(|e| e.to_string())? {
                return if asked.is_some() { Err(STOPPED.into()) } else { Ok(ended) };
            }
            match asked {
                None if self.stopped() => {
                    program.stop(false);
                    asked = Some(Instant::now());
                }
                Some(since) if since.elapsed() >= ASKED => program.stop(true),
                _ => {}
            }
            tokio::time::sleep(LOOK).await;
        }
    }
}

/// Stops the set-up under way for `purpose`, where there is one: its step ends now, and nothing more is fetched for it.
#[tauri::command]
pub fn py_env_setup_stop(setups: tauri::State<'_, SetUps>, purpose: String) -> bool {
    setups.stop(&purpose)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::{Path, PathBuf};
    use std::process::Stdio;

    fn temp() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("meno-setup-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// A slow program that stands for uv: it says it has begun, then starts one of its own that takes some seconds and
    /// would write `after.txt`, and waits for it.
    fn slow(dir: &Path) -> Command {
        #[cfg(windows)]
        let (shell, flag, script) = (
            std::env::var("ComSpec").unwrap_or_else(|_| r"C:\Windows\System32\cmd.exe".into()),
            "/C",
            "echo begun>begun.txt&cmd /C ping -n 6 127.0.0.1 >nul&echo after>after.txt",
        );
        #[cfg(unix)]
        let (shell, flag, script) = ("/bin/sh".to_string(), "-c", "echo begun > begun.txt; (sleep 5; echo after > after.txt); true");
        let mut cmd = Command::new(shell);
        cmd.current_dir(dir).arg(flag).arg(script).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        cmd
    }

    /// Waits for a file, ten seconds at most.
    async fn there(path: &Path) {
        let since = Instant::now();
        while !path.exists() {
            assert!(since.elapsed() < Duration::from_secs(10), "{} never came", path.display());
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    }

    fn on_a_runtime<T>(work: impl Future<Output = T>) -> T {
        tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(work)
    }

    /// Stopped, a set-up's program ends at once with what it started, and nothing of it goes on.
    #[test]
    fn a_program_stopped_ends_at_once_with_what_it_started() {
        let dir = temp();
        on_a_runtime(async {
            let setups = SetUps::default();
            let going = setups.begin("python-env:plugin-a");
            let mut cmd = slow(&dir);
            let stop = async {
                there(&dir.join("begun.txt")).await;
                let pressed = Instant::now();
                assert!(setups.stop("python-env:plugin-a"));
                pressed
            };
            let (ended, pressed) = tokio::join!(going.run(&mut cmd, |_| {}), stop);
            assert_eq!(ended.unwrap_err(), STOPPED);
            // (the program takes over five seconds of itself)
            assert!(pressed.elapsed() < Duration::from_secs(4), "{:?}", pressed.elapsed());
            // (and past the time it would have written it: what it started has gone too)
            tokio::time::sleep(Duration::from_secs(6)).await;
            assert!(!dir.join("after.txt").exists());
        });
        let _ = std::fs::remove_dir_all(dir);
    }

    /// Not stopped, it runs to its end, and how it ended is said.
    #[test]
    fn a_program_left_alone_runs_to_its_end() {
        let dir = temp();
        on_a_runtime(async {
            let setups = SetUps::default();
            let going = setups.begin("python-env:plugin-a");
            let mut seen = false;
            assert!(going.run(&mut slow(&dir), |_| seen = true).await.unwrap().success());
            assert!(seen && dir.join("after.txt").exists());
        });
        let _ = std::fs::remove_dir_all(dir);
    }

    /// Only the set-up asked for is stopped; one stopped begins no further step; one that has ended is none to stop.
    #[test]
    fn stops_the_set_up_asked_for_and_no_other() {
        let dir = temp();
        on_a_runtime(async {
            let setups = SetUps::default();
            let (a, b) = (setups.begin("python-env:plugin-a"), setups.begin("python-env:plugin-b"));
            assert!(setups.stop("python-env:plugin-a"));
            assert!(a.stopped() && !b.stopped());
            assert_eq!(a.go_on().unwrap_err(), STOPPED);
            assert_eq!(a.run(&mut slow(&dir), |_| {}).await.unwrap_err(), STOPPED);
            assert!(!dir.join("begun.txt").exists());
            assert!(b.go_on().is_ok());
            // (a download that would go on for ever: let go of)
            assert_eq!(a.or_stopped(std::future::pending::<Result<(), String>>()).await.unwrap_err(), STOPPED);
            assert_eq!(b.or_stopped(async { Ok(3) }).await.unwrap(), 3);
            drop(a);
            assert!(!setups.stop("python-env:plugin-a"));
            // (set up again: begun afresh, not stopped by what was asked before)
            assert!(!setups.begin("python-env:plugin-a").stopped());
        });
        let _ = std::fs::remove_dir_all(dir);
    }
}
