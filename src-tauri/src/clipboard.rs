//! The system clipboard, with the kinds of data a structure travels in -
//! Meno's own, a MOL file, plain text, and the pictures Office takes - under
//! the names each platform and the programs on it know them by. The
//! webview's own clipboard reaches plain text only.

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::borrow::Cow;

/// One kind of data, as the page names it: text, or bytes as base64.
#[derive(Deserialize, Serialize, Debug, Clone, PartialEq)]
pub struct ClipItem {
    pub flavor: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub base64: Option<String>,
}

/// What goes on the clipboard under one name.
#[derive(Debug, Clone, PartialEq)]
pub enum Payload<'a> {
    Text(&'a str),
    Bytes(Cow<'a, [u8]>),
}

/// Kinds that are bytes, not text: pictures, and an object Office holds.
fn is_binary(flavor: &str) -> bool {
    matches!(flavor, "gvml" | "png" | "jpeg" | "emf" | "dib" | "object")
}

/// The kinds a copy may put on the clipboard (`object` is only ever read).
const WRITTEN: [&str; 9] = ["meno", "mol", "rxn", "text", "html", "gvml", "emf", "png", "dib"];

/// The most bytes of HTML handed to the page: with more, it is as if the
/// clipboard held none, and what else it holds is read.
const MOST_HTML: usize = 4_000_000;

/// What the page's kinds are called on this platform, most preferred first.
/// A kind the platform has no name for is left out.
///
/// `gvml` is Office's own clip format: a zip whose picture Word and
/// PowerPoint keep byte for byte, on either system, and hand back when the
/// picture is copied - where a structure carried in it survives.
fn names(flavor: &str) -> &'static [&'static str] {
    #[cfg(target_os = "macos")]
    {
        match flavor {
            "meno" => &["dev.kfchem.meno.structure"],
            "mol" => &["chemical/x-mdl-molfile"],
            // a reaction, as an RXN file
            "rxn" => &["chemical/x-mdl-rxnfile"],
            "text" => &["public.utf8-plain-text"],
            "html" => &["public.html"],
            "gvml" => &["com.microsoft.Art--GVML-ClipFormat"],
            "png" => &["public.png"],
            // a photograph, as a browser may copy one (only ever read)
            "jpeg" => &["public.jpeg"],
            // an object copied in Word or PowerPoint for Mac: its storage, as
            // a compound file (read by the page: src/lib/binary/cfb.ts)
            "object" => &["com.microsoft.Embedded-Object"],
            _ => &[],
        }
    }
    #[cfg(target_os = "windows")]
    {
        match flavor {
            "meno" => &["Meno Structure"],
            // MDLCT is what the chemistry programs on Windows exchange
            "mol" => &["MDLCT", "chemical/x-mdl-molfile"],
            "rxn" => &["chemical/x-mdl-rxnfile"],
            "text" => &["CF_UNICODETEXT"],
            "html" => &["HTML Format"],
            "gvml" => &["Art::GVML ClipFormat"],
            "png" => &["PNG"],
            "jpeg" => &["JFIF"],
            "emf" => &["CF_ENHMETAFILE"],
            "dib" => &["CF_DIB"],
            _ => &[],
        }
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = flavor;
        &[]
    }
}

/// What a kind is read from on this platform, in order: the names it is
/// written under (`names`), then those it is only ever read from - a MOL
/// file under the type name "com.mdli.molfile", and a SMILES (the `smiles`
/// kind, never written) under "org.opensmiles.smiles". What Meno writes is
/// left as it was: only `names`.
fn read_names(flavor: &str) -> Vec<&'static str> {
    #[allow(unused_mut)]
    let mut out = names(flavor).to_vec();
    #[cfg(target_os = "macos")]
    out.extend_from_slice(match flavor {
        "mol" => &["com.mdli.molfile"][..],
        "smiles" => &["org.opensmiles.smiles"][..],
        _ => &[][..],
    });
    out
}

/// A MOL file as MDLCT has it: each line after a byte giving its length,
/// with no line ends. (Windows only; tested everywhere.)
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub fn to_mdlct(mol: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(mol.len() + 64);
    for line in mol.trim_end_matches(['\r', '\n']).split('\n') {
        let line = line.trim_end_matches('\r').as_bytes();
        let line = &line[..line.len().min(255)];
        out.push(line.len() as u8);
        out.extend_from_slice(line);
    }
    out
}

/// A MOL file out of MDLCT; None if the bytes do not read as it.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub fn from_mdlct(bytes: &[u8]) -> Option<String> {
    let mut lines = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let n = bytes[i] as usize;
        let line = bytes.get(i + 1..i + 1 + n)?;
        lines.push(String::from_utf8_lossy(line).into_owned());
        i += 1 + n;
    }
    let mol = lines.join("\n") + "\n";
    mol.contains("M  END").then_some(mol)
}

/// Text as Windows programs take it off the clipboard: each line ended
/// "\r\n", as Notepad and Office write it. (Windows only; tested everywhere.)
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub fn crlf(text: &str) -> String {
    text.replace("\r\n", "\n").replace('\n', "\r\n")
}

/// What stands before and after the HTML a copy gives, on Windows: the
/// smallest document round it, and the comments that say where it begins and
/// ends.
const HTML_BEFORE: &str = "<html>\r\n<body>\r\n<!--StartFragment-->";
const HTML_AFTER: &str = "<!--EndFragment-->\r\n</body>\r\n</html>";

