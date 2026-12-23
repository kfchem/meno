//! A copy of each workspace file opened this session that keeps steps' job
//! files (docs/FILE-IO.md, *A step's jobs*), in Meno's local data folder
//! (`opened/`): so that the page need not hold the whole file - hundreds of
//! megabytes - to have them, and a save, *Show files* and *Show log* have
//! them still where the file opened is moved, written over or thrown away
//! meanwhile.
//!
//! - [`opened_kept`] makes it, once for a file as it is: copied on the
//!   disk, never through the page, and only where the file is, before and
//!   after, the one the page read;
//! - a session's copies are in a folder of their own, whose lock is held
//!   while Meno runs: taken away as Meno ends, and those of a Meno that
//!   stopped otherwise as the next starts.
//!
//! Where none can be made - no room, a folder not to be written in - the
//! page holds the file itself, as it does until the copy is there.

use crate::keptjobs::{now_of, FileNow, MOST_WORKSPACE_FILE};
use std::fs::{self, File, OpenOptions};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use tauri_plugin_fs::FsExt;

/// Where the copies are, in Meno's local data folder: a folder for each session, and its lock beside it.
pub(crate) const OPENED: &str = "opened";
/// The most a session's copies may come to: past it, the page holds the next file itself.
const MOST_COPIED: u64 = 4 * MOST_WORKSPACE_FILE;
/// How much room a copy leaves on the disk at least: a calculation under way may need it.
const ROOM_LEFT: u64 = 5 << 30;

/// A file copied: where it was, as it was, and its copy.
struct Copied {
    path: PathBuf,
    was: FileNow,
    copy: PathBuf,
}

/// The copies of one session: their folder, and its lock, held as long as this is.
struct Session {
    dir: PathBuf,
    lock: PathBuf,
    held: File,
    copies: Vec<Copied>,
}

impl Session {
    fn begin(root: &Path) -> io::Result<Session> {
        fs::create_dir_all(root)?;
        let id = uuid::Uuid::new_v4().to_string();
        let lock = root.join(format!("{id}.lock"));
        let held = OpenOptions::new().write(true).create_new(true).open(&lock)?;
        held.try_lock().map_err(io::Error::from)?;
        let dir = root.join(id);
        fs::create_dir(&dir)?;
        Ok(Session { dir, lock, held, copies: Vec::new() })
    }

    /// The copy there is of the file at `path` as it was (`was`).
    fn copy_of(&self, path: &Path, was: &FileNow) -> Option<PathBuf> {
        self.copies.iter().find(|c| c.path == path && c.was == *was && c.copy.is_file()).map(|c| c.copy.clone())
    }
}

/// The copies of this session, none until a file is opened that needs one.
#[derive(Default)]
pub struct OpenedCopies(Mutex<Option<Session>>);

impl OpenedCopies {
    /// The copy of the workspace file at `path`, as the page read it (`was`: its size, and when it was written),
    /// under `root`: the one there is of it, or one made now - where the disk has `room` for it. Fails, saying why,
    /// where the file is no longer that one, or no copy can be made: nothing of it is then left.
    fn of(&self, root: &Path, path: &Path, was: &FileNow, room: Option<u64>) -> io::Result<PathBuf> {
        // (the folder, and what is in it already: the lock let go while a large file is copied)
        let dir = {
            let mut session = self.0.lock().map_err(|_| io::Error::other("the copies are not to be had"))?;
            if session.is_none() {
                *session = Some(Session::begin(root)?);
            }
            let session = session.as_ref().expect("begun above");
            if let Some(copy) = session.copy_of(path, was) {
                return Ok(copy);
            }
            if session.copies.iter().map(|c| c.was.size).sum::<u64>().saturating_add(was.size) > MOST_COPIED {
                return Err(io::Error::other("this session's copies are as many as Meno makes"));
            }
            session.dir.clone()
        };
        if room.is_some_and(|room| room < was.size.saturating_add(ROOM_LEFT)) {
            return Err(io::Error::other("the disk has no room for a copy"));
        }
        let copy = copied(path, was, &dir)?;
        if let Some(session) = self.0.lock().map_err(|_| io::Error::other("the copies are not to be had"))?.as_mut() {
            session.copies.push(Copied { path: path.to_path_buf(), was: was.clone(), copy: copy.clone() });
        }
        Ok(copy)
    }

    /// This session's copies taken away, as Meno ends.
    pub fn quit(&self) {
        let Some(session) = self.0.lock().ok().and_then(|mut s| s.take()) else { return };
        let _ = fs::remove_dir_all(&session.dir);
        drop(session.held);
        let _ = fs::remove_file(&session.lock);
    }
}

