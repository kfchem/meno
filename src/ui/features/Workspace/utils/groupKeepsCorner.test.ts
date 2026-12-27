/**
 * A group, a ring or a SMILES with its "*" joined to an atom leaves it as a bond drawn on from it does (./ringBySize `bondOutOf`,
 * `waysOut`): at an end atom 120 degrees from its one bond, on the side with room - never straight on, where the atom between the two
 * bonds would not be seen and the drawing read as another compound (PhCH2CH2CF3 as PhCH2CF3) - but where the atom is drawn straight
 * through: an alkyne, a nitrile's N+, gold.
 */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument, joinGroup, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { EditorState, Model } from "../store/types";
import { grow, putGrown } from "./grow";
import { groupTyped } from "./quickAddSmiles";
import { bondOutOf, ringOnAtom, waysOut } from "./ringBySize";
import { enterDoes, fieldReadings, fieldRows } from "../quickAddSmiles";
import { identityOfDrawn } from "../chem/identityOf";
import { drawnFromSmiles } from "./smilesDrawn";
import { smilesGroup } from "../../../../lib/chem/abbreviations";

const docOf = (model: Model): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), model, nextId: 1 + Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id)) });

/** The angle at `at` between the ways to `a` and `b`, in degrees. */
const angle = (at: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
  const d = Math.abs(Math.atan2(a.y - at.y, a.x - at.x) - Math.atan2(b.y - at.y, b.x - at.x)) * (180 / Math.PI);
  return d > 180 ? 360 - d : d;
};

/** The atoms bonded to atom `id` of `m`. */
const nextTo = (m: Model, id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : [])).map((n) => m.atoms.find((a) => a.id === n)!);

/** The corner a new bond made at the end atom `id`, in degrees: `after` is `before` with something joined there. */
const cornerAt = (before: Model, after: Model, id: number) => {
  const at = after.atoms.find((a) => a.id === id)!;
  const was = nextTo(before, id);
  const now = nextTo(after, id).filter((a) => !was.some((w) => w.id === a.id));
  expect([was.length, now.length]).toEqual([1, 1]);
  return angle(at, was[0], now[0]);
};

/** The one atom of `m` that `el` names with one bond, the last where several are. */
const endOf = (m: Model, el = "C") => m.atoms.filter((a) => a.el === el && nextTo(m, a.id).length === 1).slice(-1)[0].id;

/** A page with `m` on it. */
function editorOf(m: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: m, nextId: docOf(m).nextId }));
  return store;
}

/** `text` typed in Quick Add's field with atom `id` of `m` selected, and Enter. */
function typedOn(m: Model, id: number, text: string): Model {
  const store = editorOf(m);
  store.getState().setQuickAdd({ at: { x: 0, y: 0 }, x: 0, y: 0, within: { width: 800, height: 600 }, typed: true, aim: { atom: id } } as NonNullable<EditorState["quickAdd"]>);
  const on = groupTyped(store, store.getState().quickAdd!);
  const read = fieldReadings(text, true, on);
  expect(enterDoes(fieldRows(read.readings, false, read.group), 0, false, read.group)).toBe("group");
  on.draw(read.group!);
  return store.getState().model;
}

/** `text` grown on atom `id` of `m` by the call a conversation makes too (./grow). */
function grownOn(m: Model, id: number, text: string): Model {
  const store = editorOf(m);
  const g = grow(m, { atom: id }, text);
  if (!g.ok) throw new Error(g.why);
  putGrown(store.getState(), g.edit);
  return store.getState().model;
}

const same = (m: Model, smiles: string) => expect(identityOfDrawn(m).text).toBe(identityOfDrawn(drawnFromSmiles(smiles)).text);

// (each a known answer written by hand: what is drawn, what is typed on its end atom, the compound that makes)
const JOINS: [string, string, string, string][] = [
  ["ethylbenzene's CH3, cf3", "CCc1ccccc1", "cf3", "FC(F)(F)CCc1ccccc1"],
  ["ethylbenzene's CH3, CF3", "CCc1ccccc1", "CF3", "FC(F)(F)CCc1ccccc1"],
  ["toluene's CH3, ome", "Cc1ccccc1", "ome", "COCc1ccccc1"],
  ["hexane's CH3, Ph", "CCCCCC", "Ph", "CCCCCCc1ccccc1"],
  ["propan-1-ol's CH3, Boc", "OCCC", "Boc", "OCCCC(=O)OC(C)(C)C"],
  ["ethanol's CH3, *C(=O)C", "OCC", "*C(=O)C", "OCCC(C)=O"],
  ["toluene's CH3, *c1ccncc1", "Cc1ccccc1", "*c1ccncc1", "C(c1ccccc1)c1ccncc1"],
  ["butane's CH3, a ring of 6", "CCCC", "6", "CCCCC1CCCCC1"],
  ["o-xylene's CH3, a ring of 5", "Cc1ccccc1C", "5", "Cc1ccccc1CC1CCCC1"],
  ["ethane's CH3, Cl", "CC", "Cl", "CCCl"],
];

