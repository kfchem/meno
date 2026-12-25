//! The window given over to a talk (docs/PRESENTING.md): made to cover its
//! screen - on a Mac over the screen where it is, its menu bar and Dock
//! hidden, as slides software plays a talk, not in a space of its own the
//! system slides to; elsewhere the system's full screen - and back. With a
//! second screen, the talk is on the audience's and the presenter's view
//! (presenter.html) in a window of its own over all of the other, for as
//! long as the talk is given. Which is whose: screens.rs; the two can be
//! swapped while the talk goes on.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

use crate::screens::{self, Choice, Screen};

/// The presenter's view's window, by its label (capabilities/presenter.json, src/ui/presenter/link.ts).
pub const PRESENTER: &str = "presenter";

/// What a talk was given: whether the window was made to cover its screen
/// (or put back), how far down from the screen's top a slide is clear
/// of what the screen keeps there - a Mac's notch - in points, and whether
/// the presenter has a view of their own on another screen.
#[derive(serde::Serialize)]
pub struct Presented {
    made: bool,
    top: f64,
    presenter: bool,
}

/// Where the presenter's view goes: over all of a screen, from its top left corner - in points on a Mac, elsewhere in the screen's own pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Place {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

/// How far down from the desktop's top a screen's is, both measured up from its bottom, as a Mac measures: `desktop`, the first screen's height.
#[cfg(any(test, target_os = "macos"))]
fn from_top(desktop: f64, bottom: f64, height: f64) -> f64 {
    desktop - (bottom + height)
}

/// The window made to cover its screen, or back. One the system already
/// shows full screen is left as it is.
#[tauri::command]
pub fn present_window(window: WebviewWindow, on: bool) -> Result<Presented, String> {
    if on && window.is_fullscreen().map_err(|e| e.to_string())? {
        return Ok(Presented { made: false, top: 0.0, presenter: false });
    }
    let kept = screens_kept(window.app_handle());
    #[cfg(target_os = "macos")]
    let (top, view) = {
        // (with_webview runs it at once here, on the main thread, where a command is run)
        let given = std::sync::Arc::new(Mutex::new((0.0, None)));
        let told = given.clone();
        window
            .with_webview(move |w| *told.lock().unwrap_or_else(|e| e.into_inner()) = mac::talk_window(&w, on, &kept))
            .map_err(|e| e.to_string())?;
        let given = *given.lock().unwrap_or_else(|e| e.into_inner());
        given
    };
    #[cfg(not(target_os = "macos"))]
    let (top, view) = {
        let view = talk_full_screen(&window, on, &kept).map_err(|e| e.to_string())?;
        let _ = window.set_focus();
        (0.0, view)
    };
    match view {
        Some(at) => presenter_open(window.app_handle(), at),
        None => presenter_gone(window.app_handle()),
    }
    Ok(Presented { made: true, top, presenter: view.is_some() })
}

/// The talk and the presenter's view each on the other's screen, at once; and so again the next time these screens are there.
#[tauri::command]
pub fn present_swap(window: WebviewWindow) -> Result<Presented, String> {
    #[cfg(target_os = "macos")]
    let swapped = {
        let given = std::sync::Arc::new(Mutex::new(None));
        let told = given.clone();
        window
            .with_webview(move |_| *told.lock().unwrap_or_else(|e| e.into_inner()) = mac::swapped())
            .map_err(|e| e.to_string())?;
        let given = given.lock().unwrap_or_else(|e| e.into_inner()).take();
        given
    };
    #[cfg(not(target_os = "macos"))]
    let swapped = talk_swapped(&window).map_err(|e| e.to_string())?.map(|(at, choice)| (0.0, at, choice));
    let Some((top, at, choice)) = swapped else { return Err("there are no two screens to swap".into()) };
    let app = window.app_handle();
    *VIEW_AT.lock().unwrap_or_else(|e| e.into_inner()) = Some(at);
    if let Some(view) = app.get_webview_window(PRESENTER) {
        presenter_put(&view, at).map_err(|e| e.to_string())?;
    }
    let _ = window.set_focus();
    let kept = app.path().app_local_data_dir().map_err(|e| e.to_string()).and_then(|data| choice.map_or(Ok(()), |c| screens::keep(&data, c).map_err(|e| e.to_string())));
    if let Err(e) = kept {
        crate::logfile::line("meno", &format!("which screen is the presenter's could not be kept: {e}"));
    }
    Ok(Presented { made: true, top, presenter: true })
}

