/** The PDF reader of the shell Meno runs in (lib/platform `pdf`); where it has none, refused in words. */
import { platform } from "../platform";
import type { Pdf } from "../platform/types";

export function pdfHost(none = "PDFs are read in the app."): Pdf {
  const pdf = platform().pdf;
  if (!pdf) throw new Error(none);
  return pdf;
}
