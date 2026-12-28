//! A copy of each workspace file opened this session that keeps steps' job
//! files (docs/FILE-IO.md, *A step's jobs*), in Meno's local data folder
//! (`opened/`): so that the page need not hold the whole file - hundreds of
//! megabytes - to have them, and a save, *Show files* and *Show log* have
//! them still where the file opened is moved, written over or thrown away
//! meanwhile.
//!
//! - [`opened_kept`] makes it, once for a file as it is: copied on the
//!   disk, never through the page, and only where the file is, before and
//!   after, the one the page read - as large, written then - and its copy
//!   has each file the page would let go for it, by its name and size;
//! - a session's copies are in a folder of their own, whose lock is held
//!   while Meno runs: taken away as Meno ends, and those of a Meno that
//!   stopped otherwise as the next starts - the copies alone ([`clear`])
//!   and the session's lock file, never through a link. A copy, and a lock
//!   file, is known by its name: an id as Meno writes one, and `.meno` or
//!   `.lock`. What is in it is not looked at.
//!
//! Where none can be made - no room, a folder not to be written in - the
//! page holds the file itself, as it does until the copy is there.

use crate::keptjobs::{has_files, now_of, FileNow, KeptName, MOST_WORKSPACE_FILE};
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

/// A file copied: where it was, as it was, and its copy - open as long as the session is, so that on Windows nothing takes it away meanwhile.
struct Copied {
    path: PathBuf,
    was: FileNow,
    copy: PathBuf,
    _open: File,
}

/// The copies of one session: their folder, and its lock, held as long as this is.
struct Session {
    dir: PathBuf,
    lock: PathBuf,
    held: File,
    copies: Vec<Copied>,
    /// What the copies being made now come to.
    coming: u64,
}

impl Session {
    fn begin(root: &Path) -> io::Result<Session> {
        let (id, held) = Session::lock_made(root)?;
        Session::locked(root, &id, held)
    }

    /// A new session's lock file, its lock not yet held, and the session's id.
    fn lock_made(root: &Path) -> io::Result<(String, File)> {
        fs::create_dir_all(root)?;
        if !is_folder(root) {
            return Err(io::Error::other("the folder of the copies is a link"));
        }
        let id = uuid::Uuid::new_v4().to_string();
        let held = OpenOptions::new().write(true).create_new(true).open(root.join(format!("{id}.lock")))?;
        Ok((id, held))
    }

    /// The session `id`, its lock held from now on, and its folder.
    fn locked(root: &Path, id: &str, held: File) -> io::Result<Session> {
        let (dir, lock) = (root.join(id), root.join(format!("{id}.lock")));
        // (on a disk that has no locks: none of its copies would ever be known to be left - and another Meno starting just
        //  now may hold the lock, or have taken it away before it was held here: it takes this session for one that stopped)
        let there = || fs::symlink_metadata(&lock).map(|_| ());
        if let Err(e) = held.try_lock().map_err(io::Error::from).and_then(|()| there()).and_then(|()| fs::create_dir(&dir)) {
            drop(held);
            let _ = fs::remove_file(&lock);
            return Err(e);
        }
        Ok(Session { dir, lock, held, copies: Vec::new(), coming: 0 })
    }

    /// The copy there is of the file at `path` as it was (`was`), with every one of `files` in it.
    fn copy_of(&self, path: &Path, was: &FileNow, files: &[KeptName]) -> Option<PathBuf> {
        self.copies.iter().find(|c| c.path == path && c.was == *was && c.copy.is_file() && has_files(&c.copy, files)).map(|c| c.copy.clone())
    }
}

/// The copies of this session, none until a file is opened that needs one.
#[derive(Default)]
pub struct OpenedCopies(Mutex<Option<Session>>);

