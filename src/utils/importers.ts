import { standingBeside } from "../lib/chem/labelRead";
import { NOMINAL_BOND_LENGTH } from "../lib/chem/acs";
import { kekulized } from "../lib/chem/kekulize";
import { isRepeated } from "../lib/chem/repeatCount";
import {
  bondChem,
  chemistry,
  COORDINATION_BOND,
  type AbbreviationStructure,
  type SgroupMark,
  type AtomChem,
  type BondChem,
  type ParsedAtom,
} from "../lib/chem/molecule";
import {
  labelBox,
  labelSetOf,
  layoutMolecule,
  pxToWorld,
  type LabelSet,
  type TextItem,
  type Atom as LayoutAtom,
  type Bond as LayoutBond,
  type BondDisplay,
} from "../lib/chem/layout2d";
import { layoutOptionsFor, MENO } from "../lib/chem/style";
import { isMetal, METAL_BOND } from "../lib/layout/perceive";
import {
  fromCtfile,
  stereoGroupsOf,
  normalizeNewlines,
  readMoleculesFromText,
  type Molecule as ParsedMol,
} from "./structureParsers";
import { readRxnfile } from "../lib/chem/ctfile";
import { frontsRead } from "../lib/chem/frontEdgeSgroup";
import { quadrupleOf } from "../lib/chem/quadrupleSgroup";
import { ARROW_LENGTH_BONDS } from "../lib/chem/reactionScheme";
import { ELEMENTS } from "../lib/chem/elements";
import { pushAll } from "../lib/chem/lists";
import * as ownMath from "../lib/ownMath";
import { editorRenumbered } from "./renumbered";

/** An atom as the editor holds it: its chemistry (lib/chem/molecule), and where it is. */
export type EditorAtom = AtomChem & {
  id: number;
  x: number;
  y: number;
  r: number;
  /** An H the file does not state, put on it where another atom of its aromatic ring system could have carried it (lib/chem/kekulize `hChosen`): those that could, by id. Said where it is shown. */
  hChosen?: number[];
};
export type EditorBond = BondChem & {
  id: number;
  a: number;
  b: number;
  order: 1 | 2 | 3;
  /**
   * A single bond's wedge, hashed wedge or wavy line; a double bond's
   * "either": cis or trans, not known (drawn as IUPAC ST-4.4 has it, with a
   * wavy bond beside it).
   */
  stereo?: "up" | "down" | "wavy" | "either" | "none";
  /** The atom (by id) a wedge is narrow at: its first in a MOL file. */
  narrow?: number;
  /** A coordination bond (MOL bond type 9), drawn as an arrow from `a` to `b`. */
  dative?: boolean;
  /** How its line is drawn; from a file, a bond of a ring's front edge (lib/chem/frontEdgeSgroup): bold, or a wedge narrow at `narrow`. */
  display?: BondDisplay;
};
export type EditorModel = { atoms: EditorAtom[]; bonds: EditorBond[] };

/** A parsed atom's chemistry, as the editor holds it: its symbol normalised (an alias read as written), and a charge, radical or isotope only where it has one. */
function chemistryOf(a: ParsedAtom): AtomChem {
  return { el: a.alias ? aliasLabel(a.el) : normalizeEl(a.el), ...chemistry(a) };
}

const HYDROGEN_BOND = 10;
/** The query bond types, 5 to 8. */
const QUERY_OF: Record<number, EditorBond["query"]> = {
  5: "single-or-double",
  6: "single-or-aromatic",
  7: "double-or-aromatic",
  8: "any",
};

export { readMoleculesFromText };

export type RXNGroups = {
  reactants: ParsedMol[];
  products: ParsedMol[];
  agents: ParsedMol[];
};
export type RXNLayout = {
  model: EditorModel;
  arrow: { x1: number; y1: number; x2: number; y2: number } | null;
  /** The "+" signs between the molecules on either side of the arrow: their middles. */
  pluses: { x: number; y: number }[];
  centroid: { x: number; y: number };
};

/**
 * Parse RXN and return grouped molecules (reactants/products/agents).
 * This is more robust than a flat split when we need to layout reaction components.
 */
export function parseRXNGroups(text: string): RXNGroups {
  // V2000 or V3000; its molecules in the file's order - reactants,
  // products, then reagents ("CTfile Formats", the Rxnfile chapters)
  const r = readRxnfile(normalizeNewlines(text));
  return {
    reactants: r.reactants.map(fromCtfile),
    products: r.products.map(fromCtfile),
    agents: r.reagents.map(fromCtfile),
  };
}

