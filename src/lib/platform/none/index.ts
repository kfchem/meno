/**
 * Meno with no shell: a script, a test, a worker. Nothing is kept, nothing
 * is there but a clipboard of its own, while it runs.
 */
import { clipboard } from "../page/clipboard";
import { NOT_YET, type Platform } from "../types";

export const none: Platform = {
  // (Settings: the defaults, and nothing written)
  storage: null,
  // (ui/fonts/typefaces)
  typefaces: null,
  // (a clipboard of its own, as a page has)
  clipboard: clipboard(),
  // (nothing dragged in from other programs)
  drops: null,
  // (lib/ole)
  office: NOT_YET,
  // (lib/pdf)
  pdf: NOT_YET,
  // (ui/presenting, pageGl/windowSeen)
  window: { fullScreen: async () => ({ made: false, top: 0, presenter: false }) },
  // (ui/features/Workspace/fileActions, lib/io)
  files: NOT_YET,
  // (TextColumn, TextEditor/markdownLinks)
  open: NOT_YET,
  // (lib/log)
  log: NOT_YET,
  // (lib/plugins, lib/pyEnv, lib/runners)
  plugins: NOT_YET,
  // (lib/jobs)
  jobs: NOT_YET,
  // (conversation/outside)
  entrance: NOT_YET,
  // (lib/net)
  network: NOT_YET,
  // (lib/update)
  update: NOT_YET,
};
