/** A structure's new layout taken onto its page, one edit of the document (../document gives it on), with no store, no file and nothing of the shell reached. */
import { setValenceOrder } from "../../../../lib/chem/molecule";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrangementAs, arrangementSaid } from "../utils/arrangement";
import { atomAs } from "../utils/atomAs";
import { labelMarksKept } from "../utils/labelMarks";
import { besideInLine, H_KEPT, hKeptMark, inLineMark, onAnotherMark, UNWEDGED, unwedgedMark } from "../utils/layoutMarks";
import { bondAs, readMarks } from "../utils/readMarks";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import { alkenesKept, valencesKept } from "./eta";
import { heldSaying } from "./heldGroup";
import { labelsOutward } from "./labelOutward";
import { pickedSidesTurned } from "./pickedSides";
import { gapsLaid, type LaidGaps } from "./crossings";
import { flatKeptLetGo } from "../utils/flatMemory";
import type { Atom, Bond, Model, Relation } from "../store/types";
import type { LabelSide } from "../../../../lib/layout/names";
import { sameRef } from "../../../../lib/chem/reference";
import { laidAgainWhereMoved, relationsOn } from "../utils/relations";
import type { WorkspaceDocument } from "../document";

/** How near (in bonds) a place laid out lies to where the atom is, to be the same place: a layout turned and set back about its middle comes back to its own places within rounding, some 1e-15 bonds. */
const SAME_PLACE = 1e-9;

/**
 * How near (in bonds) every place of a structure lies to where its atoms are, for the structure to be drawn so already: what a file's
 * four decimals take off a cleaned-up drawing is a third of it, and none of it can be seen. By the whole structure:
 * where one of its atoms lies further off, every atom is laid out exactly, none left a little off beside the others.
 */
const SAME_DRAWING = 1e-4;

/** Whether `p`, a place laid out, is within `off` bonds of where the atom `a` is drawn, its depth too. */
function placedThere(a: Atom, p: { x: number; y: number; z?: number }, off: number): boolean {
  const near = (u: number, v: number) => Math.abs(u - v) <= off * NOMINAL_BOND_LENGTH;
  return near(a.x, p.x) && near(a.y, p.y) && (a.z == null || p.z == null ? a.z == null && p.z == null : near(a.z, p.z));
}

/** The atoms of the structures of `model` that `to`, each atom's place laid out, would draw as they are drawn (`SAME_DRAWING`). */
function drawnSoAlready(model: Model, to: ReadonlyMap<number, { x: number; y: number; z?: number }>): Set<number> {
  const there = (a: Atom) => {
    const p = to.get(a.id);
    return !p || placedThere(a, p, SAME_DRAWING);
  };
  return new Set(structuresOf(model.atoms, model.bonds).flatMap((ids) => (ids.every((i) => there(model.atoms[i])) ? ids.map((i) => model.atoms[i].id) : [])));
}

/** Whether two marks (Atom `unsure`) are one: the same said, of the same. */
const sameMark = (p: Atom["unsure"], q: Atom["unsure"]): boolean => p === q || (!!p && !!q && p.as === q.as && p.said.join("\n") === q.said.join("\n"));

/**
 * A new layout for some of the structure, as edits: where each atom goes
 * (and its depth, where it is drawn in perspective; none, where it is not),
 * the wedges changed, and the H atoms drawn to carry a wedge - added, or
 * taken away with their bonds where no longer drawn.
 */
export type Relayout = {
  /**
   * Each atom moved: where to; its depth and whether it is a centre in space; whether its metal's arrangement is not given; and, a centre
   * of a projection laid flat whose group its reading could not place (lib/chem/perception/projection/depth), why its configuration is
   * not given; and, its label on an upright bond, which way it reads (Atom `reads`; none: as its bonds decide); and, where the layout
   * could not draw it right (docs/LAYOUT-2D.md, *When the layout cannot draw it right*), that it lies on another atom or on a bond
   * (`onAnother`), or that its wedges said no configuration and were taken off, why (`unwedged`) - each marked so (utils/layoutMarks);
   * and, an H drawn though *Hydrogens* *None* asked for none, nothing else stating its centre (`hydrogenKept`), marked so too.
   */
  atoms: {
    id: number;
    x: number;
    y: number;
    z?: number;
    stereoCentre?: boolean;
    arrangementOpen?: boolean;
    configurationOpen?: string;
    reads?: LabelSide;
    onAnother?: true;
    unwedged?: string;
    hydrogenKept?: true;
  }[];
  bonds: (Pick<Bond, "id" | "stereo" | "narrow"> & { display?: Bond["display"] })[];
  /** H atoms to add, each bonded to `on`, the bond wedged as given. */
  added?: {
    x: number;
    y: number;
    on: number;
    stereo: NonNullable<Bond["stereo"]>;
    /** The atom its wedge is narrow at: `on`, or none for the H. */
    narrow?: number;
    /** It lies on another atom or on a bond: marked so (utils/layoutMarks). */
    onAnother?: true;
    /** It is drawn though *Hydrogens* *None* asked for none: marked so (utils/layoutMarks `hKeptMark`). */
    hydrogenKept?: true;
  }[];
  /** Atoms to take away, with their bonds. */
  removed?: number[];
  /**
   * Rings and chains bound to a metal atom by atom, each made one bond from
   * the metal to a new star at (`x`, `y`), its endpoints `atoms`, for the
   * bonds `bonds` (chem/eta), what an arrow or an orbital had on one of
   * those now on it.
   */
  eta?: { metal: number; atoms: number[]; bonds: number[]; x: number; y: number; z?: number }[];
  /** Which bond passes behind where two of the bonds laid out cross, from the configuration (chem/crossings `gapsLaid`); none given, those there stay. */
  gaps?: LaidGaps;
};

