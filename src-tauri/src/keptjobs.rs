//! A job's files kept in a workspace's file (docs/FILE-IO.md, *A step's
//! jobs*): what a step's jobs were given, what their programs wrote and
//! what they said, read from each job's folder (jobs.rs) as a workspace is
//! saved, each by its SHA-256, and written into the `.meno` from the disk -
//! never through the page, which a study's outputs, hundreds of megabytes,
//! would not pass through whole.
//!
//! - [`job_kept`] lists a job's files with their sizes, SHA-256s and what
//!   each is to the job (`Role`), and names those there that could not be
//!   read: the page decides what is kept and writes the list into the
//!   workspace;
//! - [`append_job_files`] adds them to a workspace's file as it is written,
//!   each deflated, and only if it is still what its SHA-256 says;
//! - [`job_write_back`] writes the files a workspace kept of a job back out,
//!   where its folder is not on this computer, for *Show files*.
//!
//! A job's `job.json` (its program's path and environment on this computer)
//! and `state.json` (Meno's record of it) are never kept. Nothing kept is
//! altered: a program's output can name this computer's user, folders and
//! host, and it is kept as the program wrote it - or, with the step's
//! *Don't keep raw outputs*, left out.

use crate::jobs;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{self, Read, Seek, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::SystemTime;
use tauri::AppHandle;

/// What a job was given and what its plugin reads back, written beside it
/// as it is made: what a step's *Don't keep raw outputs* keeps.
const ROLES: &str = "kept.json";
/// The files of a job's folder kept besides those of its work folder: what its programs said.
const LOGS: [&str; 2] = ["log.txt", "after.txt"];
/// Where the files a workspace kept of a job are written back out, in Meno's local data folder.
const WRITTEN_BACK: &str = "jobs-kept";
/// How hard a job's files are deflated, kept: fast - they are written on every save.
const LEVEL: i64 = 1;
/// How much of a file is read at a time.
const CHUNK: usize = 1 << 20;

#[derive(Serialize, Deserialize, Default, Debug, PartialEq)]
pub struct Roles {
    /// The files written for it, in its work folder.
    #[serde(default)]
    pub inputs: Vec<String>,
    /// The files its plugin reads back once it is done.
    #[serde(default)]
    pub reads: Vec<String>,
}

/// Writes what a job was given and what is read back of it, beside it.
pub fn write_roles(dir: &Path, inputs: Vec<String>, reads: Vec<String>) -> io::Result<()> {
    let text = serde_json::to_string(&Roles { inputs, reads }).map_err(io::Error::other)?;
    fs::write(dir.join(ROLES), text)
}

/// The files a job's plugin reads back of it once it is done, as it was made (`write_roles`): each a name inside its work
/// folder (jobs `inside_name`) - none, where nothing says.
pub fn reads_of(dir: &Path) -> Vec<String> {
    read_roles(dir).map(|r| r.reads.into_iter().filter(|n| crate::jobs::inside_name(n)).collect()).unwrap_or_default()
}

fn read_roles(dir: &Path) -> Option<Roles> {
    serde_json::from_str(&fs::read_to_string(dir.join(ROLES)).ok()?).ok()
}

/// What a file is to its job: given it, read back of it, what its programs said, or anything else it wrote.
#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Input,
    Read,
    Log,
    Raw,
}

/// A job's file, as a workspace keeps it: its name in the job's folder
/// (`work/...`, `log.txt`, `after.txt`), its size, its SHA-256, about how
/// much it comes to deflated, and what it is to the job.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct KeptJobFile {
    pub name: String,
    pub size: u64,
    pub sha256: String,
    pub deflated: u64,
    pub role: Role,
    /// Where the job never said what it was given and read back (made by a Meno before this): every file of its work folder is `raw`.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub unsure: bool,
}

/// A file in a job's folder that could not be read as the folder was listed - another program holds it, or Windows opens
/// no file by its name (jobs `taken_for_another`), or no text names it (`as_text`), say - or a
/// folder in it that could not be looked through: by its name, as `KeptJobFile` has it, its size - none where that is
/// not known, or it is a folder - and what it is to the job. Never one that is gone.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct UnreadJobFile {
    pub name: String,
    pub size: Option<u64>,
    pub role: Role,
    /// A folder: what is in it, and what that is to the job, not known - its `role` says nothing.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub folder: bool,
}

/// A job's files a workspace may keep, and those there that could not be read: never one left out unsaid.
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct KeptFiles {
    pub files: Vec<KeptJobFile>,
    pub unread: Vec<UnreadJobFile>,
    /// Whether its work folder holds more than Meno looks at (jobs `work_files_told`): files of it that are in neither list are there then.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub more: bool,
}

/// A file's SHA-256 and deflated size, by where it is, its size and when it was written: a job's files do not change once it is done, and are read once a session.
type Seen = HashMap<(PathBuf, u64, Option<SystemTime>), (String, u64)>;
static SEEN: Mutex<Option<Seen>> = Mutex::new(None);

