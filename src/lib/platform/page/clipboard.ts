import type { ClipItem } from "../../clipboard";
import type { ClipboardPart } from "../types";

/** A clipboard of the page's own: what is copied is kept while the page is open, for Meno alone, and there are no files on it. */
export function clipboard(): ClipboardPart {
  let own: ClipItem[] = [];
  return {
    async write(items) {
      own = items.slice();
    },
    async read(flavors) {
      for (const f of flavors) {
        const item = own.find((i) => i.flavor === f);
        if (item) return item;
      }
      return null;
    },
    takes: async () => null,
  };
}
