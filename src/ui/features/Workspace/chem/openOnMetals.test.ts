/**
 * What is said of a complex put down from its SMILES, drawn by the app's own layout and read back from that drawing: the stereocentres its
 * ligands' donors really are, and none they only seem to be (lib/chem/perception/stereo/ties, ./open).
 */
import { expect, it, vi } from "vitest";
import { MENO } from "../../../../lib/chem/style";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { editorModelOf } from "../utils/io";
import { blockOf } from "./blocks3d";
import { cleanUp } from "./cleanUp";
import { opensAt, structureFromSmiles } from "./fromSmiles";
import { formulaOf } from "./make3d";
import { stereoOpenSaid } from "./openSaid";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

it.each([
  ["[Co(tacn)2]3+", "[Co+3]123456.[NH]17CC[NH]2CC[NH]3CC7.[NH]48CC[NH]5CC[NH]6CC8", null],
  ["the same, its bonds with charges", "[Co-3]123456.[NH+]17CC[NH+]2CC[NH+]3CC7.[NH+]48CC[NH+]5CC[NH+]6CC8", null],
  ["Mo(CO)3(tacn)", "[Mo]123456.[C-]4#[O+].[C-]5#[O+].[C-]6#[O+].[NH]17CC[NH]2CC[NH]3CC7", null],
  ["RuCl3(Me3tacn)", "Cl[Ru]123(Cl)Cl.CN14CCN2(C)CCN3(C)CC4", null],
  ["a tacn beside three unlike ligands", "Cl[Co+]123([NH3])[OH2].[NH]14CC[NH]2CC[NH]3CC4", null],
  ["[Co(dien)2]3+", "[Co+3]123456.[NH2]1CC[NH]2CC[NH2]3.[NH2]4CC[NH]5CC[NH2]6", null],
  ["Co(edta)", "[Co-]123456.N1(CC(=O)O2)(CC(=O)O3)CCN4(CC(=O)O5)CC(=O)O6", null],
  ["a tris(pyrazolyl)borate on zinc", "Cl[Zn]123.[BH-](n4cccn41)(n4cccn42)n4cccn43", null],
  ["a tris(pyrazolyl)borate and three CO on manganese", "[Mn]123456.[C-]4#[O+].[C-]5#[O+].[C-]6#[O+].[BH-](n4cccn41)(n4cccn42)n4cccn43", null],
  ["three unlike N in the ring of nine", "Cl[Ru]123(Cl)Cl.[NH]14CCN2(C)CCN3(CC)CC4", "3 stereocentres not specified"],
  ["Gd(DOTA)", "[Gd-]12345678.N19(CC(=O)O5)CCN2(CC(=O)O6)CCN3(CC(=O)O7)CCN4(CC(=O)O8)CC9", null],
  ["[Co(tren)Cl2]+", "Cl[Co+]1234Cl.N1(CC[NH2]2)(CC[NH2]3)CC[NH2]4", null],
  ["[Ni(cyclam)]2+", "[Ni+2]1234.[NH]15CC[NH]2CCC[NH]3CC[NH]4CCC5", "4 stereocentres not specified"],
  ["the same, its bonds with charges", "[Ni-2]1234.[NH+]15CC[NH+]2CCC[NH+]3CC[NH+]4CCC5", "4 stereocentres not specified"],
  ["an N-methyl-1,2-diaminoethane on cobalt", "[NH3][Co+3]12([NH3])([NH3])[NH3].C[NH]1CC[NH2]2", "1 stereocentre not specified"],
])("%s: as put down, opened from its file, cleaned up, and drawn by hand", async (_name, smiles, said) => {
  const { stereoOpen, ...drawn } = await structureFromSmiles(smiles);
  expect(stereoOpenSaid(stereoOpen)).toBe(said);
  const opened = editorModelOf(moleculesToEditorModel(readMoleculesFromText(blockOf(drawn).molblock, "mol")).model);
  expect(await openOf(opened)).toBe(said);
  expect(await openOf(await cleaned(opened))).toBe(said);
  for (const turn of [1, 2, 3]) for (const wedged of [false, true]) expect(await openOf(byHand(drawn, turn, wedged))).toBe(said);
}, measured(1_650));

/** What is said of `m` as it lies on the page. */
async function openOf(m: Model): Promise<string | null> {
  const open = await opensAt(m, m.atoms.map((a) => a.id))();
  return stereoOpenSaid(open as Parameters<typeof stereoOpenSaid>[0]);
}

