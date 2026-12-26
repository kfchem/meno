import { NOMINAL_BOND_LENGTH } from "./acs";
import { headArrows, headsInOrder, headsOf, reactionsOf, type HeadReaction, type LaidArrow } from "./arrowBranches";
import { onCycle, type Cycle } from "./cycle";
import { alike, goesOn, LIKE, shareOf, stepsOf, together, type HeavyAtoms, type Steps } from "./betweenSteps";
import { arrowEnds, arrowPoints, betweenStructures, inReadingOrder, reactionMeant, reactionRoles, wordsLine, type SchemePlus } from "./reactionScheme";

/**
 * Which structures of a page stand at an arrow's two sides (docs/ATOM-MAPPING.md, *Beside the page's other arrows*): one reading, of where
 * they are drawn and of the atoms in them, for everything that says what a drawn arrow starts from and what it gives - its atom map, the
 * numbers of a scheme's compounds, a reaction's file, the roles of a set's records, a conversation, a step put into a scheme.
 */

type Atom = { id: number; x: number; y: number; el: string; charge?: number; sgroups?: readonly { id: number }[] };
type Bond = { a: number; b: number; endpoints?: readonly number[] };
type Model = { atoms: readonly Atom[]; bonds: readonly Bond[] };
type Arrow = LaidArrow & { id: number };
type Plus = SchemePlus;
/** A catalytic cycle's line. */
type Ring = Pick<Cycle, "x" | "y" | "r">;

/** The heavy atoms of a structure drawn, its labels read as the page reads them. */
export type AtomsCounted = (part: Model) => HeavyAtoms;

/** How far apart two structures on one side of an arrow may stand, room for a "+" between them, and still be one side: in bonds. */
const SIDE_GAP_BONDS = 4;
/** How near the arrow's tail or point the nearest structure must be: in bonds (as an RXN file takes a reaction, chem/reactionFile). */
const NEAR_BONDS = 5;

/** How far to one side of the line between two structures an arrow may lie and still stand between them: in bonds. */
const BETWEEN_BONDS = 1;
/** How near an arrow's own line a structure is its reagent, written over or under it: in bonds (as the reagents of a set's reaction are read). */
const REAGENT_BONDS = 5;
/** How much nearer one arrow's line than another's a structure both could take stands, to be that one's: in bonds. */
export const NEARER_BONDS = 1;
/** The same of the structure nearest an arrow's end, which two arrows may both have - the middle of A -> B -> C, or one with an arrow up and an arrow down from it: in bonds. */
const FIRST_NEARER_BONDS = 2;
/** How near both structures a "+" between them stands: in bonds (lib/chem/reactionScheme `stepSides`). */
const PLUS_BONDS = 2.5;
/** How far from both a "+" midway between two structures may stand - what two arrows gave above and below, that a third takes: in bonds; and how near midway. */
const PLUS_MIDWAY_BONDS = 8;
const MIDWAY_BONDS = 2;
/** How near an arrow's end a "+" on its line stands, to join what the arrow starts from, or gives, above and below it: in bonds. */
const PLUS_AT_END_BONDS = 2;
/** How far from level an arrow that starts a row may be, and how much two arrows of one row may differ in height: in bonds. */
const ROW_BONDS = 0.5;
/** How far apart two arrows side by side may lie and have one structure over the other at an end between them, not each its own: in bonds. */
const SIDE_BY_SIDE_BONDS = 2;
/** How far from pointing one way, or straight against each other, two arrows side by side may be. */
const SIDE_BY_SIDE_TURN = Math.sin((10 * Math.PI) / 180);
/** How far from one line two structures' middles, or their edges towards the arrow, may lie, one over the other, to be drawn as a column: in bonds. */
const COLUMN_BONDS = 1;
/** How far a scheme's next arrow turns from the one before it, where the scheme goes round a corner: more than half a quarter. */
const CORNER_TURN = Math.PI / 4;
/** How near two ions stand to be drawn as one salt: in bonds (as lib/chem/reactionScheme `reactionRoles` takes one). */
const SALT_BONDS = 1;
/** An ion nearer an arrow than this, over or under it, is of its reagent, whatever other arrow's line goes through it. */
const CLOSE_BONDS = 1.5;
/** How near its counter-ion over an arrow an ion past the arrow's end stands, to be drawn beside it: in bonds. */
const BESIDE_BONDS = 3;
/** So many pairs of ions near each other are paired otherwise than by the nearest, where that leaves ions over: a row's, not a page's. */
const PAIRS_TRIED = 24;

type Pt = { x: number; y: number };
export type Box = { x0: number; y0: number; x1: number; y1: number };
const boxAround = (of: readonly Box[]): Box => ({ x0: Math.min(...of.map((b) => b.x0)), y0: Math.min(...of.map((b) => b.y0)), x1: Math.max(...of.map((b) => b.x1)), y1: Math.max(...of.map((b) => b.y1)) });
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
  const toLine = (x: number, y: number) => {
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - p.x) * dx + (y - p.y) * dy) / len2)) : 0;
    return Math.hypot(x - (p.x + t * dx), y - (p.y + t * dy));
  };
  return Math.min(pointGap(b, p), pointGap(b, q), toLine(b.x0, b.y0), toLine(b.x1, b.y0), toLine(b.x1, b.y1), toLine(b.x0, b.y1));
}

type SideName = "reactants" | "products";
const OTHER_SIDE = { reactants: "products", products: "reactants" } as const;
/** Which step a structure between two arrows is of (`ArrowSides.between`): the first, that made it; the next, that starts from it; both; or as the drawing does not say. */
type OfStep = "made" | "starts" | "both" | "either" | "unsaid";
/** What the steps on either side of a structure say of it at an arrow's end (`ArrowSides.says`), the first of these where they say several. */
const SAID = ["not", "either", "unsaid", "own"] as const;
type Said = (typeof SAID)[number];
/** What went into an arrow's step, by its heavy atoms: `unsure`, what the step before may only have left there. */
type WentIn = { from: HeavyAtoms[]; unsure: HeavyAtoms[] };
/** A structure on one side of an arrow: its atoms' ids, which of the page's structures it is (several: a salt's ions), and the room it takes. */
type Placed = { ids: number[]; of: readonly number[]; box: Box };

/** Structures of the page drawn close to one another, a drawing of the room each takes, and how they are read together where all stand on one side of an arrow: found once. */
type Heap = { of: number[]; boxed: Pick<Model, "atoms" | "bonds">; aside?: number[][] };

/** How far along an arrow a point is, from its tail: past its point where more than its length. */
const alongOf = (a: Arrow, p: Pt) => {
  const { from } = arrowEnds(a);
  return (p.x - from.x) * Math.cos(a.angle) + (p.y - from.y) * Math.sin(a.angle);
};

/** How far to the left of an arrow's line a point is: above one that points right. */
const acrossOf = (a: Arrow, p: Pt) => (p.y - a.y) * Math.cos(a.angle) - (p.x - a.x) * Math.sin(a.angle);

/** From where to where along an arrow a box reaches, and its middle. */
const spanOf = (a: Arrow, b: Box): { lo: number; hi: number; middle: number } => {
  const middle = alongOf(a, middleOf(b));
  const half = (Math.abs(Math.cos(a.angle)) * (b.x1 - b.x0) + Math.abs(Math.sin(a.angle)) * (b.y1 - b.y0)) / 2;
  return { lo: middle - half, hi: middle + half, middle };
};

/** Whether an arrow is a line with no head: it points nowhere, so nothing is written over it nor starts from it. */
const headless = (a: Arrow) => a.heads === 0 && !a.kind;

/** Whether two sides' structures are one: a salt's ions may be read together on one side and apart on another. */
const sameStructure = (p: Placed | undefined, q: Placed | undefined) => !!p && !!q && (p === q || p.of.some((i) => q.of.includes(i)));
/** Which of the page's structures these are, and whether one is among them. */
const whichOf = (some: readonly Placed[]): ReadonlySet<number> => new Set(some.flatMap((s) => s.of));
const among = (some: ReadonlySet<number>, s: Placed) => s.of.some((i) => some.has(i));

/**
 * A page's structures as `reactionRoles` reads them - atoms joined by a bond, a haptic bond's ring with its metal, a bracket's atoms
 * together. Found once for the page, so that each of many arrows is read against its structures and not its atoms. `close`: those
 * less than a bond from another, which that function may read as one, by the heaps they make, each with a drawing of two atoms in its
 * place, at the corners of the room it takes: all it reads of one.
 */
