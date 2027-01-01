// Several complexes pasted as one text: each drawn as it is alone, no more laid out for them together than for each, those alike once, and
// set beside each other; a salt as before, as one. And a label inside a ring that is not its own, which both measures count.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { MENO } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import { fragmentsOf } from "./pieces";
import { partOf } from "./structuresIn";
import { unitsApart } from "./complexesApart";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { closedRings, insideRings, throughRings } from "./insideRings";
import * as layOut from "./layOut";
import { labelsClearAtMetals } from "./labelsAtMetals";
import { liesOnItself } from "./namedWhereCrossed";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const laying = vi.spyOn(layOut, "layOut");
beforeEach(() => void laying.mockClear());
const typed = async (smiles: string): Promise<Model> => withoutStereoOpen(await structureFromSmiles(smiles, MENO));
/** A drawing wherever it stands: each atom as it is written, and its place from the first. */
const drawn = (m: Model) => m.atoms.map((a) => [a.el, Math.round((a.x - m.atoms[0].x) * 1e3) / 1e3 + 0, Math.round((a.y - m.atoms[0].y) * 1e3) / 1e3 + 0]);
const each = (m: Model) => fragmentsOf(m, false).map((ids) => partOf(m, ids));
const identity = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;

const XPHOS_G3 = "CC(C)c1cc(C(C)C)cc(C(C)C)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)->[Pd]%11(OS(C)(=O)=O)c%12ccccc%12-c%13ccccc%13[NH2]->%11";
const PPh3 = "P(c1ccccc1)(c1ccccc1)c1ccccc1";
const CIS = `Cl[Pd@SP1](Cl)(<-${PPh3})<-${PPh3}`;
// (a configuration given, and the hydrogens a layout draws where two rings meet)
const fused = (metal: string) => `CP(C)([C@H]1CC[C@@H]2CCCC[C@H]2C1)->[${metal}](Cl)Cl`;
const TRANS = `Cl[Pd@SP2](Cl)(<-${PPh3})<-${PPh3}`;

describe("several complexes pasted as one text", () => {
  it("are each drawn as alone, their groups by name where they are alone, with no more laid out, and side by side", async () => {
    const texts = [XPHOS_G3, CIS, TRANS, fused("Pd"), fused("Pt")];
    const alone: Model[] = [];
    for (const t of texts) alone.push(await typed(t));
    const asked = laying.mock.calls.length;
    laying.mockClear();
    const all = await typed(texts.join("."));
    expect(laying.mock.calls.length).toBeLessThanOrEqual(asked);
    const parts = each(all);
    expect(parts.map(drawn)).toEqual(alone.map(drawn));
    expect(parts.map(identity)).toEqual(alone.map(identity));
    expect(new Set([...all.atoms, ...all.bonds].map((x) => x.id)).size).toBe(all.atoms.length + all.bonds.length);
    // (a bond and a half from the ink of one to the ink of the next, a label's letters within a bond of its atom)
    const spans = parts.map((p) => [Math.min(...p.atoms.map((a) => a.x)), Math.max(...p.atoms.map((a) => a.x))]).sort((p, q) => p[0] - q[0]);
    for (const k of [1, 2, 3, 4]) {
      const apart = (spans[k][0] - spans[k - 1][1]) / L;
      expect(apart).toBeGreaterThanOrEqual(1.5 - 1e-6);
      expect(apart).toBeLessThan(3.5);
    }
  }, 60000);

  it("alike ones are laid out once", async () => {
    await typed(CIS);
    const once = laying.mock.calls.length;
    laying.mockClear();
    const three = await typed([CIS, CIS, CIS].join("."));
    expect(laying.mock.calls.length).toBe(once);
    const [p, q, r] = each(three).map(drawn);
    expect([q, r]).toEqual([p, p]);
  }, 60000);

  it("two or more complexes are apart, the ions together after them; a salt of one complex is laid out as one", () => {
    const atom = (id: number, el: string) => ({ id, x: 0, y: 0, r: 0.9, el });
    const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const, stereo: "none" as const });
    const m: Model = { atoms: [atom(1, "Pd"), atom(2, "Cl"), atom(3, "Cl"), atom(4, "Pt"), atom(5, "Cl"), atom(6, "Cl"), atom(7, "Cl"), atom(8, "O"), atom(9, "C"), atom(10, "Na")], bonds: [bond(11, 1, 2), bond(12, 1, 3), bond(13, 4, 5), bond(14, 4, 6), bond(15, 4, 7), bond(16, 8, 9)] };
    const pieces = [[1, 2, 3], [4, 5, 6, 7], [8, 9], [10]];
    expect(unitsApart(m, pieces)!.map((u) => [...u.ids])).toEqual([[4, 5, 6, 7], [1, 2, 3], [8, 9, 10]]);
    expect(unitsApart(m, pieces.slice(1))).toBeNull();
  });
});

