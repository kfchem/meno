import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Molecule, ParsedAtom, ParsedBond } from "../../../../lib/chem/molecule";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import { bondChanges, type ReactionMap } from "../../../../lib/chem/reactionMap";
import { arrowEnds, arrowPoints, reactionMeant, reactionRoles } from "../../../../lib/chem/reactionScheme";
import type { Arrow, ArrowAtomMap, Model, Molecule3D, Plus, EditorState } from "../store/types";
import { signatureOf } from "../utils/drawnLink";
import { symmetryOrbits } from "../../../../lib/chem/identity";
import { cipIn3d } from "../../../../lib/chem/cip/in3d";
import { locants } from "../../../../lib/chem/perception/locants";
import { aloneNumbers, schemeNumbers } from "./schemeNumbers";

/**
 * A drawn reaction's atom map (docs/ATOM-MAPPING.md, *On a drawn scheme*):
 * which structures an arrow's reaction is, the map kept on the arrow, and
 * what it shows on the drawing - a number by each heavy atom, the same on
 * either side, and the bonds made, broken or changed in order marked as
 * reacting centres. The map itself is the full one, every hydrogen in it,
 * worked out on the structures in 3D; the numbers are read off it.
 */

/** How far apart two structures on one side of an arrow may stand, room for a "+" between them, and still be one side: in bonds. */
const SIDE_GAP_BONDS = 4;
/** How near the arrow's tail or point the nearest structure must be: in bonds (as an RXN file takes a reaction, chem/reactionFile). */
const NEAR_BONDS = 5;
/** How many maps, best first, are kept for "Other map". */
export const MAPS_KEPT = 100;

/** How far to one side of the line between two structures an arrow may lie and still stand between them: in bonds. */
const BETWEEN_BONDS = 1;
/** How near an arrow's own line a structure is its reagent, written over or under it: in bonds (as a set's reagents are read, workflow/schemeRoles). */
export const REAGENT_BONDS = 5;
/** How much nearer one arrow's line than another's a structure both could take stands, to be that one's: in bonds. */
export const NEARER_BONDS = 1;
/** The same of the structure nearest an arrow's end, which two arrows may both have - the middle of A -> B -> C, or one with an arrow up and an arrow down from it: in bonds. */
const FIRST_NEARER_BONDS = 2;
/** How near both structures a "+" between them stands: in bonds (lib/chem/reactionScheme `stepSides`). */
const PLUS_BONDS = 2;
/** How far apart two arrows side by side may lie and have one structure over the other at an end between them, not each its own: in bonds. */
const SIDE_BY_SIDE_BONDS = 2;
/** How far from pointing one way, or straight against each other, two arrows side by side may be. */
const SIDE_BY_SIDE_TURN = Math.sin((10 * Math.PI) / 180);
/** How much farther off an arrow's line than the structure nearest its end another may stand and be in line with it as that one is: in bonds. */
const AS_IN_LINE_BONDS = 0.5;

type Pt = { x: number; y: number };
export type Box = { x0: number; y0: number; x1: number; y1: number };
const boxOf = (model: Pick<Model, "atoms">, ids: readonly number[]): Box => {
  const inside = new Set(ids);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const a of model.atoms)
    if (inside.has(a.id)) {
      xs.push(a.x);
      ys.push(a.y);
    }
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
const gap = (p: Box, q: Box) => Math.hypot(Math.max(0, q.x0 - p.x1, p.x0 - q.x1), Math.max(0, q.y0 - p.y1, p.y0 - q.y1));
/** Whether two structures stand near enough for one to stand on from the other (`SIDE_GAP_BONDS`). */
const beside = (p: Box, q: Box) => {
  const near = SIDE_GAP_BONDS * NOMINAL_BOND_LENGTH;
  return q.x0 - p.x1 < near && p.x0 - q.x1 < near && q.y0 - p.y1 < near && p.y0 - q.y1 < near && gap(p, q) < near;
};
const pointGap = (b: Box, p: Pt) => Math.hypot(Math.max(0, b.x0 - p.x, p.x - b.x1), Math.max(0, b.y0 - p.y, p.y - b.y1));
const middleOf = (b: Box): Pt => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });

/** How far a box is from the straight line between `p` and `q`: 0 where the line crosses it. */
export function boxFromLine(b: Box, p: Pt, q: Pt): number {
  // (Liang-Barsky: the part of the line inside the box, where there is one)
  let t0 = 0;
  let t1 = 1;
  const clip = (d: number, to: number) => {
    if (d === 0) return to >= 0;
    const t = to / d;
    if (d < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    return t0 <= t1;
  };
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  if (clip(-dx, p.x - b.x0) && clip(dx, b.x1 - p.x) && clip(-dy, p.y - b.y0) && clip(dy, b.y1 - p.y)) return 0;
  const len2 = dx * dx + dy * dy;
  const toLine = (r: Pt) => {
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((r.x - p.x) * dx + (r.y - p.y) * dy) / len2)) : 0;
    return Math.hypot(r.x - (p.x + t * dx), r.y - (p.y + t * dy));
  };
  const corners = [
    { x: b.x0, y: b.y0 },
    { x: b.x1, y: b.y0 },
    { x: b.x1, y: b.y1 },
    { x: b.x0, y: b.y1 },
  ];
  return Math.min(pointGap(b, p), pointGap(b, q), ...corners.map(toLine));
}

type SideName = "reactants" | "products";
/** A structure on one side of an arrow: its atoms' ids, and the room it takes. */
type Placed = { ids: number[]; box: Box };

/** How far along an arrow a point is, from its tail: past its point where more than its length. */
const alongOf = (a: Arrow, p: Pt) => {
  const { from } = arrowEnds(a);
  return (p.x - from.x) * Math.cos(a.angle) + (p.y - from.y) * Math.sin(a.angle);
};

/** Whether an arrow is a line with no head: it points nowhere, so nothing is written over it nor starts from it. */
const headless = (a: Arrow) => a.heads === 0 && !a.kind;

/** Whether two sides' structures are one: a salt's ions may be read together on one side and apart on another. */
const sameStructure = (p: Placed | undefined, q: Placed | undefined) => !!p && !!q && p.ids.some((id) => q.ids.includes(id));

/**
 * A page's structures as `reactionRoles` reads them - atoms joined by a bond, a haptic bond's ring with its metal, a bracket's atoms
 * together - each with a drawing of two atoms in its place, at the corners of the room it takes: all that function reads of one. Found
 * once for the page, so that each of many arrows is read against its structures and not its atoms.
 */
