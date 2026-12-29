/**
 * A complex whose finished drawing is kept (./complexesKept) has the one drawing by every way it comes and by Clean up (docs/LAYOUT-2D.md,
 * *A complex put down*): put down by its name it stays where it is, drawn any other way it becomes that drawing, and nothing is laid out for it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { DEFAULT_STYLE_CHOICE, MENO, type DrawingStyle } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Model } from "../store/types";
import { namedArriving } from "../utils/quickAddSmiles";
import { cleanUp, complexOf } from "./cleanUp";
import { labelJudged } from "./piecesAsked";
import { complexesKept, keptIdentity, unpacked, type KeptComplex } from "./complexesKept";
import { fourForms } from "./engineLayout";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import * as layOut from "./layOut";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const laying = vi.spyOn(layOut, "layOut");
beforeEach(() => void laying.mockClear());

const large: Partial<DrawingStyle> = { fontSize: { value: 14, unit: "pt" } };
const complexes = async (): Promise<KeptComplex[]> => [...(await complexesKept()).values()].filter((k) => k.is);
const keptOf = async (name: string): Promise<Model> => unpacked((await complexes()).find((k) => k.name === name)!);

/** `model` on a page, `changes` made to its style, and there cleaned up whole. */
async function cleaned(model: Model, options: Partial<CleanUpOptions> = {}, changes?: Partial<DrawingStyle>): Promise<{ was: Model; now: Model; steps: number }> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  if (changes) store.getState().setDocumentStyle({ ...DEFAULT_STYLE_CHOICE, changes });
  store.getState().pasteModel(model);
  const was = store.getState().model;
  const before = doc.history().undoDepth;
  store.getState().setSel({ atoms: new Set(was.atoms.map((a) => a.id)), bonds: new Set(was.bonds.map((b) => b.id)) });
  await cleanUp(store, was.atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, ...options }, { part: store.getState().sel });
  return { was, now: store.getState().model, steps: doc.history().undoDepth - before };
}

/** How far at most, in bonds, an atom of `q` is from the nearest of its element in `p`, each drawing about the middle of its atoms. */
function apart(p: readonly Atom[], q: readonly Atom[]): number {
  const about = (atoms: readonly Atom[]) => {
    const [x, y] = [atoms.reduce((t, a) => t + a.x, 0) / atoms.length, atoms.reduce((t, a) => t + a.y, 0) / atoms.length];
    return atoms.map((a) => ({ el: a.el, x: a.x - x, y: a.y - y }));
  };
  const [u, v] = [about(p), about(q)];
  return Math.max(...v.map((a) => Math.min(...u.filter((b) => b.el === a.el).map((b) => Math.hypot(a.x - b.x, a.y - b.y) / L))));
}
/** How far the atoms still there were moved, each compared with itself. */
const moved = ({ was, now }: { was: Model; now: Model }): number => {
  const at = new Map(now.atoms.map((a) => [a.id, a]));
  return Math.max(...was.atoms.flatMap((a) => (at.has(a.id) ? [Math.hypot(a.x - at.get(a.id)!.x, a.y - at.get(a.id)!.y) / L] : [])));
};

/** The same structure numbered from its end on, turned by a quarter - so that a metal of four bonds keeps its form - and its places out of shape, but at its metals: which donors stand across from each other is read there. */
function drawnAnew(m: Model): Model {
  const id = new Map(m.atoms.map((a, i) => [a.id, 900 - i]));
  const metals = new Set(m.atoms.flatMap((a) => (["Pd", "Ru", "Ir", "Mo"].includes(a.el) ? [a.id] : [])));
  const there = new Set(m.bonds.flatMap((b) => (metals.has(b.a) || metals.has(b.b) ? [b.a, b.b] : [])));
  const by = (a: Atom) => (there.has(a.id) ? 0 : 0.1 * L);
  const bent = (a: Atom) => ({ x: -a.y + by(a) * Math.sin(a.id), y: a.x + by(a) * Math.cos(3 * a.id) });
  return {
    atoms: m.atoms.map((a) => ({ ...a, id: id.get(a.id)!, ...bent(a) })).reverse(),
    // (which bonds the layout itself put behind others is said by their numbers, and nobody draws it)
    bonds: m.bonds.map(({ behindLaid: _laid, ...b }, i) => ({ ...b, id: 2000 - i, a: id.get(b.a)!, b: id.get(b.b)!, ...(b.narrow != null ? { narrow: id.get(b.narrow)! } : {}), ...(b.endpoints ? { endpoints: b.endpoints.map((x) => id.get(x)!) } : {}) })).reverse(),
  };
}

/** The atoms bound to the first `el` of `m`, their elements or names in order. */
function around(m: Model, el: string): string[] {
  const at = m.atoms.find((a) => a.el === el)!.id;
  return m.bonds.flatMap((b) => (b.a === at || b.b === at ? [m.atoms.find((a) => a.id === (b.a === at ? b.b : b.a))!.el + (b.order === 2 ? "=" : "")] : [])).sort();
}