/**
 * A reaction from an RXN file, laid out as a scheme: the reactants, a "+"
 * between each two, the arrow, and the products likewise, along one line;
 * the reagents above the arrow, side by side, sitting on a line two fifths
 * of a bond above it, and the arrow long enough to reach half a bond past
 * them either side. Returns the model, the arrow's ends, the
 * pluses and the atoms' centroid.
 */
export function buildEditorModelFromRXN(text: string, place: (mols: ParsedMol[]) => ParsedMol[] = (mols) => mols): RXNLayout {
  // (its molecules as `place` has them - one given no coordinates, laid out: lib/io/unplaced)
  const read = parseRXNGroups(text);
  const [r, p] = [read.reactants.length, read.products.length];
  const all = place([...read.reactants, ...read.products, ...read.agents]);
  const groups: RXNGroups = { reactants: all.slice(0, r), products: all.slice(r, r + p), agents: all.slice(r + p) };
  const allMols = [...groups.reactants, ...groups.products, ...groups.agents];
  if (!allMols.length)
    return {
      model: { atoms: [], bonds: [] },
      arrow: null,
      pluses: [],
      centroid: { x: 0, y: 0 },
    };
  const scale = computeScaleForMols(allMols);
  const conv = allMols.map((m) => convertMolToEditorModel(m, scale));
  const { moves, arrow, pluses } = schemeSetOut(
    conv.map((c) => ({ box: drawnBox(c.model), centroid: c.centroid })),
    { reactants: groups.reactants.length, products: groups.products.length },
  );
  const placedAtoms: EditorAtom[] = [];
  const placedBonds: EditorBond[] = [];
  let idCounter = 1;
  conv.forEach((c, i) => {
    const { model, next } = editorRenumbered(c.model, idCounter);
    idCounter = next;
    pushAll(placedAtoms, model.atoms.map((a) => ({ ...a, x: a.x + moves[i].x, y: a.y + moves[i].y })));
    pushAll(placedBonds, model.bonds);
  });
  return { model: { atoms: placedAtoms, bonds: placedBonds }, arrow, pluses, centroid: atomsCentroid(placedAtoms) };
}

/** The middle of the places of `atoms`; the origin, of none. */
export function atomsCentroid(atoms: readonly { x: number; y: number }[]): { x: number; y: number } {
  if (!atoms.length) return { x: 0, y: 0 };
  let sx = 0,
    sy = 0;
  for (const a of atoms) {
    sx += a.x;
    sy += a.y;
  }
  return { x: sx / atoms.length, y: sy / atoms.length };
}

/**
 * Where the compounds of a reaction go in its scheme, of an RXN file and of a reaction SMILES alike (`buildEditorModelFromRXN`, the
 * page's chem/reactionDrawn): `drawn`, each as it is drawn - its box, labels included, and its atoms' centroid -, the reactants first,
 * then the products, the rest reagents. How far each moves (`moves`), the arrow, and the middles of the "+" signs.
 */
