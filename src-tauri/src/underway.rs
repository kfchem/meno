//! The files being written as Meno goes (docs/FILE-IO.md, *Save and
//! Export*). A document is written beside where it goes under a hidden name
//! of its own, and only then put in place (savefile.rs): so whenever Meno
//! goes, the file that was there is whole. But Meno's going ends the write
//! where it is, and left what it had made so far - as large as the file -
//! beside it. So every write is noted here from before it makes anything:
//! each file it makes, by its own name, and whether it is being put in
//! place. As Meno goes (`leave`), a write is given a moment to end; one that
//! has not is given up - what it made is taken away, each by the name it was
//! made under - and one being put in place is let finish. A file is made,
//! or begins to be put in place, in one step with its being noted, so that
//! none is made after its write was given up, and none taken away once it
//! is the document itself.
//!
//! All of it within a time set (`MOST`): a disk that is full, slow or gone
//! never holds Meno's going - each write is seen to apart from the rest, and
//! what has not answered by then is left, as it was before.

use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// How long a write is waited for as Meno goes, before it is given up: a default chosen here. The window is gone by
/// then, and a system shutting down gives a program some five seconds in all.
pub const ENDS: Duration = Duration::from_millis(2_500);

/// How long Meno's going is held in all, whatever the disks do: a default chosen here, as `ENDS`.
pub const MOST: Duration = Duration::from_millis(4_000);

/// How often a file that cannot be taken away - held a moment by another, an antivirus say - is tried again.
const AGAIN: Duration = Duration::from_millis(100);

/// What is written: a chemist's document, or one of Meno's own files.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum What {
    Document,
    Own,
}

/// How far a write has come.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum At {
    /// It is writing: what it made is no one's document yet, and may be taken away.
    Making,
    /// The new file is being put in place of the old: a moment, not to be broken into.
    Placing,
    /// Given up as Meno goes: it makes nothing more, and puts nothing in place.
    GivenUp,
    Ended,
}

/// A file a write made: taken away as it is given up - where `with` is named, only while that file is there (a copy
/// of the document as it was, kept beside it: never taken away where it is the only one left).
struct Made {
    path: PathBuf,
    with: Option<PathBuf>,
}

struct Steps {
    at: At,
    made: Vec<Made>,
}

/// One write under way.
struct Under {
    what: What,
    steps: Mutex<Steps>,
    /// Told as it ends.
    ended: Condvar,
}

fn locked<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Why a write given up fails: said in Meno's log alone, its window gone.
fn given_up() -> io::Error {
    io::Error::other("Meno was closing")
}

impl Under {
    /// Given up, where it is still writing: nothing more is made by it, and what it made is taken away, each tried
    /// till `till`. One being put in place is waited for till then.
    fn give_up(&self, till: Instant) {
        // (a disk that does not answer may hold this: each write is given up in a thread of its own - `Writes::give_up`)
        let mut steps = locked(&self.steps);
        if steps.at == At::Making {
            steps.at = At::GivenUp;
            let made = std::mem::take(&mut steps.made);
            drop(steps);
            for m in made {
                take_away(&m, till);
            }
            return;
        }
        while steps.at == At::Placing {
            let Some(left) = till.checked_duration_since(Instant::now()) else { return };
            steps = self.ended.wait_timeout(steps, left).unwrap_or_else(|e| e.into_inner()).0;
        }
    }
}

/// `made` taken away: the file of that very name alone, a plain one - never what a link of that name leads to - tried
/// again till `till` while another holds it.
fn take_away(made: &Made, till: Instant) {
    loop {
        match std::fs::symlink_metadata(&made.path) {
            Ok(m) if m.file_type().is_file() => {}
            _ => return,
        }
        if made.with.as_deref().is_some_and(|w| std::fs::symlink_metadata(w).is_err()) {
            return;
        }
        let Err(e) = std::fs::remove_file(&made.path) else { return };
        if Instant::now() + AGAIN >= till {
            return crate::logfile::logged!("what a save had written as Meno closed could not be taken away: {e}");
        }
        std::thread::sleep(AGAIN);
    }
}