function structuresBoxed(model: Model): { boxed: Pick<Model, "atoms" | "bonds">; ids: number[][] } {
  const parent = new Map(model.atoms.map((a) => [a.id, a.id]));
  const find = (id: number): number => {
    let r = id;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(id, r);
    return r;
  };
  const join = (a: number, b: number) => {
    if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b));
  };
  for (const b of model.bonds) for (const other of [b.b, ...(b.endpoints ?? [])]) join(b.a, other);
  const inBracket = new Map<number, number>();
  for (const a of model.atoms)
    for (const g of a.sgroups ?? []) {
      if (inBracket.has(g.id)) join(inBracket.get(g.id)!, a.id);
      else inBracket.set(g.id, a.id);
    }
  const held = new Map<number, { ids: number[]; box: Box }>();
  for (const a of model.atoms) {
    const of = held.get(find(a.id));
    if (!of) held.set(find(a.id), { ids: [a.id], box: { x0: a.x, y0: a.y, x1: a.x, y1: a.y } });
    else {
      of.ids.push(a.id);
      of.box = { x0: Math.min(of.box.x0, a.x), y0: Math.min(of.box.y0, a.y), x1: Math.max(of.box.x1, a.x), y1: Math.max(of.box.y1, a.y) };
    }
  }
  const all = [...held.values()];
  return {
    ids: all.map((s) => s.ids),
    boxed: {
      atoms: all.flatMap(({ box: b }, i) => [
        { id: 2 * i, x: b.x0, y: b.y0, r: 0, el: "C" },
        { id: 2 * i + 1, x: b.x1, y: b.y1, r: 0, el: "C" },
      ]),
      bonds: all.map((_, i) => ({ id: i, a: 2 * i, b: 2 * i + 1, order: 1 as const })),
    },
  };
}

/** Whether arrow `b` stands between two places: one before its tail, the other past its point, and its middle between them. */
function standsBetween(b: Arrow, p: Box, q: Box): boolean {
  const by = BETWEEN_BONDS * NOMINAL_BOND_LENGTH;
  if (!(b.x > Math.min(p.x0, q.x0) - by && b.x < Math.max(p.x1, q.x1) + by && b.y > Math.min(p.y0, q.y0) - by && b.y < Math.max(p.y1, q.y1) + by)) return false;
  const near = NOMINAL_BOND_LENGTH / 100;
  const [i, j] = [alongOf(b, middleOf(p)), alongOf(b, middleOf(q))];
  return Math.min(i, j) < near && Math.max(i, j) > b.length - near;
}

/** Whether a "+" stands between two structures: on the line from the middle of one to the other's, near both. */
function plusJoins(p: Box, q: Box, pluses: readonly Plus[]): boolean {
  const [c, d] = [middleOf(p), middleOf(q)];
  const [dx, dy] = [d.x - c.x, d.y - c.y];
  const len2 = dx * dx + dy * dy;
  if (!(len2 > 0)) return false;
  return pluses.some((s) => {
    const t = ((s.x - c.x) * dx + (s.y - c.y) * dy) / len2;
    const off = Math.abs((s.x - c.x) * dy - (s.y - c.y) * dx) / Math.sqrt(len2);
    const near = PLUS_BONDS * NOMINAL_BOND_LENGTH;
    return t > 0 && t < 1 && off < NOMINAL_BOND_LENGTH && pointGap(p, s) < near && pointGap(q, s) < near;
  });
}

/**
 * A page's arrows read for the structures on either side of each (`reactionOf`), what one is read from kept for the next: an arrow's
 * sides are read beside the other arrows', so a page of many arrows is read once.
 */
class ArrowSides {
  private readonly roles = new Map<Arrow, Record<SideName, Placed[]>>();
  private readonly whole = new Map<Arrow, Record<SideName, Placed[]>>();
  private readonly open = new Map<Arrow, Record<SideName, Set<number>>>();
  private readonly taken = new Map<Arrow, Record<SideName, Placed[]>>();
  private readonly rest = new Map<Arrow, Arrow[]>();
  private readonly nearest = new Map<Arrow, Record<SideName, { s: Placed; off: number }[]>>();
  private readonly leads = new Map<Arrow, Partial<Record<SideName, Placed>>>();
  private structures: ReturnType<typeof structuresBoxed> | null = null;

  constructor(
    private readonly model: Model,
    readonly arrows: readonly Arrow[],
    readonly pluses: readonly Plus[],
  ) {}

  /** What an arrow's reaction is: its reactants and its products, each structure's atoms, and those it leaves as near another arrow. */
  of(arrow: Arrow): ArrowReaction {
    const { reactants, products } = this.sides(arrow);
    const ids = (side: Placed[]) => side.map((s) => s.ids);
    return { reactants: ids(reactants), products: ids(products), left: ids(this.left(arrow)) };
  }

  private others(arrow: Arrow): Arrow[] {
    let held = this.rest.get(arrow);
    if (!held) this.rest.set(arrow, (held = this.arrows.filter((b) => b.id !== arrow.id)));
    return held;
  }

  private standing(arrow: Arrow, side: SideName): Placed[] {
    let held = this.roles.get(arrow);
    if (!held) {
      this.structures ??= structuresBoxed(this.model);
      const { boxed, ids } = this.structures;
      const roles = reactionRoles(boxed, arrow, this.pluses, NOMINAL_BOND_LENGTH);
      const placed = (pieces: number[][]) => pieces.map((corners) => ({ ids: corners.flatMap((c) => (c % 2 ? [] : ids[c / 2])), box: boxOf(boxed, corners) }));
      held = { reactants: placed(roles.reactants), products: placed(roles.products) };
      this.roles.set(arrow, held);
    }
    return held[side];
  }

  /** A side's structures by how far each is from that end of the arrow, the nearest first. */
  private byDistance(arrow: Arrow, side: SideName): { s: Placed; off: number }[] {
    let held = this.nearest.get(arrow);
    if (!held) {
      const { from, to } = arrowEnds(arrow);
      const sorted = (name: SideName, end: Pt) => this.standing(arrow, name).map((s) => ({ s, off: pointGap(s.box, end) })).sort((p, q) => p.off - q.off);
      held = { reactants: sorted("reactants", from), products: sorted("products", to) };
      this.nearest.set(arrow, held);
    }
    return held[side];
  }

  /** How far a structure is from the line an arrow points along, on from its tail or its point. */
  private fromLine(arrow: Arrow, side: SideName, box: Box): number {
    const { from, to } = arrowEnds(arrow);
    const end = side === "reactants" ? from : to;
    const on = (side === "reactants" ? -1 : 1) * 1e4 * NOMINAL_BOND_LENGTH;
    return boxFromLine(box, end, { x: end.x + on * Math.cos(arrow.angle), y: end.y + on * Math.sin(arrow.angle) });
  }