export function schemeSetOut(
  drawn: readonly { box: { minX: number; maxX: number; minY: number; maxY: number }; centroid: { x: number; y: number } }[],
  { reactants, products }: { reactants: number; products: number },
): { moves: { x: number; y: number }[]; arrow: { x1: number; y1: number; x2: number; y2: number }; pluses: { x: number; y: number }[] } {
  // Between two structures on one side of the arrow: room for a "+", and
  // two fifths of a bond clear of it either side
  const hGap = NOMINAL_BOND_LENGTH * 1.25;
  // Each structure's width as it is drawn, its labels included: measured at
  // its atoms, an OH at the end of a structure ran into the arrow.
  const widthOf = (i: number) => Math.max(0.6, drawn[i].box.maxX - drawn[i].box.minX);
  const agents = drawn.length - reactants - products;
  const getClusterWidth = (from: number, count: number) => {
    if (!count) return 0;
    let w = hGap * (count - 1);
    for (let i = from; i < from + count; i++) w += widthOf(i);
    return w;
  };
  const reactW = getClusterWidth(0, reactants);
  const prodW = getClusterWidth(reactants, products);
  const agentW = getClusterWidth(reactants + products, agents);
  // The arrow: two and two-thirds of a bond, or half a bond longer than the
  // reagents above it are wide on either side
  const ARROW_LEN = Math.max(NOMINAL_BOND_LENGTH * ARROW_LENGTH_BONDS, agentW + NOMINAL_BOND_LENGTH);
  // The arrow, and half a bond clear of what is drawn on either side of it
  const arrowGap = ARROW_LEN + NOMINAL_BOND_LENGTH;
  const totalW = reactW + prodW + arrowGap;
  const startX = -totalW / 2;
  const reactCenterX = startX + reactW / 2;
  const arrowCenterX = startX + reactW + arrowGap / 2;
  const prodCenterX = startX + reactW + arrowGap + prodW / 2;
  const moves: { x: number; y: number }[] = [];
  const pluses: { x: number; y: number }[] = [];
  /**
   * Lays `count` of them, the first `first`, out side by side about `centerX`:
   * each centroid on the arrow's line, or - `sitOn` given - the bottom of
   * each, as drawn, on that one. `plus`: a "+" in each gap between them.
   */
  const placeCluster = (first: number, count: number, centerX: number, { sitOn, plus }: { sitOn?: number; plus?: boolean } = {}) => {
    let cursorX = centerX - getClusterWidth(first, count) / 2;
    for (let i = first; i < first + count; i++) {
      const { box, centroid } = drawn[i];
      const width = widthOf(i);
      if (plus && i > first) pluses.push({ x: cursorX - hGap / 2, y: 0 });
      // the middle of what is drawn where it belongs, not the atoms' centroid,
      // which a long chain pulls to one side; in height each centroid on the
      // line (not the middle of its box)
      moves.push({ x: cursorX + width / 2 - (box.minX + box.maxX) / 2, y: sitOn != null ? sitOn - box.minY : 0 - centroid.y });
      cursorX += width + hGap;
    }
  };
  placeCluster(0, reactants, reactCenterX, { plus: true });
  placeCluster(reactants, products, prodCenterX, { plus: true });
  // the reagents above the arrow, clear of its head
  placeCluster(reactants + products, agents, arrowCenterX, { sitOn: REAGENT_CLEARANCE });
  // Place horizontal arrow in the gap between reactants and products, avoiding overlap
  return { moves, arrow: { x1: arrowCenterX - ARROW_LEN / 2, y1: 0, x2: arrowCenterX + ARROW_LEN / 2, y2: 0 }, pluses };
}

/** How far above a reaction arrow the reagents over it sit: two fifths of a bond. */
const REAGENT_CLEARANCE = NOMINAL_BOND_LENGTH * 0.4;

/**
 * What a file's drawing is multiplied by so that its bonds come out as Meno
 * draws them, one length for all of `mols`: by the mean of its bonds with no
 * metal in them, where it has any. A complex that has none - cisplatin, all
 * of its bonds to the metal - is sized by those, each against the length its
 * kind is drawn at (lib/layout/perceive `METAL_BOND`): made one bond long, it
 * would come in smaller than Clean-up draws it. (Bonds to hydrogens alone are
 * no measure beside a metal's: a drawn hydrogen's is short.)
 */
export function computeScaleForMols(mols: ParsedMol[]): number {
  const plain = { sum: 0, n: 0, skeleton: false };
  const metals = { sum: 0, n: 0 };
  for (const m of mols) {
    for (const b of m.bonds) {
      const a1 = m.atoms[b.a1];
      const a2 = m.atoms[b.a2];
      if (!a1 || !a2) continue;
      const d = ownMath.hypot(a1.x - a2.x, a1.y - a2.y);
      if (!(Number.isFinite(d) && d > 1e-9)) continue;
      const [on1, on2] = [isMetal(a1.el), isMetal(a2.el)];
      const of = on1 || on2 ? metals : plain;
      // (two metals' bond is one long, and one to a pi system's star its ring's own distance: as the layout draws them)
      of.sum += on1 !== on2 && a1.el !== "*" && a2.el !== "*" ? d / METAL_BOND : d;
      of.n++;
      if (of === plain && a1.el !== "H" && a2.el !== "H") plain.skeleton = true;
    }
  }
  const { sum, n } = plain.skeleton || !metals.n ? plain : metals;
  return n > 0 ? (NOMINAL_BOND_LENGTH * n) / sum : 1;
}

/**
 * Convert a single parsed molecule into an EditorModel using an externally supplied scale.
 */
/**
 * How far a structure reaches as it is drawn - its labels and what its bonds
 * draw, not only its atoms - in Meno's own style, whose labels are as large
 * against the bond as any preset's. `own`, by id: how far those of its atoms
 * reach, drawn beside the rest - a structure a hydrogen bond joins to
 * another, its labels laid out toward that bond, as the page draws them
 * (a water's OH2 hanging away from the O...H it takes part in), not as
 * they would be alone.
 */