/** Which atoms bound to the metal `el` of `m` stand across it from each other. */
function across(m: Model, el: string): string[] {
  const metal = m.atoms.find((a) => a.el === el)!;
  const donors = m.bonds.flatMap((b) => (b.a === metal.id || b.b === metal.id ? [m.atoms.find((a) => a.id === (b.a === metal.id ? b.b : b.a))!] : []));
  const angle = (p: Atom, q: Atom) => {
    const [t, u] = [Math.atan2(p.y - metal.y, p.x - metal.x), Math.atan2(q.y - metal.y, q.x - metal.x)];
    return Math.abs(Math.atan2(Math.sin(t - u), Math.cos(t - u)));
  };
  return donors.flatMap((p, i) => donors.slice(i + 1).flatMap((q) => (angle(p, q) > (5 * Math.PI) / 6 - 0.02 ? [[p.el, q.el].sort().join(" ")] : []))).sort();
}

describe("a complex put down by its name, cleaned up", () => {
  it("stays where it is, each of those kept, and nothing is laid out; and so again", async () => {
    const wrong: string[] = [];
    for (const k of await complexes()) {
      // (a salt's other ions are laid out as any other compound is)
      const once = await cleaned(complexOf(unpacked(k)));
      const again = await cleaned(once.now);
      if (moved(once) > 0.05 || moved(again) > 0.05 || again.steps) wrong.push(`${k.name}: ${moved(once).toFixed(2)}, again ${moved(again).toFixed(2)}`);
      if (laying.mock.calls.length) wrong.push(`${k.name}: laid out`);
      laying.mockClear();
    }
    expect(wrong).toEqual([]);
  }, measured(4900));

  it("stays where it is with every group asked drawn out, each that has no group by name", async () => {
    const plain = (await complexes()).filter((k) => !unpacked(k).atoms.some(labelJudged));
    expect(plain.length).toBeGreaterThan(100);
    const wrong: string[] = [];
    for (const k of plain) {
      const once = await cleaned(complexOf(unpacked(k)), { labels: "drawnOut" });
      if (moved(once) > 0.05 || laying.mock.calls.length) wrong.push(`${k.name}: ${moved(once).toFixed(2)}`);
      laying.mockClear();
    }
    expect(wrong).toEqual([]);
  }, 60000);
});

it("Clean up writes its groups by name there", async () => {
  const names = async (name: string) => (await cleaned(await keptOf(name))).now.atoms.filter(labelJudged).map((a) => a.el).sort();
  expect(await names("HG-II")).toEqual(["iPr"]);
  expect(await names("PdCl2(PPh3)2")).toEqual(["PPh3", "PPh3"]);
  expect(await names("PCy3 Pd G4")).toEqual(["OMs"]);
  expect(laying).not.toHaveBeenCalled();
});

describe("a complex drawn any other way becomes that drawing", () => {
  it.each(["HG-II", "PEPPSI-IPr", "PCy3 Pd G4", "Schrock's catalyst", "(R)-Krische's catalyst", "XPhos Pd G3"])("%s, numbered otherwise, turned and out of shape: at once, in one step", async (name) => {
    const [stays, other] = [await cleaned(await keptOf(name)), await cleaned(drawnAnew(await keptOf(name)))];
    expect(laying).not.toHaveBeenCalled();
    expect(other.steps).toBe(1);
    expect(apart(complexOf(stays.now).atoms, complexOf(other.now).atoms)).toBeLessThan(0.01);
    expect(apart(complexOf(other.now).atoms, complexOf(stays.now).atoms)).toBeLessThan(0.01);
    expect(keptIdentity(complexOf(other.now))).toBe(keptIdentity(complexOf(await keptOf(name))));
  }, 30000);

  // (each written by hand; behind it how far, in bonds, its drawing was from the one it has by its name)
  it.each([
    ["PEPPSI-IPr", "[Pd@SP2](<-[C]1N(C=CN1c1c(C(C)C)cccc1C(C)C)c1c(C(C)C)cccc1C(C)C)(<-n1cccc(Cl)c1)(Cl)Cl"], // 2.48
    ["PdCl2(PPh3)2", "[Pd](<-P(c1ccccc1)(c1ccccc1)c1ccccc1)(<-P(c1ccccc1)(c1ccccc1)c1ccccc1)(Cl)Cl"], // 1.98
    ["PdCl2(PCy3)2", "[Pd](<-P(C1CCCCC1)(C1CCCCC1)C1CCCCC1)(<-P(C1CCCCC1)(C1CCCCC1)C1CCCCC1)(Cl)Cl"], // 1.98
  ])("%s by a SMILES", async (name, smiles) => {
    const put = withoutStereoOpen(await structureFromSmiles(smiles, MENO));
    expect(keptIdentity(put)).toBe(keptIdentity(await keptOf(name)));
    expect(apart((await keptOf(name)).atoms, put.atoms)).toBeLessThan(0.01);
    expect(moved(await cleaned(put))).toBeLessThan(0.05);
  }, 60000);
});

