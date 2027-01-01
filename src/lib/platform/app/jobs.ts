import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";
import type { Job, JobFolderFiles, JobsFolder, KeptFilesWhere, WrittenBack } from "../../jobs";
import type { Jobs } from "../types";
import { pathOf, targetOf } from "./target";
import type { Transport } from "./transport";

/** The jobs of this computer, run apart from Meno (src-tauri/src/jobs.rs), and their files as a workspace keeps them (src-tauri/src/keptjobs.rs, openedcopy.rs). */
export const jobs = (shell: Transport): Jobs => ({
  start: (ask) => shell.call<string>("job_start", { payload: ask }),
  state: (id) => shell.call<Job>("job_state", { id }),
  list: () => shell.call<Job[]>("jobs_list"),
  log: (id, from) => shell.call<{ text: string; next: number }>("job_log", { id, from }),
  files: (id) => shell.call<string[]>("job_files", { id }),
  read: (id, name) => shell.call<string>("job_read", { id, name }),
  digest: (id) => shell.call<string>("job_digest", { id }),
  folder: async (id) => targetOf(await shell.call<string>("job_folder", { id })),
  stop: (ids) => shell.call<Record<string, string>>("jobs_stop", { ids }),
  stopAlone: (id) => shell.call("job_stop_alone", { id }),
  remove: (id) => shell.call("job_remove", { id }),
  clearFinished: () => shell.call<number>("jobs_clear_finished"),
  trim: (id) => shell.call<number>("job_trim", { id }),
  finishedBytes: () => shell.call<number>("jobs_finished_bytes"),
  programStamp: (path) => shell.call<string>("program_stamp", { path }),
  resources: () => shell.call<{ cores: number; physical: number; memory: number }>("computer_resources"),
  limit: (limits) => shell.call("jobs_limits", limits),
  madeIn: () => shell.call<JobsFolder>("jobs_folder"),
  async askFolder(title) {
    const path = await open({ directory: true, multiple: false, title });
    return typeof path === "string" ? targetOf(path) : null;
  },
  makeIn: (folder) => shell.call<JobsFolder>("jobs_folder_choose", { path: folder && pathOf(folder) }),
  kept: (id, also) => shell.call<JobFolderFiles | null>("job_kept", { id, also }),
  filesWhere: (to, asked, whole) => shell.call("job_files_where", { target: pathOf(to), asked, whole }),
  keptFilesWhere: ({ to, saved, places, asked, lost, whole }) => shell.call<KeptFilesWhere>("kept_files_where", { target: pathOf(to), saved: saved && pathOf(saved), places: places.map(pathOf), asked, lost, whole }),
  setDown: (save, sha256, bytes) => shell.call("job_file_staged", bytes, { save, sha256 }),
  takeAway: (save) => shell.call("job_files_unstaged", { save }),
  copyOpened: (file, { size, mtime }, files) => shell.call<string>("opened_kept", { path: pathOf(file), size, mtime, files }),
  writeBack: ({ job, name, sha256 }, source) =>
    "from" in source
      ? shell.call<WrittenBack>("job_write_back", new Uint8Array(), { job, name, sha256, from: encodeURIComponent(source.from), ...(source.via ? { via: encodeURIComponent(source.via) } : {}) })
      : shell.call<WrittenBack>("job_write_back", "bytes" in source ? source.bytes : new Uint8Array(), { job, name, sha256 }),
  // (written beside its work folder, as its folder had it)
  logWrittenBack: ({ work }) => readTextFile(work.replace(/[\\/]work[\\/]?$/, "") + (work.includes("\\") ? "\\" : "/") + "log.txt"),
  clearSaved: (file, jobs) => shell.call("job_clear_saved", { path: pathOf(file), jobs }),
});
