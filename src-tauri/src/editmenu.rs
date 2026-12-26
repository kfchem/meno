//! The app menu's Edit > Undo and Redo, on macOS. Tauri's own items send the
//! system's `undo:` to the web view, which undoes only what the web view
//! itself edits - a text field - and nothing of the workspace, which keeps its
//! history in the page (Cmd+Z and Cmd+Shift+Z reach it as keys). So the two
//! items are Meno's: choosing one tells the page (`edit-menu`, "undo" or
//! "redo"), which does what the key does (src/lib/doc/editMenu.ts), and the
//! page tells the menu which of them has anything to do and what it would
//! take back or do again (`edit_menu_state`), the other greyed.
//!
//! File > Close Window, too, is Meno's: its key, Cmd+W, closes the tab in
//! front, as the tab's x does (`edit-menu`, "close"; src/lib/doc/closeTab.ts),
//! and it says so - "Close Tab" - while there are several (`close_menu_state`);
//! with one, it closes the window. Another window in front - the presenter's,
//! a panel of the system's - is closed by it as before. Window > Close Window
//! closes the window, whatever its tabs, and has no key. Every other item is
//! Tauri's default menu as it is.
//!
//! Windows and Linux show no app menu: there is nothing here for them, and
//! the command only accepts what the page tells it.

use tauri::AppHandle;
#[cfg(target_os = "macos")]
use tauri::{
    menu::{Menu, MenuItem, MenuItemBuilder, MenuItemKind},
    Emitter, Manager,
};

/// The id of the Undo item, and of the Redo item.
#[cfg(any(target_os = "macos", test))]
pub const UNDO_ID: &str = "meno-edit-undo";
#[cfg(any(target_os = "macos", test))]
pub const REDO_ID: &str = "meno-edit-redo";

/// The id of File > Close Tab (Close Window, with one tab), and of Window > Close Window.
#[cfg(any(target_os = "macos", test))]
pub const CLOSE_ID: &str = "meno-file-close";
#[cfg(any(target_os = "macos", test))]
pub const CLOSE_WINDOW_ID: &str = "meno-window-close";

/// The words of the item that closes the tab in front: the window's, where that tab is all there is.
#[cfg(any(target_os = "macos", test))]
pub fn close_text(tabs: usize) -> &'static str {
    if tabs > 1 {
        "Close Tab"
    } else {
        "Close Window"
    }
}

/// The command an item of this menu id is, as the page is told it: none for any other item.
#[cfg(any(target_os = "macos", test))]
pub fn command_of(id: &str) -> Option<&'static str> {
    match id {
        UNDO_ID => Some("undo"),
        REDO_ID => Some("redo"),
        CLOSE_ID => Some("close"),
        _ => None,
    }
}

/// An item's words: "Undo" or "Redo" alone, or with the step's name after it. An "&" is doubled, a menu's mark for a letter's underline.
#[cfg(any(target_os = "macos", test))]
pub fn item_text(verb: &str, step: Option<&str>) -> String {
    match step.map(str::trim).filter(|s| !s.is_empty()) {
        Some(step) => format!("{verb} {}", step.replace('&', "&&")),
        None => verb.to_string(),
    }
}

/// The two items, kept to be told which can do anything.
#[cfg(target_os = "macos")]
pub struct EditItems {
    undo: MenuItem<tauri::Wry>,
    redo: MenuItem<tauri::Wry>,
}

/// The item that closes the tab in front, kept to be told what it says.
#[cfg(target_os = "macos")]
pub struct CloseItem(MenuItem<tauri::Wry>);

/// Tauri's default menu, its two Close Window items Meno's (`close_items`), its Edit menu's Undo and Redo taken out for Meno's (at the same places, with the same keys). Left as Tauri has it where the Edit menu is not as it is expected.
#[cfg(target_os = "macos")]
pub fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::default(app)?;
    close_items(app, &menu)?;
    for kind in menu.items()? {
        let MenuItemKind::Submenu(edit) = kind else { continue };
        if edit.text()? != "Edit" {
            continue;
        }
        let items = edit.items()?;
        let is = |at: usize, text: &str| matches!(items.get(at), Some(MenuItemKind::Predefined(p)) if p.text().is_ok_and(|t| t == text));
        if !(is(0, "Undo") && is(1, "Redo")) {
            break;
        }
        let undo = MenuItemBuilder::with_id(UNDO_ID, "Undo").accelerator("CmdOrCtrl+Z").build(app)?;
        let redo = MenuItemBuilder::with_id(REDO_ID, "Redo").accelerator("CmdOrCtrl+Shift+Z").build(app)?;
        edit.remove(&items[0])?;
        edit.remove(&items[1])?;
        edit.insert(&undo, 0)?;
        edit.insert(&redo, 1)?;
        app.manage(EditItems { undo, redo });
        break;
    }
    Ok(menu)
}

