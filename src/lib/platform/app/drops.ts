import type { CaughtDrag, DropsPart } from "../types";
import { fromWire, type Wire } from "./clipboard";
import type { Transport } from "./transport";

/** What is dragged in from other programs (src-tauri/src/clipboard.rs, drop.rs). */
export const drops = (shell: Transport): DropsPart => ({
  read: async (flavors) => fromWire(await shell.call<Wire | null>("drag_read", { flavors })),
  openWorkspaces: (from) => shell.call<number>("open_workspaces_from", { board: from }).catch(() => 0),
  catchOver: ({ x, y, width, height }) => shell.call<boolean>("drop_catch", { x, y, width, height }),
  taken: (takes) => shell.call("drop_takes", { takes }),
  letGo: () => shell.call("drop_release"),
  onCaught(heard) {
    const listening = shell.listen<CaughtDrag>("native-drag", heard);
    return () => void listening.then((stop) => stop());
  },
});
