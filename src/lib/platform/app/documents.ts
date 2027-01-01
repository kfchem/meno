import type { Files } from "../types";
import { pathOf, targetOf } from "./target";
import type { Transport } from "./transport";

/**
 * A chemist's documents, by Meno's own commands: written whole or not at
 * all (src-tauri/src/savefile.rs), known by their one true paths
 * (truepath.rs), looked at as they are now (keptjobs.rs `file_now`), and
 * the app told of them by the window's page (pagestop.rs).
 */
export const documents = (shell: Transport) =>
  ({
    async write(to, content, { keepOld, save, appended } = {}) {
      let bytes = content;
      const headers: Record<string, string> = { path: encodeURIComponent(pathOf(to)) };
      if (keepOld) headers["keep-old"] = "1";
      if (save !== undefined) headers.save = String(save);
      // (sent after its bytes, as JSON, their length said)
      if (appended?.length) {
        const list = new TextEncoder().encode(JSON.stringify(appended));
        const both = new Uint8Array(bytes.length + list.length);
        both.set(bytes);
        both.set(list, bytes.length);
        headers.appended = String(bytes.length);
        bytes = both;
      }
      const written = await shell.call<{ kept?: string | null; now?: { size: number; mtime: number | null } | null } | null>("write_document", bytes, headers);
      return { kept: written?.kept ?? null, now: written?.now ?? null };
    },
    now: (at) => shell.call("file_now", { path: pathOf(at) }),
    trueOne: async (at) => targetOf(await shell.call<string>("true_path_of", { path: pathOf(at) })),
    tabsHold: ({ files, tried, told, page }) => shell.call("page_files", { paths: files.map(pathOf), tried: tried.map(pathOf), told, page }),
    saving: (name) => shell.call("page_saving", { name }),
    saved: (token) => shell.call("page_saved", { token }),
    cameBack: (later) => shell.call(later ? "page_came_back_later" : "page_came_back", {}),
    onCameBack: (heard) => shell.listen("page-came-back", () => heard()),
    holdOpens: (files) => shell.call("page_hold_opens", { paths: files.map(pathOf) }),
  }) satisfies Partial<Files>;
