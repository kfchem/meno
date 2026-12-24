//! Whether what this Meno writes in its own folders is kept apart from what
//! Meno wrote there before, in another app's folder (docs/ARCHITECTURE.md,
//! *Where Meno keeps what*).
//!
//! An app from the Store, or packaged as one is, has its writes in the
//! system's folders for applications' data kept by Windows in a folder of
//! that app's (`...\Packages\<the app>\LocalCache\...`), and so has any
//! program started from inside it: a Meno started from a terminal within
//! such an app. Meno finds its folders by their usual names all the same,
//! and nothing says that its settings and plugins are others than those of a
//! Meno started from the Start menu - till a plugin's set-up fails at a link
//! that leads out of that folder. So Meno looks where a file it makes in its
//! folders truly comes to lie, and the page says so (ui/keptApart).

#[cfg(any(windows, test))]
use std::path::{Path, PathBuf};

/// The app in whose folder `landed` lies, by the name Windows gives that folder.
#[cfg(any(windows, test))]
fn app_of(landed: &Path) -> Option<String> {
    let names: Vec<_> = landed.components().map(|c| c.as_os_str().to_string_lossy()).collect();
    names.windows(3).find(|w| w[0].eq_ignore_ascii_case("Packages") && w[2].eq_ignore_ascii_case("LocalCache")).map(|w| w[1].to_string())
}

/// Where a file made in `dir` - made too, where it is not there yet - truly comes to lie; the file taken away again.
/// (a file, not the folder: one there twice, as one's own and as that app's, is said to be one's own, while what is
/// made in it is that app's)
#[cfg(any(windows, test))]
fn lands(dir: &Path) -> Option<PathBuf> {
    std::fs::create_dir_all(dir).ok()?;
    let tried = dir.join(format!(".where-{}", uuid::Uuid::new_v4()));
    drop(std::fs::File::options().write(true).create_new(true).open(&tried).ok()?);
    let at = std::fs::canonicalize(&tried);
    let _ = std::fs::remove_file(&tried);
    at.ok()
}

/// The app in whose folder what is made in `dir` is kept, where `dir` itself is not that app's.
#[cfg(any(windows, test))]
fn kept_by(dir: &Path) -> Option<String> {
    if app_of(dir).is_some() {
        return None;
    }
    app_of(&lands(dir)?)
}

/// Whether what Meno writes in its data folder, or its local one, is kept in another app's folder: said once in the log,
/// with that app. Never but on Windows.
#[tauri::command(async)]
pub fn kept_apart() -> bool {
    #[cfg(windows)]
    {
        static KEPT: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
        *KEPT.get_or_init(|| {
            let by = [crate::folders::data_dir(), crate::folders::local_data_dir()].into_iter().flatten().find_map(|dir| kept_by(&dir));
            if let Some(app) = &by {
                crate::logfile::logged!("started from inside another app ({app}): Windows keeps what this Meno writes in that app's folder");
            }
            by.is_some()
        })
    }
    #[cfg(not(windows))]
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn another_apps_folder_is_known_by_its_place() {
        let of = |path: &str| app_of(Path::new(path));
        assert_eq!(of("/u/AppData/Local/Packages/Some.Shell_1abc/LocalCache/Roaming/Meno/logs").as_deref(), Some("Some.Shell_1abc"));
        assert_eq!(of("/u/AppData/Local/packages/Some.Shell_1abc/localcache/Local/Meno/data/x").as_deref(), Some("Some.Shell_1abc"));
        for own in ["/u/AppData/Roaming/Meno/x", "/u/AppData/Local/Meno/data/x", "/u/Packages/Meno/x", "/u/LocalCache/Packages/x", "/u/Packages/a/b/LocalCache/x", ""] {
            assert_eq!(of(own), None, "{own}");
        }
    }

    #[test]
    fn looks_where_a_file_comes_to_lie_and_leaves_nothing() {
        let dir = std::env::temp_dir().join(format!("meno-apart-{}", uuid::Uuid::new_v4()));
        // (a folder not there yet is made, as Meno's is at its first start)
        let own = dir.join("Meno");
        let at = lands(&own).unwrap();
        assert_eq!(at.parent().unwrap(), std::fs::canonicalize(&own).unwrap());
        assert_eq!(std::fs::read_dir(&own).unwrap().count(), 0);
        assert_eq!(kept_by(&own).is_some(), app_of(&at).is_some());
        // (a folder that is that app's own by its name: its own place, nothing apart)
        let its = dir.join("Packages").join("Some.Shell_1abc").join("LocalCache").join("Meno");
        assert_eq!(kept_by(&its), None);
        assert!(!its.exists());
        // (one that cannot be made: nothing said)
        std::fs::write(dir.join("file"), "x").unwrap();
        assert_eq!(kept_by(&dir.join("file").join("Meno")), None);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// As where Windows sends them on: a folder that leads into that app's.
    #[cfg(unix)]
    #[test]
    fn says_the_app_a_folder_leads_into() {
        let dir = std::env::temp_dir().join(format!("meno-apart-{}", uuid::Uuid::new_v4()));
        let its = dir.join("Packages").join("Some.Shell_1abc").join("LocalCache").join("Roaming");
        std::fs::create_dir_all(&its).unwrap();
        std::os::unix::fs::symlink(&its, dir.join("Meno")).unwrap();
        assert_eq!(kept_by(&dir.join("Meno")).as_deref(), Some("Some.Shell_1abc"));
        assert_eq!(std::fs::read_dir(&its).unwrap().count(), 0);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
