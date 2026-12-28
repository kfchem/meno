//! Files opened from outside Meno - a workspace file (.meno) double-clicked,
//! one Meno reads (structures, PDFs, Markdown texts) opened with it from the system's Open With, or either
//! dropped on its icon (docs/FILE-IO.md, *Opening a workspace file from the
//! system*): on macOS the system tells the running Meno (`RunEvent::Opened`,
//! at its start as at any time after); on Windows each file comes as an
//! argument - to the Meno it starts, or, where Meno is running already, to
//! that one, the one started for it going again at once
//! (tauri-plugin-single-instance).
//!
//! Each is kept here until the page takes it (`opened_files`), so that one
//! opened as Meno starts - before the page is there to hear of it - is not
//! lost; the page is told there are some (`opened-files`) and takes them,
//! as Open opens a file - a workspace file in a tab, anything else into the
//! workspace in front - the page let read and write each, as Open's dialog
//! lets it a file picked there. Only workspace files and those of
//! `OPENED_WITH`: Meno is the app for .meno alone, and offered for these on
//! macOS (Info.plist), never their default; on Windows one opened with Meno
//! by the user's own choice comes the same way.

use std::path::Path;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_fs::FsExt;

/// The window the single-instance plugin makes to receive a second Meno's arguments, hidden.
/// The plugin makes it a top-level window of no size, layered and kept off the taskbar, and
/// sets it visible (its own note: so that it takes the messages sent to it). Being visible,
/// it is among the process's visible windows, where a program asking for the process's main
/// window may be given it for Meno's; hidden, it is not, and still receives them (a hidden
/// window is found by name, and takes `WM_COPYDATA`). Not made message-only: such a window is
/// not found by name, which is how a second Meno finds the first. Said once, and nothing
/// more, where it is not found (another plugin version may name it otherwise).
#[cfg(windows)]
pub fn hide_instance_window(identifier: &str) {
    use windows::core::PCWSTR;
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, ShowWindow, SW_HIDE};
    let wide = |s: String| -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() };
    let (class, title) = (wide(format!("{identifier}-sic")), wide(format!("{identifier}-siw")));
    // SAFETY: both names are NUL-ended and outlive the call; the window is this process's own.
    match unsafe { FindWindowW(PCWSTR(class.as_ptr()), PCWSTR(title.as_ptr())) } {
        Ok(hwnd) => {
            // SAFETY: as above.
            let _ = unsafe { ShowWindow(hwnd, SW_HIDE) };
        }
        Err(e) => eprintln!("the single-instance window was not found, and is left as it is: {e}"),
    }
}

/// What Meno is offered for in the system's Open With, beside its own .meno: the structure
/// files, PDFs and Markdown texts it reads - as Info.plist lists them, the two kept alike (a test holds them
/// so).
pub const OPENED_WITH: [&str; 10] = ["mol", "sdf", "rxn", "xyz", "pdb", "cube", "cub", "pdf", "md", "markdown"];

/// The files opened from outside and not yet taken by the page.
#[derive(Default)]
pub struct Opened(Mutex<Vec<String>>);

/// Whether `path` is a workspace file's: `.meno`, in any case, a file there.
pub(crate) fn is_workspace(path: &Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("meno")) && path.is_file()
}

/// Whether `path` is a file Meno takes from outside: a workspace file, or one of `OPENED_WITH`,
/// in any case, a file there.
pub(crate) fn is_opened(path: &Path) -> bool {
    path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("meno") || OPENED_WITH.iter().any(|x| e.eq_ignore_ascii_case(x))) && path.is_file()
}

