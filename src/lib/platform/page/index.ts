/**
 * Meno in a browser page: what a browser has of its own, and null for what
 * it has not (docs/ARCHITECTURE.md, *The platform*).
 */
import { clipboard } from "./clipboard";
import { drops } from "./drops";
import { office } from "./office";
import { pdf } from "./pdf";
import { storage } from "./storage";
import { typefaces } from "./typefaces";
import { window } from "./window";
import { NOT_YET, type Platform } from "../types";

export const page = (): Platform => ({
  // (./storage)
  storage: storage(),
  // (./typefaces)
  typefaces,
  // (./clipboard)
  clipboard: clipboard(),
  // (./drops)
  drops,
  // (./office)
  office,
  // (./pdf)
  pdf,
  // (./window)
  window: window(),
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
