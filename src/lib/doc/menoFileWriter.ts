/**
 * A workspace file written (./menoFile), off the page in a worker of its own
 * (./menoFileWorker), by the one rule such workers go by
 * (lib/work/keptWorker); where there is no worker to be had - the tests - in
 * place.
 */
import { menoFileBytes, type KeptData, type KeptFile } from "./menoFile";
import { keptWorker } from "../work/keptWorker";

/** The longest one file may take, in ms: well past the largest, whose PDFs and calculations take seconds. */
const MOST_MS = 300_000;
type Question = { workspace: string; files: readonly KeptData[]; listed: readonly KeptFile[] };
const worker = keptWorker<Question, { bytes: Uint8Array }>(() => new Worker(new URL("./menoFileWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS });

/** A workspace's file: its JSON, the files it keeps, and those it lists whose bytes are added after (`menoFileBytes`). */
export function writeMenoFile(workspace: string, files: readonly KeptData[], listed: readonly KeptFile[] = []): Promise<Uint8Array> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => menoFileBytes(workspace, files, listed));
  return worker.ask({ workspace, files, listed }).then(
    (a) => a.bytes,
    (e: Error) => {
      throw new Error(`The workspace could not be written: ${e.message}`);
    },
  );
}