export function drawnBox(model: EditorModel, own?: ReadonlySet<number>): { minX: number; maxX: number; minY: number; maxY: number } {
  if (!model.atoms.length) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  // (some of a drawing's atoms, drawn beside the rest: their atoms and what their own bonds draw, and their labels as the whole lays them
  //  out - not as they would be alone, on the other side)
  if (own) {
    const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    const take = (x: number, y: number, r = 0) => {
      box.minX = Math.min(box.minX, x - r);
      box.maxX = Math.max(box.maxX, x + r);
      box.minY = Math.min(box.minY, y - r);
      box.maxY = Math.max(box.maxY, y + r);
    };
    const takeText = (t: TextItem, fontSize: number, set: LabelSet) => {
      const { left, right, top, bottom } = labelBox(t, fontSize, set);
      box.minX = Math.min(box.minX, t.x - left);
      box.maxX = Math.max(box.maxX, t.x + right);
      box.minY = Math.min(box.minY, t.y - bottom);
      box.maxY = Math.max(box.maxY, t.y + top);
    };
    const atoms = model.atoms.filter((a) => own.has(a.id));
    for (const a of atoms) take(a.x, a.y);
    const aloneOf = layoutOf({ atoms, bonds: model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) });
    const alone = aloneOf.layout;
    for (const l of alone.lines) {
      const half = pxToWorld(l.widthPx, alone.zoom) / 2;
      take(l.x1, l.y1, half);
      take(l.x2, l.y2, half);
    }
    for (const p of alone.polys) for (const q of p.points) take(q.x, q.y);
    for (const c of [...alone.circles, ...alone.fills]) take(c.c.x, c.c.y, c.r);
    // (what is written of the structure rather than of one atom - a stereo group's note, a bracket's label, a bond's tag - is put by its
    //  own atoms and bonds: as the structure alone has it)
    for (const t of alone.texts) if (t.atom == null) takeText(t, aloneOf.fontSize, aloneOf.set);
    const { layout, fontSize, set } = layoutOf(model);
    for (const t of layout.texts) if (t.atom != null && own.has(model.atoms[t.atom]?.id)) takeText(t, fontSize, set);
    return box;
  }
  const { bounds } = layoutOf(model).layout;
  return { minX: bounds.min.x, maxX: bounds.max.x, minY: bounds.min.y, maxY: bounds.max.y };
}

/** A drawing laid out as the page lays it out, in Meno's style at its nominal bond length, and the size and set its labels are measured in. */
export function layoutOf(model: EditorModel) {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const atoms: LayoutAtom[] = model.atoms.map((a) => ({
    id: a.id,
    x: a.x,
    y: a.y,
    el: a.el,
    ...chemistry(a),
    ...(a.numberText ? { numberText: a.numberText } : {}),
  }));
  const bonds: LayoutBond[] = [];
  for (const b of model.bonds) {
    const a1 = index.get(b.a);
    const a2 = index.get(b.b);
    if (a1 == null || a2 == null) continue;
    // (a haptic bond's ends stay atoms' ids, by which the layout looks them up, though a bond's own two atoms are given by their places
    // in the list: given by place, a ring was looked for among other atoms, or none, and the box was no number. None, where the part
    // lacks some of its ring)
    const { endpoints, attach: _attach, ...chem } = bondChem(b);
    bonds.push({
      a1,
      a2,
      order: b.order,
      stereo: b.stereo ?? "none",
      ...(b.dative ? { dative: true } : {}),
      ...chem,
      ...(endpoints?.length && endpoints.every((e) => index.has(e)) ? { endpoints, attach: b.attach ?? "all" } : {}),
    });
  }
  const opts = layoutOptionsFor(MENO, NOMINAL_BOND_LENGTH, { units: "world" });
  return { layout: layoutMolecule(atoms, bonds, opts, 50), fontSize: opts.fontPx, set: labelSetOf(opts) };
}

/**
 * What else a file says of its atoms and bonds as groups, put on them: each
 * Sgroup but a contracted abbreviation as a mark on its atoms (`sgroups`),
 * given an id from `nextId` on; each haptic bond's endpoints as atom ids.
 * `idOf` and `bondIdOf` are the editor's ids for the file's atom and bond
 * `i`. The next id free.
 */