/// Whose screens were whose, as they were swapped on this computer.
fn screens_kept(app: &AppHandle) -> Vec<Choice> {
    app.path().app_local_data_dir().map(|data| screens::kept(&data)).unwrap_or_default()
}

/// Where the window was before a talk took it to another screen.
struct Was {
    at: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    maximized: bool,
}
static WAS: Mutex<Option<Was>> = Mutex::new(None);

/// The window full screen on the audience's screen, and where the presenter's view goes, with a second one; or the window back where it was.
#[cfg_attr(target_os = "macos", allow(dead_code))]
fn talk_full_screen(window: &WebviewWindow, on: bool, kept: &[Choice]) -> tauri::Result<Option<Place>> {
    let mut was = WAS.lock().unwrap_or_else(|e| e.into_inner());
    if !on {
        window.set_simple_fullscreen(false)?;
        if let Some(was) = was.take() {
            window.set_position(was.at)?;
            window.set_size(was.size)?;
            if was.maximized {
                window.maximize()?;
            }
        }
        return Ok(None);
    }
    let monitors = window.available_monitors()?;
    let (here, first) = (window.current_monitor()?, window.primary_monitor()?);
    let is = |m: &tauri::Monitor, of: &Option<tauri::Monitor>| of.as_ref().is_some_and(|o| o.position() == m.position());
    let (names, own): (Vec<String>, Vec<bool>) = screens::told(&monitors).into_iter().unzip();
    let screens: Vec<Screen> = monitors.iter().zip(own).map(|(m, built_in)| Screen { built_in, first: is(m, &first), here: is(m, &here) }).collect();
    let apart = screens::chosen(&screens, &names, kept);
    if let Some((audience, _)) = apart.filter(|&(audience, _)| !screens[audience].here) {
        taken_to(window, &mut was, *monitors[audience].position())?;
    }
    window.set_simple_fullscreen(true)?;
    Ok(apart.map(|(_, own)| over(&monitors[own])))
}

/// The window, not full screen, taken to the screen whose corner is `at`; where it was before the talk, remembered.
#[cfg_attr(target_os = "macos", allow(dead_code))]
fn taken_to(window: &WebviewWindow, was: &mut Option<Was>, at: PhysicalPosition<i32>) -> tauri::Result<()> {
    let maximized = window.is_maximized()?;
    if maximized {
        window.unmaximize()?;
    }
    if was.is_none() {
        *was = Some(Was { at: window.outer_position()?, size: window.inner_size()?, maximized });
    }
    window.set_position(at)
}

/// All of a screen.
#[cfg_attr(target_os = "macos", allow(dead_code))]
fn over(monitor: &tauri::Monitor) -> Place {
    let (at, size) = (monitor.position(), monitor.size());
    Place { x: at.x.into(), y: at.y.into(), w: size.width.into(), h: size.height.into() }
}

/// The window full screen where the presenter's view is, and where that goes: the screen the window was on. None, with no such view, or one of the two gone.
#[cfg_attr(target_os = "macos", allow(dead_code))]
fn talk_swapped(window: &WebviewWindow) -> tauri::Result<Option<(Place, Option<Choice>)>> {
    let Some(view) = *VIEW_AT.lock().unwrap_or_else(|e| e.into_inner()) else { return Ok(None) };
    let (monitors, here) = (window.available_monitors()?, window.current_monitor()?);
    let at = |place: Place| monitors.iter().position(|m| over(m) == place);
    let (Some(from), Some(to)) = (here.as_ref().and_then(|m| at(over(m))), at(view)) else { return Ok(None) };
    if from == to {
        return Ok(None);
    }
    window.set_simple_fullscreen(false)?;
    taken_to(window, &mut WAS.lock().unwrap_or_else(|e| e.into_inner()), *monitors[to].position())?;
    window.set_simple_fullscreen(true)?;
    let names: Vec<String> = screens::told(&monitors).into_iter().map(|(name, _)| name).collect();
    Ok(Some((over(&monitors[from]), screens::choice(&names, to, from))))
}

/// Which talk the presenter's view is wanted for, counted from 1; 0, for none.
static WANTED: AtomicU64 = AtomicU64::new(0);
static TALKS: AtomicU64 = AtomicU64::new(0);
/// Where it is, or is to be: another place, once the two screens are swapped.
static VIEW_AT: Mutex<Option<Place>> = Mutex::new(None);
fn view_at() -> Option<Place> {
    *VIEW_AT.lock().unwrap_or_else(|e| e.into_inner())
}

