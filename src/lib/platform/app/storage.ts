import { BaseDirectory } from "@tauri-apps/api/path";
import type { StorageKey, StoragePart } from "../types";
import { writeAppFile } from "./appFile";
import { bytesOf, type Transport } from "./transport";

/** Each text's file in the app's data folder. */
const FILES: Record<StorageKey, string> = { settings: "settings.json" };

export const storage = (shell: Transport): StoragePart => ({
  async read(key) {
    const file = { path: FILES[key], options: { baseDir: BaseDirectory.AppData } };
    if (!(await shell.call<boolean>("plugin:fs|exists", file))) return null;
    return new TextDecoder().decode(bytesOf(await shell.call<ArrayBuffer | number[]>("plugin:fs|read_text_file", file)));
  },
  // (whole, or not at all: a file left half written would lose every
  // setting; the folder made, on a first launch, as it is written)
  write: (key, text) => writeAppFile(shell, FILES[key], text, "data"),
});
