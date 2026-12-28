//! Which of a computer's screens is whose in a talk (docs/PRESENTING.md, *The presenter's view*): the presenter's is the computer's
//! own, where the system says which that is; and once the two were swapped by hand, it is as they were left for as long as the same
//! screens are there - kept on this computer, in `talk-screens.json` beside the window's state, never in a workspace's file.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// A screen as a talk's two are chosen by: whether it is the computer's own, the desktop's first, and the one Meno's window is on.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Screen {
    pub built_in: bool,
    pub first: bool,
    pub here: bool,
}

/// Of these screens the audience's and the presenter's, by their places in the list; none, where there is one alone. The presenter's is
/// the computer's own, or - with none known for that - the desktop's first; the audience's the one the window is on, where that is
/// another, else the first that is.
fn guessed(screens: &[Screen]) -> Option<(usize, usize)> {
    if screens.len() < 2 {
        return None;
    }
    let own = screens.iter().position(|s| s.built_in).or_else(|| screens.iter().position(|s| s.first)).unwrap_or(0);
    let audience = screens.iter().position(|s| s.here).filter(|&i| i != own).unwrap_or(if own == 0 { 1 } else { 0 });
    Some((audience, own))
}

/// Whose two of a set of screens were, as they were last swapped: each screen by its name.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Choice {
    /// All that were there, in the order of their names.
    screens: Vec<String>,
    audience: String,
    presenter: String,
}

/// The names told apart, where two screens have one.
fn apart(names: &[String]) -> Vec<String> {
    let nth = |i: usize| names[..i].iter().filter(|n| **n == names[i]).count() + 1;
    names.iter().enumerate().map(|(i, n)| if nth(i) == 1 { n.clone() } else { format!("{n} ({})", nth(i)) }).collect()
}

fn set_of(names: &[String]) -> Vec<String> {
    let mut all = apart(names);
    all.sort();
    all
}

/// The audience's screen and the presenter's, by their places: as these were last swapped to (`kept`), else as `guessed`. `names`, each one's.
pub fn chosen(screens: &[Screen], names: &[String], kept: &[Choice]) -> Option<(usize, usize)> {
    let guess = guessed(screens)?;
    let set = set_of(names);
    let of = apart(names);
    let at = |name: &str| of.iter().position(|n| n == name);
    let last = kept.iter().find(|c| c.screens == set).and_then(|c| at(&c.audience).zip(at(&c.presenter)));
    Some(last.filter(|(a, p)| a != p).unwrap_or(guess))
}

/// These screens swapped to, to be kept; none, where one of them has no name to be known by again.
pub fn choice(names: &[String], audience: usize, presenter: usize) -> Option<Choice> {
    let of = apart(names);
    (!names.iter().any(|n| n.trim().is_empty())).then(|| Choice { screens: set_of(names), audience: of[audience].clone(), presenter: of[presenter].clone() })
}

/// How many sets of screens are kept, the last swapped first.
const KEPT: usize = 32;

fn file(data: &Path) -> PathBuf {
    data.join("talk-screens.json")
}