  /** Whether a structure is a reagent of another arrow than `arrow`: written over or under it, and no nearer the line of this one. */
  private overAnother(arrow: Arrow, side: SideName, s: Placed): boolean {
    return this.others(arrow).some((b) => {
      // (farther from its middle than any of it reaches: not over it)
      if (headless(b) || pointGap(s.box, b) > (b.corners?.length ? Infinity : b.length / 2 + REAGENT_BONDS * NOMINAL_BOND_LENGTH)) return false;
      const along = alongOf(b, middleOf(s.box));
      if (along < 0 || along > b.length) return false;
      const points = arrowPoints(b);
      const off = Math.min(...points.slice(1).map((q, i) => boxFromLine(s.box, points[i], q)));
      return off < REAGENT_BONDS * NOMINAL_BOND_LENGTH && off <= this.fromLine(arrow, side, s.box);
    });
  }

  /**
   * The structures of one side: the nearest to that end of the arrow, then those standing on from it one after another, with no other
   * arrow between - the nearest first in what is given. One that `elsewhere` says is another arrow's (told the nearest, or null of the
   * nearest itself) is taken only where a "+" joins it; one `never` says is, not at all.
   */
  private grown(arrow: Arrow, side: SideName, elsewhere: (s: Placed, first: Placed | null) => boolean, never: (s: Placed) => boolean): Placed[] {
    const { from, to } = arrowEnds(arrow);
    const end = side === "reactants" ? from : to;
    const at: Box = { x0: end.x, y0: end.y, x1: end.x, y1: end.y };
    const others = this.others(arrow);
    const apart = (p: Box, q: Box) => others.some((b) => standsBetween(b, p, q));
    const left = this.byDistance(arrow, side);
    const first = left.find(({ s, off }) => off < NEAR_BONDS * NOMINAL_BOND_LENGTH && !apart(at, s.box) && !elsewhere(s, null))?.s;
    if (!first) return [];
    const taken = [first];
    // (each structure asked about once, however many it stands beside: a page's rows may all stand on from one another)
    const open = new Map(left.filter(({ s }) => s !== first).map(({ s }) => [s, null as boolean | null]));
    for (const t of taken) {
      for (const [s, free] of open) {
        if (!beside(t.box, s.box) || apart(t.box, s.box)) continue;
        if (free === null) {
          if (apart(at, s.box) || never(s)) {
            open.delete(s);
            continue;
          }
          open.set(s, !elsewhere(s, first));
        }
        if (!open.get(s) && !plusJoins(t.box, s.box, this.pluses)) continue;
        open.delete(s);
        taken.push(s);
      }
    }
    return taken;
  }

  /** What an arrow would take with no other arrow to want it: all that stands on from each end of it, but for another arrow's reagents. */
  private all(arrow: Arrow): Record<SideName, Placed[]> {
    let held = this.whole.get(arrow);
    if (!held) {
      const side = (name: SideName) => this.grown(arrow, name, (s) => this.overAnother(arrow, name, s), () => false);
      held = { reactants: side("reactants"), products: side("products") };
      this.whole.set(arrow, held);
    }
    return held;
  }

  /**
   * Whether a structure past an arrow's point is the next step's alone: it stands between that point and the tail of the next arrow,
   * which starts from it and stands in its row. (The structure nearest the point is the arrow's product whatever starts from it:
   * `grown`.)
   */
  private startsNext(arrow: Arrow, s: Placed): boolean {
    return this.others(arrow).some((b) => {
      if (reactionMeant(b) !== true && b.kind !== "noReaction") return false;
      const tail = alongOf(arrow, arrowEnds(b).from);
      const far = Math.max(...[s.box.x0, s.box.x1].flatMap((x) => [s.box.y0, s.box.y1].map((y) => alongOf(arrow, { x, y }))));
      if (!(tail > arrow.length && far < tail + NOMINAL_BOND_LENGTH / 2)) return false;
      if (this.fromLine(b, "reactants", s.box) > this.fromLine(arrow, "products", s.box) + NEARER_BONDS * NOMINAL_BOND_LENGTH) return false;
      return this.all(b).reactants.some((r) => r.ids.includes(s.ids[0]));
    });
  }

  /** The atoms an arrow could take on either side, the next step's own aside: what it wants, that another may want too. */
  private wanted(arrow: Arrow): Record<SideName, Set<number>> {
    let held = this.open.get(arrow);
    if (!held) {
      const products = this.grown(arrow, "products", (s) => this.overAnother(arrow, "products", s), (s) => this.startsNext(arrow, s));
      const atoms = (side: Placed[]) => new Set(side.flatMap((s) => s.ids));
      held = { reactants: atoms(this.all(arrow).reactants), products: atoms(products) };
      this.open.set(arrow, held);
    }
    return held;
  }

  /**
   * Whether two arrows stand between the same structures - one reaction under two sets of conditions, one that goes and one crossed out,
   * an equilibrium drawn as two arrows - and so are not two rows: side by side, one way or against each other, with one structure
   * nearest both at each end; or, close together, at one end - at the other, one structure stands over another, nearer an arrow each.
   */
  private sideBySide(a: Arrow, b: Arrow): boolean {
    if (Math.abs(Math.sin(a.angle - b.angle)) > SIDE_BY_SIDE_TURN) return false;
    const [p, q] = [this.all(a), this.all(b)];
    const oneWay = Math.cos(a.angle - b.angle) > 0;
    const atTail = sameStructure(p.reactants[0], (oneWay ? q.reactants : q.products)[0]);
    const atPoint = sameStructure(p.products[0], (oneWay ? q.products : q.reactants)[0]);
    if (atTail && atPoint) return true;
    const off = Math.abs((b.x - a.x) * Math.sin(a.angle) - (b.y - a.y) * Math.cos(a.angle));
    const on = Math.abs((b.x - a.x) * Math.cos(a.angle) + (b.y - a.y) * Math.sin(a.angle));
    return (atTail || atPoint) && off <= SIDE_BY_SIDE_BONDS * NOMINAL_BOND_LENGTH * 1.01 && on < (a.length + b.length) / 2;
  }