describe("what is not one of those kept is laid out", () => {
  it("one group more: HG-II with a nitro group, its other atoms where HG-II has them", async () => {
    const m = await keptOf("HG-II");
    const bound = (id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : [])).map((x) => m.atoms.find((a) => a.id === x)!);
    const O = m.atoms.find((a) => a.el === "O")!;
    const ipso = bound(O.id).find((a) => a.el === "C" && bound(a.id).length === 3)!;
    const next = (at: Atom, from: Atom) => bound(at.id).find((a) => a.id !== from.id && bound(a.id).length === 2)!;
    const ortho = next(ipso, O);
    const para = next(next(ortho, ipso), ortho);
    const [p, q] = bound(para.id);
    const [dx, dy] = [2 * para.x - p.x - q.x, 2 * para.y - p.y - q.y];
    const nitro: Model = {
      atoms: [...m.atoms, { id: 700, el: "NO2", r: 0.9, x: para.x + (L * dx) / Math.hypot(dx, dy), y: para.y + (L * dy) / Math.hypot(dx, dy) }],
      bonds: [...m.bonds, { id: 701, a: para.id, b: 700, order: 1, stereo: "none" }],
    };
    const done = await cleaned(nitro);
    expect(laying).toHaveBeenCalled();
    expect(moved(done)).toBeLessThan(0.05);
  }, 30000);

  it("another halide: PdBr2(PCy3)2, drawn as PdCl2(PCy3)2 is", async () => {
    const m = await keptOf("PdCl2(PCy3)2");
    const done = await cleaned({ ...m, atoms: m.atoms.map((a) => (a.el === "Cl" ? { ...a, el: "Br" } : a)) });
    expect(laying).toHaveBeenCalled();
    expect(moved(done)).toBeLessThan(0.05);
  }, 30000);

  it("another option, or letters that take more room", async () => {
    await cleaned(await keptOf("HG-II"), { labels: "kept" });
    expect(laying).toHaveBeenCalled();
    laying.mockClear();
    await cleaned(await keptOf("HG-II"), {}, large);
    expect(laying).toHaveBeenCalled();
  }, 30000);

  it("a metal of four bonds the chemist drew the other way, the X for the cross, which it keeps", async () => {
    const m = await keptOf("PdCl2(PCy3)2");
    const [c, s] = [Math.SQRT1_2, Math.SQRT1_2];
    const turned = { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
    const { now } = await cleaned(turned);
    expect([[...fourForms(m).values()], [...fourForms(turned).values()], [...fourForms(now).values()]]).toEqual([["cross"], ["x"], ["x"]]);
  }, 30000);

  it("one with an atom its name would hide coloured, which stays drawn", async () => {
    const m = await keptOf("XPhos Pd G3");
    const { was, now } = await cleaned(m);
    const at = was.atoms.findIndex((a) => !now.atoms.some((b) => b.id === a.id));
    expect(at).toBeGreaterThan(-1);
    const coloured = { ...m, atoms: m.atoms.map((a, i) => (i === at ? { ...a, color: "#ff0000" } : a)) };
    const { was: there, now: kept } = await cleaned(coloured);
    expect(there.atoms.filter((a) => a.color)).toHaveLength(1);
    expect(kept.atoms.filter((a) => a.color)).toHaveLength(1);
  }, 60000);
});

// (what is at each metal, and what stands across it from what, by hand: a palladacycle's P across from its N, its O or Cl across from its carbon;
//  a Hoveyda catalyst's chelate, its O and its carbene, side by side)
describe("a complex whose drawing by its name changed is the same compound", () => {
  it.each([
    ["HG-I", "Ru", ["C=", "Cl", "Cl", "O", "P"]],
    ["HG-II", "Ru", ["C", "C=", "Cl", "Cl", "O"]],
    ["Zhan catalyst-1B", "Ru", ["C", "C=", "Cl", "Cl", "O"]],
  ])("%s: %s", async (name, metal, atoms) => {
    const m = await namedArriving(name, MENO);
    expect(around(m, metal)).toEqual(atoms);
    expect(across(m, metal)).not.toContain("C O");
  });

  it.each(["PPh3", "P(o-Tol)3", "PMe3", "PEt3", "P(OPh)3", "P(OMe)3", "TFP", "GPhos", "EPhos"])("the G2, G3 and G4 of %s", async (ligand) => {
    for (const [g, x] of [["G2", "Cl"], ["G3", "O"], ["G4", "O"]] as const) {
      const m = await namedArriving(`${ligand} Pd ${g}`, MENO);
      const plain = (els: string[]) => els.map((el) => el.replace("OMs", "O"));
      expect([g, plain(around(m, "Pd"))], ligand).toEqual([g, ["C", "N", "P", x].sort()]);
      expect([g, across(m, "Pd").map((p) => p.replace("OMs", "O"))], ligand).toEqual([g, [`C ${x}`, "N P"]]);
    }
  });
});
