import { BaseDirectory, exists, readTextFile } from "@tauri-apps/plugin-fs";
import { writeAppFile } from "../../io/writeDocument";
import type { StorageKey, StoragePart } from "../types";

/** Each text's file in the app's data folder. */
const FILES: Record<StorageKey, string> = { settings: "settings.json" };

export const storage: StoragePart = {
  async read(key) {
    const there = await exists(FILES[key], { baseDir: BaseDirectory.AppData });
    return there ? readTextFile(FILES[key], { baseDir: BaseDirectory.AppData }) : null;
  },
  // (whole, or not at all: a file left half written would lose every
  // setting; the folder made, on a first launch, as it is written)
  write: (key, text) => writeAppFile(FILES[key], text, "data"),
};