/// The presenter's view opened over a screen: apart from the command that asks for it (on Windows a window made within one is waited for by it, for ever).
fn presenter_open(app: &AppHandle, at: Place) {
    // (there already)
    if WANTED.load(Ordering::SeqCst) != 0 && app.get_webview_window(PRESENTER).is_some() {
        return;
    }
    *VIEW_AT.lock().unwrap_or_else(|e| e.into_inner()) = Some(at);
    let talk = TALKS.fetch_add(1, Ordering::SeqCst) + 1;
    WANTED.store(talk, Ordering::SeqCst);
    let wanted = move || WANTED.load(Ordering::SeqCst) == talk;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // (the last talk's on its way out: two cannot have one label)
        for _ in 0..30 {
            if !wanted() || app.get_webview_window(PRESENTER).is_none() {
                break;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        if !wanted() {
            return;
        }
        let at = view_at().unwrap_or(at);
        match presenter_window(&app, at) {
            // (the talk over meanwhile)
            Ok(view) if !wanted() => drop(view.destroy()),
            // (the screens swapped meanwhile)
            Ok(view) => {
                if let Some(now) = view_at().filter(|&now| now != at) {
                    let _ = presenter_put(&view, now);
                }
            }
            Err(e) => crate::logfile::line("meno", &format!("the presenter's view could not be opened: {e}")),
        }
    });
}

/// The window itself: bare, over all of its screen, dark until its page is; the keys left with the talk's.
fn presenter_window(app: &AppHandle, at: Place) -> tauri::Result<WebviewWindow> {
    let view = tauri::WebviewWindowBuilder::new(app, PRESENTER, tauri::WebviewUrl::App("presenter.html".into()))
        .title("Meno: presenter's view")
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .closable(false)
        .skip_taskbar(true)
        .focused(false)
        .background_color(tauri::window::Color(GROUND.0, GROUND.1, GROUND.2, 255));
    #[cfg(target_os = "macos")]
    let view = view.position(at.x, at.y).inner_size(at.w, at.h).build()?;
    #[cfg(not(target_os = "macos"))]
    let view = {
        // (each screen may have a scale of its own: put there by its own pixels, and only then shown)
        let view = view.visible(false).build()?;
        presenter_put(&view, at)?;
        view.show()?;
        view
    };
    Ok(view)
}

/// The presenter's view put over all of a screen.
fn presenter_put(view: &WebviewWindow, at: Place) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    {
        view.set_position(tauri::LogicalPosition::new(at.x, at.y))?;
        view.set_size(tauri::LogicalSize::new(at.w, at.h))
    }
    #[cfg(not(target_os = "macos"))]
    {
        view.set_position(PhysicalPosition::new(at.x as i32, at.y as i32))?;
        view.set_size(PhysicalSize::new(at.w as u32, at.h as u32))
    }
}

/// The presenter's view's ground: gh-black (src/App.css).
const GROUND: (u8, u8, u8) = (31, 35, 40);

