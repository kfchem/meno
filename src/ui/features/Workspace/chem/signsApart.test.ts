import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { buildTextLabels, labelHulls, labelSetOf, markCircle, placeLabel, type Atom, type Bond } from "../../../../lib/chem/layout2d";
import { MENO, STYLE_PRESETS } from "../../../../lib/chem/style";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";
import { smilesDrawing } from "./fromSmiles";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

type Pt = { x: number; y: number };
const apart = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);

/** Each sign in its circle, by the atom it is of, and the letters of each label, as the page draws `atoms` and `bonds`. */
function signs(atoms: Atom[], bonds: Bond[], as = editorLayoutOptions(MENO)) {
  const labels = buildTextLabels(atoms, as, bonds);
  const at = labels.flatMap((t) => placeLabel(t, as.fontPx, labelSetOf(as)).flatMap((run) => (run.mark === "charge" ? [{ of: (t.atom ?? t.markOf)!, ...markCircle(run) }] : [])));
  const letters = labels.flatMap((t) => (t.beside ? [] : [{ of: t.atom!, corners: labelHulls(t, as.fontPx, labelSetOf(as), false).flatMap((h) => h.map((p) => ({ x: t.x + p.x, y: t.y + p.y }))) }]));
  return { at, letters, labels };
}
const page = (m: Model): [Atom[], Bond[]] => [m.atoms.map((a) => layoutAtomOf(a)), layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i])))];
/** The least room between a sign and any other, circle to circle, in bond lengths. */
const least = ({ at }: ReturnType<typeof signs>) => Math.min(...at.flatMap((p, i) => at.slice(i + 1).map((q) => (apart(p.c, q.c) - p.r - q.r) / L)));

describe("the charges of two atoms near each other", () => {
  it.each([
    ["Selectfluor", "F[N+]12CC[N+](CCl)(CC1)CC2.F[B-](F)(F)F.F[B-](F)(F)F"],
    ["DABCO with both N's methylated", "C[N+]12CC[N+](C)(CC1)CC2"],
  ])("stand clear of each other in a cage drawn in space, in each style, each nearest its own atom: %s", async (_, smiles) => {
    const [atoms, bonds] = page(await smilesDrawing(smiles, MENO));
    for (const { id, style } of STYLE_PRESETS) {
      const drawn = signs(atoms, bonds, editorLayoutOptions(style));
      expect(drawn.at.length, id).toBe(atoms.filter((a) => a.charge).length);
      expect(least(drawn), id).toBeGreaterThan(0.02);
      for (const s of drawn.at) {
        const labelled = atoms.flatMap((a, i) => (a.el === "N" || a.el === "F" || a.el === "Cl" || a.el === "B" ? [i] : []));
        expect(labelled.reduce((best, i) => (apart(atoms[i], s.c) < apart(atoms[best], s.c) ? i : best), labelled[0]), id).toBe(s.of);
      }
    }
  });

  it("are put there whatever the atoms are numbered, and only the one of them is moved", async () => {
    const [atoms, bonds] = page(await smilesDrawing("C[N+]12CC[N+](C)(CC1)CC2", MENO));
    const last = atoms.length - 1;
    const turned = signs([...atoms].reverse(), bonds.map((b) => ({ ...b, a1: last - b.a1, a2: last - b.a2 })));
    const drawn = signs(atoms, bonds);
    for (const s of drawn.at) expect(apart(turned.at.find((t) => t.of === last - s.of)!.c, s.c)).toBeLessThan(1e-9);
    // (each as it is by itself, the other's charge away)
    const alone = drawn.at.map((s) => apart(signs(atoms.map((a, i) => (i === s.of ? a : { ...a, charge: 0 })), bonds).at[0].c, s.c) > 1e-9);
    expect(alone.filter(Boolean).length).toBe(1);
  });

  it("nor on another atom's letters, or its bonds; and one put by hand stays, the other going round it", () => {
    // (an NH+ of three bonds, its charge after the H as nothing else is there; then an F there)
    const n: Atom = { x: 0, y: 0, el: "N", charge: 1 } as Atom;
    const ends: Atom[] = [[-L, 0], [0, -L], [-0.6 * L, 0.8 * L]].map(([x, y]) => ({ x, y, el: "C" }) as Atom);
    const bonds = ends.map((_, i) => ({ a1: 0, a2: i + 1, order: 1 }) as Bond);
    const free = signs([n, ...ends], bonds).at[0];
    const f = { x: free.c.x, y: free.c.y, el: "F" } as Atom;
    const beside = signs([n, ...ends, f], bonds);
    expect(Math.min(...beside.letters.find((l) => l.of === 4)!.corners.map((p) => apart(p, beside.at[0].c)))).toBeGreaterThan(beside.at[0].r);
    expect(apart(beside.at[0].c, free.c)).toBeGreaterThan(0.2 * L);
    // (an N+ above it, of four bonds, whose own charge a hand put where the first's would be)
    const as = editorLayoutOptions(MENO);
    const far = { x: free.c.x, y: free.c.y + 1.2 * L };
    const byHand = { ...n, ...far, chargeAt: { x: (free.c.x - far.x) / as.fontPx, y: (free.c.y - far.y) / as.fontPx } } as Atom;
    const more = [[-0.9, 0.5], [0, 1], [0.9, 0.5], [1, 0]].map(([x, y]) => ({ x: far.x + x * L, y: far.y + y * L, el: "C" }) as Atom);
    const both = signs([n, ...ends, byHand, ...more], [...bonds, ...more.map((_, i) => ({ a1: 4, a2: 5 + i, order: 1 }) as Bond)]);
    // (and it is the charge that does it: without it, the first's is where it was)
    const without = signs([n, ...ends, { ...n, ...far, charge: 0, el: "Si" } as Atom, ...more], [...bonds, ...more.map((_, i) => ({ a1: 4, a2: 5 + i, order: 1 }) as Bond)]);
    expect(apart(without.at[0].c, free.c)).toBeLessThan(1e-9);
    expect(apart(both.at.find((s) => s.of === 4)!.c, free.c)).toBeLessThan(0.05 * L);
    expect(least(both)).toBeGreaterThan(0.02);
    expect(apart(both.at.find((s) => s.of === 0)!.c, free.c)).toBeGreaterThan(0.2 * L);
  });
});
