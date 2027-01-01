/**
 * A bond between two metals ends at their symbols, as every other bond does at a label: where the two would leave less than a third of it
 * to be seen, the smaller side is set out whole along it, and nothing else is longer or turned for it.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { buildTextLabels, labelHulls, labelSetOf, layoutMolecule } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { structureFromSmiles } from "./fromSmiles";

const L = NOMINAL_BOND_LENGTH;
const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => (await structureFromSmiles(smiles, style)) as Model;
const at = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
const lengthOf = (m: Model, b: Model["bonds"][number]) => Math.hypot(at(m, b.a).x - at(m, b.b).x, at(m, b.a).y - at(m, b.b).y);
const metals = (m: Model, el: string) => m.atoms.filter((a) => a.el === el);
const between = (m: Model, el: string) => m.bonds.find((b) => at(m, b.a).el === el && at(m, b.b).el === el)!;

/** Of a drawing whose two `el` lie side by side: the lines of the bond between them, and how far each symbol's ink is from where they end. */
function seen(m: Model, el: string) {
  const opts = editorLayoutOptions(style, { minLinePx: 0, ownCuts: false });
  const atoms = m.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, el: a.el }));
  const bonds = layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i])));
  const [left, right] = metals(m, el).sort((p, q) => p.x - q.x);
  expect(Math.abs(left.y - right.y)).toBeLessThan(1e-6);
  const { lines } = layoutMolecule(atoms, bonds, opts, (style.bondLengthPt * 96) / 72 / L);
  const own = lines.filter((l) => Math.abs(l.y1 - l.y2) < 1e-6 && Math.min(l.x1, l.x2) > left.x && Math.max(l.x1, l.x2) < right.x);
  const ink = (id: number) =>
    buildTextLabels(atoms, opts, bonds)
      .filter((t) => t.atom != null && (atoms[t.atom]?.id === id || t.atom === id) && Math.abs(t.x - at(m, id).x) < L)
      .flatMap((t) => labelHulls(t, opts.fontPx, labelSetOf(opts), false).flat().map((q) => t.x + q.x));
  const [from, to] = [Math.min(...own.flatMap((l) => [l.x1, l.x2])), Math.max(...own.flatMap((l) => [l.x1, l.x2]))];
  return { lines: own.length, long: to - from, clearLeft: from - Math.max(...ink(left.id)), clearRight: Math.min(...ink(right.id)) - to };
}

/** Each with how many lines its bond has, and whether the symbols leave less than a third of a bond of the usual length to be seen. */
const CASES: [string, string, string, number, boolean][] = [
  ["the acetate of molybdenum, its acetates on one oxygen each", "CC(=O)O[Mo](OC(C)=O)$[Mo](OC(C)=O)OC(C)=O", "Mo", 4, true],
  ["hexamethoxydimolybdenum", "CO[Mo](OC)(OC)#[Mo](OC)(OC)OC", "Mo", 3, true],
  ["octachlorodirhenium, the e of neither symbol between the two", "Cl[Re](Cl)(Cl)(Cl)$[Re](Cl)(Cl)(Cl)Cl", "Re", 4, false],
];

describe("a bond between two metals that lies along the line", () => {
  it.each(CASES)("%s: every line of it stops clear of both symbols, a third of it seen", async (_name, smiles, el, lines, hidden) => {
    const m = await placed(smiles);
    const s = seen(m, el);
    const long = lengthOf(m, between(m, el));
    expect(s.lines).toBe(lines);
    expect(s.clearLeft).toBeGreaterThan(0);
    expect(s.clearRight).toBeGreaterThan(0);
    // (octachlorodirhenium's is laid out 1.9 bonds long, more than the third asked: ./metalPairEven)
    if (el === "Re") {
      expect(long / L).toBeCloseTo(1.9, 2);
      expect(s.long).toBeGreaterThan(long / 3);
    } else expect(s.long).toBeCloseTo(long / 3, 4);
    // (a bond of the usual length between them, as it was laid out)
    const [left, right] = metals(m, el).sort((p, q) => p.x - q.x);
    const near = new Set([right.id]);
    for (const id of near) for (const b of m.bonds) if (b !== between(m, el)) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) if (p === id) near.add(q);
    const short: Model = { ...m, atoms: m.atoms.map((a) => (near.has(a.id) ? { ...a, x: a.x - (right.x - left.x - L) } : a)) };
    expect(seen(short, el).long < L / 3 - 1e-6).toBe(hidden);
  });

  it("nothing else is longer for it, and cleaned up it is drawn the same again", async () => {
    const m = await placed(CASES[0][1]);
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: m, nextId: 1000 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    await cleanUp(store);
    for (const x of [m, store.getState().model]) {
      expect(lengthOf(x, between(x, "Mo"))).toBeCloseTo(lengthOf(m, between(m, "Mo")), 4);
      for (const b of x.bonds) if (b !== between(x, "Mo") && ![at(x, b.a).el, at(x, b.b).el].includes("Mo")) expect(lengthOf(x, b)).toBeCloseTo(L, 4);
    }
  });

  it("two metals a ring holds, and two that are no metals, keep their bond's length", async () => {
    const ring = await placed("C1C[Mo]2(Cl)CC[Mo]12Cl");
    expect(lengthOf(ring, between(ring, "Mo"))).toBeLessThan(L * 1.45);
    // (beside a compound of a metal's, so that the drawing holds one)
    const disilane = await placed("Cl[29Si](Cl)(Cl)[29Si](Cl)(Cl)Cl.C[Hg]C");
    expect(lengthOf(disilane, between(disilane, "Si"))).toBeCloseTo(L, 4);
  });
});