/// The files Meno takes among a program's arguments: each a path to one - the
/// program's own path, and options, aside.
#[cfg(any(windows, test))]
pub fn opened_in<I: IntoIterator<Item = String>>(args: I) -> Vec<String> {
    args.into_iter()
        .skip(1)
        .filter(|a| !a.starts_with('-'))
        .map(std::path::PathBuf::from)
        .filter(|p| p.is_absolute() && is_opened(p))
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

/// The files Meno takes among what the system asks it to open (macOS): each
/// a file's URL.
#[cfg(any(target_os = "macos", test))]
pub fn opened_of(urls: &[tauri::Url]) -> Vec<String> {
    urls.iter()
        .filter_map(|u| u.to_file_path().ok())
        .filter(|p| is_opened(p))
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

/// Files to open: each by its one true path (truepath.rs), so that one
/// already open in a tab - however its path was written here - brings that
/// tab forward; the page let read and write each - as Open's dialog lets it
/// a file picked there - kept, and the page told. Gives the paths the page is given.
pub fn open(app: &AppHandle, paths: Vec<String>) -> Vec<String> {
    if paths.is_empty() {
        return paths;
    }
    let paths: Vec<String> = paths.iter().map(|p| crate::truepath::true_path_or_given(p)).collect();
    for p in &paths {
        if let Some(scope) = app.try_fs_scope() {
            let _ = scope.allow_file(p);
        }
        let _ = app.state::<tauri::scope::Scopes>().allow_file(p);
    }
    if let Ok(mut kept) = app.state::<Opened>().0.lock() {
        keep(&mut kept, &paths);
    }
    let _ = app.emit("opened-files", ());
    paths
}

/// `paths` kept for the page to take, each once: a page that stopped may have left some it never took.
fn keep(kept: &mut Vec<String>, paths: &[String]) {
    for p in paths {
        if !kept.contains(p) {
            kept.push(p.clone());
        }
    }
}

/// Meno's window brought forward, as a file is opened in it from outside.
#[cfg(windows)]
pub fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// The files opened from outside that the page has not taken yet: taken.
#[tauri::command]
pub fn opened_files(state: tauri::State<'_, Opened>) -> Vec<String> {
    state.0.lock().map(|mut kept| std::mem::take(&mut *kept)).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;

    fn scratch() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("meno-opened-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn takes_workspace_files_and_those_offered_for_among_a_program_s_arguments() {
        let dir = scratch();
        let file = |name: &str| {
            let p = dir.join(name);
            fs::write(&p, b"PK").unwrap();
            p.to_string_lossy().into_owned()
        };
        let (one, two, mol, pdf) = (file("a.meno"), file("B.MENO"), file("c.mol"), file("d.PDF"));
        let other = file("e.log");
        let missing = dir.join("gone.meno").to_string_lossy().into_owned();
        let args = ["Meno.exe".into(), one.clone(), "-Embedding".into(), mol.clone(), other, missing, "relative.meno".into(), two.clone(), pdf.clone()];
        assert_eq!(opened_in(args), vec![one, mol, two, pdf]);
        // (the program's own path is never taken, even where it is one)
        assert_eq!(opened_in([file("Meno.meno")]), Vec::<String>::new());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn takes_workspace_files_and_those_offered_for_the_system_asks_to_open() {
        let dir = scratch();
        let p = dir.join("w s.meno");
        fs::write(&p, b"PK").unwrap();
        let sdf = dir.join("x.sdf");
        fs::write(&sdf, b"x").unwrap();
        let out = dir.join("y.out");
        fs::write(&out, b"x").unwrap();
        let urls = [
            tauri::Url::from_file_path(&p).unwrap(),
            tauri::Url::parse("https://example.org/x.meno").unwrap(),
            tauri::Url::from_file_path(&sdf).unwrap(),
            tauri::Url::from_file_path(&out).unwrap(),
            tauri::Url::from_file_path(dir.join("gone.pdb")).unwrap(),
        ];
        assert_eq!(opened_of(&urls), vec![p.to_string_lossy().into_owned(), sdf.to_string_lossy().into_owned()]);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn keeps_a_path_the_page_has_not_taken_once() {
        let mut kept = vec!["/w/a.meno".to_string()];
        keep(&mut kept, &["/w/b.meno".into(), "/w/a.meno".into(), "/w/b.meno".into()]);
        assert_eq!(kept, ["/w/a.meno", "/w/b.meno"]);
    }

    #[test]
    fn takes_markdown_texts_in_any_case_and_no_other_text() {
        let dir = scratch();
        let made = |name: &str| {
            let p = dir.join(name);
            fs::write(&p, b"# x").unwrap();
            p
        };
        for name in ["a.md", "a.MD", "a.markdown"] {
            assert!(is_opened(&made(name)), "{name}");
        }
        for name in ["a.mdx", "a.txt"] {
            assert!(!is_opened(&made(name)), "{name}");
        }
        assert!(!is_opened(&dir.join("gone.md")), "a file that is not there");
        assert_eq!(crate::defaults::icon_of("markdown"), "md");
        let _ = fs::remove_dir_all(dir);
    }

    /// Info.plist's document types, as the extensions Meno takes: the two alike - and Meno the
    /// owner of .meno alone, an Alternate for all the rest.
    #[test]
    fn offers_itself_where_info_plist_says() {
        let plist = include_str!("../Info.plist");
        // (the strings of an array under `key` in a document type, in order)
        fn strings(t: &str, key: &str) -> Vec<String> {
            let Some(at) = t.find(&format!("<key>{key}</key>")) else { return vec![] };
            let rest = &t[at..];
            let array = &rest[..rest.find("</array>").unwrap_or(rest.len())];
            array.split("<string>").skip(1).filter_map(|s| s.split("</string>").next()).map(str::to_string).collect()
        }
        fn string(t: &str, key: &str) -> Option<String> {
            let at = t.find(&format!("<key>{key}</key>"))?;
            let rest = &t[at..];
            rest.split("<string>").nth(1)?.split("</string>").next().map(str::to_string)
        }
        let types = &plist[plist.find("<key>CFBundleDocumentTypes</key>").unwrap()..plist.find("<key>UTExportedTypeDeclarations</key>").unwrap()];
        let docs: Vec<&str> = types.split("<dict>").skip(1).collect();
        let mut owners = 0;
        let mut extensions: Vec<String> = Vec::new();
        let mut uti: Vec<String> = Vec::new();
        for d in &docs {
            let rank = string(d, "LSHandlerRank").expect("each document type ranks itself");
            let utis = strings(d, "LSItemContentTypes");
            if utis == ["dev.kfchem.meno.workspace"] {
                assert_eq!(rank, "Owner", "the workspace's own type");
                owners += 1;
                continue;
            }
            // (Markdown texts differ: the system has an app of its own for them by another route,
            // opening them as plain text, so no other app declares their type - and an Alternate
            // claim on it makes Meno the app that opens them, by itself. Ranked None, Meno is
            // never chosen for them unless the user chooses it in Settings.)
            let want_rank = if utis == ["net.daringfireball.markdown"] { "None" } else { "Alternate" };
            assert_eq!(rank, want_rank, "every type but the workspace's: {d}");
            extensions.extend(strings(d, "CFBundleTypeExtensions"));
            uti.extend(utis);
        }
        assert_eq!(owners, 1);
        // (PDF and Markdown texts are declared by the system's type, the rest by extension)
        let want: Vec<&str> = OPENED_WITH.iter().copied().filter(|e| !["pdf", "md", "markdown"].contains(e)).collect();
        assert_eq!(extensions, want, "Info.plist's extensions");
        assert_eq!(uti, ["com.adobe.pdf", "net.daringfireball.markdown"], "Info.plist's other types");
    }
}
