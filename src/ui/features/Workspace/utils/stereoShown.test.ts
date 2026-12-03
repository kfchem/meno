import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument, stereoShownOf } from "../document";
import type { Molecule3D } from "../store/types";
import { readRecord, recordText } from "./copyPaste";
import { readWorkspace, workspaceText } from "./workspace";
import { stereoItemFor } from "./stereoShown";
import { menuOn3d } from "./menuOn3d";

// (2-butanol drawn - C2 a stereocentre, its H not drawn - and but-2-ene beside it; and a molecule in 3D with two labels and a double bond)
function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const c1 = st().addAtom(0, 0, "C");
  const c2 = st().addAtom(1.5, 0.9, "C");
  const o = st().addAtom(1.5, 2.7, "O");
  const c3 = st().addAtom(3, 0, "C");
  const c4 = st().addAtom(4.5, 0.9, "C");
  st().addBond(c1, c2, 1);
  st().addBond(c2, o, 1);
  st().addBond(c2, c3, 1);
  st().addBond(c3, c4, 1);
  const e1 = st().addAtom(10, 0, "C");
  const e2 = st().addAtom(11.5, 0.9, "C");
  st().addBond(e1, e2, 2);
  st().addBond(e1, st().addAtom(8.5, 0.9, "C"), 1);
  st().addBond(e2, st().addAtom(13, 0, "C"), 1);
  const m3d: Omit<Molecule3D, "id"> = {
    atoms: [
      { el: "C", x: 0, y: 0, z: 0 },
      { el: "C", x: 1.5, y: 0, z: 0 },
      { el: "C", x: 2.2, y: 1.2, z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 2 },
    ],
    at: { x: 30, y: 0 },
    stereo: { atoms: { 0: "R", 1: "S" }, bonds: { 1: "E" }, chosen: { atoms: [1], bonds: [] } },
  };
  st().pasteModel({ atoms: [], bonds: [], molecules3d: [m3d] });
  const bonds = st().model.bonds;
  const bondOf = (a: number, b: number) => bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!.id;
  return { doc, store, st, c1, c2, double: bondOf(e1, e2), single: bondOf(c1, c2), m3d: st().molecules3d[0].id };
}

/** A right press on an atom (or a bond) of molecule `id`, and the menu it opens, as the page opens it: utils/menuOn3d. */
function rightClick(store: Parameters<typeof menuOn3d>[0], id: number, part: { atom: number } | { bond: number }) {
  store.getState().setPressed3d({ id, atom: "atom" in part ? part.atom : null, bond: "bond" in part ? part.bond : null });
  return menuOn3d(store, id);
}

/** What R/S and E/Z on the menu that right press opens act on. */
function stereoAt(store: Parameters<typeof menuOn3d>[0], id: number, part: { atom: number } | { bond: number }) {
  const menu = rightClick(store, id, part);
  return stereoItemFor(store.getState(), menu);
}

const none = { kind: null, id: null, selection: "none" as const };

