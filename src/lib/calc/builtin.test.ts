import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { registerKinds } from "../io/kinds";
import { MANIFESTS } from "../plugins/known";
import { menoReader } from "./builtin";

// Meno's own reading as the app runs it: in the worker, whose modules are its own. No plugin is registered there, so what the
// plugins added say of their programs' files comes with the question, or is not known.

/** The worker's own code (./builtinWorker), its modules loaded afresh as a worker's are, spoken to by copied messages alone. */
class WorkerHere {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  private inside: Promise<{ onmessage?: (e: MessageEvent) => void }>;
  constructor() {
    const self: { onmessage?: (e: MessageEvent) => void; postMessage: (data: unknown, how?: StructuredSerializeOptions) => void } = {
      postMessage: (data, how) => this.onmessage?.({ data: structuredClone(data, how) } as MessageEvent),
    };
    vi.stubGlobal("self", self);
    vi.resetModules();
    this.inside = import("./builtinWorker").then(() => self);
  }
  postMessage(data: unknown): void {
    const copied = structuredClone(data);
    void this.inside.then((w) => w.onmessage?.({ data: copied } as MessageEvent));
  }
  terminate(): void {}
}

const water = (comment: string, x: number) => `3\n${comment}\nO 0 0 0\nH ${x} 0 0\nH -0.24 0.93 0\n`;
const read = async (name: string, text: string) => (await menoReader().read("xyz", name, text)).structures!.molecules3d![0];
const added = (...ids: string[]) => registerKinds(MANIFESTS.filter((m) => ids.includes(m.id)));

describe("an XYZ file read in Meno's worker", () => {
  // (one worker is kept for all that is read)
  beforeAll(() => vi.stubGlobal("Worker", WorkerHere));
  afterEach(() => added());
  afterAll(() => vi.unstubAllGlobals());

  it("gives each frame its energy, as the programs of the plugins added write it - and none once they are taken away", async () => {
    const sweep = water("        -5.07123400", 0.96) + water("        -5.06912300", 0.99);
    const tight = water(" energy: -5.0705 gradient: 0.0003 tightbind 1.0", 0.96);
    added("tightbind", "confsweep");
    expect((await read("ensemble.xyz", sweep)).energies).toEqual([-5.071234, -5.069123]);
    expect((await read("one.xyz", tight)).energies).toEqual([-5.0705]);
    added();
    expect((await read("ensemble.xyz", sweep)).energies).toBeUndefined();
    // (Meno's own form needs no plugin)
    expect((await read("own.xyz", water("E = -76.1234567890 Eh", 0.96))).energies).toEqual([-76.123456789]);
  });

  it("knows an optimisation's steps, as a plugin says its program writes them: none of them an entry", async () => {
    const steps = water("Quanta step opt E -76.02", 0.99) + water("Quanta step opt E -76.03", 0.96);
    added("quanta");
    expect(await read("renamed.xyz", steps)).toMatchObject({ energies: [-76.02, -76.03], entryFrames: [], noEntryWhy: "unstated" });
    added();
    expect((await read("renamed.xyz", steps)).entryFrames).toBeUndefined();
  });
});
