import { appLocalDataDir, join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { BaseDirectory, exists, mkdir, readTextFile } from "@tauri-apps/plugin-fs";
import { arch, platform } from "@tauri-apps/plugin-os";
import type { InstalledPlugin } from "../../plugins/known";
import type { FilesState } from "../../pyEnv";
import type { Computer, Plugins, WorkerLine } from "../types";
import { writeAppFile } from "./appFile";
import type { Transport } from "./transport";

/** Meno's local data folder: a plugin's files, its environment and the records of it are there. */
const LOCAL = { baseDir: BaseDirectory.AppLocalData };

/** The shell has it from its start, and it never changes: read once, as the platform is made. */
function computer(): Computer | null {
  try {
    return { system: platform(), processor: arch() };
  } catch {
    return null;
  }
}

/**
 * Plugins on this computer: got and put in place (src-tauri/src/catalogue.rs,
 * installed.rs, plugfiles.rs), their environments made (lib.rs), their
 * workers run (ext.rs), the programs they run found (jobs.rs), a model's
 * key kept (model.rs).
 */
export const plugins = (shell: Transport): Plugins => ({
  computer: computer(),
  async inPlace() {
    // (asked a moment after it is called, once the shell's package is looked up: as Meno starts, Settings' file is asked for first)
    await import("@tauri-apps/api/core");
    return shell.call<InstalledPlugin[]>("plugins_installed");
  },
  setUpBefore: () => shell.call<string[]>("plugins_set_up_before"),
  listed: (fetch) => shell.call("catalogue_get", { fetch }),
  stage: (id, version) => shell.call<{ stage: string; manifest: string }>("plugin_stage", { id, version }),
  commit: (stage) => shell.call("plugin_commit", { stage }),
  discard: (stage) => shell.call("plugin_discard", { stage }),
  removeFiles: (id) => shell.call("plugin_files_remove", { id }),
  filesOf: (plugin, through) => shell.call<FilesState>("plugin_files", { plugin, fetch: false, ...(through ? {} : { through }) }),
  fetchFiles: (plugin, hosts) => shell.call<FilesState>("plugin_files", { plugin, fetch: true, hosts }),
  onFiles: (heard) => shell.listen<{ plugin: string; done: number; total: number }>("plugin-files:progress", heard),
  isThere: (at) => exists(at, LOCAL),
  text: (at) => readTextFile(at, LOCAL),
  // (with the folder it is in, where that is not there yet: the local data folder, the first time)
  makeFolder: (at) => mkdir(at, { ...LOCAL, recursive: true }),
  keep: (at, text) => writeAppFile(shell, at, text, "local"),
  pathOf: async (at) => join(await appLocalDataDir(), at),
  pythonOf: (env) => shell.call<string>("py_env_python_path_uv", { payload: env }),
  setUp: (env, hosts) => shell.call(env.host === "pixi" ? "py_env_setup_pixi" : "py_env_setup_uv", { payload: { ...env, hosts } }),
  setUpFromHere: (env) => shell.call<boolean>("py_env_setup_uv_here", { payload: env }),
  stopSetUp: (purpose) => shell.call("py_env_setup_stop", { purpose }),
  removeEnv: (env) => shell.call("py_env_remove", { payload: env }),
  start: (entry, args) => shell.call<string>("ext_spawn_sidecar", { payload: { entry, args } }),
  // (each told as JSON in a text)
  onSaid: (heard) => shell.listen<string>("ext:stdout", (line) => heard(JSON.parse(line) as WorkerLine)),
  onComplaint: (heard) => shell.listen<string>("ext:stderr", (line) => heard(JSON.parse(line) as WorkerLine)),
  onGone: (heard) => shell.listen<string>("ext:exit", (gone) => heard((JSON.parse(gone) as { id: string }).id)),
  hand: (id, data) => shell.call("ext_stdin", { id, data }),
  converse: (id, request) => shell.call("ext_converse", { id, request }),
  kill: (id, takenBack) => shell.call("ext_kill", { id, ...(takenBack ? { takenBack } : {}) }),
  keepAwake: (held) => shell.call("worker_awake", { held }),
  programWhere: (program) => shell.call("program_where", program),
  async askProgram(title) {
    const picked = await open({ title, multiple: false, directory: false });
    return typeof picked === "string" ? picked : null;
  },
  keyHeld: (plugin) => shell.call<boolean>("model_key_held", { plugin }),
  keepKey: (plugin, key) => shell.call("model_key_set", { plugin, key }),
  forgetKey: (plugin) => shell.call("model_key_forget", { plugin }),
});
