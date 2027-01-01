/**
 * A file's one true path (docs/FILE-IO.md, *One file, one tab*;
 * src-tauri/src/truepath.rs): the path the file system itself has for it -
 * every link followed, no step up, each name in the case it is kept in -
 * however the path it came by was written. A workspace is known by it:
 * opened, saved, and found again in the tab that holds it.
 */
import { trueOneOf } from "./chosen";

/** `path`'s one true path; `path` as given where none is to be had (outside Meno's app, say). */
export const truePath = (path: string): Promise<string> => trueOneOf(path).catch(() => path);
