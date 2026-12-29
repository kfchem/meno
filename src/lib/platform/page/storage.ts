import type { StorageKey, StoragePart } from "../types";

/** Each text's name in the browser's storage. */
const NAMES: Record<StorageKey, string> = { settings: "meno.settings" };

/** The browser's own storage; null where it keeps none for this page. */
export function storage(): StoragePart {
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
