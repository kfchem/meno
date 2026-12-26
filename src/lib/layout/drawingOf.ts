/**
 * A structure as a drawing, for what reads its stereochemistry out of it (./drawn): each atom where it is drawn, with its depth where
 * the structure is in perspective and the H it carries undrawn, each bond with its wedge narrow at the end the drawing puts it. One way
 * from a structure to the reader, whoever holds the structure: the page's drawing, or a structure read from a figure before it is put on
 * the page (lib/figure/structure).
 */
import { wedgeNarrowAtom } from "../chem/layout2d";
import { setValenceOrder, type AtomChem, type BondChem } from "../chem/molecule";
import { ringsFaceOn, senseDrawn } from "../chem/perception/faceHands";
import { boundAt } from "../chem/perception/faceOn";
import { groupSymbols, type SymbolAtom, type SymbolBond } from "../chem/symbolOnBonds";
import { hydrogenCounts } from "../chem/perception/hydrogens";
import { isElementSymbol } from "../roles/molblock";
import { linesOpen, readStereo, type DrawnAtom, type DrawnBond } from "./drawn";
import { heldName } from "./names";

/** An atom of a structure drawn, as far as its drawing is read: where it is, what it is, and whether it holds a group under its label (`abbrev`). */
export type DrawingAtom = AtomChem & { id: number; x: number; y: number; abbrev?: unknown; z?: number; stereoCentre?: boolean };
/** A bond of a structure drawn, as far as its drawing is read: its atoms by id, its order, its wedge and where it is narrow, how it is drawn. */
export type DrawingBond = BondChem & {
  a: number;
  b: number;
  order: number;
  stereo?: "up" | "down" | "wavy" | "either" | "none";
  narrow?: number;
  display?: "plain" | "bold" | "hashed" | "dashed" | "wedge";
  dative?: boolean;
};
export type DrawingModel = { atoms: readonly DrawingAtom[]; bonds: readonly DrawingBond[] };

/**
 * What a drawing's atom is to a reader of elements - the layout, identity, the CIP, a metal's tests: its element, or the label it carries.
 * A group the drawing holds under a label that is also an element's symbol (a typed Pr, propyl; Ac, Ts, Fm, At: `abbrev`) is given as
 * that group's name, never as the element (./names `heldName`); a Pr with nothing held - from a file's element column, a SMILES,
 * 3D - is praseodymium. The one way an atom's `el` reaches such a reader: a new one needs nothing of the rule (foundation part 3, B2).
 */
export function readAs(a: { el: string; abbrev?: unknown }): string {
  return a.abbrev ? heldName(a.el) : a.el;
}

/**
 * `readAs` for each atom of `model`, whose bonds and charge say what a symbol stands for too: an Ar on a bond, an aryl group's, or a Y in
 * a substituent's place is given as that group's name, never as argon or yttrium (../chem/symbolOnBonds).
 */
export function readIn(model: { atoms: readonly SymbolAtom[]; bonds: readonly SymbolBond[] }): (a: { id: number; el: string; abbrev?: unknown }) => string {
  const groups = groupSymbols(model);
  return groups.size ? (a) => (groups.has(a.id) ? heldName(a.el) : readAs(a)) : readAs;
}

/** How many bonds each atom has, as the drawing counts them to say which end of a wedge is narrow. */
export function degrees(bonds: readonly { a: number; b: number }[]): Map<number, number> {
  const degree = new Map<number, number>();
  for (const b of bonds) {
    degree.set(b.a, (degree.get(b.a) ?? 0) + 1);
    degree.set(b.b, (degree.get(b.b) ?? 0) + 1);
  }
  return degree;
}

/** Which end of a wedged bond is narrow: its stereocentre (`narrow`; none given, the end with more bonds by `degree`). */
export function narrowEnd(b: { a: number; b: number; narrow?: number }, degree: Map<number, number>): number {
  return wedgeNarrowAtom({ a1: b.a, a2: b.b, narrow: b.narrow }, degree);
}

/**
 * The H of each atom a file sets the valence of, by its id: what its bonds leave of it, a metal's coordination bonds counted as the file
 * counts them (lib/chem/molecule `setValenceOrder`).
 */
export function statedHydrogens(model: { atoms: readonly { id: number; el?: string; valence?: number }[]; bonds: readonly (Omit<DrawingBond, "order" | "id"> & { order?: number })[] }): Map<number, number> {
  const stated = model.atoms.filter((a) => a.valence != null);
  if (!stated.length) return new Map();
  const el = new Map(model.atoms.map((a) => [a.id, a.el]));
  const setSum = new Map<number, number>();
  for (const b of model.bonds) for (const i of [b.a, b.b]) setSum.set(i, (setSum.get(i) ?? 0) + setValenceOrder({ ...b, order: b.order ?? 1 }, el.get(i)));
  return new Map(stated.map((a) => [a.id, Math.max(0, a.valence! - (setSum.get(a.id) ?? 0))]));
}

/**
 * The H an atom carries and the drawing does not show: a valence a file sets, first (`statedHydrogens`); else by the core's one count (lib/chem/perception/hydrogens
 * `hydrogenCounts`: a dative, coordination or hydrogen bond as a drawing counts it, a P's or an S's valence chosen by its bonds to
 * non-metals); none for a label.
 */
