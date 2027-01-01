//! PDFs (docs/PDF.md): PDFium, in a process of its own.
//!
//! A PDF a workspace holds is kept in Meno's cache, `pdf/<sha256>.pdf`,
//! known by its SHA-256 - written there once, when it is first held - and a
//! workspace's file keeps its bytes (`pdf_bytes`). Meno's executable
//! started as `--pdf <cache>` is the reader: it binds PDFium, opens a PDF
//! from the cache the first time it is asked about it, takes requests a
//! line of JSON each on its standard input, and answers on its standard
//! output, each answer a frame - its JSON, then its bytes: a part of a
//! page drawn, RGBA as a WebGL texture takes it, or that picture as a PNG.
//! Meno starts the reader the first time a PDF is wanted, and starts it
//! again if it has gone: a PDF that breaks PDFium breaks the reader alone.
use pdfium_render::prelude::*;
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tauri::Manager;
use zeroize::{Zeroize, Zeroizing};

pub const PDF_FLAG: &str = "--pdf";

/// The most a PDF held may come to, as a workspace's file holds any one file.
const MOST: u64 = 1024 * 1024 * 1024;

/// Where PDFium's library is: inside the app on a Mac, among Meno's
/// resources beside the program on Windows and Linux - or, built for
/// development, where the build fetched it (scripts/fetch-pdfium.mjs).
pub(crate) fn library_dir() -> PathBuf {
    let exe = std::env::current_exe().unwrap_or_default();
    let beside = exe.parent().map(|p| p.to_path_buf()).unwrap_or_default();
    let system = if cfg!(target_os = "macos") { "macos" } else if cfg!(windows) { "windows" } else { "linux" };
    let bundled = if cfg!(target_os = "macos") { beside.join("../Frameworks") } else { beside.join("pdfium").join(system) };
    for dir in [bundled, beside.clone()] {
        if dir.join(Pdfium::pdfium_platform_library_name()).exists() {
            return dir;
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("pdfium").join(system)
}

/// White, as paper is, on the last column and the last row of a part drawn
/// (`w` pixels wide, RGBA) where nothing was painted: a page rarely comes to
/// a whole number of pixels, and the picture is as large as holds all of it,
/// while PDFium paints it to the nearest whole number - a pixel short, of a
/// page that ends in the first half of its last one. Left as they were,
/// those pixels are black with nothing of it seen, and drawn as a dark line
/// at the page's foot or its right side.
fn paper_to_the_edge(rgba: &mut [u8], w: usize) {
    let white = |p: &mut [u8]| {
        if p[3] == 0 {
            p.fill(255);
        }
    };
    let last = rgba.len().saturating_sub(w * 4);
    rgba[last..].chunks_exact_mut(4).for_each(white);
    rgba.chunks_exact_mut(w * 4).for_each(|row| white(&mut row[(w - 1) * 4..]));
}

/// Whether a letter is set in a bold face: its font's weight 600 or more
/// (semibold and heavier), as the font says it - or, where it says none, or
/// may say it wrong (pdfium-render's note, of built-in fonts), its font's
/// name saying so, after a subset's six-letter tag ("ABCDEF+Arial-BoldMT",
/// "Helvetica-Bold", "MinionPro-Semibold").
fn set_bold(c: &PdfPageTextChar) -> bool {
    let heavy = match c.font_weight() {
        Some(PdfFontWeight::Weight600 | PdfFontWeight::Weight700Bold | PdfFontWeight::Weight800 | PdfFontWeight::Weight900) => true,
        Some(PdfFontWeight::Custom(w)) => (600..=1000).contains(&w),
        _ => false,
    };
    heavy || bold_named(&c.font_name())
}

/// Whether a font's name says it is bold: Bold, Semibold, Demibold, Black, Heavy - in any case, after its subset's tag and before
/// a suffix a PDF's maker may add after a "+" ("ABCDEF+Arial-Bold+22"); a Blackletter face (an Old English one, its name a style,
/// not a weight) none. Or its style, after the family's hyphen or comma, says so as type foundries shorten it in a font's name:
/// Bd, Smbd, Blk, Hv, each a part of the style begun by a capital or a hyphen ("SerifPro-Smbd", "SerifPro-SmbdItalic",
/// "SansStd-BdCn", "SerifPro-Smbd-Identity-H") - a Md (medium) none.
fn bold_named(name: &str) -> bool {
    // (the face: the first part between "+" signs that is no subset's tag, six capitals)
    let face = name.split('+').find(|s| !(s.len() == 6 && s.bytes().all(|b| b.is_ascii_uppercase()))).unwrap_or("");
    if ["bold", "black", "heavy"].iter().any(|w| face.to_lowercase().replace("blackletter", "").contains(w)) {
        return true;
    }
    let Some((_, style)) = face.split_once(['-', ',']) else { return false };
    style.split(|c: char| !c.is_ascii_alphanumeric()).any(|piece| {
        let starts: Vec<usize> = piece.char_indices().filter(|&(i, c)| i == 0 || c.is_ascii_uppercase()).map(|(i, _)| i).chain([piece.len()]).collect();
        starts.windows(2).any(|w| matches!(piece[w[0]..w[1]].to_ascii_lowercase().as_str(), "bd" | "smbd" | "blk" | "hv"))
    })
}

/// Meno started as the PDF reader: that, and nothing else.
pub fn pdf_mode() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    if args.next()? != PDF_FLAG {
        return None;
    }
    Some(run_reader(&PathBuf::from(args.next()?)))
}

fn write_frame(out: &mut impl Write, head: &Value, bytes: &[u8]) -> std::io::Result<()> {
    let head = serde_json::to_vec(head).unwrap_or_default();
    out.write_all(&(head.len() as u32).to_le_bytes())?;
    out.write_all(&head)?;
    out.write_all(&(bytes.len() as u32).to_le_bytes())?;
    out.write_all(bytes)?;
    out.flush()
}

fn read_frame(r: &mut impl Read) -> std::io::Result<(Value, Vec<u8>)> {
    let mut n = [0u8; 4];
    r.read_exact(&mut n)?;
    let mut head = vec![0u8; u32::from_le_bytes(n) as usize];
    r.read_exact(&mut head)?;
    r.read_exact(&mut n)?;
    let mut bytes = vec![0u8; u32::from_le_bytes(n) as usize];
    r.read_exact(&mut bytes)?;
    Ok((serde_json::from_slice(&head).unwrap_or(Value::Null), bytes))
}

fn ms(t: Instant) -> f64 {
    t.elapsed().as_secs_f64() * 1000.0
}

/// Whether `sha` is a SHA-256 written out, as the cache names its PDFs by.
fn is_sha(sha: &str) -> bool {
    sha.len() == 64 && sha.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// A picture as a PNG: quick to make - a page is mostly white - and taken
/// apart by the window off its main thread.
fn png_of(rgba: &[u8], w: u32, h: u32) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(rgba.len() / 8);
    {
        let mut enc = png::Encoder::new(&mut out, w, h);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        enc.set_compression(png::Compression::Fast);
        enc.set_filter(png::FilterType::Sub);
        let mut writer = enc.write_header().map_err(|e| e.to_string())?;
        writer.write_image_data(rgba).map_err(|e| e.to_string())?;
    }
    Ok(out)
}

/// How finely a point on a page is found where it is drawn: an eighth of a point.
const ON_PAGE_SCALE: f32 = 8.0;

/// Where a point of a page's own space lies on the page as it is drawn, in
/// points from its top left - its box, and its turn, as PDFium draws them.
fn on_page(page: &PdfPage, x: f32, y: f32) -> Option<(f32, f32)> {
    let cfg = PdfRenderConfig::new().scale_page_by_factor(ON_PAGE_SCALE);
    let (dx, dy) = page.points_to_pixels(PdfPoints::new(x), PdfPoints::new(y), &cfg).ok()?;
    Some((dx as f32 / ON_PAGE_SCALE, dy as f32 / ON_PAGE_SCALE))
}

/// A page's own space as it is drawn, from its top left: found once, from
/// where three points of it lie, and taken for every point after.
fn page_space(page: &PdfPage) -> Option<impl Fn(f32, f32) -> (f32, f32)> {
    let (o, ax, ay) = (on_page(page, 0.0, 0.0)?, on_page(page, 1000.0, 0.0)?, on_page(page, 0.0, 1000.0)?);
    let m = [(ax.0 - o.0) / 1000.0, (ax.1 - o.1) / 1000.0, (ay.0 - o.0) / 1000.0, (ay.1 - o.1) / 1000.0];
    Some(move |x: f32, y: f32| (o.0 + m[0] * x + m[2] * y, o.1 + m[1] * x + m[3] * y))
}

/// A box of a page's own space - left, bottom, right, top - as it lies on the page as drawn: left, top, right, bottom from its top left.
fn drawn_box(at: &impl Fn(f32, f32) -> (f32, f32), r: &PdfRect) -> [f32; 4] {
    let (a, b) = (at(r.left().value, r.bottom().value), at(r.right().value, r.top().value));
    [a.0.min(b.0), a.1.min(b.1), a.0.max(b.0), a.1.max(b.1)]
}

/// A transform as a PDF writes one, `[a b c d e f]`: a point (x, y) goes to (ax + cy + e, bx + dy + f).
type Affine = [f32; 6];
const IDENTITY: Affine = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];

