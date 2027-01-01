import { join } from "@tauri-apps/api/path";
import { open, save } from "@tauri-apps/plugin-dialog";
import { exists, readFile } from "@tauri-apps/plugin-fs";
import type { Files, Kind, Picked } from "../types";
import { documents } from "./documents";
import { pathOf, targetOf } from "./target";
import type { Transport } from "./transport";

const picked = (path: string): Picked => ({ target: targetOf(path), name: path.split(/[\\/]/).pop() || path });

/** `path` with the first of its kind's endings, where it has none of them, whatever it was called. */
const asKind = (path: string, kinds: Kind[] | undefined): string => {
  const endings = kinds?.flatMap((k) => k.extensions) ?? [];
  return !endings.length || endings.some((e) => path.toLowerCase().endsWith(`.${e}`)) ? path : `${path}.${endings[0]}`;
};

/** The system's dialogs and disk; a document's writing and what is known of it: ./documents. */
export const files = (shell: Transport): Files => ({
  ...documents(shell),
  async askSave({ title, name, kinds }) {
    const path = await save({ title, defaultPath: name, ...(kinds ? { filters: kinds } : {}) });
    return path ? picked(asKind(path, kinds)) : null;
  },
  async askOpen({ title, name, many, kinds }) {
    const paths = await open({ ...(title ? { title } : {}), ...(name ? { defaultPath: name } : {}), multiple: many, ...(kinds ? { filters: kinds } : {}) });
    return paths ? [paths].flat().map(picked) : null;
  },
  read: (from) => readFile(pathOf(from)),
  readIn: async (folder, name) => readFile(await join(pathOf(folder), name)),
  exists: (at) => exists(pathOf(at)),
});