/// HTML as Windows keeps it under "HTML Format" (Win32, *HTML Clipboard
/// Format*): a header of ASCII lines saying where the document and, in it,
/// the piece copied begin and end - counted in bytes of UTF-8 from the
/// header's own first -, then the document. (Windows only; tested everywhere.)
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub fn to_html_format(html: &str) -> Vec<u8> {
    // (each number as long as any other, so that the header is as long whatever it says)
    let header = |document: usize, end: usize, from: usize, to: usize| {
        format!("Version:0.9\r\nStartHTML:{document:010}\r\nEndHTML:{end:010}\r\nStartFragment:{from:010}\r\nEndFragment:{to:010}\r\n")
    };
    let document = header(0, 0, 0, 0).len();
    let from = document + HTML_BEFORE.len();
    let to = from + html.len();
    let end = to + HTML_AFTER.len();
    [&header(document, end, from, to), HTML_BEFORE, html, HTML_AFTER].concat().into_bytes()
}

/// The HTML out of "HTML Format": its document, or the piece copied where
/// the header says there is no document round it (-1). None where the header
/// is not as Windows describes it, or says what cannot be: an offset missing,
/// no number, inside the header, past the end, out of order, or inside a
/// letter. (Windows only; tested everywhere.)
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub fn from_html_format(bytes: &[u8]) -> Option<String> {
    const KEYS: [&[u8]; 4] = [b"StartHTML", b"EndHTML", b"StartFragment", b"EndFragment"];
    if !bytes.starts_with(b"Version:") {
        return None;
    }
    let mut said: [Option<i64>; 4] = [None; 4];
    // (where the header's lines end: at the first that begins a tag, or says nothing of anything)
    let mut header = 0;
    for line in bytes.split(|b| matches!(b, b'\r' | b'\n')) {
        if !line.is_empty() {
            let Some(colon) = line.iter().position(|&b| b == b':').filter(|_| line[0] != b'<') else { break };
            if let Some(k) = KEYS.iter().position(|&key| key == &line[..colon]) {
                let number = std::str::from_utf8(&line[colon + 1..]).ok()?.trim().parse().ok()?;
                said[k].get_or_insert(number);
            }
        }
        header += line.len() + 1;
    }
    let at = |k: usize| said[k].and_then(|n| usize::try_from(n).ok());
    let (from, to) = (at(2)?, at(3)?);
    let (document, end) = if said[0]? == -1 && said[1]? == -1 { (from, to) } else { (at(0)?, at(1)?) };
    if header > document || document > from || from > to || to > end {
        return None;
    }
    std::str::from_utf8(bytes.get(document..end)?).ok().map(str::to_string)
}

/// HTML as it is put on a Mac's clipboard: it says itself how its letters
/// are written. (Mac only; tested everywhere.)
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn html_saying_utf8(html: &str) -> String {
    format!("<meta charset=\"utf-8\">{html}")
}

/// HTML read off the clipboard, as text: UTF-8, or UTF-16 where its first
/// bytes say so. None where it is longer than is read (`MOST_HTML`), or is
/// written in neither.
fn html_text(bytes: &[u8]) -> Option<String> {
    if bytes.len() > MOST_HTML {
        return None;
    }
    let wide = |of: fn([u8; 2]) -> u16| {
        let units: Vec<u16> = bytes[2..].chunks_exact(2).map(|c| of([c[0], c[1]])).collect();
        String::from_utf16(&units).ok()
    };
    match bytes {
        [0xff, 0xfe, ..] => wide(u16::from_le_bytes),
        [0xfe, 0xff, ..] => wide(u16::from_be_bytes),
        _ => std::str::from_utf8(bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes)).ok().map(str::to_string),
    }
}

/// One kind of data a copy gives, as the page sent it: text, or bytes.
#[derive(Debug, PartialEq)]
pub struct Given<'a> {
    pub flavor: String,
    pub payload: Payload<'a>,
}

/// The kinds a copy gives, out of the one body the page sends them in: the
/// `items` header lists each kind in order as `flavor:t:length` (text, as
/// UTF-8) or `flavor:b:length` (bytes), and the body is their bytes one after
/// another. The bytes travel as they are, not spelled out in JSON: a picture
/// of a large molecule is megabytes, and spelling it out and reading it back
/// took longer than drawing it.
pub fn framed<'a>(items: &str, body: &'a [u8]) -> Result<Vec<Given<'a>>, String> {
    let mut given = Vec::new();
    let mut at = 0usize;
    for item in items.split(',').filter(|i| !i.is_empty()) {
        let mut parts = item.split(':');
        let (Some(flavor), Some(kind), Some(length), None) = (parts.next(), parts.next(), parts.next(), parts.next()) else {
            return Err(format!("a kind is not said as flavor:kind:length: {item}"));
        };
        let length: usize = length.parse().map_err(|_| format!("the length of {flavor} is no number"))?;
        let bytes = at.checked_add(length).and_then(|end| body.get(at..end)).ok_or_else(|| format!("{flavor} runs past what was sent"))?;
        at += length;
        let payload = match kind {
            "t" => Payload::Text(std::str::from_utf8(bytes).map_err(|_| format!("{flavor} is not UTF-8 text"))?),
            "b" => Payload::Bytes(Cow::Borrowed(bytes)),
            _ => return Err(format!("{flavor} is neither text nor bytes")),
        };
        given.push(Given { flavor: flavor.to_string(), payload });
    }
    if at != body.len() {
        return Err("more was sent than the kinds listed".into());
    }
    Ok(given)
}

/// Puts the kinds the page sends (`framed`) on the clipboard, in place of
/// whatever was there.
#[tauri::command]
pub fn clipboard_write(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let items = request.headers().get("items").and_then(|v| v.to_str().ok()).ok_or("the kinds to copy are not listed")?;
    let body: &[u8] = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes,
        _ => return Err("a copy is sent as its bytes".into()),
    };
    let given = framed(items, body)?;
    let mut entries: Vec<(&'static str, Payload)> = Vec::new();
    for item in &given {
        for name in names(&item.flavor) {
            entries.push((name, item.payload.clone()));
        }
    }
    entries.extend(bitmap(&given, names("dib")));
    #[cfg(target_os = "windows")]
    embed(&given, &mut entries);
    platform::write(&entries)
}