fn apply(m: &Affine, x: f32, y: f32) -> (f32, f32) {
    (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
}

/// `inner`, then `outer`.
fn then(i: &Affine, o: &Affine) -> Affine {
    [
        o[0] * i[0] + o[2] * i[1],
        o[1] * i[0] + o[3] * i[1],
        o[0] * i[2] + o[2] * i[3],
        o[1] * i[2] + o[3] * i[3],
        o[0] * i[4] + o[2] * i[5] + o[4],
        o[1] * i[4] + o[3] * i[5] + o[5],
    ]
}

fn affine_of(m: &PdfMatrix) -> Affine {
    [m.a(), m.b(), m.c(), m.d(), m.e(), m.f()]
}

/// The paths and pictures of a figure, each where it lies on the page as drawn (`figure`); and each picture's own size, in the pixels it
/// is stored with, where the PDF says (a picture is traced at its own resolution, never finer: docs/PDF.md, *A picture traced*).
struct Drawn {
    paths: Vec<Value>,
    pictures: Vec<[f32; 4]>,
    pixels: Vec<Option<[i32; 2]>>,
}

impl Drawn {
    /// A thing on the page, under the transforms of the forms it lies in; a form's own things, each in turn.
    fn take(&mut self, obj: &PdfPageObject, outer: Affine, at: &impl Fn(f32, f32) -> (f32, f32), within: &[f32; 4]) {
        let meets = |q: &[f32; 4]| q[0] <= within[2] && q[2] >= within[0] && q[1] <= within[3] && q[3] >= within[1];
        let Some(q) = drawn_bounds(obj, &outer, at) else { return };
        if !meets(&q) {
            return;
        }
        if let Some(form) = obj.as_x_object_form_object() {
            let inner = form.matrix().map(|m| affine_of(&m)).unwrap_or(IDENTITY);
            let m = then(&inner, &outer);
            for o in form.iter() {
                self.take(&o, m, at, within);
            }
        } else if let Some(path) = obj.as_path_object() {
            let m = then(&path.matrix().map(|m| affine_of(&m)).unwrap_or(IDENTITY), &outer);
            let to = |x: f32, y: f32| { let p = apply(&m, x, y); at(p.0, p.1) };
            let mut d = vec![];
            for s in path.segments().raw().iter() {
                let (x, y) = to(s.x().value, s.y().value);
                let op = match s.segment_type() {
                    PdfPathSegmentType::MoveTo => "M",
                    PdfPathSegmentType::LineTo => "L",
                    PdfPathSegmentType::BezierTo => "C",
                    _ => continue,
                };
                d.push(json!([op, x, y]));
                if s.is_close() {
                    d.push(json!(["Z"]));
                }
            }
            // (a stroke's width as the transforms make it: by how much they scale a length)
            let (o, u, v) = (to(0.0, 0.0), to(1.0, 0.0), to(0.0, 1.0));
            let k = (((u.0 - o.0) * (v.1 - o.1) - (u.1 - o.1) * (v.0 - o.0)).abs()).sqrt();
            let fill = path.fill_mode().map(|f| f != PdfPathFillMode::None).unwrap_or(false);
            let stroke = path.is_stroked().unwrap_or(false);
            let colour = |c: Result<PdfColor, PdfiumError>| c.ok().map(|c| format!("#{:02x}{:02x}{:02x}{:02x}", c.red(), c.green(), c.blue(), c.alpha()));
            // (a stroke drawn dashed: its dash pattern has a dash or a gap of some length - an arrow's dashed line)
            let dash = stroke && path.dash_array().map(|a| a.len() > 1 && a.iter().any(|v| v.value > 0.0)).unwrap_or(false);
            self.paths.push(json!({
                "fill": if fill { colour(path.fill_color()) } else { None },
                "stroke": if stroke { colour(path.stroke_color()) } else { None },
                "width": path.stroke_width().map(|w| w.value * k).unwrap_or(0.0),
                "d": d,
                "dash": dash,
            }));
        } else if let Some(image) = obj.as_image_object() {
            self.pictures.push(q);
            self.pixels.push(match (image.width(), image.height()) {
                (Ok(w), Ok(h)) if w > 0 && h > 0 => Some([w, h]),
                _ => None,
            });
        }
    }
}

/// Where a thing lies on the page as drawn, under the transforms of the forms it lies in: the box round its own box's corners.
fn drawn_bounds(obj: &PdfPageObject, outer: &Affine, at: &impl Fn(f32, f32) -> (f32, f32)) -> Option<[f32; 4]> {
    let r = obj.bounds().ok()?.to_rect();
    let corners = [(r.left().value, r.bottom().value), (r.right().value, r.top().value), (r.left().value, r.top().value), (r.right().value, r.bottom().value)];
    let drawn: Vec<(f32, f32)> = corners.iter().map(|&(x, y)| { let p = apply(outer, x, y); at(p.0, p.1) }).collect();
    Some([
        drawn.iter().map(|p| p.0).fold(f32::MAX, f32::min),
        drawn.iter().map(|p| p.1).fold(f32::MAX, f32::min),
        drawn.iter().map(|p| p.0).fold(f32::MIN, f32::max),
        drawn.iter().map(|p| p.1).fold(f32::MIN, f32::max),
    ])
}

/// A thing of a page listed (`objects`) - what it is, and its box - or, a form, each of its own things in turn, under its transforms.
fn things_of(obj: &PdfPageObject, outer: Affine, at: &impl Fn(f32, f32) -> (f32, f32), said: &impl Fn(&PdfPageTextObject) -> String, listed: &mut impl FnMut(u32, [f32; 4])) {
    if let Some(form) = obj.as_x_object_form_object() {
        let m = then(&form.matrix().map(|m| affine_of(&m)).unwrap_or(IDENTITY), &outer);
        for o in form.iter() {
            things_of(&o, m, at, said, listed);
        }
        return;
    }
    let kind: u32 = match obj.object_type() {
        PdfPageObjectType::Text if obj.as_text_object().map(|t| said(t).trim() == "+").unwrap_or(false) => 6,
        PdfPageObjectType::Text => 1,
        PdfPageObjectType::Path => 2,
        PdfPageObjectType::Image => 3,
        PdfPageObjectType::Shading => 4,
        _ => return,
    };
    if let Some(q) = drawn_bounds(obj, &outer, at) {
        listed(kind, q);
    }
}

/// A request answered: its JSON, and its bytes.
/// What a PDF locked with a password, opened without it or with a wrong one, is said to be.
const LOCKED: &str = "it is locked with a password";

/// The password asked of the reader for `sha` with a request, if it came with one (`attach_passwords`).
fn password_of<'a>(ask: &'a Value, sha: &str) -> Option<&'a str> {
    ask["passwords"][sha].as_str()
}

/// A PDF of the cache opened, with the password the request brings for it, if any.
fn open_pdf(pdfium: &'static Pdfium, cache: &Path, ask: &Value, sha: &str) -> Result<PdfDocument<'static>, String> {
    pdfium.load_pdf_from_file(&cache.join(format!("{sha}.pdf")), password_of(ask, sha)).map_err(unreadable)
}

/// Why PDFium could not open a PDF, in words: one locked with a password
/// said so plainly (it is asked for one, `pdf_unlock`), one locked another way, and one
/// damaged past mending - cut short, or no PDF at all. Anything else is said
/// plainly too, its error to the log, not to the person.
fn unreadable(e: PdfiumError) -> String {
    match e {
        PdfiumError::PdfiumLibraryInternalError(PdfiumInternalError::PasswordError) => LOCKED.into(),
        PdfiumError::PdfiumLibraryInternalError(PdfiumInternalError::SecurityError) => "it is locked in a way Meno cannot open".into(),
        PdfiumError::PdfiumLibraryInternalError(PdfiumInternalError::FormatError) => "it is damaged, or is not a PDF".into(),
        e => {
            eprintln!("a PDF not opened: {e:?}");
            "Meno could not open it".into()
        }
    }
}

/// What a PDF's author allows of printing: "full" - it may be printed in any quality - "low" - printed, but not in a quality
/// from which a faithful copy could be made - or "no" (ISO 32000-1, table 22, bits 3 and 12). A PDF with no security handler
/// allows all.
fn printing_of(high: bool, low: bool) -> &'static str {
    if high {
        "full"
    } else if low {
        "low"
    } else {
        "no"
    }
}

fn answer(docs: &mut HashMap<String, PdfDocument<'static>>, pdfium: &'static Pdfium, cache: &Path, ask: &Value) -> Result<(Value, Vec<u8>), String> {
    let t = Instant::now();
    let sha = ask["sha"].as_str().unwrap_or("").to_string();
    if !is_sha(&sha) {
        return Err("no such PDF".into());
    }
    // (a password tried is tried afresh, never answered by a PDF opened before it)
    if ask["op"] == "unlock" {
        docs.remove(&sha);
    }
    if !docs.contains_key(&sha) {
        let doc = open_pdf(pdfium, cache, ask, &sha)?;
        docs.insert(sha.clone(), doc);
    }
    let doc = &docs[&sha];
    match ask["op"].as_str().unwrap_or("") {
        "pages" | "unlock" => {
            let sizes: Vec<[f32; 2]> = doc.pages().iter().map(|p| [p.width().value, p.height().value]).collect();
            Ok((json!({"pages": sizes, "ms": ms(t)}), vec![]))
        }
        "printing" => {
            let permissions = doc.permissions();
            // (a handler whose permissions PDFium cannot read is taken as forbidding: never printed on a guess)
            let printing = printing_of(permissions.can_print_high_quality().unwrap_or(false), permissions.can_print_only_low_quality().unwrap_or(false));
            Ok((json!({"printing": printing, "ms": ms(t)}), vec![]))
        }
        "render" => {
            let page = doc.pages().get(ask["page"].as_i64().unwrap_or(0) as i32).map_err(|_| "no such page".to_string())?;
            let scale = ask["scale"].as_f64().unwrap_or(1.0).clamp(0.01, 64.0) as f32;
            let full = ((page.width().value * scale).ceil() as i64, (page.height().value * scale).ceil() as i64);
            let x = ask["x"].as_i64().unwrap_or(0).clamp(0, full.0 - 1);
            let y = ask["y"].as_i64().unwrap_or(0).clamp(0, full.1 - 1);
            let w = ask["w"].as_i64().unwrap_or(full.0).min(full.0 - x).clamp(1, 8192) as i32;
            let h = ask["h"].as_i64().unwrap_or(full.1).min(full.1 - y).clamp(1, 8192) as i32;
            let mut bm = PdfBitmap::empty(w, h, PdfBitmapFormat::BGRA).map_err(|e| e.to_string())?;
            // (the page placed by its top left in the bitmap, which PDFium takes on
            // the path that draws forms as well; white under it, as paper is)
            let cfg = PdfRenderConfig::new()
                .scale_page_by_factor(scale)
                .set_origin(-(x as i32), -(y as i32))
                .set_reverse_byte_order(true)
                .set_clear_color(PdfColor::WHITE)
                .render_annotations(true);
            page.render_into_bitmap_with_config(&mut bm, &cfg).map_err(|e| e.to_string())?;
            let mut rgba = bm.as_raw_bytes();
            paper_to_the_edge(&mut rgba, w as usize);
            let drawn_ms = ms(t);
            let packed = ask["packed"].as_bool().unwrap_or(false);
            let bytes = if packed { png_of(&rgba, w as u32, h as u32)? } else { rgba };
            Ok((json!({"w": w, "h": h, "packed": packed, "drawn_ms": drawn_ms, "ms": ms(t)}), bytes))
        }
        "links" => {
            let page = doc.pages().get(ask["page"].as_i64().unwrap_or(0) as i32).map_err(|_| "no such page".to_string())?;
            let mut links = vec![];
            for link in page.links().iter() {
                let Ok(r) = link.rect() else { continue };
                let (Some(a), Some(b)) = (on_page(&page, r.left().value, r.bottom().value), on_page(&page, r.right().value, r.top().value)) else {
                    continue;
                };
                let rect = [a.0.min(b.0), a.1.min(b.1), a.0.max(b.0), a.1.max(b.1)];
                let action = link.action();
                // (a place in the PDF - given by the link, or by its action - or a web page)
                let dest = link
                    .destination()
                    .or_else(|| action.as_ref().and_then(|a| a.as_local_destination_action()).and_then(|l| l.destination().ok()));
                if let Some(d) = dest {
                    let Ok(i) = d.page_index() else { continue };
                    let y = match d.view_settings() {
                        Ok(PdfDestinationViewSettings::SpecificCoordinatesAndZoom(_, Some(y), _))
                        | Ok(PdfDestinationViewSettings::FitPageHorizontallyToWindow(Some(y)))
                        | Ok(PdfDestinationViewSettings::FitBoundsHorizontallyToWindow(Some(y))) => Some(y.value),
                        Ok(PdfDestinationViewSettings::FitPageToRectangle(r)) => Some(r.top().value),
                        _ => None,
                    };
                    let y = y.and_then(|y| doc.pages().get(i).ok().and_then(|p| on_page(&p, 0.0, y))).map(|(_, y)| y);
                    links.push(json!({"rect": rect, "page": i, "y": y}));
                } else if let Some(uri) = action.as_ref().and_then(|a| a.as_uri_action()).and_then(|u| u.uri().ok()) {
                    links.push(json!({"rect": rect, "uri": uri}));
                }
            }
            Ok((json!({"links": links, "ms": ms(t)}), vec![]))
        }
        "text" => {
            let page = doc.pages().get(ask["page"].as_i64().unwrap_or(0) as i32).map_err(|_| "no such page".to_string())?;
            let text = page.text().map_err(|e| e.to_string())?;
            let at = page_space(&page).ok_or("the page could not be measured")?;
            let chars = text.chars();
            let mut bytes = Vec::with_capacity(chars.len() * 24);
            for c in chars.iter() {
                // (a letter PDFium put there itself - a space, a line's end - has no box of its own)
                let b = c
                    .loose_bounds()
                    .ok()
                    .filter(|r| !c.is_generated().unwrap_or(false) && (r.width().value > 0.0 || r.height().value > 0.0))
                    .map(|r| drawn_box(&at, &r))
                    .unwrap_or([0.0; 4]);
                bytes.extend_from_slice(&c.unicode_value().to_le_bytes());
                for v in b {
                    bytes.extend_from_slice(&v.to_le_bytes());
                }
                // (what it is set in: bold, bit 0 - none for a letter PDFium put there itself)
                let generated = c.is_generated().unwrap_or(false);
                bytes.extend_from_slice(&u32::from(!generated && set_bold(&c)).to_le_bytes());
            }
            Ok((json!({"n": bytes.len() / 24, "ms": ms(t)}), bytes))
        }
        // what the page is made of, each thing where it lies - 20 bytes each:
        // what it is (1 text, 2 a path, 3 a picture, 4 a shading, 6 text
        // that is a "+" alone, as a scheme sets one between its compounds),
        // and its box, as a letter's is (`text`). A form is opened: each of
        // its things is listed, where the form's transforms put it - a
        // journal sets a whole scheme, or a page's figures together, as one
        // form, and taken whole it was one figure of the page (5, a form,
        // is listed no more)
        "objects" => {
            let page = doc.pages().get(ask["page"].as_i64().unwrap_or(0) as i32).map_err(|_| "no such page".to_string())?;
            let at = page_space(&page).ok_or("the page could not be measured")?;
            let mut bytes = Vec::new();
            // (the page's text loaded once, for every object's words: an object's own `text()` loads it again each time - a page of a thousand words took seconds, the reader held up for all that while)
            let page_text = page.text().ok();
            let said = |t: &PdfPageTextObject| match &page_text {
                Some(p) => p.for_object(t),
                None => t.text(),
            };
            let mut listed = |kind: u32, q: [f32; 4]| {
                bytes.extend_from_slice(&kind.to_le_bytes());
                for v in q {
                    bytes.extend_from_slice(&v.to_le_bytes());
                }
            };
            for obj in page.objects().iter() {
                things_of(&obj, IDENTITY, &at, &said, &mut listed);
            }
            Ok((json!({"n": bytes.len() / 20, "ms": ms(t)}), bytes))
        }
        "figure" => {
            let page = doc.pages().get(ask["page"].as_i64().unwrap_or(0) as i32).map_err(|_| "no such page".to_string())?;
            let at = page_space(&page).ok_or("the page could not be measured")?;
            let b: Vec<f32> = ask["box"].as_array().map(|v| v.iter().filter_map(|x| x.as_f64()).map(|x| x as f32).collect()).unwrap_or_default();
            let within = if b.len() == 4 { [b[0], b[1], b[2], b[3]] } else { [f32::MIN, f32::MIN, f32::MAX, f32::MAX] };
            let mut drawn = Drawn { paths: vec![], pictures: vec![], pixels: vec![] };
            for obj in page.objects().iter() {
                drawn.take(&obj, IDENTITY, &at, &within);
            }
            let mut letters = vec![];
            let text = page.text().map_err(|e| e.to_string())?;
            for c in text.chars().iter() {
                if c.is_generated().unwrap_or(false) || matches!(c.render_mode(), Ok(PdfPageTextRenderMode::Invisible)) {
                    continue;
                }
                let Some(ch) = c.unicode_char().filter(|ch| !ch.is_whitespace()) else { continue };
                let Ok(r) = c.tight_bounds() else { continue };
                let bx = drawn_box(&at, &r);
                let (mx, my) = ((bx[0] + bx[2]) / 2.0, (bx[1] + bx[3]) / 2.0);
                if mx < within[0] || mx > within[2] || my < within[1] || my > within[3] {
                    continue;
                }
                let o = c.origin().ok().map(|(x, y)| at(x.value, y.value));
                // (and its loose box: from where it starts to where the next would, as tall as its typeface - how far apart letters are set, which their ink alone does not tell)
                let loose = c.loose_bounds().ok().map(|r| drawn_box(&at, &r));
                // (which way its line reads as the page is shown: its own turn on the page, and the page's - radians, y down, naught left to right)
                let dir = match (c.angle_radians(), c.origin()) {
                    (Ok(a), Ok((x, y))) => {
                        let (p, q) = (at(x.value, y.value), at(x.value + 10.0 * a.cos(), y.value + 10.0 * a.sin()));
                        Some((q.1 - p.1).atan2(q.0 - p.0))
                    }
                    _ => None,
                };
                letters.push(json!({"c": ch.to_string(), "box": bx, "loose": loose, "at": o.map(|o| [o.0, o.1]), "size": c.scaled_font_size().value, "font": c.font_name(), "dir": dir}));
            }
            Ok((json!({"paths": drawn.paths, "letters": letters, "pictures": drawn.pictures, "pixels": drawn.pixels, "ms": ms(t)}), vec![]))
        }
        "close" => {
            docs.remove(&sha);
            Ok((json!({}), vec![]))
        }
        other => Err(format!("unknown request {other}")),
    }
}

