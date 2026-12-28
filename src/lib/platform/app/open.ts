import { openUrl } from "@tauri-apps/plugin-opener";
import type { Open } from "../types";

/** The system's own browser and mail. */
export const open: Open = {
  link: (href) => openUrl(href),
};
