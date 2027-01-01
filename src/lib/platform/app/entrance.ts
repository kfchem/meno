import type { CallFromOutside, CodeEnded, Entrance, PairEnded, SessionJoined } from "../types";
import type { Plain, Transport } from "./transport";

/** The app's back end, which listens for programs outside Meno and keeps their codes and pairs (src-tauri/src/entrance.rs): what it tells, it tells the window a code was asked from, heard there alone. */
export const entrance = (shell: Transport): Entrance => ({
  reset: () => shell.call("entrance_reset"),
  async watch(onJoined, onCall, onEnded, onCodeEnded) {
    const stops = await Promise.all([
      shell.listenHere<SessionJoined>("entrance:joined", (joined) => onJoined(joined)),
      shell.listenHere<Plain>("entrance:call", (call) => onCall(call as CallFromOutside)),
      shell.listenHere<PairEnded>("entrance:ended", (ended) => onEnded(ended)),
      shell.listenHere<CodeEnded>("entrance:code_ended", (ended) => onCodeEnded(ended)),
    ]);
    return () => stops.forEach((stop) => stop());
  },
  command: (plugin, tools) => shell.call("entrance_command", { plugin, tools: tools as Plain }),
  code: ({ workspace, conversation }, scope) => shell.call("entrance_code", { workspace, conversation, scope }),
  scope: ({ workspace, conversation }, scope) => shell.call("entrance_scope", { workspace, conversation, scope }),
  cancel: ({ workspace, conversation }) => shell.call("entrance_cancel", { workspace, conversation }),
  end: ({ workspace, conversation }, closed) => shell.call("entrance_end", { workspace, conversation, ...(closed ? { closed } : {}) }),
  answer: ({ pair, n, ok, text, picture }) => shell.call("entrance_answer", { pair, n, ok, text, ...(picture ? { picture } : {}) }),
});
