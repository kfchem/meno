/**
 * Two metals held by four carboxylates (docs/LAYOUT-2D.md, section 7): one drawing on every way to it - its SMILES, its formula typed,
 * Clean up, Clean up again - with the metals upright, a carboxylate on each side of them, one before and one behind.
 */
import { describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { doubleBondSides } from "../../../../lib/chem/doubleSides";
import type { Atom, Bond } from "../../../../lib/chem/layout2d";
import { layoutOptionsFor, STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import { labelsLandingIn } from "../../../../lib/layout/labelsRead";
import { namedArriving } from "../utils/quickAddSmiles";
import { cleanUp } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { labelsDrawnOut } from "./identityOf";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const STYLE = STYLE_PRESETS[0].style;
/** Two metals `m`, the bond between them as `bond` writes it, four carboxylates RCO2 on both, and `ends` at their ends. */
const held = (m: string, r: string, bond: string, ends = ["", ""]): string =>
  bond === "none"
    ? `${m}23(OC(${r})=O->4)(OC(${r})=O->5)${ends[0]}.${m}45(OC(${r})=O->2)(OC(${r})=O->3)${ends[1]}`
    : `${m}${bond}123(OC(${r})=O->4)(OC(${r})=O->5)${ends[0]}.${m}${bond}145(OC(${r})=O->2)(OC(${r})=O->3)${ends[1]}`;
/** The same compound written from one of its carboxylates on, that one's C=O first. */
const fromCarboxylate = (m: string, r: string, bond: string, ends = ["", ""]): string => {
  const tie = bond === "none" ? "" : `${bond}6`;
  const acid = `OC(${r})=O`;
  return `C(${r})(=O->${m}${tie}1(${acid}->2)(${acid}->3)${ends[0]})O${m}${tie}23(${acid}->1)${ends[1]}`;
};
const WATER = ["<-O", "<-O"];
const [CF3, TBU, PH] = ["C(F)(F)F", "C(C)(C)C", "c7ccccc7"];

// (by hand: the SMILES, the formula, the bond between the metals, and what each carries at its end; and where it is read, the formula typed)
const compounds: { of: string; smiles: string; other: string; formula: string; between: string; ends: string[]; typed?: string }[] = [
  { of: "Mo2(OAc)4", smiles: held("[Mo]", "C", "$"), other: fromCarboxylate("[Mo]", "C", "$"), formula: "C8H12Mo2O8", between: "quadruple", ends: [], typed: "Mo2(OAc)4" },
  { of: "Cr2(OAc)4(H2O)2", smiles: held("[Cr]", "C", "$", WATER), other: fromCarboxylate("[Cr]", "C", "$", WATER), formula: "C8H16Cr2O10", between: "quadruple", ends: ["O", "O"], typed: "Cr2(OAc)4(H2O)2" },
  { of: "Rh2(OAc)4", smiles: held("[Rh]", "C", ""), other: fromCarboxylate("[Rh]", "C", ""), formula: "C8H12O8Rh2", between: "1", ends: [], typed: "Rh2(OAc)4" },
  { of: "Cu2(OAc)4(H2O)2", smiles: held("[Cu]", "C", "none", WATER), other: fromCarboxylate("[Cu]", "C", "none", WATER), formula: "C8H16Cu2O10", between: "none", ends: ["O", "O"], typed: "Cu2(OAc)4(H2O)2" },
  { of: "Ru2(OAc)4Cl, a double bond written", smiles: held("[Ru]", "C", "=", ["Cl", ""]), other: fromCarboxylate("[Ru]", "C", "=", ["Cl", ""]), formula: "C8H12ClO8Ru2", between: "2", ends: ["Cl"] },
  { of: "Rh2(O2CCF3)4", smiles: held("[Rh]", CF3, ""), other: fromCarboxylate("[Rh]", CF3, ""), formula: "C8F12O8Rh2", between: "1", ends: [] },
  { of: "Rh2(OPiv)4", smiles: held("[Rh]", TBU, ""), other: fromCarboxylate("[Rh]", TBU, ""), formula: "C20H36O8Rh2", between: "1", ends: [], typed: "Rh2(OPiv)4" },
  { of: "Mo2(O2CPh)4", smiles: held("[Mo]", PH, "$"), other: fromCarboxylate("[Mo]", PH, "$"), formula: "C28H20Mo2O8", between: "quadruple", ends: [] },
  { of: "Cr2(O2CPh)4(H2O)2", smiles: held("[Cr]", PH, "$", WATER), other: fromCarboxylate("[Cr]", PH, "$", WATER), formula: "C28H24Cr2O10", between: "quadruple", ends: ["O", "O"] },
];
const METALS = new Set(["Mo", "Cr", "Rh", "Cu", "Ru"]);

type At = { x: number; y: number };
const off = (p: At, q: At) => Math.hypot(p.x - q.x, p.y - q.y) / L;
const near = (m: Model, id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
const by = (m: Model) => new Map(m.atoms.map((a) => [a.id, a]));

/** How far the two drawings are from one another at most, in bond lengths, each about its own middle, atom for atom of one element. */
function apart(p: Model, q: Model): number {
  const about = (m: Model) => {
    const c = { x: m.atoms.reduce((t, a) => t + a.x, 0) / m.atoms.length, y: m.atoms.reduce((t, a) => t + a.y, 0) / m.atoms.length };
    return m.atoms.map((a) => ({ el: a.el, x: a.x - c.x, y: a.y - c.y, z: a.z ?? 0 }));
  };
  const [a, b] = [about(p), about(q)];
  if (a.length !== b.length) return Infinity;
  return Math.max(...a.map((x) => Math.min(...b.filter((y) => y.el === x.el && Math.sign(Math.round(y.z)) === Math.sign(Math.round(x.z))).map((y) => off(x, y)))));
}

const pasted = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, STYLE));

/** `model` on a page, cleaned up `times` times. */
async function cleaned(model: Model, times: number): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  for (let k = 0; k < times; k++) {
    const m = store.getState().model;
    const sel = { atoms: new Set(m.atoms.map((a) => a.id)), bonds: new Set(m.bonds.map((b) => b.id)) };
    store.getState().setSel(sel);
    await cleanUp(store, [...sel.atoms], CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  }
  return store.getState().model;
}

/** The two metals, the upper first, and its four carboxylates: each its C, its O on the upper metal, its O on the lower, and what it carries. */
function parts(m: Model) {
  const atom = by(m);
  const metals = m.atoms.filter((a) => METALS.has(a.el)).sort((p, q) => q.y - p.y);
  const onMetal = (id: number, k: number) => near(m, id).includes(metals[k].id);
  const four = m.atoms.flatMap((c) => {
    const os = near(m, c.id).filter((o) => atom.get(o)!.el === "O" && (onMetal(o, 0) || onMetal(o, 1)));
    if (c.el !== "C" || os.length !== 2) return [];
    const [up, down] = onMetal(os[0], 0) ? os : [os[1], os[0]];
    return [{ c, up: atom.get(up)!, down: atom.get(down)!, r: atom.get(near(m, c.id).find((x) => !os.includes(x))!)! }];
  });
  return { atom, metals, four, onMetal };
}

const away = (p: At, a: At, b: At) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return off(p, { x: a.x + t * dx, y: a.y + t * dy });
};