impl OpenedCopies {
    /// The copy of the workspace file at `path`, as the page read it (`was`: its size, and when it was written),
    /// under `root`: the one there is of it, or one made now - where the disk is known to have `room` for it and those
    /// being made already - and it has every one of `files`: another file put in its place before it was copied, as
    /// large and written at the same time, has not. Fails, saying why, where the file is no longer that one, or no copy
    /// can be made: nothing of it is then left.
    fn of(&self, root: &Path, path: &Path, was: &FileNow, room: Option<u64>, files: &[KeptName]) -> io::Result<PathBuf> {
        // (the folder, and what is in it already: the lock let go while a large file is copied)
        let dir = {
            let mut session = self.session()?;
            if session.is_none() {
                *session = Some(Session::begin(root)?);
            }
            let session = session.as_mut().expect("begun above");
            if let Some(copy) = session.copy_of(path, was, files) {
                return Ok(copy);
            }
            let coming = session.coming.saturating_add(was.size);
            if session.copies.iter().map(|c| c.was.size).sum::<u64>().saturating_add(coming) > MOST_COPIED {
                return Err(io::Error::other("this session's copies come to the most Meno makes"));
            }
            if room.is_none_or(|room| room < coming.saturating_add(ROOM_LEFT)) {
                return Err(io::Error::other("the disk has no room for a copy"));
            }
            session.coming = coming;
            session.dir.clone()
        };
        let made = copied(path, was, &dir, bytes_copied).and_then(|copy| {
            let open = if has_files(&copy, files) { kept_open(&copy) } else { Err(io::Error::other("the file there is another than the one opened")) };
            match open {
                Ok(open) => Ok((open, copy)),
                Err(e) => {
                    let _ = fs::remove_file(&copy);
                    Err(e)
                }
            }
        });
        // (Meno ending meanwhile: the session is gone, and the copy with it, now or as the next starts)
        let mut session = self.session()?;
        let session = session.as_mut().ok_or_else(|| io::Error::other("Meno is ending"))?;
        session.coming = session.coming.saturating_sub(was.size);
        let (open, copy) = made?;
        session.copies.push(Copied { path: path.to_path_buf(), was: was.clone(), copy: copy.clone(), _open: open });
        Ok(copy)
    }

    fn session(&self) -> io::Result<std::sync::MutexGuard<'_, Option<Session>>> {
        self.0.lock().map_err(|_| io::Error::other("the copies are not to be had"))
    }

    /// This session's copies taken away, as Meno ends.
    pub fn quit(&self) {
        let Some(mut session) = self.0.lock().ok().and_then(|mut s| s.take()) else { return };
        session.copies.clear();
        clear(&session.dir);
        drop(session.held);
        let _ = fs::remove_file(&session.lock);
    }
}