function markSgroups(
  atoms: EditorAtom[],
  bonds: EditorBond[],
  m: ParsedMol,
  idOf: (i: number) => number,
  bondIdOf: (i: number) => number,
  nextId: number,
): number {
  const ct = m.ct;
  if (!ct) return nextId;
  const present = new Set(atoms.map((a) => a.id));
  ct.bonds.forEach((b, i) => {
    if (!b.endpoints?.length) return;
    const k = bonds.findIndex((x) => x.id === bondIdOf(i));
    if (k < 0) return;
    const ends = b.endpoints.map(idOf).filter((id) => present.has(id));
    // (none left: bound to a pi system of a label it was contracted to, which keeps it - contractAbbreviations)
    if (!ends.length) return;
    bonds[k] = { ...bonds[k], endpoints: ends, attach: b.attach ?? "all" };
  });
  const ids = new Map<number, number>();
  // (nor the data that says a bond is a quadruple one, or a ring's front edge: the bonds say it - bondOf)
  const front = frontsRead(ct.sgroups, ct.atoms, ct.bonds).groups;
  const kept = ct.sgroups.filter((g) => !(g.type === "SUP" && !g.expanded) && quadrupleOf(g, ct.bonds, ct.atoms) == null && !front.has(g));
  for (const g of kept) ids.set(g.index, nextId++);
  for (const g of kept) {
    const id = ids.get(g.index)!;
    const patoms = new Set(g.patoms ?? []);
    for (const i of g.atoms) {
      const k = atoms.findIndex((a) => a.id === idOf(i));
      if (k < 0) continue;
      const mark: SgroupMark = {
        id,
        type: g.type,
        ...(g.label ? { label: g.label } : {}),
        ...(g.subtype ? { subtype: g.subtype } : {}),
        ...(g.connect ? { connect: g.connect } : {}),
        ...(g.bracketStyle ? { bracketStyle: g.bracketStyle } : {}),
        ...(g.multiplier ? { multiplier: g.multiplier } : {}),
        ...(g.type === "MUL" && patoms.has(i) ? { paradigm: true } : {}),
        ...(g.componentNumber ? { componentNumber: g.componentNumber } : {}),
        ...(g.parent != null && ids.has(g.parent) ? { parent: ids.get(g.parent) } : {}),
        ...(g.field
          ? {
              field: {
                name: g.field.name,
                data: g.field.data,
                ...(g.field.units ? { units: g.field.units } : {}),
                ...(g.field.type ? { type: g.field.type } : {}),
                ...(g.field.info ? { info: g.field.info } : {}),
                ...(g.field.display ? { display: g.field.display } : {}),
                ...(g.field.queryType ? { queryType: g.field.queryType } : {}),
                ...(g.field.queryOp ? { queryOp: g.field.queryOp } : {}),
              },
            }
          : {}),
      };
      atoms[k] = { ...atoms[k], sgroups: [...(atoms[k].sgroups ?? []), mark] };
    }
  }
  return nextId;
}

/**
 * A file's contracted abbreviations - its abbreviation Sgroups not shown
 * expanded - each made one atom labelled with the abbreviation, where its
 * first attachment point is, holding the atoms and bonds it stands for
 * (`abbrev`), the bonds out of the group leaving from it. `idOf` is the
 * editor's id for the file's atom `i`.
 */
