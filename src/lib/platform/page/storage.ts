import type { StorageKey, StoragePart } from "../types";

/** What a page keeps: the app's texts, and, for an element in a site's page, that its visitor has been shown the first steps. */
type PageKey = StorageKey | "firstSteps";

/** Each text's name in the browser's storage. */
const NAMES: Record<PageKey, string> = { settings: "meno.settings", firstSteps: "meno.first-steps" };

type PageStorage = { read(key: PageKey): Promise<string | null>; write(key: PageKey, text: string): Promise<void> };

/** The browser's own storage; null where it keeps none for this page. */
export function storage(): (PageStorage & StoragePart) | null {
  const kept = browsers();
  if (!kept) return null;
  return {
    read: async (key) => kept.getItem(NAMES[key]),
    write: async (key, text) => kept.setItem(NAMES[key], text),
  };
}

function browsers(): globalThis.Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // (refused outright: a page in a frame that may keep nothing)
    return null;
  }
}
