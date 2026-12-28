import type { Transport } from "./transport";

/**
 * One of Meno's own files - `text` at `rel`, a path inside its data folder
 * (`data`) or its local data folder (`local`) - written whole, or not at
 * all: a settings file never left half written, every setting lost.
 */
export const writeAppFile = (to: Transport, rel: string, text: string, folder: "data" | "local"): Promise<void> =>
  to.call("write_app_file", new TextEncoder().encode(text), { rel: encodeURIComponent(rel), base: folder });
