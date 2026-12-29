/**
 * A complex named by the name of one known compound comes with its donors across from each other as that compound has them
 * (lib/chem/reagents `across`): by its closed label, drawn out, cleaned up, copied as SMILES and read again, one compound, with no mark.
 * The same bonds with no arrangement given are not told so, and with another arrangement are another compound. A formula two
 * arrangements share says none. The pairs across are worked out by hand, from the sources docs/LAYOUT-2D.md names.
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { identity } from "../../../../lib/chem/identity";
import { styleOf } from "../../../../lib/chem/style";
import { aloneInput, labelRead, placedStructure } from "../../../../lib/chem/abbreviationPlace";
import { layout2D } from "../../../../lib/layout/engine";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { namedDrawn } from "../utils/quickAddSmiles";
import { namedArriving } from "./namedArriving";
import { cleanUp, complexPlaced } from "./cleanUp";
import { CleanUpRefused } from "./cleanUpSaid";
import { smilesToCopy } from "./drawnSmiles";
import { opensDrawn, structureFromSmiles } from "./fromSmiles";
import type { StereoOpen } from "./openSaid";
import { identityInputOf, labelsDrawnOut } from "./identityOf";

// (Meno's own engine draws them: no plugin is asked)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

/** Each name, its metal, and its donors across from each other. */
const NAMED: [name: string, metal: string, across: string][] = [
  ["XPhos Pd G2", "Pd", "C-Cl N-P"],
  ["XPhos Pd G3", "Pd", "C-O N-P"],
  ["PPh3 Pd G4", "Pd", "C-O N-P"],
  ["PEPPSI-IPr", "Pd", "C-N Cl-Cl"],
];

const style = styleOf(createWorkspaceDocument().getState().style);
const alone = (label: string): Model => ({ atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: label }], bonds: [] });
const whatItIs = (m: Model): string => identity(identityInputOf(labelsDrawnOut(m)).input).text;
/** The donors across at the metal, by their elements; "" where the drawing says none. */
function across(m: Model, metal: string): string {
  const { input } = identityInputOf(labelsDrawnOut(m));
  const x = input.arrangements?.find((g) => input.atoms[g.metal].el === metal);
  return (x?.pairs ?? []).map((p) => p.map((i) => input.atoms[i].el).sort().join("-")).sort().join(" ");
}
const marked = (m: Model): boolean => labelsDrawnOut(m).atoms.some((a) => a.unsure?.said.includes(ARRANGEMENT_SAID));

async function cleaned(m: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: m, nextId: 5000 }));
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set<number>() });
  // (one it cannot lay out with its donors kept across it leaves as drawn, and says so: PEPPSI-IPr, typed as SMILES too)
  await cleanUp(store, ids, CLEAN_UP_DEFAULTS, { part: store.getState().sel }).catch((e: unknown) => {
    if (!(e instanceof CleanUpRefused)) throw e;
  });
  return store.getState().model;
}

describe("a complex by the name of one known compound", () => {
  it.each(NAMED)("%s: one compound by its label, drawn out, put down, cleaned up and as SMILES", async (name, metal, pairs) => {
    const drawn = namedDrawn(name);
    const put = await namedArriving(name, style);
    const { smiles } = smilesToCopy(put);
    const pasted = await structureFromSmiles(smiles, style);
    const ways = { label: alone(name), drawn, put, cleaned: await cleaned(put), pasted: "model" in pasted ? (pasted as { model: Model }).model : (pasted as unknown as Model) };
    for (const [way, m] of Object.entries(ways)) {
      expect([way, across(m, metal), marked(m)]).toEqual([way, pairs, false]);
      expect([way, whatItIs(m)]).toEqual([way, whatItIs(drawn)]);
    }
  }, 60_000);
});

describe("a named complex laid out anew", () => {
  it("keeps the donors its name gives, where its groups lay on something", async () => {
    const placed = await complexPlaced(namedDrawn("XPhos Pd G2"), style);
    expect([across(placed, "Pd"), marked(placed)]).toEqual(["C-Cl N-P", false]);
  }, 60_000);

  it("is given its arrangement only where it is drawn so", () => {
    const s = labelRead("PPh3 Pd G3", [])!;
    const laid = layout2D(aloneInput(s));
    expect(placedStructure(s, [], 1, true, laid).arranged).toEqual([0]);
    const [o, p] = [s.arrangements![0].pairs[0][0], s.arrangements![0].pairs[1][0]];
    const swapped = (v: readonly number[]) => v.map((x, i) => (i === o ? v[p] : i === p ? v[o] : x));
    expect(placedStructure(s, [], 1, true, { ...laid, x: swapped(laid.x), y: swapped(laid.y) }).arranged).toBeUndefined();
  });
});

describe("a formula that two arrangements share, and a name whose arrangement is not in the dictionary", () => {
  it.each(["Grubbs III", "PdCl2(PPh3)2", "Pd(OAc)2(PPh3)2", "PdCl2(PCy3)2", "PdCl2(P(o-tol)3)2", "IrCl(CO)(PPh3)2"])("%s: its arrangement is not given", (name) => {
    expect([across(namedDrawn(name), { G: "Ru", I: "Ir" }[name[0]] ?? "Pd"), marked(namedDrawn(name)), marked(alone(name))]).toEqual(["", true, true]);
  }, 60_000);
});

describe("what a name leaves open", () => {
  // (a palladacycle's NHMe bound to its palladium: H, methyl, aryl and metal on the one N)
  it.each([["PhDavePhos Pd G4", 1, "N"], ["PPh3 Pd G4", 1, "N"], ["proline", 1, "C"], ["XPhos Pd G3", 0, ""]] as const)("is what its SMILES does: %s", async (name, centres, el) => {
    const put = await namedArriving(name, style);
    const pasted = await structureFromSmiles(smilesToCopy(put).smiles, style);
    const named = await opensDrawn(put)();
    const said = [[put, named], [pasted, pasted.stereoOpen]] as [Model, StereoOpen | undefined][];
    for (const [m, open] of said) expect([open?.centres ?? 0, (open?.at ?? []).map((i) => m.atoms[i].el).join()]).toEqual([centres, el]);
  }, 20_000);
});
