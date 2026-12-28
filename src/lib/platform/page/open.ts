import type { Open } from "../types";

/** A tab of the browser's own, which knows nothing of the page it was opened from. */
export const open: Open = {
  link: async (href) => void globalThis.open(href, "_blank", "noopener,noreferrer"),
};