/// The file at `path` copied into `dir`, where it is as it was (`was`) before and after: the same size, written at the same time.
fn copied(path: &Path, was: &FileNow, dir: &Path) -> io::Result<PathBuf> {
    let same = || if now_of(path).as_ref() == Some(was) { Ok(()) } else { Err(io::Error::other("the file is no longer as it was opened")) };
    same()?;
    let copy = dir.join(format!("{}.meno", uuid::Uuid::new_v4()));
    let made = (|| {
        if bytes_copied(path, &copy)? != was.size {
            return Err(io::Error::other("the file was not copied whole"));
        }
        same()
    })();
    if let Err(e) = made {
        let _ = fs::remove_file(&copy);
        return Err(e);
    }
    Ok(copy)
}

/// The bytes of `from` copied into the new file `to`, and how many: by macOS, which shares what both hold on the disk.
#[cfg(target_os = "macos")]
fn bytes_copied(from: &Path, to: &Path) -> io::Result<u64> {
    fs::copy(from, to)
}

/// The bytes of `from` copied into the new file `to`, and how many - `from` open meanwhile so that it can be saved
/// over, moved or thrown away, as any file read here is; the system's own copy would hold it from that on Windows.
#[cfg(not(target_os = "macos"))]
fn bytes_copied(from: &Path, to: &Path) -> io::Result<u64> {
    let mut from = File::open(from)?;
    let mut to = OpenOptions::new().write(true).create_new(true).open(to)?;
    let mut buf = vec![0u8; 1 << 20];
    let mut n = 0;
    loop {
        let read = io::Read::read(&mut from, &mut buf)?;
        if read == 0 {
            return Ok(n);
        }
        io::Write::write_all(&mut to, &buf[..read])?;
        n += read as u64;
    }
}

/// The copies under `root` of every session that has ended taken away: those whose lock nobody holds.
pub(crate) fn sweep(root: &Path) {
    let Ok(entries) = fs::read_dir(root) else { return };
    let ids: std::collections::HashSet<String> = entries
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .map(|n| n.strip_suffix(".lock").map(str::to_string).unwrap_or(n))
        .filter(|id| uuid::Uuid::parse_str(id).is_ok_and(|u| u.hyphenated().to_string() == *id))
        .collect();
    for id in ids {
        let lock = root.join(format!("{id}.lock"));
        if let Ok(held) = OpenOptions::new().write(true).open(&lock) {
            if held.try_lock().is_err() {
                continue;
            }
        }
        let _ = fs::remove_dir_all(root.join(&id));
        let _ = fs::remove_file(&lock);
    }
}

/// How much room the disk `dir` is on has for Meno; none where that cannot be told.
#[cfg(windows)]
fn room_at(dir: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;
    let wide: Vec<u16> = dir.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
    let mut room = 0u64;
    // SAFETY: `wide` ends in a nul and outlives the call, which writes one u64.
    let told = unsafe { windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(wide.as_ptr(), &mut room, std::ptr::null_mut(), std::ptr::null_mut()) };
    (told != 0).then_some(room)
}

/// How much room the disk `dir` is on has for Meno; none where that cannot be told.
#[cfg(unix)]
#[allow(clippy::unnecessary_cast)] // (its fields are of other widths on macOS than on Linux)
fn room_at(dir: &Path) -> Option<u64> {
    use std::os::unix::ffi::OsStrExt;
    let path = std::ffi::CString::new(dir.as_os_str().as_bytes()).ok()?;
    // SAFETY: `path` ends in a nul and outlives the call, which fills the struct it is given.
    let mut stat: libc::statvfs = unsafe { std::mem::zeroed() };
    (unsafe { libc::statvfs(path.as_ptr(), &mut stat) } == 0).then(|| (stat.f_bavail as u64).saturating_mul(stat.f_frsize as u64))
}