/// Counts what is written to it.
struct Counted(u64);
impl Write for Counted {
    fn write(&mut self, b: &[u8]) -> io::Result<usize> {
        self.0 += b.len() as u64;
        Ok(b.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// Whether `file`, open, gives its bytes now: its first read - another program may hold them though it opens (Windows).
fn gives(file: &mut File) -> io::Result<()> {
    io::copy(&mut Read::take(&mut *file, 1), &mut io::sink())?;
    file.rewind()
}

/// A file's SHA-256, in hex, and how much it comes to deflated as it is kept: none where it cannot be read now, though it was before.
fn digest(path: &Path) -> io::Result<(String, u64)> {
    let mut file = File::open(path)?;
    gives(&mut file)?;
    let meta = file.metadata()?;
    let key = (path.to_path_buf(), meta.len(), meta.modified().ok());
    if let Some(hit) = SEEN.lock().ok().and_then(|s| s.as_ref().and_then(|m| m.get(&key).cloned())) {
        return Ok(hit);
    }
    let mut sha = Sha256::new();
    let mut deflate = flate2::write::DeflateEncoder::new(Counted(0), flate2::Compression::new(LEVEL as u32));
    let mut buf = vec![0u8; CHUNK];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        sha.update(&buf[..n]);
        deflate.write_all(&buf[..n])?;
    }
    let out = (hex(&sha.finalize()), deflate.finish()?.0);
    if let Ok(mut s) = SEEN.lock() {
        s.get_or_insert_with(HashMap::new).insert(key, out.clone());
    }
    Ok(out)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// A job's files a workspace may keep, from its folder `dir`: its work
/// folder's, then its logs - each with what it is to the job. One there that
/// cannot be read is named, never left out as if it were not there: the
/// save then takes it from the file last kept, or says it has it not. Of a
/// work folder with more in it than Meno looks at, what the job was given
/// and what was read back of it are looked for by their names, and so is
/// each of `also` - what a workspace's file has of it already: none of them
/// taken for gone only because the looking through did not come to it.
pub fn kept_files(dir: &Path, also: &[String]) -> KeptFiles {
    listed_with(dir, also, jobs::work_files_told(dir))
}

/// `kept_files`, its work folder looked through already (`told`).
fn listed_with(dir: &Path, also: &[String], told: jobs::Told) -> KeptFiles {
    let roles = read_roles(dir);
    let handed = jobs::handed_folders(dir);
    let role_of = |rel: &String| match &roles {
        Some(r) if r.inputs.contains(rel) => Role::Input,
        Some(r) if r.reads.contains(rel) => Role::Read,
        _ => Role::Raw,
    };
    let jobs::Told { mut files, unnamed, unseen, cut } = told;
    if cut {
        let listed: HashSet<&str> = files.iter().map(String::as_str).collect();
        let named = roles.iter().flat_map(|r| r.inputs.iter().chain(&r.reads)).map(String::as_str).chain(also.iter().filter_map(|n| n.strip_prefix("work/")));
        let there: std::collections::BTreeSet<String> = named.filter(|rel| !listed.contains(rel) && jobs::inside_name(rel) && in_work(dir, rel)).map(String::from).collect();
        files.extend(there);
    }
    let mut names: Vec<(String, Role)> = files
        .into_iter()
        // (never a file a preset plugin handed it: that plugin's, not the job's)
        .filter(|rel| !handed.iter().any(|h| rel.starts_with(h.as_str())))
        .map(|rel| (format!("work/{rel}"), role_of(&rel)))
        .collect();
    names.sort_by(|a, b| a.0.cmp(&b.0));
    names.extend(LOGS.iter().filter(|l| dir.join(l).is_file()).map(|l| (l.to_string(), Role::Log)));
    let mut out = KeptFiles { more: cut, ..Default::default() };
    // (a large one alone: a disk reads no faster for being asked for several)
    let large = Mutex::new(());
    let read = several(names, |(name, role)| {
        let path = dir.join(&name);
        // (never another file's bytes under its name: not to be read, where it is there still)
        if jobs::taken_for_another(dir, &path) {
            return there_as_listed(dir, &name).then_some(Err(UnreadJobFile { name, size: None, role, folder: false }));
        }
        let size = fs::metadata(&path).map(|m| m.len()).ok();
        let _alone = size.is_some_and(|n| n > CHUNK as u64).then(|| large.lock());
        match digest(&path) {
            Ok((sha256, deflated)) => Some(Ok(KeptJobFile { unsure: roles.is_none() && role == Role::Raw, name, size: size.unwrap_or(0), sha256, deflated, role })),
            // (gone since it was listed: not there)
            Err(e) if e.kind() == io::ErrorKind::NotFound => None,
            Err(_) => Some(Err(UnreadJobFile { name, size, role, folder: false })),
        }
    });
    for one in read.into_iter().flatten() {
        match one {
            Ok(f) => out.files.push(f),
            Err(u) => out.unread.push(u),
        }
    }
    // (one no text names, there and not to be asked for: never left out unsaid)
    let unnamed = unnamed.into_iter().filter(|rel| !handed.iter().any(|h| rel.starts_with(h.as_str())));
    out.unread.extend(unnamed.map(|rel| UnreadJobFile { role: role_of(&rel), name: format!("work/{rel}"), size: None, folder: false }));
    // (a folder of its work folder not looked through - or its work folder itself: what is in it not known)
    let folders = unseen.into_iter().filter(|rel| !handed.iter().any(|h| format!("{rel}/").starts_with(h.as_str())));
    out.unread.extend(folders.map(|rel| UnreadJobFile { name: format!("work/{rel}").trim_end_matches('/').to_string(), size: None, role: Role::Raw, folder: true }));
    out
}

/// `each` of `all`, in their order, several at once: of a folder of thousands of small files, each is waited for far
/// longer than it is read.
fn several<T: Send, R: Send>(all: Vec<T>, each: impl Fn(T) -> R + Sync) -> Vec<R> {
    const AT_ONCE: usize = 8;
    if all.len() < 2 * AT_ONCE {
        return all.into_iter().map(each).collect();
    }
    let mut out: Vec<Option<R>> = all.iter().map(|_| None).collect();
    let todo = Mutex::new(all.into_iter().zip(out.iter_mut()));
    // (let go of before what it gave is read)
    let next = || todo.lock().ok()?.next();
    std::thread::scope(|s| {
        for _ in 0..AT_ONCE {
            s.spawn(|| {
                while let Some((one, at)) = next() {
                    *at = Some(each(one));
                }
            });
        }
    });
    out.into_iter().flatten().collect()
}

/// Whether the file `rel` is in the work folder of the job's folder `dir`, as looking through it would have listed it:
/// through no link, there or on the way to it.
fn in_work(dir: &Path, rel: &str) -> bool {
    let mut at = dir.join("work");
    let mut kind = None;
    for part in rel.split('/') {
        if matches!(part, "" | ".") || (cfg!(windows) && part.contains('\\')) {
            return false;
        }
        if kind.is_some_and(|k: fs::FileType| !k.is_dir()) {
            return false;
        }
        at.push(part);
        let Ok(meta) = fs::symlink_metadata(&at) else { return false };
        kind = Some(meta.file_type());
    }
    kind.is_some_and(|k| k.is_file())
}

/// Whether `name` is in the job's folder `dir` as it was listed, whatever the system takes its path for (jobs
/// `taken_for_another`): asked by the folder's path as the system spells it, which it then takes as it is. Where that is
/// not to be known, it is.
fn there_as_listed(dir: &Path, name: &str) -> bool {
    fs::canonicalize(dir).map_or(true, |dir| fs::symlink_metadata(name.split('/').fold(dir, |at, part| at.join(part))).is_ok())
}

/// Whether `name` is one a job's kept file may have: in its work folder, or one of its logs.
pub fn kept_name(name: &str) -> bool {
    LOGS.contains(&name) || name.strip_prefix("work/").is_some_and(jobs::inside_name)
}

/// A job's files a workspace may keep, and those that could not be read, where its folder is on this computer; none where it is not. `also`: the names of those a workspace's file has of it already.
#[tauri::command]
pub async fn job_kept(app: AppHandle, id: String, also: Vec<String>) -> Result<Option<KeptFiles>, String> {
    if !jobs::job_id_ok(&id) {
        return Err(format!("no job {id}"));
    }
    // (in whichever jobs' folder holds it: the working folder chosen, or Meno's own)
    let Some(dir) = jobs::job_in(&jobs::all_roots(&app)?, &id) else {
        return Ok(None);
    };
    tauri::async_runtime::spawn_blocking(move || Some(kept_files(&dir, &also))).await.map_err(|e| e.to_string())
}

/// A job's file to be added to a workspace's file: by its SHA-256, from the
/// job `job`'s folder, where it is `name` - or, where its folder is not on
/// this computer, from the workspace's file it was opened from (`from`), which
/// keeps it as `files/<sha256>` - or from where Meno set it down for this
/// save as the page sent it (`staged`: the save's own id; `job_file_staged`),
/// found nowhere else.
#[derive(Deserialize, Clone, Debug, Default)]
pub struct Appended {
    pub sha256: String,
    pub job: String,
    pub name: String,
    #[serde(default)]
    pub from: Option<PathBuf>,
    /// Where `from` is a copy kept beside a place (`Found`'s `via`): that place.
    #[serde(default)]
    pub via: Option<PathBuf>,
    #[serde(default)]
    pub staged: Option<String>,
    /// The folder a staged one was set down in, as `write_document` finds it from `staged`: never the page's to say.
    #[serde(skip)]
    pub staged_at: Option<PathBuf>,
    /// Not a job's: one of the workspace's own files - an output its molecules were read from, a text, a PDF, a
    /// picture - by its media type, which says how it is kept (`kept_options`); `job` and `name` then say nothing of where it is.
    #[serde(default)]
    pub media: Option<String>,
    /// An output's own file, where it was read from (`media`): taken from there, where it is still what its SHA-256 says.
    #[serde(default)]
    pub at: Option<PathBuf>,
    /// A PDF Meno holds (`media`, pdf.rs): taken from where it holds it.
    #[serde(default)]
    pub pdf: bool,
    /// Where Meno holds its PDFs, as `write_document` finds it: never the page's to say.
    #[serde(skip)]
    pub pdfs_at: Option<PathBuf>,
}

/// How a workspace's own file is kept in its file, by its media type, as the page has always kept them
/// (src/lib/doc/menoFile.ts): a text - an output, a text, its words - deflated; anything else - a PDF, a picture, a
/// film - stored as it is.
fn kept_options(media: &str) -> zip::write::SimpleFileOptions {
    let options = zip::write::SimpleFileOptions::default().large_file(false);
    if media.starts_with("text/") {
        options.compression_method(zip::CompressionMethod::Deflated).compression_level(Some(TEXT_LEVEL))
    } else {
        options.compression_method(zip::CompressionMethod::Stored)
    }
}

/// How hard a text a workspace keeps is deflated, as the page deflated it.
const TEXT_LEVEL: i64 = 6;

/// Where the job files the page sends for a save are set down until it is written, in Meno's local data folder: a folder for each save.
pub(crate) const STAGED: &str = "saving";

/// The folder the job files sent for the save `save` are set down in, under `root` (`STAGED`): none where `save` is not a save's id.
pub(crate) fn staged_in(root: &Path, save: &str) -> Option<PathBuf> {
    uuid::Uuid::parse_str(save).ok().filter(|u| u.hyphenated().to_string() == save).map(|_| root.join(save))
}

/// The folder the files of the job `id` are read from, and whether it is its own: its own, in whichever of the jobs'
/// folders `jobs_roots` holds it; or, where none does, the one *Show files* wrote what a workspace kept of it back out
/// to (`WRITTEN_BACK`), beside Meno's own jobs' folder - the last of them (jobs.rs `all_roots`).
fn folder_of(jobs_roots: &[PathBuf], id: &str) -> Option<(PathBuf, bool)> {
    if let Some(dir) = jobs::job_in(jobs_roots, id) {
        return Some((dir, true));
    }
    let back = jobs_roots.last()?.parent()?.join(WRITTEN_BACK).join(id);
    back.is_dir().then_some((back, false))
}

/// Whether `sha256` is a SHA-256 as Meno writes one: 64 lower-case hex digits.
fn is_sha(sha256: &str) -> bool {
    sha256.len() == 64 && sha256.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// Streams `from` into `out`, a piece of at most `buf`'s length at a time - never the whole held at once - and gives back the SHA-256 of what passed.
fn copied_checked<R: Read, W: Write>(from: &mut R, out: &mut W, buf: &mut [u8]) -> io::Result<String> {
    let mut sha = Sha256::new();
    loop {
        let n = from.read(buf)?;
        if n == 0 {
            return Ok(hex(&sha.finalize()));
        }
        sha.update(&buf[..n]);
        out.write_all(&buf[..n])?;
    }
}

/// The most a workspace's file may come to, saved: one Meno can open again.
/// Opening reads the whole file into the page, and its reader takes no ZIP64
/// (src/lib/binary/zip.ts) - so never 4 GB. On a Mac (32 GB, macOS 26) a
/// workspace file of 2 GB opened, the most tried (2026-10-22, #555): this is
/// half of it.
pub const MOST_WORKSPACE_FILE: u64 = 1 << 30;

/// A size as Meno says one of a workspace: megabytes, or gigabytes to a tenth from one up.
fn sized(n: u64) -> String {
    if n >= 1 << 30 { format!("{:.1} GB", n as f64 / (1u64 << 30) as f64) } else { format!("{} MB", n.div_ceil(1 << 20)) }
}

/// Fails, saying so, where the workspace's file `file`, as written, comes to
/// more than `most`: written, it would not open again. Before it takes the
/// place of the one there, which is then as it was.
pub fn within_most(file: &File, most: u64) -> io::Result<()> {
    let len = file.metadata()?.len();
    if len <= most {
        return Ok(());
    }
    Err(io::Error::other(format!(
        "it would come to {}, and a workspace file Meno can open again holds at most {}. Nothing was written: the file there is as it was. Don't keep raw outputs on its largest steps, or take files out of it, and save again",
        sized(len),
        sized(most)
    )))
}

/// The file `name` in the job's folder `dir`, opened to be read - only a
/// plain file inside it: never through a link, there or on the way to it,
/// whatever the page's list says.
fn open_inside(dir: &Path, name: &str) -> io::Result<File> {
    let path = dir.join(name);
    let not_plain = || io::Error::other("it is not a plain file in its job's folder");
    if !fs::symlink_metadata(&path)?.file_type().is_file() {
        return Err(not_plain());
    }
    if !fs::canonicalize(&path)?.starts_with(fs::canonicalize(dir)?) {
        return Err(not_plain());
    }
    let mut options = fs::OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NOFOLLOW);
    }
    let file = options.open(&path)?;
    if !file.metadata()?.file_type().is_file() {
        return Err(not_plain());
    }
    Ok(file)
}

/// The workspace files job files are carried from, each opened once.
type Sources = HashMap<PathBuf, zip::ZipArchive<File>>;

/// Streams what `from` holds of `sha256` into `out`, checking it is that.
fn carried<W: Write>(sources: &mut Sources, from: &Path, sha256: &str, out: &mut W, buf: &mut [u8]) -> Result<(), String> {
    let what = || from.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    if !sources.contains_key(from) {
        let archive = File::open(from).map_err(|e| e.to_string()).and_then(|f| zip::ZipArchive::new(f).map_err(|e| e.to_string()));
        sources.insert(from.to_path_buf(), archive.map_err(|e| format!("{} could not be read: {e}", what()))?);
    }
    let archive = sources.get_mut(from).expect("opened above");
    let mut entry = archive.by_name(&format!("files/{sha256}")).map_err(|_| format!("{} no longer holds a file it kept", what()))?;
    if copied_checked(&mut entry, out, buf).map_err(|e| format!("{}: {e}", what()))? != sha256 {
        return Err(format!("{} no longer holds a file it kept as it was", what()));
    }
    Ok(())
}

/// Adds job files to the workspace file `zip` - a zip, as the page wrote it,
/// which lists them already (`files.json`) - each from its job's folder in
/// whichever of the jobs' folders `jobs_roots` holds it, or where it was written back out (`folder_of`), as `files/<sha256>`, deflated; one it holds already, or
/// added already, once - or, carried (`from`), from the workspace file it
/// was opened from, read from it as it is written. Fails, saying which,
/// where a file is no longer there, is not a plain file in its job's
/// folder, or is no longer what its SHA-256 says: the file is then not to
/// be kept as it is (docs/FILE-IO.md, *Saving*).
pub fn append_job_files<F: Read + Write + Seek>(zip: F, jobs_roots: &[PathBuf], appended: &[Appended]) -> Result<F, String> {
    let archive = zip::ZipArchive::new(zip).map_err(|e| format!("the workspace's file as written: {e}"))?;
    let mut held: HashSet<String> = archive.file_names().map(str::to_string).collect();
    let mut out = zip::ZipWriter::new_append(archive.into_inner()).map_err(|e| format!("the workspace's file as written: {e}"))?;
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .compression_level(Some(LEVEL))
        .large_file(false);
    let mut buf = vec![0u8; CHUNK];
    let mut sources = Sources::new();
    for a in appended {
        let entry = format!("files/{}", a.sha256);
        if !held.insert(entry.clone()) {
            continue;
        }
        let ours = a.media.as_deref().map(kept_options);
        if ours.is_some() && !is_sha(&a.sha256) {
            return Err(format!("not a file a workspace keeps: {}", a.name));
        }
        if ours.is_none() && (!jobs::job_id_ok(&a.job) || !kept_name(&a.name) || !is_sha(&a.sha256)) {
            return Err(format!("not a job's file: {} {}", a.job, a.name));
        }
        let options = ours.unwrap_or(options);
        if let Some(from) = &a.from {
            out.start_file(entry.as_str(), options).map_err(|e| e.to_string())?;
            carried(&mut sources, from, &a.sha256, &mut out, &mut buf).map_err(|e| format!("{} could not be kept: {e}", a.name))?;
            continue;
        }
        let gone = |e: io::Error| format!("{} could not be kept: {e}", a.name);
        if a.staged.is_some() {
            // (sent by the page, found nowhere else: as Meno set it down for this save, checked again as it is added)
            let dir = a.staged_at.as_deref().ok_or_else(|| gone(io::Error::from(io::ErrorKind::NotFound)))?;
            let mut file = open_inside(dir, &a.sha256).map_err(gone)?;
            out.start_file(entry.as_str(), options).map_err(|e| e.to_string())?;
            if copied_checked(&mut file, &mut out, &mut buf).map_err(gone)? != a.sha256 {
                return Err(format!("{} could not be kept: what was sent of it is not what it was", a.name));
            }
            continue;
        }
        if ours.is_some() {
            // (an output's own file, where it was; or a PDF where Meno holds it - each checked as it is added)
            let mut file = match (&a.at, a.pdf) {
                (Some(at), _) => plain_file(at).map_err(gone)?,
                (None, true) => {
                    let dir = a.pdfs_at.as_deref().ok_or_else(|| gone(io::Error::from(io::ErrorKind::NotFound)))?;
                    open_inside(dir, &format!("{}.pdf", a.sha256)).map_err(gone)?
                }
                (None, false) => return Err(gone(io::Error::other("nothing said where it is"))),
            };
            out.start_file(entry.as_str(), options).map_err(|e| e.to_string())?;
            if copied_checked(&mut file, &mut out, &mut buf).map_err(gone)? != a.sha256 {
                return Err(format!("{} could not be kept: it changed while the workspace was saved", a.name));
            }
            continue;
        }
        let (dir, _) = folder_of(jobs_roots, &a.job).ok_or_else(|| gone(io::Error::from(io::ErrorKind::NotFound)))?;
        let mut file = open_inside(&dir, &a.name).map_err(gone)?;
        out.start_file(entry.as_str(), options).map_err(|e| e.to_string())?;
        if copied_checked(&mut file, &mut out, &mut buf).map_err(gone)? != a.sha256 {
            return Err(format!("{} changed while the workspace was saved", a.name));
        }
    }
    out.finish().map_err(|e| e.to_string())
}

/// A file the page may read, as it is now: its size, and when it was last
/// written (milliseconds since 1970) - what a save looks at to know whether
/// the workspace's file it replaces is large already, and whether one it
/// was opened from is still as it was. None where it is not there, or not a
/// file the page could have read (`savefile::may_read`).
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct FileNow {
    pub size: u64,
    pub mtime: Option<u64>,
}

#[tauri::command]
pub fn file_now(app: AppHandle, path: PathBuf) -> Option<FileNow> {
    if !crate::savefile::may_read(&app, &path) {
        return None;
    }
    now_of(&path)
}

/// A job file a save keeps whose job's folder the page did not find: by its
/// SHA-256, its job and name, its size, and the workspace files the page
/// knows it was in this session (`from`), newest first.
#[derive(Deserialize, Clone, Debug)]
pub struct Asked {
    pub sha256: String,
    pub job: String,
    pub name: String,
    pub size: u64,
    #[serde(default)]
    pub from: Vec<PathBuf>,
}

/// Where a job file asked for is: in the workspace file `from`, or - none - in its job's folder, or the one it was written back out to.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Found {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
    /// Where `from` is a copy kept beside a place the page named, that place (`write_document` takes a copy from
    /// beside a place it may read, or beside the file that place's links reach, and from nowhere else).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub via: Option<String>,
}

/// How many copies kept beside a file (`<name>.bak`, `<name>.1.bak` and on) are looked in for a job file, at most: the
/// latest numbered. A save with no room for every job file keeps one each time.
const MOST_COPIES_LOOKED_IN: usize = 100;

/// How many a save keeps beside one file (savefile.rs `MOST_KEPT`).
const MOST_COPIES: usize = 1000;

/// How many numbers in a row without a copy end the looking for more: a save numbers a copy by the first one free, so
/// that there are gaps only where some were taken away.
const FREE_IN_A_ROW: usize = 16;

/// The copies of `path` a save kept beside it (savefile.rs `kept_beside`), the latest numbered first.
fn copies_beside(path: &Path) -> Vec<PathBuf> {
    let (Some(dir), Some(name)) = (path.parent(), path.file_name()) else { return Vec::new() };
    let mut copies = Vec::new();
    let mut free = 0;
    for n in 0..MOST_COPIES {
        let mut kept = name.to_os_string();
        kept.push(if n == 0 { ".bak".to_string() } else { format!(".{n}.bak") });
        let kept = dir.join(kept);
        if kept.is_file() {
            copies.push(kept);
            free = 0;
            continue;
        }
        free += 1;
        if free == FREE_IN_A_ROW {
            break;
        }
    }
    copies.reverse();
    copies.truncate(MOST_COPIES_LOOKED_IN);
    copies
}

/// Whether a save may take kept files from `from`, as `may_read` says what the page may read: a file it may read;
/// or a copy a save kept beside one (`copy_of`) - or beside the file one reaches through links (`via`, the place the
/// lookup named it by; or `target`, the file written) - and nothing else: what `found_where` and `kept_where` may
/// name, and no more.
pub(crate) fn may_take_from(from: &Path, via: Option<&Path>, target: Option<&Path>, may_read: impl Fn(&Path) -> bool) -> bool {
    if may_read(from) {
        return true;
    }
    let real = |p: &Path| crate::savefile::real_target(p).ok();
    copy_of(from).into_iter().any(|original| {
        may_read(&original) || target.is_some_and(|t| real(t).as_deref() == Some(original.as_path())) || via.is_some_and(|v| may_read(v) && (v == original || real(v).as_deref() == Some(original.as_path())))
    })
}

/// The files `path` may be a copy of, kept beside one by a save - each file whose copies `copies_beside` may name
/// it among, whatever that file's name (`x.2.bak` is the copy `.2` of `x`, and the first copy of `x.2`): none where
/// it is no such copy.
pub(crate) fn copy_of(path: &Path) -> Vec<PathBuf> {
    let Some(stem) = path.file_name().and_then(|n| n.to_str()).and_then(|n| n.strip_suffix(".bak")) else { return Vec::new() };
    let numbered = stem.rsplit_once('.').and_then(|(s, n)| n.parse::<usize>().ok().filter(|&k| (1..MOST_COPIES).contains(&k) && n == k.to_string()).map(|_| s));
    [Some(stem), numbered].into_iter().flatten().filter(|s| !s.is_empty()).map(|s| path.with_file_name(s)).collect()
}

/// What there is where a save looks for the files it keeps.
enum Place {
    /// A zip, as a workspace's file is.
    Zip(zip::ZipArchive<File>),
    Nothing,
    /// A file that cannot be looked in: held by another program so that no one else can read it, not to be read, or no
    /// zip at all. What it has is not known.
    Shut,
}

/// The places a save looks in, each opened once.
type Places = HashMap<PathBuf, Place>;

/// The file at `path`, looked in: tried again over a second while another program holds it (a backup, a virus scan).
/// One of no bytes at all has nothing, as none.
fn looked_in(path: &Path) -> Place {
    let opened = crate::savefile::while_held(|| {
        let file = plain_file(path)?;
        if file.metadata()?.len() == 0 {
            return Ok(None);
        }
        zip::ZipArchive::new(file).map(Some).map_err(|e| match e {
            zip::result::ZipError::Io(e) => e,
            e => io::Error::other(e),
        })
    });
    match opened {
        Ok(Some(archive)) => Place::Zip(archive),
        Ok(None) => Place::Nothing,
        Err(e) if e.kind() == io::ErrorKind::NotFound => Place::Nothing,
        Err(_) => Place::Shut,
    }
}

/// Whether the workspace file in `places` at `from` holds `a` - by its
/// name, `files/<sha256>`, and size; and, `whole`, read whole and what its
/// SHA-256 says.
fn holds(places: &mut Places, from: &Path, a: &Asked, whole: bool, buf: &mut [u8]) -> bool {
    let Place::Zip(archive) = places.entry(from.to_path_buf()).or_insert_with(|| looked_in(from)) else { return false };
    let Ok(mut entry) = archive.by_name(&format!("files/{}", a.sha256)) else { return false };
    if entry.size() != a.size {
        return false;
    }
    !whole || copied_checked(&mut entry, &mut io::sink(), buf).is_ok_and(|sha| sha == a.sha256)
}

/// A file a workspace's file keeps, as its own directory has it: by its SHA-256, its name there, and its size.
#[derive(Deserialize, Clone, Debug)]
pub struct KeptName {
    pub sha256: String,
    pub size: u64,
}

/// Whether the workspace file at `path` has every one of `files`, by its name, `files/<sha256>`, and size.
pub(crate) fn has_files(path: &Path, files: &[KeptName]) -> bool {
    if files.is_empty() {
        return true;
    }
    let Place::Zip(mut archive) = looked_in(path) else { return false };
    files.iter().all(|f| archive.by_name(&format!("files/{}", f.sha256)).is_ok_and(|e| e.size() == f.size))
}

/// Where each job file `asked` for is to be had whole, for a save to
/// `target`: in the workspace files it names (`from`), each only where
/// `readable`; `target` as it is now, whoever wrote it; a copy kept beside
/// any of those; else its job's folder in `jobs_roots`, or the one it was
/// written back out to (`folder_of`). By its name and size, and, `whole`,
/// its SHA-256, read whole - as one written back out always is: shown to
/// the chemist, it may have been changed there; a save checks it as it is
/// written in any case. None for one found nowhere.
pub fn found_where(target: &Path, asked: &[Asked], jobs_roots: &[PathBuf], whole: bool, readable: impl Fn(&Path) -> bool) -> Vec<Option<Found>> {
    let mut looked = Places::new();
    let mut buf = vec![0u8; CHUNK];
    // (the copies beside each place, looked for once - not once for every job file)
    let mut beside = Beside::default();
    // (nor the places of a job file listed anew where they are those of the one before: of most, the same)
    let mut last: (Vec<PathBuf>, Vec<(PathBuf, Option<PathBuf>)>) = Default::default();
    asked
        .iter()
        .map(|a| {
            if !jobs::job_id_ok(&a.job) || !kept_name(&a.name) || !is_sha(&a.sha256) {
                return None;
            }
            let named: Vec<PathBuf> = a.from.iter().filter(|p| readable(p)).cloned().chain(readable(target).then(|| target.to_path_buf())).collect();
            if named != last.0 {
                last = (named.clone(), beside.with_copies(named));
            }
            for (p, via) in &last.1 {
                if holds(&mut looked, p, a, whole, &mut buf) {
                    return Some(Found { from: Some(p.to_string_lossy().into_owned()), via: via.as_ref().map(|v| v.to_string_lossy().into_owned()) });
                }
            }
            let (dir, own) = folder_of(jobs_roots, &a.job)?;
            let mut file = open_inside(&dir, &a.name).ok()?;
            let size_ok = file.metadata().is_ok_and(|m| m.len() == a.size) && gives(&mut file).is_ok();
            (size_ok && ((own && !whole) || copied_checked(&mut file, &mut io::sink(), &mut buf).is_ok_and(|sha| sha == a.sha256))).then_some(Found { from: None, via: None })
        })
        .collect()
}

/// The file at `path`, opened to be read, where it is a file: never a folder, a device or a pipe.
fn plain_file(path: &Path) -> io::Result<File> {
    let file = File::open(path)?;
    if !file.metadata()?.is_file() {
        return Err(io::Error::other("it is not a file"));
    }
    Ok(file)
}

/// One of a workspace's own files a save keeps - an output its molecules were read from, a text, a PDF, a picture
/// (src/ui/features/Workspace/utils/workspace.ts): by its SHA-256; its size, where the page knows it
/// without reading it; an output's own file, where it was read from (`at`); and whether it is a PDF Meno may hold
/// (`pdf`).
#[derive(Deserialize, Clone, Debug)]
pub struct AskedKept {
    pub sha256: String,
    #[serde(default)]
    pub size: Option<u64>,
    #[serde(default)]
    pub at: Option<PathBuf>,
    #[serde(default)]
    pub pdf: bool,
    /// A step's job instead, by its id: only of the file saved over, which says by its own records what it keeps of it
    /// (`KeptWhere`'s `named`).
    #[serde(default)]
    pub of: Option<String>,
}

/// Where one of a workspace's own files asked for is to be had whole: in the workspace file `from`; in an output's
/// own file (`at`); or where Meno holds its PDFs (`pdf`) - with its size, and about what it comes to in a
/// workspace's file (`packed`: as the file it is in has it; its size, where it is in none).
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct FoundKept {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
    /// As `Found`'s.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub via: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub at: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub pdf: bool,
    pub size: u64,
    pub packed: u64,
}

/// Where each of a workspace's own files asked for is, and whether the file it was last saved to - or one it is saved
/// over - may still hold something of one found nowhere - one of its own, or a file of a step's job the save has from
/// nowhere (`lost`): it has it in it, damaged; or it is there, but cannot be looked in (`Place::Shut`), or does not
/// read as a whole workspace - so that, saved over, it is kept beside the new one.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct KeptWhere {
    pub found: Vec<Option<FoundKept>>,
    pub holds: bool,
    /// Whether that is only because it could not be looked in, held by another program perhaps: asked again as the new one
    /// is to be written (src/ui/features/Workspace/fileActions.ts `saveTo`).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub shut: bool,
    /// Each file that file has of the steps' jobs asked of (`AskedKept`'s `of`), as its own records name it - and each
    /// job's file in it that none of its records names, of no job.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub named: Vec<NamedKept>,
}

/// A step's job file a workspace's file has, as its own record of the job names it: its name in the job's folder, what it
/// is to the job as written there (`Role`), its size and its SHA-256.
#[derive(Serialize, Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct NamedKept {
    pub job: String,
    pub name: String,
    pub role: String,
    pub size: u64,
    pub sha256: String,
}

/// What a workspace's file says it keeps of its steps' jobs (src/ui/features/Workspace/store/types `KeptJob`), as much
/// of it as says which file is which: nothing else of the workspace is read.
#[derive(Deserialize)]
struct Recorded {
    #[serde(default)]
    steps: Vec<RecordedStep>,
}
#[derive(Deserialize)]
struct RecordedStep {
    #[serde(default)]
    ran: Option<RecordedRun>,
    #[serde(default)]
    runs: Vec<RecordedRun>,
}
#[derive(Deserialize)]
struct RecordedRun {
    #[serde(default)]
    kept: Vec<RecordedJob>,
}
#[derive(Deserialize)]
struct RecordedJob {
    job: String,
    files: Vec<RecordedFile>,
}
#[derive(Deserialize)]
struct RecordedFile {
    name: String,
    sha256: String,
    #[serde(default)]
    size: u64,
    #[serde(default)]
    role: String,
}

/// The most a workspace's own JSON may come to, as the page reads it (src/lib/doc/menoFile.ts).
const MOST_JSON: u64 = 256 << 20;

/// The media type a job's file is listed as in a workspace's file (src/lib/doc/menoFile.ts `JOB_FILE_MEDIA`).
const JOB_MEDIA: &str = "application/octet-stream";

/// A file as a workspace's own list names it (`files.json`), as much of it as is read here.
#[derive(Deserialize)]
struct ListedFile {
    #[serde(default)]
    name: String,
    #[serde(default)]
    media: String,
    #[serde(default)]
    size: u64,
}

/// The JSON `name` of the workspace's file `archive`: none where it does not read whole. Unpacked first, then read as
/// JSON in one piece, which takes less time than a byte at a time as it is unpacked.
fn json_in<T: serde::de::DeserializeOwned>(archive: &mut zip::ZipArchive<File>, name: &str) -> Option<T> {
    let mut entry = archive.by_name(name).ok().filter(|e| e.size() <= MOST_JSON)?;
    let mut bytes = Vec::new();
    entry.by_ref().take(MOST_JSON + 1).read_to_end(&mut bytes).ok().filter(|&n| n as u64 <= MOST_JSON)?;
    serde_json::from_slice(&bytes).ok()
}

/// Each file the workspace's file `archive` has of the steps' `jobs`, as its own records name them, those in it alone; and
/// each job's file in it that no record names, of whatever job: of none. None where its records do not read whole.
fn named_in(archive: &mut zip::ZipArchive<File>, jobs: &HashSet<&str>) -> Option<Vec<NamedKept>> {
    let read: Recorded = json_in(archive, "workspace.json")?;
    let listed: HashMap<String, ListedFile> = json_in(archive, "files.json")?;
    let mut unnamed: HashSet<&str> = archive.file_names().filter_map(|n| n.strip_prefix("files/")).filter(|h| listed.get(*h).is_none_or(|f| f.media == JOB_MEDIA)).collect();
    let runs = read.steps.into_iter().flat_map(|s| s.ran.into_iter().chain(s.runs));
    let mut out: Vec<NamedKept> = Vec::new();
    for RecordedJob { job, files } in runs.flat_map(|r| r.kept) {
        for RecordedFile { name, sha256, size, role } in files {
            unnamed.remove(sha256.as_str());
            if jobs.contains(job.as_str()) && archive.index_for_name(&format!("files/{sha256}")).is_some() {
                out.push(NamedKept { job: job.clone(), name, role, size, sha256 });
            }
        }
    }
    let as_listed = |h: &str| listed.get(h).map(|f| (f.name.clone(), f.size)).unwrap_or_default();
    out.extend(unnamed.into_iter().map(|h| {
        let (name, size) = as_listed(h);
        NamedKept { job: String::new(), name, role: String::new(), size, sha256: h.into() }
    }));
    // (a job of more than one of its runs' records: each file once)
    out.sort();
    out.dedup();
    Some(out)
}

