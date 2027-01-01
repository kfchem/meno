/**
 * cis- and trans- before the formula of a complex of four donors, two of them alike (docs/CTFILE.md): the drawing has the two alike side by
 * side, or across from each other, and says so when it is read again. Which are across is written by hand.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { identity } from "../../../../lib/chem/identity";
import { aloneInput, labelRead, placedStructure } from "../../../../lib/chem/abbreviationPlace";
import { layout2D } from "../../../../lib/layout/engine";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { namedArriving } from "./namedArriving";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { cleanUp } from "./cleanUp";
import { smilesToCopy } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { identityInputOf, labelsDrawnOut } from "./identityOf";
import { resolve } from "./resolve";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const STYLE = STYLE_PRESETS[0].style;
const whatItIs = (m: Model): string => identity(identityInputOf(labelsDrawnOut(m)).input).text;

/** The donors across from each other at the first metal, by their elements; "" where the drawing says none. */
function across(m: Model): string {
  const { input } = identityInputOf(labelsDrawnOut(m));
  return (input.arrangements?.[0]?.pairs ?? []).map((p) => p.map((i) => input.atoms[i].el).sort().join("-")).sort().join(" ");
}
const marked = (m: Model): boolean => labelsDrawnOut(m).atoms.some((a) => a.unsure?.said.includes(ARRANGEMENT_SAID));

async function cleaned(model: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  const { atoms, bonds } = store.getState().model;
  store.getState().setSel({ atoms: new Set(atoms.map((a) => a.id)), bonds: new Set(bonds.map((b) => b.id)) });
  await cleanUp(store, atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels: "drawnOut" }, { part: store.getState().sel });
  return store.getState().model;
}

/** How far, in bonds, the atoms of `now` are at most from those of `was`, each drawing about its own middle. */
function moved(was: Model, now: Model): number {
  const middle = (m: Model) => [m.atoms.reduce((t, a) => t + a.x, 0) / m.atoms.length, m.atoms.reduce((t, a) => t + a.y, 0) / m.atoms.length];
  const [[wx, wy], [nx, ny]] = [middle(was), middle(now)];
  return Math.max(...now.atoms.map((a) => Math.min(...was.atoms.filter((b) => b.el === a.el).map((b) => Math.hypot(a.x - nx - (b.x - wx), a.y - ny - (b.y - wy)) / L))));
}

describe("cis- and trans- of four donors, two of them alike", () => {
  // (by hand: trans, the two alike are across from each other, and so are the other two; cis, each of the two is across from one of the others)
  it.each([
    ["cis-PtCl2(NH3)2", "Cl-N Cl-N"],
    ["trans-PtCl2(NH3)2", "Cl-Cl N-N"],
    ["cis-[Pt(NH3)2Cl2]", "Cl-N Cl-N"],
    ["trans-PdCl2(PPh3)2", "Cl-Cl P-P"],
    ["cis-PtCl2(PMe3)2", "Cl-P Cl-P"],
    ["trans-IrCl(CO)(PPh3)2", "C-Cl P-P"],
    ["cis-[Pt(NH3)2(py)2]Cl2", "N-N N-N"],
  ])("%s: put down, drawn out of its label, cleaned up and as SMILES it is the one isomer", async (name, pairs) => {
    const [first] = resolve(name, "molecule").readings;
    expect(first?.as).toBe("label");
    const put = await namedArriving(name, STYLE);
    expect(put.bonds.length).toBeGreaterThan(3);
    const pasted = await structureFromSmiles(smilesToCopy(put).smiles, STYLE);
    const clean = await cleaned(put);
    for (const [way, m] of Object.entries({ put, drawn: namedDrawn(name), clean, pasted })) {
      expect([way, across(m), marked(m)]).toEqual([way, pairs, false]);
      expect([way, whatItIs(m)]).toEqual([way, whatItIs(put)]);
    }
    if (!put.atoms.some((a) => a.el.length > 2)) expect(moved(put, clean)).toBeLessThan(0.01);
  }, 60000);

  it("a donor changes places with all it carries: a phosphine's carbons stay a bond from it", () => {
    for (const name of ["cis-PtCl2(PMe3)2", "trans-PtCl2(PMe3)2", "trans-IrCl(CO)(PPh3)2"]) {
      const m = namedDrawn(name);
      const at = new Map(m.atoms.map((a) => [a.id, a]));
      const lengths = m.bonds.filter((b) => [at.get(b.a)!.el, at.get(b.b)!.el].sort().join("-") === "C-P").map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y) / L);
      expect(lengths.length, name).toBe(6);
      expect([Math.min(...lengths), Math.max(...lengths)].map((d) => +d.toFixed(2)), name).toEqual([1, 1]);
    }
  });

  it("a chelate's donor is never turned away from its other one: laid out otherwise than its name says, it stays as laid", () => {
    const s = labelRead("PPh3 Pd G3", [])!;
    const laid = layout2D(aloneInput(s));
    const [[o, across], [p, q]] = s.arrangements![0].pairs;
    // (each donor of the second pair on the place of one of the first: every way the layout may have set them otherwise)
    for (const [one, other] of [[o, p], [o, q], [across, p], [across, q]]) {
      const swapped = (v: readonly number[]) => v.map((x, i) => (i === one ? v[other] : i === other ? v[one] : x));
      const asLaid = { ...laid, x: swapped(laid.x), y: swapped(laid.y) };
      const { atoms } = placedStructure(s, [], 1, true, asLaid);
      const apart = (at: (i: number) => { x: number; y: number }) => s.atoms.flatMap((_, i) => s.atoms.slice(0, i).map((__, j) => +Math.hypot(at(i).x - at(j).x, at(i).y - at(j).y).toFixed(3)));
      expect(apart((i) => atoms[i]), `${one} ${other}`).toEqual(apart((i) => ({ x: asLaid.x[i], y: asLaid.y[i] })));
    }
  });

  it("are two compounds, and a third is not told", async () => {
    const [cis, trans, open] = await Promise.all(["cis-PtCl2(NH3)2", "trans-PtCl2(NH3)2", "PtCl2(NH3)2"].map(async (n) => whatItIs(await namedArriving(n, STYLE))));
    expect(new Set([cis, trans, open]).size).toBe(3);
  }, 30000);

  it("say nothing whole of other formulas: those stay their words", async () => {
    for (const name of ["cis-[Co(en)2Cl2]+", "cis-PtCl(NH3)3", "trans-Pt(PPh3)4", "trans-PtCl2(NH3)4", "cis-PtCl(Br)(NH3)(py)", "fac-PtCl2(NH3)2"]) {
      const put = await namedArriving(name, STYLE);
      expect(put.bonds, name).toEqual([]);
    }
  }, 30000);
});