function contractAbbreviations(
  atoms: EditorAtom[],
  bonds: EditorBond[],
  m: ParsedMol,
  idOf: (i: number) => number,
): void {
  const ct = m.ct;
  if (!ct) return;
  for (const g of ct.sgroups) {
    if (g.type !== "SUP" || g.expanded || !g.atoms.length) continue;
    const inside = new Set(g.atoms);
    // its bonds out: as the file lists them, or as they are
    const crossing = (g.bonds.length ? g.bonds : ct.bonds.map((_, i) => i)).filter((i) => {
      const b = ct.bonds[i];
      return !!b && inside.has(b.a1) !== inside.has(b.a2);
    });
    const ends = [
      ...new Set([
        ...(g.attachments ?? []).map((sap) => sap.atom).filter((a) => inside.has(a)),
        ...crossing.map((i) => (inside.has(ct.bonds[i].a1) ? ct.bonds[i].a1 : ct.bonds[i].a2)),
      ]),
    ];
    const head = atoms.find((a) => a.id === idOf(ends[0] ?? g.atoms[0]));
    if (!head) continue;
    const ids = new Map(g.atoms.map((a, k) => [idOf(a), k]));
    // (one with a repeat unit in it stays drawn out: its label says no count)
    if (ct.sgroups.some((u) => isRepeated(u) && u.atoms.some((a) => inside.has(a)) && g.atoms.some((a) => !u.atoms.includes(a)))) continue;
    // (its bonds out to a pi system's star of it, bound through all that system's atoms - ENDPTS - by the drawing's
    // atoms at each end, with the system's atoms by their place in the structure)
    const piOf = new Map<string, number[]>();
    for (const i of crossing) {
      const cb = ct.bonds[i];
      if (cb.endpoints?.length && cb.endpoints.every((e) => inside.has(e))) piOf.set(`${idOf(cb.a1)}-${idOf(cb.a2)}`, cb.endpoints.map((e) => g.atoms.indexOf(e)));
    }
    const piInside = new Map(ct.bonds.flatMap((b) => (b.endpoints?.length && [b.a1, b.a2, ...b.endpoints].every((e) => inside.has(e)) ? [[`${idOf(b.a1)}-${idOf(b.a2)}`, { endpoints: b.endpoints.map((e) => g.atoms.indexOf(e)), attach: b.attach ?? ("all" as const) }] as const] : [])));
    // (one bonded twice to the same atom - a ring closed by it alone, a residue of a cyclic dipeptide - stays drawn out: under its label
    // two bonds would join the same two atoms; so does a ring bound to a metal by a bond the file names an atom of it for, that atom
    // bonded out by itself too - a Cp with its side chain left outside: which of the two bonds binds the ring, its label could not hold)
    const reached = new Map<number, boolean>();
    const leaving = new Map<number, boolean>();
    const twice = bonds.some((b) => {
      if (ids.has(b.a) === ids.has(b.b)) return false;
      const outer = ids.has(b.a) ? b.b : b.a;
      const pi = piOf.has(`${b.a}-${b.b}`);
      const inner = outer === b.a ? b.b : b.a;
      const again = (reached.has(outer) && !(pi && reached.get(outer))) || (leaving.has(inner) && leaving.get(inner) !== pi);
      reached.set(outer, pi);
      leaving.set(inner, pi);
      return again;
    });
    if (twice) continue;
    const structure: AbbreviationStructure = {
      atoms: g.atoms.map((a) => {
        const at = atoms.find((x) => x.id === idOf(a))!;
        return { el: at.el, ...chemistry(at), x: at.x - head.x, y: at.y - head.y };
      }),
      bonds: [],
      attach: ends.map((a) => g.atoms.indexOf(a)),
    };
    const bondedThrough = new Set<number>();
    // (the atom each bond out leaves by, in the order of the drawing's bonds)
    const ways: number[] = [];
    for (let k = bonds.length - 1; k >= 0; k--) {
      const b = bonds[k];
      const ia = ids.get(b.a);
      const ib = ids.get(b.b);
      if (ia != null && ib != null) {
        // inside: into the structure, out of the drawing - bound to a pi system of the group through all its atoms, to it still
        const pi = piInside.get(`${b.a}-${b.b}`);
        structure.bonds.unshift({ a1: ia, a2: ib, order: b.order, stereo: b.stereo ?? "none", ...(b.narrow != null && ids.has(b.narrow) ? { narrow: ids.get(b.narrow)! } : {}), ...(b.display === "bold" || b.display === "wedge" ? { display: b.display } : {}), ...bondChem(b), ...pi });
        bonds.splice(k, 1);
      } else if (ia != null || ib != null) {
        // out of it: from its labelled atom - and where it goes to a pi system's star of it, bound through all that
        // system's atoms (ENDPTS), that system kept with the structure, the bond out a plain one as a label's is drawn: so
        // that a Cp or cod written out of a label on a metal (molWriter) reads back as it was drawn
        const inner = ia != null ? b.a : b.b;
        const outer = ia != null ? b.b : b.a;
        const pi = piOf.get(`${b.a}-${b.b}`) ?? null;
        if (pi) (structure.haptic ??= []).push({ star: ids.get(inner)!, atoms: pi });
        // (a ligand bound through two pi systems to one metal - cod - drawn with one bond to it, as it was: the other
        // is bound again as it is written out)
        if (pi && bondedThrough.has(outer)) {
          bonds.splice(k, 1);
          continue;
        }
        if (pi) bondedThrough.add(outer);
        ways.unshift(ids.get(inner)!);
        const { endpoints: _endpoints, attach: _attach, coordination: _coordination, ...plain } = b;
        bonds[k] = { ...(pi ? plain : b), ...(ia != null ? { a: head.id } : { b: head.id }), ...(b.narrow === inner ? { narrow: head.id } : {}) };
      }
    }
    // (a group is left by its `attach` in the order of the drawing's bonds out, which a file need not list them in)
    structure.attach = [...ways, ...structure.attach.filter((at) => !ways.includes(at))];
    for (let k = atoms.length - 1; k >= 0; k--) {
      if (ids.has(atoms[k].id) && atoms[k].id !== head.id) atoms.splice(k, 1);
    }
    const at = atoms.indexOf(head);
    atoms[at] = { id: head.id, x: head.x, y: head.y, r: head.r, el: g.label || "?", abbrev: structure };
  }
  // which way the first bond out of each goes, to turn it by: with every group contracted, a bond between two of them going from label to label
  const beside = standingBeside({ atoms, bonds });
  for (const a of atoms) {
    const [first] = a.abbrev ? beside(a.id) : [];
    if (first) a.abbrev!.toward = { x: first.x, y: first.y };
  }
}

