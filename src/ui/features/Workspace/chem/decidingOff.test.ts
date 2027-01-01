import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decidingOf } from "../../../../lib/chem/isomers";
import { smilesInput } from "../../../../lib/layout/smilesInput";
// (loaded once, with the page's modules: what it asks of the worker goes to the one it starts when first asked)
import { openStereo } from "./openStereo";

// (whether the page's own thread wrote the identities: the reader's own work, watched - and let go on)
const onPage = vi.fn();
vi.mock("../../../../lib/chem/isomers", async (original) => {
  const real = (await original()) as typeof import("../../../../lib/chem/isomers");
  return { ...real, decidingWaited: (...a: Parameters<typeof real.decidingWaited>) => (onPage(), real.decidingWaited(...a)) };
});

/** A worker played here: which it is, and what it was given - answering when told to. */
const made: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  posted: { id: number; input: unknown; until: number }[] = [];
  constructor(public url: URL) {
    made.push(this);
  }
  postMessage(message: { id: number; input: unknown; until: number }) {
    this.posted.push(message);
  }
  terminate() {}
  answer(i: number, a: object) {
    this.onmessage?.({ data: { id: this.posted[i].id, ...a } } as MessageEvent);
  }
}

// (2-butanol, its centre left open - in the order the SMILES writes it: C, C, O, C, C)
const BUTANOL = "\n  Meno\n\n  5  4  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n    1.2990    0.7500    0.0000 C   0  0\n    1.2990    2.2500    0.0000 O   0  0\n    2.5981    0.0000    0.0000 C   0  0\n    3.8971    0.7500    0.0000 C   0  0\n  1  2  1  0\n  2  3  1  0\n  2  4  1  0\n  4  5  1  0\nM  END\n";

describe("which open places decide, worked out off the page within a time", () => {
  // (each with its module afresh - its worker not yet started: never the one the page's modules, loaded above, hold)
  beforeEach(() => vi.resetModules());
  afterEach(() => {
    vi.unstubAllGlobals();
    made.length = 0;
    onPage.mockClear();
  });

  it("goes to a worker of its own with its time, the page writing no identity of it, and is answered by it", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const { decidingOff } = await import("./decidingOff");
    const input = smilesInput("CC(O)CC");
    const before = Date.now();
    const asked = decidingOff(input, 3000);
    expect(made).toHaveLength(1);
    expect(made[0].url.pathname).toMatch(/decidingWorker\.ts$/);
    expect(made[0].posted[0].input).toEqual(input);
    // (its time a time of day, counted from the ask: the worker gives up past it)
    expect(made[0].posted[0].until).toBeGreaterThanOrEqual(before + 3000);
    expect(made[0].posted[0].until).toBeLessThanOrEqual(Date.now() + 3000);
    made[0].answer(0, { ok: true, deciding: { atoms: [1], bonds: [], runs: [] } });
    expect(await asked).toEqual({ atoms: [1], bonds: [], runs: [] });
    expect(onPage).not.toHaveBeenCalled();
  });

  it("is refused, not in time, where the worker gave it up; and fails where the worker stopped, the next asked of one started afresh", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const { decidingOff, NOT_IN_TIME } = await import("./decidingOff");
    const late = decidingOff(smilesInput("CC(O)CC"), 3000);
    made[0].answer(0, { ok: false, error: NOT_IN_TIME });
    await expect(late).rejects.toThrow(NOT_IN_TIME);
    const stopped = decidingOff(smilesInput("CC(O)CC"), 3000);
    made[0].onerror?.({ message: "gone" } as ErrorEvent);
    await expect(stopped).rejects.toThrow("gone");
    void decidingOff(smilesInput("CC(O)CC"), 3000).catch(() => {});
    expect(made).toHaveLength(2);
  });

  it("told on the page's thread, asks the worker where a ring system would be tried in space, and there alone", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const { decidingHere } = await import("./decidingOff");
    const pause = async () => {};
    for (const smiles of ["CC(O)CC", "CC1CCC(C)CC1", "C1CC2CCC1C2"]) expect(await decidingHere(smilesInput(smiles), pause), smiles).toEqual(decidingOf(smilesInput(smiles)));
    expect(made).toHaveLength(0);
    // (homoadamantane: whether its two pairs of bridgeheads can stand both ways to each other)
    const asked = decidingHere(smilesInput("C1CC2CC3CC1CC(C2)C3"), pause);
    await vi.waitFor(() => expect(made).toHaveLength(1));
    made[0].answer(0, { ok: true, deciding: { atoms: [], bonds: [], runs: [] } });
    expect(await asked).toEqual({ atoms: [], bonds: [], runs: [] });
    // (given up by who asked, it is neither told nor asked)
    await expect(decidingHere(smilesInput(`${"C".repeat(110)}O`), () => Promise.reject(new Error("gone")))).rejects.toThrow("gone");
    expect(made).toHaveLength(1);
  });

  it("is worked out here where there are no workers, as the page's own reading is", async () => {
    const { decidingOff } = await import("./decidingOff");
    for (const smiles of ["CC(O)CC", "CC1CCC(C)CC1", "CC1CCCCC1"]) expect(await decidingOff(smilesInput(smiles), 3000), smiles).toEqual(decidingOf(smilesInput(smiles)));
    expect(onPage).toHaveBeenCalled();
  });
});

