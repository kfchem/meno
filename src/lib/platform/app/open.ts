import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import type { Open } from "../types";
import { pathOf } from "./target";

/** The system's own browser and mail, and its file manager. */
export const open: Open = {
  link: (href) => openUrl(href),
  folderOf: (file) => revealItemInDir(pathOf(file)),
};