describe("a group joined to an end atom keeps the corner", () => {
  it.each(JOINS)("%s: 120 degrees, typed in the field and grown by the call", (_, smiles, text, made) => {
    const m = drawnFromSmiles(smiles);
    const id = endOf(m);
    for (const way of [typedOn, grownOn]) {
      const after = way(m, id, text);
      expect(cornerAt(m, after, id)).toBeCloseTo(120, 6);
      same(after, made);
    }
  });

  it("on the side with room: a chain goes on in its zigzag, whichever end, however it is turned", () => {
    for (const turn of [0, 0.4, 1.7, 3.1]) {
      const flat = drawnFromSmiles("CCCC");
      const m: Model = { ...flat, atoms: flat.atoms.map((a) => ({ ...a, x: a.x * Math.cos(turn) - a.y * Math.sin(turn), y: a.x * Math.sin(turn) + a.y * Math.cos(turn) })) };
      for (const end of m.atoms.filter((a) => nextTo(m, a.id).length === 1)) {
        const after = joinGroup(docOf(m), end.id, smilesGroup("*C")).model;
        const made = after.atoms[after.atoms.length - 1];
        const third = nextTo(m, nextTo(m, end.id)[0].id).find((a) => a.id !== end.id)!;
        // (anti to the bond before last: the square root of 7 bonds from that atom, not 2)
        expect(Math.hypot(made.x - third.x, made.y - third.y) / L).toBeCloseTo(Math.sqrt(7), 2);
      }
    }
  });

  it("away from an ortho group; and with an atom where it would go, on the other side, never turned straight on", () => {
    const m = drawnFromSmiles("Cc1ccccc1C");
    const [one, two] = m.atoms.filter((a) => nextTo(m, a.id).length === 1);
    const end = ringOnAtom(m, one.id, 5)!.atoms[0];
    expect(Math.hypot(end.x - two.x, end.y - two.y) / L).toBeGreaterThan(1.9);
    const line: Model = { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }, { id: 2, x: L, y: 0, r: 0.9, el: "C" }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] };
    // (both sides alike: the higher)
    expect(Math.sin(bondOutOf(line, 2)!.way)).toBeCloseTo(Math.sin(Math.PI / 3), 9);
    const taken: Model = { ...line, atoms: [...line.atoms, { id: 4, x: L + L * Math.cos(Math.PI / 3), y: L * Math.sin(Math.PI / 3), r: 0.9, el: "O" }] };
    expect(Math.sin(bondOutOf(taken, 2)!.way)).toBeCloseTo(-Math.sin(Math.PI / 3), 9);
    // (however crowded the place, no way it may be turned lies within 15 degrees of straight on, or 45 of the bond)
    const ways = waysOut(line, 2)!.ways.map((w) => Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) * (180 / Math.PI));
    expect(ways.slice(0, 2).map(Math.round)).toEqual([60, 60]);
    expect(Math.min(...ways)).toBeCloseTo(15, 6);
    expect(Math.max(...ways)).toBeCloseTo(135, 6);
  });

  it("straight on where the atom is drawn straight through: an alkyne, a nitrile's N, a gold - and not from an alkene's or an allene's end", () => {
    const corner = (smiles: string, el: string, group = "*C") => {
      const m = drawnFromSmiles(smiles);
      const id = endOf(m, el);
      return cornerAt(m, joinGroup(docOf(m), id, smilesGroup(group)).model, id);
    };
    expect(corner("c1ccccc1C#C", "C")).toBeCloseTo(180, 6);
    expect(corner("CC#N", "N")).toBeCloseTo(180, 6);
    expect(corner("Cl[Au]", "Au")).toBeCloseTo(180, 6);
    expect(corner("CC=C", "C")).toBeCloseTo(120, 6);
    expect(corner("C=C=C", "C")).toBeCloseTo(120, 6);
    expect(corner("CO", "O")).toBeCloseTo(120, 6);
    expect(corner("C[Mg]", "Mg")).toBeCloseTo(120, 6);
  });
});