/// Whether the zip `archive` says first, stored, that it is a workspace's file, as the page asks of one it opens
/// (src/lib/doc/menoFile.ts `readMenoFile`).
fn says_workspace(archive: &mut zip::ZipArchive<File>) -> bool {
    const MEDIA: &[u8] = b"application/vnd.kfchem.meno+zip";
    archive.by_index(0).ok().is_some_and(|mut e| {
        let mut first = Vec::new();
        e.name() == "mimetype" && e.compression() == zip::CompressionMethod::Stored && e.by_ref().take(64).read_to_end(&mut first).is_ok() && first.starts_with(MEDIA)
    })
}

/// Whether the zip `archive` holds its workspace whole, as the page reads one.
fn has_workspace(archive: &mut zip::ZipArchive<File>, buf: &mut [u8]) -> bool {
    archive.by_name("workspace.json").ok().is_some_and(|mut e| e.size() <= MOST_JSON && copied_checked(&mut e, &mut io::sink(), buf).is_ok())
}

/// The copies beside each place a save may take from (`copies_beside`), each looked for once - beside the file a
/// link takes it to, too, where a save keeps its copy (savefile.rs `kept_beside`).
#[derive(Default)]
struct Beside(HashMap<PathBuf, Vec<PathBuf>>);

impl Beside {
    fn of(&mut self, p: &Path) -> Vec<PathBuf> {
        self.0
            .entry(p.to_path_buf())
            .or_insert_with(|| {
                let mut copies = copies_beside(p);
                if let Ok(real) = crate::savefile::real_target(p) {
                    if real != p {
                        copies.extend(copies_beside(&real).into_iter().filter(|c| !copies.contains(c)).collect::<Vec<_>>());
                    }
                }
                copies
            })
            .clone()
    }

    /// `places`, each once, and the copies beside each after them - each copy with the place it is beside (`via`).
    fn with_copies(&mut self, places: impl IntoIterator<Item = PathBuf>) -> Vec<(PathBuf, Option<PathBuf>)> {
        let mut all: Vec<(PathBuf, Option<PathBuf>)> = Vec::new();
        for p in places {
            if !all.iter().any(|(q, _)| *q == p) {
                all.push((p, None));
            }
        }
        let copies: Vec<(PathBuf, Option<PathBuf>)> = all.iter().flat_map(|(p, _)| self.of(p).into_iter().map(move |c| (c, Some(p.clone())))).collect();
        for (c, via) in copies {
            if !all.iter().any(|(q, _)| *q == c) {
                all.push((c, via));
            }
        }
        all
    }
}

/// Where each of a workspace's own files `asked` for is to be had whole, for a save to `target`: in the workspace
/// files the page names (`places`: the one last saved to, those opened from or saved to this session), each only
/// where `readable`; `target` as it is now, whoever wrote it; a copy kept beside any of those; else an output's own
/// file where it was (`at`, only where `readable`, read whole: only bytes that are what its SHA-256 says); else, a
/// PDF, where Meno holds it (`pdfs`). In a workspace's file by its name and - where the page knows it - its size,
/// and, `whole`, read whole and what its SHA-256 says; a save checks every one as it is written in any case. And
/// whether `saved` - the file last saved to, or the one saved over - may still hold something of one found nowhere,
/// or of a step's job file the save has from nowhere (`lost`, by SHA-256) (`KeptWhere`).
#[allow(clippy::too_many_arguments)]
pub fn kept_where(target: &Path, saved: Option<&Path>, places: &[PathBuf], asked: &[AskedKept], lost: &[String], pdfs: Option<&Path>, whole: bool, readable: impl Fn(&Path) -> bool) -> KeptWhere {
    let mut looked = Places::new();
    let mut buf = vec![0u8; CHUNK];
    let named = places.iter().filter(|p| readable(p)).cloned().chain(readable(target).then(|| target.to_path_buf()));
    let all = Beside::default().with_copies(named);
    let found: Vec<Option<FoundKept>> = asked
        .iter()
        .map(|a| {
            if !is_sha(&a.sha256) {
                return None;
            }
            for (p, via) in &all {
                let Place::Zip(archive) = looked.entry(p.clone()).or_insert_with(|| looked_in(p)) else { continue };
                let Ok(mut entry) = archive.by_name(&format!("files/{}", a.sha256)) else { continue };
                if a.size.is_some_and(|n| n != entry.size()) {
                    continue;
                }
                let (size, packed) = (entry.size(), entry.compressed_size());
                if !whole || copied_checked(&mut entry, &mut io::sink(), &mut buf).is_ok_and(|sha| sha == a.sha256) {
                    return Some(FoundKept { from: Some(p.to_string_lossy().into_owned()), via: via.as_ref().map(|v| v.to_string_lossy().into_owned()), at: false, pdf: false, size, packed });
                }
            }
            // (an output's own file: nothing to know it by but what it is - read whole, a piece at a time)
            if let Some(at) = a.at.as_deref().filter(|p| readable(p)) {
                if let Ok(mut file) = plain_file(at) {
                    let size = file.metadata().map(|m| m.len()).unwrap_or(0);
                    if a.size.is_none_or(|n| n == size) && copied_checked(&mut file, &mut io::sink(), &mut buf).is_ok_and(|sha| sha == a.sha256) {
                        return Some(FoundKept { from: None, via: None, at: true, pdf: false, size, packed: size });
                    }
                }
            }
            let dir = pdfs.filter(|_| a.pdf)?;
            let mut file = open_inside(dir, &format!("{}.pdf", a.sha256)).ok()?;
            let size = file.metadata().ok()?.len();
            (a.size.is_none_or(|n| n == size) && (!whole || copied_checked(&mut file, &mut io::sink(), &mut buf).is_ok_and(|sha| sha == a.sha256)))
                .then_some(FoundKept { from: None, via: None, at: false, pdf: true, size, packed: size })
        })
        .collect();
    // (the file last saved to, or saved over: something of one found nowhere in it, damaged - of its own, or a job file
    //  had from nowhere - or not to be looked in, or not a workspace's file at all, cut short among them: what it has of
    //  them is not known, and so taken to be there)
    let jobs: HashSet<&str> = asked.iter().filter_map(|a| a.of.as_deref()).collect();
    let mut named = Vec::new();
    let mut shut = false;
    let holds = saved.filter(|s| readable(s) && s.extension().is_some_and(|e| e.eq_ignore_ascii_case("meno"))).is_some_and(|s| {
        let mut missing = asked.iter().zip(&found).filter(|(_, f)| f.is_none()).map(|(a, _)| a.sha256.as_str()).chain(lost.iter().map(String::as_str)).filter(|h| is_sha(h)).peekable();
        (missing.peek().is_some() || !jobs.is_empty())
            && match looked.entry(s.to_path_buf()).or_insert_with(|| looked_in(s)) {
                Place::Nothing => false,
                Place::Shut => {
                    shut = true;
                    true
                }
                Place::Zip(archive) => {
                    // (its records read only where a job is asked of: whole, as its workspace is then)
                    let theirs = if !says_workspace(archive) {
                        None
                    } else if jobs.is_empty() {
                        has_workspace(archive, &mut buf).then(Vec::new)
                    } else {
                        named_in(archive, &jobs)
                    };
                    let reads = theirs.is_some();
                    named = theirs.unwrap_or_default();
                    !reads || missing.any(|h| archive.index_for_name(&format!("files/{h}")).is_some())
                }
            }
    });
    KeptWhere { found, holds, shut, named }
}

/// Where Meno finds each of a workspace's own files a save to `target` keeps (`kept_where`): so that the page
/// sends only those found nowhere, and never one Meno can read itself; and whether the file last saved to may hold
/// something of those, or of the steps' job files the save has from nowhere (`lost`).
#[tauri::command]
pub async fn kept_files_where(app: AppHandle, target: PathBuf, saved: Option<PathBuf>, places: Vec<PathBuf>, asked: Vec<AskedKept>, lost: Vec<String>, whole: bool) -> Result<KeptWhere, String> {
    let readable: HashSet<PathBuf> = places
        .iter()
        .chain(asked.iter().filter_map(|a| a.at.as_ref()))
        .chain(saved.iter())
        .chain(std::iter::once(&target))
        .filter(|p| crate::savefile::may_read(&app, p))
        .cloned()
        .collect();
    let pdfs = if asked.iter().any(|a| a.pdf) { crate::pdf::cache_dir(&app).ok() } else { None };
    tauri::async_runtime::spawn_blocking(move || kept_where(&target, saved.as_deref(), &places, &asked, &lost, pdfs.as_deref(), whole, |p| readable.contains(p)))
        .await
        .map_err(|e| e.to_string())
}

/// Where Meno finds each job file a save to `target` keeps whose job's
/// folder the page did not find (`found_where`): so that the page sends only
/// those found nowhere, and never one it holds that Meno can read itself.
#[tauri::command]
pub async fn job_files_where(app: AppHandle, target: PathBuf, asked: Vec<Asked>, whole: bool) -> Result<Vec<Option<Found>>, String> {
    let roots = jobs::all_roots(&app)?;
    let readable: HashSet<PathBuf> = asked.iter().flat_map(|a| a.from.iter()).chain(std::iter::once(&target)).filter(|p| crate::savefile::may_read(&app, p)).cloned().collect();
    tauri::async_runtime::spawn_blocking(move || found_where(&target, &asked, &roots, whole, |p| readable.contains(p))).await.map_err(|e| e.to_string())
}

/// How old the folder of job files set down for a save must be to be taken
/// away as another is set down: one whose page stopped before it saved -
/// never one a save still under way writes from.
const STALE_STAGED: std::time::Duration = std::time::Duration::from_secs(6 * 60 * 60);

/// How long the folder of job files set down for a save must have been left
/// untouched to be taken away as Meno starts: a save under way touches it at
/// every piece, so that another Meno started on the same folder never takes
/// a running save's pieces.
pub(crate) const UNTOUCHED_STAGED: std::time::Duration = std::time::Duration::from_secs(10 * 60);

/// The folders of job files set down for saves under `root` taken away:
/// those untouched for `stale` or longer, `now`.
pub(crate) fn sweep_staged(root: &Path, stale: std::time::Duration, now: std::time::SystemTime) {
    let Ok(entries) = fs::read_dir(root) else { return };
    for e in entries.flatten() {
        let old = e.metadata().ok().and_then(|m| m.modified().ok()).and_then(|t| now.duration_since(t).ok()).is_some_and(|age| age >= stale);
        if old && e.file_type().is_ok_and(|t| t.is_dir()) && staged_in(root, &e.file_name().to_string_lossy()).is_some() {
            let _ = fs::remove_dir_all(e.path());
        }
    }
}

/// A job file's bytes, sent by the page alone, set down for a save
/// (`<root>/<save>/<sha256>`), whole or not at all - only where they are
/// what its SHA-256 says.
pub(crate) fn staged_file(root: &Path, save: &str, sha256: &str, bytes: &[u8]) -> Result<(), String> {
    staged_within(root, save, sha256, bytes, MOST_WORKSPACE_FILE)
}

/// As `staged_file`, refusing one past `most`.
fn staged_within(root: &Path, save: &str, sha256: &str, bytes: &[u8], most: u64) -> Result<(), String> {
    let dir = staged_in(root, save).ok_or("not a save's job files")?;
    if !is_sha(sha256) {
        return Err("not a job's file".into());
    }
    // (never more than a workspace's file may hold: the page sends only what it holds of one)
    if bytes.len() as u64 > most {
        return Err(format!("a job file sent comes to {}, more than a workspace file holds", sized(bytes.len() as u64)));
    }
    if hex(&Sha256::digest(bytes)) != sha256 {
        return Err("a job file sent is not what its SHA-256 says".into());
    }
    sweep_staged(root, STALE_STAGED, std::time::SystemTime::now());
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    crate::savefile::write_whole(&dir.join(sha256), bytes).map_err(|e| e.to_string())
}

/// One job file for the save named by the `save` header, sent as its bytes
/// with its SHA-256 (`sha256`): set down until the save is written
/// (`staged_file`), which takes them away, written or not.
#[tauri::command]
pub async fn job_file_staged(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).map(str::to_string);
    let (Some(save), Some(sha256)) = (header("save"), header("sha256")) else {
        return Err("a job file is sent with its save and its SHA-256".into());
    };
    let bytes = crate::savefile::bytes_of(request.body()).ok_or("a job file is sent as its bytes")?;
    let root = crate::local_data_dir(&app)?.join(STAGED);
    tauri::async_runtime::spawn_blocking(move || staged_file(&root, &save, &sha256, &bytes)).await.map_err(|e| e.to_string())?
}

/// The job files set down for the save `save` taken away: a save not written.
#[tauri::command]
pub fn job_files_unstaged(app: AppHandle, save: String) -> Result<(), String> {
    let root = crate::local_data_dir(&app)?.join(STAGED);
    if let Some(dir) = staged_in(&root, &save) {
        let _ = fs::remove_dir_all(dir);
    }
    Ok(())
}

/// A job's file written back out (`job_write_back`): where its job's work
/// folder is, and whether it was - not where a file is there already that
/// is not it, which is left as it is (`differs`): never written over.
#[derive(Serialize, Debug, PartialEq)]
pub struct WrittenBack {
    pub work: String,
    pub differs: bool,
}

/// Held, shared, while a file is written back out, and by itself while the folders of one that failed are taken away: so
/// that no other file's folder goes, still empty, between its being made and the file's being begun in it.
static WRITING_BACK: std::sync::RwLock<()> = std::sync::RwLock::new(());

/// A job's file a workspace kept, written back out (`job_write_back`), by
/// its name in the job's folder and its SHA-256: what `write` writes. One
/// there already as it is, left; one there that is not it, left too, and
/// said. Written whole, or not at all - no folder then left for it, empty;
/// and only if it is what its SHA-256 says.
fn write_back(root: &Path, id: &str, name: &str, sha256: &str, write: impl FnOnce(&mut File, &mut Sha256) -> Result<(), String>) -> Result<WrittenBack, String> {
    if !jobs::job_id_ok(id) || !kept_name(name) || sha256.len() != 64 {
        return Err(format!("not a job's file: {id} {name}"));
    }
    let dir = root.join(id);
    let path = dir.join(name);
    let work = dir.join("work").to_string_lossy().into_owned();
    let writing = WRITING_BACK.read().unwrap_or_else(|e| e.into_inner());
    if fs::symlink_metadata(&path).is_ok() {
        let same = path.is_file() && digest(&path).is_ok_and(|(sha, _)| sha == sha256);
        return Ok(WrittenBack { work, differs: !same });
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("{name}: {e}"))?;
    }
    // (written whole, or not at all: a file cut short is never taken for the one kept)
    let part = path.with_file_name(format!(".{}.part", uuid::Uuid::new_v4()));
    let written = (|| {
        let mut file = fs::OpenOptions::new().write(true).create_new(true).open(&part).map_err(|e| e.to_string())?;
        let mut sha = Sha256::new();
        write(&mut file, &mut sha)?;
        if hex(&sha.finalize()) != sha256 {
            return Err("it is not what the workspace's file says it is".to_string());
        }
        file.sync_all().map_err(|e| e.to_string())?;
        // (never over a file put there meanwhile)
        if fs::symlink_metadata(&path).is_ok() {
            return Err("a file is there already".to_string());
        }
        fs::rename(&part, &path).map_err(|e| e.to_string())
    })();
    if let Err(e) = written {
        let _ = fs::remove_file(&part);
        drop(writing);
        let _alone = WRITING_BACK.write().unwrap_or_else(|e| e.into_inner());
        for folder in path.ancestors().skip(1).take_while(|p| *p != root) {
            if fs::remove_dir(folder).is_err() {
                break;
            }
        }
        return Err(format!("{name}: {e}"));
    }
    Ok(WrittenBack { work, differs: false })
}

/// Writes a file a workspace kept of the job `id` back out, in Meno's local
/// data folder, where its own folder is not on this computer - its job,
/// name and SHA-256 as headers; read from the workspace file it was opened
/// from (`from`, a path, percent-encoded - or a copy kept beside one, and
/// that one, `via`), or else sent as its bytes - and says where its work
/// folder is, and whether a file there that is not it was left as it is.
/// Sent as no bytes, only one there already is told of.
#[tauri::command]
pub async fn job_write_back(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<WrittenBack, String> {
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).map(str::to_string);
    let (Some(id), Some(name), Some(sha256)) = (header("job"), header("name"), header("sha256")) else {
        return Err("a job's file is sent with its job, its name and its SHA-256".into());
    };
    let root = crate::local_data_dir(&app)?.join(WRITTEN_BACK);
    let path = |k: &str| header(k).and_then(|f| crate::savefile::percent_decoded(&f)).map(PathBuf::from);
    match path("from") {
        Some(from) => {
            if !may_take_from(&from, path("via").as_deref(), None, |p| crate::savefile::may_read(&app, p)) {
                return Err(format!("Meno may not read {}", from.display()));
            }
            tauri::async_runtime::spawn_blocking(move || {
                let mut sources = Sources::new();
                let mut buf = vec![0u8; CHUNK];
                write_back(&root, &id, &name, &sha256.clone(), |file, sha| {
                    let mut both = Hashed { file, sha };
                    carried(&mut sources, &from, &sha256, &mut both, &mut buf)
                })
            })
            .await
            .map_err(|e| e.to_string())?
        }
        None => {
            let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("a job's file is sent as its bytes".into()) };
            write_back(&root, &id, &name, &sha256, |file, sha| {
                sha.update(bytes);
                file.write_all(bytes).map_err(|e| e.to_string())
            })
        }
    }
}

/// Writes to a file what it is given, and hashes it.
struct Hashed<'a> {
    file: &'a mut File,
    sha: &'a mut Sha256,
}
impl Write for Hashed<'_> {
    fn write(&mut self, b: &[u8]) -> io::Result<usize> {
        let n = self.file.write(b)?;
        self.sha.update(&b[..n]);
        Ok(n)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.file.flush()
    }
}

/// A job's record as a save kept it: each of its files by its name in the
/// job's folder, its SHA-256 and its size - what [`job_clear_saved`] reads
/// the saved file back for.
#[derive(Deserialize, Clone, Debug)]
pub struct SavedJob {
    pub job: String,
    pub files: Vec<SavedFile>,
}
#[derive(Deserialize, Clone, Debug)]
pub struct SavedFile {
    pub name: String,
    pub sha256: String,
    pub size: u64,
}

/// A job whose folder was left where it was, and why.
#[derive(Serialize, Debug, PartialEq)]
pub struct LeftJob {
    pub job: String,
    pub why: String,
    /// Left as it must be, nothing amiss: the job has not finished, or its folder is not here.
    pub quiet: bool,
}

/// What [`job_clear_saved`] did: the jobs whose folders went to the Trash,
/// those left and why, and the saved file as it was read back - its size,
/// and when it was written - none where it could not be.
#[derive(Serialize, Debug, PartialEq)]
pub struct ClearedSaved {
    pub gone: Vec<String>,
    pub left: Vec<LeftJob>,
    pub at: Option<FileNow>,
}

/// A file as it is now: its size, and when it was last written; none where it is not a file.
pub(crate) fn now_of(path: &Path) -> Option<FileNow> {
    let m = fs::metadata(path).ok().filter(|m| m.is_file())?;
    let mtime = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64);
    Some(FileNow { size: m.len(), mtime })
}