  /**
   * How a structure stands between this arrow and the others that want it: this one's (`own`: none nearer, or as near); another's,
   * nearer that one's line; or `either`, as near the one as the other. No question, and this one's:
   * - of an arrow side by side with this one, between the same structures (`sideBySide`);
   * - beside the `lead`, the structure nearest this arrow's end, where that is nearest the other's too, on the same side: what stands
   *   with it starts both (two arrows out of A + B), or comes of both;
   * - in line with this arrow, or as near its line as the lead, and on the other's other side: what one step makes the next starts from.
   * The nearest itself (no `lead` yet) is another's only where well nearer its line, on the same side.
   */
  private whose(arrow: Arrow, side: SideName, s: Placed, lead: Placed | null): "own" | "another's" | "either" {
    const own = this.fromLine(arrow, side, s.box);
    const inLine = !lead || own <= Math.max(NEARER_BONDS * NOMINAL_BOND_LENGTH, this.fromLine(arrow, side, lead.box) + AS_IN_LINE_BONDS * NOMINAL_BOND_LENGTH);
    let nearest = Infinity;
    for (const b of this.others(arrow)) {
      if (headless(b)) continue;
      for (const name of ["reactants", "products"] as const) {
        if (name !== side && inLine) continue;
        // (one whose line is farther off changes nothing, and what it wants is not asked: on a page of many rows, most of them)
        const off = this.fromLine(b, name, s.box);
        if (off > own + NEARER_BONDS * NOMINAL_BOND_LENGTH || off >= nearest || !this.wanted(b)[name].has(s.ids[0])) continue;
        if ((lead && name === side && sameStructure(this.all(b)[name][0], lead)) || this.sideBySide(arrow, b)) continue;
        nearest = off;
      }
    }
    const nearer = (own - nearest) / NOMINAL_BOND_LENGTH;
    if (!lead) return nearer > FIRST_NEARER_BONDS ? "another's" : "own";
    return nearer > NEARER_BONDS ? "another's" : nearer >= -NEARER_BONDS ? "either" : "own";
  }

  private sides(arrow: Arrow): Record<SideName, Placed[]> {
    let held = this.taken.get(arrow);
    if (!held) {
      const side = (name: SideName) => {
        const taken = this.grown(
          arrow,
          name,
          (s, lead) => this.overAnother(arrow, name, s) || this.whose(arrow, name, s, lead) !== "own",
          (s) => name === "products" && this.startsNext(arrow, s),
        );
        this.leads.set(arrow, { ...this.leads.get(arrow), [name]: taken[0] });
        // (in the order they are drawn along the arrow, as reactionRoles gives them)
        return this.standing(arrow, name).filter((s) => taken.includes(s));
      };
      held = { reactants: side("reactants"), products: side("products") };
      this.taken.set(arrow, held);
    }
    return held;
  }

  /** The structures an arrow leaves because another stands as near them, that no arrow has: the drawing does not say whose they are. */
  private left(arrow: Arrow): Placed[] {
    return (["reactants", "products"] as const).flatMap((name) => {
      if (!this.sides(arrow)[name].length) return [];
      return this.standing(arrow, name).filter(
        (s) =>
          this.wanted(arrow)[name].has(s.ids[0]) &&
          this.whose(arrow, name, s, this.leads.get(arrow)![name]!) === "either" &&
          !this.arrows.some((b) => Object.values(this.sides(b)).some((side) => side.some((t) => t.ids.includes(s.ids[0])))),
      );
    });
  }
}

/** What an arrow's reaction is: its reactants and its products, each structure by its atoms' ids; and the structures `left` out of it that stand as near another arrow and are no arrow's. */
export type ArrowReaction = { reactants: number[][]; products: number[][]; left: number[][] };

/** The page's arrows as last read, by its drawing. */
const sidesRead = new WeakMap<Model, ArrowSides>();

/**
 * The structures an arrow's reaction is, read beside the page's other arrows (`arrows`): its reactants, the structure nearest its tail
 * and those standing on from it one after another away from the arrow (a "+" between them); its products, likewise from its point.
 * By atom id, each structure's atoms; empty sides where nothing stands near. Not of it:
 * - reagents written over or under it - or over or under another arrow;
 * - a structure beyond another arrow: in A -> B -> C, the first arrow's product is B alone, however near C stands;
 * - of what stands between its point and the next arrow's tail, all but the structure nearest its point: in A -> B + R -> C, R is the
 *   second arrow's, which has B and R for its reactants;
 * - a structure nearer another arrow's line - another row of the scheme - unless a "+" joins it to one of this arrow's;
 * - one as near another arrow's line as this one's, with no "+" to say whose it is: no arrow's, and given as `left`, to be said.
 */
export function reactionOf(model: Model, arrow: Arrow, pluses: readonly Plus[], arrows: readonly Arrow[]): ArrowReaction {
  let read = sidesRead.get(model);
  if (!read || read.arrows !== arrows || read.pluses !== pluses) {
    read = new ArrowSides(model, arrows, pluses);
    sidesRead.set(model, read);
  }
  return read.of(arrow);
}

/**
 * What is said once an arrow's map is made, or null: the structures `left` out of its reaction (`reactionOf`), as near another arrow and
 * so no arrow's; and a map that is partial.
 */
export function mapMadeSaid(complete: boolean, left: number): string | null {
  const said = [
    ...(left ? [`${left === 1 ? "1 structure stands" : `${left} structures stand`} as near another arrow as this one, so ${left === 1 ? "it was" : "they were"} left out of the reaction. To take one in, draw a plus sign between it and the structure beside it.`] : []),
    ...(complete ? [] : ["Not every atom of the reaction has its counterpart on the other side: the map is partial, the atoms that pair numbered and the rest named in the arrow's menu."]),
  ];
  return said.length ? said.join(" ") : null;
}

/**
 * Whether an arrow's menu has its atom map: where it means a reaction
 * (`reactionMeant`) and has one drawn on either side; or where it holds a
 * map made before it came to mean none - said so, to be taken off.
 */
export function mapOffered(arrow: Pick<Arrow, "atomMap"> & Partial<Pick<Arrow, "kind" | "heads">>, sides: { reactants: readonly unknown[]; products: readonly unknown[] }): boolean {
  if (reactionMeant(arrow) !== true) return !!arrow.atomMap;
  return sides.reactants.length > 0 && sides.products.length > 0;
}

/**
 * The arrow whose reaction a selection holds whole, the structure right-clicked (`at`, its atoms) one of its reactants or products:
 * a drawn reaction selected is mapped as its arrow maps it - its reactants together onto its products together - never each of its
 * structures onto the one right-clicked (*Between structures on the page*). Reagents over or under the arrow, and whatever else is
 * selected, are not of it. None where no arrow's reaction is selected whole, or where two arrows' are (a scheme of two steps, its
 * middle structure right-clicked): which one is meant, the drawing does not say.
 */