/// A new PDF made from pages of those held (pdfmake.rs): each opened first, as any asked about.
fn make(docs: &mut HashMap<String, PdfDocument<'static>>, pdfium: &'static Pdfium, cache: &Path, ask: &Value) -> Result<(Value, Vec<u8>), String> {
    let t = Instant::now();
    let plan: crate::pdfmake::Plan = serde_json::from_value(ask["plan"].clone()).map_err(|e| format!("not a plan for a PDF: {e}"))?;
    for take in &plan.pages {
        if !is_sha(&take.sha) {
            return Err("no such PDF".into());
        }
        if !docs.contains_key(&take.sha) {
            let doc = open_pdf(pdfium, cache, ask, &take.sha)?;
            docs.insert(take.sha.clone(), doc);
        }
    }
    let bytes = crate::pdfmake::make(pdfium, docs, &plan)?;
    Ok((json!({"ms": ms(t)}), bytes))
}

/// How many PDFs a reader keeps open: the ones last asked about - each open
/// one holds its pages, and every reader opens what it is asked to draw.
const OPEN_MOST: usize = 6;

/// `sha` noted as the PDF last asked about, and those asked about longest
/// ago closed, `most` kept open at most.
fn keep_open<V>(docs: &mut HashMap<String, V>, used: &mut std::collections::VecDeque<String>, sha: &str, most: usize) {
    used.retain(|s| s != sha);
    used.push_back(sha.to_string());
    while used.len() > most {
        if let Some(old) = used.pop_front() {
            docs.remove(&old);
        }
    }
    // (none open that is not noted: one closed by asking is forgotten too)
    docs.retain(|k, _| used.contains(k));
}

fn run_reader(cache: &Path) -> i32 {
    let started = Instant::now();
    let mut out = std::io::stdout().lock();
    let bindings = match Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) {
        Ok(b) => b,
        Err(e) => {
            let _ = write_frame(&mut out, &json!({"id": 0, "ok": false, "why": format!("The PDF reader could not be loaded: {e}")}), &[]);
            return 1;
        }
    };
    // (the documents opened borrow PDFium for as long as the reader runs)
    let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
    let _ = write_frame(&mut out, &json!({"id": 0, "ok": true, "bound_ms": ms(started)}), &[]);
    let mut docs: HashMap<String, PdfDocument<'static>> = HashMap::new();
    let mut used = std::collections::VecDeque::new();
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        let Ok(ask) = serde_json::from_str::<Value>(&line) else { continue };
        let id = ask["id"].as_u64().unwrap_or(0);
        let answered = if ask["op"] == "make" { make(&mut docs, pdfium, cache, &ask) } else { answer(&mut docs, pdfium, cache, &ask) };
        if let Some(sha) = ask["sha"].as_str().filter(|s| docs.contains_key(*s)) {
            keep_open(&mut docs, &mut used, sha, OPEN_MOST);
        }
        // (those a new PDF was made from: kept open as any other asked about)
        for take in ask["plan"]["pages"].as_array().into_iter().flatten() {
            if let Some(sha) = take["sha"].as_str().filter(|s| docs.contains_key(*s)) {
                keep_open(&mut docs, &mut used, sha, OPEN_MOST);
            }
        }
        let (head, bytes) = match answered {
            Ok((mut head, bytes)) => {
                head["id"] = json!(id);
                head["ok"] = json!(true);
                (head, bytes)
            }
            Err(why) => (json!({"id": id, "ok": false, "why": why}), vec![]),
        };
        if write_frame(&mut out, &head, &bytes).is_err() {
            break;
        }
    }
    0
}

type Waiting = Arc<Mutex<HashMap<u64, tokio::sync::oneshot::Sender<(Value, Vec<u8>)>>>>;

/// The reader, as Meno sees it: started when first wanted, asked, answered.
/// Its process and its input each behind a lock of its own, apart from
/// Meno's hold on the reader (`PdfState`): a write waiting for room in a
/// full pipe - a reader that has stopped reading - holds its input alone,
/// so that the reader can be stopped meanwhile, which ends the write.
struct Reader {
    child: Mutex<Child>,
    stdin: Mutex<ChildStdin>,
    waiting: Waiting,
    next: AtomicU64,
}

impl Drop for Reader {
    fn drop(&mut self) {
        if let Ok(child) = self.child.get_mut() {
            let _ = child.kill();
        }
    }
}

impl Reader {
    fn start(cache: &Path) -> Result<Reader, String> {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let mut command = Command::new(exe);
        command.arg(PDF_FLAG).arg(cache).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            // (no console window of its own)
            command.creation_flags(0x0800_0000);
        }
        let mut child = command.spawn().map_err(|e| format!("the PDF reader could not start: {e}"))?;
        let stdin = child.stdin.take().ok_or("the PDF reader takes no input")?;
        let mut stdout = BufReader::with_capacity(1 << 20, child.stdout.take().ok_or("the PDF reader gives no output")?);
        let (first, _) = read_frame(&mut stdout).map_err(|e| format!("the PDF reader said nothing: {e}"))?;
        if first["ok"] != json!(true) {
            let _ = child.kill();
            return Err(first["why"].as_str().unwrap_or("the PDF reader failed").to_string());
        }
        let waiting: Waiting = Arc::new(Mutex::new(HashMap::new()));
        let w = waiting.clone();
        std::thread::spawn(move || {
            while let Ok((head, bytes)) = read_frame(&mut stdout) {
                let id = head["id"].as_u64().unwrap_or(0);
                if let Some(tx) = w.lock().unwrap().remove(&id) {
                    let _ = tx.send((head, bytes));
                }
            }
            // (the reader is gone: whoever waits is told so)
            w.lock().unwrap().clear();
        });
        Ok(Reader { child: Mutex::new(child), stdin: Mutex::new(stdin), waiting, next: AtomicU64::new(1) })
    }

    /// Whether the reader has gone.
    fn gone(&self) -> bool {
        let mut child = self.child.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        matches!(child.try_wait(), Ok(Some(_)))
    }

    /// The reader stopped, and waited for.
    fn stop(&self) {
        let mut child = self.child.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let _ = child.kill();
        let _ = child.wait();
    }

    fn ask(&self, mut req: Value) -> Result<tokio::sync::oneshot::Receiver<(Value, Vec<u8>)>, String> {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        req["id"] = json!(id);
        let (tx, rx) = tokio::sync::oneshot::channel();
        self.waiting.lock().unwrap().insert(id, tx);
        let mut line = serde_json::to_vec(&req).map_err(|e| e.to_string())?;
        line.push(b'\n');
        let mut stdin = self.stdin.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let written = stdin.write_all(&line).and_then(|_| stdin.flush()).map_err(|e| format!("the PDF reader is gone: {e}"));
        // (a request may carry a password: wiped once written)
        line.zeroize();
        written?;
        Ok(rx)
    }
}

/// The readers Meno has started, if any - each held only while it is looked
/// at, started or let go, never while it is written to. The first is asked
/// everything; parts of pages are drawn by all of them in turn (`DRAWERS`),
/// each a process with its own PDFium - PDFium itself draws on one thread
/// at a time, so pages are drawn side by side only in readers of their own.
pub struct PdfState {
    readers: Mutex<Vec<Option<Arc<Reader>>>>,
    turn: AtomicU64,
    /// The passwords of the PDFs locked with one that were opened with it, by SHA-256, this session: in memory alone -
    /// never written to the disk, a log, a workspace's file, the settings or an event. The map's strings are wiped as they are let go, and the request line is wiped once written; the copies PDFium's loader, Tauri's argument and the reader's parsed request make while a request is under way are not.
    passwords: Mutex<HashMap<String, Zeroizing<String>>>,
}

impl Default for PdfState {
    fn default() -> Self {
        PdfState { readers: Mutex::new(vec![None; drawers()]), turn: AtomicU64::new(0), passwords: Mutex::new(HashMap::new()) }
    }
}

/// `req` with the password of each PDF it names - `sha`, or the PDFs of a `plan`'s pages - that was opened with one (`passwords`).
fn attach_passwords(passwords: &HashMap<String, Zeroizing<String>>, req: &mut Value) {
    let mut named: Vec<String> = req["sha"].as_str().map(String::from).into_iter().collect();
    named.extend(req["plan"]["pages"].as_array().into_iter().flatten().filter_map(|p| p["sha"].as_str().map(String::from)));
    for sha in named {
        // (one the request carries already, a password being tried, is the one it asks with)
        if req["passwords"][&sha].is_string() {
            continue;
        }
        if let Some(pw) = passwords.get(&sha) {
            req["passwords"][&sha] = json!(pw.as_str());
        }
    }
}

/// How many readers draw parts of pages: one fewer than the machine's cores, three at most - each holds what it has opened.
fn drawers() -> usize {
    std::thread::available_parallelism().map(|n| n.get().saturating_sub(1)).unwrap_or(1).clamp(1, 3)
}

