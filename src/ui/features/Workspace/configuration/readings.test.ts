import { describe, expect, it, vi } from "vitest";
import { emptyWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { atOnce } from "../utils/inTurns";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readAgainAs, readAtomsKept, readingAhead, readingOf, READ_ATOMS } from "./readings";

// What a drawing states is read a structure at a time, and one read before is not read again while none of it changed.
const reads = vi.hoisted(() => ({ of: 0 }));
vi.mock("../chem/stereoOf", async (own) => {
  const real = await own<typeof import("../chem/stereoOf")>();
  return { ...real, stereoOf: (...m: Parameters<typeof real.stereoOf>) => (reads.of++, real.stereoOf(...m)) };
});
/** Structures beside each other, the ids of each from 100 more on. */
function page(...smiles: string[]): Model {
  const all = smiles.map((s, n) => {
    const m = drawnFromSmiles(s);
    return { atoms: m.atoms.map((a) => ({ ...a, id: 100 * n + a.id, x: a.x + 40 * n })), bonds: m.bonds.map((b) => ({ ...b, id: 100 * n + b.id, a: 100 * n + b.a, b: 100 * n + b.b, ...(b.narrow != null ? { narrow: 100 * n + b.narrow } : {}) })) };
  });
  return { ...emptyWorkspaceDocument().model, atoms: all.flatMap((m) => m.atoms), bonds: all.flatMap((m) => m.bonds) };
}
const LACTIC = "C[C@H](O)C(=O)O";
const FUMARIC = "OC(=O)/C=C/C(=O)O";

describe("what a drawing states of configuration", () => {
  it("is each structure's own, all together", () => {
    const all = readingOf(page(LACTIC, FUMARIC, LACTIC));
    expect(all.said.centres.size).toBe(2);
    const [one, other] = [...all.said.centres.values()];
    expect(one.volume).toBe(other.volume);
    expect([...all.said.doubles.values()].map((d) => d.cis)).toEqual([false]);
    expect(all.said.hydrogens.size).toBe(page(LACTIC, FUMARIC, LACTIC).atoms.length);
  });

  it("is read once of a structure while its atoms and bonds are the same, and again of the one that changed", () => {
    const m = page(LACTIC, FUMARIC);
    reads.of = 0;
    atOnce(readingAhead(m));
    expect(reads.of).toBe(2);
    const first = readingOf(m);
    expect(readingOf({ ...m, atoms: [...m.atoms] })).toEqual(first);
    expect(reads.of).toBe(2);
    // (its wedge turned: the one read anew, and the centre the other hand)
    const turned = { ...m, bonds: m.bonds.map((b) => (b.stereo === "up" ? { ...b, stereo: "down" as const } : b.stereo === "down" ? { ...b, stereo: "up" as const } : b)) };
    const now = readingOf(turned);
    expect(reads.of).toBe(3);
    expect([...now.said.centres.values()][0].volume).toBe(-[...first.said.centres.values()][0].volume);
    // (what one does with a reading is not read by the next)
    now.said.centres.clear();
    expect(readingOf(turned).said.centres.size).toBe(1);
  });

  it("is that of the same drawing with what it states kept on it, and of no other", () => {
    const m = page(LACTIC, FUMARIC);
    reads.of = 0;
    readingOf(m);
    const kept = { ...m, atoms: m.atoms.map((a) => ({ ...a, config: "open" as const })) };
    readAgainAs(m, kept);
    readingOf(kept);
    expect(reads.of).toBe(2);
    const moved = { ...m, atoms: m.atoms.map((a) => (a.id < 100 ? { ...a, x: a.x + 1 } : { ...a })) };
    readAgainAs(m, moved);
    readingOf(moved);
    expect(reads.of).toBe(3);
  });

  it("is kept of so many atoms, the last asked for", () => {
    const n = 1000;
    const chain = (first: number): Model => ({ atoms: Array.from({ length: n }, (_, i) => ({ id: first + i, x: 1.5 * i, y: first, r: 0.9, el: "C" })), bonds: Array.from({ length: n - 1 }, (_, i) => ({ id: first + i, a: first + i, b: first + i + 1, order: 1 as const })) });
    const first = chain(1);
    readingOf(first);
    for (let k = 1; k <= READ_ATOMS / n; k++) readingOf(chain(1 + k * n));
    expect(readAtomsKept()).toBeLessThanOrEqual(READ_ATOMS);
    expect(readAtomsKept()).toBeGreaterThan(READ_ATOMS - n);
    reads.of = 0;
    readingOf(first);
    expect(reads.of).toBe(1);
  }, 30000);
});
