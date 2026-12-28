// Several structures copied together as SMILES: each is worked out by itself, those alike once, and the text is each one's own, in turn.
// The work is counted by what identity is asked, never by the clock.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IdentityInput } from "../../../../lib/chem/identity";
import { readSmiles } from "../../../../lib/chem/smiles";
import type { Atom, Bond, Model } from "../store/types";
import { ARRANGED, arrangementRenumbered } from "../utils/arrangement";
import { namedDrawn } from "../utils/quickAddSmiles";
import { drawnSmiles, drawnWritten, smilesToCopy } from "./drawnSmiles";

const asked = vi.hoisted(() => ({ atoms: [] as number[] }));
vi.mock("../../../../lib/chem/identity", async (actual) => {
  const real = await actual<typeof import("../../../../lib/chem/identity")>();
  return { ...real, identityText: (input: IdentityInput) => (asked.atoms.push(input.atoms.length), real.identityText(input)) };
});
beforeEach(() => void (asked.atoms = []));

/** `models` side by side on one page, each with ids of its own, and the ids each has there. */
function together(models: readonly Model[]): { model: Model; ids: Map<number, number>[] } {
  const model: Model = { atoms: [], bonds: [] };
  let next = 1;
  let right = 0;
  const ids = models.map((m) => {
    const id = new Map([...m.atoms, ...m.bonds].map((x) => [x.id, next++]));
    const of = (k: number) => id.get(k)!;
    const dx = right - Math.min(...m.atoms.map((a) => a.x));
    for (const a of m.atoms) model.atoms.push({ ...a, id: of(a.id), x: a.x + dx, ...(a.unsure?.as.startsWith(ARRANGED) ? { unsure: { ...a.unsure, as: arrangementRenumbered(a.unsure.as, of) } } : {}) });
    for (const b of m.bonds)
      model.bonds.push({ ...b, id: of(b.id), a: of(b.a), b: of(b.b), ...(b.narrow != null ? { narrow: of(b.narrow) } : {}), ...(b.endpoints ? { endpoints: b.endpoints.map(of) } : {}) });
    right += Math.max(...m.atoms.map((a) => a.x + dx)) - right + 60;
    return id;
  });
  return { model, ids };
}
/** What identity is asked for `of` alone: how often, and of how many atoms at most. */
const askedFor = (of: Model): { times: number; most: number } => {
  asked.atoms = [];
  drawnSmiles(of);
  return { times: asked.atoms.length, most: Math.max(0, ...asked.atoms) };
};

const NAMES = ["XPhos Pd G3", "SPhos Pd G2", "PhDavePhos Pd G4", "GPhos Pd G3", "PEPPSI-IPr", "Grubbs III", "PdCl2(PPh3)2"];
const [xphos, sphos, ...others] = NAMES.map((n) => namedDrawn(n)!);

const at = (id: number, el: string, x: number, y: number): Atom => ({ id, el, x, y, r: 0.9 }) as Atom;
/** A zinc between two chlorides and two bromides, those alike across: a plain X, or `wedged`, two of its bonds wedges and two hashes. */
const zinc = (wedged = false): Model => ({
  atoms: [at(1, "Zn", 0, 0), at(2, "Cl", 1.1, 1.1), at(3, "Br", -1.1, 1.1), at(4, "Cl", -1.1, -1.1), at(5, "Br", 1.1, -1.1)],
  bonds: [2, 3, 4, 5].map((b, k): Bond => ({ id: 10 + b, a: 1, b, order: 1, ...(wedged ? { stereo: k < 2 ? "down" : "up", narrow: 1 } : {}) }) as Bond),
});

describe("several structures written together as SMILES", () => {
  it("asks identity of four complexes alike as often as of one, and of no more atoms at once", () => {
    const one = askedFor(sphos);
    expect(one.times).toBeGreaterThan(0);
    expect(askedFor(together([sphos, sphos, sphos, sphos]).model)).toEqual(one);
  });

  it("asks of seven unlike what each is asked alone, and writes each as it is written alone, in the order they are drawn", () => {
    const each = [xphos, sphos, ...others];
    const alone = each.map(askedFor);
    const { model } = together(each);
    expect(askedFor(model)).toEqual({ times: alone.reduce((n, a) => n + a.times, 0), most: Math.max(...alone.map((a) => a.most)) });
    const text = drawnSmiles(model);
    expect(text).toBe(each.map(drawnSmiles).join("."));
    // (and the text reads back: as many atoms, in as many molecules)
    const back = readSmiles(text);
    expect(back.atoms.length).toBe(each.reduce((n, m) => n + readSmiles(drawnSmiles(m)).atoms.length, 0));
    expect(text.split(".")).toHaveLength(each.length);
  });

  it("says of each what its text does not write at its own atoms", () => {
    // (the plain X at a zinc, which may be a tetrahedral one: said at the metal, wherever its complex stands among the others)
    const { model, ids } = together([sphos, zinc(), zinc()]);
    expect(smilesToCopy(zinc()).left).toEqual([1]);
    expect(smilesToCopy(model).left).toEqual([ids[1].get(1), ids[2].get(1)]);
    // (and a wedge that states nothing, a carbon's with two methyls)
    const wedge: Model = {
      atoms: [at(1, "C", 0, 0), at(2, "C", 1.3, 0.75), at(3, "C", -1.3, 0.75), at(4, "Cl", 0.75, -1.3), at(5, "Br", -0.75, -1.3)],
      bonds: [2, 3, 4, 5].map((b): Bond => ({ id: 10 + b, a: 1, b, order: 1, ...(b === 4 ? { stereo: "up", narrow: 1 } : {}) }) as Bond),
    };
    const beside = together([sphos, wedge, wedge]);
    expect(smilesToCopy(wedge).left).toEqual([1]);
    expect(smilesToCopy(beside.model).left).toEqual([beside.ids[1].get(1), beside.ids[2].get(1)]);
  });

  it("writes a square drawn as one, beside the same complex drawn so that it may be tetrahedral", () => {
    const plain = drawnWritten(zinc());
    const square = drawnWritten(zinc(true));
    expect([plain.smiles.includes("@SP"), plain.left, square.smiles.includes("@SP"), square.left]).toEqual([false, true, true, false]);
    expect(drawnSmiles(together([zinc(), zinc(true)]).model)).toBe(`${plain.smiles}.${square.smiles}`);
    expect(drawnSmiles(together([zinc(true), zinc()]).model)).toBe(`${square.smiles}.${plain.smiles}`);
  });
});