pub(crate) fn cache_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("pdf");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// How long a request to the PDF reader may take: a heavy page drawn large, a figure read, at most.
const REPLY_MOST: std::time::Duration = std::time::Duration::from_secs(90);

async fn ask(app: &tauri::AppHandle, req: Value) -> Result<(Value, Vec<u8>), String> {
    ask_on(app, 0, req).await
}

/// A part of a page drawn by the next of the readers in turn - the first
/// left for all else asked (links, words, figures) where there are others
/// to draw, so that a hover is not kept waiting behind a page drawn large.
async fn ask_drawn(app: &tauri::AppHandle, req: Value) -> Result<(Value, Vec<u8>), String> {
    let state = app.state::<PdfState>();
    let n = state.readers.lock().unwrap_or_else(std::sync::PoisonError::into_inner).len().max(1);
    ask_on(app, drawing_slot(state.turn.fetch_add(1, Ordering::Relaxed) as usize, n), req).await
}

/// Which of `n` readers draws the `turn`th part asked for: the first alone, or the others in turn.
fn drawing_slot(turn: usize, n: usize) -> usize {
    if n > 1 { 1 + turn % (n - 1) } else { 0 }
}

/// `req` asked of reader `slot`: started the first time, and again where it has gone or has not answered in time.
async fn ask_on(app: &tauri::AppHandle, slot: usize, mut req: Value) -> Result<(Value, Vec<u8>), String> {
    attach_passwords(&app.state::<PdfState>().passwords.lock().unwrap_or_else(std::sync::PoisonError::into_inner), &mut req);
    // (started, and asked, off the commands' threads: a start waits for the
    // reader's first word, and a write for room in its pipe - held, they
    // held a command thread each, and every other PDF request with them)
    let held = app.clone();
    let asked = async move {
        let rx = tauri::async_runtime::spawn_blocking(move || -> Result<_, String> {
            let state = held.state::<PdfState>();
            let reader = {
                let mut guard = state.readers.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
                let at = slot.min(guard.len() - 1);
                // (started the first time, and again where it has gone)
                if guard[at].as_ref().is_none_or(|r| r.gone()) {
                    guard[at] = Some(Arc::new(Reader::start(&cache_dir(&held)?)?));
                }
                guard[at].as_ref().unwrap().clone()
            };
            // (written to with Meno's hold let go: a write waiting for room in a
            // full pipe holds the reader's input alone, and the reader can be
            // stopped meanwhile - which ends the write)
            reader.ask(req)
        })
        .await
        .map_err(|e| e.to_string())??;
        rx.await.map_err(|_| "the PDF reader stopped".to_string())
    };
    // (the write as well as the answer within the time: a reader that has
    // stopped reading leaves the write waiting, and only its stop ends it)
    let (head, bytes) = match tokio::time::timeout(REPLY_MOST, asked).await {
        Ok(reply) => reply?,
        Err(_) => {
            // (held on it past its time: stopped, so that the next request starts it afresh - what else waits is told it stopped)
            let held = app.clone();
            let _ = tauri::async_runtime::spawn_blocking(move || {
                let state = held.state::<PdfState>();
                let taken = {
                    let mut guard = state.readers.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
                    let at = slot.min(guard.len() - 1);
                    guard[at].take()
                };
                if let Some(reader) = taken {
                    reader.stop();
                }
            })
            .await;
            return Err("the PDF reader did not answer in time, and was started again".to_string());
        }
    };
    if head["ok"] != json!(true) {
        return Err(head["why"].as_str().unwrap_or("the PDF reader failed").to_string());
    }
    Ok((head, bytes))
}

/// A PDF held: what it is known by, its size, and each page's width and height, in points.
#[derive(Serialize, Debug)]
pub struct Held {
    sha256: String,
    size: u64,
    pages: Vec<[f32; 2]>,
    /// Locked with a password it has not been opened with: held, its pages not known (`pdf_unlock`).
    locked: bool,
}

/// Whether `bytes` begin as a PDF does (some carry a little before it).
fn looks_like_pdf(bytes: &[u8]) -> bool {
    bytes[..1024.min(bytes.len())].windows(5).any(|w| w == b"%PDF-")
}

/// `bytes` held: written to the cache under their SHA-256 (once), and asked of the reader.
async fn hold(app: &tauri::AppHandle, bytes: &[u8]) -> Result<Held, String> {
    if bytes.len() as u64 > MOST {
        return Err("it is too large".into());
    }
    if !looks_like_pdf(bytes) {
        return Err("it is not a PDF".into());
    }
    let sha = format!("{:x}", Sha256::digest(bytes));
    let path = cache_dir(app)?.join(format!("{sha}.pdf"));
    let fresh = std::fs::metadata(&path).map(|m| m.len()).ok() != Some(bytes.len() as u64);
    if fresh {
        // (written whole, then put in place: never read half written)
        let part = path.with_extension("part");
        std::fs::write(&part, bytes).map_err(|e| e.to_string())?;
        std::fs::rename(&part, &path).map_err(|e| e.to_string())?;
    }
    let held = held_from(ask(app, json!({"op": "pages", "sha": sha})).await.map(|(head, _)| head), &sha, bytes.len() as u64);
    // (one PDFium cannot open is not kept: taken in just now, it goes again)
    if held.is_err() && fresh {
        let _ = std::fs::remove_file(&path);
    }
    held
}

/// What a PDF taken in comes to, by what the reader said of it: its pages; or - locked with a password, which is asked for where
/// it lies (`pdf_unlock`) - held as it is, its pages not known (`locked`); or the reason it is refused.
fn held_from(asked: Result<Value, String>, sha: &str, size: u64) -> Result<Held, String> {
    match asked {
        Ok(head) => Ok(Held { sha256: sha.into(), size, pages: serde_json::from_value(head["pages"].clone()).unwrap_or_default(), locked: false }),
        Err(e) if e == LOCKED => Ok(Held { sha256: sha.into(), size, pages: vec![], locked: true }),
        Err(e) => Err(e),
    }
}

/// What a PDF opened with a password tried says, in words: of one it is locked with, that it is not its password.
fn not_its_password(why: String) -> String {
    if why == LOCKED { "That is not its password".into() } else { why }
}

/// A PDF locked with a password, opened with the one given: its pages, as any PDF held has them. Its password is kept, in memory, for
/// as long as Meno runs (`PdfState`); a wrong one is said so, and kept no more than any other word typed.
#[tauri::command]
pub async fn pdf_unlock(app: tauri::AppHandle, sha: String, password: String) -> Result<Held, String> {
    if !is_sha(&sha) {
        return Err("no such PDF".into());
    }
    let password = Zeroizing::new(password);
    let size = std::fs::metadata(cache_dir(&app)?.join(format!("{sha}.pdf"))).map_err(|_| "it is no longer held".to_string())?.len();
    let tried = json!({"op": "unlock", "sha": sha, "passwords": {&sha: password.as_str()}});
    let head = match ask(&app, tried).await {
        Ok((head, _)) => head,
        Err(e) => return Err(not_its_password(e)),
    };
    let pages: Vec<[f32; 2]> = serde_json::from_value(head["pages"].clone()).unwrap_or_default();
    app.state::<PdfState>().passwords.lock().unwrap_or_else(std::sync::PoisonError::into_inner).insert(sha.clone(), password);
    Ok(Held { sha256: sha, size, pages, locked: false })
}

/// A new PDF made from pages of PDFs held (pdfmake.rs `Plan`: which pages,
/// in order, how far each is turned, and how they are numbered), held as
/// one opened is - the PDFs it is made from as they were.
#[tauri::command]
pub async fn pdf_make(app: tauri::AppHandle, plan: Value) -> Result<Held, String> {
    let (_, bytes) = ask(&app, json!({"op": "make", "plan": plan})).await?;
    hold(&app, &bytes).await
}

/// A PDF on the disk, held.
#[tauri::command]
pub async fn pdf_hold_path(app: tauri::AppHandle, path: String) -> Result<Held, String> {
    let bytes = read_at_most(Path::new(&path), MOST)?;
    hold(&app, &bytes).await
}

/// A file's bytes, if it is no larger than `most`: too large said from its
/// size before anything is read, and never more than `most` and one byte
/// read, should it grow as it is read.
fn read_at_most(path: &Path, most: u64) -> Result<Vec<u8>, String> {
    let too_large = || "it is too large".to_string();
    if std::fs::metadata(path).map_err(|e| e.to_string())?.len() > most {
        return Err(too_large());
    }
    let mut bytes = Vec::new();
    std::fs::File::open(path)
        .and_then(|f| f.take(most + 1).read_to_end(&mut bytes))
        .map_err(|e| e.to_string())?;
    if bytes.len() as u64 > most {
        return Err(too_large());
    }
    Ok(bytes)
}

/// A PDF's bytes, sent as they are, held.
#[tauri::command]
pub async fn pdf_hold_bytes(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<Held, String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => hold(&app, bytes).await,
        _ => Err("a PDF is sent as its bytes".into()),
    }
}

/// A PDF held, as its bytes: what a workspace's file keeps.
#[tauri::command]
pub async fn pdf_bytes(app: tauri::AppHandle, sha: String) -> Result<tauri::ipc::Response, String> {
    if !is_sha(&sha) {
        return Err("no such PDF".into());
    }
    let bytes = std::fs::read(cache_dir(&app)?.join(format!("{sha}.pdf"))).map_err(|_| "it is no longer held".to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// A part of a page drawn at `scale` pixels a point: after 16 bytes - its
/// width and height (u32), how long it took (f32 ms) and whether it is a
/// PNG (u32: 1) - its pixels, RGBA, top row first, or its PNG.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn pdf_render(
    app: tauri::AppHandle,
    sha: String,
    page: u32,
    scale: f64,
    x: i64,
    y: i64,
    w: Option<i64>,
    h: Option<i64>,
    packed: bool,
) -> Result<tauri::ipc::Response, String> {
    let (head, bytes) = ask_drawn(&app, json!({"op": "render", "sha": sha, "page": page, "scale": scale, "x": x, "y": y, "w": w, "h": h, "packed": packed})).await?;
    let mut out = Vec::with_capacity(16 + bytes.len());
    out.extend_from_slice(&(head["w"].as_u64().unwrap_or(0) as u32).to_le_bytes());
    out.extend_from_slice(&(head["h"].as_u64().unwrap_or(0) as u32).to_le_bytes());
    out.extend_from_slice(&(head["ms"].as_f64().unwrap_or(0.0) as f32).to_le_bytes());
    out.extend_from_slice(&u32::from(head["packed"] == json!(true)).to_le_bytes());
    out.extend_from_slice(&bytes);
    Ok(tauri::ipc::Response::new(out))
}

/// What the PDF's author allows of printing it, as the PDF says (`printing_of`): "full", "low" or "no". Asked before it is printed,
/// and never worked around.
#[tauri::command]
pub async fn pdf_printing(app: tauri::AppHandle, sha: String) -> Result<String, String> {
    let (head, _) = ask(&app, json!({"op": "printing", "sha": sha})).await?;
    Ok(head["printing"].as_str().unwrap_or("no").to_string())
}

/// The system's own print dialog for the window that asked, over what the window shows. WebKit's `window.print()` shows
/// nothing in the app, so the pages the reader laid out for the printer (src/lib/pdf/print.ts) are printed by the window's
/// own print operation: macOS's print panel, the GTK print dialog, WebView2's print dialog.
///
/// With a `paper` - a print frame's, its width and height in points (docs/PRESENTING.md, *Print frames*) - the dialog opens
/// on that paper, standing or on its side as it is, with no margins: on macOS, where the print panel takes its paper from
/// the print operation and not from the page, the window's print operation is given a print info of its own, a copy of the
/// app's with that paper (the app's own, which a PDF's next print starts from, left as it was); elsewhere the paper is the
/// one the print document names (the page's CSS `@page` size), which WebView2's and GTK's dialogs take.
#[tauri::command]
pub async fn pdf_print_window(window: tauri::WebviewWindow, paper: Option<[f64; 2]>) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    if let Some([w, h]) = paper.filter(|[w, h]| w.is_finite() && h.is_finite() && *w > 0.0 && *h > 0.0) {
        // (with_webview runs it at once here, on the main thread, where a command is run)
        return window.with_webview(move |v| paper_print::on_paper(&v, w, h)).map_err(|e| e.to_string());
    }
    #[cfg(not(target_os = "macos"))]
    let _ = paper;
    window.print().map_err(|e| e.to_string())
}