/// Why the file at `zip` does not hold `f` as the job's record says - none where it does: its entry
/// there, of its size, read through to what its SHA-256 says.
fn not_held(archive: &mut zip::ZipArchive<File>, f: &SavedFile, buf: &mut [u8]) -> Option<String> {
    let Ok(mut entry) = archive.by_name(&format!("files/{}", f.sha256)) else {
        return Some(format!("the file saved does not hold its {}", f.name));
    };
    if entry.size() != f.size {
        return Some(format!("the file saved holds its {} at another size", f.name));
    }
    let mut sha = Sha256::new();
    let mut read = 0u64;
    loop {
        match entry.read(buf) {
            Ok(0) => break,
            Ok(n) => {
                sha.update(&buf[..n]);
                read += n as u64;
            }
            Err(e) => return Some(format!("its {} does not read back from the file saved: {e}", f.name)),
        }
    }
    (read != f.size || hex(&sha.finalize()) != f.sha256).then(|| format!("its {} reads back from the file saved as another file", f.name))
}

/// After a save to `path`: the folders of `jobs` moved to the system's Trash
/// (`trash`), each only where the file at `path` - read back, every file of
/// the job's record, to its size and SHA-256 - holds the job whole; where its
/// folder holds nothing the record does not, and nothing that cannot be
/// read; where it has finished (`finished`); and while that file is as it
/// was read back. Any other is left where it was, said why. Nothing is
/// deleted outright.
pub fn clear_saved(roots: &[PathBuf], path: &Path, jobs: &[SavedJob], finished: impl Fn(&Path) -> bool, mut trash: impl FnMut(&Path) -> Result<(), String>) -> ClearedSaved {
    let all = |why: &str| ClearedSaved { gone: vec![], left: jobs.iter().map(|j| LeftJob { job: j.job.clone(), why: why.into(), quiet: false }).collect(), at: None };
    let Some(before) = now_of(path) else { return all("the file saved could not be read back") };
    let Ok(mut archive) = File::open(path).map_err(|e| e.to_string()).and_then(|f| zip::ZipArchive::new(f).map_err(|e| e.to_string())) else {
        return all("the file saved could not be read back");
    };
    // (each file read back once, however many jobs name it)
    let mut buf = vec![0u8; CHUNK];
    let mut why_not: HashMap<(String, u64), Option<String>> = HashMap::new();
    for f in jobs.iter().flat_map(|j| &j.files) {
        if let std::collections::hash_map::Entry::Vacant(e) = why_not.entry((f.sha256.clone(), f.size)) {
            e.insert(not_held(&mut archive, f, &mut buf));
        }
    }
    drop(archive);
    let same = || now_of(path).as_ref() == Some(&before);
    if !same() {
        return all("the file saved changed as it was read back");
    }
    let mut out = ClearedSaved { gone: vec![], left: vec![], at: Some(before.clone()) };
    for j in jobs {
        let left = |why: String, quiet: bool| LeftJob { job: j.job.clone(), why, quiet };
        if j.files.is_empty() {
            out.left.push(left("its record holds none of its files".into(), false));
            continue;
        }
        if let Some(why) = j.files.iter().find_map(|f| why_not.get(&(f.sha256.clone(), f.size)).cloned().flatten()) {
            out.left.push(left(why, false));
            continue;
        }
        let Some(dir) = Some(&j.job).filter(|id| jobs::job_id_ok(id)).and_then(|id| jobs::job_in(roots, id)) else {
            out.left.push(left("its folder is not here".into(), true));
            continue;
        };
        if !finished(&dir) {
            out.left.push(left("it has not finished".into(), true));
            continue;
        }
        // (its folder as it is now: every file in the record, as the record has it - nothing it wrote since, nothing changed, and
        //  nothing there that cannot be read, which no file saved holds for sure)
        let KeptFiles { files, unread, more } = kept_files(&dir, &[]);
        if let Some(u) = unread.first() {
            out.left.push(left(format!("its {} could not be read", u.name), false));
            continue;
        }
        if more {
            out.left.push(left("its folder holds more files than Meno looks through".into(), false));
            continue;
        }
        let now: HashSet<(String, String)> = files.into_iter().map(|f| (f.name, f.sha256)).collect();
        let saved: HashSet<(String, String)> = j.files.iter().map(|f| (f.name.clone(), f.sha256.clone())).collect();
        if now != saved {
            out.left.push(left("its folder holds what the file saved does not".into(), false));
            continue;
        }
        if !same() {
            out.left.push(left("the file saved changed as its folders went".into(), false));
            continue;
        }
        match trash(&dir) {
            Ok(()) => out.gone.push(j.job.clone()),
            Err(e) => out.left.push(left(format!("its folder could not be moved to the Trash: {e}"), false)),
        }
    }
    out
}

/// A folder moved to the system's Trash, where it can be put back from.
#[cfg(target_os = "macos")]
fn to_trash(dir: &Path) -> Result<(), String> {
    use objc2::msg_send;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject, Bool};
    use objc2_foundation::{NSString, NSURL};
    let cls = AnyClass::get(c"NSFileManager").ok_or("no file manager")?;
    let url = NSURL::fileURLWithPath(&NSString::from_str(&dir.to_string_lossy()));
    // SAFETY: the default file manager's trashItemAtURL:resultingItemURL:error:, neither the URL it went to nor the error asked for.
    let done: Bool = unsafe {
        let fm: Retained<AnyObject> = msg_send![cls, defaultManager];
        msg_send![&*fm, trashItemAtURL: &*url, resultingItemURL: std::ptr::null_mut::<*mut AnyObject>(), error: std::ptr::null_mut::<*mut AnyObject>()]
    };
    if done.as_bool() {
        Ok(())
    } else {
        Err("the Trash did not take it".into())
    }
}

/// A folder moved to the Recycle Bin, where it can be put back from - never
/// deleted outright. A drive with no Recycle Bin (a network drive, many a
/// USB one) is refused before anything is done; and where Windows would
/// still destroy it rather than recycle it (a Bin set to delete at once, a
/// folder past the Bin's size), it asks first (`FOF_WANTNUKEWARNING`), and
/// a folder not taken - declined, or anything aborted - stays.
#[cfg(windows)]
fn to_trash(dir: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::{SHFileOperationW, SHQueryRecycleBinW, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT, FOF_WANTNUKEWARNING, FO_DELETE, SHFILEOPSTRUCTW, SHQUERYRBINFO};
    let root: Vec<u16> = drive_root(dir).ok_or("its drive is not known")?.encode_wide().chain([0]).collect();
    let mut bin = SHQUERYRBINFO { cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32, i64Size: 0, i64NumItems: 0 };
    // SAFETY: `root` is nul-ended and `bin` sized as the call asks; both live through it.
    if unsafe { SHQueryRecycleBinW(root.as_ptr(), &mut bin) } < 0 {
        return Err("its drive has no Recycle Bin".into());
    }
    // (a list of paths, each ended by a nul, and the list by another)
    let from: Vec<u16> = dir.as_os_str().encode_wide().chain([0, 0]).collect();
    let mut op = SHFILEOPSTRUCTW {
        hwnd: std::ptr::null_mut(),
        wFunc: FO_DELETE,
        pFrom: from.as_ptr(),
        pTo: std::ptr::null(),
        fFlags: (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_WANTNUKEWARNING | FOF_NOERRORUI | FOF_SILENT) as u16,
        fAnyOperationsAborted: 0,
        hNameMappings: std::ptr::null_mut(),
        lpszProgressTitle: std::ptr::null(),
    };
    // SAFETY: `op` and the list it points to live through the call.
    let code = unsafe { SHFileOperationW(&mut op) };
    if code == 0 && op.fAnyOperationsAborted == 0 && !dir.exists() {
        Ok(())
    } else {
        Err(format!("the Recycle Bin did not take it ({code})"))
    }
}

/// A Windows path's drive root as the Recycle Bin is asked of it - `C:\` or
/// `\\server\share\` - its `\\?\` form or not; none where it names no drive.
#[cfg_attr(not(windows), allow(dead_code))]
fn drive_root(dir: &Path) -> Option<std::ffi::OsString> {
    use std::path::{Component, Prefix};
    let Some(Component::Prefix(p)) = dir.components().next() else { return None };
    let root = match p.kind() {
        Prefix::Disk(d) | Prefix::VerbatimDisk(d) => format!("{}:\\", d as char),
        Prefix::UNC(server, share) | Prefix::VerbatimUNC(server, share) => format!("\\\\{}\\{}\\", server.to_string_lossy(), share.to_string_lossy()),
        _ => return None,
    };
    Some(root.into())
}

#[cfg(not(any(target_os = "macos", windows)))]
fn to_trash(_dir: &Path) -> Result<(), String> {
    Err("Meno knows no Trash on this system".into())
}