/** A file's stereo groups, worked out once for all its bonds. */
const GROUPS = new WeakMap<object, ReturnType<typeof stereoGroupsOf>>();
function groupsOf(ct: NonNullable<ParsedMol["ct"]>): ReturnType<typeof stereoGroupsOf> {
  let g = GROUPS.get(ct);
  if (!g) {
    g = stereoGroupsOf(ct);
    GROUPS.set(ct, g);
  }
  return g;
}

/**
 * A file's bond `i` as the editor holds it, but for its id and atoms: its
 * order - an aromatic ring's Kekulé one (`orders`) - its stereo, and what
 * else the file says it is.
 */
function bondOf(
  m: ParsedMol,
  i: number,
  orders: (1 | 2 | 3)[],
  first: number,
): Omit<EditorBond, "id" | "a" | "b"> {
  const b = m.bonds[i];
  const query = QUERY_OF[b.order];
  // A coordination bond is a plain line (IUPAC GR-1.7.1), its donor kept as
  // the bond's first atom - an arrow only where the file asks for one (V3000
  // DISP=DATIVE); a hydrogen bond is drawn dotted.
  const arrow = b.order === COORDINATION_BOND && m.ct?.bonds[i]?.display === "DATIVE";
  const centre = m.ct?.bonds[i]?.reactingCentre;
  const group = m.ct ? groupsOf(m.ct).bonds.get(i) : undefined;
  return {
    // (a "double or aromatic" query is drawn double, the others single)
    order: query === "double-or-aromatic" ? 2 : orders[i],
    stereo: mapStereo(b),
    // (a wedge narrow at its first atom, as MOL files have it)
    ...(b.stereoCode === 1 || b.stereoCode === 6 ? { narrow: first } : {}),
    ...(b.order === COORDINATION_BOND ? (arrow ? { dative: true } : { coordination: true }) : {}),
    ...(b.order === HYDROGEN_BOND ? { hydrogen: true } : {}),
    ...(b.quadruple ? { quadruple: true } : {}),
    // (`first` is the id of its first atom, the file's atoms' ids in their order)
    ...(b.display ? { display: b.display, ...(b.narrow != null ? { narrow: first + b.narrow - b.a1 } : {}) } : {}),
    ...(query ? { query } : {}),
    ...(centre ? { reactingCentre: centre } : {}),
    ...(group ? { stereoGroup: group } : {}),
  };
}

/** Each of a molecule's `atoms` that was put an H the file does not place (`kekulized`'s `hChosen`), marked with the others of its ring system that could have carried it. */
function hydrogensUnplaced(atoms: readonly EditorAtom[], { hChosen, hCould }: Pick<ReturnType<typeof kekulized>, "hChosen" | "hCould">): void {
  const has = new Set(hChosen);
  for (const system of hCould) for (const i of system) if (has.has(i)) atoms[i].hChosen = system.filter((k) => !has.has(k)).map((k) => atoms[k].id);
}

export function convertMolToEditorModel(m: ParsedMol, scale: number) {
  const atoms: EditorAtom[] = m.atoms.map((a, i) => ({
    id: i + 1,
    x: a.x * scale,
    y: a.y * scale,
    r: 0.9,
    ...chemistryOf(a),
  }));
  // Assign bond IDs after atom IDs to avoid collisions with atoms
  const bondIdBase = atoms.length;
  const { orders, ...unplaced } = kekulized(m.atoms, m.bonds);
  hydrogensUnplaced(atoms, unplaced);
  const bonds: EditorBond[] = m.bonds.map((b, i) => ({
    id: bondIdBase + i + 1,
    a: b.a1 + 1,
    b: b.a2 + 1,
    ...bondOf(m, i, orders, b.a1 + 1),
  }));
  contractAbbreviations(atoms, bonds, m, (i) => i + 1);
  markSgroups(atoms, bonds, m, (i) => i + 1, (i) => bondIdBase + i + 1, bondIdBase + m.bonds.length + 1);
  // centroid
  let cx = 0,
    cy = 0;
  if (atoms.length) {
    for (const a of atoms) {
      cx += a.x;
      cy += a.y;
    }
    cx /= atoms.length;
    cy /= atoms.length;
  }
  return { model: { atoms, bonds }, centroid: { x: cx, y: cy } };
}

/**
 * `mols` as one editor model. A contracted abbreviation of a file opens as one atom labelled with it (`contractAbbreviations`);
 * `asWritten` keeps every atom a block writes out as an atom of its own instead, in the block's order - for a reader that holds
 * the model to the block atom by atom (Workspace/chem/menoIsomers `blocksRead`). `laidOut`: all of them were given no places and are as
 * Meno's layout sets them, a bond 1 long: put down at that, the size a SMILES's drawing has, whatever longer bonds are among them (a gallium
 * corrole's to its N).
 */