describe("a label inside a ring that is not its own", () => {
  // (its lowest edge level, its fourth atom the furthest left)
  const ring = (x: number, y: number, from: number) => Array.from({ length: 6 }, (_, k) => ({ id: from + k, x: (x + Math.cos((Math.PI * k) / 3)) * L, y: (y + Math.sin((Math.PI * k) / 3)) * L, r: 0.9, el: "C" }));
  const round = (from: number, id: number) => Array.from({ length: 6 }, (_, k) => ({ id: id + k, a: from + k, b: from + ((k + 1) % 6), order: 1 as const, stereo: "none" as const }));

  it("counts where it touches no line of it, and a carbon's ring's own atoms do not", () => {
    const m: Model = { atoms: [...ring(0, 0, 1), { id: 7, x: 0, y: 0, r: 0.9, el: "F", charge: -1 }], bonds: round(1, 10) };
    expect(liesOnItself(m)).toEqual([[7, 1, 2, 3, 4, 5, 6]]);
    expect(liesOnItself({ ...m, atoms: m.atoms.map((a) => (a.id === 7 ? { ...a, x: 3 * L } : a)) })).toEqual([]);
  });

  it("is turned out of it about its metal, and the metal's bond off the ring's edge", () => {
    const turn = (20 * Math.PI) / 180;
    // (a chloride, 7 on the palladium, 8, within the cyclohexyl of its phosphine, 9, its letters clear of every line)
    const m: Model = {
      atoms: [...ring(1, Math.sqrt(3) / 2, 1), { id: 7, x: Math.cos(turn) * L, y: Math.sin(turn) * L, r: 0.9, el: "Cl" }, { id: 8, x: 0, y: 0, r: 0.9, el: "Pd" }, { id: 9, x: -0.5 * L, y: Math.sqrt(3) * L, r: 0.9, el: "P" }],
      bonds: [...round(1, 10), { id: 20, a: 8, b: 7, order: 1, stereo: "none" }, { id: 21, a: 8, b: 9, order: 1, stereo: "none" }, { id: 22, a: 9, b: 4, order: 1, stereo: "none" }],
    };
    const faults = (x: Model) => [insideRings(x.atoms, [6], closedRings(x)).length, throughRings(x.atoms, [[7, 6]], closedRings(x)).length];
    expect(faults(m)).toEqual([1, 1]);
    expect(faults(labelsClearAtMetals(m, MENO))).toEqual([0, 0]);
    // (and where its letters come by others there: the ring counts for more)
    const crowded: Model = { ...m, atoms: [...m.atoms, { id: 30, x: 0.94 * L, y: -L, r: 0.9, el: "F", charge: -1 }, { id: 31, x: 1.55 * L, y: -0.45 * L, r: 0.9, el: "F", charge: -1 }] };
    expect(faults(labelsClearAtMetals(crowded, MENO))).toEqual([0, 0]);
  });
});
