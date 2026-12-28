/**
 * Meno in the desktop app: today's calls to its shell, moved here part by
 * part as they are (docs/ARCHITECTURE.md, *The platform*). The one folder,
 * with the two entries, that may import the shell's packages.
 */
import { clipboard } from "./clipboard";
import { drops } from "./drops";
import { office } from "./office";
import { pdf } from "./pdf";
import { storage } from "./storage";
import { typefaces } from "./typefaces";
import { window } from "./window";
import { NOT_YET, type Platform } from "../types";

export const app = (): Platform => ({
  // (./storage)
  storage,
  // (./typefaces)
  typefaces,
  // (./clipboard)
  clipboard,
  // (./drops)
  drops,
  // (./office)
  office,
  // (./pdf)
  pdf,
  // (./window)
  window,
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
});