export function moleculesToEditorModel(mols: ParsedMol[], { asWritten = false, laidOut = false }: { asWritten?: boolean; laidOut?: boolean } = {}): {
  model: EditorModel;
  centroid: { x: number; y: number };
  /** Each molecule's atoms, by id, in the order given, and its title where its record gives one (an SD file's records). */
  records: { atoms: number[]; title?: string }[];
} {
  // Merge all molecules into one model, keep relative positions.
  const scale = laidOut ? NOMINAL_BOND_LENGTH : computeScaleForMols(mols);

  const atoms: EditorAtom[] = [];
  const bonds: EditorBond[] = [];
  const records: { atoms: number[]; title?: string }[] = [];
  // Use a single idCounter for both atoms and bonds to keep IDs unique across the model
  let idCounter = 1;
  for (const m of mols) {
    const base = idCounter;
    for (const a of m.atoms) {
      atoms.push({
        id: idCounter++,
        x: a.x * scale,
        y: a.y * scale,
        r: 0.9,
        ...chemistryOf(a),
      });
    }
    const { orders, ...unplaced } = kekulized(m.atoms, m.bonds);
    hydrogensUnplaced(atoms.slice(atoms.length - m.atoms.length), unplaced);
    m.bonds.forEach((b, i) => {
      // Parsed indices are 0-based; our per-molecule atoms were assigned ids base..(base+atoms-1).
      // Therefore, map directly as base + index (no +1).
      const a1 = base + b.a1;
      const a2 = base + b.a2;
      bonds.push({
        id: idCounter++,
        a: a1,
        b: a2,
        ...bondOf(m, i, orders, a1),
      });
    });
    const from = atoms.length - m.atoms.length;
    const mine = atoms.splice(from);
    const theirBonds = bonds.splice(bonds.length - m.bonds.length);
    if (!asWritten) contractAbbreviations(mine, theirBonds, m, (i) => base + i);
    idCounter = markSgroups(mine, theirBonds, m, (i) => base + i, (i) => base + m.atoms.length + i, idCounter);
    // (not spread into one call: a record of 50 000 atoms is more than a worker's stack takes - lib/chem/lists)
    pushAll(atoms, mine);
    pushAll(bonds, theirBonds);
    const title = m.ct?.name.trim();
    records.push({ atoms: mine.map((a) => a.id), ...(title ? { title } : {}) });
  }
  // centroid after scaling
  let cx = 0,
    cy = 0;
  if (atoms.length) {
    for (const a of atoms) {
      cx += a.x;
      cy += a.y;
    }
    cx /= atoms.length;
    cy /= atoms.length;
  }
  return { model: { atoms, bonds }, centroid: { x: cx, y: cy }, records };
}

/**
 * Normalize IDs of an EditorModel:
 * - Reassign atom IDs to 1..N in insertion order
 * - Rebuild bonds to reference the new atom IDs
 * - Drop any bond that references a missing atom after remap
 */
// normalizeEditorModel: removed (not used)

/**
 * An element's symbol as it is written (CL as Cl); anything else - a label,
 * R#, an alias - as the file has it.
 */
function normalizeEl(el: string): string {
  if (!el) return "C";
  const s = String(el).trim();
  if (!s) return "C";
  const symbol = s[0].toUpperCase() + s.slice(1).toLowerCase();
  return ELEMENT_SYMBOLS.has(symbol) ? symbol : s;
}

const ELEMENT_SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));

/**
 * An alias as the atom's label: the text the file shows, its letters' case
 * as written - a label's case says what it is (CO is carbon monoxide, Co
 * cobalt; HO a hydroxy, Ho holmium). Written in small letters only, it is
 * read as an element's symbol where it is one, as a label typed so is (co
 * is Co: lib/chem/smartLabel, rule 1).
 */
function aliasLabel(alias: string): string {
  const s = alias.trim();
  if (!s) return "C";
  return s === s.toLowerCase() ? normalizeEl(s) : s;
}

function mapStereo(
  b: { order: number; stereoCode?: number } | undefined
): EditorBond["stereo"] {
  const code = b?.stereoCode;
  if (code == null || !Number.isFinite(code)) return "none";
  // A double bond's 3 is cis or trans, not known - the double bond's own
  // property, not a wavy line in its place. A single bond's: 1 up, 6 down,
  // 4 either.
  if (b?.order === 2) return code === 3 ? "either" : "none";
  if (code === 1) return "up";
  if (code === 6) return "down";
  if (code === 3 || code === 4) return "wavy";
  return "none";
}