struct Held {
    writes: Vec<Arc<Under>>,
    /// Whether no document is begun any more, Meno going.
    documents_over: bool,
    /// Whether nothing is.
    all_over: bool,
}

/// The writes under way.
pub struct Writes {
    held: Mutex<Held>,
    /// Told as one ends.
    fewer: Condvar,
}

/// This Meno's.
pub static WRITES: Writes = Writes::new();

/// A write under way, as the write itself has it: ended as it is dropped, however it ends.
pub struct Write<'a> {
    of: &'a Writes,
    under: Arc<Under>,
}

impl Write<'_> {
    /// A file made at `path` by `make`, and noted as this write's, in one step: none is made once it was given up.
    pub fn makes<T>(&self, path: &Path, make: impl FnOnce() -> io::Result<T>) -> io::Result<T> {
        self.makes_with(path, None, make)
    }

    /// As `makes`, of a copy of the file at `with`, kept beside it: given up, taken away only while that file is there.
    pub fn makes_beside<T>(&self, path: &Path, with: &Path, make: impl FnOnce() -> io::Result<T>) -> io::Result<T> {
        self.makes_with(path, Some(with), make)
    }

    fn makes_with<T>(&self, path: &Path, with: Option<&Path>, make: impl FnOnce() -> io::Result<T>) -> io::Result<T> {
        let mut steps = locked(&self.under.steps);
        if steps.at == At::GivenUp {
            return Err(given_up());
        }
        let made = make()?;
        steps.made.push(Made { path: path.to_path_buf(), with: with.map(Path::to_path_buf) });
        Ok(made)
    }

    /// The file it made at `path` taken away by the write itself. Once it was given up, what it made has been taken
    /// away already, and a file of that name may be another's: that is let be.
    pub fn unmakes(&self, path: &Path) {
        let mut steps = locked(&self.under.steps);
        if let Some(n) = steps.made.iter().position(|m| m.path == path) {
            if std::fs::remove_file(path).is_ok() {
                steps.made.remove(n);
            }
        }
    }

    /// The new file is put in place from now on: refused where the write was given up; else let finish.
    pub fn places(&self) -> io::Result<()> {
        let mut steps = locked(&self.under.steps);
        if steps.at == At::GivenUp {
            return Err(given_up());
        }
        steps.at = At::Placing;
        Ok(())
    }
}

impl Drop for Write<'_> {
    fn drop(&mut self) {
        let mut steps = locked(&self.under.steps);
        if steps.at != At::GivenUp {
            steps.at = At::Ended;
        }
        drop(steps);
        self.under.ended.notify_all();
        locked(&self.of.held).writes.retain(|w| !Arc::ptr_eq(w, &self.under));
        self.of.fewer.notify_all();
    }
}

impl Writes {
    pub const fn new() -> Self {
        Writes { held: Mutex::new(Held { writes: Vec::new(), documents_over: false, all_over: false }), fewer: Condvar::new() }
    }