/// A bitmap of the copy's PNG under `names` - the names this platform gives
/// one, none on a Mac - where the page sent no bitmap of its own. The page
/// sends the PNG alone: a bitmap is the same picture, several times its
/// size, and is made here at no cost to the page. If it cannot be made, the
/// copy goes without it.
fn bitmap(given: &[Given], names: &'static [&'static str]) -> Vec<(&'static str, Payload<'static>)> {
    if names.is_empty() || given.iter().any(|i| i.flavor == "dib") {
        return Vec::new();
    }
    let Some(Payload::Bytes(png)) = given.iter().find(|i| i.flavor == "png").map(|i| &i.payload) else {
        return Vec::new();
    };
    match crate::dib::dib_of_png(png) {
        Ok(dib) => names.iter().map(|&name| (name, Payload::Bytes(Cow::Owned(dib.clone())))).collect(),
        Err(e) => {
            crate::logfile::logged!("{e}");
            Vec::new()
        }
    }
}

/// Whether `name` is a picture's, on either platform (`names`).
#[cfg_attr(not(any(target_os = "macos", target_os = "windows")), allow(dead_code))]
fn is_picture(name: &str) -> bool {
    ["gvml", "png", "emf", "dib"].iter().any(|flavor| names(flavor).contains(&name))
}

/// Puts each of `entries` on the clipboard with `put`, in order. A picture
/// it will not take - a large one, in a form that spells out each pixel - is
/// left out, and the others go on: any one of them is a picture to paste.
/// The copy fails where the structure itself is refused, or every picture.
#[cfg_attr(not(any(target_os = "macos", target_os = "windows")), allow(dead_code))]
fn put_each(entries: &[(&str, Payload)], mut put: impl FnMut(&str, &Payload) -> Result<(), String>) -> Result<(), String> {
    let mut refused = None;
    let mut pictures = 0;
    for (name, payload) in entries {
        match put(name, payload) {
            Ok(()) => pictures += usize::from(is_picture(name)),
            Err(e) if is_picture(name) => {
                crate::logfile::logged!("a picture is left off the clipboard: {e}");
                refused = Some(e);
            }
            Err(e) => return Err(e),
        }
    }
    match refused {
        Some(e) if pictures == 0 => Err(e),
        _ => Ok(()),
    }
}

/// An object for Office to embed, ahead of the pictures, made from the
/// record (the "embed" kind) and the EMF beside it - when Meno is registered
/// to serve one, as Office could do nothing with it otherwise. If it cannot
/// be made, the pictures go without it.
///
/// With the object, Office's clip format and the PNG are left out: Word
/// pastes a PNG, and PowerPoint the clip format, in preference to an object,
/// where a plain paste should give the object - as a copy between Word and
/// PowerPoint does, which carries neither. The EMF and the bitmap stay, for
/// Windows' other programs.
#[cfg(target_os = "windows")]
fn embed(items: &[Given], entries: &mut Vec<(&'static str, Payload)>) {
    let Some(record) = items.iter().find(|i| i.flavor == "embed").and_then(|i| match i.payload {
        Payload::Text(text) => Some(text),
        Payload::Bytes(_) => None,
    }) else {
        return;
    };
    let emf = entries.iter().find_map(|(name, payload)| match (*name, payload) {
        ("CF_ENHMETAFILE", Payload::Bytes(bytes)) => Some(bytes.to_vec()),
        _ => None,
    });
    let Some(emf) = emf.filter(|_| crate::ole::is_registered()) else {
        return;
    };
    match crate::ole::embed_source(record, &emf) {
        Ok(source) => {
            let at = entries.iter().position(|(n, _)| *n == "Art::GVML ClipFormat").unwrap_or(entries.len());
            let descriptor = crate::ole::object_descriptor(&emf);
            entries.splice(at..at, [("Embed Source", Payload::Bytes(Cow::Owned(source))), ("Object Descriptor", Payload::Bytes(Cow::Owned(descriptor)))]);
            entries.retain(|(name, _)| !matches!(*name, "Art::GVML ClipFormat" | "PNG"));
        }
        Err(e) => crate::logfile::logged!("{e}"),
    }
}

/// Meno's record out of an object Office has put on the clipboard - its own
/// copy of one it holds ("Embedded Object"), or Meno's ("Embed Source").
#[cfg(target_os = "windows")]
fn embedded_record() -> Result<Option<String>, String> {
    for name in ["Embedded Object", "Embed Source"] {
        if let Some(record) = platform::read(Board::Clipboard, name)?.and_then(|bytes| crate::ole::record_in_object(&bytes)) {
            return Ok(Some(record));
        }
    }
    Ok(None)
}

/// The kinds a copy on this platform may put on the clipboard, so that the
/// page makes no others: a Windows bitmap on a Mac, or an object for Office
/// where Meno serves none.
#[tauri::command]
pub fn clipboard_takes() -> Vec<String> {
    #[allow(unused_mut)]
    let mut takes: Vec<String> = WRITTEN.iter().filter(|f| !names(f).is_empty()).map(|f| f.to_string()).collect();
    #[cfg(target_os = "windows")]
    if crate::ole::is_registered() {
        takes.push("embed".into());
    }
    takes
}

/// A clipboard format's number, and what its bytes hold as Meno reads them
/// (text as UTF-8): the same for a drag's data as for the clipboard's.
#[cfg(target_os = "windows")]
pub(crate) use platform::{format as clip_format, held};

/// Where data is read from: the clipboard, or what is being dragged.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Board {
    Clipboard,
    Drag,
}

/// The files on the clipboard, copied in the Finder or Explorer, in order:
/// those that are files, not folders.
fn clipboard_files() -> Vec<std::path::PathBuf> {
    platform::files_on(Board::Clipboard).into_iter().filter(|p| p.is_file()).collect()
}

