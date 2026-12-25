import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setCustomAbbreviations } from "../../../../lib/chem/abbreviations";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { ATOMS_AT_A_TIME, checkedOff } from "./checkOff";
import { checked, readOf, type Check } from "./checkStructures";
import { enumeratedOff, enumerateStopped, enumerateWorkerMade, workerFree, type CheckAsked, type WorkerMessage } from "./enumerateOff";

// *Check structures* on many drawings, off the drawing thread (./checkOff): what each is found to be, in its place, whoever checks it.

const KINDS = ["CCO", "[Na+].[Cl-]", "[CH3]", "[H+]", "c1ccccc1"].map((s) => drawnFromSmiles(s));
const many = (n: number): Model[] => Array.from({ length: n }, (_, i) => KINDS[i % KINDS.length]);
const none = new Set<Check>();
const inPlace = (drawn: readonly Model[], keep: ReadonlySet<Check> = none) => drawn.map((m) => checked(readOf(m), keep));
/** Atoms enough for four messages. */
const FOUR = many(Math.ceil((3.5 * ATOMS_AT_A_TIME) / (KINDS.reduce((n, m) => n + m.atoms.length, 0) / KINDS.length)));

/** What the worker was sent, and how it answers. */
const seen = { made: 0, sent: [] as CheckAsked[], own: [] as WorkerMessage["own"][], how: "answers" as "answers" | "fails" | "breaks" | "silent" | "refuses" };
class Checker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  constructor() {
    seen.made++;
  }
  postMessage({ id, asked, own }: WorkerMessage) {
    if (seen.how === "refuses") throw new Error("not a thing to post");
    if (asked.way !== "check") return;
    const sent = structuredClone(asked);
    seen.sent.push(sent);
    seen.own.push(structuredClone(own));
    if (seen.how === "silent") return;
    setTimeout(() => {
      if (seen.how === "breaks") this.onerror?.({ message: "it broke" });
      else if (seen.how === "fails") this.onmessage?.({ data: { id, ok: false, error: "not done" } });
      else this.onmessage?.({ data: { id, ok: true, made: inPlace(sent.drawn, new Set(sent.keep)) } });
    });
  }
  terminate() {}
}

beforeEach(() => {
  Object.assign(seen, { made: 0, sent: [], own: [], how: "answers" });
  (globalThis as { Worker?: unknown }).Worker = Checker;
  enumerateWorkerMade(() => new Checker() as unknown as Worker);
});
afterEach(() => {
  delete (globalThis as { Worker?: unknown }).Worker;
});

describe("Check structures on many drawings", () => {
  it("sends them some at a time, each no more than its atoms, and gives each its own finding in its place", async () => {
    const done: number[] = [];
    const keep = new Set<Check>(["parts"]);
    expect(await checkedOff(FOUR, keep, { onDone: (n) => done.push(n), tell: 0 }, 1)).toEqual(inPlace(FOUR, keep));
    expect(seen.sent).toHaveLength(4);
    expect(seen.sent.flatMap((a) => a.drawn)).toEqual(FOUR);
    for (const a of seen.sent) expect(a.drawn.reduce((n, m) => n + m.atoms.length, 0)).toBeLessThanOrEqual(ATOMS_AT_A_TIME);
    // (how many are done, said after each)
    expect(done).toEqual(seen.sent.map((_, i) => seen.sent.slice(0, i + 1).reduce((n, a) => n + a.drawn.length, 0)));
  });

  it("checks a few here, no worker started for them, and one large structure there", async () => {
    const few = many(20);
    expect(await checkedOff(few, none, {}, 1)).toEqual(inPlace(few));
    expect([seen.made, seen.sent.length]).toEqual([0, 0]);
    const large: Model = { atoms: Array.from({ length: ATOMS_AT_A_TIME + 1 }, (_, i) => ({ id: i + 1, el: "C", x: i, y: 0, r: 0.9 })), bonds: Array.from({ length: ATOMS_AT_A_TIME }, (_, i) => ({ id: 10_000 + i, a: i + 1, b: i + 2, order: 1 as const })) };
    expect(await checkedOff([large], none, {}, 1)).toEqual([{ as: "drawn" }]);
    expect(seen.sent).toHaveLength(1);
  });

  it("sends the chemist's own labels with every message, for a drawing to be read there as here", async () => {
    const mine = [{ label: "Npe", name: "4-nitrophenethyl", smiles: "*CCc1ccc([N+](=O)[O-])cc1" }];
    setCustomAbbreviations(mine);
    try {
      await checkedOff(FOUR, none, { tell: 0 }, 1);
    } finally {
      setCustomAbbreviations([]);
    }
    expect(seen.own).toEqual([mine, mine, mine, mine]);
  });

  it("stopped between two, gives nothing and sends no more", async () => {
    expect(await checkedOff(FOUR, none, { stopped: () => seen.sent.length >= 2 }, 1)).toBeNull();
    expect(seen.sent).toHaveLength(2);
  });

  it("checks here what the worker fails at, and asks it no more", async () => {
    for (const how of ["fails", "breaks", "refuses"] as const) {
      Object.assign(seen, { sent: [], how });
      expect(await checkedOff(FOUR, none, {}, 1), how).toEqual(inPlace(FOUR));
      expect(seen.sent.length, how).toBe(how === "refuses" ? 0 : 1);
      // (nothing left waiting on an answer that will not come)
      expect(workerFree(), how).toBe(true);
    }
  });

  it("waits for no other step's work: here while Enumerate has the worker", async () => {
    const asked = enumeratedOff({ way: "lists", template: KINDS[0], text: "R1: Me" }, 7);
    expect(await checkedOff(FOUR, none, {}, 1)).toEqual(inPlace(FOUR));
    expect(seen.sent).toHaveLength(0);
    enumerateStopped(7);
    await expect(asked).rejects.toThrow();
  });
});