    /// A write begins, before it makes anything: refused once Meno goes.
    pub fn begins(&self, what: What) -> io::Result<Write<'_>> {
        let mut held = locked(&self.held);
        if held.all_over || (held.documents_over && what == What::Document) {
            return Err(given_up());
        }
        let under = Arc::new(Under { what, steps: Mutex::new(Steps { at: At::Making, made: Vec::new() }), ended: Condvar::new() });
        held.writes.push(under.clone());
        Ok(Write { of: self, under })
    }

    /// Whether one of the writes under way is being put in place, for a test to wait for.
    #[cfg(test)]
    pub fn placing(&self) -> bool {
        locked(&self.held).writes.iter().any(|w| locked(&w.steps).at == At::Placing)
    }

    /// Meno goes: every write under way let end within `ends` - the chemist's documents not waited for where they
    /// said to leave at once (`at_once`), but for one being put in place - and what has not ended given up. Never
    /// longer than `most` in all.
    pub fn leave(&self, at_once: bool, ends: Duration, most: Duration) {
        let now = Instant::now();
        let (till, last) = (now + ends.min(most), now + most);
        if at_once {
            let documents = {
                let mut held = locked(&self.held);
                held.documents_over = true;
                held.writes.extract_if(.., |w| w.what == What::Document).collect()
            };
            give_up(documents, last);
        }
        let mut held = locked(&self.held);
        while !held.writes.is_empty() {
            let Some(left) = till.checked_duration_since(Instant::now()) else { break };
            held = self.fewer.wait_timeout(held, left).unwrap_or_else(|e| e.into_inner()).0;
        }
        (held.documents_over, held.all_over) = (true, true);
        let rest = std::mem::take(&mut held.writes);
        drop(held);
        give_up(rest, last);
    }
}

/// Each of `writes` given up, in a thread of its own - one on a disk that does not answer holds none of the rest -
/// and waited for till `last`.
fn give_up(writes: Vec<Arc<Under>>, last: Instant) {
    let (done, all) = std::sync::mpsc::channel();
    let mut going = 0;
    for w in writes {
        let done = done.clone();
        let begun = std::thread::Builder::new().name("giving up a write".into()).spawn(move || {
            w.give_up(last);
            let _ = done.send(());
        });
        going += usize::from(begun.is_ok());
    }
    for _ in 0..going {
        let Some(left) = last.checked_duration_since(Instant::now()) else { break };
        if all.recv_timeout(left).is_err() {
            break;
        }
    }
}

/// Whether the chemist said to leave at once, the save under way given up (*Leave at once*, src/lib/doc/closing.ts).
static AT_ONCE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// The page telling, just before its window goes, that the documents being written are not to be waited for: the
/// chemist said to leave at once - or, `yes` false, that this was called off: Meno goes on, and they are waited for as
/// ever once it goes, a system shutting down say.
#[tauri::command]
pub fn leave_at_once(yes: bool) {
    AT_ONCE.store(yes, std::sync::atomic::Ordering::SeqCst);
}