export function reactionSelected(model: Model, arrows: readonly Arrow[], pluses: readonly Plus[], at: ReadonlySet<number>, selected: ReadonlySet<number>): number | null {
  const whole = arrows.filter((arrow) => {
    if (reactionMeant(arrow) !== true) return false;
    const { reactants, products } = reactionOf(model, arrow, pluses, arrows);
    if (!reactants.length || !products.length) return false;
    const pieces = [...reactants, ...products];
    return pieces.some((ids) => ids.some((id) => at.has(id))) && pieces.every((ids) => ids.some((id) => selected.has(id)));
  });
  return whole.length === 1 ? whole[0].id : null;
}

/** Why no atom map is made of an arrow, in a sentence - or null where it means a reaction. */
export function noMapSaid(arrow: Partial<Pick<Arrow, "kind" | "heads">>): string | null {
  const meant = reactionMeant(arrow);
  return meant === true ? null : `No atom map for this arrow: ${meant.why}.`;
}

/** A structure in 3D for mapping, and the drawn atom each of its atoms is (none for a hydrogen made for it). */
export type Side3D = { molecule: Molecule; drawnFrom: (number | null)[] };

/**
 * A molecule in 3D on the page as a side is mapped from it: as it stands in the frame shown, its atoms without the numbers maps put on
 * them - the mapper is asked the same whatever other maps hold it (docs/ATOM-MAPPING.md, *Along a scheme*: each step mapped for itself).
 */
export function sideOfMolecule(made: Pick<Molecule3D, "atoms" | "bonds" | "frames" | "drawnFrom">, frame: number): Side3D {
  const xyz = frame > 0 && made.frames?.[frame - 1] ? made.frames[frame - 1] : null;
  return {
    molecule: {
      atoms: made.atoms.map(({ map: _map, ...a }, i) => (xyz ? { ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] } : a)),
      bonds: made.bonds,
    },
    drawnFrom: made.drawnFrom!,
  };
}

/**
 * What an arrow keeps of a mapped reaction: each side in 3D as one
 * structure, its atoms' drawn atoms, and the complete maps, best first - or,
 * where none is complete, the partial ones (`complete` false: each product
 * atom with none -1), which show the atoms that pair and name the rest. Of
 * maps that pair the heavy atoms alike, only the
 * first is kept: they show the same numbers, and its hydrogens are those
 * ACCeL ranked first.
 */
export function keptMap(model: Model, result: ReactionMap, reactants: readonly Side3D[], products: readonly Side3D[]): ArrowAtomMap {
  const drawn = (sides: readonly Side3D[]) => sides.flatMap((s) => s.drawnFrom);
  const reactantFrom = drawn(reactants);
  const productFrom = drawn(products);
  const ids = [...reactantFrom, ...productFrom].filter((id): id is number => id != null);
  // (maps that pair the heavy atoms alike - its numbers - differ only in which of an atom's like hydrogens is which:
  //  of those, the first in ACCeL's order stands, so that "Other map" steps through what the numbers show)
  const heavy = (m: readonly number[]) => m.flatMap((r, j) => (result.product.atoms[j].el === "H" ? [] : [`${j}:${r}`])).join(",");
  const seen = new Set<string>();
  const anyComplete = result.complete.some(Boolean);
  const maps = result.maps
    .filter((m, i) => {
      if (anyComplete && !result.complete[i]) return false;
      const k = heavy(m);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAPS_KEPT);
  const plain = (m: Molecule): Omit<ArrowAtomMap["reactant"], "drawnFrom"> => ({
    atoms: m.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) })),
    bonds: m.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order })),
  });
  return {
    drawnAs: signatureOf(model, ids),
    reactant: { ...plain(result.reactant), drawnFrom: reactantFrom },
    product: { ...plain(result.product), drawnFrom: productFrom },
    maps,
    complete: anyComplete && maps.length > 0,
    chosen: 0,
    shown: true,
  };
}

/**
 * How an arrow's map stands to the drawing: none made; made of an arrow
 * that no longer means a reaction (`refused`: kept, never shown); made of a drawing
 * changed since; partial - made with atoms that do not all map, shown, and
 * not used where one to one is needed; or ready to show and use.
 */
export function mapStanding(arrow: Pick<Arrow, "atomMap"> & Partial<Pick<Arrow, "kind" | "heads">>, model: Model): "none" | "refused" | "changed" | "incomplete" | "ready" {
  const m = arrow.atomMap;
  if (!m) return "none";
  // (made of an arrow that has since come to mean no reaction - crossed out, retrosynthetic, headless, two-headed: kept, said, never shown)
  if (reactionMeant(arrow) !== true) return "refused";
  const ids = [...m.reactant.drawnFrom, ...m.product.drawnFrom].filter((id): id is number => id != null);
  if (signatureOf(model, ids) !== m.drawnAs) return "changed";
  return m.complete ? "ready" : "incomplete";
}

/** Why a map cannot be written in 3D as a reaction - partial, or of the drawing before an edit, or none - or null where it can. */
export function exportRefusal(map: ArrowAtomMap | undefined, model: Model, arrow: Partial<Pick<Arrow, "kind" | "heads">> = {}): string | null {
  const standing = map ? mapStanding({ atomMap: map, ...arrow }, model) : "none";
  // (the map of an arrow that no longer means a reaction: not written, whatever it was made as)
  if (standing === "refused") {
    const meant = reactionMeant(arrow, "export");
    return `No 3D reaction for this arrow: ${meant === true ? "it means no reaction" : meant.why}.`;
  }
  if (standing === "incomplete") return "Every atom must be mapped to write the reaction in 3D, and this map is partial.";
  return standing === "ready" ? null : "The reaction has no atom map of it as it is drawn.";
}

/**
 * The map to write in 3D for an arrow or a map between structures, or why
 * there is none: `exportRefusal` of that arrow's own kind and heads, so the
 * route that writes the file refuses as the drawing says.
 */
export function exportOf(state: Pick<EditorState, "arrows" | "structureMaps" | "model">, of: { arrow: number } | { structureMap: number }): { map: ArrowAtomMap } | { refused: string } {
  const arrow = "arrow" in of ? state.arrows.find((a) => a.id === of.arrow) : undefined;
  const map = "arrow" in of ? arrow?.atomMap : state.structureMaps.find((m) => m.id === of.structureMap)?.map;
  const refused = exportRefusal(map, state.model, arrow ?? {});
  return refused || !map ? { refused: refused ?? "The reaction has no atom map of it as it is drawn." } : { map };
}

