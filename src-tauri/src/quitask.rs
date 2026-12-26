//! Quitting Meno on macOS - Cmd+Q, the app menu's Quit, the Dock's Quit, and
//! the system asking apps to quit as it logs out or restarts - goes through
//! the question the window's close button asks. All of them reach the app as
//! the system's `terminate:`, which ends the process at once: Tauri hears of
//! none of them (no exit request, no close request), so the page never
//! gets to ask about work not yet saved. Meno answers the system's
//! `applicationShouldTerminate:` itself: with nothing unsaved and no file
//! being written (the page says so whenever it changes; not told, it counts
//! as unsaved) it lets the quit go, as ever; else, the main window open, it
//! says "not now" and closes that window instead - the page then asks, or
//! lets it go, exactly as for the close button - and the app ends as the
//! window is gone (Tauri's own exit, the same as after the close button, so
//! the sidecars and a downloaded update are dealt with once, as ever). An
//! exit Meno asks for itself (`app.exit`, `app.restart`) never passes
//! through `terminate:`, so it is not asked again.
//!
//! Windows and Linux have no such path: the window's close request is the
//! only way the window goes, and it is already the page's to answer.

/// What to do with a request from the system to quit.
#[cfg(any(target_os = "macos", test))]
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Quit {
    /// Not now: close the main window, which asks about unsaved work.
    AskViaWindow,
    /// Quit at once.
    Go,
}

/// A quit request with the main window open and work not saved is the window's to answer; with nothing unsaved (or no window) it goes at once, as it always has - a log out or restart is not interrupted for nothing.
#[cfg(any(target_os = "macos", test))]
pub fn decide(main_window_open: bool, unsaved: bool) -> Quit {
    if main_window_open && unsaved {
        Quit::AskViaWindow
    } else {
        Quit::Go
    }
}

/// The answer to a request to quit: whether the process ends now. `close` closes the main window, and gives whether it could: a window that cannot be closed asks nothing, and lets the quit go. Before the process ends, by either way, `leave` sees to the files still being written (underway.rs) - nothing after it does.
#[cfg(any(target_os = "macos", test))]
pub fn goes_now(quit: Quit, close: impl FnOnce() -> bool, leave: impl FnOnce()) -> bool {
    if quit == Quit::AskViaWindow && close() {
        return false;
    }
    leave();
    true
}

/// Whether any tab has work not saved, or a file is being written, as the page last said. Until it says, it is not known, which counts as unsaved.
static UNSAVED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);

/// The page telling whether any tab has unsaved work, or a file is being written, whenever that changes.
#[tauri::command]
pub fn unsaved_state(unsaved: bool) {
    UNSAVED.store(unsaved, std::sync::atomic::Ordering::Relaxed);
}

#[cfg(target_os = "macos")]
mod mac {
    use super::{decide, goes_now, UNSAVED};
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject, Sel};
    use objc2::{ffi, msg_send, sel};
    use std::sync::OnceLock;
    use tauri::{AppHandle, Manager};

    static APP: OnceLock<AppHandle> = OnceLock::new();

    /// The system's NSTerminateCancel and NSTerminateNow.
    const TERMINATE_CANCEL: usize = 0;
    const TERMINATE_NOW: usize = 1;

    extern "C-unwind" fn should_terminate(_this: *mut AnyObject, _sel: Sel, _sender: *mut AnyObject) -> usize {
        let Some(app) = APP.get() else { return TERMINATE_NOW };
        let window = app.get_webview_window("main");
        let quit = decide(window.is_some(), UNSAVED.load(std::sync::atomic::Ordering::Relaxed));
        // (the close request the page listens for, as for the close button)
        if goes_now(quit, || window.is_none_or(|w| w.close().is_ok()), crate::underway::leave) {
            TERMINATE_NOW
        } else {
            TERMINATE_CANCEL
        }
    }

    /// Adds `applicationShouldTerminate:` to the app's delegate (which Tauri's windowing library sets and leaves without it).
    pub fn install(app: &AppHandle) {
        let _ = APP.set(app.clone());
        // SAFETY: the shared application's delegate and its class are read on the main thread (setup runs there); the method added has the signature the system calls it with (NSUInteger result, self, selector, sender).
        unsafe {
            let Some(ns_app) = AnyClass::get(c"NSApplication") else { return };
            let shared: Option<Retained<AnyObject>> = msg_send![ns_app, sharedApplication];
            let Some(shared) = shared else { return };
            let delegate: Option<Retained<AnyObject>> = msg_send![&*shared, delegate];
            let Some(delegate) = delegate else { return };
            let class = delegate.class() as *const AnyClass as *mut AnyClass;
            let imp = std::mem::transmute::<extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> usize, unsafe extern "C-unwind" fn()>(should_terminate);
            let _ = ffi::class_addMethod(class, sel!(applicationShouldTerminate:), imp, c"Q@:@".as_ptr());
        }
    }
}

/// Meno's answer to the system's quit request, from now on (macOS; nothing elsewhere).
#[cfg(target_os = "macos")]
pub fn install(app: &tauri::AppHandle) {
    mac::install(app);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_quit_with_unsaved_work_and_the_window_open_is_asked_by_the_window() {
        assert_eq!(decide(true, true), Quit::AskViaWindow);
    }

    #[test]
    fn a_quit_with_nothing_unsaved_goes_at_once() {
        assert_eq!(decide(true, false), Quit::Go);
    }

    #[test]
    fn a_quit_with_no_window_goes_at_once() {
        assert_eq!(decide(false, true), Quit::Go);
        assert_eq!(decide(false, false), Quit::Go);
    }

    /// What a quit does, in its order: the window asked to close, `closes` saying whether it can; the files being written seen to; the process ended.
    fn done(quit: Quit, closes: bool) -> Vec<&'static str> {
        let did = std::cell::RefCell::new(Vec::new());
        let close = || {
            did.borrow_mut().push("close");
            closes
        };
        if goes_now(quit, close, || did.borrow_mut().push("leave")) {
            did.borrow_mut().push("end");
        }
        did.into_inner()
    }

    #[test]
    fn a_file_being_written_is_seen_to_before_the_process_ends_by_every_way_a_quit_goes() {
        assert_eq!(done(Quit::Go, true), ["leave", "end"]);
        assert_eq!(done(Quit::AskViaWindow, false), ["close", "leave", "end"], "the window cannot be closed");
        assert_eq!(done(Quit::AskViaWindow, true), ["close"], "the window asks, and Meno goes on");
    }
}
