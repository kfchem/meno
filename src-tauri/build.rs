use std::path::PathBuf;

/// The page's commands, as src/lib.rs hands them to Tauri (`generate_handler!`): each by its last name.
fn commands() -> Vec<String> {
    let source = std::fs::read_to_string("src/lib.rs").expect("src/lib.rs");
    let list = source.split_once("generate_handler![").expect("generate_handler! in src/lib.rs").1;
    let list = list.split_once("\n        ]").expect("the end of generate_handler!").0;
    let lines = list.lines().map(|l| l.split("//").next().unwrap_or("").trim()).filter(|l| !l.is_empty() && !l.starts_with('#'));
    lines.flat_map(|l| l.split(',')).map(str::trim).filter(|c| !c.is_empty()).map(|c| c.rsplit("::").next().unwrap_or(c).to_owned()).collect()
}

/// One permission for all of them, `every-command`, made anew from that list: the main window's (capabilities/main.json). With it there,
/// Tauri asks of every window whether a command is its own to call, and the presenter's view (capabilities/presenter.json) has none.
fn main() {
    println!("cargo:rerun-if-changed=src/lib.rs");
    let dir = PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR")).join("page-commands");
    std::fs::create_dir_all(&dir).expect("the commands' folder");
    let names: Vec<String> = commands().iter().map(|c| format!("{c:?}")).collect();
    let file = format!("[[permission]]\nidentifier = \"every-command\"\ndescription = \"Every command Meno has for its page.\"\ncommands.allow = [{}]\n", names.join(", "));
    std::fs::write(dir.join("every-command.toml"), file).expect("the commands' permission");
    let pattern: &'static str = Box::leak(dir.join("*.toml").to_string_lossy().into_owned().into_boxed_str());
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().permissions_path_pattern(pattern))).expect("Meno's build");
}
