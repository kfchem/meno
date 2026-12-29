/**
 * Files the chemist chooses, asked of the shell Meno runs in
 * (lib/platform `files`). A workspace's own file is known in its store, and
 * its steps' job files by the app, as text: here a file the platform gave
 * out goes to that text and back, and nowhere else.
 */
import { platform } from "../platform";
import type { Kind, Target } from "../platform/types";

export const targetOf = (file: string) => file as unknown as Target;
export const fileOf = (file: Target) => file as unknown as string;

/** Where a file is to be written, asked of the chemist, `name` suggested; it ends as one of `kinds` does. Null where they chose none. */
export async function askWhere(what: { title: string; name: string; kinds?: Kind[] }): Promise<string | null> {
  const files = platform().files;
  if (!files) throw new Error("Files are not written here.");
  const picked = await files.askSave(what);
  return picked ? fileOf(picked.target) : null;
}

/** One file to read, asked of the chemist, `name` the one looked for. Null where they chose none. */
export async function askWhich(what: { title: string; name: string }): Promise<string | null> {
  const files = platform().files;
  if (!files) throw new Error("Files are not read here.");
  const [picked] = (await files.askOpen({ ...what, many: false })) ?? [];
  return picked ? fileOf(picked.target) : null;
}

/** A file's bytes, read where it is; null where it is not there, or may not be read. */
export const bytesAt = async (file: string): Promise<Uint8Array | null> => (await platform().files?.read(targetOf(file)).catch(() => null)) ?? null;

/** Whether a file is there already; not, where that cannot be known. */
export const isThere = async (file: string): Promise<boolean> => (await platform().files?.exists?.(targetOf(file))) ?? false;

/** The file `name` in a job's `folder`, read. */
export async function readIn(folder: string, name: string): Promise<Uint8Array> {
  const read = platform().files?.readIn;
  if (!read) throw new Error("There is no folder to read from here.");
  return read(targetOf(folder), name);
}

/** The folder `file` is in, shown. */
export async function showFolderOf(file: string): Promise<void> {
  const show = platform().open?.folderOf;
  if (!show) throw new Error("There is no folder to show here.");
  await show(targetOf(file));
}

/** `file`'s one true name, where the shell has one for it. */
export const trueOneOf = async (file: string): Promise<string> => {
  const found = await platform().files?.trueOne?.(targetOf(file));
  return found === undefined ? file : fileOf(found);
};