/// As Meno goes, by any way there is out: see `Writes::leave`.
pub fn leave() {
    WRITES.leave(AT_ONCE.load(std::sync::atomic::Ordering::SeqCst), ENDS, MOST);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::sync::mpsc::{channel, Receiver, Sender};

    const LONG: Duration = Duration::from_secs(20);
    const SHORT: Duration = Duration::from_millis(60);

    fn scratch() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("meno-underway-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        names.sort();
        names
    }

    /// A gate in a write: it says it is there, and waits to be let on.
    struct Gate {
        there: Sender<()>,
        on: Receiver<()>,
    }

    impl Gate {
        fn new() -> (Gate, Receiver<()>, Sender<()>) {
            let ((there, seen), (go, on)) = (channel(), channel());
            (Gate { there, on }, seen, go)
        }
        fn wait(&self) {
            self.there.send(()).unwrap();
            let _ = self.on.recv_timeout(LONG);
        }
    }

    fn writes() -> &'static Writes {
        Box::leak(Box::new(Writes::new()))
    }

    #[test]
    fn a_write_that_ends_in_time_is_waited_for_and_one_that_does_not_is_given_up() {
        let dir = scratch();
        let all = writes();
        for (name, ends) in [("in-time", LONG), ("too-long", SHORT)] {
            all.held.lock().unwrap().all_over = false;
            all.held.lock().unwrap().documents_over = false;
            let (part, target) = (dir.join(format!("{name}.part")), dir.join(name));
            fs::write(&target, b"old").unwrap();
            let (gate, there, go) = Gate::new();
            let (p, t) = (part.clone(), target.clone());
            let saving = std::thread::spawn(move || -> io::Result<()> {
                let w = all.begins(What::Document)?;
                w.makes(&p, || fs::write(&p, b"new"))?;
                gate.wait();
                w.places()?;
                fs::rename(&p, &t)
            });
            there.recv_timeout(LONG).unwrap();
            if name == "in-time" {
                let going = std::thread::spawn(move || all.leave(false, ends, LONG));
                std::thread::sleep(SHORT);
                assert!(!going.is_finished(), "it waits for the write");
                go.send(()).unwrap();
                going.join().unwrap();
                assert_eq!((fs::read(&target).unwrap(), saving.join().unwrap().is_ok()), (b"new".to_vec(), true));
            } else {
                let from = Instant::now();
                all.leave(false, ends, LONG);
                assert!(from.elapsed() >= SHORT && from.elapsed() < LONG / 2);
                // (gone before the write itself knows)
                assert!(!part.exists());
                go.send(()).unwrap();
                assert_eq!(saving.join().unwrap().unwrap_err().to_string(), "Meno was closing");
                assert_eq!(fs::read(&target).unwrap(), b"old");
            }
        }
        assert_eq!(names(&dir), ["in-time", "too-long"]);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_file_being_put_in_place_is_let_finish_however_meno_goes() {
        let dir = scratch();
        for at_once in [false, true] {
            let all = writes();
            let (part, target) = (dir.join("a.part"), dir.join("a"));
            fs::write(&target, b"old").unwrap();
            let (gate, there, go) = Gate::new();
            let (p, t) = (part.clone(), target.clone());
            let saving = std::thread::spawn(move || {
                let w = all.begins(What::Document).unwrap();
                w.makes(&p, || fs::write(&p, b"new")).unwrap();
                w.places().unwrap();
                gate.wait();
                fs::rename(&p, &t).unwrap();
            });
            there.recv_timeout(LONG).unwrap();
            assert!(all.placing());
            let going = std::thread::spawn(move || all.leave(at_once, SHORT, LONG));
            std::thread::sleep(SHORT * 3);
            assert!(!going.is_finished() && part.exists());
            let from = Instant::now();
            go.send(()).unwrap();
            going.join().unwrap();
            // (as soon as it is there, not at the end of the time there is)
            assert!(from.elapsed() < LONG / 2);
            saving.join().unwrap();
            assert_eq!(fs::read(&target).unwrap(), b"new");
        }
        assert_eq!(names(&dir), ["a"]);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn nothing_is_made_nor_begun_once_meno_goes() {
        let dir = scratch();
        let all = writes();
        let w = all.begins(What::Document).unwrap();
        let own = all.begins(What::Own).unwrap();
        all.leave(false, Duration::ZERO, LONG);
        for w in [&w, &own] {
            assert!(w.makes(&dir.join("late"), || fs::write(dir.join("late"), b"x")).is_err());
            assert!(w.makes_beside(&dir.join("late"), &dir, || fs::write(dir.join("late"), b"x")).is_err());
            assert!(w.places().is_err());
        }
        assert!(all.begins(What::Document).is_err() && all.begins(What::Own).is_err());
        assert!(names(&dir).is_empty());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn left_at_once_a_document_is_given_up_at_once_and_a_file_of_meno_s_own_is_waited_for() {
        let dir = scratch();
        let all = writes();
        let document = all.begins(What::Document).unwrap();
        document.makes(&dir.join("document"), || fs::write(dir.join("document"), b"x")).unwrap();
        let own = all.begins(What::Own).unwrap();
        own.makes(&dir.join("own"), || fs::write(dir.join("own"), b"x")).unwrap();
        let (going, d) = (std::thread::spawn(move || all.leave(true, LONG, LONG)), dir.join("document"));
        let from = Instant::now();
        while d.exists() && from.elapsed() < LONG {
            std::thread::sleep(Duration::from_millis(5));
        }
        assert!(!d.exists() && !going.is_finished() && dir.join("own").exists());
        // (no document begun meanwhile; a file of Meno's own still may be)
        assert!(all.begins(What::Document).is_err());
        drop(all.begins(What::Own).unwrap());
        assert!(!going.is_finished());
        own.places().unwrap();
        drop(own);
        going.join().unwrap();
        assert!(from.elapsed() < LONG / 2);
        assert_eq!(names(&dir), ["own"]);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_disk_that_does_not_answer_holds_neither_meno_s_going_nor_the_rest() {
        let dir = scratch();
        let all = writes();
        // (one hung as it makes its file; one hung as it is put in place; one that can be given up)
        let (making, makes, go_making) = Gate::new();
        let (placing, places, go_placing) = Gate::new();
        let hung = [
            std::thread::spawn(move || {
                let w = all.begins(What::Document).unwrap();
                let _ = w.makes(Path::new("nowhere"), || Ok(making.wait()));
            }),
            std::thread::spawn(move || {
                let w = all.begins(What::Document).unwrap();
                w.places().unwrap();
                placing.wait();
            }),
        ];
        makes.recv_timeout(LONG).unwrap();
        places.recv_timeout(LONG).unwrap();
        let w = all.begins(What::Document).unwrap();
        w.makes(&dir.join("part"), || fs::write(dir.join("part"), b"x")).unwrap();
        for at_once in [false, true] {
            let from = Instant::now();
            all.leave(at_once, SHORT, SHORT * 5);
            assert!(from.elapsed() < LONG / 2, "{:?}", from.elapsed());
            assert!(names(&dir).is_empty());
        }
        go_making.send(()).unwrap();
        go_placing.send(()).unwrap();
        for h in hung {
            h.join().unwrap();
        }
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn one_write_hung_alone_is_waited_for_no_longer_than_there_is_time() {
        let all = writes();
        let (making, makes, go) = Gate::new();
        let hung = std::thread::spawn(move || {
            let w = all.begins(What::Document).unwrap();
            let _ = w.makes(Path::new("nowhere"), || Ok(making.wait()));
        });
        makes.recv_timeout(LONG).unwrap();
        let from = Instant::now();
        all.leave(true, SHORT, SHORT * 5);
        assert!(from.elapsed() < LONG / 2, "{:?}", from.elapsed());
        go.send(()).unwrap();
        hung.join().unwrap();
    }

    #[test]
    fn only_what_the_write_made_is_taken_away_by_its_own_name() {
        let dir = scratch();
        let id = uuid::Uuid::new_v4();
        let mine = dir.join(format!(".work.meno.{id}.part"));
        // (another save's, another Meno's, the document itself, a folder of the name)
        let others = [format!(".work.meno.{}.part", uuid::Uuid::new_v4()), format!(".other.meno.{id}.part"), "work.meno".to_string()];
        for o in &others {
            fs::write(dir.join(o), b"theirs").unwrap();
        }
        let all = writes();
        let w = all.begins(What::Document).unwrap();
        w.makes(&mine, || fs::write(&mine, b"x")).unwrap();
        // (one it could not make, as there was one of that name: not its own)
        assert!(w.makes(&dir.join("work.meno"), || fs::OpenOptions::new().write(true).create_new(true).open(dir.join("work.meno"))).is_err());
        w.makes(&dir.join("folder"), || fs::create_dir(dir.join("folder"))).unwrap();
        fs::write(dir.join("folder").join("inside"), b"theirs").unwrap();
        all.leave(false, Duration::ZERO, LONG);
        let mut left: Vec<String> = others.to_vec();
        left.push("folder".into());
        left.sort();
        assert_eq!(names(&dir), left);
        assert!(others.iter().all(|o| fs::read(dir.join(o)).unwrap() == b"theirs"));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_copy_kept_beside_is_never_taken_away_where_it_is_the_only_one() {
        let dir = scratch();
        for (there, left) in [(true, vec!["work.meno"]), (false, vec!["work.meno.bak"])] {
            let (target, kept) = (dir.join("work.meno"), dir.join("work.meno.bak"));
            fs::write(&target, b"old").unwrap();
            let all = writes();
            let w = all.begins(What::Document).unwrap();
            w.makes_beside(&kept, &target, || fs::copy(&target, &kept)).unwrap();
            if !there {
                fs::remove_file(&target).unwrap();
            }
            all.leave(false, Duration::ZERO, LONG);
            assert_eq!(names(&dir), left);
            assert_eq!(fs::read(dir.join(left[0])).unwrap(), b"old");
        }
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_write_takes_away_only_what_it_still_holds_as_its_own() {
        let dir = scratch();
        let (target, kept) = (dir.join("work.meno"), dir.join("work.meno.bak"));
        fs::write(&target, b"old").unwrap();
        for given_up in [false, true] {
            let all = writes();
            let w = all.begins(What::Document).unwrap();
            w.makes_beside(&kept, &target, || fs::copy(&target, &kept)).unwrap();
            // (never one it did not make)
            w.unmakes(&target);
            assert_eq!(names(&dir), ["work.meno", "work.meno.bak"]);
            if given_up {
                all.leave(false, Duration::ZERO, LONG);
            } else {
                w.unmakes(&kept);
            }
            assert_eq!(names(&dir), ["work.meno"]);
            // (another Meno saving the same file, which finds the name free)
            fs::write(&kept, b"theirs").unwrap();
            w.unmakes(&kept);
            all.leave(false, Duration::ZERO, LONG);
            assert_eq!(fs::read(&kept).unwrap(), b"theirs", "given up: {given_up}");
            fs::remove_file(&kept).unwrap();
        }
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn leaving_at_once_can_be_called_off() {
        let now = || AT_ONCE.load(std::sync::atomic::Ordering::SeqCst);
        leave_at_once(true);
        assert!(now());
        leave_at_once(false);
        assert!(!now());
    }

    #[cfg(unix)]
    #[test]
    fn a_link_where_its_file_was_is_let_be_with_what_it_leads_to() {
        let dir = scratch();
        let (part, theirs) = (dir.join("part"), dir.join("theirs"));
        fs::write(&theirs, b"theirs").unwrap();
        let all = writes();
        let w = all.begins(What::Document).unwrap();
        w.makes(&part, || std::os::unix::fs::symlink(&theirs, &part)).unwrap();
        all.leave(false, Duration::ZERO, LONG);
        assert_eq!(names(&dir), ["part", "theirs"]);
        assert_eq!(fs::read(&theirs).unwrap(), b"theirs");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn what_another_holds_a_moment_is_taken_away_once_it_is_let_go() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = scratch();
        let part = dir.join("part");
        let all = writes();
        let w = all.begins(What::Document).unwrap();
        w.makes(&part, || fs::write(&part, b"x")).unwrap();
        // (opened with no leave to take it away: as an antivirus looking into it)
        let held = fs::OpenOptions::new().read(true).share_mode(1).open(&part).unwrap();
        let going = std::thread::spawn(move || all.leave(false, Duration::ZERO, LONG));
        std::thread::sleep(SHORT * 3);
        assert!(part.exists() && !going.is_finished());
        drop(held);
        going.join().unwrap();
        assert!(!part.exists());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn with_nothing_being_written_meno_goes_at_once() {
        let all = writes();
        drop(all.begins(What::Document).unwrap());
        let from = Instant::now();
        all.leave(false, LONG, LONG);
        assert!(from.elapsed() < LONG / 2);
        // (and what it is held for as a system shuts down is under the five seconds that gives)
        assert!(ENDS < MOST && MOST < Duration::from_secs(5));
    }
}