/// A print frame's paper given to the macOS print panel (`pdf_print_window`).
#[cfg(target_os = "macos")]
mod paper_print {
    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::{msg_send, sel};
    use objc2_app_kit::{NSPaperOrientation, NSPrintInfo, NSPrintOperation, NSWindow};
    use objc2_foundation::{NSCopying, NSSize};

    /// The window's print operation, over what it shows, on a paper `w` by `h` points - on its side where it is wider than
    /// high - with no margins, in the system's print panel; nothing where the webview cannot print (before macOS 11).
    pub fn on_paper(v: &tauri::webview::PlatformWebview, w: f64, h: f64) {
        // SAFETY: on the main thread, where with_webview calls this; the WKWebView and its window are the webview's,
        // alive while it is.
        let (page, window) = unsafe { (&*(v.inner() as *const AnyObject), (v.ns_window() as *const NSWindow).as_ref()) };
        let Some(window) = window else { return };
        // SAFETY: respondsToSelector: is NSObject's, taking a selector and giving a BOOL.
        let can: bool = unsafe { msg_send![page, respondsToSelector: sel!(printOperationWithPrintInfo:)] };
        if !can {
            return;
        }
        let info: Retained<NSPrintInfo> = NSPrintInfo::sharedPrintInfo().copy();
        info.setOrientation(if w > h { NSPaperOrientation::Landscape } else { NSPaperOrientation::Portrait });
        info.setPaperSize(NSSize::new(w, h));
        info.setTopMargin(0.0);
        info.setRightMargin(0.0);
        info.setBottomMargin(0.0);
        info.setLeftMargin(0.0);
        // SAFETY: WKWebView's printOperationWithPrintInfo: (macOS 11, asked above) takes a print info and gives a print
        // operation, retained.
        let op: Retained<NSPrintOperation> = unsafe { msg_send![page, printOperationWithPrintInfo: &*info] };
        op.setCanSpawnSeparateThread(true);
        // SAFETY: the window is alive; no delegate, selector or context, as wry's own print gives none.
        unsafe { op.runOperationModalForWindow_delegate_didRunSelector_contextInfo(window, None, None, std::ptr::null_mut()) };
    }
}

/// The links on a page: where each lies, in points from the page's top
/// left, and where it goes - a page, and how far down it, in points; or a
/// web page, by its address.
#[tauri::command]
pub async fn pdf_links(app: tauri::AppHandle, sha: String, page: u32) -> Result<Value, String> {
    let (head, _) = ask(&app, json!({"op": "links", "sha": sha, "page": page})).await?;
    Ok(head["links"].clone())
}

