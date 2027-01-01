import type { TypefacesPart } from "../types";
import type { Transport } from "./transport";

/** The typefaces installed on this computer (src-tauri fonts.rs). */
export const typefaces = (shell: Transport): TypefacesPart => ({
  families: () => shell.call<string[]>("font_families"),
  // (refused where there is none)
  file: (family, cut) => shell.call<ArrayBuffer>("font_file", cut ? { family, weight: cut.weight, italic: cut.italic } : { family }).catch(() => null),
  weights: (family) => shell.call<number[]>("font_weights", { family }).catch(() => []),
});