/// The file at `path` copied into `dir` (`by`, from and to), where it is as it was (`was`) before and after: the same
/// size, written at the same time. Nothing left of one that is not.
fn copied(path: &Path, was: &FileNow, dir: &Path, by: impl FnOnce(&Path, &Path) -> io::Result<u64>) -> io::Result<PathBuf> {
    let same = || if now_of(path).as_ref() == Some(was) { Ok(()) } else { Err(io::Error::other("the file is no longer as it was opened")) };
    same()?;
    let copy = dir.join(format!("{}.meno", uuid::Uuid::new_v4()));
    let made = (|| {
        if by(path, &copy)? != was.size {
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

/// The bytes of `from` copied into the new file `to`, and how many: by macOS, which shares what both hold on the disk
/// - and gives the copy the flags of `from`, a file locked in the Finder one that could not be taken away again: none kept.
#[cfg(target_os = "macos")]
fn bytes_copied(from: &Path, to: &Path) -> io::Result<u64> {
    use std::os::unix::ffi::OsStrExt;
    let n = fs::copy(from, to)?;
    let path = std::ffi::CString::new(to.as_os_str().as_bytes())?;
    // SAFETY: `path` ends in a nul and outlives the call.
    if unsafe { libc::chflags(path.as_ptr(), 0) } != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(n)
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

/// The copy at `path`, open: on Windows, for others to read alone.
fn kept_open(path: &Path) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.share_mode(windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ);
    }
    options.open(path)
}

/// Whether `dir` is a folder itself, no link to one.
fn is_folder(dir: &Path) -> bool {
    fs::symlink_metadata(dir).is_ok_and(|m| m.is_dir())
}

/// Whether `name` is an id as Meno writes one.
fn is_id(name: &str) -> bool {
    uuid::Uuid::parse_str(name).is_ok_and(|u| u.hyphenated().to_string() == name)
}

/// A session's copies in `dir` taken away, and the folder where nothing else is in it: files alone, named as Meno names
/// a copy. Whatever else is there stays, and so does what a link leads to. A copy another program holds open stays till
/// the next Meno starts.
fn clear(dir: &Path) {
    if !is_folder(dir) {
        return;
    }
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let named = e.file_name().to_str().and_then(|n| n.strip_suffix(".meno")).is_some_and(is_id);
        if named && e.file_type().is_ok_and(|t| t.is_file()) {
            let _ = fs::remove_file(e.path());
        }
    }
    let _ = fs::remove_dir(dir);
}

/// The copies under `root` of every session that has ended taken away: those whose lock nobody holds, or whose lock is
/// gone. Nothing where `root` is a link: Meno makes none there.
pub(crate) fn sweep(root: &Path) {
    sweep_seen(root, |_| {});
}

/// [`sweep`], `seen` told each id as its copies are about to be taken away, and again before its lock file is.
fn sweep_seen(root: &Path, mut seen: impl FnMut(&str)) {
    if !is_folder(root) {
        return;
    }
    let Ok(entries) = fs::read_dir(root) else { return };
    let ids: std::collections::HashSet<String> = entries
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .map(|n| n.strip_suffix(".lock").map(str::to_string).unwrap_or(n))
        .filter(|id| is_id(id))
        .collect();
    for id in ids {
        let lock = root.join(format!("{id}.lock"));
        // (held here till its lock file is gone: a Meno just starting, its lock file made and not yet held, makes no folder meanwhile)
        let held = match OpenOptions::new().write(true).open(&lock) {
            Ok(held) if held.try_lock().is_ok() => Some(held),
            Err(e) if e.kind() == io::ErrorKind::NotFound => None,
            // (held, or not to be told: left for the next start)
            _ => continue,
        };
        seen(&id);
        clear(&root.join(&id));
        seen(&id);
        let _ = fs::remove_file(&lock);
        drop(held);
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
/// may not read, one that is no longer as it was, or one without each of
/// `files`, which the page lets go once the copy is there.
#[tauri::command]
pub async fn opened_kept(app: AppHandle, path: PathBuf, size: u64, mtime: Option<u64>, files: Vec<KeptName>) -> Result<String, String> {
    if !crate::savefile::may_read(&app, &path) {
        return Err(format!("Meno may not read {}", path.display()));
    }
    let data = crate::local_data_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let copy = app.state::<OpenedCopies>().of(&data.join(OPENED), &path, &FileNow { size, mtime }, room_at(&data), &files).map_err(|e| e.to_string())?;
        app.try_fs_scope().ok_or("no file may be read")?.allow_file(&copy).map_err(|e| e.to_string())?;
        Ok(copy.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROOM: Option<u64> = Some(u64::MAX);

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
        let copy = copies.of(&root, &path, &was, ROOM, &[]).unwrap();
        assert!(copy.starts_with(&root));
        assert_eq!(copies.of(&root, &path, &was, ROOM, &[]).unwrap(), copy);
        // (written over: the copy is as it was, the file as it is now another - and not taken for the one opened)
        fs::write(&path, b"another workspace, copied over it from outside").unwrap();
        assert_eq!(fs::read(&copy).unwrap(), b"the workspace as it was opened");
        let now = now_of(&path).unwrap();
        let other = copies.of(&root, &path, &now, ROOM, &[]).unwrap();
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
        assert!(copies.of(&root, &path, &FileNow { size: was.size + 1, ..was.clone() }, ROOM, &[]).is_err());
        assert!(copies.of(&root, &path, &FileNow { mtime: was.mtime.map(|t| t + 5000), ..was.clone() }, ROOM, &[]).is_err());
        assert!(copies.of(&root, &dir.join("gone.meno"), &was, ROOM, &[]).is_err());
        assert!(copies.of(&root, &path, &was, Some(ROOM_LEFT + was.size - 1), &[]).is_err());
        assert!(copies.of(&root, &path, &was, None, &[]).is_err());
        let own = copies.0.lock().unwrap().as_ref().unwrap().dir.clone();
        assert_eq!(copies.0.lock().unwrap().as_ref().unwrap().coming, 0);
        // (another being made now takes its share of the room, and of the most)
        copies.0.lock().unwrap().as_mut().unwrap().coming = 7;
        assert!(copies.of(&root, &path, &was, Some(ROOM_LEFT + was.size + 6), &[]).is_err());
        copies.0.lock().unwrap().as_mut().unwrap().coming = MOST_COPIED - was.size + 1;
        assert!(copies.of(&root, &path, &was, ROOM, &[]).is_err());
        copies.0.lock().unwrap().as_mut().unwrap().coming = 0;
        assert!(names(&own).is_empty());
        // (the most a session's copies come to: the next is not made)
        copies.0.lock().unwrap().as_mut().unwrap().copies.push(Copied { path: dir.join("large.meno"), was: FileNow { size: MOST_COPIED - 1, mtime: None }, copy: own.join("large"), _open: File::open(&path).unwrap() });
        assert!(copies.of(&root, &path, &was, ROOM, &[]).is_err());
        copies.0.lock().unwrap().as_mut().unwrap().copies.clear();
        assert!(copies.of(&root, &path, &was, Some(ROOM_LEFT + was.size), &[]).is_ok());
        copies.quit();
        fs::remove_dir_all(dir).unwrap();
    }

    /// A workspace's file at `path`, written at `at`, with one file kept in it: `sha`, of six bytes.
    fn keeps(path: &Path, sha: &str, at: std::time::SystemTime) -> KeptName {
        let mut zip = zip::ZipWriter::new(File::create(path).unwrap());
        let stored = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored).last_modified_time(zip::DateTime::default());
        zip.start_file(format!("files/{sha}"), stored).unwrap();
        io::Write::write_all(&mut zip, b"output").unwrap();
        zip.finish().unwrap().set_modified(at).unwrap();
        KeptName { sha256: sha.to_string(), size: 6 }
    }

    #[test]
    fn another_file_as_large_and_as_old_put_in_its_place_is_not_taken_for_the_one_opened() {
        let dir = temp("another");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        let at = std::time::SystemTime::now() - std::time::Duration::from_secs(60);
        let opened = keeps(&path, &"a".repeat(64), at);
        let was = now_of(&path).unwrap();
        let other = keeps(&path, &"b".repeat(64), at);
        assert_eq!(now_of(&path).unwrap(), was);
        let copies = OpenedCopies::default();
        assert!(copies.of(&root, &path, &was, ROOM, std::slice::from_ref(&opened)).is_err());
        let own = copies.0.lock().unwrap().as_ref().unwrap().dir.clone();
        assert!(names(&own).is_empty(), "{:?}", names(&own));
        assert_eq!(copies.0.lock().unwrap().as_ref().unwrap().coming, 0);
        // (of its name, and another size)
        assert!(copies.of(&root, &path, &was, ROOM, &[KeptName { size: 7, ..other.clone() }]).is_err());
        // (the other one opened, and the first back in its place: each has a copy of its own)
        let second = copies.of(&root, &path, &was, ROOM, std::slice::from_ref(&other)).unwrap();
        keeps(&path, &"a".repeat(64), at);
        let first = copies.of(&root, &path, &was, ROOM, std::slice::from_ref(&opened)).unwrap();
        assert_ne!(first, second);
        assert_eq!(copies.of(&root, &path, &was, ROOM, &[other]).unwrap(), second);
        assert_eq!(copies.of(&root, &path, &was, ROOM, &[opened]).unwrap(), first);
        copies.quit();
        assert!(names(&root).is_empty(), "{:?}", names(&root));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_file_written_as_it_is_copied_or_copied_in_part_leaves_no_copy() {
        let dir = temp("meanwhile");
        let (into, path) = (dir.join("into"), dir.join("study.meno"));
        fs::create_dir(&into).unwrap();
        fs::write(&path, b"the workspace as it was opened").unwrap();
        let was = now_of(&path).unwrap();
        // (as large, and written since: the copy may have some of each)
        let err = copied(&path, &was, &into, |from, to| {
            let n = bytes_copied(from, to)?;
            let file = OpenOptions::new().write(true).open(from)?;
            file.set_modified(std::time::SystemTime::now() + std::time::Duration::from_secs(60))?;
            Ok(n)
        });
        assert!(err.is_err_and(|e| e.to_string().contains("no longer as it was opened")));
        assert!(names(&into).is_empty(), "{:?}", names(&into));
        let was = now_of(&path).unwrap();
        // (cut short, with an error or without one)
        assert!(copied(&path, &was, &into, |_, to| fs::write(to, b"the work").and(Err(io::Error::other("the disk is full")))).is_err());
        assert!(copied(&path, &was, &into, |_, to| fs::write(to, b"the work").map(|()| 8)).is_err());
        assert!(names(&into).is_empty(), "{:?}", names(&into));
        assert!(copied(&path, &was, &into, bytes_copied).is_ok());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_copy_that_is_gone_is_made_again() {
        let dir = temp("made-again");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"a workspace").unwrap();
        let was = now_of(&path).unwrap();
        let copies = OpenedCopies::default();
        let first = copies.of(&root, &path, &was, ROOM, &[]).unwrap();
        // (its folder thrown away, say: on Windows only once nothing holds it open)
        copies.0.lock().unwrap().as_mut().unwrap().copies[0]._open = File::open(&path).unwrap();
        fs::remove_file(&first).unwrap();
        let again = copies.of(&root, &path, &was, ROOM, &[]).unwrap();
        assert_ne!(again, first);
        assert_eq!(fs::read(&again).unwrap(), b"a workspace");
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
        copies.of(&root, &path, &now_of(&path).unwrap(), ROOM, &[]).unwrap();
        copies.quit();
        assert!(names(&root).is_empty(), "{:?}", names(&root));
        fs::set_permissions(&path, may).unwrap();
        fs::remove_dir_all(dir).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn a_copy_cannot_be_taken_away_while_its_session_runs() {
        let dir = temp("open");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"a workspace").unwrap();
        let copies = OpenedCopies::default();
        let copy = copies.of(&root, &path, &now_of(&path).unwrap(), ROOM, &[]).unwrap();
        assert!(fs::remove_file(&copy).is_err());
        assert!(fs::write(&copy, b"another").is_err());
        assert_eq!(fs::read(&copy).unwrap(), b"a workspace");
        copies.quit();
        assert!(!copy.exists());
        fs::remove_dir_all(dir).unwrap();
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_file_locked_in_the_finder_is_copied_and_its_copy_goes_with_the_session() {
        use std::os::unix::ffi::OsStrExt;
        let dir = temp("locked");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"a workspace").unwrap();
        let c = std::ffi::CString::new(path.as_os_str().as_bytes()).unwrap();
        assert_eq!(unsafe { libc::chflags(c.as_ptr(), libc::UF_IMMUTABLE as _) }, 0);
        let copies = OpenedCopies::default();
        copies.of(&root, &path, &now_of(&path).unwrap(), ROOM, &[]).unwrap();
        copies.quit();
        assert!(names(&root).is_empty(), "{:?}", names(&root));
        assert_eq!(unsafe { libc::chflags(c.as_ptr(), 0) }, 0);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_copies_of_a_meno_that_stopped_go_as_the_next_starts_and_never_those_of_one_that_runs() {
        let dir = temp("sweep");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"a workspace").unwrap();
        let was = now_of(&path).unwrap();
        let running = OpenedCopies::default();
        let copy = running.of(&root, &path, &was, ROOM, &[]).unwrap();
        // (one that stopped: its folder and its lock left, the lock held by nobody - or no lock at all)
        let stopped = uuid::Uuid::new_v4().to_string();
        fs::create_dir(root.join(&stopped)).unwrap();
        fs::write(root.join(&stopped).join(format!("{}.meno", uuid::Uuid::new_v4())), b"x").unwrap();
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
    fn a_session_beginning_as_another_meno_clears_away_makes_no_folder_that_could_be_taken_away() {
        let dir = temp("beginning");
        let root = dir.join(OPENED);
        // (its lock file made and not yet held, as the other comes by: it tries to hold it before its copies would be
        //  taken away, before its lock file is, and after)
        for at in 0..3 {
            let (id, held) = Session::lock_made(&root).unwrap();
            let mut beginning = Some(held);
            let mut n = 0;
            sweep_seen(&root, |seen| {
                assert_eq!(seen, id);
                if n == at {
                    assert!(Session::locked(&root, &id, beginning.take().unwrap()).is_err());
                    assert!(!root.join(&id).exists());
                }
                n += 1;
            });
            assert_eq!(n, 2);
            // (the lock file gone though it is still open here: on Windows too)
            assert!(names(&root).is_empty(), "{:?}", names(&root));
            if let Some(held) = beginning {
                assert!(Session::locked(&root, &id, held).is_err());
            }
            assert!(names(&root).is_empty(), "{:?}", names(&root));
        }
        // (held first: left alone, and its folder made)
        let (id, held) = Session::lock_made(&root).unwrap();
        let session = Session::locked(&root, &id, held).unwrap();
        sweep_seen(&root, |_| panic!("a session that runs"));
        assert!(session.dir.is_dir());
        drop(session);
        sweep(&root);
        assert!(names(&root).is_empty());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn nothing_but_copies_is_taken_away_and_what_was_left_goes_at_a_later_start() {
        let dir = temp("others");
        let root = dir.join(OPENED);
        let id = || uuid::Uuid::new_v4().to_string();
        let (stopped, kept, copy) = (id(), id(), format!("{}.meno", id()));
        fs::create_dir_all(root.join(&stopped)).unwrap();
        fs::write(root.join(format!("{stopped}.lock")), b"").unwrap();
        fs::write(root.join(&stopped).join(&copy), b"a copy").unwrap();
        // (put there by somebody: files of other names, a folder named as a copy is)
        fs::write(root.join(&stopped).join("Route.meno"), b"mine").unwrap();
        fs::write(root.join(&stopped).join("notes.txt"), b"mine").unwrap();
        let folder = format!("{}.meno", id());
        fs::create_dir(root.join(&stopped).join(&folder)).unwrap();
        fs::write(root.join(&stopped).join(&folder).join("in.txt"), b"mine").unwrap();
        // (a file named as a session's folder is)
        fs::write(root.join(&kept), b"mine").unwrap();
        sweep(&root);
        let mut left = vec!["Route.meno".to_string(), "notes.txt".into(), folder.clone()];
        left.sort();
        assert_eq!(names(&root.join(&stopped)), left);
        assert_eq!(fs::read(root.join(&stopped).join(&folder).join("in.txt")).unwrap(), b"mine");
        assert_eq!(fs::read(root.join(&kept)).unwrap(), b"mine");
        // (taken out by them: the folder goes)
        fs::remove_dir_all(root.join(&stopped).join(&folder)).unwrap();
        fs::remove_file(root.join(&stopped).join("Route.meno")).unwrap();
        fs::remove_file(root.join(&stopped).join("notes.txt")).unwrap();
        sweep(&root);
        assert_eq!(names(&root), [kept]);
        fs::remove_dir_all(dir).unwrap();
    }

    /// `to` a link to the folder `from`, as this system has them; on Windows a junction, which needs no right of its own.
    fn linked(from: &Path, to: &Path) {
        #[cfg(unix)]
        std::os::unix::fs::symlink(from, to).unwrap();
        #[cfg(windows)]
        assert!(std::process::Command::new("cmd").arg("/c").arg("mklink").arg("/J").arg(to).arg(from).output().unwrap().status.success());
    }

    #[test]
    fn nothing_is_made_or_taken_away_through_a_link() {
        let dir = temp("linked");
        let id = || uuid::Uuid::new_v4().to_string();
        let path = dir.join("study.meno");
        fs::write(&path, b"a workspace").unwrap();
        let was = now_of(&path).unwrap();
        // (the folder of the copies a link to another that holds folders and files named by ids)
        let elsewhere = dir.join("elsewhere");
        let (job, file) = (id(), format!("{}.meno", id()));
        fs::create_dir_all(elsewhere.join(&job)).unwrap();
        fs::write(elsewhere.join(&job).join(&file), b"mine").unwrap();
        let root = dir.join(OPENED);
        linked(&elsewhere, &root);
        sweep(&root);
        let copies = OpenedCopies::default();
        assert!(copies.of(&root, &path, &was, ROOM, &[]).is_err());
        copies.quit();
        assert_eq!(names(&elsewhere), std::slice::from_ref(&job));
        assert_eq!(names(&elsewhere.join(&job)), std::slice::from_ref(&file));
        // (a session's folder a link, its lock held by nobody; and one in a session's folder, named as a copy is)
        let root = dir.join("opened-2");
        let (stopped, other) = (id(), id());
        fs::create_dir_all(root.join(&other)).unwrap();
        linked(&elsewhere.join(&job), &root.join(&stopped));
        fs::write(root.join(format!("{stopped}.lock")), b"").unwrap();
        linked(&elsewhere.join(&job), &root.join(&other).join(format!("{}.meno", id())));
        sweep(&root);
        assert_eq!(names(&elsewhere.join(&job)), std::slice::from_ref(&file));
        assert_eq!(fs::read(elsewhere.join(&job).join(&file)).unwrap(), b"mine");
        fs::remove_dir_all(dir).unwrap();
        assert!(!elsewhere.exists());
    }

    #[cfg(windows)]
    #[test]
    fn a_copy_another_program_holds_open_stays_till_a_later_start() {
        let dir = temp("held");
        let (root, path) = (dir.join(OPENED), dir.join("study.meno"));
        fs::write(&path, b"a workspace").unwrap();
        let copies = OpenedCopies::default();
        let copy = copies.of(&root, &path, &now_of(&path).unwrap(), ROOM, &[]).unwrap();
        let reads = kept_open(&copy).unwrap();
        copies.quit();
        assert!(copy.is_file());
        sweep(&root);
        assert!(copy.is_file());
        drop(reads);
        sweep(&root);
        assert!(names(&root).is_empty(), "{:?}", names(&root));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_room_a_disk_has_is_told() {
        assert!(room_at(&std::env::temp_dir()).is_some_and(|n| n > 0));
        assert_eq!(room_at(Path::new("/no/such/folder/at/all")), None);
    }
}