/** `m` on a page, cleaned up by its command: as it then is, or as it was where that leaves it. */
async function cleaned(m: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(m);
  await cleanUp(store, null).catch(() => null);
  return store.getState().model;
}

/** `m` with its metal's donors evenly round it in an order of `turn`'s, every other atom somewhere beyond - and, `wedged`, four of six bonds of the metal's drawn before the page and behind it. */
function byHand(m: Model, turn: number, wedged: boolean): Model {
  const metal = m.atoms.find((a) => ["Co", "Mo", "Ru", "Gd", "Zn", "Ni", "Mn"].includes(a.el))!.id;
  const donors = m.bonds.flatMap((b) => (b.a === metal ? [b.b] : b.b === metal ? [b.a] : []));
  const n = donors.length;
  const place = new Map(donors.map((d, k) => [d, (k * (turn === 2 && n % 2 ? 2 : turn === 3 && n % 5 ? 5 : 1) + (turn === 2 && k % 2 && n % 2 === 0 ? 2 : 0)) % n]));
  const at = (id: number, k: number) => {
    const [r, deg] = place.has(id) ? [2.2, 90 - (360 / n) * place.get(id)!] : [3.6 + ((k * 37) % 17) / 6, k * 47.3 + turn * 13];
    return id === metal ? { x: 0, y: 0 } : { x: r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) };
  };
  const bonds = m.bonds.map(({ stereo: _stereo, behindLaid: _behind, ...b }) => {
    const d = b.a === metal ? b.b : b.b === metal ? b.a : null;
    const stereo = wedged && n === 6 && d != null ? ([undefined, "down", "up", undefined, "up", "down"] as const)[place.get(d)!] : undefined;
    return stereo ? { ...b, a: metal, b: d!, stereo } : b;
  });
  return { atoms: m.atoms.map((a, k) => ({ ...a, ...at(a.id, k) })), bonds } as Model;
}

/** A ring of nine on three corners of an octahedron about cobalt, or two, the second the first through the metal, in made-up places; three chlorides across from one alone. */
function ringsIn3d(two: boolean) {
  type Place = [number, number, number];
  const atoms: { el: string; x: number; y: number; z: number }[] = [{ el: "Co", x: 0, y: 0, z: 0 }];
  const bonds: { a1: number; a2: number; order: number }[] = [];
  const bond = (a1: number, a2: number) => bonds.push({ a1, a2, order: 1 });
  const add = (el: string, [x, y, z]: Place) => atoms.push({ el, x, y, z }) - 1;
  const at = (s: number, k: number, along: number, toward: number, last: number): Place => {
    const v: Place = [0, 0, 0];
    [along, toward, last].forEach((x, i) => (v[(k + i) % 3] = s * x));
    return v;
  };
  for (const s of two ? [1, -1] : [1]) {
    const n = [0, 1, 2].map((k) => add("N", at(s, k, 2, 0, 0)));
    n.forEach((d, k) => {
      bond(0, d);
      bond(d, add("H", at(s, k, 2.35, -0.67, -0.67)));
      const [p, q] = [add("C", at(s, k, 2.5, 1.35, 0.3)), add("C", at(s, (k + 1) % 3, 2.5, 0.3, 1.35))];
      for (const [x, y] of [[d, p], [p, q], [q, n[(k + 1) % 3]]]) bond(x, y);
      for (const h of [at(s, k, 2.5, 1.75, 1.3), at(s, k, 3.45, 1.4, -0.2)]) bond(p, add("H", h));
      for (const h of [at(s, (k + 1) % 3, 2.5, 1.3, 1.75), at(s, (k + 1) % 3, 3.45, -0.2, 1.4)]) bond(q, add("H", h));
    });
  }
  if (!two) for (const k of [0, 1, 2]) bond(0, add("Cl", at(-1, k, 2.3, 0, 0)));
  return { atoms, bonds } as unknown as Parameters<typeof formulaOf>[1];
}

it.each([["two rings of nine on cobalt", true], ["one, and three chlorides", false]])("%s, drawn from 3D: no centre left open, and no wedge at an N-H, which would state nothing", async (_name, two) => {
  const { model } = await formulaOf(async () => null, ringsIn3d(two), 0, MENO);
  expect(await openOf(model)).toBeNull();
  const n = new Set(model.atoms.flatMap((a) => (a.el === "N" ? [a.id] : [])));
  expect(n.size).toBe(two ? 6 : 3);
  expect(model.bonds.filter((b) => b.stereo && n.has(b.a))).toEqual([]);
});