describe("R/S and E/Z, shown on what they are asked for on", () => {
  it("are offered on an atom that can be a stereocentre, and on a double bond - nowhere else", () => {
    const { st, c1, c2, double, single } = editor();
    expect(stereoItemFor(st(), { ...none, kind: "atom", id: c2 })).toMatchObject({ name: "Show R/S", show: true, of: { atoms: [c2], bonds: [] } });
    expect(stereoItemFor(st(), { ...none, kind: "atom", id: c1 })).toBeNull();
    expect(stereoItemFor(st(), { ...none, kind: "bond", id: double })).toMatchObject({ name: "Show E/Z", of: { bonds: [double] } });
    expect(stereoItemFor(st(), { ...none, kind: "bond", id: single })).toBeNull();
    expect(stereoItemFor(st(), none)).toBeNull();
  });

  it("are offered only where a configuration can be and sets something: not at an amine's N, a metal, ethene, a benzene ring's bond or PMe3's P", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const at = (x: number, el: string) => st().addAtom(x, 0, el);
    const bond = (a: number, b: number, order: 1 | 2 | 3 = 1) => (st().addBond(a, b, order), st().model.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!.id);
    // (N(CH3)(C2H5)(propyl): three groups and a lone pair, which an amine's N does not keep)
    const n = at(0, "N");
    bond(n, at(-1.5, "C"));
    bond(n, st().addAtom(0, 1.5, "C"));
    bond(n, st().addAtom(0, -1.5, "C"));
    // (PtCl2(NH3)2: a metal of four)
    const pt = at(20, "Pt");
    for (const [el, dx] of [["Cl", 1.5], ["Cl", -1.5]] as const) bond(pt, at(20 + dx, el));
    bond(pt, st().addAtom(20, 1.5, "N"));
    bond(pt, st().addAtom(20, -1.5, "N"));
    const ethene = bond(at(40, "C"), at(41.5, "C"), 2);
    // (a benzene ring: its double bonds in a ring of six)
    const ring = Array.from({ length: 6 }, (_, k) => st().addAtom(60 + 1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3), "C"));
    const inRing = ring.map((a, k) => bond(a, ring[(k + 1) % 6], k % 2 ? 1 : 2));
    // (a phosphine's P of three unlike groups: a centre by its lone pair; and PMe3's P, its groups alike: none)
    const p = at(80, "P");
    bond(p, at(78.5, "C"));
    const ethyl = st().addAtom(80, 1.5, "C");
    bond(p, ethyl);
    bond(ethyl, st().addAtom(81.5, 2.4, "C"));
    bond(p, st().addAtom(80, -1.5, "O"));
    const pMe3 = at(100, "P");
    for (const [x, y] of [[98.5, 0], [100, 1.5], [100, -1.5]]) bond(pMe3, st().addAtom(x, y, "C"));
    expect(stereoItemFor(st(), { ...none, kind: "atom", id: n })).toBeNull();
    expect(stereoItemFor(st(), { ...none, kind: "atom", id: pt })).toBeNull();
    expect(stereoItemFor(st(), { ...none, kind: "bond", id: ethene })).toBeNull();
    expect(stereoItemFor(st(), { ...none, kind: "bond", id: inRing[0] })).toBeNull();
    expect(stereoItemFor(st(), { ...none, kind: "atom", id: p })).toMatchObject({ name: "Show R/S", of: { atoms: [p] } });
    expect(stereoItemFor(st(), { ...none, kind: "atom", id: pMe3 })).toBeNull();
  });

  it("are shown on an atom asked, one undo step, and then offered to be hidden", () => {
    const { doc, st, c2 } = editor();
    const show = stereoItemFor(st(), { ...none, kind: "atom", id: c2 })!;
    st().setStereoShown(show.of, show.show);
    expect(st().model.atoms.find((a) => a.id === c2)?.stereoShown).toBe(true);
    expect(doc.history().undoLabel).toBe("show R/S");
    expect(stereoItemFor(st(), { ...none, kind: "atom", id: c2 })).toMatchObject({ name: "Hide R/S", show: false });
    doc.undo();
    expect(st().model.atoms.find((a) => a.id === c2)?.stereoShown).toBeUndefined();
  });

  it("on a selection, take all of it together - the drawing's and the molecules in 3D's", () => {
    const { st, c1, c2, double, m3d } = editor();
    st().setSel({ atoms: new Set([c1, c2]), bonds: new Set([double]) });
    // (and the molecule in 3D with them)
    const sel3d = new Set([m3d]);
    const item = stereoItemFor({ ...st(), sel3d }, { kind: null, id: null, selection: "here" })!;
    expect(item.name).toBe("Show R/S and E/Z");
    expect(item.of).toEqual({ atoms: [c2], bonds: [double], molecules: [{ id: m3d, atoms: [0, 1], bonds: [1] }] });
    st().setStereoShown(item.of, true);
    expect(stereoShownOf(st().molecules3d[0])).toEqual({ atoms: [0, 1], bonds: [1] });
    expect(stereoItemFor({ ...st(), sel3d }, { kind: null, id: null, selection: "here" })!.name).toBe("Hide R/S and E/Z");
  });

  it("in 3D: those its drawing left open shown until it is asked otherwise - its own set then", () => {
    const { st, m3d } = editor();
    expect(stereoShownOf(st().molecules3d[0])).toEqual({ atoms: [1], bonds: [] });
    st().setStereoShown({ molecules: [{ id: m3d, atoms: [1], bonds: [] }] }, false);
    expect(stereoShownOf(st().molecules3d[0])).toEqual({ atoms: [], bonds: [] });
  });

  it("in 3D: act on the whole molecule right-clicked, wherever on it - never the atom under the pointer alone - and say so", () => {
    const { st, m3d } = editor();
    const at = (atom?: number) => ({ kind: "molecule3d", id: m3d, selection: "none" as const, ...(atom != null ? { atom } : {}) });
    const whole = { molecules: [{ id: m3d, atoms: [0, 1], bonds: [1] }] };
    // (one of them shown, as its drawing left it: any shown is hidden at once - from a labelled atom, an unlabelled one, or no atom)
    for (const atom of [0, 1, 2, undefined]) expect(stereoItemFor(st(), at(atom)), `${atom}`).toMatchObject({ name: "Hide R/S and E/Z", show: false, of: whole });
    // (the record's run: all shown, then hidden from a labelled atom - every one goes, as the words said)
    st().setStereoShown(whole, true);
    const hide = stereoItemFor(st(), at(0))!;
    expect(hide.name).toBe("Hide R/S and E/Z");
    st().setStereoShown(hide.of, hide.show);
    expect(stereoShownOf(st().molecules3d[0])).toEqual({ atoms: [], bonds: [] });
    // (none shown: shown, all of them, from any atom)
    for (const atom of [0, 1, 2]) expect(stereoItemFor(st(), at(atom)), `${atom}`).toMatchObject({ name: "Show R/S and E/Z", show: true, of: whole });
    // (some shown, some not - the double bond's E alone: hidden)
    st().setStereoShown({ molecules: [{ id: m3d, atoms: [], bonds: [1] }] }, true);
    expect(stereoItemFor(st(), at(1))).toMatchObject({ name: "Hide R/S and E/Z", show: false });
  });

  it("in 3D: right-clicked on an atom, act on the atoms and bonds selected in the molecule - that atom alone where it was not among them - their count said", () => {
    const { store, st, m3d } = editor();
    st().clearSel();
    st().chooseAtom3d(m3d, 0);
    // (atom 0 selected, its R not shown)
    expect(stereoAt(store, m3d, { atom: 0 })).toMatchObject({ name: "Show R/S of 1 atom", show: true, of: { molecules: [{ id: m3d, atoms: [0], bonds: [] }] } });
    // (right-clicked on an atom not selected: it alone - no label on it, nothing to show)
    expect(stereoAt(store, m3d, { atom: 2 })).toBeNull();
    expect(st().chosen3d).toEqual({ id: m3d, atoms: [2], bonds: [] });
    st().clearSel();
    st().chooseAtom3d(m3d, 0);
    st().chooseAtom3d(m3d, 1);
    expect(stereoAt(store, m3d, { atom: 1 })!.name).toBe("Hide R/S of 2 atoms");
    // (a bond selected too: right-clicked on one of its atoms)
    st().chooseBond3d(m3d, 1);
    expect(stereoAt(store, m3d, { atom: 2 })).toMatchObject({ name: "Hide R/S and E/Z of 2 atoms and 1 bond", of: { molecules: [{ id: m3d, atoms: [0, 1], bonds: [1] }] } });
    expect(st().sel3d.size).toBe(0);
  });

  it("in 3D: what is chosen in one molecule is not acted on from another - its atoms numbered alike", () => {
    const { st, m3d } = editor();
    st().pasteModel({ atoms: [], bonds: [], molecules3d: [{ ...st().molecules3d.map(({ id: _id, ...m }) => m)[0], at: { x: 60, y: 0 } }] });
    const other = st().molecules3d[1].id;
    expect(other).not.toBe(m3d);
    st().chooseAtom3d(m3d, 0);
    // (atom 0 of the second, right-clicked: the second whole, no count)
    expect(stereoItemFor(st(), { kind: "molecule3d", id: other, selection: "none", atom: 0 })).toMatchObject({
      name: "Hide R/S and E/Z",
      of: { molecules: [{ id: other, atoms: [0, 1], bonds: [1] }] },
    });
  });

  it("in 3D: a bond selected is reached from either of its atoms, and from itself", () => {
    const { store, st, m3d } = editor();
    st().clearSel();
    st().chooseBond3d(m3d, 1);
    for (const part of [{ atom: 1 }, { atom: 2 }, { bond: 1 }]) {
      expect(stereoAt(store, m3d, part), JSON.stringify(part)).toMatchObject({
        name: "Show E/Z of 1 bond",
        of: { molecules: [{ id: m3d, atoms: [], bonds: [1] }] },
      });
      expect(st().chosen3d).toEqual({ id: m3d, atoms: [], bonds: [1] });
    }
  });

  it("in 3D, right-clicked as the page does: on the molecule selected whole, all of it; on an atom of it not selected whole, what is selected there", () => {
    const { store, st, m3d } = editor();
    st().clearSel();
    st().chooseAtom3d(m3d, 0);
    st().chooseAtom3d(m3d, 1);
    expect(stereoAt(store, m3d, { atom: 1 })).toMatchObject({ name: "Hide R/S of 2 atoms", of: { molecules: [{ id: m3d, atoms: [0, 1], bonds: [] }] } });
    expect(st().sel3d.size).toBe(0);
    // (selected whole - Select this molecule - the atoms let go: on an atom of it, the whole molecule)
    st().selectAlone("molecule3d", m3d);
    const menu = rightClick(store, m3d, { atom: 1 });
    expect(menu).toMatchObject({ kind: "molecule3d", id: m3d, selection: "here" });
    expect(stereoItemFor(st(), menu)).toMatchObject({ name: "Hide R/S and E/Z", of: { molecules: [{ id: m3d, atoms: [0, 1], bonds: [1] }] } });
  });

  it("on a selection of the drawing's and a molecule in 3D: hidden only where all of it is shown, as the drawing's is", () => {
    const { st, c2, double, m3d } = editor();
    const sel3d = new Set([m3d]);
    // (the molecule's R on atom 1 shown, the drawing's not: some of it shown, so shown - an atom drawn, or a bond drawn, with it)
    for (const sel of [{ atoms: new Set([c2]), bonds: new Set<number>() }, { atoms: new Set<number>(), bonds: new Set([double]) }]) {
      st().setSel(sel);
      expect(stereoItemFor({ ...st(), sel3d }, { kind: null, id: null, selection: "here" })!.name).toMatch(/^Show /);
    }
  });

  it("on several molecules in 3D: hidden where any of one of them is shown", () => {
    const { st, m3d } = editor();
    st().pasteModel({ atoms: [], bonds: [], molecules3d: [{ ...st().molecules3d.map(({ id: _id, ...m }) => m)[0], at: { x: 60, y: 0 } }] });
    const other = st().molecules3d[1].id;
    const whole = (id: number) => ({ id, atoms: [0, 1], bonds: [1] });
    st().setStereoShown({ molecules: [whole(m3d), whole(other)] }, false);
    st().setStereoShown({ molecules: [{ id: other, atoms: [], bonds: [1] }] }, true);
    expect(stereoItemFor({ ...st(), sel3d: new Set([m3d, other]) }, { kind: null, id: null, selection: "here" })!.name).toBe("Hide R/S and E/Z");
  });

  it("are kept by the workspace's file and carried by a copy - the drawing's and the 3D's apart", () => {
    const { st, c2, double, m3d } = editor();
    st().setStereoShown({ atoms: [c2], bonds: [double], molecules: [{ id: m3d, atoms: [0], bonds: [] }] }, true);
    const ws = readWorkspace(workspaceText(st()))!;
    expect(ws.drawn.atoms.filter((a) => a.stereoShown).map((a) => a.id)).toEqual([c2]);
    expect(ws.drawn.bonds.filter((b) => b.stereoShown).map((b) => b.id)).toEqual([double]);
    expect(ws.drawn.molecules3d?.[0].stereo?.shown).toEqual({ atoms: [0, 1], bonds: [] });
    const copy = readRecord(recordText({ atoms: st().model.atoms, bonds: st().model.bonds, molecules3d: st().molecules3d.map(({ id: _id, ...m }) => m) } as never))!;
    expect(copy.atoms.filter((a) => a.stereoShown).map((a) => a.id)).toEqual([c2]);
    expect(copy.molecules3d?.[0].stereo?.shown).toEqual({ atoms: [0, 1], bonds: [] });
    // (anything but true is not read as shown)
    const odd = readRecord(recordText({ atoms: [{ ...st().model.atoms[0], stereoShown: "yes" as never }], bonds: [] } as never))!;
    expect(odd.atoms[0].stereoShown).toBeUndefined();
  });
});