/// The presenter's view closed, or not opened after all: the talk over, or its window gone or loaded anew.
pub fn presenter_gone(app: &AppHandle) {
    WANTED.store(0, Ordering::SeqCst);
    *VIEW_AT.lock().unwrap_or_else(|e| e.into_inner()) = None;
    if let Some(view) = app.get_webview_window(PRESENTER) {
        let _ = view.destroy();
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::{define_class, msg_send, MainThreadMarker, MainThreadOnly, Message};
    use objc2_app_kit::{NSApplication, NSApplicationPresentationOptions as Options, NSBackingStoreType, NSColor, NSResponder, NSScreen, NSView, NSWindow, NSWindowStyleMask};
    use objc2_foundation::{NSObject, NSString};
    use std::cell::RefCell;

    use super::{from_top, Place};
    use crate::screens::{self, Choice, Screen};

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        /// Whether a display is the computer's own.
        fn CGDisplayIsBuiltin(display: u32) -> u32;
        /// Its maker, its make and its own number, as it says itself.
        fn CGDisplayVendorNumber(display: u32) -> u32;
        fn CGDisplayModelNumber(display: u32) -> u32;
        fn CGDisplaySerialNumber(display: u32) -> u32;
    }

    /// A screen's name, to be known by again, and whether it is the computer's own.
    fn told(screen: &NSScreen) -> (String, bool) {
        // SAFETY: a screen's description is a dictionary, its "NSScreenNumber" an NSNumber: the display's id, which the calls below only read by.
        unsafe {
            let said: Retained<AnyObject> = msg_send![screen, deviceDescription];
            let id: Option<Retained<AnyObject>> = msg_send![&*said, objectForKey: &*NSString::from_str("NSScreenNumber")];
            let Some(id) = id else { return (String::new(), false) };
            let id: u32 = msg_send![&*id, unsignedIntValue];
            (format!("{:x}-{:x}-{:x}", CGDisplayVendorNumber(id), CGDisplayModelNumber(id), CGDisplaySerialNumber(id)), CGDisplayIsBuiltin(id) != 0)
        }
    }

    /// All of a screen, of all there are: the first is the one the desktop is measured from, its height from the bottom up.
    fn over(screen: &NSScreen, all: &[Retained<NSScreen>]) -> Place {
        let (first, own) = (all[0].frame(), screen.frame());
        Place { x: own.origin.x, y: from_top(first.size.height, own.origin.y, own.size.height), w: own.size.width, h: own.size.height }
    }

    /// The audience's screen and where the presenter's view goes, with a second screen (screens.rs).
    fn apart(here: &NSScreen, kept: &[Choice], mtm: MainThreadMarker) -> Option<(Retained<NSScreen>, Place)> {
        let all = NSScreen::screens(mtm).to_vec();
        let (names, own): (Vec<String>, Vec<bool>) = all.iter().map(|s| told(s)).unzip();
        let screens: Vec<Screen> = all.iter().zip(own).enumerate().map(|(i, (s, built_in))| Screen { built_in, first: i == 0, here: s.frame() == here.frame() }).collect();
        let (audience, own) = screens::chosen(&screens, &names, kept)?;
        Some((all[audience].clone(), over(&all[own], &all)))
    }

    /// The talk's window put where the presenter's view is, over all of that screen: its top inset, where the view goes - the screen the
    /// talk's was on -, and the two so chosen, to be kept. None, with no such view, or one of the two gone.
    pub fn swapped() -> Option<(f64, Place, Option<Choice>)> {
        let mtm = MainThreadMarker::new()?;
        TALK.with(|t| {
            let mut t = t.borrow_mut();
            let talk = t.as_mut()?;
            let all = NSScreen::screens(mtm).to_vec();
            let (here, view) = (talk.window.screen()?, talk.view?);
            let from = all.iter().position(|s| s.frame() == here.frame())?;
            let to = all.iter().position(|s| over(s, &all) == view).filter(|&to| to != from)?;
            talk.window.setFrame_display(all[to].frame(), true);
            let at = over(&all[from], &all);
            talk.view = Some(at);
            let names: Vec<String> = all.iter().map(|s| told(s).0).collect();
            Some((all[to].safeAreaInsets().top, at, screens::choice(&names, to, from)))
        })
    }

    define_class!(
        // SAFETY: NSWindow may be subclassed; this adds no instance
        // variables and does not implement Drop.
        #[unsafe(super(NSWindow, NSResponder, NSObject))]
        #[thread_kind = MainThreadOnly]
        #[name = "MenoTalkWindow"]
        struct TalkWindow;

        impl TalkWindow {
            // (borderless, yet the talk's keys its own)
            #[unsafe(method(canBecomeKeyWindow))]
            fn can_become_key(&self) -> bool {
                true
            }

            #[unsafe(method(canBecomeMainWindow))]
            fn can_become_main(&self) -> bool {
                true
            }
        }
    );

    struct Talk {
        window: Retained<TalkWindow>,
        /// The window the page was given over from - the webview's own, to which it goes back.
        main: Retained<NSWindow>,
        options: Options,
        /// Where the presenter's view is.
        view: Option<Place>,
    }

    thread_local! {
        static TALK: RefCell<Option<Talk>> = const { RefCell::new(None) };
    }

    /// The page given over to a window of a talk's own over the whole of
    /// its screen - borderless, its corners square, over the notch's band
    /// too, the menu bar and Dock hidden, as slides software plays a talk -
    /// and back to its own window, whose look is never touched (changing it
    /// left the page deaf to the pointer's moves). With a second screen, over
    /// the audience's. The screen's top inset that a slide keeps clear of, in
    /// points, and where the presenter's view goes, if there is one; none on
    /// the way back.
    pub fn talk_window(w: &tauri::webview::PlatformWebview, on: bool, kept: &[Choice]) -> (f64, Option<Place>) {
        const NONE: (f64, Option<Place>) = (0.0, None);
        let Some(mtm) = MainThreadMarker::new() else { return NONE };
        let app = NSApplication::sharedApplication(mtm);
        // SAFETY: on the main thread, where with_webview calls this; the
        // window and its WKWebView are the webview's, alive while it is -
        // while a talk is given, the window is the talk's.
        let (now, page) = unsafe { (&*(w.ns_window() as *const NSWindow), &*(w.inner() as *const NSView)) };
        TALK.with(|t| {
            let mut t = t.borrow_mut();
            if on {
                if let Some(talk) = t.as_ref() {
                    return talk.window.screen().map_or(NONE, |s| (s.safeAreaInsets().top, talk.view));
                }
                let main = now.retain();
                let (Some(screen), Some(content)) = (main.screen(), main.contentView()) else { return NONE };
                let (screen, view) = apart(&screen, kept, mtm).map_or((screen, None), |(audience, view)| (audience, Some(view)));
                // SAFETY: the designated initialiser, with arguments of the types it takes.
                let window: Retained<TalkWindow> = unsafe {
                    msg_send![TalkWindow::alloc(mtm), initWithContentRect: screen.frame(), styleMask: NSWindowStyleMask::Borderless, backing: NSBackingStoreType::Buffered, defer: false]
                };
                unsafe { window.setReleasedWhenClosed(false) };
                window.setBackgroundColor(Some(&NSColor::blackColor()));
                main.setContentView(Some(&NSView::new(mtm)));
                window.setContentView(Some(&content));
                let options = app.presentationOptions();
                app.setPresentationOptions(Options::HideDock | Options::HideMenuBar);
                window.makeKeyAndOrderFront(None);
                window.makeFirstResponder(Some(page));
                let top = screen.safeAreaInsets().top;
                *t = Some(Talk { window, main, options, view });
                (top, view)
            } else if let Some(talk) = t.take() {
                let main = &talk.main;
                if let Some(content) = talk.window.contentView() {
                    talk.window.setContentView(Some(&NSView::new(mtm)));
                    main.setContentView(Some(&content));
                }
                main.makeKeyAndOrderFront(None);
                main.makeFirstResponder(Some(page));
                talk.window.orderOut(None);
                app.setPresentationOptions(talk.options);
                NONE
            } else {
                NONE
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_screen_s_top_is_measured_down_from_the_first_s() {
        // (the first screen 900 high: itself; one of 1080 beside it, their bottoms level; one above it; one below)
        assert_eq!(from_top(900.0, 0.0, 900.0), 0.0);
        assert_eq!(from_top(900.0, 0.0, 1080.0), -180.0);
        assert_eq!(from_top(900.0, 900.0, 1080.0), -1080.0);
        assert_eq!(from_top(900.0, -1080.0, 1080.0), 900.0);
    }

    #[test]
    fn of_the_system_s_permissions_the_presenter_s_view_has_events_alone() {
        let read = |f: &str| -> serde_json::Value { serde_json::from_str(&std::fs::read_to_string(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join(f)).unwrap()).unwrap() };
        let of = read("capabilities/presenter.json");
        assert_eq!(of["windows"], serde_json::json!([PRESENTER]));
        assert_eq!(of["permissions"], serde_json::json!(["core:event:allow-listen", "core:event:allow-unlisten", "core:event:allow-emit-to"]));
        let named = read("tauri.conf.json")["app"]["security"]["capabilities"].clone();
        assert!(named.as_array().unwrap().contains(&of["identifier"]));
        // (and no other capability is its)
        for other in ["capabilities/default.json", "capabilities/main.json"] {
            assert_eq!(read(other)["windows"], serde_json::json!(["main"]));
        }
        // (Meno's own commands are the main window's: all there are, by one permission that build.rs makes)
        assert!(read("capabilities/main.json")["permissions"].as_array().unwrap().contains(&serde_json::json!("every-command")));
        let every = include_str!(concat!(env!("OUT_DIR"), "/page-commands/every-command.toml"));
        let list = include_str!("lib.rs").split_once("generate_handler![").unwrap().1.split_once("\n        ]").unwrap().0;
        for command in ["present_window", "present_swap"] {
            assert!(list.contains(&format!("present::{command},")) && every.contains(&format!("{command:?}")));
        }
        assert_eq!(every.matches('"').count() / 2, list.lines().filter(|l| !l.trim().is_empty() && !l.trim().starts_with("//")).count() + 2);
    }
}