describe("two metals held by four carboxylates", () => {
  it.each(compounds)("$of: each carboxylate on both metals, as written", async ({ smiles, formula, between, ends }) => {
    const m = await pasted(smiles);
    const { atom, metals, four, onMetal } = parts(m);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect(metals).toHaveLength(2);
    expect(four).toHaveLength(4);
    for (const k of [0, 1]) for (const { up, down } of four) expect(onMetal((k ? down : up).id, k) && !onMetal((k ? up : down).id, k)).toBe(true);
    const bond = m.bonds.find((b) => METALS.has(atom.get(b.a)!.el) && METALS.has(atom.get(b.b)!.el));
    expect(bond ? (bond.quadruple ? "quadruple" : String(bond.order)) : "none").toBe(between);
    const inside = new Set([...metals.map((a) => a.id), ...four.flatMap((f) => [f.up.id, f.down.id])]);
    expect(metals.flatMap((a) => near(m, a.id).filter((x) => !inside.has(x)).map((x) => atom.get(x)!.el))).toEqual(ends);
    expect(m.atoms.every((a) => !a.charge)).toBe(true);
  });

  it.each(compounds)("$of: the metals upright, two carboxylates beside them, one before and one behind, nothing on anything else", async ({ smiles }) => {
    const m = await pasted(smiles);
    const { atom, metals, four } = parts(m);
    const [top, foot] = metals;
    expect(Math.abs(top.x - foot.x) / L).toBeLessThan(1e-6);
    const depth = (a: { z?: number }) => Math.sign(Math.round(((a.z ?? 0) / L) * 100));
    const beside = four.filter((f) => depth(f.c) === 0);
    const middle = { x: top.x, y: (top.y + foot.y) / 2 };
    // left and right, level with the metals' middle, what they carry straight out
    expect(beside.map((f) => Math.sign(f.c.x - middle.x)).sort()).toEqual([-1, 1]);
    for (const f of beside) {
      expect(Math.abs(f.c.y - middle.y) / L).toBeLessThan(1e-6);
      expect(Math.abs(f.r.y - middle.y) / L).toBeLessThan(1e-6);
      expect(Math.abs(f.up.y - middle.y + (f.down.y - middle.y)) / L).toBeLessThan(1e-6);
    }
    // one before and one behind, each other's place turned half round, both their O as near as their C
    const [before, behind] = [four.filter((f) => depth(f.c) > 0), four.filter((f) => depth(f.c) < 0)];
    expect([before.length, behind.length]).toEqual([1, 1]);
    for (const [f, s] of [[before[0], 1], [behind[0], -1]] as const) for (const a of [f.up, f.down]) expect(depth(a)).toBe(s);
    expect(off(before[0].c, { x: 2 * middle.x - behind[0].c.x, y: 2 * middle.y - behind[0].c.y })).toBeLessThan(1e-6);
    // the one before by the lower left corner in each of these compounds
    expect(before[0].c.x < middle.x && before[0].c.y < middle.y).toBe(true);
    // what a metal carries at its end is in line with the two
    const inside = new Set([...metals.map((a) => a.id), ...four.flatMap((f) => [f.up.id, f.down.id])]);
    metals.forEach((a, k) => {
      for (const e of near(m, a.id).filter((x) => !inside.has(x)).map((x) => atom.get(x)!)) {
        expect(Math.abs(e.x - a.x) / L).toBeLessThan(1e-6);
        expect(Math.sign(e.y - a.y)).toBe(k ? -1 : 1);
      }
    });
    // (one with a ligand at one end alone: above)
    if (near(m, foot.id).some((x) => !inside.has(x))) expect(near(m, top.id).some((x) => !inside.has(x))).toBe(true);
    // the bonds that cross are single ones, the C=O's of two opposite each other toward different metals
    const doubled = (f: (typeof four)[number]) => (m.bonds.some((b) => b.order === 2 && [b.a, b.b].includes(f.c.id) && [b.a, b.b].includes(f.up.id)) ? "up" : "down");
    const [left, right] = [...beside].sort((p, q) => p.c.x - q.c.x);
    expect([left, right, before[0], behind[0]].map(doubled)).toEqual(["up", "down", "down", "up"]);
    // no wedge, no hash, no wavy bond, no H drawn
    expect(m.bonds.filter((b) => b.stereo)).toEqual([]);
    expect(m.atoms.filter((a) => a.el === "H")).toEqual([]);
    // no atom on another, nor on a bond that is not its own
    for (const a of m.atoms) {
      for (const b of m.atoms) if (a.id < b.id) expect(off(a, b), `${a.el}${a.id} ${b.el}${b.id}`).toBeGreaterThan(0.6);
      for (const b of m.bonds) if (b.a !== a.id && b.b !== a.id) expect(away(a, atom.get(b.a)!, atom.get(b.b)!), `${a.el}${a.id} on ${b.a}-${b.b}`).toBeGreaterThan(0.3);
    }
  });

  /** The letters that a line of a carboxylate's C=O comes nearer to than an eighth of a bond, its own O's aside, as `style` draws `m`. */
  const onLetters = (m: Model, style: DrawingStyle): string[] => {
    const at = new Map(m.atoms.map((a, i) => [a.id, i]));
    const bonds = m.bonds.map((b) => ({ ...b, a1: at.get(b.a)!, a2: at.get(b.b)! })) as unknown as Bond[];
    const doubled = new Set(bonds.filter((b) => b.order === 2 && [b.a1, b.a2].some((i) => m.atoms[i].el === "O")).map((b) => [String(b.a1), String(b.a2)].sort().join("-")));
    return [...labelsLandingIn(m.atoms as unknown as Atom[], bonds, layoutOptionsFor(style, L, { units: "world", minLinePx: 0 }), String, 1 / 8)].filter((k) => doubled.has(k.split("/")[1]));
  };
  /** Whether each C=O of the four has its second line on the side away from the metals. */
  const allOutside = (m: Model): boolean => {
    const { atom, metals, four } = parts(m);
    const at = new Map(m.atoms.map((a, i) => [a.id, i]));
    const bonds = m.bonds.map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)!, order: b.order }));
    const sides = doubleBondSides(m.atoms, bonds);
    const middle = { x: (metals[0].x + metals[1].x) / 2, y: (metals[0].y + metals[1].y) / 2 };
    return four.every(({ c }) => {
      const k = m.bonds.findIndex((b) => b.order === 2 && [b.a, b.b].includes(c.id));
      const [p, q] = [atom.get(m.bonds[k].a)!, atom.get(m.bonds[k].b)!];
      return sides.get(k) === -Math.sign((q.x - p.x) * (middle.y - p.y) - (q.y - p.y) * (middle.x - p.x));
    });
  };

  it.each(compounds)("$of: the second line of each C=O on its outer side, and no line of one in a letter, put down and cleaned up, in all five styles", async ({ smiles }) => {
    for (const { name, style } of STYLE_PRESETS) {
      const m = withoutStereoOpen(await structureFromSmiles(smiles, style));
      expect(allOutside(m), name).toBe(true);
      expect(onLetters(m, style), name).toEqual([]);
    }
    const again = await cleaned(await pasted(smiles), 1);
    expect([allOutside(again), onLetters(again, STYLE)]).toEqual([true, []]);
  });

  it.each(["Mo2(OAc)4", "Rh2(OAc)4", "Rh2(OPiv)4", "Cu2(OAc)4(H2O)2", "Cr2(OAc)4(H2O)2", "Rh2(OAc)4(MeCN)2"])("%s typed: the same", async (typed) => {
    for (const { name, style } of STYLE_PRESETS) {
      const m = await namedArriving(typed, style);
      expect([name, parts(m).four.length, allOutside(m), onLetters(m, style)]).toEqual([name, 4, true, []]);
    }
  });

  it.each(compounds)("$of: one drawing by its SMILES, typed, cleaned up and cleaned up again", async ({ smiles, other, typed }) => {
    const m = await pasted(smiles);
    if (typed) expect(apart(await namedArriving(typed, STYLE), m)).toBeLessThan(0.02);
    expect(apart(await cleaned(m, 1), m)).toBeLessThan(0.02);
    // (written from one of its carboxylates on, the metals after)
    expect(apart(await pasted(other), m)).toBeLessThan(0.02);
    // (from a drawing pushed about)
    const pushed = { ...m, atoms: m.atoms.map((a, i) => ({ ...a, x: a.x + 0.3 * L * Math.sin(7 * i), y: a.y + 0.3 * L * Math.cos(5 * i) })) };
    const once = await cleaned(pushed, 1);
    expect(apart(once, m)).toBeLessThan(0.02);
    expect(apart(await cleaned(pushed, 2), once)).toBeLessThan(1e-6);
  });
});