/// What was kept; nothing, where there is none or it cannot be read.
pub fn kept(data: &Path) -> Vec<Choice> {
    std::fs::read_to_string(file(data)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

/// One more kept, in the place of the last of its screens.
pub fn keep(data: &Path, choice: Choice) -> std::io::Result<()> {
    let others = kept(data).into_iter().filter(|c| c.screens != choice.screens);
    let all: Vec<Choice> = std::iter::once(choice.clone()).chain(others).take(KEPT).collect();
    std::fs::create_dir_all(data)?;
    crate::savefile::write_whole(&file(data), serde_json::to_string(&all).map_err(std::io::Error::other)?.as_bytes())
}

/// Whether a screen on this connector is the computer's own, as Linux names connectors: eDP-1, LVDS-1, DSI-1.
#[cfg(any(test, target_os = "linux"))]
fn own_connector(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    ["edp", "lvds", "dsi"].iter().any(|own| name.strip_prefix(own).is_some_and(|rest| rest.is_empty() || rest.starts_with('-') || rest.starts_with(|c: char| c.is_ascii_digit())))
}

/// Each monitor's name, to be known by again, and whether it is the computer's own: none is, where the system does not say.
#[cfg_attr(target_os = "macos", allow(dead_code))]
pub fn told(monitors: &[tauri::Monitor]) -> Vec<(String, bool)> {
    #[cfg(windows)]
    let displays = windows::displays();
    monitors
        .iter()
        .map(|m| {
            let name = m.name().cloned().unwrap_or_default();
            #[cfg(windows)]
            let told = displays.iter().find(|d| d.0 == name).map_or((name.clone(), false), |d| (d.1.clone(), displays.iter().any(|x| x.0 == name && x.2)));
            #[cfg(target_os = "linux")]
            let told = (name.clone(), own_connector(&name));
            #[cfg(not(any(windows, target_os = "linux")))]
            let told = (name, false);
            told
        })
        .collect()
}

#[cfg(windows)]
mod windows {
    use std::mem::{size_of, zeroed};
    use windows_sys::Win32::Devices::Display::{
        DisplayConfigGetDeviceInfo, GetDisplayConfigBufferSizes, QueryDisplayConfig, DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME, DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME, DISPLAYCONFIG_DEVICE_INFO_HEADER,
        DISPLAYCONFIG_MODE_INFO, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_DISPLAYPORT_EMBEDDED, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_INTERNAL, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_LVDS, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_UDI_EMBEDDED,
        DISPLAYCONFIG_PATH_INFO, DISPLAYCONFIG_SOURCE_DEVICE_NAME, DISPLAYCONFIG_TARGET_DEVICE_NAME, QDC_ONLY_ACTIVE_PATHS,
    };

    fn text(wide: &[u16]) -> String {
        String::from_utf16_lossy(&wide[..wide.iter().position(|&c| c == 0).unwrap_or(wide.len())])
    }

    /// The monitors in use: the name the desktop has for each (\\.\DISPLAY1), the monitor's own, and whether it is the computer's own screen.
    pub fn displays() -> Vec<(String, String, bool)> {
        let (mut paths, mut modes) = (0u32, 0u32);
        // SAFETY: plain data, for which all zeros is a value; each call is given room as long as it is told, and each request its own size.
        unsafe {
            if GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut paths, &mut modes) != 0 {
                return Vec::new();
            }
            let mut path: Vec<DISPLAYCONFIG_PATH_INFO> = vec![zeroed(); paths as usize];
            let mut mode: Vec<DISPLAYCONFIG_MODE_INFO> = vec![zeroed(); modes as usize];
            if QueryDisplayConfig(QDC_ONLY_ACTIVE_PATHS, &mut paths, path.as_mut_ptr(), &mut modes, mode.as_mut_ptr(), std::ptr::null_mut()) != 0 {
                return Vec::new();
            }
            path.truncate(paths as usize);
            path.iter()
                .filter_map(|p| {
                    let mut source: DISPLAYCONFIG_SOURCE_DEVICE_NAME = zeroed();
                    source.header = DISPLAYCONFIG_DEVICE_INFO_HEADER { r#type: DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME, size: size_of::<DISPLAYCONFIG_SOURCE_DEVICE_NAME>() as u32, adapterId: p.sourceInfo.adapterId, id: p.sourceInfo.id };
                    let mut target: DISPLAYCONFIG_TARGET_DEVICE_NAME = zeroed();
                    target.header = DISPLAYCONFIG_DEVICE_INFO_HEADER { r#type: DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME, size: size_of::<DISPLAYCONFIG_TARGET_DEVICE_NAME>() as u32, adapterId: p.targetInfo.adapterId, id: p.targetInfo.id };
                    let known = DisplayConfigGetDeviceInfo((&mut source as *mut DISPLAYCONFIG_SOURCE_DEVICE_NAME).cast()) == 0 && DisplayConfigGetDeviceInfo((&mut target as *mut DISPLAYCONFIG_TARGET_DEVICE_NAME).cast()) == 0;
                    let own = [DISPLAYCONFIG_OUTPUT_TECHNOLOGY_INTERNAL, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_DISPLAYPORT_EMBEDDED, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_UDI_EMBEDDED, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_LVDS].contains(&target.outputTechnology);
                    known.then(|| (text(&source.viewGdiDeviceName), text(&target.monitorDevicePath), own))
                })
                .collect()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const BUILT_IN: Screen = Screen { built_in: true, first: false, here: false };
    const OTHER: Screen = Screen { built_in: false, first: false, here: false };
    const fn first(s: Screen) -> Screen {
        Screen { first: true, ..s }
    }
    const fn here(s: Screen) -> Screen {
        Screen { here: true, ..s }
    }
    fn names(of: &[&str]) -> Vec<String> {
        of.iter().map(|n| n.to_string()).collect()
    }

    #[test]
    fn a_talk_on_one_screen_has_no_presenter_s_view() {
        assert_eq!(guessed(&[here(first(BUILT_IN))]), None);
        assert_eq!(guessed(&[]), None);
    }

    #[test]
    fn the_presenter_s_is_the_computer_s_own_wherever_the_window_is() {
        // (the audience's, the presenter's)
        assert_eq!(guessed(&[here(first(BUILT_IN)), OTHER]), Some((1, 0)));
        assert_eq!(guessed(&[first(BUILT_IN), here(OTHER)]), Some((1, 0)));
        // (a laptop with the projector the desktop's first)
        assert_eq!(guessed(&[here(first(OTHER)), BUILT_IN]), Some((0, 1)));
        assert_eq!(guessed(&[first(OTHER), here(BUILT_IN)]), Some((0, 1)));
    }

    #[test]
    fn with_none_known_for_the_computer_s_own_it_is_the_desktop_s_first() {
        // (two monitors on a desk; a Mac with its lid closed)
        assert_eq!(guessed(&[OTHER, here(first(OTHER))]), Some((0, 1)));
        assert_eq!(guessed(&[here(OTHER), first(OTHER)]), Some((0, 1)));
        // (nor a first)
        assert_eq!(guessed(&[OTHER, here(OTHER)]), Some((1, 0)));
    }

    #[test]
    fn of_three_the_audience_s_is_the_one_the_window_is_on() {
        assert_eq!(guessed(&[first(BUILT_IN), OTHER, here(OTHER)]), Some((2, 0)));
        assert_eq!(guessed(&[here(first(BUILT_IN)), OTHER, OTHER]), Some((1, 0)));
        assert_eq!(guessed(&[first(OTHER), BUILT_IN, here(OTHER)]), Some((2, 1)));
    }

    #[test]
    fn swapped_they_are_so_for_the_same_screens_in_whatever_order_and_for_no_others() {
        let screens = [first(OTHER), here(OTHER)];
        let (desk, hall) = (names(&["A", "B"]), names(&["A", "C"]));
        assert_eq!(chosen(&screens, &desk, &[]), Some((1, 0)));
        let kept = [choice(&desk, 0, 1).unwrap()];
        assert_eq!(chosen(&screens, &desk, &kept), Some((0, 1)));
        assert_eq!(chosen(&[here(OTHER), first(OTHER)], &names(&["B", "A"]), &kept), Some((1, 0)));
        assert_eq!(chosen(&screens, &hall, &kept), Some((1, 0)));
        assert_eq!(chosen(&[first(OTHER), here(OTHER), OTHER], &names(&["A", "B", "C"]), &kept), Some((1, 0)));
        // (one alone has none, whatever was kept)
        assert_eq!(chosen(&[here(first(OTHER))], &names(&["A"]), &kept), None);
    }

    #[test]
    fn two_screens_of_one_name_are_told_apart_and_one_with_none_is_not_kept() {
        let two = names(&["A", "A"]);
        let kept = [choice(&two, 0, 1).unwrap()];
        assert_eq!(chosen(&[first(OTHER), here(OTHER)], &two, &kept), Some((0, 1)));
        assert_eq!(choice(&names(&["A", ""]), 0, 1), None);
    }

    #[test]
    fn what_is_kept_is_read_again_the_last_of_the_same_screens_alone() {
        let data = std::env::temp_dir().join(format!("meno-screens-{}", std::process::id()));
        assert_eq!(kept(&data), []);
        let (desk, hall) = (names(&["A", "B"]), names(&["A", "C"]));
        for c in [choice(&desk, 0, 1), choice(&hall, 0, 1), choice(&desk, 1, 0)] {
            keep(&data, c.unwrap()).unwrap();
        }
        assert_eq!(kept(&data), [choice(&desk, 1, 0).unwrap(), choice(&hall, 0, 1).unwrap()]);
        std::fs::write(file(&data), "{").unwrap();
        assert_eq!(kept(&data), []);
        std::fs::remove_dir_all(&data).unwrap();
    }

    #[test]
    fn a_laptop_s_own_connectors_are_known_by_their_names() {
        assert_eq!(["eDP-1", "LVDS1", "DSI-1", "edp", "HDMI-1", "DP-2", "DVI-D-1", "DSIX", ""].map(own_connector), [true, true, true, true, false, false, false, false, false]);
    }
}