/// The workspace files the clipboard holds, or what was just dropped on the
/// page (`board`: "clipboard" or "drag") - copied or dragged in the Finder
/// or Explorer - opened as a workspace file opened from the system is
/// (opened.rs): the page let read and write each, so that saving it writes
/// it back, and told. How many there were. A drop on Windows names none:
/// Meno reads a dropped file there from its bytes.
#[tauri::command]
pub fn open_workspaces_from(app: tauri::AppHandle, board: String) -> usize {
    let board = if board == "drag" { Board::Drag } else { Board::Clipboard };
    let paths: Vec<String> = platform::files_on(board)
        .into_iter()
        .filter(|p| crate::opened::is_workspace(p))
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
    let n = paths.len();
    crate::opened::open(&app, paths);
    n
}

/// The names of the files on the clipboard - copied in the Finder or
/// Explorer - in order; none, where it holds none.
#[tauri::command]
pub fn clipboard_file_names() -> Vec<String> {
    clipboard_files()
        .iter()
        .map(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default())
        .collect()
}

/// The bytes of the `index`th file on the clipboard now, as
/// `clipboard_file_names` named it. Only a file the clipboard holds is read:
/// the page names no path.
#[tauri::command]
pub async fn clipboard_file(index: usize) -> Result<tauri::ipc::Response, String> {
    let files = clipboard_files();
    let path = files.get(index).ok_or("that file is no longer on the clipboard")?;
    let bytes = std::fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// The first of `flavors` the clipboard holds: its text, or its bytes as base64.
#[tauri::command]
pub fn clipboard_read(flavors: Vec<String>) -> Result<Option<ClipItem>, String> {
    read_from(Board::Clipboard, &flavors)
}

/// The first of `flavors` in what was just dropped on the page - a picture
/// or an object dragged out of Word or PowerPoint, say - as `clipboard_read`
/// reads the clipboard. On a Mac it is the drag pasteboard, which keeps what
/// was dragged after the drop; on Windows, what Meno's own window over the
/// page read of the drag (drop.rs) - files and text the webview reads.
#[tauri::command]
pub fn drag_read(flavors: Vec<String>) -> Result<Option<ClipItem>, String> {
    read_from(Board::Drag, &flavors)
}

fn read_from(board: Board, flavors: &[String]) -> Result<Option<ClipItem>, String> {
    for flavor in flavors {
        #[cfg(target_os = "windows")]
        if flavor == "embed" {
            let record = match board {
                Board::Clipboard => embedded_record()?,
                Board::Drag => crate::drop::dragged_record(),
            };
            if let Some(text) = record {
                return Ok(Some(ClipItem { flavor: flavor.clone(), text: Some(text), base64: None }));
            }
        }
        for name in read_names(flavor) {
            if let Some(bytes) = platform::read(board, name)? {
                let (text, base64) = if is_binary(flavor) {
                    (None, Some(STANDARD.encode(&bytes)))
                } else if flavor == "html" {
                    // (from anywhere, and of any size: only what reads is handed on)
                    let Some(html) = html_text(&bytes) else { continue };
                    (Some(html), None)
                } else {
                    (Some(String::from_utf8_lossy(&bytes).into_owned()), None)
                };
                return Ok(Some(ClipItem { flavor: flavor.clone(), text, base64 }));
            }
        }
    }
    Ok(None)
}

#[cfg(target_os = "macos")]
mod platform {
    use super::{Board, Payload};
    use objc2_app_kit::{NSPasteboard, NSPasteboardNameDrag};
    use objc2_foundation::{NSArray, NSData, NSString, NSURL};

    pub fn write(entries: &[(&str, Payload)]) -> Result<(), String> {
        let names: Vec<_> = entries.iter().map(|(n, _)| NSString::from_str(n)).collect();
        // SAFETY: the general pasteboard may be used from any thread, and
        // every object passed is a live one of the type asked for.
        unsafe {
            let pb = NSPasteboard::generalPasteboard();
            pb.clearContents();
            pb.declareTypes_owner(&NSArray::from_retained_slice(&names), None);
            super::put_each(entries, |name, payload| {
                let data = match payload {
                    Payload::Text(html) if name == "public.html" => NSData::with_bytes(super::html_saying_utf8(html).as_bytes()),
                    Payload::Text(text) => NSData::with_bytes(text.as_bytes()),
                    Payload::Bytes(bytes) => NSData::with_bytes(bytes),
                };
                if !pb.setData_forType(Some(&data), &NSString::from_str(name)) {
                    return Err(format!("the clipboard would not take {name}"));
                }
                Ok(())
            })
        }
    }

    /// The files on the clipboard, copied in the Finder, or on the drag
    /// pasteboard, dragged from it: each item's file URL - a file reference
    /// URL, as the Finder gives it, read as its path.
    pub fn files_on(board: Board) -> Vec<std::path::PathBuf> {
        // SAFETY: the drag pasteboard is a pasteboard like the general one, named by AppKit.
        let pb = match board {
            Board::Clipboard => NSPasteboard::generalPasteboard(),
            Board::Drag => unsafe { NSPasteboard::pasteboardWithName(NSPasteboardNameDrag) },
        };
        let Some(items) = pb.pasteboardItems() else { return Vec::new() };
        let kind = NSString::from_str("public.file-url");
        items
            .to_vec()
            .iter()
            .filter_map(|item| {
                let written = item.stringForType(&kind)?;
                let url = NSURL::URLWithString(&written)?;
                if !url.isFileURL() {
                    return None;
                }
                Some(std::path::PathBuf::from(url.path()?.to_string()))
            })
            .collect()
    }

    /// What is on the clipboard, or being dragged, under `name`, as it is there.
    pub fn read(board: Board, name: &str) -> Result<Option<Vec<u8>>, String> {
        // SAFETY: as for `write`; the drag pasteboard is a pasteboard like
        // the general one, named by AppKit.
        let data = unsafe {
            let pb = match board {
                Board::Clipboard => NSPasteboard::generalPasteboard(),
                Board::Drag => NSPasteboard::pasteboardWithName(NSPasteboardNameDrag),
            };
            pb.dataForType(&NSString::from_str(name))
        };
        Ok(data.map(|d| d.to_vec()))
    }
}

#[cfg(target_os = "windows")]
mod platform {
    use super::{crlf, from_html_format, from_mdlct, to_html_format, to_mdlct, Board, Payload};
    use std::ptr::null_mut;
    use windows_sys::Win32::Foundation::{GlobalFree, HANDLE};
    use windows_sys::Win32::Graphics::Gdi::{DeleteEnhMetaFile, SetEnhMetaFileBits};
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
        RegisterClipboardFormatW, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};
    use windows_sys::Win32::System::Ole::{CF_DIB, CF_ENHMETAFILE, CF_UNICODETEXT};

    /// The clipboard, open until this is dropped. Another program may hold
    /// it for a moment, so opening it is tried a few times.
    struct Open;
    impl Open {
        fn new() -> Result<Self, String> {
            for _ in 0..10 {
                // SAFETY: no window owns what is put on it.
                if unsafe { OpenClipboard(null_mut()) } != 0 {
                    return Ok(Open);
                }
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            Err("the clipboard is in use by another program".into())
        }
    }
    impl Drop for Open {
        fn drop(&mut self) {
            // SAFETY: opened by `new`.
            unsafe { CloseClipboard() };
        }
    }

    pub fn format(name: &str) -> u32 {
        match name {
            "CF_UNICODETEXT" => CF_UNICODETEXT as u32,
            "CF_ENHMETAFILE" => CF_ENHMETAFILE as u32,
            "CF_DIB" => CF_DIB as u32,
            _ => {
                let wide: Vec<u16> = name.encode_utf16().chain(Some(0)).collect();
                // SAFETY: a NUL-terminated wide string.
                unsafe { RegisterClipboardFormatW(wide.as_ptr()) }
            }
        }
    }

    /// The bytes a kind is kept in on the clipboard.
    fn stored(name: &str, payload: &Payload) -> Vec<u8> {
        match payload {
            Payload::Bytes(bytes) => bytes.to_vec(),
            Payload::Text(text) => match name {
                "CF_UNICODETEXT" => crlf(text).encode_utf16().chain(Some(0)).flat_map(u16::to_le_bytes).collect(),
                "MDLCT" => to_mdlct(text),
                "HTML Format" => to_html_format(text).into_iter().chain(Some(0)).collect(),
                _ => text.bytes().chain(Some(0)).collect(),
            },
        }
    }

    /// What a kind's bytes on the clipboard hold: text as UTF-8, pictures as they are.
    pub fn held(name: &str, bytes: &[u8]) -> Option<Vec<u8>> {
        match name {
            "CF_UNICODETEXT" => {
                let wide: Vec<u16> = bytes.as_chunks().0.iter().map(|&c| u16::from_le_bytes(c)).collect();
                let end = wide.iter().position(|&c| c == 0).unwrap_or(wide.len());
                Some(String::from_utf16_lossy(&wide[..end]).into_bytes())
            }
            "MDLCT" => from_mdlct(bytes).map(String::into_bytes),
            "HTML Format" => from_html_format(bytes).map(String::into_bytes),
            "Meno Structure" | "chemical/x-mdl-molfile" | "chemical/x-mdl-rxnfile" => {
                let end = bytes.iter().position(|&b| b == 0).unwrap_or(bytes.len());
                Some(bytes[..end].to_vec())
            }
            _ => Some(bytes.to_vec()),
        }
    }

    pub fn write(entries: &[(&str, Payload)]) -> Result<(), String> {
        // An object for Office goes through OLE's own clipboard (ole.rs),
        // which hands it over as the storage it is, as OLE servers do.
        if entries.iter().any(|(name, _)| *name == "Embed Source") {
            use crate::ole::ClipData;
            let items = entries
                .iter()
                .map(|(name, payload)| {
                    let data = stored(name, payload);
                    let data = match *name {
                        "CF_ENHMETAFILE" => ClipData::Emf(data),
                        "Embed Source" => ClipData::Storage(data),
                        _ => ClipData::Bytes(data),
                    };
                    (format(name) as u16, data)
                })
                .collect();
            return crate::ole::set_clipboard(items);
        }
        let _open = Open::new()?;
        // SAFETY: the clipboard is open; each block is allocated movable,
        // filled while locked, and the clipboard owns it once taken - as it
        // does an enhanced metafile's handle.
        unsafe {
            if EmptyClipboard() == 0 {
                return Err("the clipboard could not be emptied".into());
            }
            super::put_each(entries, |name, payload| {
                let data = stored(name, payload);
                if name == "CF_ENHMETAFILE" {
                    let emf = SetEnhMetaFileBits(data.len() as u32, data.as_ptr());
                    if emf.is_null() {
                        return Err("the picture is not an enhanced metafile Windows reads".into());
                    }
                    if SetClipboardData(format(name), emf as HANDLE).is_null() {
                        DeleteEnhMetaFile(emf);
                        return Err("the clipboard would not take the picture".into());
                    }
                    return Ok(());
                }
                let block = GlobalAlloc(GMEM_MOVEABLE, data.len().max(1));
                if block.is_null() {
                    return Err("out of memory for the clipboard".into());
                }
                let at = GlobalLock(block) as *mut u8;
                if at.is_null() {
                    GlobalFree(block);
                    return Err("out of memory for the clipboard".into());
                }
                std::ptr::copy_nonoverlapping(data.as_ptr(), at, data.len());
                GlobalUnlock(block);
                if SetClipboardData(format(name), block as HANDLE).is_null() {
                    GlobalFree(block);
                    return Err(format!("the clipboard would not take {name}"));
                }
                Ok(())
            })
        }
    }

    /// The files on the clipboard, copied in Explorer: its list of them
    /// (CF_HDROP), each by its path. Of a drop, none: Meno reads a file
    /// dropped there from its bytes.
    pub fn files_on(board: Board) -> Vec<std::path::PathBuf> {
        if board == Board::Drag {
            return Vec::new();
        }
        use std::os::windows::ffi::OsStringExt;
        use windows_sys::Win32::System::Ole::CF_HDROP;
        use windows_sys::Win32::UI::Shell::DragQueryFileW;
        // SAFETY: asking needs no open clipboard.
        if unsafe { IsClipboardFormatAvailable(CF_HDROP as u32) } == 0 {
            return Vec::new();
        }
        let Ok(_open) = Open::new() else { return Vec::new() };
        // SAFETY: the clipboard is open, and the list it hands out is read
        // only through DragQueryFileW, each name within the length it gives.
        unsafe {
            let list = GetClipboardData(CF_HDROP as u32);
            if list.is_null() {
                return Vec::new();
            }
            let count = DragQueryFileW(list, u32::MAX, null_mut(), 0);
            (0..count)
                .filter_map(|i| {
                    let len = DragQueryFileW(list, i, null_mut(), 0);
                    if len == 0 {
                        return None;
                    }
                    let mut name = vec![0u16; len as usize + 1];
                    let got = DragQueryFileW(list, i, name.as_mut_ptr(), len + 1);
                    name.truncate(got as usize);
                    Some(std::path::PathBuf::from(std::ffi::OsString::from_wide(&name)))
                })
                .collect()
        }
    }

    /// What is on the clipboard under `name`: text as UTF-8, pictures as they are.
    pub fn read(board: Board, name: &str) -> Result<Option<Vec<u8>>, String> {
        // (what a drag carried, as Meno's own window over the page read it:
        // WebView2 keeps it from the page and from Meno - drop.rs)
        if board == Board::Drag {
            return Ok(crate::drop::dragged(name));
        }
        // (Office hands an enhanced metafile back drawn afresh, without what
        // was carried in it: the picture is read out of its own clip format)
        if name == "CF_ENHMETAFILE" {
            return Ok(None);
        }
        let fmt = format(name);
        // SAFETY: asking needs no open clipboard.
        if unsafe { IsClipboardFormatAvailable(fmt) } == 0 {
            return Ok(None);
        }
        let _open = Open::new()?;
        // SAFETY: the clipboard is open, and the block it hands out is
        // read only while locked, within its size.
        unsafe {
            let block = GetClipboardData(fmt);
            if block.is_null() {
                return Ok(None);
            }
            let at = GlobalLock(block) as *const u8;
            if at.is_null() {
                return Ok(None);
            }
            let data = std::slice::from_raw_parts(at, GlobalSize(block)).to_vec();
            GlobalUnlock(block);
            Ok(held(name, &data))
        }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
mod platform {
    use super::{Board, Payload};
    pub fn write(_: &[(&str, Payload)]) -> Result<(), String> {
        Err("the clipboard is not reached on this platform".into())
    }
    pub fn read(_: Board, _: &str) -> Result<Option<Vec<u8>>, String> {
        Ok(None)
    }
    pub fn files_on(_: Board) -> Vec<std::path::PathBuf> {
        Vec::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mdlct_is_each_line_after_its_length() {
        let mol = "\n  Meno\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END\n";
        let ct = to_mdlct(mol);
        assert_eq!(&ct[..8], &[0, 6, b' ', b' ', b'M', b'e', b'n', b'o']);
        assert!(!ct.contains(&b'\n'));
        assert_eq!(from_mdlct(&ct).as_deref(), Some(mol));
        // not a MOL file
        assert_eq!(from_mdlct(&[3, b'a', b'b']), None);
        assert_eq!(from_mdlct(&to_mdlct("hello\n")), None);
    }

    #[test]
    fn text_for_windows_ends_its_lines_crlf() {
        assert_eq!(crlf("CCO\nc1ccccc1\n"), "CCO\r\nc1ccccc1\r\n");
        // (lines ended so already: not ended twice)
        assert_eq!(crlf("a\r\nb\n"), "a\r\nb\r\n");
        assert_eq!(crlf("CCO"), "CCO");
    }

    #[test]
    fn html_for_windows_has_a_header_that_counts_its_bytes() {
        let html = "<table><tr><td>25 \u{b0}C</td></tr></table>";
        let kept = to_html_format(html);
        let text = std::str::from_utf8(&kept).unwrap();
        // (counted by hand: lines of 13, 22, 20, 26 and 24 bytes; 36 before the piece; its 38 letters, one of them two bytes; 36 after it)
        assert!(text.starts_with("Version:0.9\r\nStartHTML:0000000105\r\nEndHTML:0000000216\r\nStartFragment:0000000141\r\nEndFragment:0000000180\r\n<html>"), "{text}");
        assert_eq!(kept.len(), 216);
        assert_eq!(&kept[141..180], html.as_bytes());
        // (read back: the document round it, whatever the clipboard's block has after it)
        let block = [&kept[..], b"\0\0rest"].concat();
        assert_eq!(from_html_format(&block).unwrap(), format!("{HTML_BEFORE}{html}{HTML_AFTER}"));
        assert_eq!(from_html_format(&to_html_format("")).unwrap(), format!("{HTML_BEFORE}{HTML_AFTER}"));
    }

    /// "HTML Format" with this header and this after it.
    fn html_format(header: &str, rest: &str) -> Option<String> {
        from_html_format(format!("{header}{rest}").as_bytes())
    }

    #[test]
    fn html_from_windows_is_read_by_its_header_as_it_may_be_written() {
        // (no document round the piece; lines ended with "\n" alone; zeros before a number, and none)
        let header = "Version:1.0\nStartHTML:-1\nEndHTML:-1\nStartFragment:71\nEndFragment:00080\n";
        assert_eq!(header.len(), 71);
        assert_eq!(html_format(header, "<b>\u{b1}</b>").as_deref(), Some("<b>\u{b1}</b>"));
        // (a line this does not know, a colon in it and in the document; and more after the document)
        let header = "Version:0.9\r\nStartHTML:112\r\nEndHTML:125\r\nStartFragment:115\r\nEndFragment:119\r\nSourceURL:https://example.org/a:b\r\n";
        assert_eq!(header.len(), 112);
        assert_eq!(html_format(header, "<p>a: b</p>\r\nmore").as_deref(), Some("<p>a: b</p>\r\n"));
    }

    #[test]
    fn an_html_header_that_lies_is_refused() {
        let said = |document: &str, end: &str, from: &str, to: &str| {
            let header = format!("Version:0.9\r\nStartHTML:{document}\r\nEndHTML:{end}\r\nStartFragment:{from}\r\nEndFragment:{to}\r\n");
            html_format(&header, "<p>\u{b0}</p>")
        };
        // (a header of 81 bytes, a document from 81 to 90, its piece from 84 to 86)
        assert_eq!(said("0081", "0090", "0084", "0086").as_deref(), Some("<p>\u{b0}</p>"));
        assert_eq!(said("0081", "0091", "0084", "0086"), None, "past the end");
        assert_eq!(said("0080", "0090", "0084", "0086"), None, "inside the header");
        assert_eq!(said("0000", "0090", "0084", "0086"), None, "the header itself");
        assert_eq!(said("0081", "0090", "0086", "0084"), None, "a piece that ends before it begins");
        assert_eq!(said("0087", "0090", "0084", "0086"), None, "a piece before its document");
        assert_eq!(said("0081", "0084", "0084", "0086"), None, "a piece past its document");
        assert_eq!(said("0081", "0090", "0084", "-001"), None, "a piece with no end");
        assert_eq!(said("-001", "0090", "0084", "0086"), None, "a document with an end and no start");
        assert_eq!(said("0081", "0090", "0x84", "0086"), None, "no number");
        assert_eq!(said("0081", "0090", "0084", ""), None, "nothing said");
        assert_eq!(said("-001", "-001", "0084", "0086").as_deref(), Some("\u{b0}"));
        assert_eq!(said("-001", "-001", "0084", "0085"), None, "inside a letter");
        assert_eq!(said("-001", "-001", "0084", "99999999999999999999"), None, "past any end");
        assert_eq!(said("-001", "-001", "0084", "9223372036854775807"), None, "past the end");
        // (an offset left out; no version; no header; nothing at all)
        assert_eq!(html_format("Version:0.9\r\nStartHTML:-1\r\nEndHTML:-1\r\nStartFragment:70\r\n", "<p>a</p>"), None);
        assert_eq!(html_format("StartHTML:-1\r\nEndHTML:-1\r\nStartFragment:63\r\nEndFragment:64\r\n", "<p>a</p>"), None);
        assert_eq!(html_format("Version:0.9", ""), None);
        assert_eq!(html_format("<table></table>", ""), None);
        assert_eq!(html_format("", ""), None);
        // (what is no UTF-8 is no HTML of this format)
        let mut bytes = to_html_format("ab");
        bytes[141] = 0xff;
        assert_eq!(from_html_format(&bytes), None);
    }

    #[test]
    fn html_is_read_as_it_is_written_and_no_longer_than_the_most() {
        assert_eq!(html_text("<p>\u{b0}</p>".as_bytes()).as_deref(), Some("<p>\u{b0}</p>"));
        assert_eq!(html_text(b"\xef\xbb\xbf<p>").as_deref(), Some("<p>"));
        assert_eq!(html_text(b"\xff\xfe<\0\xb0\0").as_deref(), Some("<\u{b0}"));
        assert_eq!(html_text(b"\xfe\xff\0<\0\xb0").as_deref(), Some("<\u{b0}"));
        // (in neither: none, rather than wrong letters)
        assert_eq!(html_text(b"25 \xb0C"), None);
        assert_eq!(html_text(&vec![b'a'; MOST_HTML]).map(|t| t.len()), Some(MOST_HTML));
        assert_eq!(html_text(&vec![b'a'; MOST_HTML + 1]), None);
        assert_eq!(html_saying_utf8("<table></table>"), "<meta charset=\"utf-8\"><table></table>");
    }

    /// The names of what `put_each` put, of `flavors` as this platform names
    /// them, where the clipboard refuses `refuses`; and what it gave.
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    fn put_but(flavors: &[&str], refuses: &[&str]) -> (Vec<String>, Result<(), String>) {
        let no: Vec<&str> = refuses.iter().flat_map(|f| names(f)).copied().collect();
        let entries: Vec<(&str, Payload)> = flavors.iter().flat_map(|f| names(f)).map(|n| (*n, Payload::Text("x"))).collect();
        let mut put = Vec::new();
        let done = put_each(&entries, |name, _| {
            if no.contains(&name) {
                return Err(format!("no {name}"));
            }
            put.push(name.to_string());
            Ok(())
        });
        (put, done)
    }

    #[cfg(any(target_os = "macos", target_os = "windows"))]
    #[test]
    fn a_picture_the_clipboard_refuses_leaves_the_others_on_it() {
        let all = ["meno", "mol", "gvml", "emf", "png", "dib"];
        let of = |flavors: &[&str]| flavors.iter().flat_map(|f| names(f)).map(|n| n.to_string()).collect::<Vec<_>>();
        assert_eq!(put_but(&all, &[]), (of(&all), Ok(())));
        // (the one refused left out, those after it still put)
        assert_eq!(put_but(&all, &["gvml"]), (of(&["meno", "mol", "emf", "png", "dib"]), Ok(())));
        assert_eq!(put_but(&all, &["emf", "dib"]), (of(&["meno", "mol", "gvml", "png"]), Ok(())));
        // (none taken: the copy has nothing to paste as a picture, and says so)
        assert!(put_but(&all, &["gvml", "emf", "png", "dib"]).1.is_err());
        // (the structure refused: the copy failed, whatever of its pictures could go)
        assert!(put_but(&all, &["meno"]).1.is_err());
        assert!(put_but(&all, &["mol"]).1.is_err());
        // (a copy of no picture: nothing missing)
        assert_eq!(put_but(&["meno", "mol"], &[]), (of(&["meno", "mol"]), Ok(())));
    }

    #[test]
    fn a_kind_has_its_platforms_names() {
        #[cfg(any(target_os = "macos", target_os = "windows"))]
        {
            for flavor in ["meno", "mol", "rxn", "text", "html", "gvml", "png", "jpeg"] {
                assert!(!names(flavor).is_empty(), "{flavor}");
            }
        }
        assert!(names("nonsense").is_empty());
        // (a photograph is read, binary, and never written)
        assert!(is_binary("jpeg"));
        assert!(!WRITTEN.contains(&"jpeg"));
    }

    #[test]
    fn a_mol_file_and_a_smiles_are_read_under_their_type_names_as_well_and_never_written_so() {
        #[cfg(target_os = "macos")]
        {
            assert_eq!(read_names("mol"), ["chemical/x-mdl-molfile", "com.mdli.molfile"]);
            assert_eq!(read_names("smiles"), ["org.opensmiles.smiles"]);
            // (written as before: the names a copy is put under are unchanged, and a SMILES is never written)
            assert_eq!(names("mol"), ["chemical/x-mdl-molfile"]);
            assert!(names("smiles").is_empty());
            assert!(!WRITTEN.contains(&"smiles"));
        }
        assert!(read_names("nonsense").is_empty());
        assert!(!is_binary("smiles"));
    }

    #[test]
    fn a_copy_names_only_the_kinds_this_platform_takes() {
        let takes = clipboard_takes();
        assert!(!takes.iter().any(|f| f == "object"), "an object is only read");
        #[cfg(target_os = "macos")]
        {
            assert_eq!(takes, ["meno", "mol", "rxn", "text", "html", "gvml", "png"]);
            assert_eq!(names("object"), ["com.microsoft.Embedded-Object"]);
        }
        #[cfg(target_os = "windows")]
        assert!(takes.iter().any(|f| f == "emf") && takes.iter().any(|f| f == "dib"));
    }

    #[test]
    fn a_copy_is_read_out_of_one_body_kind_by_kind() {
        let body = b"C1CC\x89PNG\x00\x01\xffh\xc3\xa9";
        let given = framed("mol:t:4,png:b:7,text:t:3", body).unwrap();
        assert_eq!(given.len(), 3);
        assert_eq!(given[0], Given { flavor: "mol".into(), payload: Payload::Text("C1CC") });
        assert_eq!(given[1].payload, Payload::Bytes(Cow::Borrowed(&body[4..11])));
        assert_eq!(given[2].payload, Payload::Text("h\u{e9}"));
        assert_eq!(framed("", b"").unwrap(), []);
        assert_eq!(framed("text:t:0", b"").unwrap()[0].payload, Payload::Text(""));
    }

    #[test]
    fn a_bitmap_is_made_from_the_png_where_the_platform_takes_one_and_the_page_sent_none() {
        let mut png = Vec::new();
        {
            let mut enc = png::Encoder::new(&mut png, 1, 1);
            enc.set_color(png::ColorType::Rgb);
            let mut w = enc.write_header().unwrap();
            w.write_image_data(&[10, 20, 30]).unwrap();
        }
        let given = |kinds: &[&str]| -> Vec<Given> {
            kinds.iter().map(|&k| Given { flavor: k.into(), payload: if k == "mol" { Payload::Text("x") } else { Payload::Bytes(Cow::Owned(png.clone())) } }).collect()
        };
        let made = bitmap(&given(&["mol", "png"]), &["CF_DIB"]);
        assert_eq!(made.len(), 1);
        assert_eq!(made[0].0, "CF_DIB");
        let Payload::Bytes(dib) = &made[0].1 else { panic!("a bitmap is bytes") };
        assert_eq!(dib.as_ref(), crate::dib::dib_of_png(&png).unwrap());
        // (none: no names for one, as on a Mac; one sent already; no PNG; a PNG that is none)
        assert!(bitmap(&given(&["png"]), &[]).is_empty());
        assert!(bitmap(&given(&["png", "dib"]), &["CF_DIB"]).is_empty());
        assert!(bitmap(&given(&["mol"]), &["CF_DIB"]).is_empty());
        assert!(bitmap(&[Given { flavor: "png".into(), payload: Payload::Bytes(Cow::Borrowed(b"no png")) }], &["CF_DIB"]).is_empty());
    }

    #[test]
    fn a_copy_whose_kinds_do_not_match_its_bytes_is_refused() {
        assert!(framed("png:b:9", b"short").is_err(), "runs past the body");
        assert!(framed("png:b:2", b"long").is_err(), "bytes left over");
        assert!(framed("png:x:4", b"\x89PNG").is_err(), "neither text nor bytes");
        assert!(framed("text:t:2", b"\xff\xfe").is_err(), "not UTF-8");
        assert!(framed("png:b", b"").is_err() && framed("png:b:4:9", b"\x89PNG").is_err(), "not flavor:kind:length");
        assert!(framed("png:b:-1", b"").is_err() && framed(&format!("png:b:{}", usize::MAX), b"x").is_err(), "no length");
    }

    #[test]
    fn pictures_read_travel_as_base64_and_text_as_text() {
        assert!(is_binary("gvml") && is_binary("png") && is_binary("emf") && is_binary("dib"));
        assert!(!is_binary("meno") && !is_binary("mol") && !is_binary("rxn") && !is_binary("text") && !is_binary("html"));
        let item: ClipItem = serde_json::from_str(r#"{"flavor":"png","base64":"iVBO"}"#).unwrap();
        assert_eq!(item.text, None);
        assert_eq!(serde_json::to_string(&ClipItem { flavor: "mol".into(), text: Some("x".into()), base64: None }).unwrap(), r#"{"flavor":"mol","text":"x"}"#);
    }
}
