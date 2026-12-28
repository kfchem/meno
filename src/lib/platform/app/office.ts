import { toBase64 } from "../../clipboard";
import type { Office } from "../types";
import type { Transport } from "./transport";

/** Word and PowerPoint, on Windows (src-tauri/src/ole.rs): elsewhere the app answers that none asks for anything. */
export const office = (shell: Transport): Office => ({
  startedFor: () => shell.call("ole_started_for_office"),
  inUse: () => shell.call("ole_in_use"),
  take: () => shell.call("ole_take_pending"),
  watch(onOpen, onClose, onIdle) {
    const stops = [
      shell.listen("ole-open", () => onOpen()),
      shell.listen<number>("ole-close", (id) => onClose(id)),
      shell.listen("ole-idle", () => onIdle()),
    ];
    return () => stops.forEach((s) => void s.then((stop) => stop()));
  },
  send: (id, record, emf) => shell.call("ole_update", { id, record, emf: toBase64(emf) }),
  letGo: (id) => shell.call("ole_close", { id }),
});