/** Whether a map's standing has it show on the drawing: ready, or partial. */
export const mapShows = (standing: ReturnType<typeof mapStanding>) => standing === "ready" || standing === "incomplete";

/**
 * Whether a map pairs product atom `j` with reactant atom `r`: an atom of its own element. A partial map may set an atom against one
 * of another element - an iodine against a carbon - and that is no pair: the atom is not mapped, and shows no number.
 */
const pairs = (map: ArrowAtomMap, r: number, j: number) => r >= 0 && map.reactant.atoms[r]?.el === map.product.atoms[j]?.el;

/** Which reactant atoms a map pairs with a product atom. */
function pairedOf(map: ArrowAtomMap, mapping: readonly number[]): Set<number> {
  return new Set(map.complete ? map.reactant.atoms.map((_, i) => i) : mapping.filter((r, j) => pairs(map, r, j)));
}

/** Atoms by their elements, each counted, in Hill's order ("C, 2 H, O"): with carbon, C, H, then the rest alphabetically; without, all alphabetically. */
function elementsSaid(els: readonly string[]): string {
  const n = new Map<string, number>();
  for (const el of els) n.set(el, (n.get(el) ?? 0) + 1);
  const rank = (el: string) => (n.has("C") ? (el === "C" ? "0" : el === "H" ? "1" : `2${el}`) : el);
  return [...n].sort(([p], [q]) => (rank(p) < rank(q) ? -1 : 1)).map(([el, k]) => (k > 1 ? `${k} ${el}` : el)).join(", ");
}

/**
 * The atoms a partial map does not pair, by element and side - each heavy
 * atom by its element, each counted, in Hill's order ("C, 2 H, O") - in words, of
 * `sides` ("the reactants" and "the products"; "Before" and "After"): none,
 * for a complete map.
 */
export function unpairedSaid(map: ArrowAtomMap, sides: readonly [string, string]): string | null {
  const mapping = map.maps[map.chosen] ?? map.maps[0];
  if (map.complete || !mapping) return null;
  const paired = pairedOf(map, mapping);
  const before = map.reactant.atoms.flatMap((a, i) => (paired.has(i) ? [] : [a.el]));
  const after = map.product.atoms.flatMap((a, j) => (pairs(map, mapping[j], j) ? [] : [a.el]));
  const said = [before.length ? `${elementsSaid(before)} of ${sides[0]}` : null, after.length ? `${elementsSaid(after)} of ${sides[1]}` : null].filter(Boolean);
  return said.length ? `Not mapped: ${said.join("; ")}` : null;
}

/**
 * What a ready map shows on the drawing: each heavy atom's number - its
 * scheme's (chem/schemeNumbers), `numbers`; as a scheme of its own where none
 * is given - and each bond's reacting centre, CTfile Formats' code: 4 for one
 * made or broken, 8 for one whose order changes.
 */
export function mapMarks(
  map: ArrowAtomMap,
  model: Pick<Model, "bonds">,
  numbers: { before: readonly number[]; after: readonly number[] } = aloneNumbers(map),
): { numbers: Map<number, number>; centres: Map<number, number> } {
  const out = new Map<number, number>();
  const mapping = map.maps[map.chosen] ?? map.maps[0];
  const centres = new Map<number, number>();
  if (!mapping) return { numbers: out, centres };
  // (a partial map: only the atoms it pairs numbered, and no bond's change told - which bonds change is the whole map's to say)
  const paired = pairedOf(map, mapping);
  map.reactant.atoms.forEach((a, i) => {
    const id = map.reactant.drawnFrom[i];
    if (a.el === "H" || id == null || !paired.has(i) || !numbers.before[i]) return;
    out.set(id, numbers.before[i]);
  });
  mapping.forEach((r, j) => {
    const id = map.product.drawnFrom[j];
    if (id == null || !pairs(map, r, j) || map.product.atoms[j].el === "H" || !numbers.after[j]) return;
    out.set(id, numbers.after[j]);
  });
  if (!map.complete) return { numbers: out, centres };
  // the bonds' changes, in the reactants' numbering, back to the drawn bonds
  const changes = bondChanges(map.reactant as Molecule, map.product as Molecule, mapping);
  const productOf = new Array<number>(map.reactant.atoms.length).fill(-1);
  mapping.forEach((r, j) => (productOf[r] = j));
  const bondOf = (p: number | null, q: number | null) =>
    p == null || q == null ? undefined : model.bonds.find((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p));
  const onReactant = (a1: number, a2: number) => bondOf(map.reactant.drawnFrom[a1], map.reactant.drawnFrom[a2]);
  const onProduct = (a1: number, a2: number) => bondOf(map.product.drawnFrom[productOf[a1]] ?? null, map.product.drawnFrom[productOf[a2]] ?? null);
  for (const c of changes.broken) {
    const b = onReactant(c.a1, c.a2);
    if (b) centres.set(b.id, 4);
  }
  for (const c of changes.formed) {
    const b = onProduct(c.a1, c.a2);
    if (b) centres.set(b.id, 4);
  }
  for (const c of changes.orderChanged) {
    for (const b of [onReactant(c.a1, c.a2), onProduct(c.a1, c.a2)]) if (b) centres.set(b.id, 8);
  }
  return { numbers: out, centres };
}

/**
 * Each of Before's atoms' numbers, by its atom, 0 for none, as a map alone
 * numbers them (chem/schemeNumbers): those renumbered (`numbers`), on a
 * complete map; else its drawn heavy atoms one after another as it holds
 * them - the numbers the drawing shows - then the rest, its hydrogens, after
 * them in the same order. Of a partial map, only those it pairs, each with the
 * number it has in the whole.
 */
export function beforeNumbers(map: ArrowAtomMap): number[] {
  return aloneNumbers(map).before;
}

/**
 * How many heavy atoms a molecule may have for *Renumber atoms* to number it: past it, its numbers are Meno's own ("over the budget"),
 * so that the page never waits on a polymer's numbering.
 */
export const NUMBERING_ATOMS_BUDGET = 150;

/**
 * Each atom's orbit under the molecule's symmetry, as `locants` reads them - of its heavy atoms, worked out on the molecule with its
 * hydrogens as counts: the same orbits, without the search through every hydrogen's place (seconds for a long chain). Each hydrogen its own.
 */