/// A page's letters, as PDFium reads them: for each, 24 bytes - its
/// character (u32); its box (four f32s: left, top, right, bottom, in
/// points from the page's top left as it is drawn; all naught for one
/// PDFium put there itself, a space or a line's end); and how it is set
/// (u32: bit 0, bold - `set_bold`).
#[tauri::command]
pub async fn pdf_text(app: tauri::AppHandle, sha: String, page: u32) -> Result<tauri::ipc::Response, String> {
    let (_, bytes) = ask(&app, json!({"op": "text", "sha": sha, "page": page})).await?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// What a page is made of - its words, paths, pictures, shadings and forms - each where it lies: 20 bytes each (`objects`).
#[tauri::command]
pub async fn pdf_objects(app: tauri::AppHandle, sha: String, page: u32) -> Result<tauri::ipc::Response, String> {
    let (_, bytes) = ask(&app, json!({"op": "objects", "sha": sha, "page": page})).await?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// What a figure on a page is drawn with, within a box (points from its top
/// left): its paths, each its segments where they lie, filled or stroked
/// and how thick; its letters, each with its box, where its baseline
/// starts and its size; and its pictures' boxes (`figure`).
#[tauri::command]
pub async fn pdf_figure(app: tauri::AppHandle, sha: String, page: u32, r#box: [f32; 4]) -> Result<Value, String> {
    let (head, _) = ask(&app, json!({"op": "figure", "sha": sha, "page": page, "box": r#box})).await?;
    Ok(head)
}

/// A figure as `pdf_figure` gives it, as its JSON in bytes: for the figures read ahead in the background, which a worker unpacks - a figure holding thousands of paths is megabytes, and parsed on the thread the drawing runs on it would hold up a frame (`pdf_figure`'s answer is parsed there).
#[tauri::command]
pub async fn pdf_figure_raw(app: tauri::AppHandle, sha: String, page: u32, r#box: [f32; 4]) -> Result<tauri::ipc::Response, String> {
    let (head, _) = ask(&app, json!({"op": "figure", "sha": sha, "page": page, "box": r#box})).await?;
    Ok(tauri::ipc::Response::new(serde_json::to_vec(&head).map_err(|e| e.to_string())?))
}

#[cfg(test)]
mod tests {
    use super::*;

    // (the review of #318: a write waiting for room in the pipe of a reader
    // that had stopped reading held Meno's hold on the reader, which its stop
    // needed - PDFs were dead until Meno was started again)
    #[cfg(unix)]
    #[test]
    fn a_reader_that_stopped_reading_is_stopped_while_a_write_waits_on_it() {
        let mut child = Command::new("sleep").arg("30").stdin(Stdio::piped()).stdout(Stdio::null()).spawn().unwrap();
        let stdin = child.stdin.take().unwrap();
        let reader = Arc::new(Reader { child: Mutex::new(child), stdin: Mutex::new(stdin), waiting: Arc::new(Mutex::new(HashMap::new())), next: AtomicU64::new(1) });
        let (tx, rx) = std::sync::mpsc::channel();
        let asking = reader.clone();
        std::thread::spawn(move || {
            // (a megabyte a request: the pipe is full at the first, and the write waits)
            let big = json!({"op": "page", "pad": "x".repeat(1 << 20)});
            let ended = (0..8).map(|_| asking.ask(big.clone()).map(|_| ())).find(Result::is_err);
            let _ = tx.send(ended);
        });
        std::thread::sleep(std::time::Duration::from_millis(300));
        assert!(rx.try_recv().is_err(), "the write is waiting");
        // (stopped from beside it: the write holds the reader's input alone)
        let started = Instant::now();
        reader.stop();
        let ended = rx.recv_timeout(std::time::Duration::from_secs(10)).expect("the write ended once the reader was stopped");
        assert!(matches!(ended, Some(Err(_))));
        assert!(started.elapsed() < std::time::Duration::from_secs(5));
        assert!(reader.gone());
    }

    #[test]
    fn a_pdf_locked_with_a_password_is_said_to_be() {
        let locked = unreadable(PdfiumError::PdfiumLibraryInternalError(PdfiumInternalError::PasswordError));
        assert_eq!(locked, "it is locked with a password");
        let broken = unreadable(PdfiumError::PdfiumLibraryInternalError(PdfiumInternalError::FormatError));
        assert_eq!(broken, "it is damaged, or is not a PDF");
        // (no error's name for the person: a PDF cut short reads as damaged, anything else as not opened)
        let other = unreadable(PdfiumError::PdfiumLibraryInternalError(PdfiumInternalError::FileError));
        assert_eq!(other, "Meno could not open it");
    }

    #[test]
    fn printing_is_what_the_pdfs_author_allows() {
        assert_eq!(printing_of(true, false), "full");
        assert_eq!(printing_of(false, true), "low");
        assert_eq!(printing_of(false, false), "no");
        // (PDFium as the build fetched it: scripts/fetch-pdfium.mjs)
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-printing-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
        // (made up, by tests/fixtures/make_print_fixtures.py: encrypted with no password to open, each with its own permissions;
        //  and one that is not encrypted, which says nothing against printing)
        let held = [
            ("a", std::fs::read(fixtures.join("printing-allowed.pdf")).unwrap(), "full"),
            ("b", std::fs::read(fixtures.join("printing-low.pdf")).unwrap(), "low"),
            ("c", std::fs::read(fixtures.join("printing-forbidden.pdf")).unwrap(), "no"),
            ("d", linked_pdf(), "full"),
        ];
        let mut docs = HashMap::new();
        for (letter, bytes, want) in held {
            let sha = letter.repeat(64);
            std::fs::write(cache.join(format!("{sha}.pdf")), bytes).unwrap();
            let (head, _) = answer(&mut docs, pdfium, &cache, &json!({"op": "printing", "sha": sha})).unwrap();
            assert_eq!(head["printing"], json!(want), "{letter}");
        }
        // (each still opens and draws: the permissions are asked of a PDF that is read as any)
        let (pages, _) = answer(&mut docs, pdfium, &cache, &json!({"op": "pages", "sha": "c".repeat(64)})).unwrap();
        assert_eq!(pages["pages"], json!([[595.0, 842.0]]));
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_file_too_large_is_refused_before_it_is_read() {
        let dir = std::env::temp_dir().join(format!("meno-pdf-most-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("a.pdf");
        std::fs::write(&file, b"%PDF-1.7\n0123456789").unwrap();
        assert_eq!(read_at_most(&file, 64).unwrap(), b"%PDF-1.7\n0123456789");
        assert_eq!(read_at_most(&file, 8).unwrap_err(), "it is too large");
        assert!(read_at_most(&dir.join("none.pdf"), 64).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_pdf_is_known_by_its_start() {
        assert!(looks_like_pdf(b"%PDF-1.7\n..."));
        assert!(looks_like_pdf(b"\xef\xbb\xbf%PDF-1.4"));
        assert!(!looks_like_pdf(b"<html>"));
        assert!(!looks_like_pdf(b""));
    }

    #[test]
    fn only_a_sha256_names_a_held_pdf() {
        assert!(is_sha(&"a".repeat(64)));
        assert!(!is_sha(&"A".repeat(64)));
        assert!(!is_sha("../../etc/passwd"));
        assert!(!is_sha(&"a".repeat(63)));
    }

    /// A PDF of three pages, written here: on the first, a link to a place
    /// half way down the third, and one to a web page.
    fn linked_pdf() -> Vec<u8> {
        let contents = [
            "BT /F1 14 Tf 72 700 Td (To page three) Tj ET",
            "BT /F1 14 Tf 72 700 Td (Two) Tj ET 0 0 1 RG 2 w 100 300 200 150 re S",
            "BT /F1 14 Tf 72 700 Td (Three) Tj ET",
        ];
        let mut objs: Vec<(u32, String)> = vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R 11 0 R 12 0 R] /Count 3 >>".into()),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into()),
        ];
        for (i, c) in contents.iter().enumerate() {
            let annots = if i == 0 { " /Annots [30 0 R 31 0 R]" } else { "" };
            objs.push((10 + i as u32, format!("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents {} 0 R{annots} >>", 20 + i)));
            objs.push((20 + i as u32, format!("<< /Length {} >>\nstream\n{c}\nendstream", c.len())));
        }
        objs.push((30, "<< /Type /Annot /Subtype /Link /Rect [70 692 292 716] /Dest [12 0 R /XYZ 0 470 null] >>".into()));
        objs.push((31, "<< /Type /Annot /Subtype /Link /Rect [70 652 202 676] /A << /S /URI /URI (https://example.com/) >> >>".into()));
        pdf_of(objs)
    }

    /// A PDF of the objects given, numbered as they are, with its table of where each lies.
    fn pdf_of(mut objs: Vec<(u32, String)>) -> Vec<u8> {
        objs.sort_by_key(|o| o.0);
        let mut out = String::from("%PDF-1.7\n");
        let mut at = std::collections::BTreeMap::new();
        for (n, body) in &objs {
            at.insert(*n, out.len());
            out += &format!("{n} 0 obj\n{body}\nendobj\n");
        }
        let xref = out.len();
        let size = objs.last().unwrap().0 + 1;
        out += &format!("xref\n0 {size}\n0000000000 65535 f \n");
        for n in 1..size {
            out += &match at.get(&n) {
                Some(o) => format!("{o:010} 00000 n \n"),
                None => "0000000000 65535 f \n".to_string(),
            };
        }
        out += &format!("trailer\n<< /Size {size} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n");
        out.into_bytes()
    }

    #[test]
    fn a_fonts_name_says_bold_after_its_subsets_tag() {
        for name in ["Helvetica-Bold", "ABCDEF+Arial-BoldMT", "MinionPro-Semibold", "TimesNewRomanPS-BoldItalicMT", "Myriad-Black", "QWERTY+Gotham-Heavy"] {
            assert!(bold_named(name), "{name}");
        }
        for name in ["Helvetica", "ABCDEF+Arial-ItalicMT", "BOLDXY+Times-Roman", "Symbol", "", "UnifrakturBlackletter-Regular"] {
            assert!(!bold_named(name), "{name}");
        }
        // (its style shortened, as a font's name often has it: semibold, bold, black and heavy - and medium, light, a subhead's none)
        for name in ["ABCDEF+SerifPro-Smbd", "SerifPro-SmbdItalic", "SerifPro-SmbdSubhead", "SansStd-Bd", "QWERTY+SansStd-BdCn", "SansStd-BdIt", "SansStd-Blk", "SansStd-HvCn", "Sans,Bd", "ABCDEF+SerifPro-Smbd-Identity-H"] {
            assert!(bold_named(name), "{name}");
        }
        for name in ["SerifPro-Subhead", "SansStd-Md", "SansStd-Lt", "SansStd-Rg", "SansStd-It", "Hvar-Regular", "Bdx-Roman", "SerifPro", "SMBDXY+SerifPro-Regular", "SerifPro-Regular-Identity-H"] {
            assert!(!bold_named(name), "{name}");
        }
        // (a suffix a PDF's maker added after a "+": the style before it is read)
        for name in ["ABCDEF+SansStd-Bold+22", "ABCDEF+SerifPro-Smbd+20", "SansStd-Bd+01", "QWERTY+Sans-Black+fb"] {
            assert!(bold_named(name), "{name}");
        }
        for name in ["ABCDEF+SerifPro-Regular+fb", "ABCDEF+SerifPro-Md+20", "BOLDXY+Times-Roman+22", "SansStd-Regular+BOLDXY"] {
            assert!(!bold_named(name), "{name}");
        }
    }

    #[test]
    fn a_letter_set_bold_is_said_so() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-bold-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        // "see 12 here": "12" in Helvetica-Bold, the rest in Helvetica
        let c = "BT /F1 12 Tf 72 700 Td (see ) Tj /F2 12 Tf (12) Tj /F1 12 Tf ( here) Tj ET";
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into()),
            (4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>".into()),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{c}\nendstream", c.len())),
        ]);
        let sha = "d".repeat(64);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "text", "sha": sha, "page": 0})).unwrap();
        let n = head["n"].as_u64().unwrap() as usize;
        let code = |i: usize| char::from_u32(u32::from_le_bytes(bytes[i * 24..i * 24 + 4].try_into().unwrap())).unwrap();
        let bold = |i: usize| u32::from_le_bytes(bytes[i * 24 + 20..i * 24 + 24].try_into().unwrap()) & 1 == 1;
        let text: String = (0..n).map(code).collect();
        let bold_text: String = (0..n).filter(|&i| bold(i)).map(code).collect();
        assert_eq!(text.trim(), "see 12 here");
        assert_eq!(bold_text, "12");
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_letter_set_in_a_semibold_named_short_is_said_bold() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-smbd-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        // "see 12 and 3 or 45 here": "12" in a semibold whose name shortens its style and whose descriptor gives no stem width, so
        // that PDFium gives it no weight; "3" in a medium, which is no bold; "45" in a bold whose name ends in a suffix after a "+";
        // the rest in a regular
        let c = "BT /F1 12 Tf 72 700 Td (see ) Tj /F2 12 Tf (12) Tj /F1 12 Tf ( and ) Tj /F3 12 Tf (3) Tj /F1 12 Tf ( or ) Tj /F4 12 Tf (45) Tj /F1 12 Tf ( here) Tj ET";
        let font = |base: &str, descriptor: u32| format!("<< /Type /Font /Subtype /Type1 /BaseFont /{base} /FirstChar 32 /LastChar 126 /Widths [{}] /FontDescriptor {descriptor} 0 R >>", "500 ".repeat(95));
        let descriptor = |base: &str| format!("<< /Type /FontDescriptor /FontName /{base} /Flags 32 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 900 /Descent -200 /CapHeight 700 /StemV 0 >>");
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (3, font("ABCDEF+SerifPro-Regular", 6)),
            (4, font("ABCDEG+SerifPro-Smbd", 7)),
            (5, font("ABCDEH+SerifPro-Md", 8)),
            (6, descriptor("ABCDEF+SerifPro-Regular")),
            (7, descriptor("ABCDEG+SerifPro-Smbd")),
            (8, descriptor("ABCDEH+SerifPro-Md")),
            (9, font("ABCDEI+SansStd-Bold+22", 11)),
            (11, descriptor("ABCDEI+SansStd-Bold+22")),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 9 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{c}\nendstream", c.len())),
        ]);
        // (PDFium gives the semibold no weight of its own: its name alone says it is bold)
        {
            let doc = pdfium.load_pdf_from_byte_slice(&pdf, None).unwrap();
            let page = doc.pages().get(0).unwrap();
            let text = page.text().unwrap();
            let chars = text.chars();
            let one = chars.iter().find(|c| c.unicode_char() == Some('1')).unwrap();
            assert!(!matches!(one.font_weight(), Some(PdfFontWeight::Weight600 | PdfFontWeight::Weight700Bold | PdfFontWeight::Weight800 | PdfFontWeight::Weight900)), "{:?}", one.font_weight());
            assert!(!matches!(one.font_weight(), Some(PdfFontWeight::Custom(w)) if w >= 600), "{:?}", one.font_weight());
        }
        let sha = "e".repeat(64);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "text", "sha": sha, "page": 0})).unwrap();
        let n = head["n"].as_u64().unwrap() as usize;
        let code = |i: usize| char::from_u32(u32::from_le_bytes(bytes[i * 24..i * 24 + 4].try_into().unwrap())).unwrap();
        let bold = |i: usize| u32::from_le_bytes(bytes[i * 24 + 20..i * 24 + 24].try_into().unwrap()) & 1 == 1;
        let text: String = (0..n).map(code).collect();
        let bold_text: String = (0..n).filter(|&i| bold(i)).map(code).collect();
        assert_eq!(text.trim(), "see 12 and 3 or 45 here");
        assert_eq!(bold_text, "1245");
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_pages_links_are_read_where_they_lie_and_where_they_go() {
        // (PDFium as the build fetched it: scripts/fetch-pdfium.mjs)
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-links-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "c".repeat(64);
        std::fs::write(cache.join(format!("{sha}.pdf")), linked_pdf()).unwrap();
        let mut docs = HashMap::new();
        let (head, _) = answer(&mut docs, pdfium, &cache, &json!({"op": "links", "sha": sha, "page": 0})).unwrap();
        let links = head["links"].as_array().unwrap();
        assert_eq!(links.len(), 2);
        // (from the page's top left, in points: its box 842 points tall)
        let near = |v: &Value, want: f64| (v.as_f64().unwrap() - want).abs() < 0.5;
        let place = &links[0];
        assert_eq!(place["page"], json!(2));
        assert!(near(&place["y"], 842.0 - 470.0));
        let rect = place["rect"].as_array().unwrap();
        assert!(near(&rect[0], 70.0) && near(&rect[1], 842.0 - 716.0) && near(&rect[2], 292.0) && near(&rect[3], 842.0 - 692.0));
        assert_eq!(links[1]["uri"], json!("https://example.com/"));
        let (none, _) = answer(&mut docs, pdfium, &cache, &json!({"op": "links", "sha": sha, "page": 1})).unwrap();
        assert_eq!(none["links"], json!([]));
        // its letters, each where it lies: "To page three", in Helvetica at 14 points from (72, 700)
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "text", "sha": sha, "page": 0})).unwrap();
        let n = head["n"].as_u64().unwrap() as usize;
        assert_eq!(bytes.len(), n * 24);
        let letter = |i: usize| {
            let f = |k: usize| f32::from_le_bytes(bytes[i * 24 + 4 + k * 4..i * 24 + 8 + k * 4].try_into().unwrap());
            (char::from_u32(u32::from_le_bytes(bytes[i * 24..i * 24 + 4].try_into().unwrap())).unwrap(), [f(0), f(1), f(2), f(3)])
        };
        let text: String = (0..n).map(|i| letter(i).0).collect();
        assert_eq!(text, "To page three");
        let (t, b) = letter(0);
        assert_eq!(t, 'T');
        // (set in Helvetica: none of it bold)
        assert!((0..n).all(|i| u32::from_le_bytes(bytes[i * 24 + 20..i * 24 + 24].try_into().unwrap()) == 0));
        assert!((b[0] - 72.0).abs() < 1.0, "{b:?}");
        // (its baseline 142 points from the top: the box above it, and a little below)
        assert!(b[1] < 842.0 - 700.0 && b[3] > 842.0 - 700.0, "{b:?}");
        // what the second page is made of: its word, and a box drawn round 100..300 across, 300..450 up
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "objects", "sha": sha, "page": 1})).unwrap();
        let n = head["n"].as_u64().unwrap() as usize;
        assert_eq!(bytes.len(), n * 20);
        let object = |i: usize| {
            let f = |k: usize| f32::from_le_bytes(bytes[i * 20 + 4 + k * 4..i * 20 + 8 + k * 4].try_into().unwrap());
            (u32::from_le_bytes(bytes[i * 20..i * 20 + 4].try_into().unwrap()), [f(0), f(1), f(2), f(3)])
        };
        let kinds: Vec<u32> = (0..n).map(|i| object(i).0).collect();
        assert_eq!(kinds, vec![1, 2]);
        let (_, b) = object(1);
        // (a stroke two points wide reaches a point beyond the path)
        assert!((b[0] - 99.0).abs() < 1.5 && (b[1] - (842.0 - 451.0)).abs() < 1.5 && (b[2] - 301.0).abs() < 1.5 && (b[3] - (842.0 - 299.0)).abs() < 1.5, "{b:?}");
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    /// A page as a journal prints a figure: a figure's form - its own
    /// matrix moving it 10 points along - placed at half its size, holding
    /// a line 100 points long and an O; and a wedge and a dashed line drawn
    /// on the page.
    fn figure_pdf() -> Vec<u8> {
        let form = "0.6 w 0 0 m 100 0 l S BT /F1 10 Tf 0 20 Td (O) Tj ET";
        let page = "q 0.5 0 0 0.5 100 400 cm /Fm1 Do Q 0 0 0 rg 300 300 m 320 298 l 320 302 l h f [3 2] 0 d 400 300 m 450 300 l S";
        pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into()),
            (5, format!("<< /Type /XObject /Subtype /Form /BBox [0 0 200 200] /Matrix [1 0 0 1 10 0] /Resources << /Font << /F1 3 0 R >> >> /Length {} >>\nstream\n{form}\nendstream", form.len())),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> /XObject << /Fm1 5 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{page}\nendstream", page.len())),
        ])
    }

    #[test]
    fn a_figures_paths_and_letters_are_read_where_they_are_drawn() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-figure-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "d".repeat(64);
        std::fs::write(cache.join(format!("{sha}.pdf")), figure_pdf()).unwrap();
        let mut docs = HashMap::new();
        let (head, _) = answer(&mut docs, pdfium, &cache, &json!({"op": "figure", "sha": sha, "page": 0})).unwrap();
        let paths = head["paths"].as_array().unwrap();
        assert_eq!(paths.len(), 3);
        let near = |v: &Value, want: f64| (v.as_f64().unwrap() - want).abs() < 0.05;
        // the form's line: moved 10 by its own matrix, then halved and placed at (100, 400) - 442 from the top
        let line = &paths[0];
        assert!(line["fill"].is_null() && line["stroke"].is_string());
        let d = line["d"].as_array().unwrap();
        assert_eq!(d[0][0], json!("M"));
        assert!(near(&d[0][1], 105.0) && near(&d[0][2], 442.0), "{d:?}");
        assert_eq!(d[1][0], json!("L"));
        assert!(near(&d[1][1], 155.0) && near(&d[1][2], 442.0), "{d:?}");
        assert!(near(&line["width"], 0.3), "{line:?}");
        assert_eq!(line["dash"], json!(false));
        // the wedge: filled, closed, where it was drawn
        let wedge = &paths[1];
        assert!(wedge["fill"].is_string() && wedge["stroke"].is_null());
        let d = wedge["d"].as_array().unwrap();
        assert!(near(&d[0][1], 300.0) && near(&d[0][2], 542.0), "{d:?}");
        assert!(d.iter().any(|s| s[0] == json!("Z")));
        // the dashed line: said to be dashed
        assert_eq!(paths[2]["dash"], json!(true), "{:?}", paths[2]);
        // the O, half its size, its baseline where the form's matrices put it
        let letters = head["letters"].as_array().unwrap();
        assert_eq!(letters.len(), 1);
        assert_eq!(letters[0]["c"], json!("O"));
        assert!(near(&letters[0]["size"], 5.0), "{:?}", letters[0]);
        assert!(near(&letters[0]["at"][0], 105.0) && near(&letters[0]["at"][1], 432.0), "{:?}", letters[0]);
        // (its loose box from where it starts, holding its ink: how far apart letters are set)
        let (ink, loose) = (&letters[0]["box"], &letters[0]["loose"]);
        let f = |v: &Value, i: usize| v[i].as_f64().unwrap();
        assert!((f(loose, 0) - 105.0).abs() < 0.2 && f(loose, 0) <= f(ink, 0) + 0.01 && f(loose, 2) >= f(ink, 2) - 0.01, "{:?}", letters[0]);
        // (its line reads left to right)
        assert!(letters[0]["dir"].as_f64().unwrap().abs() < 0.01, "{:?}", letters[0]);
        // within a box round the wedge alone, the wedge alone
        let (head, _) = answer(&mut docs, pdfium, &cache, &json!({"op": "figure", "sha": sha, "page": 0, "box": [290, 530, 330, 550]})).unwrap();
        assert_eq!(head["paths"].as_array().unwrap().len(), 1);
        assert_eq!(head["letters"].as_array().unwrap().len(), 0);
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    // (a journal sets a whole scheme as one form: taken whole, it was one figure of the page, however many compounds it held)
    #[test]
    fn a_forms_things_are_listed_each_where_it_lies_not_the_form() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-forms-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "c".repeat(64);
        // (the figure page: its form holding a line and an O; and a form within a form, a line in it, the outer one moved
        // 200 up and doubled, the inner 10 along)
        let inner = "1 w 0 0 m 20 0 l S";
        let outer = "/Fm2 Do";
        let page = "q 0.5 0 0 0.5 100 400 cm /Fm1 Do Q q 2 0 0 2 0 200 cm /Fm3 Do Q";
        let form = "0.6 w 0 0 m 100 0 l S BT /F1 10 Tf 0 20 Td (O) Tj ET";
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into()),
            (5, format!("<< /Type /XObject /Subtype /Form /BBox [0 0 200 200] /Matrix [1 0 0 1 10 0] /Resources << /Font << /F1 3 0 R >> >> /Length {} >>\nstream\n{form}\nendstream", form.len())),
            (6, format!("<< /Type /XObject /Subtype /Form /BBox [0 0 100 100] /Matrix [1 0 0 1 10 0] /Length {} >>\nstream\n{inner}\nendstream", inner.len())),
            (7, format!("<< /Type /XObject /Subtype /Form /BBox [0 0 100 100] /Resources << /XObject << /Fm2 6 0 R >> >> /Length {} >>\nstream\n{outer}\nendstream", outer.len())),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> /XObject << /Fm1 5 0 R /Fm3 7 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{page}\nendstream", page.len())),
        ]);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "objects", "sha": sha, "page": 0})).unwrap();
        let n = head["n"].as_u64().unwrap() as usize;
        let object = |i: usize| {
            let f = |k: usize| f32::from_le_bytes(bytes[i * 20 + 4 + k * 4..i * 20 + 8 + k * 4].try_into().unwrap());
            (u32::from_le_bytes(bytes[i * 20..i * 20 + 4].try_into().unwrap()), [f(0), f(1), f(2), f(3)])
        };
        // (no form listed: the line, the O, and the inner form's line)
        assert_eq!((0..n).map(|i| object(i).0).collect::<Vec<_>>(), vec![2, 1, 2]);
        // the line, moved 10 by its form's matrix, halved and placed at (100, 400): 105..155 across, 442 from the top
        let (_, b) = object(0);
        assert!((b[0] - 105.0).abs() < 1.0 && (b[2] - 155.0).abs() < 1.0 && (b[1] + b[3]) / 2.0 > 441.0 && (b[1] + b[3]) / 2.0 < 443.0, "{b:?}");
        // the O over it, half its size
        let (_, o) = object(1);
        assert!(o[0] > 104.0 && o[2] < 111.0 && o[3] < 442.0 && o[1] > 425.0, "{o:?}");
        // the inner form's line: 10 along, then doubled and 200 up - 20..60 across, 642 from the top
        let (_, i) = object(2);
        assert!((i[0] - 19.0).abs() < 1.5 && (i[2] - 61.0).abs() < 1.5 && (i[1] + i[3]) / 2.0 > 641.0 && (i[1] + i[3]) / 2.0 < 643.0, "{i:?}");
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    // (a "+" set inside a form - a journal sets a scheme's compounds and its pluses as one form - is told as a plus, where the form's transforms put it)
    #[test]
    fn a_plus_in_a_form_is_told_as_a_plus_where_the_form_puts_it() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-plusform-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "d".repeat(64);
        let page = "q 0.5 0 0 0.5 100 400 cm /Fm1 Do Q";
        let form = "0.6 w 0 0 m 100 0 l S BT /F1 10 Tf 0 20 Td (O) Tj ET BT /F1 10 Tf 60 20 Td (+) Tj ET";
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into()),
            (5, format!("<< /Type /XObject /Subtype /Form /BBox [0 0 200 200] /Matrix [1 0 0 1 10 0] /Resources << /Font << /F1 3 0 R >> >> /Length {} >>\nstream\n{form}\nendstream", form.len())),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> /XObject << /Fm1 5 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{page}\nendstream", page.len())),
        ]);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "objects", "sha": sha, "page": 0})).unwrap();
        let n = head["n"].as_u64().unwrap() as usize;
        let object = |i: usize| {
            let f = |k: usize| f32::from_le_bytes(bytes[i * 20 + 4 + k * 4..i * 20 + 8 + k * 4].try_into().unwrap());
            (u32::from_le_bytes(bytes[i * 20..i * 20 + 4].try_into().unwrap()), [f(0), f(1), f(2), f(3)])
        };
        assert_eq!((0..n).map(|i| object(i).0).collect::<Vec<_>>(), vec![2, 1, 6]);
        // the plus: 60 along, plus the form's 10, halved, placed at x 100: from about 135 across
        let (_, p) = object(2);
        assert!(p[0] > 133.0 && p[2] < 143.0, "{p:?}");
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    // (a form within a form, each moved by the cm before its own Do - PDFium folds a form's /Matrix into its things, so a cm is the form object's own
    // matrix, and the order the two are composed in shows only so: the inner moved 5 along, the outer doubled and moved 200 up, the inner form's line,
    // 10 along by its /Matrix, is (10 + 5) * 2 = 30 to 70 across; composed the other way round, 25 to 65)
    #[test]
    fn a_form_in_a_form_each_moved_by_its_own_cm_composes_inner_first() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-cmform-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "e".repeat(64);
        let inner = "1 w 0 0 m 20 0 l S";
        let outer = "q 1 0 0 1 5 0 cm /Fm2 Do Q";
        let page = "q 2 0 0 2 0 200 cm /Fm3 Do Q";
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (6, format!("<< /Type /XObject /Subtype /Form /BBox [0 0 100 100] /Matrix [1 0 0 1 10 0] /Length {} >>\nstream\n{inner}\nendstream", inner.len())),
            (7, format!("<< /Type /XObject /Subtype /Form /BBox [0 0 100 100] /Resources << /XObject << /Fm2 6 0 R >> >> /Length {} >>\nstream\n{outer}\nendstream", outer.len())),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Fm3 7 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{page}\nendstream", page.len())),
        ]);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "objects", "sha": sha, "page": 0})).unwrap();
        assert_eq!(head["n"].as_u64().unwrap(), 1);
        let f = |k: usize| f32::from_le_bytes(bytes[4 + k * 4..8 + k * 4].try_into().unwrap());
        let (x0, x1) = (f(0), f(2));
        // 30 to 70 across, the line's width a point either side of the 2 w of its doubling
        assert!((x0 - 29.0).abs() < 1.5 && (x1 - 71.0).abs() < 1.5, "{x0} {x1}");
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_figures_pictures_are_read_with_the_pixels_they_are_stored_with() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-pixels-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "e".repeat(64);
        // (a picture 40 by 20 pixels, grey, drawn 72 by 36 points - an inch across - at 100, 200 from the page's foot)
        let hex: String = "80".repeat(40 * 20) + ">";
        let page = "q 72 0 0 36 100 200 cm /Im1 Do Q";
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (5, format!("<< /Type /XObject /Subtype /Image /Width 40 /Height 20 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length {} >>\nstream\n{hex}\nendstream", hex.len())),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im1 5 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{page}\nendstream", page.len())),
        ]);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let (head, _) = answer(&mut docs, pdfium, &cache, &json!({"op": "figure", "sha": sha, "page": 0})).unwrap();
        let pictures = head["pictures"].as_array().unwrap();
        assert_eq!(pictures.len(), 1);
        let near = |v: &Value, want: f64| (v.as_f64().unwrap() - want).abs() < 0.05;
        assert!(near(&pictures[0][0], 100.0) && near(&pictures[0][1], 842.0 - 236.0) && near(&pictures[0][2], 172.0) && near(&pictures[0][3], 842.0 - 200.0), "{pictures:?}");
        assert_eq!(head["pixels"], json!([[40, 20]]));
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_lone_plus_is_told_from_other_words() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-plus-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "f".repeat(64);
        // (words with a + among them, and a + set alone, as a scheme sets one between its compounds)
        let page = "BT /F1 10 Tf 100 700 Td (A + B) Tj ET BT /F1 12 Tf 200 700 Td (+) Tj ET";
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into()),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{page}\nendstream", page.len())),
        ]);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "objects", "sha": sha, "page": 0})).unwrap();
        let n = head["n"].as_u64().unwrap() as usize;
        let kinds: Vec<u32> = (0..n).map(|i| u32::from_le_bytes(bytes[i * 20..i * 20 + 4].try_into().unwrap())).collect();
        assert_eq!(kinds, vec![1, 6]);
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    // (a page of a thousand words and more was held up for seconds: each word's own text loaded the page's text again - the reader, which draws and reads for everything asked of it, waited on that)
    #[test]
    fn a_page_of_many_words_has_its_things_listed_at_once_and_its_plus_found() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-many-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "f".repeat(64);
        // (1500 words, each a text object of its own in a grid; one "+" among them, and one longer word holding one)
        let mut c = String::new();
        for i in 0..1500 {
            c.push_str(&format!("BT /F1 6 Tf {} {} Td (w{}) Tj ET\n", 20 + (i % 30) * 18, 800 - (i / 30) * 8, i));
        }
        c.push_str("BT /F1 10 Tf 300 20 Td (+) Tj ET\nBT /F1 10 Tf 400 20 Td (a+b) Tj ET\n");
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into()),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{c}\nendstream", c.len())),
        ]);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let started = Instant::now();
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &json!({"op": "objects", "sha": sha, "page": 0})).unwrap();
        let took = started.elapsed();
        let n = head["n"].as_u64().unwrap() as usize;
        let kinds: Vec<u32> = (0..n).map(|i| u32::from_le_bytes(bytes[i * 20..i * 20 + 4].try_into().unwrap())).collect();
        assert_eq!(n, 1502);
        // (the "+" alone is one, "a+b" is a word)
        assert_eq!(kinds.iter().filter(|k| **k == 6).count(), 1);
        assert_eq!(kinds[1500], 6);
        assert_eq!(kinds[1501], 1);
        // (the page's text loaded once: far inside what loading it for each of the 1500 took)
        assert!(took < std::time::Duration::from_secs(2), "{took:?}");
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_turned_pages_letters_read_down_it() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-turned-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "e".repeat(64);
        // (a page turned a quarter as it is shown, its words set as on any page: they read down it)
        let page = "BT /F1 10 Tf 100 700 Td (OH) Tj ET";
        let pdf = pdf_of(vec![
            (1, "<< /Type /Catalog /Pages 2 0 R >>".into()),
            (2, "<< /Type /Pages /Kids [10 0 R] /Count 1 >>".into()),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".into()),
            (10, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Rotate 90 /Resources << /Font << /F1 3 0 R >> >> /Contents 20 0 R >>".into()),
            (20, format!("<< /Length {} >>\nstream\n{page}\nendstream", page.len())),
        ]);
        std::fs::write(cache.join(format!("{sha}.pdf")), pdf).unwrap();
        let mut docs = HashMap::new();
        let (head, _) = answer(&mut docs, pdfium, &cache, &json!({"op": "figure", "sha": sha, "page": 0})).unwrap();
        let letters = head["letters"].as_array().unwrap();
        assert_eq!(letters.len(), 2);
        for l in letters {
            assert!((l["dir"].as_f64().unwrap() - std::f64::consts::FRAC_PI_2).abs() < 0.01, "{l:?}");
        }
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_page_is_white_to_the_last_pixel_of_its_picture() {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-edge-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = "e".repeat(64);
        std::fs::write(cache.join(format!("{sha}.pdf")), linked_pdf()).unwrap();
        let mut docs = HashMap::new();
        // (595 by 842 points: at 360 pixels wide, as its small picture is, 509.4 tall - and at 1.01, 600.95 by 850.4; at 1.0002, 595.1 by
        //  842.2, both short; the parts of a page drawn in parts end alike)
        for (scale, part, size) in [
            (360.0 / 595.0, json!({}), (360, 510)),
            (1.01, json!({}), (601, 851)),
            (1.0002, json!({}), (596, 843)),
            (1.0002, json!({"x": 512, "y": 512, "w": 512, "h": 512}), (84, 331)),
        ] {
            let mut ask = json!({"op": "render", "sha": sha, "page": 2, "scale": scale});
            ask.as_object_mut().unwrap().extend(part.as_object().unwrap().clone());
            let (head, rgba) = answer(&mut docs, pdfium, &cache, &ask).unwrap();
            let (w, h) = (head["w"].as_u64().unwrap() as usize, head["h"].as_u64().unwrap() as usize);
            assert_eq!((w, h), size);
            let at = |x: usize, y: usize| <[u8; 4]>::try_from(&rgba[(y * w + x) * 4..][..4]).unwrap();
            assert!((0..w).all(|x| at(x, h - 1) == [255; 4]), "the foot at {scale}");
            assert!((0..h).all(|y| at(w - 1, y) == [255; 4]), "the right side at {scale}");
        }
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn only_what_was_not_painted_is_made_paper() {
        // (three by three: ink stays at the last row and column, and nothing within is touched)
        let (ink, none, paper) = ([10, 20, 30, 255], [0; 4], [255; 4]);
        let mut rgba = [ink, ink, none, none, ink, ink, ink, none, none].concat();
        paper_to_the_edge(&mut rgba, 3);
        assert_eq!(rgba, [ink, ink, paper, none, ink, ink, ink, paper, paper].concat());
    }

    #[test]
    fn a_picture_packs_as_a_png_that_reads_back() {
        let (w, h) = (64u32, 32u32);
        let rgba: Vec<u8> = (0..w * h).flat_map(|i| [(i % 251) as u8, 255, 255, 255]).collect();
        let png = png_of(&rgba, w, h).unwrap();
        let mut reader = png::Decoder::new(std::io::Cursor::new(png)).read_info().unwrap();
        let mut buf = vec![0; reader.output_buffer_size()];
        let info = reader.next_frame(&mut buf).unwrap();
        assert_eq!((info.width, info.height), (w, h));
        assert_eq!(&buf[..info.buffer_size()], &rgba[..]);
    }

    #[test]
    fn parts_of_pages_are_drawn_by_the_readers_besides_the_first() {
        assert_eq!((0..4).map(|t| drawing_slot(t, 1)).collect::<Vec<_>>(), [0, 0, 0, 0]);
        assert_eq!((0..4).map(|t| drawing_slot(t, 2)).collect::<Vec<_>>(), [1, 1, 1, 1]);
        assert_eq!((0..4).map(|t| drawing_slot(t, 3)).collect::<Vec<_>>(), [1, 2, 1, 2]);
    }

    #[test]
    fn a_reader_keeps_the_pdfs_last_asked_about_open() {
        let mut docs: HashMap<String, ()> = HashMap::new();
        let mut used = std::collections::VecDeque::new();
        for sha in ["a", "b", "c", "a", "d"] {
            docs.insert(sha.into(), ());
            keep_open(&mut docs, &mut used, sha, 3);
        }
        // (b, asked about longest ago, closed; a, asked about again, kept)
        let mut open: Vec<_> = docs.keys().cloned().collect();
        open.sort();
        assert_eq!(open, ["a", "c", "d"]);
        // (one closed by asking stays closed)
        docs.remove("c");
        keep_open(&mut docs, &mut used, "a", 3);
        let mut open: Vec<_> = docs.keys().cloned().collect();
        open.sort();
        assert_eq!(open, ["a", "d"]);
    }

    /// A one-page PDF with made-up content, locked with the user password "meno-test" (tests/fixtures/make_locked.py).
    const LOCKED_PDF: &[u8] = include_bytes!("../tests/fixtures/locked.pdf");

    /// A reader's cache holding the locked PDF, under a SHA-256 of its own, and PDFium bound, if it is here.
    fn locked_cache(tag: &str) -> Option<(&'static Pdfium, PathBuf, String)> {
        let Ok(bindings) = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(&library_dir())) else {
            eprintln!("PDFium is not here: node scripts/fetch-pdfium.mjs");
            return None;
        };
        let pdfium: &'static Pdfium = Box::leak(Box::new(Pdfium::new(bindings)));
        let cache = std::env::temp_dir().join(format!("meno-pdf-locked-{tag}-{}", std::process::id()));
        std::fs::create_dir_all(&cache).unwrap();
        let sha = format!("{:x}", Sha256::digest(LOCKED_PDF));
        std::fs::write(cache.join(format!("{sha}.pdf")), LOCKED_PDF).unwrap();
        Some((pdfium, cache, sha))
    }

    #[test]
    fn a_pdf_locked_with_a_password_is_refused_without_it_and_with_a_wrong_one() {
        let Some((pdfium, cache, sha)) = locked_cache("refused") else { return };
        let mut docs = HashMap::new();
        let none = answer(&mut docs, pdfium, &cache, &json!({"op": "pages", "sha": sha})).unwrap_err();
        assert_eq!(none, LOCKED);
        let wrong = answer(&mut docs, pdfium, &cache, &json!({"op": "unlock", "sha": sha, "passwords": {&sha: "not-it"}})).unwrap_err();
        assert_eq!(wrong, LOCKED);
        // (said to the person as it is said of a password tried; never with the word tried in it)
        assert_eq!(not_its_password(wrong), "That is not its password");
        assert!(!not_its_password(none).contains("not-it"));
        // (another trouble is not made one of the password)
        assert_eq!(not_its_password("it is damaged, or is not a PDF".into()), "it is damaged, or is not a PDF");
        assert!(docs.is_empty());
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_pdf_locked_with_a_password_is_drawn_and_read_with_it() {
        let Some((pdfium, cache, sha)) = locked_cache("opened") else { return };
        let mut docs = HashMap::new();
        let with = |op: &str, extra: Value| {
            let mut ask = json!({"op": op, "sha": sha, "page": 0, "passwords": {&sha: "meno-test"}});
            ask.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
            ask
        };
        let (head, _) = answer(&mut docs, pdfium, &cache, &with("unlock", json!({}))).unwrap();
        assert_eq!(head["pages"], json!([[300.0, 400.0]]));
        // (opened, it stays open for what is asked of it next: the password goes with each request all the same)
        let (head, bytes) = answer(&mut docs, pdfium, &cache, &with("text", json!({}))).unwrap();
        let n = head["n"].as_u64().unwrap() as usize;
        let text: String = (0..n).map(|i| char::from_u32(u32::from_le_bytes(bytes[i * 24..i * 24 + 4].try_into().unwrap())).unwrap()).collect();
        assert_eq!(text.trim(), "Made-up locked page");
        let (head, _) = answer(&mut docs, pdfium, &cache, &with("render", json!({"scale": 0.5, "packed": true}))).unwrap();
        assert_eq!((head["w"].as_i64(), head["h"].as_i64()), (Some(150), Some(200)));
        // (a password tried is tried afresh: a wrong one is not answered by the PDF open already)
        let wrong = answer(&mut docs, pdfium, &cache, &json!({"op": "unlock", "sha": sha, "passwords": {&sha: "not-it"}})).unwrap_err();
        assert_eq!(wrong, LOCKED);
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn a_pdfs_password_goes_with_the_requests_that_name_it_and_no_others() {
        let mut kept: HashMap<String, Zeroizing<String>> = HashMap::new();
        kept.insert("a".repeat(64), Zeroizing::new("word".into()));
        let (a, b) = ("a".repeat(64), "b".repeat(64));
        let mut ask = json!({"op": "render", "sha": a});
        attach_passwords(&kept, &mut ask);
        assert_eq!(ask["passwords"], json!({&a: "word"}));
        // (a PDF made from pages of others: the password of each it takes pages of that has one)
        let mut make = json!({"op": "make", "plan": {"pages": [{"sha": b}, {"sha": a}]}});
        attach_passwords(&kept, &mut make);
        assert_eq!(make["passwords"], json!({&a: "word"}));
        let mut other = json!({"op": "render", "sha": b});
        attach_passwords(&kept, &mut other);
        assert!(other["passwords"].is_null());
        // (a password being tried is the one asked with, not the one kept)
        let mut tried = json!({"op": "unlock", "sha": a, "passwords": {&a: "tried"}});
        attach_passwords(&kept, &mut tried);
        assert_eq!(tried["passwords"], json!({&a: "tried"}));
    }

    #[test]
    fn a_pdfs_password_is_kept_in_memory_alone() {
        // (a tripwire, by single lines: a multi-line macro would escape it - the logging lines were read; by construction the state holds it in a map of wiped strings, and the one place that writes what a request says to
        // anywhere but the reader's pipe, the log of a PDF not opened, writes PDFium's error and never a request)
        let state = PdfState::default();
        assert!(state.passwords.lock().unwrap().is_empty());
        let source = include_str!("pdf.rs");
        let production = &source[..source.find("#[cfg(test)]").unwrap()];
        for line in production.lines().filter(|l| l.contains("eprintln!") || l.contains("println!") || l.contains("std::fs::write") || l.contains("log::")) {
            assert!(!line.contains("password") && !line.contains("ask") && !line.contains("req"), "{line}");
        }
    }

    #[test]
    fn a_pdf_taken_in_is_held_as_the_reader_says_of_it() {
        let sha = "a".repeat(64);
        let held = held_from(Ok(json!({"pages": [[300.0, 400.0]]})), &sha, 9).unwrap();
        assert_eq!((held.pages.len(), held.locked, held.size), (1, false, 9));
        // (one locked with a password is kept, not refused: held locked, its pages not known - the way in to asking for the word)
        let locked = held_from(Err(LOCKED.into()), &sha, 9).unwrap();
        assert!(locked.locked && locked.pages.is_empty());
        assert_eq!(locked.sha256, sha);
        // (any other trouble refuses it, in the reader's words)
        assert_eq!(held_from(Err("it is damaged, or is not a PDF".into()), &sha, 9).unwrap_err(), "it is damaged, or is not a PDF");
        assert_eq!(held_from(Err("it is locked in a way Meno cannot open".into()), &sha, 9).unwrap_err(), "it is locked in a way Meno cannot open");
    }

    #[test]
    fn a_pdf_made_from_pages_of_a_locked_one_opens_it_with_its_password() {
        let Some((pdfium, cache, sha)) = locked_cache("made") else { return };
        let mut docs = HashMap::new();
        let plan = json!({"pages": [{"sha": sha, "page": 0}]});
        let without = make(&mut docs, pdfium, &cache, &json!({"op": "make", "plan": plan})).unwrap_err();
        assert_eq!(without, LOCKED);
        let (_, bytes) = make(&mut docs, pdfium, &cache, &json!({"op": "make", "plan": plan, "passwords": {&sha: "meno-test"}})).unwrap();
        // (a new PDF of its own: it opens without the word, with its one page)
        assert!(looks_like_pdf(&bytes));
        let made = pdfium.load_pdf_from_byte_vec(bytes, None).unwrap();
        assert_eq!(made.pages().len(), 1);
        drop(made);
        drop(docs);
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn parts_of_pages_are_drawn_by_one_reader_to_three() {
        let n = drawers();
        assert!((1..=3).contains(&n), "{n}");
    }
}
