import type { Pdf, Target } from "../types";
import type { Transport } from "./transport";

/** A file here is its path. */
const pathOf = (file: Target) => file as unknown as string;

/** PDFium, in a process of Meno's own (src-tauri/src/pdf.rs); a PDF made (src-tauri/src/pdfmake.rs). */
export const pdf = (shell: Transport): Pdf => ({
  hold: (file) => shell.call("pdf_hold_path", { path: pathOf(file) }),
  holdBytes: (bytes) => shell.call("pdf_hold_bytes", bytes),
  unlock: (sha256, password) => shell.call("pdf_unlock", { sha: sha256, password }),
  bytes: (sha256) => shell.call("pdf_bytes", { sha: sha256 }),
  draw: ({ sha256, page, scale, x, y, w, h }) => shell.call("pdf_render", { sha: sha256, page, scale, x, y, w, h, packed: true }),
  text: (sha256, page) => shell.call("pdf_text", { sha: sha256, page }),
  objects: (sha256, page) => shell.call("pdf_objects", { sha: sha256, page }),
  figure: (sha256, page, box) => shell.call("pdf_figure", { sha: sha256, page, box }),
  figureBytes: (sha256, page, box) => shell.call("pdf_figure_raw", { sha: sha256, page, box }),
  links: (sha256, page) => shell.call("pdf_links", { sha: sha256, page }),
  make: (plan) => shell.call("pdf_make", { plan }),
  printing: (sha256) => shell.call("pdf_printing", { sha: sha256 }),
  printWindow: (paper) => (paper ? shell.call("pdf_print_window", { paper }) : shell.call("pdf_print_window")),
});