export function heavyOrbits(input: { atoms: readonly { el: string; charge?: number }[]; bonds: readonly { a: number; b: number; order: number }[] }): number[] {
  const heavy = input.atoms.map((_, i) => i).filter((i) => input.atoms[i].el !== "H");
  const at = new Map(heavy.map((i, k) => [i, k]));
  const hs = heavy.map(() => 0);
  const bonds: { a: number; b: number; order: number }[] = [];
  for (const b of input.bonds) {
    const p = at.get(b.a);
    const q = at.get(b.b);
    if (p != null && q != null) bonds.push({ a: p, b: q, order: b.order });
    else if (p != null && input.atoms[b.b].el === "H") hs[p]++;
    else if (q != null && input.atoms[b.a].el === "H") hs[q]++;
  }
  const orbit = symmetryOrbits({ atoms: heavy.map((i, k) => ({ el: input.atoms[i].el, ...(input.atoms[i].charge ? { charge: input.atoms[i].charge } : {}), hs: hs[k] })), bonds }).orbit;
  let next = Math.max(-1, ...orbit) + 1;
  return input.atoms.map((_, i) => (at.has(i) ? orbit[at.get(i)!] : next++));
}

/** Each centre's R, S, r or s and each double bond's E or Z, read from where the atoms are in 3D (cip/in3d): P-14.4 (j). */
function descriptorsOf(
  atoms: readonly { el: string; charge?: number; isotope?: number }[],
  bonds: readonly { a1: number; a2: number; order: number }[],
  places: readonly { x: number; y: number; z: number }[],
): { atoms: Map<number, string>; bonds: Map<number, string> } {
  const read = cipIn3d({ atoms, bonds, xyz: places.flatMap((p) => [p.x, p.y, p.z]) });
  return {
    atoms: new Map(Object.entries(read.atoms).map(([k, d]) => [Number(k), d])),
    bonds: new Map(Object.entries(read.bonds).map(([k, d]) => [Number(k), d])),
  };
}

/**
 * Before's heavy atoms in IUPAC's order (foundation part 16a; lib/chem/perception/locants): each molecule's parent numbered as its name
 * numbers it and its groups after it, the molecules one after another in the drawing's order (by the first place any of its atoms has
 * there); and the atoms whose number is Meno's own. The numbers are plain numbers: a parent's locants (4a, 1') are a kind of their
 * own, shown as such (utils/drawnNumbers), never in a map number's place.
 */
export function iupacNumbering(map: ArrowAtomMap, drawnOrder: ReadonlyMap<number, number>): { order: number[]; own: number[] } {
  const atoms = map.reactant.atoms;
  const around: number[][] = atoms.map(() => []);
  for (const b of map.reactant.bonds) {
    around[b.a1].push(b.a2);
    around[b.a2].push(b.a1);
  }
  const place = (i: number) => {
    const id = map.reactant.drawnFrom[i];
    return id != null && drawnOrder.has(id) ? drawnOrder.get(id)! : Infinity;
  };
  // (the molecules: the connected pieces, each by the earliest place of its atoms in the drawing)
  const seen = new Set<number>();
  const pieces: number[][] = [];
  for (let i = 0; i < atoms.length; i++) {
    if (seen.has(i)) continue;
    const piece = [i];
    seen.add(i);
    for (let k = 0; k < piece.length; k++) {
      for (const j of around[piece[k]]) {
        if (seen.has(j)) continue;
        seen.add(j);
        piece.push(j);
      }
    }
    pieces.push(piece.sort((p, q) => p - q));
  }
  const first = (piece: number[]) => Math.min(...piece.map(place));
  pieces.sort((p, q) => (first(p) === first(q) ? p[0] - q[0] : first(p) - first(q)));
  const order: number[] = [];
  const own: number[] = [];
  for (const piece of pieces) {
    // (a molecule too large to number while the page waits: its atoms in the drawing's order, all Meno's own)
    if (piece.filter((i) => atoms[i].el !== "H").length > NUMBERING_ATOMS_BUDGET) {
      const heavyFirst = [...piece].sort((p, q) => Number(atoms[p].el === "H") - Number(atoms[q].el === "H") || place(p) - place(q) || p - q);
      for (const i of heavyFirst) {
        if (atoms[i].el === "H") continue;
        order.push(i);
        own.push(i);
      }
      continue;
    }
    const at = new Map(piece.map((i, k) => [i, k]));
    const pieceBonds = map.reactant.bonds.filter((b) => at.has(b.a1) && at.has(b.a2)).map((b) => ({ a1: at.get(b.a1)!, a2: at.get(b.a2)!, order: b.order }));
    const input = {
      // (isotopes - of a hydrogen too, read on the atom it is on - and the configuration P-14.4 (i) and (j) number by)
      atoms: piece.map((i) => ({ el: atoms[i].el, ...(atoms[i].charge ? { charge: atoms[i].charge } : {}), ...(atoms[i].isotope ? { isotope: atoms[i].isotope } : {}) })),
      bonds: pieceBonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })),
    };
    // (level 2: the principal characteristic group leads - an ester numbered from its acid, a ketone on the chain: perception/locants)
    const r = locants({ ...input, orbits: heavyOrbits(input), descriptors: descriptorsOf(input.atoms, pieceBonds, piece.map((i) => atoms[i])) }, 2);
    r.order.forEach((k) => order.push(piece[k]));
    for (const o of r.own) own.push(piece[o.atom]);
  }
  return { order, own };
}

/**
 * Before's numbers (*Renumber atoms*, docs/ATOM-MAPPING.md): its heavy atoms in IUPAC's order (`iupacNumbering`), then each heavy atom's
 * hydrogens, in its turn; an atom in no molecule numbered after those that are, as it was. The one place the order is chosen.
 */
export function renumbered(map: ArrowAtomMap, drawnOrder: ReadonlyMap<number, number>): number[] {
  return numbersOf(map, iupacNumbering(map, drawnOrder).order);
}

/**
 * What *Renumber atoms* keeps on a map (`iupacNumbering`, worked out once): Before's numbers, and its heavy atoms whose numbers are
 * Meno's own.
 */
export function renumbering(map: ArrowAtomMap, drawnOrder: ReadonlyMap<number, number>): Pick<ArrowAtomMap, "numbers" | "own"> {
  const { order, own } = iupacNumbering(map, drawnOrder);
  const heavyOwn = own.filter((i) => map.reactant.atoms[i].el !== "H").sort((p, q) => p - q);
  return { numbers: numbersOf(map, order), own: heavyOwn };
}

/**
 * What a renumbered map says of its numbering, under *Renumber atoms*: "IUPAC numbering" where a rule decided every number;
 * "IUPAC numbering, except 7, 8 and 12 (Meno's own order)" where it did not - the atoms by the numbers they show - or "except 14
 * atoms" where more than six. None where the map was not renumbered so (Before's numbers are then the drawing's order, or a version's
 * before this, which said nothing of IUPAC's). A map alone; one in a scheme says its scheme's (`numberingWords`).
 */