function structuresBoxed(model: Model): { all: Placed[]; charges: number[]; close: { which: ReadonlySet<number>; heaps: Heap[] } } {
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
  const held = new Map<number, Pick<Placed, "ids" | "box"> & { charge: number }>();
  for (const a of model.atoms) {
    const of = held.get(find(a.id));
    if (!of) held.set(find(a.id), { ids: [a.id], box: { x0: a.x, y0: a.y, x1: a.x, y1: a.y }, charge: a.charge ?? 0 });
    else {
      of.ids.push(a.id);
      of.charge += a.charge ?? 0;
      of.box = { x0: Math.min(of.box.x0, a.x), y0: Math.min(of.box.y0, a.y), x1: Math.max(of.box.x1, a.x), y1: Math.max(of.box.y1, a.y) };
    }
  }
  const all = [...held.values()];
  const heapOf = new Map<number, number[]>();
  all.forEach(({ box }, i) => {
    for (let j = i + 1; j < all.length; j++) {
      if (gap(box, all[j].box) >= NOMINAL_BOND_LENGTH) continue;
      const [p, q] = [heapOf.get(i) ?? [i], heapOf.get(j) ?? [j]];
      const both = p === q ? p : [...p, ...q];
      for (const k of both) heapOf.set(k, both);
    }
  });
  const boxed = (of: readonly number[]) => ({
    atoms: of.flatMap((i) => {
      const b = all[i].box;
      return [
        { id: 2 * i, x: b.x0, y: b.y0, r: 0, el: "C" },
        { id: 2 * i + 1, x: b.x1, y: b.y1, r: 0, el: "C" },
      ];
    }),
    bonds: of.map((i) => ({ id: i, a: 2 * i, b: 2 * i + 1, order: 1 as const })),
  });
  return {
    all: all.map(({ ids, box }, i) => ({ ids, of: [i], box })),
    charges: all.map((s) => s.charge),
    close: { which: new Set(heapOf.keys()), heaps: [...new Set(heapOf.values())].map((of) => of.sort((i, j) => i - j)).map((of) => ({ of, boxed: boxed(of) })) },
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

/** Whether a "+" stands between two of the `structures`: on the line from the middle of one to the other's, near both or midway between them (`midway`: how far from it, in bonds), and none of the rest nearer it on either side. */
function plusJoins(p: Box, q: Box, pluses: readonly Plus[], structures: readonly { box: Box }[], midway = MIDWAY_BONDS): boolean {
  const [c, d] = [middleOf(p), middleOf(q)];
  const [dx, dy] = [d.x - c.x, d.y - c.y];
  const len2 = dx * dx + dy * dy;
  if (!(len2 > 0)) return false;
  return pluses.some((s) => {
    const t = ((s.x - c.x) * dx + (s.y - c.y) * dy) / len2;
    const off = Math.abs((s.x - c.x) * dy - (s.y - c.y) * dx) / Math.sqrt(len2);
    const [near, far] = [pointGap(p, s), pointGap(q, s)].sort((a, b) => a - b).map((d) => d / NOMINAL_BOND_LENGTH);
    if (!(t > 0 && t < 1 && off < NOMINAL_BOND_LENGTH && (far < PLUS_BONDS || (far < PLUS_MIDWAY_BONDS && far - near <= midway)))) return false;
    return !structures.some(({ box }) => {
      const m = middleOf(box);
      const past = (m.x - s.x) * dx + (m.y - s.y) * dy > 0;
      const far = past ? q : p;
      return pointGap(box, s) < pointGap(far, s) && !(box.x0 >= far.x0 && box.x1 <= far.x1 && box.y0 >= far.y0 && box.y1 <= far.y1);
    });
  });
}

/** A side's structures as they are taken, one after another (`ArrowSides.grown`): `which` of the page's they are; `on`, a step farther, false where none is left. */
type Growing = { taken: Placed[]; which: Set<number>; on: () => boolean };

/**
 * A page's arrows read for the structures on either side of each (`reactionOf`), what one is read from kept for the next: an arrow's
 * sides are read beside the other arrows', so a page of many arrows is read once.
 */
class ArrowSides {
  private readonly roles = new Map<Arrow, Record<SideName, Placed[]>>();
  private readonly whole = { reactants: new Map<Arrow, Growing>(), products: new Map<Arrow, Growing>() };
  private readonly row = new Map<Arrow, Record<SideName, Placed[]>>();
  private readonly taken = new Map<Arrow, Record<SideName, Placed[]>>();
  private readonly rest = new Map<Arrow, Arrow[]>();
  private readonly on = new Map<Arrow, Arrow[]>();
  private readonly steps = { alone: new Map<Arrow, Map<Arrow, Map<number, OfStep>>>(), told: new Map<Arrow, Map<Arrow, Map<number, OfStep>>>() };
  private readonly lines = new Map<Box, { b: Arrow; name: SideName; off: number }[]>();
  private readonly offs = { reactants: new Map<Arrow, { end: Pt; on: Pt; by: Map<Box, number> }>(), products: new Map<Arrow, { end: Pt; on: Pt; by: Map<Box, number> }>() };
  private readonly overs = new Map<Box, { b: Arrow; off: number }[]>();
  private readonly merged = new Map<string, Placed>();
  /** Of what is told `either` (`between`), what the atoms say the next step starts from: a "+" beside the product would not make it this one's. */
  private readonly looksNext = new Map<Arrow, Set<number>>();
  /** The structure an arrow's product is read as in place of the nearest its point (`between`). */
  private readonly onward = new Map<Arrow, Placed>();
  private readonly nearest = new Map<Arrow, Record<SideName, { s: Placed; off: number }[]>>();
  private readonly leads = new Map<Arrow, Partial<Record<SideName, Placed>>>();
  private readonly atoms = new Map<Placed, HeavyAtoms>();
  private readonly sets = new Map<readonly Placed[], ReadonlySet<number>>();
  private readonly cut = new Map<Box, Map<Box, Arrow[]>>();
  private readonly neighbours = new Map<Placed, number[]>();
  private readonly joinedFar = new Map<Placed, number[]>();
  private readonly before = new Map<Arrow, Arrow[]>();
  private readonly turned = new Map<Arrow, Arrow[]>();
  private readonly said = new Map<Arrow, Partial<Record<SideName, ReadonlyMap<number, Said>>>>();
  /** Of what the steps say is an arrow's own at one end (`says`), what is told of it for certain (`between`): `both`, what goes on from the one step to the other; or this one's alone. */
  private readonly sure = new Map<Arrow, Partial<Record<SideName, ReadonlyMap<number, OfStep>>>>();
  private readonly onIt = new Map<Arrow, HeavyAtoms[]>();
  private readonly into = new Map<Arrow, { alone?: WentIn; told?: WentIn }>();
  private givers: Map<number, Arrow[]> | null = null;
  private strays: Map<Box, Arrow> | null = null;
  /** Whether two ions may be of one salt, by the arrows they are written over and the rows they stand in (`strayIons`); null where any may. */
  private ofOneSalt: ((s: Placed, t: Placed) => boolean) | null = null;
  private structures: ReturnType<typeof structuresBoxed> | null = null;
  private byId: ReturnType<ArrowSides["drawn"]> | null = null;

  constructor(
    private readonly model: Model,
    readonly arrows: readonly Arrow[],
    readonly pluses: readonly Plus[],
    private readonly counted: AtomsCounted,
    readonly cycles: readonly Ring[] = [],
  ) {}

  /** What an arrow's reaction is: its reactants and its products, each structure's atoms, and those it leaves as the drawing does not say whose they are. */
  of(arrow: Arrow): ArrowReaction {
    const { reactants: standing, products } = this.sides(arrow);
    const above = this.fromAbove(arrow);
    const reactants = above ? [above] : standing;
    const { left, either } = this.unsaid(arrow);
    // (its own, that the step before may have made: said there, `either`)
    const before = this.previous(arrow);
    const doubted = reactants.filter((s) => before.some((p) => this.between(p, arrow).get(s.ids[0]) === "either"));
    const ids = (side: Placed[]) => side.map((s) => s.ids);
    // (a salt's ions, and an amine drawn by its HCl, are one: drawn anew together)
    const salts: Placed[][] = [];
    const asOne = (of: Placed[], t: Placed) => of.some((s) => gap(s.box, t.box) < SALT_BONDS * NOMINAL_BOND_LENGTH && !plusJoins(s.box, t.box, this.pluses, this.page().all));
    for (const of of this.salted(arrow, either)) {
      const by = salts.find((other) => of.some((t) => asOne(other, t)));
      if (by) by.push(...of);
      else salts.push([...of]);
    }
    return { reactants: ids(reactants), fromAbove: !!above, products: ids(products), left: ids(left), either: salts.map((of) => ids(of).flat()), doubted: ids(doubted), compounds: () => ({ reactants: this.compounds(arrow, reactants), products: this.compounds(arrow, products), left: this.compounds(arrow, left) }), how: () => salts.map((of) => this.howTaken(arrow, of)) };
  }

  /** Structures of an arrow's side as the compounds they are, by atom id: a salt drawn as its ions one, more than a bond apart too (`salted`). */
  private compounds(arrow: Arrow, side: readonly Placed[]): number[][] {
    return this.salted(arrow, side).map((ions) => ions.flatMap((s) => s.ids));
  }

  /** How a structure the next step has, or a salt's ions, is drawn to be this one's product (`HowTaken`); null where no drawing says so. */
  private howTaken(arrow: Arrow, salt: Placed[]): HowTaken | null {
    const [s] = salt;
    const next = this.next(arrow).find((n) => this.between(arrow, n).get(s.ids[0]) === "either");
    if (!next) return null;
    const told = this.between(arrow, next);
    const among = this.standing(arrow, "products").filter((t) => told.has(t.ids[0]));
    const main = among.filter((t) => told.get(t.ids[0]) === "both");
    const instead = salt.every((t) => this.looksNext.get(arrow)?.has(t.ids[0]));
    if (!main.length || (instead && !this.onward.has(arrow))) return null;
    // (what goes from the row leaves a gap: the arrows then want closing up, where an end reaches nothing any more)
    const [goes, stays] = instead ? [main, s] : [salt, main[0]];
    const row = among.filter((t) => !goes.includes(t));
    const gap = !reached(row, arrowEnds(arrow).to, stays) || !reached(row, arrowEnds(next).from, stays);
    return { place: placeOf(arrow, next), gap, instead: instead ? main.map((t) => t.ids) : null };
  }

  private others(arrow: Arrow): Arrow[] {
    let held = this.rest.get(arrow);
    if (!held) this.rest.set(arrow, (held = this.arrows.filter((b) => b.id !== arrow.id)));
    return held;
  }

  /** `some` structures as the page's: found once for each list kept here. */
  private setOf(some: readonly Placed[]): ReadonlySet<number> {
    let held = this.sets.get(some);
    if (!held) this.sets.set(some, (held = whichOf(some)));
    return held;
  }

  private page(): ReturnType<typeof structuresBoxed> {
    return (this.structures ??= structuresBoxed(this.model));
  }

  private standing(arrow: Arrow, side: SideName): Placed[] {
    let held = this.roles.get(arrow);
    if (!held) {
      const { all, close } = this.page();
      const { from } = arrowEnds(arrow);
      const way = [Math.cos(arrow.angle), Math.sin(arrow.angle)];
      const middles = all.map(({ box: b }) => ((b.x0 + b.x1) / 2 - from.x) * way[0] + ((b.y0 + b.y1) / 2 - from.y) * way[1]);
      for (const [i, name] of this.roundEnds(arrow, middles)) middles[i] = name === "reactants" ? -Number.EPSILON : arrow.length * (1 + Number.EPSILON);
      const roles: Record<SideName, number[][]> = { reactants: [], products: [] };
      const read = (heap: Heap, by: Pick<Arrow, "x" | "y" | "angle" | "length">) => reactionRoles(heap.boxed, by, this.pluses, NOMINAL_BOND_LENGTH);
      for (const heap of close.heaps) {
        const name = heap.of.every((i) => middles[i] < 0) ? "reactants" : heap.of.every((i) => middles[i] > arrow.length) ? "products" : null;
        // (all on one side: read alike by any such arrow)
        if (name) for (const of of (heap.aside ??= read(heap, arrow)[name])) roles[name].push(of);
        else {
          const { reactants, products } = read(heap, arrow);
          for (const of of reactants) roles.reactants.push(of);
          for (const of of products) roles.products.push(of);
        }
      }
      // (the same for every arrow, so that what is found of a structure is found once)
      const one = (of: readonly number[]): Placed => {
        if (of.length === 1) return all[of[0]];
        const key = of.join();
        let salt = this.merged.get(key);
        if (!salt) this.merged.set(key, (salt = { ids: of.flatMap((i) => all[i].ids), of: [...of], box: boxAround(of.map((i) => all[i].box)) }));
        return salt;
      };
      const along = (of: readonly number[]) => of.reduce((sum, i) => sum + middles[i], 0) / of.length;
      const strays = this.strayIons();
      const stands = (i: number) => !strays.has(all[i].box);
      const placed = (pieces: number[][], here: (at: number) => boolean) => {
        // (one with none so close is read by itself; and all in the order they are drawn along the arrow, as reactionRoles has them)
        const apart = all.flatMap((_, i) => (!close.which.has(i) && here(middles[i]) && stands(i) ? [[i]] : []));
        const joined = pieces.map((corners) => corners.flatMap((c) => (c % 2 || !stands(c / 2) ? [] : [c / 2]))).filter((of) => of.length);
        const sides = [...joined, ...apart].sort((p, q) => along(p) - along(q) || p[0] - q[0]);
        const parted = sides.flatMap((of) => (of.length > 1 && this.anotherNear(arrow, one(of).box) ? this.salts(arrow, of) : [of]));
        return (parted.length > sides.length ? parted.sort((p, q) => along(p) - along(q)) : parted).map(one);
      };
      held = { reactants: this.offCycles(arrow, "reactants", placed(roles.reactants, (at) => at < 0)), products: this.offCycles(arrow, "products", placed(roles.products, (at) => at > arrow.length)) };
      this.roles.set(arrow, held);
    }
    return held[side];
  }

  /** Whether a structure stands on a catalytic cycle (lib/chem/cycle `onCycle`): one of its compounds. */
  private onACycle(s: Placed): boolean {
    return this.cycles.some((c) => onCycle(c, s.box, NOMINAL_BOND_LENGTH));
  }

  /** What stands on a side, without a catalytic cycle's compounds: only the one an arrow leads to, or from - in its line, and nearer that end than all else. */
  private offCycles(arrow: Arrow, side: SideName, standing: Placed[]): Placed[] {
    if (!this.cycles.length || !standing.some((s) => this.onACycle(s))) return standing;
    const { from, to } = arrowEnds(arrow);
    const off = (s: Placed) => pointGap(s.box, side === "reactants" ? from : to);
    const nearest = standing.reduce((p, q) => (off(q) < off(p) ? q : p));
    return standing.filter((s) => !this.onACycle(s) || (s === nearest && this.fromLine(arrow, side, s.box) <= NEARER_BONDS * NOMINAL_BOND_LENGTH));
  }

  /**
   * The structures an arrow's end lies between, though their middles are alongside it: one above its line and one below, joined by a "+"
   * at that end. They are what it starts from, or gives, and no reagents.
   */
  private roundEnds(arrow: Arrow, middles: readonly number[]): Map<number, SideName> {
    const out = new Map<number, SideName>();
    const { all, close } = this.page();
    const near = PLUS_AT_END_BONDS * NOMINAL_BOND_LENGTH;
    for (const p of this.pluses) {
      const at = alongOf(arrow, p);
      const name = Math.abs(at) < near ? "reactants" : Math.abs(at - arrow.length) < near ? "products" : null;
      if (!name || this.fromLine(arrow, name, { x0: p.x, x1: p.x, y0: p.y, y1: p.y }) >= NOMINAL_BOND_LENGTH) continue;
      const here = all.flatMap((_, i) => (!close.which.has(i) && middles[i] >= 0 && middles[i] <= arrow.length && Math.abs(middles[i] - at) < near ? [i] : []));
      const above = here.filter((i) => acrossOf(arrow, middleOf(all[i].box)) > 0);
      for (const i of above)
        for (const j of here)
          if (acrossOf(arrow, middleOf(all[j].box)) < 0 && plusJoins(all[i].box, all[j].box, [p], all)) out.set(i, name).set(j, name);
    }
    return out;
  }

  /** Whether another arrow comes near a place: near enough to start or end there, or to have what stands there written over it. */
  private anotherNear(arrow: Arrow, box: Box): boolean {
    return this.others(arrow).some((b) => !headless(b) && (!!b.corners?.length || pointGap(box, b) < b.length / 2 + REAGENT_BONDS * NOMINAL_BOND_LENGTH));
  }

  /**
   * Structures drawn less than a bond apart (as `reactionRoles` joins them), where another arrow is near: each by itself - a product and
   * the reagent over the next arrow stand as near each other - but for a salt's ions, told by their charges, which add up to nothing.
   */
  private salts(arrow: Arrow, of: readonly number[]): number[][] {
    const { all, charges } = this.page();
    const salt = new Map(of.map((i) => [i, [i]]));
    const charge = (some: readonly number[]) => some.reduce((sum, i) => sum + charges[i], 0);
    const ions = of.filter((i) => charges[i]);
    const pairs = ions.flatMap((i, k) => ions.slice(k + 1).flatMap((j) => (charges[i] * charges[j] < 0 ? [{ i, j, off: gap(all[i].box, all[j].box) }] : [])));
    for (const { i, j } of pairs.filter((p) => p.off < SALT_BONDS * NOMINAL_BOND_LENGTH && !plusJoins(all[p.i].box, all[p.j].box, this.pluses, all) && !this.toldApart(arrow, all[p.i].box, all[p.j].box)).sort((p, q) => p.off - q.off)) {
      const [p, q] = [salt.get(i)!, salt.get(j)!];
      if (p === q || !(charge(p) * charge(q) < 0)) continue;
      const both = [...p, ...q];
      for (const k of both) salt.set(k, both);
    }
    return [...new Set(salt.values())].flatMap((some) => (charge(some) === 0 ? [some] : some.map((i) => [i])));
  }

  /** Whether another arrow stands between two structures, or has the one written over it and the other in its row. */
  private toldApart(arrow: Arrow, p: Box, q: Box): boolean {
    const inRow = (b: Arrow, box: Box) => (["reactants", "products"] as const).some((name) => this.fromLine(b, name, box) <= NEARER_BONDS * NOMINAL_BOND_LENGTH);
    return this.others(arrow).some((b) => {
      if (headless(b)) return false;
      if (standsBetween(b, p, q)) return true;
      const [over, under] = [this.writtenOver(b, p) !== null, this.writtenOver(b, q) !== null];
      return over !== under && inRow(b, over ? q : p);
    });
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

  /** How far a structure is from the line an arrow points along, on from its tail or its point: found once for each. */
  private fromLine(arrow: Arrow, side: SideName, box: Box): number {
    let of = this.offs[side].get(arrow);
    if (!of) {
      const { from, to } = arrowEnds(arrow);
      const end = side === "reactants" ? from : to;
      const far = (side === "reactants" ? -1 : 1) * 1e4 * NOMINAL_BOND_LENGTH;
      of = { end, on: { x: end.x + far * Math.cos(arrow.angle), y: end.y + far * Math.sin(arrow.angle) }, by: new Map() };
      this.offs[side].set(arrow, of);
    }
    let held = of.by.get(box);
    if (held === undefined) {
      of.by.set(box, (held = boxFromLine(box, of.end, of.on)));
    }
    return held;
  }

  /** The lines the page's arrows point along, by how far each is from a structure, the nearest first: found once for each structure. */
  private linesBy(box: Box): { b: Arrow; name: SideName; off: number }[] {
    let held = this.lines.get(box);
    if (!held) {
      held = this.arrows.flatMap((b) => (headless(b) ? [] : (["reactants", "products"] as const).map((name) => ({ b, name, off: this.fromLine(b, name, box) })))).sort((p, q) => p.off - q.off);
      this.lines.set(box, held);
    }
    return held;
  }

  /** The arrows a structure is written over or under, each by how far from its line. */
  private oversOf(box: Box): { b: Arrow; off: number }[] {
    let held = this.overs.get(box);
    if (!held) {
      held = this.arrows.flatMap((b) => {
        const off = this.writtenOver(b, box);
        return off === null ? [] : [{ b, off }];
      });
      this.overs.set(box, held);
    }
    return held;
  }

  /**
   * The ions of a salt written over or under an arrow, where one of them stands past its end, off its line - the counter-ion of a
   * coupling reagent, the sodium of a base: that one and those over the arrow, each with the arrow (the nearest, where they are
   * several). They are its reagent, and stand on no arrow's side. One arrow alone on the page is read as `reactionRoles` has it.
   *
   * An ion over an arrow is first of one salt with another over that arrow, as high above it; and one in an arrow's row, with another in
   * the row. What is left goes together where nothing says otherwise: never an ion over an arrow with one over another, or in another's
   * row (`ofOneSalt`).
   */
  private strayIons(): ReadonlyMap<Box, Arrow> {
    if (this.strays) return this.strays;
    this.strays = new Map();
    const steps = this.arrows.filter((b) => !headless(b));
    const { all, charges } = this.page();
    const ions = steps.length > 1 ? all.filter((_, i) => charges[i]) : [];
    if (!ions.some((s) => this.oversOf(s.box).length)) return this.strays;
    const bond = NOMINAL_BOND_LENGTH;
    // (one in the row above or below, near the arrow as it is, is not written over it: only one close by it, where it stands in another's line)
    const written = (s: Placed) => this.oversOf(s.box).filter(({ b, off }) => off < CLOSE_BONDS * bond || !this.linesBy(s.box).some((line) => line.b !== b && line.off < off));
    const overOf = new Map(ions.map((s) => [s, written(s).sort((p, q) => p.off - q.off)[0]?.b]));
    const across = (b: Arrow, { box }: Placed) => (middleOf(box).x - b.x) * Math.sin(b.angle) - (middleOf(box).y - b.y) * Math.cos(b.angle);
    // (close beside a counter-ion over an arrow, and level with it: past the arrow's end, that reagent's, though it stands in a row's line)
    const endsReagent = (s: Placed) =>
      ions.some((t) => {
        const b = overOf.get(t);
        if (!b || this.chargeOf(s) * this.chargeOf(t) > 0 || gap(s.box, t.box) >= BESIDE_BONDS * bond) return false;
        return Math.abs(across(b, s) - across(b, t)) <= NEARER_BONDS * bond;
      });
    // (the arrows in whose own row an ion stands, no other arrow between: their starting material or product)
    const endOf = (b: Arrow, name: SideName) => boxAround([arrowEnds(b)[name === "reactants" ? "from" : "to"]].map(({ x, y }) => ({ x0: x, y0: y, x1: x, y1: y })));
    const inRowOf = (s: Placed) => this.linesBy(s.box).flatMap(({ b, name, off }) => (off <= NEARER_BONDS * bond && !this.arrows.some((c) => c !== b && !headless(c) && standsBetween(c, s.box, endOf(b, name))) ? [b] : []));
    const rows = new Map(ions.map((s) => [s, overOf.get(s) || endsReagent(s) ? [] : inRowOf(s)]));
    const first = (s: Placed, t: Placed) => {
      const [p, q] = [overOf.get(s), overOf.get(t)];
      return p && q ? p === q && Math.abs(across(p, s) - across(p, t)) <= CLOSE_BONDS * bond : !p && !q && rows.get(s)!.some((b) => rows.get(t)!.includes(b));
    };
    this.ofOneSalt = (s, t) => {
      const [p, q] = [overOf.get(s), overOf.get(t)];
      if (!p === !q) return p === q;
      const by = rows.get(p ? t : s)!;
      return !by.length || by.includes((p ?? q)!);
    };
    const paired = new Set(this.salted(null, ions, first).filter((of) => of.length > 1).flat());
    for (const salt of this.salted(null, ions.filter((s) => !paired.has(s)))) {
      const over = salt.flatMap(written).sort((p, q) => p.off - q.off);
      for (const s of salt) {
        if (this.oversOf(s.box).length) continue;
        const on = over.find(({ b }) => (["reactants", "products"] as const).every((name) => this.fromLine(b, name, s.box) > 0));
        if (on) for (const ion of [s, ...salt.filter((t) => this.oversOf(t.box).some(({ b }) => b === on.b))]) this.strays.set(ion.box, on.b);
      }
    }
    return this.strays;
  }

  /** How far from an arrow's own line a structure is written over or under it: none where it is not. */
  private writtenOver(b: Arrow, box: Box): number | null {
    // (farther from its middle than any of it reaches: not over it)
    if (headless(b) || pointGap(box, b) > (b.corners?.length ? Infinity : b.length / 2 + REAGENT_BONDS * NOMINAL_BOND_LENGTH)) return null;
    const along = alongOf(b, middleOf(box));
    if (along < 0 || along > b.length) return null;
    const points = arrowPoints(b);
    const off = Math.min(...points.slice(1).map((q, i) => boxFromLine(box, points[i], q)));
    return off < REAGENT_BONDS * NOMINAL_BOND_LENGTH ? off : null;
  }

  /**
   * Whether arrow `b` stands farther on in the scheme, past that end of this one: in its line; or starting from, or giving, the very
   * structure nearest that end, which is in `b`'s line, `s` another. What is written over it there is its reagent, however near this
   * arrow's line: drawn by hand, no two arrows of a row lie quite level.
   */
  private fartherOn(arrow: Arrow, side: SideName, b: Arrow, s: Placed): boolean {
    const near = NEARER_BONDS * NOMINAL_BOND_LENGTH;
    const { from, to } = arrowEnds(b);
    const past = (p: Pt) => (side === "products" ? alongOf(arrow, p) - arrow.length : -alongOf(arrow, p));
    const across = (p: Pt) => Math.abs((p.x - arrow.x) * Math.sin(arrow.angle) - (p.y - arrow.y) * Math.cos(arrow.angle));
    if ([from, to].every((p) => past(p) > -near && across(p) <= near)) return true;
    const first = (of: Arrow, name: SideName) => this.byDistance(of, name).find(({ off }) => off < NEAR_BONDS * NOMINAL_BOND_LENGTH)?.s;
    const lead = first(arrow, side);
    if (!lead || sameStructure(lead, s)) return false;
    return (["reactants", "products"] as const).some((name) => sameStructure(first(b, name), lead) && this.fromLine(b, name, lead.box) <= near);
  }

  /** The arrows that point at a structure, or start from it: it is the nearest thing at that end, and in the arrow's line. */
  private arrowsAt(s: Placed, side: SideName): Arrow[] {
    const at: Arrow[] = [];
    for (const { b, name, off } of this.linesBy(s.box)) {
      if (off > NEARER_BONDS * NOMINAL_BOND_LENGTH) break;
      if (name !== side || headless(b)) continue;
      const first = this.byDistance(b, name)[0];
      if (first && first.off < NEAR_BONDS * NOMINAL_BOND_LENGTH && sameStructure(first.s, s)) at.push(b);
    }
    return at;
  }

  /**
   * Whether a structure is a reagent of another arrow than `arrow`, written over or under it: of one farther on in the scheme
   * (`fartherOn`), or no nearer the line of this one. As near the two, and not in this one's row: `either`.
   */
  private reagentOf(arrow: Arrow, side: SideName, s: Placed): "no" | "either" | "another's" {
    let said: "no" | "either" = "no";
    const own = this.fromLine(arrow, side, s.box);
    // (what an arrow gives and a "+" joins to another is no reagent of the arrow it stands level with - A gives B and C by two drawn aslant -
    //  but the next step's: unless an arrow of its own starts from it too)
    const { all } = this.page();
    const given = () =>
      this.arrowsAt(s, "products").length > 0 && !this.arrowsAt(s, side).some((c) => c.id !== arrow.id) && all.some((t) => t !== s && plusJoins(s.box, t.box, this.pluses, all));
    for (const { b, off } of this.oversOf(s.box)) {
      if (b.id === arrow.id || given()) continue;
      if (off <= own || this.fartherOn(arrow, side, b, s)) return "another's";
      if (own > NEARER_BONDS * NOMINAL_BOND_LENGTH && off <= own + NEARER_BONDS * NOMINAL_BOND_LENGTH) said = "either";
    }
    return said;
  }

  /**
   * The structures of one side: the nearest to that end of the arrow, then those standing on from it one after another, with no other
   * arrow between - the nearest first in what is given. One that `elsewhere` says is another arrow's (told the nearest, or null of the
   * nearest itself) is taken only where a "+" joins it. One farther off than one stands on from another is taken where a "+" midway joins
   * it, in a row or one over the other, and no other arrow starts from it, or points at it, itself; with none near the end, the side begins at a "+" there (`atPlus`).
   * `begun`: the one to begin with, where that is not the nearest.
   */
  private grown(arrow: Arrow, side: SideName, elsewhere: (s: Placed, first: Placed | null) => boolean, begun?: Placed): Placed[] {
    const of = this.growing(arrow, side, elsewhere, begun);
    while (of.on());
    return of.taken;
  }

  /** The same, gone on with only as far as is asked: one structure's neighbours at a time. */
  private growing(arrow: Arrow, side: SideName, elsewhere: (s: Placed, first: Placed | null) => boolean, begun?: Placed): Growing {
    const { from, to } = arrowEnds(arrow);
    const end = side === "reactants" ? from : to;
    const at: Box = { x0: end.x, y0: end.y, x1: end.x, y1: end.y };
    const apart = (p: Box, q: Box) => this.others(arrow).some((b) => standsBetween(b, p, q));
    const left = this.byDistance(arrow, side);
    const first = begun ?? left.find(({ s, off }) => off < NEAR_BONDS * NOMINAL_BOND_LENGTH && !apart(at, s.box) && !elsewhere(s, null))?.s ?? this.atPlus(arrow, side, (s) => !apart(at, s.box) && !elsewhere(s, null));
    if (!first) return { taken: [], which: new Set(), on: () => false };
    const taken = [first];
    const which = new Set(first.of);
    // (each structure asked about once, however many it stands beside: a page's rows may all stand on from one another)
    type Open = { s: Placed; rank: number; asked: boolean; free: boolean; done: boolean };
    const open = new Map<number, Open>();
    const salts: Open[] = [];
    left.forEach(({ s }, rank) => {
      if (s === first) return;
      const of = { s, rank, asked: false, free: false, done: false };
      if (s.of.length === 1) open.set(s.of[0], of);
      else salts.push(of);
    });
    let next = 0;
    const on = () => {
      if (next === taken.length) return false;
      const t = taken[next++];
      const far = this.joinedFarTo(t).flatMap((i) => open.get(i) ?? []).filter(({ s }) => !this.endsAt(arrow, side, s));
      const near = [...this.besideOf(t).flatMap((i) => open.get(i) ?? []), ...far, ...salts.filter(({ s }) => beside(t.box, s.box))].sort((p, q) => p.rank - q.rank);
      for (const of of near) {
        const { s } = of;
        if (of.done || this.cutBy(t.box, s.box).some((b) => b.id !== arrow.id)) continue;
        if (!of.asked) {
          of.asked = true;
          of.done = apart(at, s.box) || this.reagentOf(arrow, side, s) === "another's";
          if (of.done) continue;
          // (by a cycle's compound that an arrow leads to, nothing stands on: what is round the cycle is of the cycle)
          of.free = !elsewhere(s, first) && !this.onACycle(first);
        }
        if (!of.free && !plusJoins(t.box, s.box, this.pluses, this.page().all)) continue;
        of.done = true;
        taken.push(s);
        for (const i of s.of) which.add(i);
      }
      return true;
    };
    return { taken, which, on };
  }

  /** The page's structures that stand on from one: found once for each, whichever arrow asks. */
  private besideOf(s: Placed): number[] {
    let held = this.neighbours.get(s);
    if (!held) this.neighbours.set(s, (held = this.page().all.flatMap((t, i) => (beside(s.box, t.box) ? [i] : []))));
    return held;
  }

  /** The page's structures that a "+" midway joins to one, farther from it than one stands on from another: found once for each. */
  private joinedFarTo(s: Placed): number[] {
    if (!this.pluses.length) return [];
    let held = this.joinedFar.get(s);
    if (!held) {
      const { all } = this.page();
      this.joinedFar.set(s, (held = all.flatMap((t, i) => (!s.of.includes(i) && !beside(s.box, t.box) && plusJoins(s.box, t.box, this.pluses, all) ? [i] : []))));
    }
    return held;
  }

  /** Whether another arrow starts from a structure (or points at it) itself, nearer it than this one: of the two products two arrows give, a "+" between them for the step after, each is its own arrow's. */
  private endsAt(arrow: Arrow, side: SideName, s: Placed): boolean {
    const own = this.fromLine(arrow, side, s.box);
    return this.linesBy(s.box).some(({ b, name, off }) => b.id !== arrow.id && name === side && off < own && !headless(b) && sameStructure(this.allOf(b, side).taken[0], s) && !this.sideBySide(arrow, b));
  }

  /** Of two structures a "+" midway joins, too far above and below an arrow's end to be near it, the nearer: where the "+" stands at that end, in the arrow's line. */
  private atPlus(arrow: Arrow, side: SideName, may: (s: Placed) => boolean): Placed | undefined {
    if (!this.pluses.length) return undefined;
    const { from, to } = arrowEnds(arrow);
    const end = side === "reactants" ? from : to;
    const { all } = this.page();
    const pluses = this.pluses.filter((p) => Math.hypot(p.x - end.x, p.y - end.y) < NEAR_BONDS * NOMINAL_BOND_LENGTH && this.fromLine(arrow, side, { x0: p.x, x1: p.x, y0: p.y, y1: p.y }) < NOMINAL_BOND_LENGTH);
    if (!pluses.length) return undefined;
    const standing = this.byDistance(arrow, side).map(({ s }) => s).filter(may);
    return standing.find((s) => standing.some((t) => t !== s && this.oneOverOther(arrow, side, s.box, t.box) && plusJoins(s.box, t.box, pluses, all)));
  }

  /** Two of the page's arrows, or fewer, that stand between two structures: as many as tell whether another than one of them does. */
  private cutBy(p: Box, q: Box): Arrow[] {
    let of = this.cut.get(p);
    if (!of) this.cut.set(p, (of = new Map()));
    let held = of.get(q);
    if (!held) {
      held = [];
      for (const b of this.arrows) if (standsBetween(b, p, q) && held.push(b) === 2) break;
      of.set(q, held);
    }
    return held;
  }

  /** What an arrow would take with no other arrow to want it: all that stands on from each end of it, but for another arrow's reagents. */
  private all(arrow: Arrow, name: SideName): Placed[] {
    const of = this.allOf(arrow, name);
    while (of.on());
    return of.taken;
  }

  private allOf(arrow: Arrow, name: SideName): Growing {
    let held = this.whole[name].get(arrow);
    if (!held) this.whole[name].set(arrow, (held = this.growing(arrow, name, (s) => this.reagentOf(arrow, name, s) === "another's")));
    return held;
  }

  /** Whether a structure is among those: gone through only as far as it stands. */
  private inAll(arrow: Arrow, name: SideName, s: Placed): boolean {
    const of = this.allOf(arrow, name);
    while (!among(of.which, s)) if (!of.on()) return false;
    return true;
  }

  /** Of `all`, what stands in this arrow's own row: as near its line as the structure nearest its end, or no nearer another arrow's. */
  private inRow(arrow: Arrow): Record<SideName, Placed[]> {
    let held = this.row.get(arrow);
    if (!held) {
      const side = (name: SideName) => {
        const all = this.all(arrow, name);
        if (!all.length) return all;
        return all.filter((s) => {
          if (this.asNear(arrow, name, s, all[0])) return true;
          const nearer = this.fromLine(arrow, name, s.box) - NEARER_BONDS * NOMINAL_BOND_LENGTH;
          for (const { b, name: of, off } of this.linesBy(s.box)) {
            if (off >= nearer) break;
            if (b.id !== arrow.id && this.inAll(b, of, s) && !this.sideBySide(arrow, b)) return false;
          }
          return true;
        });
      };
      held = { reactants: side("reactants"), products: side("products") };
      this.row.set(arrow, held);
    }
    return held;
  }

  /** Whether a structure stands in line with an arrow, or as near its line as the `lead`, the structure nearest that end. */
  private asNear(arrow: Arrow, side: SideName, s: Placed, lead: Placed): boolean {
    return this.fromLine(arrow, side, s.box) <= NEARER_BONDS * NOMINAL_BOND_LENGTH + this.fromLine(arrow, side, lead.box);
  }

  /** Whether two structures are drawn one over the other at an arrow's end - no farther along it the one than the other - and, `straight`, in a column: their middles level, or their edges towards the arrow. */
  private oneOverOther(arrow: Arrow, side: SideName, p: Box, q: Box, straight = false): boolean {
    const [a, b] = [spanOf(arrow, p), spanOf(arrow, q)];
    if (!((a.middle > b.lo && a.middle < b.hi) || (b.middle > a.lo && b.middle < a.hi))) return false;
    const level = COLUMN_BONDS * NOMINAL_BOND_LENGTH;
    const edge = side === "products" ? "lo" : "hi";
    return !straight || Math.abs(a.middle - b.middle) <= level || Math.abs(a[edge] - b[edge]) <= level;
  }

  /** Whether an arrow starts past another's point, and means a step, going or crossed out: asked first, of the arrows alone. */
  private startsPast(arrow: Arrow, b: Arrow): boolean {
    return alongOf(arrow, arrowEnds(b).from) > arrow.length && (reactionMeant(b) === true || b.kind === "noReaction");
  }

  /** The arrows that start from what an arrow gives, farther along its row. */
  private next(arrow: Arrow): Arrow[] {
    let held = this.on.get(arrow);
    if (!held) {
      held = this.others(arrow).filter((b) => this.startsPast(arrow, b) && this.all(b, "reactants").some((r) => this.inAll(arrow, "products", r)) && !this.sideBySide(arrow, b));
      this.on.set(arrow, held);
    }
    return held;
  }

  /** The arrows that what this one starts from comes from: those it is a `next` of. */
  private previous(arrow: Arrow): Arrow[] {
    let held = this.before.get(arrow);
    if (!held) this.before.set(arrow, (held = this.others(arrow).filter((p) => this.startsPast(p, arrow) && this.next(p).includes(arrow))));
    return held;
  }

  /** The arrows that are this one's reverse. */
  private reverses(arrow: Arrow): Arrow[] {
    let held = this.turned.get(arrow);
    if (!held) this.turned.set(arrow, (held = this.others(arrow).filter((b) => this.reverse(arrow, b))));
    return held;
  }

  /** The arrows that give a structure in their own rows. */
  private giversOf(s: Placed): Arrow[] {
    if (!this.givers) {
      this.givers = new Map();
      for (const b of this.arrows)
        for (const i of this.setOf(this.inRow(b).products)) {
          const of = this.givers.get(i);
          if (of) of.push(b);
          else this.givers.set(i, [b]);
        }
    }
    return s.of.flatMap((i) => this.givers!.get(i) ?? []);
  }

  /** The page's atoms by their ids, and its bonds by the atom each is from: gone through once. */
  private drawn(): { atoms: Map<number, Model["atoms"][number]>; bonds: Map<number, Model["bonds"][number][]> } {
    if (!this.byId) {
      const bonds = new Map<number, Model["bonds"][number][]>();
      for (const b of this.model.bonds) {
        const from = bonds.get(b.a);
        if (from) from.push(b);
        else bonds.set(b.a, [b]);
      }
      this.byId = { atoms: new Map(this.model.atoms.map((a) => [a.id, a])), bonds };
    }
    return this.byId;
  }

  /** The heavy atoms of a structure, or of a salt's ions, each counted once for the page. */
  private atomsOf(...of: Placed[]): HeavyAtoms {
    if (of.length !== 1) return together(...of.map((s) => this.atomsOf(s)));
    const [s] = of;
    let held = this.atoms.get(s);
    if (!held) {
      const { atoms, bonds } = this.drawn();
      held = this.counted({ atoms: s.ids.map((id) => atoms.get(id)!), bonds: s.ids.flatMap((id) => bonds.get(id) ?? []) });
      this.atoms.set(s, held);
    }
    return held;
  }

  /** The atoms of what is drawn over and under an arrow, no nearer another: not what stands in the row above or below it. */
  private reagents(arrow: Arrow): HeavyAtoms[] {
    const held = this.onIt.get(arrow);
    if (held) return held;
    const near = this.page().all.filter((s) => {
      if (this.strayIons().get(s.box) === arrow) return true;
      const own = this.oversOf(s.box).find(({ b }) => b.id === arrow.id);
      if (!own || this.oversOf(s.box).some(({ off }) => off < own.off)) return false;
      for (const { b, name, off } of this.linesBy(s.box)) {
        if (off >= own.off) break;
        if (b.id !== arrow.id && this.inAll(b, name, s)) return false;
      }
      return true;
    });
    const read = this.salted(arrow, near).map((of) => this.atomsOf(...of));
    this.onIt.set(arrow, read);
    return read;
  }

  /** The charge some structures have together. */
  private chargeOf(...some: Placed[]): number {
    const { charges } = this.page();
    return some.reduce((sum, s) => sum + s.of.reduce((t, i) => t + charges[i], 0), 0);
  }

  /**
   * Structures by the salts they are: ions of opposite charges drawn near each other, no plus or arrow between, whose charges add up to
   * nothing; any other by itself. The nearest are of one salt, but where that leaves more ions over than there need be: of an ammonium
   * chloride and a sodium hydroxide in a row, the ammonium may stand nearest the hydroxide. Only those that `may` be of one: where they
   * are written says which (`strayIons`).
   */
  private salted(arrow: Arrow | null, of: readonly Placed[], may?: (s: Placed, t: Placed) => boolean): Placed[][] {
    const charge = (some: readonly Placed[]) => this.chargeOf(...some);
    const charged = of.filter((s) => charge([s]));
    if (charged.length > 1) this.strayIons();
    const canBe = may ?? this.ofOneSalt ?? (() => true);
    const pairs = charged.flatMap((s, i) => charged.slice(i + 1).flatMap((t) => (charge([s]) * charge([t]) < 0 && canBe(s, t) ? [{ s, t, off: gap(s.box, t.box) }] : [])));
    const arrows = arrow ? this.others(arrow) : this.arrows;
    const near = pairs.filter(({ s, t, off }) => off < NEAR_BONDS * NOMINAL_BOND_LENGTH && !plusJoins(s.box, t.box, this.pluses, this.page().all) && !arrows.some((b) => standsBetween(b, s.box, t.box))).sort((p, q) => p.off - q.off);
    const read = (by: typeof near) => {
      const salt = new Map(of.map((s) => [s, [s]]));
      for (const { s, t } of by) {
        const [p, q] = [salt.get(s)!, salt.get(t)!];
        if (p === q || !(charge(p) * charge(q) < 0)) continue;
        const both = [...p, ...q];
        for (const k of both) salt.set(k, both);
      }
      const salts = [...new Set(salt.values())].flatMap((ions) => (charge(ions) === 0 ? [ions] : ions.map((s) => [s])));
      return { salts, over: salts.filter((ions) => charge(ions)).length };
    };
    let best = read(near);
    for (let by = near; best.over && by.length <= PAIRS_TRIED; ) {
      const other = by.map((p) => by.filter((q) => q !== p)).map((without) => ({ without, ...read(without) })).filter(({ over }) => over < best.over).sort((p, q) => p.over - q.over)[0];
      if (!other) break;
      [best, by] = [other, other.without];
    }
    return best.salts;
  }

  /**
   * Which step each structure is of that stands between an arrow's point and the tail of the `next`, by its first atom: `both`, the one
   * that goes on - nearest the point, or over or under that one and nearest the tail, or the one of them the step had the atoms for
   * (lib/chem/betweenSteps `goesOn`) - and for the rest what their atoms say (`stepsOf`). Where they say nothing for certain, one farther
   * along the row is the next step's, before whose arrow it stands, and `either`, to be said; one over or under the first is nobody's,
   * `unsaid`, unless a "+" joins it to that one: then it is this step's. `alone`: read without what the step before says of this one's.
   */
  private between(arrow: Arrow, next: Arrow, alone = false): Map<number, OfStep> {
    const steps = this.steps[alone ? "alone" : "told"];
    let held = steps.get(arrow)?.get(next);
    if (held) return held;
    held = new Map();
    const from = this.inRow(arrow).products;
    const tail = alongOf(arrow, arrowEnds(next).from);
    const joined = (s: Placed, t: Placed) => plusJoins(s.box, t.box, this.pluses, this.page().all);
    // (round a corner the next arrow starts beside the row, not at its end: all that stands at its tail and at this one's point is between them)
    const corner = cornerBetween(arrow, next);
    const before = this.all(arrow, "products").filter((s) => this.inAll(next, "reactants", s) && (corner || spanOf(arrow, s.box).hi < tail + NOMINAL_BOND_LENGTH / 2));
    const near = corner ? before : before.filter((s) => this.fromLine(next, "reactants", s.box) <= this.fromLine(arrow, "products", s.box) + NEARER_BONDS * NOMINAL_BOND_LENGTH);
    // (and one that a "+" alone joins to those the next starts from, over or under them)
    const nearer = new Set(near);
    const standing = before.filter((s) => nearer.has(s) || (this.pluses.length > 0 && near.some((t) => this.oneOverOther(arrow, "products", s.box, t.box) && joined(s, t))));
    const row = new Set(from);
    // (two arrows into one row, and a step on from it: the one in line with that step may tell what this one made too)
    const into = from.length ? this.giversOf(from[0]) : [];
    const teller = corner ? into.filter((b) => this.next(b).includes(next)).sort((p, q) => Number(cornerBetween(p, next)) - Number(cornerBetween(q, next)))[0] : undefined;
    const told = teller && teller !== arrow ? this.asTold(arrow, teller, next, standing, alone) : null;
    // (another row's: given by an arrow that does not come into this row too, or that made something else of it)
    const others = (s: Placed) => this.giversOf(s).some((b) => b !== next && b.id !== arrow.id && !((!told || told.goes) && into.includes(b)));
    // (round a corner, one over or under the row's last stands in the next arrow's line)
    const group = standing.filter((s) => row.has(s) || (corner && from.length > 0 && !others(s) && this.oneOverOther(arrow, "products", s.box, from[0].box)));
    // (another row's, that its own arrow gives)
    for (const s of standing) if (!row.has(s) && others(s)) held.set(s.ids[0], "starts");
    if (told?.goes) {
      for (const [id, of] of told.steps) held.set(id, of);
      if (!alone) this.onward.set(arrow, told.goes);
    } else if (group.length) {
      const lead = from[0];
      const gives = this.inRow(next).products;
      const atoms: Steps = {
        ...this.wentInto(arrow, alone),
        over: this.reagents(arrow),
        overNext: this.reagents(next),
        gives: gives.length ? this.atomsOf(...(this.next(next).length ? gives.slice(0, 1) : gives)) : null,
      };
      const inColumn = (s: Placed) => s !== lead && this.oneOverOther(arrow, "products", s.box, lead.box) && this.asNear(arrow, "products", s, lead);
      const salts = this.salted(arrow, group);
      let main = lead;
      if (!group.includes(lead)) {
        const met = whichOf(group);
        const nearest = group.find((s) => sameStructure(s, this.all(next, "reactants").find((r) => among(met, r))));
        if (nearest && inColumn(nearest)) main = nearest;
      } else {
        // (one over the other, as near the arrow: which is nearer is the hand's doing, so the one the step had the atoms for)
        const end = arrowEnds(arrow).to;
        const had = together(...atoms.from, ...(atoms.unsure ?? []), ...atoms.over);
        const level = (s: Placed) => inColumn(s) && this.asNear(arrow, "products", lead, s) && pointGap(s.box, end) - pointGap(lead.box, end) <= NEARER_BONDS * NOMINAL_BOND_LENGTH;
        // (an ion drawn without the rest of its salt is not it, whatever its atoms)
        const share = (s: Placed) => (this.chargeOf(...(salts.find((of) => of.includes(s)) ?? [s])) ? 0 : shareOf(this.atomsOf(s), had));
        for (const s of group) if (level(s) && share(s) > share(main)) main = s;
        // (one over the other, and the next arrow level with the one: that one goes on)
        const onward = near.filter((s) => group.includes(s));
        if (!onward.includes(main)) main = onward.find((s) => s === lead || inColumn(s)) ?? main;
      }
      let goes = salts.find((of) => of.includes(main)) ?? [main];
      const inRow = [goes, ...salts.filter((of) => of !== goes && !of.some((s) => this.oneOverOther(arrow, "products", s.box, main.box)))];
      const { at, doubt } = goesOn(inRow.map((of) => this.atomsOf(...of)), atoms);
      if (at) {
        [goes, main] = [inRow[at], inRow[at][0]];
        if (!alone) this.onward.set(arrow, main);
      }
      for (const s of goes) held.set(s.ids[0], "both");
      const rest = salts.filter((of) => of !== goes);
      const says = stepsOf(this.atomsOf(...goes), rest.map((of) => this.atomsOf(...of)), atoms);
      // (two drawn as one, an amine by its HCl, and a step each: not told)
      const inColumnOf = (of: Placed[]) => of.some((s) => goes.some((g) => this.oneOverOther(arrow, "products", s.box, g.box)));
      const joins = (of: Placed[]) => of.some((s) => goes.some((g) => joined(s, g)));
      const touching = (of: Placed[], other: Placed[]) => of.some((s) => other.some((t) => gap(s.box, t.box) < NEAR_BONDS * NOMINAL_BOND_LENGTH && !joined(s, t)));
      const apart = rest.map((of) => !corner && inColumnOf(of) && joins(of));
      const parted = rest.map((of, i) => !apart[i] && rest.some((other, j) => j !== i && !apart[j] && says[i] !== says[j] && touching(of, other)));
      rest.forEach((of, i) => {
        const column = inColumnOf(of);
        const told: OfStep = says[i] === "neither" ? (column && !corner ? "unsaid" : "either") : parted[i] || (says[i] === "starts" && doubt) ? "either" : (says[i] as OfStep);
        // (over or under the first, and joined to it by a "+": this step's, where the atoms do not say otherwise - and whatever they say
        //  where this arrow points between the two and the next one starts level with the first alone)
        const split = !corner && of.every((s) => this.asNear(arrow, "products", s, main) && this.fromLine(next, "reactants", s.box) > this.fromLine(next, "reactants", main.box) + NEARER_BONDS * NOMINAL_BOND_LENGTH);
        // (round a corner one over the other for this arrow is one before the other for the next: this step's where it stands behind the first)
        const behind = !corner || of.every((s) => spanOf(next, s.box).middle < spanOf(next, main.box).lo);
        // (and where the next one starts from between the two, at the "+", as near the one's line as the other's: both's)
        const midway = !corner && of.every((s) => this.fromLine(next, "reactants", s.box) > 0 && Math.abs(this.fromLine(next, "reactants", s.box) - this.fromLine(next, "reactants", main.box)) <= NEARER_BONDS * NOMINAL_BOND_LENGTH);
        const step = (split || told === "either" || told === "unsaid") && column && behind && joins(of) ? (midway ? "both" : "made") : told;
        for (const s of of) held!.set(s.ids[0], step);
        if (!alone && step === "either" && says[i] === "starts") {
          const looks = this.looksNext.get(arrow) ?? new Set();
          for (const s of of) looks.add(s.ids[0]);
          this.looksNext.set(arrow, looks);
        }
      });
    }
    // (what the other arrow made may be this one's as well: said)
    if (told?.unsure.length) {
      for (const id of told.unsure) held.set(id, "either");
      if (!alone) {
        this.looksNext.set(arrow, new Set([...(this.looksNext.get(arrow) ?? []), ...told.unsure]));
        if (!this.onward.has(arrow)) this.onward.set(arrow, from[0]);
      }
    }
    if (!steps.has(arrow)) steps.set(arrow, new Map());
    steps.get(arrow)!.set(next, held);
    return held;
  }

  /**
   * What an arrow that comes into the row round a corner has of what `teller` made there, the arrow in line with the `next` step: two
   * ways to one product, or each its own of what that step takes in. What this one points at is asked first. The other's answer - what
   * `goes` on, and whose the rest is (`steps`) - is this one's too where its own atoms bear it out: made of the same starting materials;
   * or what goes on takes in more of them than what it points at, and as much of itself comes of them; or it looks like what they give
   * (`LIKE`) and what this one points at does not, or that is a by-product of the other's. Else this arrow is read by itself, and what
   * went on is `unsure`, to be said, where it comes of them as well as what it points at does.
   */
  private asTold(arrow: Arrow, teller: Arrow, next: Arrow, standing: readonly Placed[], alone: boolean): { goes: Placed | null; steps: ReadonlyMap<number, OfStep>; unsure: number[] } {
    const steps = this.between(teller, next, alone);
    const goes = this.inRow(teller).products.find((s) => steps.get(s.ids[0]) === "both") ?? null;
    if (!goes) return { goes, steps, unsure: [] };
    const salts = this.salted(arrow, standing);
    const saltOf = (s: Placed) => salts.find((of) => of.includes(s)) ?? [s];
    const [its, points] = [saltOf(goes), saltOf(this.inRow(arrow).products[0])];
    const [mine, others] = [this.wentInto(arrow, alone), this.wentInto(teller, alone)];
    const [over, othersOver] = [this.reagents(arrow), this.reagents(teller)];
    const same = mine.from.length > 0 && alike(together(...mine.from), together(...others.from)) && (!over.length || !othersOver.length || alike(together(...over), together(...othersOver)));
    const gives = this.inRow(next).products;
    const atoms: Steps = { ...mine, over, overNext: this.reagents(next), gives: gives.length ? this.atomsOf(...(this.next(next).length ? gives.slice(0, 1) : gives)) : null };
    if (its !== points) {
      const had = together(...mine.from, ...mine.unsure, ...over);
      const [toIts, toPoints] = [its, points].map((of) => this.atomsOf(...of));
      const [fits, pointsFits] = [shareOf(toIts, had), shareOf(toPoints, had)];
      const more = goesOn([toPoints, toIts], atoms).at === 1;
      const as = steps.get(points[0].ids[0]);
      const bearsOut = (same && (more || as === "either")) || (more && fits >= pointsFits) || (fits >= LIKE && (pointsFits < LIKE || as === "made"));
      if ((!toPoints.size && !same) || !bearsOut) return { goes: null, steps, unsure: fits >= pointsFits ? its.map((s) => s.ids[0]) : [] };
    }
    if (same) return { goes, steps, unsure: [] };
    // (what stands beside it, by this arrow's own atoms: said where they and the other's do not agree)
    const mySteps = new Map(steps);
    const rest = salts.filter((of) => of !== its && steps.has(of[0].ids[0]));
    const says = stepsOf(this.atomsOf(...its), rest.map((of) => this.atomsOf(...of)), atoms);
    rest.forEach((of, i) => {
      const as = steps.get(of[0].ids[0])!;
      const step: OfStep = as === "starts" ? (says[i] === "made" ? "either" : "starts") : says[i] === "starts" ? "starts" : as === "made" && says[i] === "made" ? "made" : "either";
      for (const s of of) mySteps.set(s.ids[0], step);
    });
    return { goes, steps: mySteps, unsure: [] };
  }

  /** What went into an arrow's step: not what the step before gave beside it, and `unsure`, what that one may have given - unless read `alone`, without it. */
  private wentInto(arrow: Arrow, alone: boolean): WentIn {
    const key = alone ? "alone" : "told";
    let held = this.into.get(arrow)?.[key];
    if (!held) {
      const earlier = alone ? [] : this.previous(arrow).flatMap((p) => [...this.between(p, arrow, true)]);
      const given = new Set(earlier.flatMap(([id, of]) => (of === "made" ? [id] : [])));
      const unsure = new Set(earlier.flatMap(([id, of]) => (of === "either" || of === "unsaid" ? [id] : [])));
      const wentIn = this.salted(arrow, this.inRow(arrow).reactants.filter((s) => !given.has(s.ids[0])));
      const doubted = (of: Placed[]) => of.some((s) => unsure.has(s.ids[0]));
      held = { from: wentIn.filter((of) => !doubted(of)).map((of) => this.atomsOf(...of)), unsure: wentIn.filter(doubted).map((of) => this.atomsOf(...of)) };
      this.into.set(arrow, { ...this.into.get(arrow), [key]: held });
    }
    return held;
  }

  /**
   * What the steps on either side of a structure say of it at one end of an arrow (`between`): the arrow's `own`; `not` its own but the
   * step's before or after it; the next step's that this one may have made too, `either`; or nobody's, `unsaid`. None where it stands
   * between no two steps. An arrow and its reverse, an equilibrium drawn as two arrows, are asked as one.
   */
  private says(arrow: Arrow, side: SideName, s: Placed): Said | null {
    let held = this.said.get(arrow)?.[side];
    if (!held) {
      const said = new Map<number, Said>();
      const sure = new Map<number, OfStep>();
      const say = (between: ReadonlyMap<number, OfStep>, as: (of: OfStep) => Said) => {
        for (const [id, of] of between) {
          if (of !== "either" && as(of) === "own" && sure.get(id) !== "both") sure.set(id, of);
          const had = said.get(id);
          if (!had || SAID.indexOf(as(of)) < SAID.indexOf(had)) said.set(id, as(of));
        }
      };
      const given = (a: Arrow) => this.next(a).forEach((n) => say(this.between(a, n), (of) => (of === "made" || of === "both" ? "own" : of === "starts" ? "not" : of)));
      const started = (a: Arrow) => this.previous(a).forEach((p) => say(this.between(p, a), (of) => (of === "made" ? "not" : of === "unsaid" ? of : "own")));
      (side === "products" ? given : started)(arrow);
      this.reverses(arrow).forEach(side === "products" ? started : given);
      this.said.set(arrow, { ...this.said.get(arrow), [side]: (held = said) });
      this.sure.set(arrow, { ...this.sure.get(arrow), [side]: sure });
    }
    return held.get(s.ids[0]) ?? null;
  }

  /** What the steps on either side of a structure tell for certain of one they say is this arrow's own: `both`, or its alone. */
  private surely(arrow: Arrow, side: SideName, s: Placed): OfStep | undefined {
    return this.says(arrow, side, s) === "own" ? this.sure.get(arrow)?.[side]?.get(s.ids[0]) : undefined;
  }

  /**
   * Whether this arrow and `b` come out of one row of structures (or go into one), `s` and this arrow's `lead` in it: both stand in the
   * line of the one arrow, and the other starts from that row too, on along it or turned. A "+" says that both have what stands in it.
   */
  private outOfOne(arrow: Arrow, side: SideName, b: Arrow, s: Placed, lead: Placed): boolean {
    const inLine = (of: Arrow, ...row: (Placed | undefined)[]) => row.every((t) => t && this.fromLine(of, side, t.box) <= NEARER_BONDS * NOMINAL_BOND_LENGTH);
    return inLine(b, s, lead) || inLine(arrow, s, lead, this.allOf(b, side).taken[0]);
  }

  /** Whether `some` structures all stand in the line of one arrow this one goes on from (or that goes on from this one): in one row, and none in the row above or below. */
  private inLineWith(arrow: Arrow, side: SideName, ...some: Placed[]): boolean {
    const near = NEARER_BONDS * NOMINAL_BOND_LENGTH;
    return (side === "reactants" ? this.previous(arrow) : this.next(arrow)).some((b) => some.every((s) => this.fromLine(b, OTHER_SIDE[side], s.box) <= near));
  }

  /** Whether a structure is drawn one over the other with an arrow's `lead`, for a "+" to join to it: not where the scheme goes on round a corner, the next step's as it stands. */
  private inColumn(arrow: Arrow, side: SideName, s: Placed, lead: Placed): boolean {
    if (!this.oneOverOther(arrow, side, s.box, lead.box)) return false;
    return side === "reactants" || !this.next(arrow).some((n) => cornerBetween(arrow, n) && this.between(arrow, n).get(s.ids[0]) === "either");
  }

  /** Whether an arrow could take a structure on a side, what the steps beside it say is theirs aside: what it wants, that another may want too. */
  private wants(arrow: Arrow, side: SideName, s: Placed): boolean {
    if (!this.inAll(arrow, side, s)) return false;
    const own = this.allOf(arrow, side).taken.find((t) => t.of.includes(s.of[0]));
    return !!own && this.says(arrow, side, own) !== "not";
  }

  /**
   * Whether two arrows stand between the same structures - one reaction under two sets of conditions, one that goes and one crossed out,
   * an equilibrium drawn as two arrows - and so are not two rows: side by side, one way or against each other, with one structure
   * nearest both at each end; or, close together, at one end - at the other, one structure stands over another, nearer an arrow each.
   */
  private sideBySide(a: Arrow, b: Arrow): boolean {
    if (Math.abs(Math.sin(a.angle - b.angle)) > SIDE_BY_SIDE_TURN) return false;
    const first = (of: Arrow, name: SideName) => this.allOf(of, name).taken[0];
    const oneWay = Math.cos(a.angle - b.angle) > 0;
    const atTail = sameStructure(first(a, "reactants"), first(b, oneWay ? "reactants" : "products"));
    const atPoint = sameStructure(first(a, "products"), first(b, oneWay ? "products" : "reactants"));
    if (atTail && atPoint) return true;
    const off = Math.abs((b.x - a.x) * Math.sin(a.angle) - (b.y - a.y) * Math.cos(a.angle));
    const on = Math.abs((b.x - a.x) * Math.cos(a.angle) + (b.y - a.y) * Math.sin(a.angle));
    return (atTail || atPoint) && off <= SIDE_BY_SIDE_BONDS * NOMINAL_BOND_LENGTH * 1.01 && on < (a.length + b.length) / 2;
  }

  /** Whether one arrow is the other's reverse: side by side with it, against it. */
  private reverse(a: Arrow, b: Arrow): boolean {
    return Math.cos(a.angle - b.angle) < 0 && !headless(b) && this.sideBySide(a, b);
  }

  /**
   * How a structure stands between this arrow and the others that want it: this one's (`own`: none nearer, or as near); another's,
   * nearer that one's line; or `either`, as near the one as the other. No question, and this one's:
   * - of an arrow side by side with this one, between the same structures (`sideBySide`);
   * - beside the `lead`, the structure nearest this arrow's end, where that is nearest the other's too, on the same side: what stands
   *   with it starts both (two arrows out of A + B), or comes of both;
   * - what goes on from the step before to this one, or from this one to the next (`surely`), as the lead does and in line with it at
   *   that other arrow (`inLineWith`): round a corner too, and where another arrow starts from it as well;
   * - in line with this arrow, or as near its line as the lead, and on the other's other side: what one step makes the next starts from.
   * The nearest itself (no `lead` yet) is another's only where well nearer its line, on the same side. One nearer another's line may be
   * `beside` the lead: the other's, and as it is drawn this one's too (`columnWith`; and in one row that both come out of, `outOfOne`,
   * where the atoms do not say that this one has it, and it is no ion of the lead's salt).
   */
  private whose(arrow: Arrow, side: SideName, s: Placed, lead: Placed | null): "own" | "another's" | "either" | "beside" {
    const sure = lead && this.surely(arrow, side, s);
    if (lead && sure === "both" && this.inLineWith(arrow, side, s, lead)) return "own";
    const own = this.fromLine(arrow, side, s.box);
    const inLine = !lead || own <= NEARER_BONDS * NOMINAL_BOND_LENGTH || this.asNear(arrow, side, s, lead);
    let nearest = Infinity;
    let alike = false;
    let shared = false;
    let goesOn: Arrow | null = null;
    for (const { b, name, off } of this.linesBy(s.box)) {
      // (one whose line is farther off changes nothing, and what it wants is not asked: on a page of many rows, most of them)
      if (off > own + NEARER_BONDS * NOMINAL_BOND_LENGTH) break;
      if (b.id === arrow.id || (name !== side && inLine) || (off >= nearest && (alike || name !== side)) || !this.wants(b, name, s)) continue;
      if ((lead && name === side && sameStructure(this.allOf(b, name).taken[0], lead)) || this.sideBySide(arrow, b)) continue;
      // (between the two steps, and this one's as told there: round a corner it may stand in the other's line)
      if (name !== side && cornerBetween(arrow, b) && this.says(b, name, s) === "either" && this.says(arrow, side, s) === "own") continue;
      if (off < nearest) [nearest, goesOn] = [off, b];
      if (name === side) alike = true;
      if (lead && name === side && this.outOfOne(arrow, side, b, s, lead)) shared = true;
    }
    const nearer = (own - nearest) / NOMINAL_BOND_LENGTH;
    if (!lead) return nearer > FIRST_NEARER_BONDS ? "another's" : "own";
    if (shared) return sure || this.salted(arrow, [s, lead]).length === 1 ? "own" : "beside";
    if (nearer > NEARER_BONDS) return !alike && goesOn && this.columnWith(arrow, side, s, lead, goesOn) ? "beside" : "another's";
    return nearer >= -NEARER_BONDS ? "either" : "own";
  }

  /**
   * Whether a structure that arrow `b` goes on from (or comes to, before this one) may be this arrow's as well: two products drawn one
   * over the other, the one in this arrow's line going no farther and the other going on. Not where the drawing shows two rows: the
   * lead goes on by an arrow of its own, or has another beside it in the row; or `b` runs another way, or begins before this one ends.
   */
  private columnWith(arrow: Arrow, side: SideName, s: Placed, lead: Placed, b: Arrow): boolean {
    if (!beside(s.box, lead.box) || !this.oneOverOther(arrow, side, s.box, lead.box, true)) return false;
    const past = (p: Pt) => (side === "products" ? alongOf(arrow, p) - arrow.length : -alongOf(arrow, p));
    const other = OTHER_SIDE[side];
    const { from, to } = arrowEnds(b);
    const [near, far] = side === "products" ? [from, to] : [to, from];
    if (past(near) < 0 || past(far) < past(near) - NEARER_BONDS * NOMINAL_BOND_LENGTH || this.all(b, other).some((t) => past(middleOf(t.box)) < 0)) return false;
    if (this.others(arrow).some((c) => c !== b && !headless(c) && !this.sideBySide(arrow, c) && sameStructure(this.allOf(c, other).taken[0], lead))) return false;
    return !this.inRow(arrow)[side].some((t) => t !== lead && this.fromLine(arrow, side, t.box) <= NEARER_BONDS * NOMINAL_BOND_LENGTH && !this.oneOverOther(arrow, side, t.box, lead.box));
  }

  private sides(arrow: Arrow): Record<SideName, Placed[]> {
    let held = this.taken.get(arrow);
    if (!held) {
      const back = this.readBack(arrow);
      const side = (name: SideName) => {
        // (an arrow and its reverse have the same two sides)
        if (back) return this.standing(arrow, name).filter((s) => this.sides(back)[OTHER_SIDE[name]].some((t) => sameStructure(s, t)));
        // (what the next step needs may be written before what this one gives)
        const nearest = this.allOf(arrow, name).taken[0];
        const begun = name === "products" && nearest && ["not", "either"].includes(this.says(arrow, name, nearest) ?? "") ? this.onward.get(arrow) : undefined;
        const elsewhere = (s: Placed, lead: Placed | null) => {
          if (this.reagentOf(arrow, name, s) !== "no" || this.whose(arrow, name, s, lead) !== "own" || (lead && this.offTheSum(arrow, name, s, lead))) return true;
          const says = this.says(arrow, name, s);
          return says === "either" || says === "unsaid";
        };
        const grown = this.grown(arrow, name, elsewhere, begun);
        const taken = grown.filter((s) => {
          const says = this.says(arrow, name, s);
          return says !== "not" && (says !== "either" || this.inColumn(arrow, name, s, grown[0]));
        });
        this.leads.set(arrow, { ...this.leads.get(arrow), [name]: taken[0] });
        // (in the order they are drawn along the arrow, as reactionRoles gives them)
        return this.standing(arrow, name).filter((s) => taken.includes(s));
      };
      held = { reactants: side("reactants"), products: side("products") };
      this.taken.set(arrow, held);
    }
    return held;
  }

  /** Whether a structure stands across an arrow's line from its `lead`, as near that end, and too far from it to be of one row: two that two arrows gave above and below, before a third. */
  private levelWith(arrow: Arrow, side: SideName, s: Placed, lead: Placed): boolean {
    if (this.inAll(arrow, side, s)) return false;
    const end = arrowEnds(arrow)[side === "reactants" ? "from" : "to"];
    const off = (t: Placed) => pointGap(t.box, end) / NOMINAL_BOND_LENGTH;
    const across = (t: Placed) => (middleOf(t.box).x - end.x) * Math.sin(arrow.angle) - (middleOf(t.box).y - end.y) * Math.cos(arrow.angle);
    if (!(off(s) < NEAR_BONDS && off(s) - off(lead) <= NEARER_BONDS && across(s) * across(lead) < 0)) return false;
    if ([s, lead].some((t) => this.fromLine(arrow, side, t.box) === 0) || this.reagentOf(arrow, side, s) !== "no") return false;
    return !this.others(arrow).some((b) => standsBetween(b, { x0: end.x, x1: end.x, y0: end.y, y1: end.y }, s.box));
  }

  /**
   * Whether a structure stands off the row of an arrow's `lead`, where that row is written as a sum along the arrow, a "+" between the lead
   * and another in it: with only space between, a row above or below that is no part of the sum.
   */
  private offTheSum(arrow: Arrow, side: SideName, s: Placed, lead: Placed): boolean {
    if (!this.pluses.length || this.asNear(arrow, side, s, lead)) return false;
    return this.standing(arrow, side).some((t) => t !== s && t !== lead && this.asNear(arrow, side, t, lead) && plusJoins(t.box, lead.box, this.pluses, this.page().all));
  }

  /** Whether a "+" stands between a structure and one of an arrow's own, too far off the middle to say that it joins them. */
  private plusOffMiddle(arrow: Arrow, side: SideName, s: Placed): boolean {
    return this.sides(arrow)[side].some((t) => plusJoins(s.box, t.box, this.pluses, this.page().all, PLUS_MIDWAY_BONDS) && !plusJoins(s.box, t.box, this.pluses, this.page().all) && !this.cutBy(s.box, t.box).some((b) => b.id !== arrow.id));
  }

  /** Two structures, one above an arrow's line and one below, with a "+" between them at that end, but too far off the middle to say that it joins them. */
  private roundPlus(arrow: Arrow, side: SideName): Placed[] {
    const { from, to } = arrowEnds(arrow);
    const end = side === "reactants" ? from : to;
    const near = NEAR_BONDS * NOMINAL_BOND_LENGTH;
    const { all } = this.page();
    const pluses = this.pluses.filter((p) => Math.hypot(p.x - end.x, p.y - end.y) < near);
    if (!pluses.length) return [];
    const at = alongOf(arrow, end);
    const here = all.filter(({ box }) => Math.abs(alongOf(arrow, middleOf(box)) - at) < near && !this.cutBy({ x0: end.x, x1: end.x, y0: end.y, y1: end.y }, box).some((b) => b.id !== arrow.id));
    const above = (s: Placed) => acrossOf(arrow, middleOf(s.box)) > 0;
    return here.filter((s) => here.some((t) => above(s) !== above(t) && plusJoins(s.box, t.box, pluses, all, PLUS_MIDWAY_BONDS)));
  }

  /**
   * What an arrow that starts a row goes on from: the last compound of the row above, where it points right with nothing before it in its
   * row, no compound and no arrow; where that row reaches farther right than this one's start and ends in one compound, that no arrow starts from; and where it is no farther above than
   * it is long. Null where the drawing does not say so.
   */
  private fromAbove(arrow: Arrow): Placed | null {
    const level = (b: Arrow) => Math.cos(b.angle) > 0 && Math.abs(Math.sin(b.angle)) * b.length <= ROW_BONDS * NOMINAL_BOND_LENGTH;
    const inOne = (b: Arrow, c: Arrow) => Math.abs(b.y - c.y) <= ROW_BONDS * NOMINAL_BOND_LENGTH;
    if (!level(arrow) || headless(arrow) || this.sides(arrow).reactants.length || !this.sides(arrow).products.length) return null;
    const { from } = arrowEnds(arrow);
    if (this.others(arrow).some((b) => inOne(b, arrow) && b.x < arrow.x)) return null;
    if (this.page().all.some(({ box }) => box.y0 <= from.y && box.y1 >= from.y && middleOf(box).x < from.x)) return null;
    const above = this.others(arrow).filter((b) => b.y > arrow.y && !inOne(b, arrow) && !headless(b));
    const nearest = above.reduce<Arrow | null>((best, b) => (best && best.y <= b.y ? best : b), null);
    const row = nearest ? above.filter((b) => inOne(b, nearest)) : [];
    if (!row.length || !row.every(level)) return null;
    const last = row.reduce((best, b) => (b.x > best.x ? b : best));
    const [end, ...more] = this.sides(last).products;
    if (!end || more.length || this.unsaid(last).left.length || this.arrows.some((b) => this.sides(b).reactants.some((s) => sameStructure(s, end)))) return null;
    const long = end.box.x1 - Math.min(...row.map((b) => arrowEnds(b).from.x));
    return from.x < arrowEnds(last).to.x && last.y - arrow.y < long ? end : null;
  }

  /** The arrow whose reverse this one is, that is read for both: the first drawn of them. */
  private readBack(arrow: Arrow): Arrow | undefined {
    return this.arrows.slice(0, this.arrows.indexOf(arrow)).find((b) => this.reverse(arrow, b));
  }

  /**
   * The structures an arrow leaves out that the drawing does not say are another's: `left`, for a "+" to join to its own - those as near
   * another arrow, that no arrow has, those in a column with its own that another arrow goes on from, and those in one row with its own
   * that another arrow comes out of, one drawn as near that end as its own on the other side of the arrow's line (`levelWith`), one a "+" well off the middle may join to its own (`plusOffMiddle`), and one off the row of a sum that its own is in (`offTheSum`); and `either`, between this arrow and the next, which has them, made by this step or only used by
   * that one.
   */
  private unsaid(arrow: Arrow): Record<"left" | "either", Placed[]> {
    const back = this.readBack(arrow);
    if (back) return this.unsaid(back);
    const out: Record<"left" | "either", Placed[]> = { left: [], either: [] };
    const has = (b: Arrow, s: Placed) => Object.values(this.sides(b)).some((side) => among(this.setOf(side), s));
    for (const name of ["reactants", "products"] as const) {
      const lead = this.leads.get(arrow)?.[name] ?? null;
      if (!this.sides(arrow)[name].length) for (const s of this.roundPlus(arrow, name)) if (!this.arrows.some((b) => among(this.setOf(this.sides(b)[name]), s))) out.left.push(s);
      if (!this.sides(arrow)[name].length || !lead) continue;
      const own = new Set<Placed>();
      const left: Placed[] = [];
      for (const s of this.standing(arrow, name)) {
        const unasked = () => !this.arrows.some((b) => among(this.setOf(this.sides(b)[name]), s));
        if (this.levelWith(arrow, name, s, lead) && unasked()) left.push(s);
        else if (!has(arrow, s) && this.reagentOf(arrow, name, s) !== "another's" && this.plusOffMiddle(arrow, name, s) && unasked()) left.push(s);
        if (!this.wants(arrow, name, s) || has(arrow, s)) continue;
        const [says, whose] = [this.says(arrow, name, s), this.whose(arrow, name, s, lead)];
        if (says === "either" && !this.inColumn(arrow, name, s, lead)) out.either.push(s);
        else if (says === "either" || whose === "beside") left.push(s);
        else if ((says === "unsaid" || whose === "either" || this.reagentOf(arrow, name, s) === "either") && !this.arrows.some((b) => has(b, s))) left.push(s);
        else if (whose === "own" && this.offTheSum(arrow, name, s, lead)) {
          if (unasked()) left.push(s);
        } else if (whose === "own" && says !== "unsaid") own.add(s);
      }
      // (its own, but standing on from one left out: not reached without it)
      if (own.size && left.length) for (const { s } of this.byDistance(arrow, name)) if (own.has(s) && left.some((t) => beside(s.box, t.box))) left.push(s);
      out.left.push(...left);
    }
    // (one that either end could take, once)
    return { ...out, left: [...new Set(out.left)] };
  }
}

/**
 * What an arrow's reaction is: its reactants and its products, each structure by its atoms' ids; and the structures left out of it as
 * the drawing does not say whose they are - `left`, to be joined to its own with a "+"; `either`, taken by the next step, that this one
 * may have made too, and for each of those `how` it is drawn where it did. `doubted`, of its reactants: those the step before may
 * have made, in whose `either` they are.
 */
export type ArrowReaction = { reactants: number[][]; /** Its one reactant is the last compound of the row above: nothing stands at its tail. */ fromAbove: boolean; products: number[][]; left: number[][]; either: number[][]; doubted: number[][]; /** Its sides, and `left`, as the compounds they are: a salt drawn as its ions one (worked out where it is asked). */ compounds: () => Record<SideName | "left", number[][]>; /** (worked out where it is asked) */ how: () => (HowTaken | null)[] };

/**
 * How a structure between two arrows, read as the next step's, is drawn to be read as what the first one makes: at a `place` by the
 * product with a "+" between them; or, `instead` of the structures read as the product, those drawn over the next arrow. `gap`: the
 * row then wants closing up, for the arrows to reach what is left in it.
 */
export type HowTaken = { place: "under" | "over" | "beside" | "to the left of" | "to the right of"; gap: boolean; instead: number[][] | null };

/** Where beside its product an arrow has another with a "+": across the row; round a corner, on the side away from the next arrow. */
function placeOf(arrow: Pick<Arrow, "angle">, next: Pick<Arrow, "angle">): HowTaken["place"] {
  const upright = (a: Pick<Arrow, "angle">) => Math.abs(Math.sin(a.angle)) > Math.SQRT1_2;
  if (!cornerBetween(arrow, next)) return upright(arrow) ? "beside" : "under";
  if (upright(next)) return Math.sin(next.angle) < 0 ? "over" : "under";
  return Math.cos(next.angle) > 0 ? "to the left of" : "to the right of";
}

/** Whether an arrow's `end` reaches a structure along a row (as `grown`): the nearest to it, and those standing on from that one. */
function reached(row: readonly Placed[], end: Pt, to: Placed): boolean {
  const off = (s: Placed) => pointGap(s.box, end);
  const nearest = [...row].sort((p, q) => off(p) - off(q))[0];
  if (!nearest || off(nearest) >= NEAR_BONDS * NOMINAL_BOND_LENGTH) return false;
  const on = [nearest];
  for (const s of on) on.push(...row.filter((t) => !on.includes(t) && beside(s.box, t.box)));
  return on.includes(to);
}

/** Whether a scheme goes round a corner from one arrow to the next. */
const cornerBetween = (arrow: Pick<Arrow, "angle">, next: Pick<Arrow, "angle">): boolean => Math.cos(next.angle - arrow.angle) < Math.cos(CORNER_TURN);

const NO_CYCLES: readonly Ring[] = [];
/** The page's arrows as last read, by its drawing. */
const sidesRead = new WeakMap<Model, { arrows: readonly Arrow[]; sides: ArrowSides }>();

/**
 * The structures an arrow's reaction is, read beside the page's other arrows (`arrows`): its reactants, the structure nearest its tail
 * and those standing on from it one after another away from the arrow (a "+" between them); its products, likewise from its point.
 * By atom id, each structure's atoms; empty sides where nothing stands near. Not of it:
 * - reagents written over or under it - or over or under another arrow;
 * - a structure beyond another arrow: in A -> B -> C, the first arrow's product is B alone, however near C stands;
 * - of what stands between its point and the next arrow's tail beside the structure that goes on, what the next step uses: in
 *   A -> B + R -> C, R is the second arrow's, which has B and R for its reactants; in A + B -> C + W -> D, W is the first's, that made it
 *   (lib/chem/betweenSteps, by the atoms drawn). Where they do not say, the next arrow has it, and it is given as `either`, to be said;
 * - a structure nearer another arrow's line - another row of the scheme - unless a "+" joins it to one of this arrow's;
 * - a compound on a catalytic cycle (`cycles`), but for one the arrow leads to, or from (`offCycles`);
 * - of an arrow that starts a row, nothing at its tail, the reactant is the last compound of the row above (`fromAbove`);
 * - one as near another arrow's line as this one's, with no "+" to say whose it is: no arrow's, and given as `left`, to be said - as is
 *   the one of two products drawn one over the other that another arrow goes on from, this arrow level with the one that goes no farther.
 * An arrow and its reverse, an equilibrium drawn as two arrows, have the same two sides. A dipole arrow, drawn by one molecule, is passed
 * over as if it were not there (lib/chem/reactionScheme `betweenStructures`). Another with several heads is an arrow to each of them
 * (lib/chem/arrowBranches `headArrows`); one with several itself is read a head at a time, `reactionsRead`, here only by its own line.
 */
export function reactionOf(model: Model, arrow: Arrow, pluses: readonly Plus[], arrows: readonly Arrow[], counted: AtomsCounted, cycles?: readonly Ring[]): ArrowReaction {
  const each = arrows.filter(betweenStructures);
  if (headsOf(arrow) > 1) return new ArrowSides(model, each.flatMap((b) => (b.id === arrow.id ? [b] : headArrows(b))), pluses, counted, cycles).of(arrow);
  let read = sidesRead.get(model);
  if (!read || read.arrows !== arrows || read.sides.pluses !== pluses || read.sides.cycles !== (cycles ?? NO_CYCLES)) {
    read = { arrows, sides: new ArrowSides(model, each.flatMap(headArrows), pluses, counted, cycles ?? NO_CYCLES) };
    sidesRead.set(model, read);
  }
  return read.sides.of(arrow);
}

/**
 * An arrow's reactions, each with its two sides as `reactionOf` reads them beside the page's other arrows: its own - or, of one with several
 * heads, one to each head, in the order the heads lie, in the drawing that head's is read in (lib/chem/arrowBranches `reactionsOf`).
 */
export function reactionsRead<M extends Model, A extends Arrow, Q extends Plus>(model: M, arrow: A, pluses: readonly Q[], arrows: readonly A[], counted: AtomsCounted, cycles?: readonly Ring[]): (HeadReaction<M, A, Q> & ArrowReaction)[] {
  const each = reactionsOf(model, arrow, pluses, arrows);
  return headsInOrder(arrow, NOMINAL_BOND_LENGTH / 2).map((head) => ({ ...each[head], ...reactionOf(each[head].model, each[head].arrow, each[head].pluses, each[head].arrows, counted, cycles) }));
}

/**
 * What is written over or under an arrow, its reagents: the molecules alongside it (lib/chem/reactionScheme `reactionRoles`), within
 * `REAGENT_BONDS` of the line its words are over, but for those that stand on a side (`onASide`, by atom id) or on a catalytic cycle; each with how far `off` that
 * line it stands, in bonds.
 */
export function writtenAlong(model: Model, arrow: Arrow, pluses: readonly Plus[], onASide: ReadonlySet<number>, cycles: readonly Ring[] = NO_CYCLES): { ids: number[]; off: number }[] {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const { from, to } = arrowEnds(wordsLine(arrow));
  return reactionRoles(model, arrow, pluses, NOMINAL_BOND_LENGTH)
    .reagents.filter((ids) => !ids.some((id) => onASide.has(id)))
    .map((ids) => ({ ids, box: boxAround(ids.map((id) => at.get(id)!).map(({ x, y }) => ({ x0: x, y0: y, x1: x, y1: y }))) }))
    .filter(({ box }) => !cycles.some((c) => onCycle(c, box, NOMINAL_BOND_LENGTH)))
    .map(({ ids, box }) => ({ ids, off: boxFromLine(box, from, to) / NOMINAL_BOND_LENGTH }))
    .filter((r) => r.off < REAGENT_BONDS);
}

/**
 * The compounds on an arrow's sides: at its tail, and past each of its heads - `loose`, of those, what stands by the one at the head with
 * only space between them, no "+". `left`: those that could be this arrow's or another's, on neither side, to be said.
 */
export type HeadSides = { reactants: number[][]; heads: { head: number; products: number[][]; loose: number[][] }[]; left: number[][]; fromAbove: boolean };

/**
 * The compounds on an arrow's sides as `reactionsRead` reads them, by their atoms' ids, a salt drawn as its ions one, each side in reading order (lib/chem/reactionScheme
 * `inReadingOrder`, a row half a bond high) where it is drawn: what stands at the tail of an arrow with several heads is before every
 * head, once, and the heads are in the order they lie.
 */
export function headSides(model: Model, arrow: Arrow, pluses: readonly Plus[], arrows: readonly Arrow[], counted: AtomsCounted, cycles?: readonly Ring[]): HeadSides {
  const read = reactionsRead(model, arrow, pluses, arrows, counted, cycles).map((r) => ({ ...r, ...r.compounds() }));
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const once = (of: number[][]) => [...new Map(of.map((ids) => [[...ids].sort((p, q) => p - q).join(), ids])).values()];
  const boxOf = (ids: readonly number[], of = at): Box => boxAround(ids.map((id) => of.get(id)!).map(({ x, y }) => ({ x0: x, y0: y, x1: x, y1: y })));
  const inOrder = (side: number[][]) => inReadingOrder(side, (ids) => middleOf(boxOf(ids)), NOMINAL_BOND_LENGTH / 2);
  const looseAt = (r: (typeof read)[number]): number[][] => {
    const { to } = arrowEnds(r.arrow);
    const drawn = new Map(r.model.atoms.map((a) => [a.id, a]));
    const all = r.products.map((ids) => ({ ids, box: boxOf(ids, drawn) })).sort((p, q) => pointGap(p.box, to) - pointGap(q.box, to));
    const joined = all.slice(0, 1);
    for (const j of joined) joined.push(...all.filter((s) => !joined.includes(s) && plusJoins(j.box, s.box, r.pluses, all)));
    return all.filter((s) => !joined.includes(s)).map((s) => s.ids);
  };
  const reactants = once(read.flatMap((r) => r.reactants));
  return {
    reactants: inOrder(reactants),
    heads: read.map((r) => ({ head: r.head, products: inOrder(r.products), loose: inOrder(looseAt(r)) })),
    left: inOrder(once(read.flatMap((r) => r.left))),
    fromAbove: read.some((r) => r.fromAbove),
  };
}
