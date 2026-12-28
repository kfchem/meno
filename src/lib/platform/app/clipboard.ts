import { framed, type ClipItem, type Flavor } from "../../clipboard";
import type { ClipboardPart } from "../types";
import type { Transport } from "./transport";

/** A kind read from the clipboard, as the app's commands give it: text, or bytes as base64. */
export type Wire = { flavor: Flavor; text?: string; base64?: string };

export function fromWire(got: Wire | null): ClipItem | null {
  if (!got) return null;
  return got.base64 != null ? { flavor: got.flavor, bytes: fromBase64(got.base64) } : { flavor: got.flavor, text: got.text ?? "" };
}

function fromBase64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** The system's clipboard, by the app's own commands (src-tauri/src/clipboard.rs). */
export const clipboard = (shell: Transport): ClipboardPart => ({
  async write(items) {
    const { listed, body } = framed(items);
    await shell.call("clipboard_write", body, { items: listed });
  },
  read: async (flavors) => fromWire(await shell.call<Wire | null>("clipboard_read", { flavors })),
  takes: () =>
    shell.call<Flavor[]>("clipboard_takes").then(
      (f) => f,
      () => null,
    ),
  // (the app reads them, the page names no path)
  async files() {
    const names = await shell.call<string[]>("clipboard_file_names").catch(() => [] as string[]);
    return Promise.all(names.map(async (name, index) => new File([new Uint8Array(await shell.call<ArrayBuffer>("clipboard_file", { index }))], name)));
  },
});