/// The File and Window menus' Close Window made Meno's, each at its place: File's with the key, for the tab in front, Window's with none, for the window. A menu without one is left as Tauri has it.
#[cfg(target_os = "macos")]
fn close_items(app: &AppHandle, menu: &Menu<tauri::Wry>) -> tauri::Result<()> {
    for kind in menu.items()? {
        let MenuItemKind::Submenu(sub) = kind else { continue };
        let name = sub.text()?;
        if name != "File" && name != "Window" {
            continue;
        }
        let items = sub.items()?;
        // (its words hold the mark of the letter underlined on other systems)
        let at = items.iter().position(|i| matches!(i, MenuItemKind::Predefined(p) if p.text().is_ok_and(|t| t.replace('&', "") == "Close Window")));
        let Some(at) = at else { continue };
        let own = if name == "File" {
            MenuItemBuilder::with_id(CLOSE_ID, close_text(1)).accelerator("CmdOrCtrl+W").build(app)?
        } else {
            MenuItemBuilder::with_id(CLOSE_WINDOW_ID, close_text(1)).build(app)?
        };
        sub.remove(&items[at])?;
        sub.insert(&own, at)?;
        if name == "File" {
            app.manage(CloseItem(own));
        }
    }
    Ok(())
}

/// The window in front closed as the system's own Close Window closes it: asked first, as its red button asks.
#[cfg(target_os = "macos")]
fn close_in_front() {
    use objc2::{sel, MainThreadMarker};
    let Some(mtm) = MainThreadMarker::new() else { return };
    // SAFETY: `performClose:` takes the sender alone, and none is one.
    unsafe { objc2_app_kit::NSApplication::sharedApplication(mtm).sendAction_to_from(sel!(performClose:), None, None) };
}

/// A chosen item of the menu told to the page, if it is Undo, Redo or the tab's Close - this last only with Meno's own window in front, any other being closed itself.
#[cfg(target_os = "macos")]
pub fn chosen(app: &AppHandle, id: &str) {
    let in_front = || app.get_webview_window("main").is_some_and(|w| w.is_focused().unwrap_or(false));
    if id == CLOSE_WINDOW_ID || (id == CLOSE_ID && !in_front()) {
        close_in_front();
        return;
    }
    if let Some(command) = command_of(id) {
        let _ = app.emit_to("main", "edit-menu", command);
    }
}

/// Which of Undo and Redo can do anything, and the name of the step each would take, as the page says: the other is greyed. No menu of this kind (not macOS, or Tauri's menu was not as expected): nothing to do.
#[tauri::command]
pub fn edit_menu_state(
    app: AppHandle,
    undo: bool,
    redo: bool,
    undo_name: Option<String>,
    redo_name: Option<String>,
) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    if let Some(items) = app.try_state::<EditItems>() {
        items
            .undo
            .set_text(item_text("Undo", undo_name.as_deref()))
            .map_err(|e| e.to_string())?;
        items
            .redo
            .set_text(item_text("Redo", redo_name.as_deref()))
            .map_err(|e| e.to_string())?;
        items.undo.set_enabled(undo).map_err(|e| e.to_string())?;
        items.redo.set_enabled(redo).map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (&app, undo, redo, undo_name, redo_name);
    Ok(())
}

/// How many tabs the window has, as the page says: the item with the key says what it closes. No menu of this kind: nothing to do.
#[tauri::command]
pub fn close_menu_state(app: AppHandle, tabs: usize) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    if let Some(item) = app.try_state::<CloseItem>() {
        item.0.set_text(close_text(tabs)).map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (&app, tabs);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_the_step_after_the_verb() {
        assert_eq!(item_text("Undo", Some("Move")), "Undo Move");
        assert_eq!(item_text("Redo", Some("Clean-up")), "Redo Clean-up");
        assert_eq!(item_text("Undo", Some("A & B")), "Undo A && B");
        assert_eq!(item_text("Undo", None), "Undo");
        assert_eq!(item_text("Redo", Some("  ")), "Redo");
    }

    #[test]
    fn says_what_it_closes() {
        assert_eq!(close_text(1), "Close Window");
        assert_eq!(close_text(2), "Close Tab");
        assert_eq!(command_of(CLOSE_ID), Some("close"));
        // (the window's own item is no command of the page's)
        assert_eq!(command_of(CLOSE_WINDOW_ID), None);
    }

    #[test]
    fn names_the_two_items_commands_and_no_other() {
        assert_eq!(command_of(UNDO_ID), Some("undo"));
        assert_eq!(command_of(REDO_ID), Some("redo"));
        assert_eq!(command_of("meno-edit-cut"), None);
        assert_eq!(command_of(""), None);
        assert_ne!(UNDO_ID, REDO_ID);
    }
}