/// A copy of the workspace file at `path` made for the session, as the page
/// read it (`size`, `mtime`), and where it is: read from there by what reads
/// a workspace file for the page (keptjobs.rs). Refused for a file the page
/// may not read, or one that is no longer as it was.
#[tauri::command]
pub async fn opened_kept(app: AppHandle, path: PathBuf, size: u64, mtime: Option<u64>) -> Result<String, String> {
    if !crate::savefile::may_read(&app, &path) {
        return Err(format!("Meno may not read {}", path.display()));
    }
    let data = crate::local_data_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let copy = app.state::<OpenedCopies>().of(&data.join(OPENED), &path, &FileNow { size, mtime }, room_at(&data)).map_err(|e| e.to_string())?;
        app.try_fs_scope().ok_or("no file may be read")?.allow_file(&copy).map_err(|e| e.to_string())?;
        Ok(copy.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("meno-opened-{tag}-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }
    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir).map(|d| d.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default();
        names.sort();
        names
    }

    #[test]
    fn a_file_opened_is_copied_once_as_it_was_read_and_the_copy_stays_whatever_becomes_of_the_file() {
        let dir = temp("copy");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"the workspace as it was opened").unwrap();
        let was = now_of(&path).unwrap();
        let copies = OpenedCopies::default();
        let copy = copies.of(&root, &path, &was, None).unwrap();
        assert!(copy.starts_with(&root));
        assert_eq!(copies.of(&root, &path, &was, None).unwrap(), copy);
        // (written over: the copy is as it was, the file as it is now another - and not taken for the one opened)
        fs::write(&path, b"another workspace, copied over it from outside").unwrap();
        assert_eq!(fs::read(&copy).unwrap(), b"the workspace as it was opened");
        let now = now_of(&path).unwrap();
        let other = copies.of(&root, &path, &now, None).unwrap();
        assert_ne!(other, copy);
        assert_eq!(fs::read(&other).unwrap(), fs::read(&path).unwrap());
        fs::remove_file(&path).unwrap();
        assert_eq!(fs::read(&copy).unwrap(), b"the workspace as it was opened");
        copies.quit();
        assert!(names(&root).is_empty(), "{:?}", names(&root));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_file_not_as_the_page_read_it_or_with_no_room_for_it_gives_no_copy_and_leaves_nothing() {
        let dir = temp("none");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"as it is now").unwrap();
        let was = now_of(&path).unwrap();
        let copies = OpenedCopies::default();
        assert!(copies.of(&root, &path, &FileNow { size: was.size + 1, ..was.clone() }, None).is_err());
        assert!(copies.of(&root, &path, &FileNow { mtime: was.mtime.map(|t| t + 5000), ..was.clone() }, None).is_err());
        assert!(copies.of(&root, &dir.join("gone.meno"), &was, None).is_err());
        assert!(copies.of(&root, &path, &was, Some(ROOM_LEFT + was.size - 1)).is_err());
        let own = copies.0.lock().unwrap().as_ref().unwrap().dir.clone();
        assert!(names(&own).is_empty());
        // (the most a session's copies come to: the next is not made)
        copies.0.lock().unwrap().as_mut().unwrap().copies.push(Copied { path: dir.join("large.meno"), was: FileNow { size: MOST_COPIED - 1, mtime: None }, copy: own.join("large") });
        assert!(copies.of(&root, &path, &was, None).is_err());
        copies.0.lock().unwrap().as_mut().unwrap().copies.clear();
        assert!(copies.of(&root, &path, &was, Some(ROOM_LEFT + was.size)).is_ok());
        copies.quit();
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_file_that_may_only_be_read_is_copied_and_its_copy_goes_with_the_session() {
        let dir = temp("read-only");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"a workspace").unwrap();
        let may = fs::metadata(&path).unwrap().permissions();
        let mut only_read = may.clone();
        only_read.set_readonly(true);
        fs::set_permissions(&path, only_read).unwrap();
        let copies = OpenedCopies::default();
        copies.of(&root, &path, &now_of(&path).unwrap(), None).unwrap();
        copies.quit();
        assert!(names(&root).is_empty(), "{:?}", names(&root));
        fs::set_permissions(&path, may).unwrap();
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_copies_of_a_meno_that_stopped_go_as_the_next_starts_and_never_those_of_one_that_runs() {
        let dir = temp("sweep");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"a workspace").unwrap();
        let was = now_of(&path).unwrap();
        let running = OpenedCopies::default();
        let copy = running.of(&root, &path, &was, None).unwrap();
        // (one that stopped: its folder and its lock left, the lock held by nobody - or no lock at all)
        let stopped = uuid::Uuid::new_v4().to_string();
        fs::create_dir(root.join(&stopped)).unwrap();
        fs::write(root.join(&stopped).join("left.meno"), b"x").unwrap();
        fs::write(root.join(format!("{stopped}.lock")), b"").unwrap();
        fs::create_dir(root.join(uuid::Uuid::new_v4().to_string())).unwrap();
        // (what is not a session's: left as it is)
        fs::write(root.join("notes.txt"), b"mine").unwrap();
        sweep(&root);
        assert!(copy.is_file());
        assert_eq!(names(&root).len(), 3, "{:?}", names(&root));
        running.quit();
        assert_eq!(names(&root), ["notes.txt"]);
        sweep(&dir.join("not there"));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_room_a_disk_has_is_told() {
        assert!(room_at(&std::env::temp_dir()).is_some_and(|n| n > 0));
        assert_eq!(room_at(Path::new("/no/such/folder/at/all")), None);
    }
}
