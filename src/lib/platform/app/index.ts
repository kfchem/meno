/**
 * Meno in the desktop app: today's calls to its shell, moved here part by
 * part as they are (docs/ARCHITECTURE.md, *The platform*). The one folder,
 * with the two entries, that may import the shell's packages.
 */
import { clipboard } from "./clipboard";
import { drops } from "./drops";
import { entrance } from "./entrance";
import { files } from "./files";
import { jobs } from "./jobs";
import { network } from "./network";
import { office } from "./office";
import { open } from "./open";
import { pdf } from "./pdf";
import { plugins } from "./plugins";
import { storage } from "./storage";
import { desktop, type Transport } from "./transport";
import { typefaces } from "./typefaces";
import { window } from "./window";
import { NOT_YET, type Platform } from "../types";

/** `shell`: how the desktop shell is reached; a recorder or a stand-in, in a test. */
export const app = (shell: Transport = desktop): Platform => ({
  // (./storage)
  storage: storage(shell),
  // (./typefaces)
  typefaces: typefaces(shell),
  // (./clipboard)
  clipboard: clipboard(shell),
  // (./drops)
  drops: drops(shell),
  // (./office)
  office: office(shell),
  // (./pdf)
  pdf: pdf(shell),
  // (./window)
  window: window(shell),
  // (./files)
  files: files(shell),
  // (./open)
  open,
  // (lib/log)
  log: NOT_YET,
  // (./plugins)
  plugins: plugins(shell),
  // (./jobs)
  jobs: jobs(shell),
  // (./entrance)
  entrance: entrance(shell),
  // (./network)
  network: network(shell),
  // (lib/update)
  update: NOT_YET,
});