export function numberingSaid(map: ArrowAtomMap): string | null {
  return numberingWords(schemeNumbers([{ map, at: { x: 0, y: 0 } }]).schemes[0].own);
}

/** What a scheme says of its numbering, from the numbers whose order is Meno's own (chem/schemeNumbers): as `numberingSaid`; none where it was not renumbered. */
export function numberingWords(own: readonly number[] | null): string | null {
  if (!own) return null;
  if (!own.length) return "IUPAC numbering";
  if (own.length > 6) return `IUPAC numbering, except ${own.length} atoms (Meno's own order)`;
  return `IUPAC numbering, except ${listed(own)} (Meno's own order)`;
}

/** Numbers in words: "4", "4 and 6", "4, 5 and 6". */
const listed = (ns: readonly number[]) => (ns.length === 1 ? `${ns[0]}` : `${ns.slice(0, -1).join(", ")} and ${ns[ns.length - 1]}`);

/**
 * What a map that brings a scheme back to a structure numbered already says, where its pairs set heavy atoms of it against other numbers
 * (chem/schemeNumbers `closing`). Where it closes a ring (`ring`), on the ring's start: "Back at the start: 4 and 6 have changed places",
 * or past six atoms "Back at the start: 14 atoms under other numbers". Where it reaches a structure another route numbered: "Reached by
 * another route: 4 and 6 have changed places", past six alike. None where every heavy atom comes back under its own number - a change
 * among hydrogens alone is not said. Nothing is drawn for it.
 */
export function closingSaid(closing: readonly number[], ring: boolean): string | null {
  if (!closing.length) return null;
  const at = ring ? "Back at the start" : "Reached by another route";
  if (closing.length > 6) return `${at}: ${closing.length} atoms under other numbers`;
  return `${at}: ${listed(closing)} ${closing.length === 1 ? "has" : "have"} changed places`;
}

/**
 * The atoms a map pairs that have no number - hydrogens of a structure not tied to its copy in another map of the scheme
 * (chem/schemeNumbers `notNumbered`) - in words, as `unpairedSaid` names atoms: "Not numbered: 3 H of the products". None where every one has.
 */
export function notNumberedSaid(notNumbered: { before: readonly string[]; after: readonly string[] }, sides: readonly [string, string]): string | null {
  const said = [notNumbered.before.length ? `${elementsSaid(notNumbered.before)} of ${sides[0]}` : null, notNumbered.after.length ? `${elementsSaid(notNumbered.after)} of ${sides[1]}` : null].filter(Boolean);
  return said.length ? `Not numbered: ${said.join("; ")}` : null;
}

/** Before's numbers from its heavy atoms in `order`: each heavy atom its place there, then each H after them, by the number of the atom it is on. */
function numbersOf(map: ArrowAtomMap, order: readonly number[]): number[] {
  const atoms = map.reactant.atoms;
  const n = atoms.length;
  const around: number[][] = atoms.map(() => []);
  for (const b of map.reactant.bonds) {
    around[b.a1].push(b.a2);
    around[b.a2].push(b.a1);
  }
  const by = (key: (i: number) => number) => (p: number, q: number) => (key(p) === key(q) ? p - q : key(p) - key(q));
  const heavy = order.filter((i) => atoms[i].el !== "H");
  const number = new Array<number>(n).fill(0);
  heavy.forEach((i, k) => (number[i] = k + 1));
  // (each H after the heavy atoms, by the number of the atom it is on; one on none, or on another H, last)
  const on = (h: number) => around[h].map((x) => number[x]).find((v) => v > 0) ?? Infinity;
  const hydrogens = atoms.map((_, i) => i).filter((i) => atoms[i].el === "H");
  hydrogens.sort(by(on));
  hydrogens.forEach((i, k) => (number[i] = heavy.length + k + 1));
  return number;
}

/**
 * Each atom's line in a file of one step, from 0: in the order of its number, lowest first - an atom without one (a hydrogen not
 * numbered) after them, as it stands - so that a step whose numbers have gaps is still written one atom to a line.
 */
export function linesOf(numbers: readonly number[]): number[] {
  const order = numbers.map((_, i) => i).sort((p, q) => (numbers[p] || Infinity) - (numbers[q] || Infinity) || p - q);
  const out = new Array<number>(numbers.length);
  order.forEach((i, k) => (out[i] = k));
  return out;
}

/** The drawn atoms a kept map is of: those its marks may be on. */
export function mapAtoms(map: ArrowAtomMap): Set<number> {
  return new Set([...map.reactant.drawnFrom, ...map.product.drawnFrom].filter((id): id is number => id != null));
}

/**
 * The reactants and the product in the reactants' numbering, in 3D, as one
 * SD file: two records, the reactants first, every atom of the second where
 * the same atom of the first is - for a calculation that goes from one to
 * the other (a nudged elastic band, QST2, an IRC's ends).
 */
export function mappedPairSdf(map: ArrowAtomMap, title: string, numbers: readonly number[] = aloneNumbers(map).file.before): string {
  const mapping = map.maps[map.chosen] ?? map.maps[0];
  // (each atom written in its number's order, lowest first: the reactants' numbering, as the drawing and 3D show it - a scheme's numbers
  //  have gaps in one step, chem/schemeNumbers)
  const line = linesOf(numbers);
  const at = (i: number) => line[i];
  const reactant = {
    atoms: (() => {
      const out: ParsedAtom[] = new Array(map.reactant.atoms.length);
      map.reactant.atoms.forEach((a, i) => (out[at(i)] = { ...a }));
      return out;
    })(),
    bonds: map.reactant.bonds.map((b) => ({ a1: at(b.a1), a2: at(b.a2), order: b.order })),
  };
  const atoms: ParsedAtom[] = new Array(map.reactant.atoms.length);
  mapping.forEach((r, j) => (atoms[at(r)] = { ...map.product.atoms[j] }));
  const bonds: ParsedBond[] = map.product.bonds.map((b) => ({ a1: at(mapping[b.a1]), a2: at(mapping[b.a2]), order: b.order }));
  const record = (name: string, as: readonly ParsedAtom[], bs: readonly ParsedBond[]) =>
    writeMolfile3d(
      as.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z, ...(a.charge ? { charge: a.charge } : {}) })),
      bs.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order })),
      { title: `${title} ${name}` },
    ) + "$$$$\n";
  return record("reactant", reactant.atoms, reactant.bonds) + record("product", atoms, bonds);
}
