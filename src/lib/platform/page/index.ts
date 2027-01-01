/**
 * Meno in a browser page: what a browser has of its own, and null for what
 * it has not (docs/ARCHITECTURE.md, *The platform*).
 */
import { clipboard } from "./clipboard";
import { drops } from "./drops";
import { files } from "./files";
import { office } from "./office";
import { open } from "./open";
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
  // (./files)
  files: files(),
  // (./open)
  open,
  // (lib/log)
  log: NOT_YET,
  // (lib/plugins, lib/pyEnv: a page runs no plugin)
  plugins: null,
  // (lib/jobs, lib/runners: a page runs no program)
  jobs: null,
  // (conversation/outside: a program outside Meno reaches no page of a browser's)
  entrance: null,
  // (lib/net: a page fetches nothing for Meno, and asks for no leave to)
  network: null,
  // (lib/update)
  update: NOT_YET,
});