export function undrawnHydrogens(model: DrawingModel): Map<number, number> {
  const at = new Map(model.atoms.map((a, i) => [a.id, i]));
  const stated = statedHydrogens(model);
  const el = readIn(model);
  // (those stated told to the count, which counts a BH3's with its boron's bonds)
  const counted = hydrogenCounts(
    model.atoms.map((a) => ({ el: a.abbrev ? a.el : el(a), x: a.x, y: a.y, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}), ...(stated.has(a.id) ? { hs: stated.get(a.id) } : {}) })),
    model.bonds.flatMap((b) => {
      const [p, q] = [at.get(b.a), at.get(b.b)];
      return p == null || q == null ? [] : [{ ...b, a: p, b: q, ...boundAt(b, at) }];
    }),
  );
  return new Map(model.atoms.map((a, i) => [a.id, !isElementSymbol(el(a)) ? 0 : counted[i]]));
}

const isWedge = (b: { stereo?: string }) => b.stereo === "up" || b.stereo === "down";

/** Whether a wedge or hashes of `model` are of the edge that shows which face of a ring bound face-on, by its atoms `faceOn`, its metal is on (../chem/perception/faceHands). */
function edgesOfFaces(model: DrawingModel, index: ReadonlyMap<number, number>, el: ReturnType<typeof readIn>, faceOn: ReadonlySet<number>): (b: { a: number; b: number }) => boolean {
  if (!model.bonds.some((b) => isWedge(b) && faceOn.has(b.a) && faceOn.has(b.b))) return () => false;
  const bonds = model.bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [{ ...b, a: index.get(b.a)!, b: index.get(b.b)!, narrow: index.get(b.narrow!), ...boundAt(b, index) }] : []));
  const shown = ringsFaceOn(model.atoms.map((a) => ({ el: el(a) })), bonds).filter(({ ring, metal }) => senseDrawn(ring, metal, (i) => model.atoms[i], bonds) != null);
  return (b) => shown.some(({ ring }) => ring.includes(index.get(b.a)!) && ring.includes(index.get(b.b)!));
}

/** The structure as ./drawn reads it, atoms in the model's order. */
export function drawingOf(model: DrawingModel): { atoms: DrawnAtom[]; bonds: DrawnBond[]; index: Map<number, number> } {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const hs = undrawnHydrogens(model);
  const degree = degrees(model.bonds);
  const el = readIn(model);
  const faceOn = new Set(model.bonds.flatMap((b) => (b.attach === "all" ? (b.endpoints ?? []) : [])));
  const ofFace = edgesOfFaces(model, index, el, faceOn);
  const atoms: DrawnAtom[] = model.atoms.map((a) => ({
    x: a.x,
    y: a.y,
    el: el(a),
    hs: hs.get(a.id) ?? 0,
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.isotope ? { isotope: a.isotope } : {}),
    ...(a.radical ? { radical: a.radical } : {}),
    ...(a.z != null ? { z: a.z } : {}),
    ...(a.stereoCentre != null ? { centre: a.stereoCentre } : {}),
    ...(faceOn.has(a.id) ? { faceOn: true as const } : {}),
  }));
  const bonds: DrawnBond[] = model.bonds.flatMap((b) => {
    const a = index.get(b.a);
    const c = index.get(b.b);
    if (a == null || c == null) return [];
    const wedged = isWedge(b);
    return [
      {
        a,
        b: c,
        order: b.order,
        ...(wedged ? { wedge: { narrow: index.get(narrowEnd(b, degree))!, stereo: b.stereo as "up" | "down" } } : {}),
        ...(wedged && ofFace(b) ? { ofFace: true } : {}),
        // (either configuration: a wavy bond's at its ends, and a double bond's own - a MOL file's crossed one, V2000's 3, V3000's
        //  CFG=2 - whose cis or trans is not known, however its ends happen to lie)
        ...(b.stereo === "wavy" || (b.order === 2 && b.stereo === "either") ? { either: true } : {}),
        // (a bond drawn bold, or as a ring in perspective's near edge: in a ring, the edge that is the nearer; out of a centre to an end
        //  group with no wedge, the solid wedge it stands for - perception/stereo/from2d `linesRead`)
        ...(b.order === 1 && (b.display === "bold" || b.display === "wedge") ? { bold: true } : {}),
        // (hashes drawn as a line, no wedge: read as "below" only where IUPAC grades it acceptable - perception/stereo/from2d `linesRead`)
        ...(b.order === 1 && !wedged && b.display === "hashed" ? { hashed: true } : {}),
        // (a hydrogen bond: kept, in its place, and read as no bond of the structure)
        ...(b.hydrogen ? { hydrogen: true } : {}),
      },
    ];
  });
  return { atoms, bonds, index };
}

/**
 * A structure drawn, read as the page reads it (./drawn `readStereo`: its wedges, its hashed and bold lines, a ring's depth recognised, a
 * cage's fit): the centres it reads a configuration at, and why its lines leave a centre open where they do (./drawn `linesOpen`), each
 * by its index in `model`.
 */
export function drawingRead(model: DrawingModel): { read: ReadonlySet<number>; why: ReadonlyMap<number, string> } {
  const drawing = drawingOf(model);
  return { read: new Set(readStereo(drawing.atoms, drawing.bonds).tetra.keys()), why: linesOpen(drawing.atoms, drawing.bonds) };
}