/// After a save to `path`, the folders of the jobs it kept whole moved to the system's Trash ([`clear_saved`]).
#[tauri::command]
pub async fn job_clear_saved(app: AppHandle, path: PathBuf, jobs: Vec<SavedJob>) -> Result<ClearedSaved, String> {
    if !crate::savefile::may_read(&app, &path) {
        return Err(format!("Meno may not read {}", path.display()));
    }
    let roots = jobs::all_roots(&app)?;
    tauri::async_runtime::spawn_blocking(move || clear_saved(&roots, &path, &jobs, |d| jobs::current_record(d).is_some_and(|r| r.state.finished()), to_trash))
        .await
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("meno-keptjobs-{name}-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn the_files_read_back_of_a_job_are_those_its_roles_name_each_inside_its_work_folder() {
        let dir = temp("reads");
        assert!(reads_of(&dir).is_empty());
        write_roles(&dir, vec!["input.gjf".into()], vec!["input.log".into(), "../elsewhere.log".into(), "/tmp/x.log".into(), "sub/out.fchk".into()]).unwrap();
        assert_eq!(reads_of(&dir), vec!["input.log".to_string(), "sub/out.fchk".to_string()]);
        let _ = fs::remove_dir_all(&dir);
    }

    const ID: &str = "0b6f5c1e-0000-4000-8000-000000000001";

    fn job(root: &Path) -> PathBuf {
        let dir = root.join(ID);
        fs::create_dir_all(dir.join("work/sub")).unwrap();
        fs::write(dir.join("job.json"), "{\"program\": \"/Users/someone/bin/x\"}").unwrap();
        fs::write(dir.join("state.json"), "{}").unwrap();
        fs::write(dir.join("work/input.inp"), "! opt\n").unwrap();
        fs::write(dir.join("work/input.out"), "FINAL ENERGY -1.0\n".repeat(1000)).unwrap();
        fs::write(dir.join("work/sub/scratch.tmp"), [0u8, 1, 2, 3]).unwrap();
        fs::write(dir.join("log.txt"), "ran\n").unwrap();
        dir
    }

    #[test]
    fn lists_a_jobs_files_with_what_each_is_never_its_spec() {
        let root = temp("list");
        let dir = job(&root);
        write_roles(&dir, vec!["input.inp".into()], vec!["input.out".into()]).unwrap();
        let files = kept_files(&dir, &[]).files;
        let named: Vec<(&str, Role)> = files.iter().map(|f| (f.name.as_str(), f.role)).collect();
        assert_eq!(named, [("work/input.inp", Role::Input), ("work/input.out", Role::Read), ("work/sub/scratch.tmp", Role::Raw), ("log.txt", Role::Log)]);
        // (SHA-256 of "! opt\n", as sha256sum gives it)
        let inp = &files[0];
        assert_eq!(inp.size, 6);
        assert_eq!(inp.sha256, hex(&Sha256::digest(b"! opt\n")));
        // (a repeated line deflates to far less than it is)
        assert!(files[1].deflated < files[1].size / 10);
        assert!(files.iter().all(|f| !f.unsure));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_job_that_never_said_its_roles_has_every_work_file_raw_and_unsure() {
        let root = temp("unsure");
        let dir = job(&root);
        let files = kept_files(&dir, &[]).files;
        assert!(files.iter().filter(|f| f.name.starts_with("work/")).all(|f| f.role == Role::Raw && f.unsure));
        assert!(files.iter().any(|f| f.name == "log.txt" && f.role == Role::Log && !f.unsure));
        fs::remove_dir_all(root).unwrap();
    }

    fn base_zip(listed: &str) -> Vec<u8> {
        let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let stored = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
        z.start_file("mimetype", stored).unwrap();
        z.write_all(b"application/vnd.kfchem.meno+zip").unwrap();
        z.start_file("workspace.json", stored).unwrap();
        z.write_all(b"{}").unwrap();
        z.start_file("files.json", stored).unwrap();
        z.write_all(listed.as_bytes()).unwrap();
        z.finish().unwrap().into_inner()
    }

    #[test]
    fn appends_each_file_once_deflated_after_what_the_page_wrote() {
        let root = temp("append");
        let dir = job(&root);
        let files = kept_files(&dir, &[]).files;
        let mut appended: Vec<Appended> = files.iter().map(|f| Appended { sha256: f.sha256.clone(), job: ID.into(), name: f.name.clone(), from: None, ..Default::default() }).collect();
        appended.push(appended[0].clone());
        let out = append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&root), &appended).unwrap().into_inner();
        let mut z = zip::ZipArchive::new(Cursor::new(out)).unwrap();
        let names: Vec<String> = z.file_names().map(str::to_string).collect();
        assert_eq!(names.len(), 3 + files.len());
        // (the mimetype still first, stored: what tells a workspace's file)
        assert_eq!(z.by_index(0).unwrap().name(), "mimetype");
        for f in &files {
            let mut e = z.by_name(&format!("files/{}", f.sha256)).unwrap();
            assert_eq!(e.compression(), zip::CompressionMethod::Deflated);
            let mut bytes = Vec::new();
            e.read_to_end(&mut bytes).unwrap();
            assert_eq!(bytes, fs::read(dir.join(&f.name)).unwrap());
        }
        fs::remove_dir_all(root).unwrap();
    }

    // (a working folder chosen for jobs is the first jobs' folder; jobs made in Meno's own before are still kept)
    #[test]
    fn takes_a_jobs_files_from_whichever_jobs_folder_holds_it() {
        let chosen = temp("chosen");
        let own = temp("own");
        let dir = job(&own);
        let f = kept_files(&dir, &[]).files.into_iter().find(|f| f.name == "log.txt").unwrap();
        let one = Appended { sha256: f.sha256, job: ID.into(), name: f.name, from: None, ..Default::default() };
        let out = append_job_files(Cursor::new(base_zip("{}")), &[chosen.clone(), own.clone()], std::slice::from_ref(&one)).unwrap().into_inner();
        let mut z = zip::ZipArchive::new(Cursor::new(out)).unwrap();
        let mut bytes = Vec::new();
        z.by_name(&format!("files/{}", one.sha256)).unwrap().read_to_end(&mut bytes).unwrap();
        assert_eq!(bytes, b"ran\n");
        // (in neither: said, and nothing taken from elsewhere)
        let err = append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&chosen), &[one]).unwrap_err();
        assert!(err.starts_with("log.txt could not be kept"), "{err}");
        fs::remove_dir_all(chosen).unwrap();
        fs::remove_dir_all(own).unwrap();
    }

    #[test]
    fn a_file_changed_since_it_was_listed_fails_the_save() {
        let root = temp("changed");
        let dir = job(&root);
        let f = kept_files(&dir, &[]).files.into_iter().find(|f| f.name == "work/input.inp").unwrap();
        fs::write(dir.join("work/input.inp"), "! changed\n").unwrap();
        let err = append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&root), &[Appended { sha256: f.sha256, job: ID.into(), name: f.name, from: None, ..Default::default() }]).unwrap_err();
        assert_eq!(err, "work/input.inp changed while the workspace was saved");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_save_adds_them_to_its_hidden_file_before_it_takes_the_old_ones_place_or_leaves_the_old_one() {
        let root = temp("save");
        let dir = job(&root);
        let files = kept_files(&dir, &[]).files;
        let appended: Vec<Appended> = files.iter().map(|f| Appended { sha256: f.sha256.clone(), job: ID.into(), name: f.name.clone(), from: None, ..Default::default() }).collect();
        let path = root.join("work.meno");
        fs::write(&path, b"the workspace saved before").unwrap();
        let page = base_zip("{}");
        // (as write_document writes a workspace: what the page wrote, then the job files added, in the hidden file)
        let save = |appended: &[Appended]| crate::savefile::replace_keeping(&path, false, |f| crate::savefile::document_written(f, &page, Some((std::slice::from_ref(&root), appended)), Some(MOST_WORKSPACE_FILE)));
        save(&appended).unwrap();
        let mut z = zip::ZipArchive::new(File::open(&path).unwrap()).unwrap();
        assert_eq!(z.len(), 3 + files.len());
        let mut out = Vec::new();
        z.by_name(&format!("files/{}", files[0].sha256)).unwrap().read_to_end(&mut out).unwrap();
        assert_eq!(out, fs::read(dir.join(&files[0].name)).unwrap());
        // (one changed since it was listed: the save fails, and the file there is as it was, nothing beside it)
        let before = fs::read(&path).unwrap();
        fs::write(dir.join(&files[0].name), "changed").unwrap();
        assert!(save(&appended).is_err());
        assert_eq!(fs::read(&path).unwrap(), before);
        assert!(!fs::read_dir(&root).unwrap().any(|e| e.unwrap().file_name().to_string_lossy().ends_with(".part")));
        fs::remove_dir_all(root).unwrap();
    }

    /// The file at `path` held so that nobody else can read it, until let go: open and shared with nobody (Windows); else no longer the user's to read.
    #[cfg(windows)]
    fn held_shut(path: &Path) -> File {
        use std::os::windows::fs::OpenOptionsExt;
        fs::OpenOptions::new().read(true).write(true).share_mode(0).open(path).unwrap()
    }
    #[cfg(unix)]
    struct Shut(PathBuf);
    #[cfg(unix)]
    impl Drop for Shut {
        fn drop(&mut self) {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&self.0, fs::Permissions::from_mode(0o600));
        }
    }
    #[cfg(unix)]
    fn held_shut(path: &Path) -> Shut {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o000)).unwrap();
        Shut(path.to_path_buf())
    }

    #[test]
    fn a_file_in_a_jobs_folder_that_cannot_be_read_is_named_never_left_out_though_it_was_read_before_and_one_gone_is_not_there() {
        let root = temp("shut");
        let dir = job(&root);
        write_roles(&dir, vec!["input.inp".into()], vec!["input.out".into()]).unwrap();
        let before = kept_files(&dir, &[]);
        assert!(before.unread.is_empty());
        let out = UnreadJobFile { name: "work/input.out".into(), size: Some(18_000), role: Role::Read, folder: false };
        let rest: Vec<KeptJobFile> = before.files.iter().filter(|f| f.name != out.name).cloned().collect();
        let shut = held_shut(&dir.join(&out.name));
        assert_eq!(kept_files(&dir, &[]), KeptFiles { files: rest.clone(), unread: vec![out.clone()], more: false });
        drop(shut);
        assert_eq!(kept_files(&dir, &[]), before);
        // (open to be read by others, its bytes held: a lock on them, as Windows keeps it)
        #[cfg(windows)]
        {
            let file = fs::OpenOptions::new().read(true).write(true).open(dir.join(&out.name)).unwrap();
            file.lock().unwrap();
            assert_eq!(kept_files(&dir, &[]), KeptFiles { files: rest.clone(), unread: vec![out.clone()], more: false });
            drop(file);
            assert_eq!(kept_files(&dir, &[]), before);
        }
        fs::remove_file(dir.join(&out.name)).unwrap();
        assert_eq!(kept_files(&dir, &[]), KeptFiles { files: rest, unread: vec![], more: false });
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_folder_in_a_jobs_folder_not_looked_through_is_named() {
        let root = temp("deep");
        let dir = job(&root);
        // (deeper than Meno looks: thirty-three folders down)
        let deep = (0..33).fold(PathBuf::from("work"), |p, _| p.join("d"));
        fs::create_dir_all(dir.join(&deep)).unwrap();
        fs::write(dir.join(&deep).join("run.out"), "energies").unwrap();
        let KeptFiles { files, unread, .. } = kept_files(&dir, &[]);
        assert_eq!(files.len(), 4);
        let deep = deep.to_string_lossy().replace('\\', "/");
        assert_eq!(unread, [UnreadJobFile { name: deep.clone(), size: None, role: Role::Raw, folder: true }]);
        // (told the page as a folder; a file not read is not)
        assert_eq!(serde_json::to_value(&unread[0]).unwrap(), serde_json::json!({ "name": deep, "size": null, "role": "raw", "folder": true }));
        let file = UnreadJobFile { name: "work/run.out".into(), size: Some(8), role: Role::Read, folder: false };
        assert_eq!(serde_json::to_value(file).unwrap(), serde_json::json!({ "name": "work/run.out", "size": 8, "role": "read" }));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn of_many_files_read_at_once_each_is_told_as_itself_in_order_and_the_one_held() {
        let root = temp("many");
        let dir = job(&root);
        for i in 0..300 {
            // (some past what is read in one go, one of them read at a time)
            let much = if i % 100 == 7 { CHUNK + i } else { i };
            fs::write(dir.join(format!("work/pair{i:03}.tmp")), vec![(i % 251) as u8; much]).unwrap();
        }
        let shut = held_shut(&dir.join("work/pair123.tmp"));
        let told = kept_files(&dir, &[]);
        drop(shut);
        assert_eq!(told.unread, [UnreadJobFile { name: "work/pair123.tmp".into(), size: Some(123), role: Role::Raw, folder: false }]);
        let pairs: Vec<&KeptJobFile> = told.files.iter().filter(|f| f.name.starts_with("work/pair")).collect();
        assert_eq!(pairs.iter().map(|f| f.name.clone()).collect::<Vec<_>>(), (0..300).filter(|i| *i != 123).map(|i| format!("work/pair{i:03}.tmp")).collect::<Vec<_>>());
        for f in pairs {
            let bytes = fs::read(dir.join(&f.name)).unwrap();
            assert_eq!((f.size, f.sha256.clone()), (bytes.len() as u64, hex(&Sha256::digest(&bytes))));
        }
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_folder_in_a_jobs_folder_that_may_not_be_looked_through_is_named_until_it_may() {
        let root = temp("norights");
        let dir = job(&root);
        fs::create_dir_all(dir.join("work/own")).unwrap();
        fs::write(dir.join("work/own/run.out"), "energies").unwrap();
        let before = kept_files(&dir, &[]);
        assert!(before.unread.is_empty() && before.files.iter().any(|f| f.name == "work/own/run.out"));
        let own = dir.join("work/own");
        #[cfg(unix)]
        let may = |yes: bool| {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&own, fs::Permissions::from_mode(if yes { 0o700 } else { 0o000 })).unwrap();
        };
        // (everyone, by the number Windows gives them: their name is another in each language)
        #[cfg(windows)]
        let may = |yes: bool| {
            let how: &[&str] = if yes { &["/remove:d", "*S-1-1-0"] } else { &["/deny", "*S-1-1-0:(RD)"] };
            assert!(std::process::Command::new("icacls").arg(&own).args(how).output().unwrap().status.success());
        };
        may(false);
        let shut = kept_files(&dir, &[]);
        may(true);
        assert_eq!(shut.unread, [UnreadJobFile { name: "work/own".into(), size: None, role: Role::Raw, folder: true }]);
        assert_eq!(shut.files, before.files.iter().filter(|f| f.name != "work/own/run.out").cloned().collect::<Vec<_>>());
        assert_eq!(kept_files(&dir, &[]), before);
        fs::remove_dir_all(root).unwrap();
    }

    /// Windows opens no file by a name that ends in a dot or a space, nor by a device's: it takes the first for the name without it.
    #[cfg(windows)]
    #[test]
    fn a_file_windows_opens_under_no_name_or_anothers_is_not_had_never_read_as_the_other_and_its_folder_stays() {
        let root = temp("names");
        let dir = job(&root);
        let (record, bytes) = whole(&dir);
        // (made as a program of another system's makes them: by the path as the system spells it)
        let work = fs::canonicalize(&dir).unwrap().join("work");
        fs::write(work.join("input.out."), "another output").unwrap();
        fs::write(work.join("trail."), "a").unwrap();
        fs::write(work.join("space "), "b").unwrap();
        fs::write(work.join("nul"), "c").unwrap();
        for (folder, name) in [("dir.", "in.out"), ("under", "deeper.")] {
            fs::create_dir(work.join(folder)).unwrap();
            fs::write(work.join(folder).join(name), "d").unwrap();
        }
        // (a folder of the name "dir." is taken for, its file its own)
        fs::create_dir(work.join("dir")).unwrap();
        fs::write(work.join("dir").join("own.out"), "e").unwrap();
        let KeptFiles { files, unread, .. } = kept_files(&dir, &[]);
        let told: Vec<(&str, Option<u64>, bool)> = unread.iter().map(|u| (u.name.as_str(), u.size, u.folder)).collect();
        assert_eq!(told, [("work/input.out.", None, false), ("work/nul", None, false), ("work/space ", None, false), ("work/trail.", None, false), ("work/under/deeper.", None, false), ("work/dir.", None, true)]);
        // (the rest as it was, and the other folder's own file, once)
        let names: Vec<&str> = files.iter().map(|f| f.name.as_str()).collect();
        let mut were: Vec<&str> = record.iter().map(|f| f.name.as_str()).chain(["work/dir/own.out"]).collect();
        let mut are = names.clone();
        (were.sort(), are.sort());
        assert_eq!(are, were);
        // (its folder stays, though the file saved holds all that can be read)
        let own = files.iter().find(|f| f.name == "work/dir/own.out").unwrap().clone();
        let held: Vec<(&str, &[u8])> = bytes.iter().map(|(s, b)| (s.as_str(), b.as_slice())).chain([(own.sha256.as_str(), &b"e"[..])]).collect();
        let (path, saved) = saved(&root, &held, &files);
        let (done, trashed) = clear(&root, &path, std::slice::from_ref(&saved), true);
        assert_eq!((done.gone.len(), trashed.len()), (0, 0));
        assert_eq!(done.left[0].why, "its work/input.out. could not be read");
        // (one gone since it was listed is not there, whatever its name)
        assert!(there_as_listed(&dir, "work/trail."));
        fs::remove_file(work.join("trail.")).unwrap();
        assert!(!there_as_listed(&dir, "work/trail.") && !there_as_listed(&dir, "work/never "));
        // (by the folder's own path as the system spells it, each is read as it is)
        assert!(!jobs::taken_for_another(&work, &work.join("space ")));
        // (a device's name, with an ending or in a folder: taken for the device by some Windows, for a file by others - its own bytes, or not read)
        for name in ["nul.txt", "aux.log", "com1", "sub/con.out"] {
            fs::write(work.join(name.replace('/', "\\")), format!("made up {name}")).unwrap();
        }
        let now = kept_files(&dir, &[]);
        for name in ["nul.txt", "aux.log", "com1", "sub/con.out"] {
            let own = hex(&Sha256::digest(format!("made up {name}")));
            let read = now.files.iter().find(|f| f.name == format!("work/{name}")).map(|f| f.sha256.as_str());
            let told = now.unread.iter().any(|u| u.name == format!("work/{name}") && u.size.is_none());
            assert!(read == Some(own.as_str()) || (read.is_none() && told), "{name}: {read:?}, {told}");
        }
        fs::remove_dir_all(fs::canonicalize(&root).unwrap()).unwrap();
    }

    /// The name `before`, a mark that no text has, and `after`: half a pair on Windows, bytes that are not UTF-8 on Linux.
    #[cfg(any(windows, target_os = "linux"))]
    fn no_text(before: &str, after: &str) -> std::ffi::OsString {
        #[cfg(windows)]
        return std::os::windows::ffi::OsStringExt::from_wide(&before.encode_utf16().chain([0xD800]).chain(after.encode_utf16()).collect::<Vec<_>>());
        #[cfg(target_os = "linux")]
        return std::os::unix::ffi::OsStringExt::from_vec([before.as_bytes(), &[0xFF], after.as_bytes()].concat());
    }

    /// (macOS makes no file of such a name.)
    #[cfg(any(windows, target_os = "linux"))]
    #[test]
    fn a_file_whose_name_no_text_gives_is_not_had_and_its_folder_stays() {
        let root = temp("no-text");
        let dir = job(&root);
        let (record, bytes) = whole(&dir);
        let work = dir.join("work");
        fs::write(work.join(no_text("a", ".out")), "an output").unwrap();
        fs::create_dir(work.join(no_text("in", ""))).unwrap();
        fs::write(work.join(no_text("in", "")).join("run.out"), "another").unwrap();
        // (and one whose name is the mark such a name is shown with: a name as any other)
        fs::write(work.join("a\u{FFFD}.txt"), "its own").unwrap();
        let KeptFiles { files, unread, more } = kept_files(&dir, &[]);
        assert!(!more);
        let not_had = |name: &str| UnreadJobFile { name: name.into(), size: None, role: Role::Raw, folder: false };
        assert_eq!(unread, [not_had("work/a\u{FFFD}.out"), not_had("work/in\u{FFFD}/run.out")]);
        let own = files.iter().find(|f| f.name == "work/a\u{FFFD}.txt").unwrap().clone();
        assert_eq!(own.sha256, hex(&Sha256::digest("its own")));
        assert_eq!(files.iter().filter(|f| **f != own).cloned().collect::<Vec<_>>(), record);
        // (its folder stays, though the file saved holds all that can be had)
        let held: Vec<(&str, &[u8])> = bytes.iter().map(|(s, b)| (s.as_str(), b.as_slice())).chain([(own.sha256.as_str(), &b"its own"[..])]).collect();
        let (path, saved) = saved(&root, &held, &files);
        let (done, trashed) = clear(&root, &path, std::slice::from_ref(&saved), true);
        assert_eq!((done.gone.len(), trashed.len()), (0, 0));
        assert_eq!(done.left[0].why, "its work/a\u{FFFD}.out could not be read");
        // (given a name: had, and the folder gone once the file saved holds it)
        fs::rename(work.join(no_text("a", ".out")), work.join("a.out")).unwrap();
        fs::rename(work.join(no_text("in", "")), work.join("in")).unwrap();
        let KeptFiles { files, unread, .. } = kept_files(&dir, &[]);
        assert!(unread.is_empty() && ["work/a.out", "work/in/run.out"].iter().all(|n| files.iter().any(|f| f.name == *n)));
        // (in what a preset plugin handed the job, none is the job's: nothing said of it, whatever its name)
        let handed = work.join(jobs::PRESET_DIR).join("made-up");
        fs::create_dir_all(&handed).unwrap();
        fs::write(handed.join(no_text("b", ".txt")), "the plugin's").unwrap();
        fs::write(handed.join("c.txt"), "the plugin's").unwrap();
        assert_eq!(kept_files(&dir, &[]).unread.len(), 1);
        let spec = serde_json::json!({ "plugin": "made-up", "name": "a", "program": "x", "args": [], "env": {}, "created": 0, "presets": ["made-up"] });
        fs::write(dir.join("job.json"), spec.to_string()).unwrap();
        let now = kept_files(&dir, &[]);
        assert_eq!((now.files, now.unread.len()), (files, 0));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn of_a_folder_with_more_than_meno_looks_at_what_the_job_reads_and_what_a_file_has_is_looked_for_by_name() {
        let root = temp("more");
        let dir = job(&root);
        write_roles(&dir, vec!["input.inp".into()], vec!["input.out".into(), "never.out".into()]).unwrap();
        // (the looking through come to one file alone)
        let cut = || jobs::Told { files: vec!["sub/scratch.tmp".into()], unnamed: vec![], unseen: vec![], cut: true };
        let names = |k: &KeptFiles| k.files.iter().map(|f| f.name.clone()).collect::<Vec<_>>();
        fs::write(dir.join("work/other.tmp"), "o").unwrap();
        let bare = listed_with(&dir, &[], cut());
        assert_eq!((names(&bare), bare.more), (vec!["work/input.inp".into(), "work/input.out".into(), "work/sub/scratch.tmp".into(), "log.txt".into()], true));
        // (one a file has: found there; one gone, not; never one outside it, a folder, or by another way of writing it)
        let also: Vec<String> = ["work/other.tmp", "work/gone.tmp", "work/../job.json", "work/sub", "work/./other.tmp", "work//other.tmp", "work/sub/scratch.tmp", "job.json", "log.txt"].map(String::from).into();
        let with = listed_with(&dir, &also, cut());
        assert_eq!(names(&with), ["work/input.inp", "work/input.out", "work/other.tmp", "work/sub/scratch.tmp", "log.txt"]);
        assert!(with.unread.is_empty());
        // (one held shut: there, not read)
        let shut = held_shut(&dir.join("work/other.tmp"));
        let held = listed_with(&dir, &also, cut());
        assert_eq!(held.unread.iter().map(|u| u.name.as_str()).collect::<Vec<_>>(), ["work/other.tmp"]);
        drop(shut);
        // (looked through whole: nothing looked for by name)
        let whole = listed_with(&dir, &also, jobs::Told { cut: false, ..cut() });
        assert_eq!((names(&whole), whole.more), (vec!["work/sub/scratch.tmp".into(), "log.txt".into()], false));
        // (one gone between the looking through and the reading: not there, never said to be one that could not be read)
        let gone = listed_with(&dir, &[], jobs::Told { files: vec!["input.inp".into(), "just.gone".into()], ..Default::default() });
        assert_eq!((names(&gone), gone.unread.len()), (vec!["work/input.inp".into(), "log.txt".into()], 0));
        // (nor through a link)
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&root, dir.join("work/up")).unwrap();
            let up = format!("work/up/{ID}/work/other.tmp");
            assert_eq!(names(&listed_with(&dir, &[up], cut())), names(&bare));
        }
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn where_two_outputs_do_not_find_room_the_one_only_the_file_has_is_saved_and_the_others_folder_stays() {
        const MB: usize = 1 << 20;
        // (bytes that do not pack, another run of them for each)
        let made = |seed: u64| {
            let mut x = seed;
            let mut one = || {
                x ^= x << 13;
                x ^= x >> 7;
                x ^= x << 17;
                (x >> 32) as u8
            };
            (0..3 * MB / 2).map(|_| one()).collect::<Vec<u8>>()
        };
        let root = temp("room");
        let dir = job(&root);
        fs::remove_dir_all(dir.join("work")).unwrap();
        fs::create_dir(dir.join("work")).unwrap();
        fs::remove_file(dir.join("log.txt")).unwrap();
        let path = root.join("work.meno");
        let page = base_zip("{}");
        let save = |appended: &[Appended]| crate::savefile::replace_keeping(&path, false, |f| crate::savefile::document_written(f, &page, Some((std::slice::from_ref(&root), appended)), Some(2 * MB as u64)));
        let added = |f: &KeptJobFile, from: Option<&Path>| Appended { sha256: f.sha256.clone(), job: ID.into(), name: f.name.clone(), from: from.map(Path::to_path_buf), ..Default::default() };
        let old = made(1);
        fs::write(dir.join("work/a.out"), &old).unwrap();
        let first = kept_files(&dir, &[]).files.remove(0);
        save(&[added(&first, None)]).unwrap();
        // (thrown away in the folder, another as large there now)
        fs::remove_file(dir.join("work/a.out")).unwrap();
        fs::write(dir.join("work/b.out"), made(2)).unwrap();
        let second = kept_files(&dir, &[]).files.remove(0);
        let was = fs::read(&path).unwrap();
        // (both: past what the file may come to, refused as the page then knows it, and the one there as it was)
        let err = save(&[added(&first, Some(&path)), added(&second, None)]).unwrap_err();
        assert!(err.to_string().contains("a workspace file Meno can open again holds at most"), "{err}");
        assert_eq!(fs::read(&path).unwrap(), was);
        // (what finds room, as the page leaves the rest out: written, save after save, whole)
        for _ in 0..2 {
            save(&[added(&first, Some(&path))]).unwrap();
            let mut kept = Vec::new();
            zip::ZipArchive::new(File::open(&path).unwrap()).unwrap().by_name(&format!("files/{}", first.sha256)).unwrap().read_to_end(&mut kept).unwrap();
            assert!(kept == old);
        }
        // (and its folder, asked for as if it could go, stays)
        let record = SavedJob { job: ID.into(), files: vec![SavedFile { name: first.name.clone(), sha256: first.sha256.clone(), size: first.size }] };
        let (done, trashed) = clear(&root, &path, &[record], true);
        assert_eq!((done.gone.len(), trashed.len(), done.left[0].why.as_str()), (0, 0, "its folder holds what the file saved does not"));
        assert!(dir.join("work/b.out").exists());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_second_save_over_the_same_file_keeps_an_output_held_shut_or_thrown_away_since_the_first() {
        let root = temp("twice");
        let dir = job(&root);
        let path = root.join("work.meno");
        let page = base_zip("{}");
        let save = |appended: &[Appended]| crate::savefile::replace_keeping(&path, false, |f| crate::savefile::document_written(f, &page, Some((std::slice::from_ref(&root), appended)), Some(MOST_WORKSPACE_FILE)));
        let added = |f: &KeptJobFile, from: Option<PathBuf>| Appended { sha256: f.sha256.clone(), job: ID.into(), name: f.name.clone(), from, ..Default::default() };
        let first = kept_files(&dir, &[]).files;
        save(&first.iter().map(|f| added(f, None)).collect::<Vec<_>>()).unwrap();
        let out = first.iter().find(|f| f.name == "work/input.out").unwrap();
        let bytes = fs::read(dir.join(&out.name)).unwrap();
        let held = || {
            let mut kept = Vec::new();
            zip::ZipArchive::new(File::open(&path).unwrap()).unwrap().by_name(&format!("files/{}", out.sha256)).unwrap().read_to_end(&mut kept).unwrap();
            kept
        };
        // (as the page saves again: what the folder gives from it, and what it does not from where Meno finds it - the file saved over)
        let again = || {
            let now = kept_files(&dir, &[]);
            assert!(now.files.iter().all(|f| f.name != out.name));
            let asked = [Asked { sha256: out.sha256.clone(), job: ID.into(), name: out.name.clone(), size: out.size, from: vec![] }];
            let found = found_where(&path, &asked, std::slice::from_ref(&root), false, |_| true).remove(0).unwrap();
            assert_eq!(found.from.as_deref(), path.to_str());
            save(&now.files.iter().map(|f| added(f, None)).chain([added(out, found.from.map(PathBuf::from))]).collect::<Vec<_>>()).unwrap();
        };
        let shut = held_shut(&dir.join(&out.name));
        again();
        assert_eq!(held(), bytes);
        drop(shut);
        fs::remove_file(dir.join(&out.name)).unwrap();
        again();
        again();
        assert_eq!(held(), bytes);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn appends_nothing_from_outside_a_jobs_folder_or_its_spec() {
        let root = temp("outside");
        job(&root);
        for name in ["job.json", "state.json", "work/../job.json", "../x", "/etc/passwd", "work/"] {
            let err = append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&root), &[Appended { sha256: "0".repeat(64), job: ID.into(), name: name.into(), from: None, ..Default::default() }]).unwrap_err();
            assert!(err.starts_with("not a job's file"), "{name}: {err}");
        }
        let err = append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&root), &[Appended { sha256: "0".repeat(64), job: "../x".into(), name: "log.txt".into(), from: None, ..Default::default() }]).unwrap_err();
        assert!(err.starts_with("not a job's file"));
        fs::remove_dir_all(root).unwrap();
    }

    /// `bytes` written back by `write_back`, sent as bytes are.
    fn back(root: &Path, id: &str, name: &str, bytes: &[u8]) -> Result<WrittenBack, String> {
        let sha256 = hex(&Sha256::digest(bytes));
        write_back(root, id, name, &sha256, |file, sha| {
            sha.update(bytes);
            file.write_all(bytes).map_err(|e| e.to_string())
        })
    }

    /// *Show files* and *Show log* at once on one job, one of them failing.
    #[test]
    fn a_file_that_cannot_be_written_back_takes_no_folder_from_one_being_written() {
        let root = temp("back-at-once");
        for n in 0..500 {
            // (the other begun as this one, its file begun, turns out not to be had: a little later each time, over and over)
            let start = std::sync::Barrier::new(2);
            std::thread::scope(|s| {
                let fails = s.spawn(|| {
                    write_back(&root, ID, "work/a.out", &"0".repeat(64), |_, _| {
                        start.wait();
                        Err("it is not there".into())
                    })
                });
                start.wait();
                let at = std::time::Instant::now();
                while at.elapsed() < std::time::Duration::from_micros(20 * (n % 25)) {
                    std::hint::spin_loop();
                }
                back(&root, ID, "log.txt", b"what it said").unwrap_or_else(|e| panic!("{n}: {e}"));
                assert!(fails.join().unwrap().is_err());
            });
            assert_eq!(fs::read(root.join(ID).join("log.txt")).unwrap(), b"what it said");
            // (and the folder of the one that failed gone, empty)
            assert!(!root.join(ID).join("work").exists());
            fs::remove_dir_all(root.join(ID)).unwrap();
        }
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn writes_a_kept_file_back_whole_inside_its_folder_only_and_never_over_another() {
        let root = temp("back");
        let work = back(&root, ID, "work/sub/a.out", b"kept").unwrap();
        assert_eq!(work, WrittenBack { work: root.join(ID).join("work").to_string_lossy().into_owned(), differs: false });
        assert_eq!(fs::read(root.join(ID).join("work/sub/a.out")).unwrap(), b"kept");
        assert!(back(&root, ID, "work/../../x", b"no").is_err());
        assert!(back(&root, ID, "job.json", b"no").is_err());
        assert!(back(&root, "x", "log.txt", b"no").is_err());
        // (there already as it is: left, nothing said; there, changed since: left as it is, and said)
        assert!(!back(&root, ID, "work/sub/a.out", b"kept").unwrap().differs);
        fs::write(root.join(ID).join("work/sub/a.out"), b"edited by the chemist").unwrap();
        assert!(back(&root, ID, "work/sub/a.out", b"kept").unwrap().differs);
        assert_eq!(fs::read(root.join(ID).join("work/sub/a.out")).unwrap(), b"edited by the chemist");
        // (not what its SHA-256 says: not written, and nothing left)
        let err = write_back(&root, ID, "work/b.out", &"0".repeat(64), |f, sha| {
            sha.update(b"x");
            f.write_all(b"x").map_err(|e| e.to_string())
        });
        assert!(err.is_err());
        assert!(!root.join(ID).join("work/b.out").exists());
        // (no part file left beside them)
        assert_eq!(fs::read_dir(root.join(ID).join("work/sub")).unwrap().count(), 1);
        assert_eq!(fs::read_dir(root.join(ID).join("work")).unwrap().count(), 1);
        fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_link_in_a_jobs_folder_is_never_followed_whatever_the_list_says() {
        let root = temp("link");
        let dir = job(&root);
        let secret = root.join("secret.txt");
        fs::write(&secret, "not a job's").unwrap();
        std::os::unix::fs::symlink(&secret, dir.join("work/linked.out")).unwrap();
        std::os::unix::fs::symlink(&root, dir.join("work/up")).unwrap();
        // (never listed)
        assert!(kept_files(&dir, &[]).files.iter().all(|f| f.name != "work/linked.out" && !f.name.starts_with("work/up")));
        // (and, named by the page all the same, refused)
        let sha256 = hex(&Sha256::digest(b"not a job's"));
        for name in ["work/linked.out", "work/up/secret.txt"] {
            let err = append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&root), &[Appended { sha256: sha256.clone(), job: ID.into(), name: name.into(), from: None, ..Default::default() }]).unwrap_err();
            assert!(err.contains("could not be kept"), "{name}: {err}");
        }
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn carries_a_kept_file_from_the_workspace_file_it_was_opened_from_streamed_and_checked() {
        let root = temp("carry");
        let out = b"SCF Done ".repeat(10_000);
        let sha256 = hex(&Sha256::digest(&out));
        // (the workspace's file it was opened from: the file kept deflated, as files/<sha256>)
        let mut z = zip::ZipWriter::new(Cursor::new(base_zip("{}")));
        z = zip::ZipWriter::new_append(z.finish().unwrap()).unwrap();
        z.start_file(format!("files/{sha256}"), zip::write::SimpleFileOptions::default()).unwrap();
        z.write_all(&out).unwrap();
        let from = root.join("opened.meno");
        fs::create_dir_all(&root).unwrap();
        fs::write(&from, z.finish().unwrap().into_inner()).unwrap();
        let one = Appended { sha256: sha256.clone(), job: ID.into(), name: "work/run.out".into(), from: Some(from.clone()), ..Default::default() };
        let made = append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&root), std::slice::from_ref(&one)).unwrap().into_inner();
        let mut bytes = Vec::new();
        zip::ZipArchive::new(Cursor::new(made)).unwrap().by_name(&format!("files/{sha256}")).unwrap().read_to_end(&mut bytes).unwrap();
        assert_eq!(bytes, out);
        // (one it does not hold, or holds as something else: the save fails)
        let other = Appended { sha256: "a".repeat(64), ..one.clone() };
        // (said in these very words: the page knows by them that a file its job files were noted in was written over, and makes
        //  the save again without it - src/ui/features/Workspace/workflow/keptJobs.ts `dropNotedSources`, its test in
        //  keptJobs.cleared.test.ts feeding it these texts)
        assert_eq!(
            append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&root), &[other]).unwrap_err(),
            "work/run.out could not be kept: opened.meno no longer holds a file it kept"
        );
        let bad = root.join("bad.meno");
        fs::write(&bad, b"not a zip").unwrap();
        let unread = Appended { from: Some(bad), ..one.clone() };
        let err = append_job_files(Cursor::new(base_zip("{}")), std::slice::from_ref(&root), &[unread]).unwrap_err();
        assert!(err.starts_with("work/run.out could not be kept: bad.meno could not be read: "), "{err}");
        // (and written back out from it, for Show files)
        let mut sources = Sources::new();
        let mut buf = vec![0u8; CHUNK];
        let back = write_back(&root.join("kept"), ID, "work/run.out", &sha256, |file, sha| carried(&mut sources, &from, &sha256, &mut Hashed { file, sha }, &mut buf)).unwrap();
        assert!(!back.differs);
        assert_eq!(fs::read(root.join("kept").join(ID).join("work/run.out")).unwrap(), out);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_save_over_the_file_its_job_files_are_copied_from_holds_every_one_whole_and_says_the_file_as_it_now_is() {
        // (the file the last save wrote, holding two job files: saved over again, each copied from it as the new one is written)
        let root = temp("over-itself");
        let outs = [b"SCF Done ".repeat(8_000), b"Normal termination ".repeat(5_000)];
        let shas: Vec<String> = outs.iter().map(|o| hex(&Sha256::digest(o))).collect();
        let files: Vec<(&str, &[u8])> = shas.iter().map(String::as_str).zip(outs.iter().map(Vec::as_slice)).collect();
        let (path, _) = saved(&root, &files, &[]);
        let appended: Vec<Appended> = shas.iter().map(|s| Appended { sha256: s.clone(), job: ID.into(), name: "work/run.out".into(), from: Some(path.clone()), ..Default::default() }).collect();
        for _ in 0..2 {
            crate::savefile::replace_keeping(&path, false, |file| crate::savefile::document_written(file, &base_zip("{}"), Some((std::slice::from_ref(&root), &appended[..])), Some(MOST_WORKSPACE_FILE))).unwrap();
            let mut z = zip::ZipArchive::new(File::open(&path).unwrap()).unwrap();
            for (sha, out) in shas.iter().zip(&outs) {
                let mut bytes = Vec::new();
                z.by_name(&format!("files/{sha}")).unwrap().read_to_end(&mut bytes).unwrap();
                assert_eq!(&bytes, out);
            }
            let now = now_of(&path).unwrap();
            assert_eq!(now.size, fs::metadata(&path).unwrap().len());
        }
        // (nothing of its own left beside it)
        assert_eq!(fs::read_dir(&root).unwrap().count(), 1);
        fs::remove_dir_all(root).unwrap();
    }

    /// A workspace's file at `path` holding each of `files` as `files/<sha256>`: its `bytes`.
    fn holding(path: &Path, files: &[(&str, &[u8])]) {
        let mut z = zip::ZipWriter::new_append(Cursor::new(base_zip("{}"))).unwrap();
        for (sha, bytes) in files {
            z.start_file(format!("files/{sha}"), zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(bytes).unwrap();
        }
        fs::write(path, z.finish().unwrap().into_inner()).unwrap();
    }

    fn asked(sha256: &str, size: usize, from: &[&Path]) -> Asked {
        Asked { sha256: sha256.into(), job: ID.into(), name: "work/run.out".into(), size: size as u64, from: from.iter().map(|p| p.to_path_buf()).collect() }
    }

    #[test]
    fn a_job_file_is_taken_from_wherever_it_is_whole_whoever_wrote_that_file_never_by_its_size_or_time() {
        let root = temp("where");
        let out = b"SCF Done ".repeat(4_000);
        let sha = hex(&Sha256::digest(&out));
        let target = root.join("large.meno");
        let found = |from: &str| Some(Some(root.join(from).to_string_lossy().into_owned()));
        for whole in [false, true] {
            let all = |a: &Asked| found_where(&target, std::slice::from_ref(a), &[], whole, |_| true).remove(0).map(|f| f.from);
            // (an older copy of the same workspace copied over the file from outside: another size and time, the same job files)
            holding(&target, &[(&sha, &out), ("b".repeat(64).as_str(), b"more")]);
            assert_eq!(all(&asked(&sha, out.len(), &[])), found("large.meno"));
            // (an unrelated file there: taken from the copy a save kept beside it)
            holding(&target, &[]);
            holding(&root.join("large.meno.bak"), &[(&sha, &out)]);
            assert_eq!(all(&asked(&sha, out.len(), &[])), found("large.meno.bak"));
            assert_eq!(copy_of(&root.join("large.meno.bak")), vec![target.clone()]);
            assert!(copy_of(&root.join("large.meno.3.bak")).contains(&target));
            fs::remove_file(root.join("large.meno.bak")).unwrap();
            // (the file gone: from the file the workspace was opened from)
            fs::remove_file(&target).unwrap();
            let opened = root.join("opened.meno");
            holding(&opened, &[(&sha, &out)]);
            assert_eq!(all(&asked(&sha, out.len(), &[&opened])), found("opened.meno"));
            // (one Meno may not read: never looked in)
            assert_eq!(found_where(&target, &[asked(&sha, out.len(), &[&opened])], &[], whole, |p| p != opened), vec![None]);
            fs::remove_file(&opened).unwrap();
            // (its job's folder)
            let dir = root.join(ID);
            fs::create_dir_all(dir.join("work")).unwrap();
            fs::write(dir.join("job.json"), "{}").unwrap();
            fs::write(dir.join("work/run.out"), &out).unwrap();
            let in_folder = || found_where(&target, &[asked(&sha, out.len(), &[])], std::slice::from_ref(&root), whole, |_| true);
            assert_eq!(in_folder(), vec![Some(Found { from: None, via: None })]);
            // (nor told to be there while another program holds its bytes, though it opens and is as large)
            #[cfg(windows)]
            {
                let file = fs::OpenOptions::new().read(true).write(true).open(dir.join("work/run.out")).unwrap();
                file.lock().unwrap();
                assert_eq!(in_folder(), vec![None]);
                drop(file);
                assert_eq!(in_folder(), vec![Some(Found { from: None, via: None })]);
            }
            fs::remove_dir_all(&dir).unwrap();
            // (nowhere)
            assert_eq!(all(&asked(&sha, out.len(), &[])), None);
        }
        // (bytes on the disk not what their name says, of its very size: read whole, not taken from there - from the copy beside it)
        let other = b"SCF Dome ".repeat(4_000);
        holding(&target, &[(&sha, &other)]);
        holding(&root.join("large.meno.1.bak"), &[(&sha, &out)]);
        assert_eq!(found_where(&target, &[asked(&sha, out.len(), &[])], &[], true, |_| true)[0].clone().map(|f| f.from), found("large.meno.1.bak"));
        // (and, asked by name and size alone, the save's own check refuses it - in the words the page makes the save again by)
        let at = found_where(&target, &[asked(&sha, out.len(), &[])], &[], false, |_| true).remove(0).unwrap().from.unwrap();
        let one = Appended { sha256: sha.clone(), job: ID.into(), name: "work/run.out".into(), from: Some(at.into()), ..Default::default() };
        let err = append_job_files(Cursor::new(base_zip("{}")), &[], &[one]).unwrap_err();
        assert!(err.contains(" could not be kept: "), "{err}");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_job_file_written_back_out_is_taken_from_there_only_while_it_is_as_it_was_and_after_its_jobs_own_folder() {
        let data = temp("written-back");
        let (chosen, own) = (data.join("chosen"), data.join("jobs"));
        let roots = [chosen.clone(), own.clone()];
        let out = b"made up A".repeat(4_000);
        let sha = hex(&Sha256::digest(&out));
        let target = data.join("study.meno");
        let there = || found_where(&target, &[asked(&sha, out.len(), &[])], &roots, false, |_| true).remove(0);
        let one = Appended { sha256: sha.clone(), job: ID.into(), name: "work/run.out".into(), ..Default::default() };
        let added = || append_job_files(Cursor::new(base_zip("{}")), &roots, std::slice::from_ref(&one));
        let read = |zip: Vec<u8>| {
            let mut bytes = Vec::new();
            zip::ZipArchive::new(Cursor::new(zip)).unwrap().by_name(&format!("files/{sha}")).unwrap().read_to_end(&mut bytes).unwrap();
            bytes
        };
        assert_eq!(there(), None);
        assert!(added().is_err());
        // (nothing to write it back out from: no folder left for it)
        assert!(write_back(&data.join(WRITTEN_BACK), ID, "work/run.out", &sha, |_, _| Ok(())).is_err());
        assert!(!data.join(WRITTEN_BACK).join(ID).exists());
        // (*Show files* wrote it back out: found there, and added from there)
        write_back(&data.join(WRITTEN_BACK), ID, "work/run.out", &sha, |file, h| {
            h.update(&out);
            file.write_all(&out).map_err(|e| e.to_string())
        })
        .unwrap();
        assert_eq!(there(), Some(Found { from: None, via: None }));
        assert_eq!(read(added().unwrap().into_inner()), out);
        // (its job's own folder first, where there is one)
        fs::create_dir_all(chosen.join(ID).join("work")).unwrap();
        fs::write(chosen.join(ID).join("job.json"), "{}").unwrap();
        assert_eq!(there(), None);
        fs::write(chosen.join(ID).join("work/run.out"), &out).unwrap();
        assert_eq!(there(), Some(Found { from: None, via: None }));
        fs::remove_dir_all(&chosen).unwrap();
        // (changed there since, to another of its very size: not it, and not taken)
        fs::write(data.join(WRITTEN_BACK).join(ID).join("work/run.out"), b"made up B".repeat(4_000)).unwrap();
        assert_eq!(there(), None);
        assert!(added().is_err());
        fs::remove_dir_all(data).unwrap();
    }

    #[test]
    fn a_job_file_the_page_sends_is_set_down_alone_checked_and_added_and_a_save_failing_half_way_leaves_the_file_as_it_was_and_nothing_for_good() {
        let root = temp("staged");
        let staging = root.join(STAGED);
        let save = uuid::Uuid::new_v4().to_string();
        let outs = [b"Normal termination ".repeat(3_000), b"SCF Done ".repeat(2_000)];
        let shas: Vec<String> = outs.iter().map(|o| hex(&Sha256::digest(o))).collect();
        // (not what its SHA-256 says, or no save's: nothing set down)
        assert!(staged_file(&staging, &save, &shas[0], &outs[1]).is_err());
        assert!(staged_file(&staging, "../x", &shas[0], &outs[0]).is_err());
        assert!(!staging.join(&save).exists());
        staged_file(&staging, &save, &shas[0], &outs[0]).unwrap();
        let path = root.join("work.meno");
        fs::write(&path, b"the workspace saved before").unwrap();
        let before = fs::read(&path).unwrap();
        let appended: Vec<Appended> = shas
            .iter()
            .map(|s| Appended { sha256: s.clone(), job: ID.into(), name: "work/run.out".into(), staged: Some(save.clone()), staged_at: staged_in(&staging, &save), ..Default::default() })
            .collect();
        let write = |appended: &[Appended]| crate::savefile::replace_keeping(&path, false, |f| crate::savefile::document_written(f, &base_zip("{}"), Some((&[], appended)), Some(MOST_WORKSPACE_FILE)));
        // (the second piece never came - the page stopped half way: the file as it was, nothing of the save's beside it)
        let err = write(&appended).unwrap_err().to_string();
        assert!(err.contains(" could not be kept: "), "{err}");
        assert_eq!(fs::read(&path).unwrap(), before);
        assert!(!fs::read_dir(&root).unwrap().any(|e| e.unwrap().file_name().to_string_lossy().ends_with(".part")));
        // (both set down: written, each whole)
        staged_file(&staging, &save, &shas[1], &outs[1]).unwrap();
        write(&appended).unwrap();
        let mut z = zip::ZipArchive::new(File::open(&path).unwrap()).unwrap();
        for (sha, out) in shas.iter().zip(&outs) {
            let mut bytes = Vec::new();
            z.by_name(&format!("files/{sha}")).unwrap().read_to_end(&mut bytes).unwrap();
            assert_eq!(&bytes, out);
        }
        // (one changed where it was set down: not added)
        fs::write(staging.join(&save).join(&shas[1]), &outs[0]).unwrap();
        assert!(write(&appended).is_err());
        // (one the page never said where Meno set it down: refused)
        assert!(append_job_files(Cursor::new(base_zip("{}")), &[], &[Appended { staged_at: None, ..appended[0].clone() }]).is_err());
        // (left by a page that stopped: kept while a save may still be under way - touched at every piece - by the sweep as
        //  Meno starts and the one at each piece alike; taken away once untouched for longer than each says)
        let now = std::time::SystemTime::now();
        let after = |d: u64| now + std::time::Duration::from_secs(d);
        sweep_staged(&staging, UNTOUCHED_STAGED, now);
        sweep_staged(&staging, STALE_STAGED, now);
        assert!(staging.join(&save).exists());
        sweep_staged(&staging, UNTOUCHED_STAGED, after(5 * 60));
        assert!(staging.join(&save).exists());
        sweep_staged(&staging, STALE_STAGED, after(11 * 60));
        assert!(staging.join(&save).exists());
        sweep_staged(&staging, UNTOUCHED_STAGED, after(11 * 60));
        assert_eq!(fs::read_dir(&staging).unwrap().count(), 0);
        staged_file(&staging, &save, &shas[0], &outs[0]).unwrap();
        sweep_staged(&staging, STALE_STAGED, after(7 * 60 * 60));
        assert_eq!(fs::read_dir(&staging).unwrap().count(), 0);
        // (a piece more than a workspace's file may hold: refused as it comes, nothing written)
        let err = staged_within(&staging, &save, &shas[0], &outs[0], outs[0].len() as u64 - 1).unwrap_err();
        assert!(err.contains("more than a workspace file holds"), "{err}");
        assert!(!staging.join(&save).exists());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_save_whose_job_file_is_only_in_the_copy_beside_keeps_the_old_file_and_holds_it_whole_the_copy_unchanged() {
        let root = temp("only-in-bak");
        let out = b"Normal termination ".repeat(6_000);
        let sha = hex(&Sha256::digest(&out));
        let target = root.join("large.meno");
        // (the file there holds nothing of it, and is kept beside the new one; the only copy of the job file is in the .bak)
        holding(&target, &[]);
        let bak = root.join("large.meno.bak");
        holding(&bak, &[(&sha, &out)]);
        let (bak_before, target_before) = (fs::read(&bak).unwrap(), fs::read(&target).unwrap());
        let at = found_where(&target, &[asked(&sha, out.len(), &[])], &[], true, |_| true).remove(0).unwrap().from.unwrap();
        assert_eq!(PathBuf::from(&at), bak);
        let one = Appended { sha256: sha.clone(), job: ID.into(), name: "work/run.out".into(), from: Some(at.into()), ..Default::default() };
        let kept = crate::savefile::replace_keeping(&target, true, |f| crate::savefile::document_written(f, &base_zip("{}"), Some((&[], std::slice::from_ref(&one))), Some(MOST_WORKSPACE_FILE))).unwrap();
        // (the old file kept beside under a new name - never over the copy it was read from - and that copy as it was)
        assert_eq!(kept, Some(root.join("large.meno.1.bak")));
        assert_eq!(fs::read(root.join("large.meno.1.bak")).unwrap(), target_before);
        assert_eq!(fs::read(&bak).unwrap(), bak_before);
        let mut bytes = Vec::new();
        zip::ZipArchive::new(File::open(&target).unwrap()).unwrap().by_name(&format!("files/{sha}")).unwrap().read_to_end(&mut bytes).unwrap();
        assert_eq!(bytes, out);
        fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_job_file_is_looked_for_beside_the_real_file_a_link_saves_to() {
        let root = temp("link-bak");
        let out = b"SCF Done ".repeat(3_000);
        let sha = hex(&Sha256::digest(&out));
        fs::create_dir_all(root.join("real")).unwrap();
        let real = root.join("real/large.meno");
        holding(&real, &[]);
        holding(&root.join("real/large.meno.bak"), &[(&sha, &out)]);
        let link = root.join("large.meno");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        let at = found_where(&link, &[asked(&sha, out.len(), &[])], &[], true, |_| true).remove(0).unwrap().from.unwrap();
        assert_eq!(fs::canonicalize(at).unwrap(), fs::canonicalize(root.join("real/large.meno.bak")).unwrap());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_job_file_passes_a_piece_at_a_time_never_gathered_whole_first() {
        use std::cell::Cell;
        use std::rc::Rc;
        // (a file of 64 pieces, each given only once all before it has gone on: a copy that gathered it whole first would stop)
        let piece = 64 * 1024;
        let gone = Rc::new(Cell::new(0usize));
        struct Lazy {
            given: usize,
            left: usize,
            piece: usize,
            gone: Rc<Cell<usize>>,
        }
        impl Read for Lazy {
            fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
                assert!(self.gone.get() + self.piece >= self.given, "gathered before it was sent on");
                let n = buf.len().min(self.left).min(self.piece);
                buf[..n].fill(7);
                self.left -= n;
                self.given += n;
                Ok(n)
            }
        }
        struct On {
            gone: Rc<Cell<usize>>,
            most: usize,
        }
        impl Write for On {
            fn write(&mut self, b: &[u8]) -> io::Result<usize> {
                self.gone.set(self.gone.get() + b.len());
                self.most = self.most.max(b.len());
                Ok(b.len())
            }
            fn flush(&mut self) -> io::Result<()> {
                Ok(())
            }
        }
        let mut on = On { gone: gone.clone(), most: 0 };
        let mut buf = vec![0u8; piece];
        let sha = copied_checked(&mut Lazy { given: 0, left: 64 * piece, piece, gone: gone.clone() }, &mut on, &mut buf).unwrap();
        assert_eq!(gone.get(), 64 * piece);
        assert!(on.most <= piece);
        assert_eq!(sha, hex(&Sha256::digest(vec![7u8; 64 * piece])));
        // (the pieces Meno takes, whatever a file comes to: at most this)
        assert_eq!(CHUNK, 1 << 20);
    }

    /// A saved workspace's file at `root/saved.meno` holding `files` as `files/<sha256>`, each its `bytes` - and the job's record of them.
    fn saved(root: &Path, files: &[(&str, &[u8])], record: &[KeptJobFile]) -> (PathBuf, SavedJob) {
        let mut z = zip::ZipWriter::new(Cursor::new(base_zip("{}")));
        z = zip::ZipWriter::new_append(z.finish().unwrap()).unwrap();
        for (sha, bytes) in files {
            z.start_file(format!("files/{sha}"), zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(bytes).unwrap();
        }
        let path = root.join("saved.meno");
        fs::write(&path, z.finish().unwrap().into_inner()).unwrap();
        (path, SavedJob { job: ID.into(), files: record.iter().map(|f| SavedFile { name: f.name.clone(), sha256: f.sha256.clone(), size: f.size }).collect() })
    }

    /// A job's folder's files as a save keeps them: each SHA-256 with its bytes.
    fn whole(dir: &Path) -> (Vec<KeptJobFile>, Vec<(String, Vec<u8>)>) {
        let files = kept_files(dir, &[]).files;
        let bytes = files.iter().map(|f| (f.sha256.clone(), fs::read(dir.join(&f.name)).unwrap())).collect();
        (files, bytes)
    }

    fn clear(root: &Path, path: &Path, jobs: &[SavedJob], finished: bool) -> (ClearedSaved, Vec<PathBuf>) {
        let mut trashed = vec![];
        let out = clear_saved(&[root.to_path_buf()], path, jobs, |_| finished, |d| {
            trashed.push(d.to_path_buf());
            Ok(())
        });
        (out, trashed)
    }

    #[test]
    fn moves_a_finished_jobs_folder_to_the_trash_only_where_the_saved_file_reads_back_holding_it_whole() {
        let root = temp("clear");
        let dir = job(&root);
        let (record, bytes) = whole(&dir);
        let held: Vec<(&str, &[u8])> = bytes.iter().map(|(s, b)| (s.as_str(), b.as_slice())).collect();
        let (path, job) = saved(&root, &held, &record);
        let (out, trashed) = clear(&root, &path, std::slice::from_ref(&job), true);
        assert_eq!((out.gone, out.left, trashed), (vec![ID.to_string()], vec![], vec![dir.clone()]));
        assert_eq!(out.at, now_of(&path));
        // (not finished - running, or waiting: left, nothing amiss)
        let (out, trashed) = clear(&root, &path, std::slice::from_ref(&job), false);
        assert_eq!((out.gone.len(), trashed.len()), (0, 0));
        assert_eq!(out.left, [LeftJob { job: ID.into(), why: "it has not finished".into(), quiet: true }]);
        // (the Trash not taking it: left, said)
        let failing = clear_saved(std::slice::from_ref(&root), &path, std::slice::from_ref(&job), |_| true, |_| Err("full".into()));
        assert_eq!(failing.left[0].why, "its folder could not be moved to the Trash: full");
        assert!(dir.is_dir());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn leaves_a_jobs_folder_where_one_of_its_files_cannot_be_read_though_all_the_record_names_is_held() {
        let root = temp("clear-shut");
        let dir = job(&root);
        let (record, bytes) = whole(&dir);
        let held: Vec<(&str, &[u8])> = bytes.iter().map(|(s, b)| (s.as_str(), b.as_slice())).collect();
        let out = record.iter().position(|f| f.name == "work/input.out").unwrap();
        // (saved while it was held: the record without it - and with it, from the file saved before)
        let without = |k: usize| (0..record.len()).filter(|&i| i != k).collect::<Vec<_>>();
        let shut = held_shut(&dir.join("work/input.out"));
        for of in [without(out), (0..record.len()).collect()] {
            let (path, job) = saved(&root, &of.iter().map(|&i| held[i]).collect::<Vec<_>>(), &of.iter().map(|&i| record[i].clone()).collect::<Vec<_>>());
            let (done, trashed) = clear(&root, &path, std::slice::from_ref(&job), true);
            assert_eq!((done.gone.len(), trashed.len()), (0, 0));
            assert_eq!(done.left, [LeftJob { job: ID.into(), why: "its work/input.out could not be read".into(), quiet: false }]);
        }
        drop(shut);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn leaves_a_jobs_folder_where_the_saved_file_lacks_any_of_it_holds_it_otherwise_or_cannot_be_read() {
        let root = temp("clear-not");
        let dir = job(&root);
        let (record, bytes) = whole(&dir);
        let held: Vec<(&str, &[u8])> = bytes.iter().map(|(s, b)| (s.as_str(), b.as_slice())).collect();
        let left = |path: &Path, job: &SavedJob| {
            let (out, trashed) = clear(&root, path, std::slice::from_ref(job), true);
            assert!(out.gone.is_empty() && trashed.is_empty(), "{out:?}");
            assert!(!out.left[0].quiet);
            out.left[0].why.clone()
        };
        // (one of its files not in it)
        let (path, job) = saved(&root, &held[1..], &record);
        assert_eq!(left(&path, &job), format!("the file saved does not hold its {}", record[0].name));
        // (one in it under its SHA-256, but other bytes - of its size, and not)
        let mut other = held.clone();
        let same_size = vec![b'x'; record[0].size as usize];
        other[0].1 = &same_size;
        let (path, job) = saved(&root, &other, &record);
        assert_eq!(left(&path, &job), format!("its {} reads back from the file saved as another file", record[0].name));
        other[0].1 = b"another";
        let (path, job) = saved(&root, &other, &record);
        assert_eq!(left(&path, &job), format!("the file saved holds its {} at another size", record[0].name));
        // (the file saved cut short - a write that failed part way - or not there at all)
        let (path, job) = saved(&root, &held, &record);
        let full = fs::read(&path).unwrap();
        fs::write(&path, &full[..full.len() / 2]).unwrap();
        assert_eq!(left(&path, &job), "the file saved could not be read back");
        fs::remove_file(&path).unwrap();
        assert_eq!(left(&path, &job), "the file saved could not be read back");
        // (a record holding none of its files)
        let (path, mut job) = saved(&root, &held, &record);
        job.files.clear();
        assert_eq!(left(&path, &job), "its record holds none of its files");
        assert!(dir.is_dir());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn leaves_a_jobs_folder_holding_what_the_saved_file_does_not_or_the_saved_file_changed_meanwhile() {
        let root = temp("clear-more");
        let dir = job(&root);
        let (record, bytes) = whole(&dir);
        let held: Vec<(&str, &[u8])> = bytes.iter().map(|(s, b)| (s.as_str(), b.as_slice())).collect();
        let (path, job) = saved(&root, &held, &record);
        // (a file written in its folder since the save)
        fs::write(dir.join("work/later.out"), "more\n").unwrap();
        let (out, trashed) = clear(&root, &path, std::slice::from_ref(&job), true);
        assert!(trashed.is_empty());
        assert_eq!(out.left[0].why, "its folder holds what the file saved does not");
        fs::remove_file(dir.join("work/later.out")).unwrap();
        // (a file of it changed since)
        fs::write(dir.join("log.txt"), "ran again\n").unwrap();
        assert_eq!(clear(&root, &path, std::slice::from_ref(&job), true).0.left[0].why, "its folder holds what the file saved does not");
        fs::write(dir.join("log.txt"), "ran\n").unwrap();
        // (two jobs; the file saved written over as the first went: the second left)
        let second = "0b6f5c1e-0000-4000-8000-000000000002";
        let dir2 = root.join(second);
        fs::create_dir_all(&root).unwrap();
        copy_dir(&dir, &dir2);
        let two = [job.clone(), SavedJob { job: second.into(), ..job.clone() }];
        let mut trashed = vec![];
        let out = clear_saved(std::slice::from_ref(&root), &path, &two, |_| true, |d| {
            trashed.push(d.to_path_buf());
            fs::write(&path, b"written over").unwrap();
            Ok(())
        });
        assert_eq!((out.gone, trashed), (vec![ID.to_string()], vec![dir.clone()]));
        assert_eq!(out.left, [LeftJob { job: second.into(), why: "the file saved changed as its folders went".into(), quiet: false }]);
        fs::remove_dir_all(root).unwrap();
    }

    fn copy_dir(from: &Path, to: &Path) {
        fs::create_dir_all(to).unwrap();
        for e in fs::read_dir(from).unwrap().flatten() {
            let p = e.path();
            if p.is_dir() {
                copy_dir(&p, &to.join(e.file_name()));
            } else {
                fs::copy(&p, to.join(e.file_name())).unwrap();
            }
        }
    }

    #[cfg(windows)]
    #[test]
    fn asks_the_recycle_bin_of_a_paths_drive_its_long_form_too() {
        let root = |p: &str| drive_root(Path::new(p)).map(|r| r.to_string_lossy().into_owned());
        assert_eq!(root(r"C:\Users\a\jobs\x"), Some(r"C:\".into()));
        assert_eq!(root(r"\\?\D:\jobs\x"), Some(r"D:\".into()));
        assert_eq!(root(r"\\server\share\jobs\x"), Some(r"\\server\share\".into()));
        assert_eq!(root(r"\\?\UNC\server\share\jobs\x"), Some(r"\\server\share\".into()));
        assert_eq!(root(r"jobs\x"), None);
    }

    // (the system's own Trash: run by hand, `--ignored` - it puts a small empty folder in this computer's Trash)
    #[test]
    #[ignore]
    fn the_trash_takes_a_folder() {
        let root = temp("to-trash");
        let dir = root.join("meno-trash-check");
        fs::create_dir_all(dir.join("work")).unwrap();
        to_trash(&dir).unwrap();
        assert!(!dir.exists());
        fs::remove_dir_all(root).unwrap();
    }

    fn kept(sha256: &str, media: &str) -> Appended {
        Appended { sha256: sha256.into(), name: format!("{media} file"), media: Some(media.into()), ..Default::default() }
    }

    fn asked_kept(sha256: &str, size: Option<usize>) -> AskedKept {
        AskedKept { sha256: sha256.into(), size: size.map(|n| n as u64), at: None, pdf: false, of: None }
    }

    #[test]
    fn a_workspaces_own_files_are_kept_by_meno_as_the_page_kept_them_a_text_deflated_the_rest_stored() {
        let root = temp("own-kinds");
        // (made up: an output as plain text, a PDF, a picture, a text - each from where it is)
        let output = b"Step 1 energy -1.000000 converged\n".repeat(20_000);
        let pdf = b"%PDF-1.7 made-up pages ".repeat(3_000);
        let png = [b"\x89PNG\r\n\x1a\n".as_slice(), &[7u8; 50_000]].concat();
        let words = "# notes\nwords of the workspace\n".repeat(500);
        let sha = |b: &[u8]| hex(&Sha256::digest(b));
        let at = root.join("run.log");
        fs::write(&at, &output).unwrap();
        let pdfs = root.join("pdf");
        fs::create_dir_all(&pdfs).unwrap();
        fs::write(pdfs.join(format!("{}.pdf", sha(&pdf))), &pdf).unwrap();
        let before = root.join("before.meno");
        holding(&before, &[(&sha(&png), &png)]);
        let save = uuid::Uuid::new_v4().to_string();
        let staged = root.join(STAGED);
        staged_file(&staged, &save, &sha(words.as_bytes()), words.as_bytes()).unwrap();
        let appended = vec![
            Appended { at: Some(at.clone()), ..kept(&sha(&output), "text/plain") },
            Appended { pdf: true, pdfs_at: Some(pdfs.clone()), ..kept(&sha(&pdf), "application/pdf") },
            Appended { from: Some(before.clone()), ..kept(&sha(&png), "image/png") },
            Appended { staged: Some(save.clone()), staged_at: staged_in(&staged, &save), ..kept(&sha(words.as_bytes()), "text/plain") },
        ];
        let out = append_job_files(Cursor::new(base_zip("{}")), &[], &appended).unwrap().into_inner();
        let mut z = zip::ZipArchive::new(Cursor::new(out)).unwrap();
        // (after what the page wrote, in the order listed)
        let names: Vec<String> = z.file_names().map(str::to_string).collect();
        assert_eq!(names[..3], ["mimetype", "workspace.json", "files.json"]);
        for (bytes, deflated) in [(&output[..], true), (&pdf[..], false), (&png[..], false), (words.as_bytes(), true)] {
            let mut e = z.by_name(&format!("files/{}", sha(bytes))).unwrap();
            assert_eq!(e.compression(), if deflated { zip::CompressionMethod::Deflated } else { zip::CompressionMethod::Stored });
            // (a text a small part of itself, as the page deflated it; the rest as they are)
            if deflated { assert!(e.compressed_size() * 10 < e.size()) } else { assert_eq!(e.compressed_size(), e.size()) }
            let mut back = Vec::new();
            e.read_to_end(&mut back).unwrap();
            assert_eq!(back, bytes);
        }
        // (an output changed where it was since it was found: not kept, said)
        fs::write(&at, b"another").unwrap();
        let err = append_job_files(Cursor::new(base_zip("{}")), &[], &appended[..1]).unwrap_err();
        assert!(err.contains(" could not be kept: "), "{err}");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_workspaces_own_files_are_found_wherever_they_are_whole_and_only_those_found_nowhere_are_asked_of_the_page() {
        let root = temp("own-where");
        let output = b"made-up output line\n".repeat(5_000);
        let picture = vec![3u8; 9_000];
        let sha_o = hex(&Sha256::digest(&output));
        let sha_p = hex(&Sha256::digest(&picture));
        let target = root.join("w.meno");
        let at = root.join("run.log");
        fs::write(&at, &output).unwrap();
        for whole in [false, true] {
            let look = |asked: &[AskedKept], readable: &dyn Fn(&Path) -> bool| kept_where(&target, Some(&target), &[], asked, &[], None, whole, readable);
            let from = |w: &KeptWhere| w.found.iter().map(|f| f.as_ref().and_then(|f| f.from.clone().map(|p| p.rsplit(['/', '\\']).next().unwrap().to_string()))).collect::<Vec<_>>();
            // (an older copy of the same workspace copied over the file: taken from it, its size and packed size said)
            holding(&target, &[(&sha_o, &output), (&sha_p, &picture)]);
            let w = look(&[asked_kept(&sha_o, None), asked_kept(&sha_p, Some(picture.len()))], &|_| true);
            assert_eq!(from(&w), [Some("w.meno".into()), Some("w.meno".into())]);
            assert_eq!(w.found[1].as_ref().unwrap().size, picture.len() as u64);
            assert!(!w.holds);
            // (an unrelated workspace there, the old one beside it as a save kept it)
            holding(&root.join("w.meno.bak"), &[(&sha_p, &picture)]);
            holding(&target, &[]);
            let w = look(&[asked_kept(&sha_p, None)], &|_| true);
            assert_eq!(from(&w), [Some("w.meno.bak".into())]);
            fs::remove_file(root.join("w.meno.bak")).unwrap();
            // (deleted: an output from its own file where it was, read whole - one Meno may not read, never)
            fs::remove_file(&target).unwrap();
            let mut a = asked_kept(&sha_o, None);
            a.at = Some(at.clone());
            let w = look(std::slice::from_ref(&a), &|_| true);
            assert_eq!(w.found, vec![Some(FoundKept { from: None, via: None, at: true, pdf: false, size: output.len() as u64, packed: output.len() as u64 })]);
            assert_eq!(look(std::slice::from_ref(&a), &|p| p != at).found, vec![None]);
            // (held nowhere: none - the page is asked for it)
            assert_eq!(look(&[asked_kept(&sha_p, None)], &|_| true), KeptWhere { found: vec![None], holds: false, shut: false, named: vec![] });
        }
        // (an entry whose bytes are not what its name says: read whole, not taken - and the file saved to holds it, damaged)
        holding(&target, &[(&sha_p, &vec![4u8; 9_000])]);
        let w = kept_where(&target, Some(&target), &[], &[asked_kept(&sha_p, None)], &[], None, true, |_| true);
        assert_eq!(w, KeptWhere { found: vec![None], holds: true, shut: false, named: vec![] });
        // (a file saved to that is no workspace at all: it may hold something still)
        fs::write(&target, b"not a zip").unwrap();
        assert!(kept_where(&target, Some(&target), &[], &[asked_kept(&sha_p, None)], &[], None, false, |_| true).holds);
        // (a workspace without one of them: nothing of it there)
        holding(&target, &[]);
        assert!(!kept_where(&target, Some(&target), &[], &[asked_kept(&sha_p, None)], &[], None, false, |_| true).holds);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_file_saved_over_that_cannot_be_looked_in_counts_as_having_what_is_found_nowhere_and_is_kept_beside() {
        let root = temp("shut-over");
        let target = root.join("w.meno");
        let (job, own) = (b"SCF Done made-up\n".repeat(2_000), b"made-up output\n".repeat(500));
        let (sha_j, sha_o) = (hex(&Sha256::digest(&job)), hex(&Sha256::digest(&own)));
        holding(&target, &[(&sha_j, &job), (&sha_o, &own)]);
        let old = fs::read(&target).unwrap();
        let jobs_ask = [asked(&sha_j, job.len(), &[&target])];
        let lost = [sha_j.clone()];
        let shut = held_shut(&target);
        // (held all the while the save looks: found nowhere, and taken to be there - a job file, or one of its own)
        assert_eq!(found_where(&target, &jobs_ask, &[], false, |_| true), vec![None]);
        let look = |own: &[AskedKept], lost: &[String]| kept_where(&target, Some(&target), &[], own, lost, None, false, |_| true);
        assert_eq!(look(&[], &lost), KeptWhere { found: vec![], holds: true, shut: true, named: vec![] });
        assert_eq!(look(&[asked_kept(&sha_o, None)], &[]), KeptWhere { found: vec![None], holds: true, shut: true, named: vec![] });
        // (nothing missing: nothing it could be the only one to have)
        assert!(!look(&[], &[]).holds);
        // (let go before it is written: kept beside, whole)
        drop(shut);
        let kept = crate::savefile::replace_keeping(&target, true, |f| f.write_all(b"new")).unwrap().unwrap();
        assert_eq!((fs::read(&kept).unwrap(), fs::read(&target).unwrap()), (old, b"new".to_vec()));
        // (and found there by the next look)
        assert_eq!(found_where(&target, &jobs_ask, &[], true, |_| true)[0].as_ref().and_then(|f| f.from.clone()), Some(kept.to_string_lossy().into_owned()));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_file_saved_over_says_by_its_own_records_what_it_has_of_the_jobs_asked_of() {
        let root = temp("named-over");
        let target = root.join("w.meno");
        let shas: Vec<String> = ["a", "b", "c", "d", "e", "f"].iter().map(|s| hex(&Sha256::digest(s.as_bytes()))).collect();
        let file = |name: &str, k: usize, role: &str| format!(r#"{{"name":"{name}","sha256":"{}","size":{k},"role":"{role}"}}"#, shas[k]);
        let kept = |job: &str, files: &[String]| format!(r#""kept":[{{"job":"{job}","files":[{}],"left":[{{"name":"work/left.tmp","size":1,"why":"raw"}}]}}]"#, files.join(","));
        // (one job of a step's run, and the same of an earlier run of it; another's of a run before; a third's, its file not in the zip)
        let workspace = format!(
            r#"{{"atoms":[{{"id":1}}],"steps":[{{"id":1,"ran":{{"at":1,{}}},"runs":[{{"at":2,{}}},{{"at":3}}]}},{{"id":2}},{{"id":3,"ran":{{{}}}}},{{"id":4,"ran":{{{}}}}}]}}"#,
            kept("one", &[file("work/run.out", 0, "read"), file("work/sub/x.tmp", 1, "raw")]),
            kept("two", &[file("work/run.out", 3, "read"), file("log.txt", 4, "log")]),
            kept("three", &[file("work/run.out", 5, "read")]),
            kept("one", &[file("work/run.out", 0, "read"), file("work/y.tmp", 2, "raw")]),
        );
        // (as its own list names them: job files all but the second, the third not in it)
        let list = format!(
            r#"{{{}}}"#,
            [0, 1, 3, 4, 5].map(|k| format!(r#""{}":{{"name":"work/listed-{k}","media":"{}","size":1}}"#, shas[k], if k == 1 { "text/plain" } else { "application/octet-stream" })).join(",")
        );
        let with = |workspace: &str| {
            let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
            let stored = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
            z.start_file("mimetype", stored).unwrap();
            z.write_all(b"application/vnd.kfchem.meno+zip").unwrap();
            z.start_file("workspace.json", stored).unwrap();
            z.write_all(workspace.as_bytes()).unwrap();
            z.start_file("files.json", stored).unwrap();
            z.write_all(list.as_bytes()).unwrap();
            for (sha, bytes) in shas.iter().zip(["a", "b", "c", "d", "e"]) {
                z.start_file(format!("files/{sha}"), stored).unwrap();
                z.write_all(bytes.as_bytes()).unwrap();
            }
            fs::write(&target, z.finish().unwrap().into_inner()).unwrap();
        };
        let look = |jobs: &[&str]| {
            let asked: Vec<AskedKept> = jobs.iter().map(|job| AskedKept { of: Some((*job).into()), ..asked_kept("", None) }).collect();
            let w = kept_where(&target, Some(&target), &[], &asked, &[], None, false, |_| true);
            assert_eq!(w.found, vec![None; jobs.len()]);
            (w.holds, w.named.iter().map(|n| format!("{} {} {} {} {}", n.job, n.name, n.role, n.size, shas.iter().position(|s| *s == n.sha256).unwrap())).collect::<Vec<_>>())
        };
        with(&workspace);
        // (each once, of every run that has the job; and of no other job)
        assert_eq!(look(&["one"]), (false, vec!["one work/run.out read 0 0".into(), "one work/sub/x.tmp raw 1 1".into(), "one work/y.tmp raw 2 2".into()]));
        assert_eq!(look(&["four", "two"]), (false, vec!["two log.txt log 4 4".into(), "two work/run.out read 3 3".into()]));
        // (named in its records, and not in the file: it has none of it; no job asked of: nothing named)
        assert_eq!(look(&["three"]), (false, vec![]));
        assert_eq!(look(&[]), (false, vec![]));
        // (a job's file in it that no record names - by its list, or in no list at all: of no job; and never another file of its own)
        with(&format!(r#"{{"steps":[{{"ran":{{{}}}}}]}}"#, kept("two", &[file("log.txt", 4, "log")])));
        let (holds, mut bare) = look(&["one"]);
        bare.sort_by_key(|b| b.chars().last());
        assert_eq!((holds, bare), (false, vec![" work/listed-0  1 0".into(), "   0 2".into(), " work/listed-3  1 3".into()]));
        // (its records not to be read as such, held by another program, cut short, a zip that is no workspace, or no zip: it may have any)
        let any = (true, vec![]);
        with(r#"{"steps":[{"ran":{"kept":[{"job":"one","files":7}]}}]}"#);
        assert_eq!(look(&["one"]), any);
        with(&workspace);
        let shut = held_shut(&target);
        assert_eq!(look(&["one"]), any);
        drop(shut);
        let whole = fs::read(&target).unwrap();
        fs::write(&target, &whole[..whole.len() / 2]).unwrap();
        assert_eq!(look(&["one"]), any);
        let mut other = zip::ZipWriter::new(Cursor::new(Vec::new()));
        other.start_file("workspace.json", zip::write::SimpleFileOptions::default()).unwrap();
        other.write_all(workspace.as_bytes()).unwrap();
        fs::write(&target, other.finish().unwrap().into_inner()).unwrap();
        assert_eq!(look(&["one"]), any);
        fs::write(&target, b"not a zip").unwrap();
        assert_eq!(look(&["one"]), any);
        // (one of no bytes, or none there: nothing to keep)
        fs::write(&target, b"").unwrap();
        assert_eq!(look(&["one"]), (false, vec![]));
        fs::remove_file(&target).unwrap();
        assert_eq!(look(&["one"]), (false, vec![]));
        // (as the page asks it, and is told)
        let asked: AskedKept = serde_json::from_str(r#"{"sha256":"","of":"one"}"#).unwrap();
        assert_eq!(asked.of.as_deref(), Some("one"));
        let named = NamedKept { job: "one".into(), name: "log.txt".into(), role: "log".into(), size: 7, sha256: "0".into() };
        assert_eq!(serde_json::to_string(&KeptWhere { found: vec![], holds: false, shut: false, named: vec![named] }).unwrap(), r#"{"found":[],"holds":false,"named":[{"job":"one","name":"log.txt","role":"log","size":7,"sha256":"0"}]}"#);
        assert_eq!(serde_json::to_string(&KeptWhere { found: vec![], holds: true, shut: true, named: vec![] }).unwrap(), r#"{"found":[],"holds":true,"shut":true}"#);
        fs::remove_dir_all(root).unwrap();
    }

    /// (Elsewhere no program holds a file so.)
    #[cfg(windows)]
    #[test]
    fn on_windows_a_file_held_a_moment_as_a_save_looks_in_it_is_looked_in_once_it_is_let_go() {
        let root = temp("held-look");
        let target = root.join("w.meno");
        let job = b"SCF Done made-up\n".repeat(2_000);
        let sha = hex(&Sha256::digest(&job));
        holding(&target, &[(&sha, &job)]);
        for own in [false, true] {
            let held = held_shut(&target);
            let letting_go = std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(400));
                drop(held);
            });
            let from = match own {
                false => found_where(&target, &[asked(&sha, job.len(), &[])], &[], false, |_| true).remove(0).and_then(|f| f.from),
                true => kept_where(&target, Some(&target), &[], &[asked_kept(&sha, None)], &[], None, false, |_| true).found.remove(0).and_then(|f| f.from),
            };
            assert_eq!(from, Some(target.to_string_lossy().into_owned()));
            letting_go.join().unwrap();
        }
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn the_file_saved_to_cut_short_or_holding_a_job_file_had_from_nowhere_damaged_may_hold_it_still_whatever_its_own_files() {
        let root = temp("own-lost");
        let target = root.join("w.meno");
        let job = b"SCF Done made-up\n".repeat(2_000);
        let sha_j = hex(&Sha256::digest(&job));
        let lost = [sha_j.clone()];
        // (no file of its own asked for: only a step's job file had from nowhere)
        let look = || kept_where(&target, Some(&target), &[], &[], &lost, None, false, |_| true);
        // (a whole workspace without it: nothing of it there)
        holding(&target, &[]);
        assert_eq!(look(), KeptWhere { found: vec![], holds: false, shut: false, named: vec![] });
        // (the same file cut short from outside: it no longer reads as a workspace, and may hold it still)
        holding(&target, &[(&sha_j, &job)]);
        let whole = fs::read(&target).unwrap();
        fs::write(&target, &whole[..whole.len() / 2]).unwrap();
        assert!(look().holds);
        // (whole, with an entry by its name that is not it: damaged there)
        holding(&target, &[(&sha_j, b"another")]);
        assert!(look().holds);
        // (asked of no job file: as before)
        assert!(!kept_where(&target, Some(&target), &[], &[], &[], None, false, |_| true).holds);
        fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn save_as_takes_a_kept_file_from_the_copy_beside_the_file_an_old_link_reaches_and_from_no_other_copy() {
        let root = temp("own-link");
        let real_dir = root.join("real");
        fs::create_dir_all(&real_dir).unwrap();
        let real = real_dir.join("r.meno");
        let link = root.join("old.meno");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        let bytes = vec![5u8; 4_000];
        let sha = hex(&Sha256::digest(&bytes));
        // (the real file replaced by an unrelated one; the only copy in the copy kept beside it)
        holding(&real, &[]);
        holding(&real_dir.join("r.meno.bak"), &[(&sha, &bytes)]);
        let new = root.join("new.meno");
        // (the page may read the link it opened and the new file Save As named: not the real folder)
        let readable = |p: &Path| p == link || p == new;
        let w = kept_where(&new, Some(&link), std::slice::from_ref(&link), &[asked_kept(&sha, None)], &[], None, false, readable);
        let f = w.found[0].clone().unwrap();
        let (from, via) = (PathBuf::from(f.from.unwrap()), f.via.map(PathBuf::from));
        assert_eq!(from, real_dir.join("r.meno.bak"));
        assert_eq!(via.as_deref(), Some(link.as_path()));
        // (what the lookup named, the write takes: by the place it was named by - and no other copy)
        assert!(may_take_from(&from, via.as_deref(), Some(&new), readable));
        assert!(!may_take_from(&from, None, Some(&new), readable));
        assert!(!may_take_from(&from, Some(&new), Some(&new), readable));
        assert!(!may_take_from(&real_dir.join("other.meno.bak"), via.as_deref(), Some(&new), readable));
        // (the job files' lookup names it the same way)
        let job = found_where(&new, &[asked(&sha, bytes.len(), &[&link])], &[], false, readable).remove(0).unwrap();
        assert_eq!(job.via.map(PathBuf::from).as_deref(), Some(link.as_path()));
        // (and the save written takes it whole)
        let appended = vec![Appended { from: Some(from.clone()), via: via.clone(), ..kept(&sha, "image/png") }];
        let out = append_job_files(Cursor::new(base_zip("{}")), &[], &appended).unwrap().into_inner();
        let mut back = Vec::new();
        zip::ZipArchive::new(Cursor::new(out)).unwrap().by_name(&format!("files/{sha}")).unwrap().read_to_end(&mut back).unwrap();
        assert_eq!(back, bytes);
        fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_save_through_a_link_takes_a_kept_file_from_a_numbered_copy_beside_a_real_file_of_any_name() {
        let root = temp("own-link-any-name");
        let real_dir = root.join("real");
        fs::create_dir_all(&real_dir).unwrap();
        // (the real file's name does not end in .meno)
        let real = real_dir.join("notes.zip");
        let link = root.join("w.meno");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        let bytes = vec![7u8; 3_000];
        let sha = hex(&Sha256::digest(&bytes));
        // (the only copy in a numbered copy a save kept beside the real file)
        holding(&real, &[]);
        holding(&real_dir.join("notes.zip.2.bak"), &[(&sha, &bytes)]);
        let readable = |p: &Path| p == link;
        let w = kept_where(&link, Some(&link), std::slice::from_ref(&link), &[asked_kept(&sha, None)], &[], None, false, readable);
        let f = w.found[0].clone().unwrap();
        let (from, via) = (PathBuf::from(f.from.unwrap()), f.via.map(PathBuf::from));
        assert_eq!(from, real_dir.join("notes.zip.2.bak"));
        // (what the lookup named, the write takes)
        assert!(may_take_from(&from, via.as_deref(), Some(&link), readable));
        // (and a copy beside some other file, not)
        assert!(!may_take_from(&real_dir.join("other.zip.2.bak"), via.as_deref(), Some(&link), readable));
        // (the job files' lookup names only what the write takes, too)
        let job = found_where(&link, &[asked(&sha, bytes.len(), &[&link])], &[], false, readable).remove(0).unwrap();
        assert!(may_take_from(Path::new(&job.from.unwrap()), job.via.as_deref().map(Path::new), Some(&link), readable));
        // (and the save written holds it whole)
        let appended = vec![Appended { from: Some(from.clone()), via: via.clone(), ..kept(&sha, "image/png") }];
        let out = append_job_files(Cursor::new(base_zip("{}")), &[], &appended).unwrap().into_inner();
        let mut back = Vec::new();
        zip::ZipArchive::new(Cursor::new(out)).unwrap().by_name(&format!("files/{sha}")).unwrap().read_to_end(&mut back).unwrap();
        assert_eq!(back, bytes);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn every_copy_the_lookup_names_maps_back_to_its_file_whatever_its_name() {
        let dir = Path::new("/d");
        for name in ["a.meno", "notes.zip", "plain", "x.1", "v.2.meno"] {
            let place = dir.join(name);
            for n in 0..MOST_COPIES {
                let copy = dir.join(if n == 0 { format!("{name}.bak") } else { format!("{name}.{n}.bak") });
                assert!(copy_of(&copy).contains(&place), "{} is not taken as a copy of {}", copy.display(), place.display());
            }
        }
        // (not a copy of anything)
        assert!(copy_of(&dir.join("a.meno")).is_empty());
        assert!(copy_of(&dir.join(".bak")).is_empty());
        assert_eq!(copy_of(&dir.join("a.meno.1000.bak")), [dir.join("a.meno.1000")]);
    }

    #[test]
    fn a_file_only_a_late_copy_beside_has_is_found_however_many_there_are_and_some_taken_away() {
        let root = temp("many-copies");
        let (job, own) = (b"SCF Done made-up\n".repeat(200), b"made-up output\n".repeat(50));
        let (sha_j, sha_o) = (hex(&Sha256::digest(&job)), hex(&Sha256::digest(&own)));
        let target = root.join("w.meno");
        let name = |n: usize| root.join(if n == 0 { "w.meno.bak".to_string() } else { format!("w.meno.{n}.bak") });
        // (by the names a save keeps them under, one after another - savefile.rs `kept_beside`: the job file only in the 41st, the own one only in the last)
        for n in 0..120 {
            holding(&target, &match n {
                40 => vec![(sha_j.as_str(), job.as_slice())],
                119 => vec![(sha_o.as_str(), own.as_slice())],
                _ => vec![],
            });
            fs::rename(&target, name(n)).unwrap();
        }
        holding(&target, &[]);
        let found = || {
            let j = found_where(&target, &[asked(&sha_j, job.len(), &[&target]), asked(&sha_j, job.len(), &[])], &[], true, |_| true);
            assert_eq!(j[0], j[1]);
            let o = kept_where(&target, Some(&target), &[], &[asked_kept(&sha_o, None)], &[], None, true, |_| true).found.remove(0);
            [j[0].as_ref().and_then(|f| f.from.clone()), o.and_then(|f| f.from)].map(|p| p.map(PathBuf::from))
        };
        assert_eq!(found(), [Some(name(40)), Some(name(119))]);
        assert_eq!(copies_beside(&target), (20..120).rev().map(name).collect::<Vec<_>>());
        // (what is found, a save may take)
        assert!(may_take_from(&name(119), Some(&target), Some(&target), |p| p == target));
        // (some of them taken away by the person: those after them still)
        for n in (0..15).chain(50..65) {
            fs::remove_file(name(n)).unwrap();
        }
        assert_eq!(found(), [Some(name(40)), Some(name(119))]);
        assert_eq!(copies_beside(&target).len(), 90);
        // (one after another of files each opened from a place of its own: each looked for in its own)
        let other = root.join("other.meno");
        holding(&other, &[(&sha_o, &own)]);
        let each = found_where(&target, &[asked(&sha_j, job.len(), &[&target]), asked(&sha_o, own.len(), &[&other]), asked(&sha_j, job.len(), &[&target])], &[], true, |_| true);
        assert_eq!(each.iter().map(|f| f.as_ref().and_then(|f| f.from.clone()).map(PathBuf::from)).collect::<Vec<_>>(), [Some(name(40)), Some(other), Some(name(40))]);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_workspace_whose_own_page_cannot_be_read_is_taken_to_hold_what_is_found_nowhere_of_no_job_too() {
        let root = temp("page-unread");
        let target = root.join("w.meno");
        let sha = "a".repeat(64);
        let holds = |asked: &[AskedKept], lost: &[String]| kept_where(&target, Some(&target), &[], asked, lost, None, false, |_| true).holds;
        // (its workspace.json there, and not reading whole: bytes of it changed on the disk)
        holding(&target, &[]);
        assert!(!holds(&[asked_kept(&sha, None)], &[]));
        let mut bytes = fs::read(&target).unwrap();
        let at = bytes.windows(14).position(|w| w == b"workspace.json").unwrap() + 14;
        bytes[at] ^= 1;
        fs::write(&target, &bytes).unwrap();
        assert!(holds(&[asked_kept(&sha, None)], &[]));
        assert!(holds(&[], std::slice::from_ref(&sha)));
        // (nothing found nowhere: nothing asked of it)
        assert!(!holds(&[], &[]));
        fs::remove_dir_all(root).unwrap();
    }
}
