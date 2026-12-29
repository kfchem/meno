import type { ClipItem } from "../../clipboard";
import type { ClipboardPart } from "../types";

/** A clipboard of Meno's own: what is copied is kept while it runs, for Meno alone, and there are no files on it. */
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