describe("the worker that decides places", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  /** The worker's module, loaded with its scope played here: what it posts, by the message it was given. */
  async function workerScope() {
    const scope: { onmessage?: (e: MessageEvent) => Promise<void>; postMessage: ReturnType<typeof vi.fn> } = { postMessage: vi.fn() };
    vi.stubGlobal("self", scope);
    await import("./decidingWorker");
    return async (data: object) => {
      await scope.onmessage!({ data } as MessageEvent);
      const calls = scope.postMessage.mock.calls;
      return calls[calls.length - 1][0];
    };
  }

  it("answers with the places that decide, as worked out on the page, within its time", async () => {
    const ask = await workerScope();
    for (const [id, smiles] of [[1, "CC(O)CC"], [2, "CC1CCC(C)CC1"]] as const)
      expect(await ask({ id, input: smilesInput(smiles), until: Date.now() + 60_000 })).toEqual({ id, ok: true, deciding: decidingOf(smilesInput(smiles)) });
  });

  it("gives it up past its time, and says it was late - not that it failed", async () => {
    const ask = await workerScope();
    const { NOT_IN_TIME } = await import("./decidingOff");
    expect(await ask({ id: 3, input: smilesInput("CC(O)CC"), until: Date.now() - 1 })).toEqual({ id: 3, ok: false, error: NOT_IN_TIME });
  });
});

describe("what a structure leaves open, read within a time", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    made.length = 0;
  });

  it("has which of its places decide worked out off the page, and is refused, not read in time, where that was given up", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const read = openStereo(null, [BUTANOL], undefined, undefined, undefined, 3000);
    await vi.waitFor(() => expect(made[0]?.posted).toHaveLength(1));
    made[0].answer(0, { ok: true, deciding: { atoms: [1], bonds: [], runs: [] } });
    expect((await read).left.atoms).toEqual([1]);
    // (and where the symmetry was not worked out in full: no count is told)
    const cut = openStereo(null, [BUTANOL], undefined, undefined, undefined, 3000);
    await vi.waitFor(() => expect(made[0].posted).toHaveLength(2));
    made[0].answer(1, { ok: true, deciding: { atoms: [1], bonds: [], runs: [], cut: true } });
    await expect(cut).rejects.toThrow("Meno did not read it in time");
    const late = openStereo(null, [BUTANOL], undefined, undefined, undefined, 3000);
    await vi.waitFor(() => expect(made[0].posted).toHaveLength(3));
    made[0].answer(2, { ok: false, late: true });
    await expect(late).rejects.toThrow("Meno did not read it in time");
    expect(onPage).not.toHaveBeenCalled();
  });
});
