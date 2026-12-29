/** What a shell may lack, all of it there: for asking what a page offers where nothing is missing. Nothing of it can be called. */
import type { partsHere } from "../ui/features/Workspace/pageParts";

type Shell = NonNullable<Parameters<typeof partsHere>[1]>;

export const EVERYTHING = new Proxy({} as Shell, {
  get: () => ({}),
  // (spread, with one of them taken away)
  ownKeys: () => ["files", "pdf", "plugins", "jobs"],
  getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
});
