import type { ComponentsFound, Network, NetworkRecord } from "../types";
import type { NetConnection, NetTask } from "../../net/network";
import type { Transport } from "./transport";

/** The app's side of the network, which keeps the record and lets connections through or not (src-tauri/src/net.rs), and fetches components (src-tauri/src/ccd.rs). */
export const network = (shell: Transport): Network => ({
  record: () => shell.call<NetworkRecord>("net_state"),
  async watch(onTask, onConnection) {
    const stops = [await shell.listen<NetTask>("net:task", (task) => onTask(task)), await shell.listen<NetConnection>("net:connection", (connection) => onConnection(connection))];
    return () => stops.forEach((stop) => stop());
  },
  noteBlocked: (host, reason) => shell.call("net_note_blocked", { host, reason }),
  setOffline: (offline) => shell.call("net_set_offline", { offline }),
  grant: (purpose) => shell.call("net_grant", { purpose }),
  revoke: (purpose) => shell.call("net_revoke", { purpose }),
  componentsKept: (ids) => shell.call<ComponentsFound>("ccd_components", { ids, fetch: false }),
  fetchComponents: (ids, hosts) => shell.call<ComponentsFound>("ccd_components", { ids, fetch: true, hosts }),
});
