import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { identityText } from "../../../../lib/chem/identity";
import { MENO } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { asKeyLays, cleanUp, complexPlaced } from "./cleanUp";
import { smilesDrawing } from "./fromSmiles";
import { identityOfDrawn, structureInputOf } from "./identityOf";
import { liesOnItself } from "./namedWhereCrossed";

// Complexes typed by their formula or a SMILES, then cleaned up by the page's command: nothing refused, and one drawing by every path
// (docs/LAYOUT-2D.md, *7. Metals*).

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const typed = async (formula: string): Promise<Model> => asKeyLays(await complexPlaced(namedDrawn(formula)!, MENO), MENO);

/** `m` put down on a page alone and cleaned up by its command: what it says, or null, and the drawing then. */
async function cleaned(m: Model): Promise<{ said: string | null; now: Model }> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(m);
  const said = await cleanUp(store, null).then(() => null, (e: Error) => e.message);
  return { said, now: store.getState().model };
}

const metalOf = (m: Model) => m.atoms.find((a) => ["Pd", "Pt", "Ru", "Rh", "Mo", "Fe"].includes(a.el))!;
/** The ways the bonds of `m`'s metal go, in degrees, in turn. */
function ways(m: Model): number[] {
  const metal = metalOf(m);
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const round = m.bonds.flatMap((b) => (b.a === metal.id ? [b.b] : b.b === metal.id ? [b.a] : [])).map((i) => at.get(i)!);
  return round.map((d) => (Math.round((Math.atan2(d.y - metal.y, d.x - metal.x) * 180) / Math.PI) + 360) % 360).sort((p, q) => p - q);
}
/** How far, in bonds, an atom of the one drawing is at the most from the nearest of its element in the other, both about their metal. */
function apart(p: Model, q: Model): number {
  const places = (m: Model) => m.atoms.map((a) => ({ el: a.el, x: (a.x - metalOf(m).x) / NOMINAL_BOND_LENGTH, y: (a.y - metalOf(m).y) / NOMINAL_BOND_LENGTH }));
  const [a, b] = [places(p), places(q)];
  const most = (of: typeof a, to: typeof a) => Math.max(...of.map((u) => Math.min(...to.filter((v) => v.el === u.el).map((v) => Math.hypot(u.x - v.x, u.y - v.y)))));
  return a.length === b.length ? Math.max(most(a, b), most(b, a)) : Infinity;
}

describe("a complex typed and then cleaned up", () => {
  it.each(["PdCl2(nbd)", "RuCl2(nbd)", "PtMe2(nbd)"])("%s: norbornadiene's two C=C side by side are read as they are drawn: nothing refused, nothing moved", async (formula) => {
    const m = await typed(formula);
    const { said, now } = await cleaned(m);
    expect(said).toBeNull();
    expect(apart(now, m)).toBeLessThan(0.01);
    expect(identityOfDrawn(now).text).toBe(identityOfDrawn(m).text);
  });

  it("RuCl2(dppb)(en): its two chlorides each on a line of their own, though a phenyl's name pushes them to one", async () => {
    const m = await typed("RuCl2(dppb)(en)");
    const { said, now } = await cleaned(m);
    expect(said).toBeNull();
    expect(ways(now)).toEqual([30, 90, 150, 210, 270, 330]);
    expect(liesOnItself(now)).toEqual([]);
    // (its phenyls by name, each read as the group it is)
    const whole = (d: Model) => identityText(structureInputOf(d).input);
    expect(whole(now)).toBe(whole(m));
  });
});

describe("a diene bound to its metal by a bond to each of its four carbons", () => {
  const NBD = "<-[CH]4=[CH]->1C5[CH]->2=[CH]->3C4C5";
  const COD = "<-[CH]4=[CH]->1CC[CH]->2=[CH]->3CC4";
  const CO = "(<-[C-]#[O+])";
  it.each([
    ["PdCl2(nbd)", `Cl[Pd]123(Cl)${NBD}`],
    ["PdCl2(cod)", `Cl[Pd]123(Cl)${COD}`],
    ["Mo(CO)4(nbd)", `[Mo]123${CO}${CO}${CO}${CO}${NBD}`],
  ])("%s: drawn as the same typed by its formula, and cleaned up so", async (formula, smiles) => {
    const m = await smilesDrawing(smiles, MENO);
    const byName = await typed(formula);
    expect(apart(m, byName)).toBeLessThan(0.05);
    expect(identityOfDrawn(m).text).toBe(identityOfDrawn(byName).text);
    const { said, now } = await cleaned(m);
    expect(said).toBeNull();
    expect(apart(now, m)).toBeLessThan(0.01);
  });

  it("butadiene's four atoms are one system, as before, and one C=C alone keeps its two bonds", async () => {
    const butadiene = await smilesDrawing(`[Fe]123${CO}${CO}${CO}<-[CH2]=[CH]->1[CH]->2=[CH2]->3`, MENO);
    expect(butadiene.bonds.filter((b) => b.endpoints?.length).map((b) => b.endpoints!.length)).toEqual([4]);
    const zeise = await smilesDrawing("Cl[Pt-]1(Cl)(Cl)<-[CH2]=[CH2]->1", MENO);
    expect(zeise.bonds.filter((b) => b.endpoints?.length)).toEqual([]);
    expect(ways(zeise).length).toBe(5);
  });
});
