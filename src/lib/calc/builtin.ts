/**
 * Meno's own reading (./menoReads), asked as a plugin's worker is - the same
 * `Reader` - but run in the app, in a web worker of its own
 * (./builtinWorker), by the one rule such workers go by (lib/work/keptWorker);
 * its answers' runs of numbers come in buffers (./packed). Where there is no worker to be had
 * - the tests - it is answered in place, carried the same way.
 */
import type { Reader } from "./client";
import type { ReaderOutput } from "./output";
import { pack, unpack } from "./packed";
import type { MenoQuestion } from "./menoReads";
import type { GridPlace } from "./grids";
import { keptWorker } from "../work/keptWorker";
import { xyzWays } from "../io/kinds";

/** The longest one question may take, in ms: an output of hundreds of megabytes is read in minutes. */
const MOST_MS = 600_000;
const worker = keptWorker<MenoQuestion, { result: unknown }>(() => new Worker(new URL("./builtinWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS });

function ask(question: MenoQuestion): Promise<unknown> {
  if (typeof Worker === "undefined") {
    return import("./menoReads").then(({ menoAnswer }) => unpack(structuredClone(pack(menoAnswer(question)).packed)));
  }
  return worker.ask(question).then((a) => unpack(a.result));
}

/** Orbital `k` of a wavefunction a reader gave (./expansion), drawn on `grid` in Meno's reading worker once the orbitals offered (`block`) are found orthonormal. */
export const drawOrbital = (expansion: unknown, k: number, block: number[], grid?: GridPlace): Promise<unknown> =>
  ask({ kind: "", op: "draw", name: "", text: "", expansion, k, block, ...(grid ? { grid } : {}) });

/** Meno's own reading, as a `Reader`. It tells no kind by asking: Meno's kinds are told by their marks and layouts (lib/io/kinds). */
export function menoReader(): Reader {
  return {
    version: "",
    // (its kinds are texts, every one: none is bytes)
    read: (kind: string, name: string, text: string) => ask({ kind, op: "read", name, text, ways: xyzWays() }) as Promise<ReaderOutput>,
    ask: (kind, key, name, text) => ask({ kind, op: "ask", key, name, text }),
    probe: async () => false,
    // (Meno writes its own kinds itself, on the page: lib/io/writers)
    write: async (kind) => {
      throw new Error(`Meno does not write ${kind} through its reader`);
    },
  };
}