/**
 * A new layout for some of the structure - a clean-up - in one edit: atoms
 * moved, wedges changed, H atoms added and taken away where the new layout
 * needs them. Nothing that would not change is touched: an atom laid out
 * where it is stays exactly there, and where that is all, and each mark the
 * layout leaves is there already, the document is the one given - no edit,
 * and no undo step.
 */
export function relayout(doc: WorkspaceDocument, change: Relayout): WorkspaceDocument {
  const to = new Map(change.atoms.map((a) => [a.id, a]));
  const gone = new Set(change.removed ?? []);
  const unbonded = new Set((change.eta ?? []).flatMap((e) => e.bonds));
  let changed = gone.size > 0 || (change.added?.length ?? 0) > 0 || (change.eta?.length ?? 0) > 0;
  const drawnSo = drawnSoAlready(doc.model, to);
  // (marks put by hand, put back where the drawing puts them: they were put for the drawing as it was)
  const atoms = doc.model.atoms.flatMap((a): Atom[] => {
    if (gone.has(a.id)) return [];
    const p = to.get(a.id);
    if (!p) return [a];
    if ((drawnSo.has(a.id) || placedThere(a, p, SAME_PLACE)) && p.stereoCentre === a.stereoCentre && !a.chargeAt && !a.stereoAt && p.reads === a.reads) return [a];
    changed = true;
    const { z: _z, stereoCentre: _c, chargeAt: _q, stereoAt: _s, reads: _r, ...rest } = a;
    return [
      {
        ...rest,
        x: p.x,
        y: p.y,
        ...(p.z != null ? { z: p.z } : {}),
        ...(p.stereoCentre != null ? { stereoCentre: p.stereoCentre } : {}),
        ...(p.reads ? { reads: p.reads } : {}),
      },
    ];
  });
  const patch = new Map(change.bonds.map((b) => [b.id, b]));
  const bonds = doc.model.bonds.flatMap((b): Bond[] => {
    if (gone.has(b.a) || gone.has(b.b) || unbonded.has(b.id)) return [];
    const p = patch.get(b.id);
    const display = p && "display" in p ? p.display : b.display;
    const laid = to.has(b.a) && to.has(b.b);
    // (its mark put by hand, and its line kept close to a Haworth ring's label: put for the drawing as it was)
    if (laid && (b.stereoAt || b.close) && (!p || (p.stereo === b.stereo && p.narrow === b.narrow && display === b.display))) {
      changed = true;
      const { stereoAt: _at, close: _c, ...kept } = b;
      return [kept];
    }
    if (!p || (p.stereo === b.stereo && p.narrow === b.narrow && display === b.display)) return [b];
    changed = true;
    const { display: _display, stereoAt: _at, narrow: _narrow, close: _close, ...rest } = b;
    // (up, down and wavy on a single bond only: a double or triple bond keeps its own)
    const wedge = p.stereo === "up" || p.stereo === "down" || p.stereo === "wavy";
    const stereo = wedge && b.order !== 1 ? b.stereo : p.stereo;
    const narrow = stereo === p.stereo ? p.narrow : b.narrow;
    return [{ ...rest, stereo, ...(narrow != null ? { narrow } : {}), ...(display ? { display } : {}) }];
  });
  // (a double bond's second line on the side the chemist picked, kept beside the neighbours it was beside where the new layout
  //  lies the other way round about the bond: docs/LAYOUT-2D.md, *A double bond's second line*)
  const turned = pickedSidesTurned(doc.model, atoms, bonds, to);
  if (turned.size) {
    changed = true;
    bonds.forEach((b, i) => {
      if (turned.has(b.id)) bonds[i] = { ...b, doubleMode: b.doubleMode === "left" ? "right" : "left" };
    });
  }
  // (a flat drawing kept for *Draw flat* to give back let go where this lays its chair flat: the drawing now is this one - utils/flatMemory)
  const flatLetGo = flatKeptLetGo(doc.model.atoms, atoms, bonds);
  if (flatLetGo) {
    atoms.splice(0, atoms.length, ...flatLetGo.atoms);
    bonds.splice(0, bonds.length, ...flatLetGo.bonds);
  }
  // (a gap in the bond behind where two of them cross in the new layout, as the configuration has it - but where the chemist has said: chem/crossings)
  if (change.gaps) {
    const laid = gapsLaid(bonds, change.gaps);
    if (laid !== bonds) {
      changed = true;
      bonds.splice(0, bonds.length, ...laid);
    }
  }
  if (changed) {
    // (the groups labels hold as they were drawn say what they said: chem/heldGroup)
    const said = heldSaying(doc.model, { atoms, bonds });
    if (said.atoms !== atoms) {
      atoms.splice(0, atoms.length, ...said.atoms);
      bonds.splice(0, bonds.length, ...said.bonds);
    }
    // (and a label written for a bond on its right, put on the other side of it, is written from its bond: chem/labelOutward)
    const outward = labelsOutward(doc.model, { atoms, bonds });
    if (outward !== atoms) atoms.splice(0, atoms.length, ...outward);
  }
  // (a square-planar centre laid out with no arrangement given: marked "which donors are next to each other is not given", while
  // its neighbours lie round it as they do now - docs/LAYOUT-2D.md, *A metal with four bonds*)
  for (const [i, a] of atoms.entries()) {
    if (!to.get(a.id)?.arrangementOpen) continue;
    atoms[i] = { ...a, unsure: { said: [arrangementSaid(a.el)], as: arrangementAs(a, atoms, bonds) } };
  }
  // (a centre of a chair laid flat whose group was drawn where its reading could not place it: left open, and marked
  // so, why with it, until it is changed - nothing silent)
  for (const [i, a] of atoms.entries()) {
    const why = to.get(a.id)?.configurationOpen;
    if (why) atoms[i] = { ...a, unsure: { said: [`No configuration given: ${why}.`], as: atomAs(a, bonds) } };
  }
  let nextId = doc.nextId;
  const addedOnAnother = new Set<number>();
  const addedKept = new Set<number>();
  for (const h of change.added ?? []) {
    const id = nextId++;
    atoms.push({ id, x: h.x, y: h.y, r: 0.9, el: "H" });
    bonds.push({ id: nextId++, a: h.on, b: id, order: 1, stereo: h.stereo, ...(h.narrow != null ? { narrow: h.narrow } : {}) });
    if (h.onAnother) addedOnAnother.add(id);
    if (h.hydrogenKept) addedKept.add(id);
  }
  // (where the layout could not draw it right - an atom laid on another or on a bond, a centre whose wedges said nothing taken off them -
  //  each so marked until it is changed, as a part read from a figure is: utils/layoutMarks)
  for (const [i, a] of atoms.entries()) {
    const p = to.get(a.id);
    if (p?.unwedged) atoms[i] = { ...a, unsure: unwedgedMark(a, bonds, p.unwedged) };
    else if (p?.onAnother || addedOnAnother.has(a.id)) atoms[i] = { ...a, unsure: onAnotherMark(a, bonds) };
    // (an H drawn though none was asked, so marked; one laid out again and drawn now as the rules draw it, its mark let go)
    else if (p?.hydrogenKept || addedKept.has(a.id)) atoms[i] = { ...a, unsure: hKeptMark(a, bonds) };
    else if (p && a.unsure?.as.startsWith(H_KEPT)) {
      const { unsure: _kept, ...rest } = a;
      atoms[i] = rest;
    }
  }
  // (what a label was marked to be checked for is no more known in the new drawing: its mark stays, with any of these)
  atoms.splice(0, atoms.length, ...labelMarksKept(doc.model, { atoms, bonds }));
  const toRing = new Map<number, number>();
  for (const e of change.eta ?? []) {
    const star = nextId++;
    atoms.push({ id: star, x: e.x, y: e.y, r: 0.9, el: "*", ...(e.z != null ? { z: e.z } : {}) });
    const bond = nextId++;
    bonds.push({ id: bond, a: e.metal, b: star, order: 1, coordination: true, endpoints: [...e.atoms], attach: "all", stereo: "none" });
    for (const was of e.bonds) toRing.set(was, bond);
  }
  // (a valence a file states there counts the bonds as they were drawn - ferrocene's iron ten, each CH of its rings five: it goes down with
  //  them, so that the metal and every atom it binds has the H it had, none more made of the bonds fewer)
  const fewer = new Map<number, number>();
  for (const e of change.eta ?? []) fewer.set(e.metal, (fewer.get(e.metal) ?? 0) - 1);
  const elements = new Map(fewer.size ? atoms.map((a) => [a.id, a.el]) : []);
  for (const b of fewer.size ? doc.model.bonds : [])
    if (unbonded.has(b.id)) for (const id of [b.a, b.b]) fewer.set(id, (fewer.get(id) ?? 0) + setValenceOrder(b, elements.get(id)));
  for (const [i, a] of atoms.entries()) {
    const lost = fewer.get(a.id);
    if (a.valence == null || !lost) continue;
    const bonded = bonds.reduce((n, b) => n + (b.a === a.id || b.b === a.id ? setValenceOrder(b, a.el) : 0), 0);
    // (stated lower than the bonds drawn, it left no H: nor does it now)
    atoms[i] = { ...a, valence: Math.max(Math.floor(bonded), a.valence - lost) };
  }
  // (last, its valence none of those just lowered: an atom that would gain an H by its line to the metal going, a pyrrolyl's N or a
  //  phosphole's P, states the valence it has: chem/eta)
  if (change.eta?.length) {
    const kept = valencesKept(doc.model, doc.model.bonds.filter((b) => !unbonded.has(b.id)), change.eta);
    if (kept.size) for (const [i, a] of atoms.entries()) if (kept.has(a.id)) atoms[i] = { ...a, valence: kept.get(a.id)! };
  }
  // (nor does a C=C on a metal by two plain lines become an alkene, or an alkyne's complex, by where its groups are put: chem/eta)
  const alkenes = alkenesKept(doc.model, { atoms, bonds });
  if (alkenes.size) for (const [i, a] of atoms.entries()) if (alkenes.has(a.id)) atoms[i] = { ...a, valence: alkenes.get(a.id)! };
  // (a mark of what was hard to read that stood: it stands on its part laid out anew, whatever wedge is drawn there now - the structure is
  //  the one that was read. So does Clean-up's own of a centre whose wedges it took off before, which is given none since; its others,
  //  each of the drawing as it was laid out, are put above)
  if ([...doc.model.atoms, ...doc.model.bonds].some((x) => x.unsure)) {
    const stood = readMarks(doc.model);
    const own = (a: Atom) => (a.unsure!.as.startsWith(UNWEDGED) ? UNWEDGED : "");
    const asRead = new Map(doc.model.atoms.flatMap((a) => (stood.atoms.has(a.id) && a.unsure!.as === own(a) + atomAs(a, doc.model.bonds) ? [[a.id, a.unsure!] as const] : [])));
    for (const [i, a] of atoms.entries()) if (a.unsure && a.unsure === asRead.get(a.id)) atoms[i] = { ...a, unsure: { ...a.unsure, as: own(a) + atomAs(a, bonds) } };
    // (one within the mark of a line a move left its bond in: within it still - utils/layoutMarks `inLineMark`)
    for (const [i, b] of bonds.entries()) {
      if (!b.unsure || !stood.bonds.has(b.id)) continue;
      const mark = { ...b.unsure, as: bondAs(b) };
      bonds[i] = { ...b, unsure: besideInLine(b.unsure) === b.unsure ? mark : inLineMark(mark) };
    }
  }
  if (!changed && atoms.every((a, i) => sameMark(a.unsure, doc.model.atoms[i].unsure))) return doc;
  // (an arrow with an end on what moved laid again for the new drawing: its bend and side let go, as marks are put back)
  // (one on a bond from a metal to an atom of a ring now bound by one bond: on that one)
  const laidAgain = laidAgainWhereMoved(doc.relations, doc.model, { atoms });
  const onRing = (e: Relation["ends"][number]) => ("bond" in e && toRing.has(e.bond) ? { bond: toRing.get(e.bond)! } : e);
  // (one between two bonds from a metal to one ring, now one bond: from that one to the gap where the bond it went to was, the metal and
  //  the ring's atom, so that it still says from where to where)
  const drawnBonds = new Map(toRing.size ? doc.model.bonds.map((b) => [b.id, b]) : []);
  const endsOnRing = (ends: Relation["ends"]): Relation["ends"] => {
    const [from, to] = ends.map(onRing);
    const was = ends[1] && "bond" in ends[1] ? drawnBonds.get(ends[1].bond) : undefined;
    return was && sameRef(from, to) && !sameRef(ends[0], ends[1]) ? [from, { gap: [was.a, was.b] }] : ends.map(onRing);
  };
  const relations = toRing.size ? laidAgain?.map((r) => (r.ends.some((e) => onRing(e) !== e) ? { ...r, ends: endsOnRing(r.ends) } : r)) : laidAgain;
  return relationsOn({ ...doc, nextId, model: { atoms, bonds }, ...(relations ? { relations } : {}) }, doc);
}
