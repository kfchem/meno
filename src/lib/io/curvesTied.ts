/**
 * The curved arrows of a drawing a plugin's reader gives (docs/PLUGINS.md, *Curved arrows*): a look alone - a line from a place to a
 * place, its heads, a point it passes - tied here to the atoms and bonds under its ends by the rule a person's pointer ties one by
 * (lib/chem/relationEnds), and made one of the two arrows Meno has on atoms (lib/chem/relation). With a head at one end it is an
 * electron-pushing arrow, from an atom or a bond to an atom, a bond or a gap; with one at both, an arrow between two atoms. One that
 * becomes neither is left out, and counted; one that does is Meno's arrow, near to the file's: said by its mark. Pure.
 */
import { NOMINAL_BOND_LENGTH } from "../chem/acs";
import { bendThrough, endBase, type PushEndAt } from "../chem/pushArrow";
import type { Ref } from "../chem/reference";
import { endsTaken, type Relation, type RelationShape } from "../chem/relation";
import { atomNear, partAt, pushTargetAt, sideOf } from "../chem/relationEnds";
import type { NotCarried } from "./drawingGiven";

type P = { x: number; y: number };
type AtomAt = { id: number; x: number; y: number };
type BondAt = { id: number; a: number; b: number };

/** A curved arrow as a file draws it: its two ends, which of them have heads (unsaid, the one at `to`), half a head or a whole one, a point its line passes about halfway, dashes, its colour. */
export type CurvedArrow = { id: number; from: P; to: P; heads?: readonly [boolean, boolean]; half?: true; through?: P; dash?: true; color?: string };

const L = NOMINAL_BOND_LENGTH;
/** How far from a place the rule looks for atoms (a gap's), and so the side of a square the drawing is looked up by. */
const SQUARE = 2.2 * L;
/** An end among more atoms than this within reach is on none of them: no drawing that can be read has so many, and each two are a gap looked at. */
const CROWD = 100;
/** The furthest a bend is from the line between its arrow's ends, in lengths of that line, as a relation keeps one. */
const BEND_MOST = 10;
const NOT_HOVERED = { atomId: null, bondId: null };

/** What lies within the rule's reach of a place, in the drawing's order: so that each arrow of many looks at a few atoms, not at all. */
function reachOf(atoms: readonly AtomAt[], bonds: readonly BondAt[]): (p: P) => { atoms: AtomAt[]; bonds: BondAt[] } {
  const squares = new Map<string, { atoms: Set<number>; bonds: Set<number> }>();
  const put = (p: P, kind: "atoms" | "bonds", i: number) => {
    const key = `${Math.floor(p.x / SQUARE)},${Math.floor(p.y / SQUARE)}`;
    if (!squares.has(key)) squares.set(key, { atoms: new Set(), bonds: new Set() });
    squares.get(key)![kind].add(i);
  };
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  atoms.forEach((a, i) => put(a, "atoms", i));
  bonds.forEach((b, i) => {
    const [u, v] = [atoms[index.get(b.a)!], atoms[index.get(b.b)!]];
    const steps = Math.max(1, Math.ceil((2 * Math.hypot(v.x - u.x, v.y - u.y)) / SQUARE));
    for (let k = 0; k <= steps; k++) put({ x: u.x + ((v.x - u.x) * k) / steps, y: u.y + ((v.y - u.y) * k) / steps }, "bonds", i);
  });
  return (p) => {
    const near = { atoms: new Set<number>(), bonds: new Set<number>() };
    const [i, j] = [Math.floor(p.x / SQUARE), Math.floor(p.y / SQUARE)];
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const at = squares.get(`${i + di},${j + dj}`);
        at?.atoms.forEach((x) => near.atoms.add(x));
        at?.bonds.forEach((x) => near.bonds.add(x));
      }
    if (near.atoms.size > CROWD) return { atoms: [], bonds: [] };
    // (a bond's own atoms with it, however far they are: its line is found by them)
    for (const x of near.bonds) for (const end of [bonds[x].a, bonds[x].b]) near.atoms.add(index.get(end)!);
    const inOrder = (s: ReadonlySet<number>) => [...s].sort((x, y) => x - y);
    return { atoms: inOrder(near.atoms).map((x) => atoms[x]), bonds: inOrder(near.bonds).map((x) => bonds[x]) };
  };
}

/** How each kind of tied arrow is said: what it is in the file, and what Meno draws, of one and of several. */
const SAID = {
  electrons: ["curved arrow", "curved arrows", "an electron-pushing arrow tied to what lies under its ends", "electron-pushing arrows tied to what lies under their ends"],
  dashed: ["dashed curved arrow", "dashed curved arrows", "an electron-pushing arrow, not dashed, tied to what lies under its ends", "electron-pushing arrows, not dashed, tied to what lies under their ends"],
  link: ["curved arrow with two heads", "curved arrows with two heads", "an arrow between the atoms under its ends", "arrows between the atoms under their ends"],
  halves: ["curved arrow with two half heads", "curved arrows with two half heads", "an arrow between the atoms under its ends, its heads whole", "arrows between the atoms under their ends, their heads whole"],
} as const;
const UNTIED = {
  nowhere: ["curved arrow with an end on no atom or bond", "curved arrows with an end on no atom or bond"],
  neither: ["curved arrow of a kind Meno does not draw", "curved arrows of a kind Meno does not draw"],
} as const;

/** The arrows Meno makes of `curves` on a drawing's atoms and bonds, numbered from `firstId`; and what is said of them: each tied, as something near what the file has, and those left out. */
export function curvesTied(curves: readonly CurvedArrow[], atoms: readonly AtomAt[], bonds: readonly BondAt[], firstId: number): { relations: Relation[]; notCarried: NotCarried[] } {
  if (!curves.length) return { relations: [], notCarried: [] };
  const within = reachOf(atoms, bonds);
  const atomOf = new Map(atoms.map((a) => [a.id, a]));
  const bondOf = new Map(bonds.map((b) => [b.id, b]));
  const placed = (e: Ref): PushEndAt | null => {
    if ("atom" in e) return { atom: atomOf.get(e.atom)!, clear: () => 0 };
    if ("bond" in e) return { bond: [atomOf.get(bondOf.get(e.bond)!.a)!, atomOf.get(bondOf.get(e.bond)!.b)!] };
    return "gap" in e ? { gap: [atomOf.get(e.gap[0])!, atomOf.get(e.gap[1])!] } : null;
  };
  const relations: Relation[] = [];
  const tied: Record<keyof typeof SAID, number[]> = { electrons: [], dashed: [], link: [], halves: [] };
  const untied: Record<keyof typeof UNTIED, number> = { nowhere: 0, neither: 0 };
  for (const c of curves) {
    const [atFrom, atTo] = c.heads ?? [false, true];
    const both = atFrom && atTo;
    // (from its tail to its head, whichever way round the file has it)
    const [s, e] = atFrom && !atTo ? [c.to, c.from] : [c.from, c.to];
    const [near, there] = [within(s), within(e)];
    const kind = both ? "link" : "electrons";
    const from = partAt(s, near.atoms, near.bonds, L);
    const to = both ? partAt(e, there.atoms, there.bonds, L) : pushTargetAt(e, NOT_HOVERED, there.atoms, there.bonds, L);
    if (!from || !to) {
      untied.nowhere++;
      continue;
    }
    if (!endsTaken(kind, [from, to])) {
      untied.neither++;
      continue;
    }
    const [a, b] = [endBase(placed(from)!), endBase(placed(to)!)];
    let shape: RelationShape;
    if (both) shape = { head: "filled", ...(c.dash ? { dash: true } : {}), ...(c.through ? { side: sideOf(a, b, c.through) } : {}) };
    else {
      const bend = c.through && bendThrough(a, b, c.through);
      const holds = bend && Math.abs(bend.along) < BEND_MOST && Math.abs(bend.out) < BEND_MOST;
      shape = { ...(c.half ? { half: true } : {}), ...(holds ? { bend } : {}) };
    }
    const id = firstId + relations.length;
    relations.push({ id, kind, ends: [from, to], ...(Object.keys(shape).length ? { shape } : {}), ...(c.color ? { color: c.color } : {}) });
    tied[both ? (c.half ? "halves" : "link") : c.dash ? "dashed" : "electrons"].push(id);
  }
  const which = (n: number) => (n === 1 ? 0 : 1);
  return {
    relations,
    notCarried: [
      ...(Object.keys(SAID) as (keyof typeof SAID)[]).flatMap((k): NotCarried[] => {
        const n = tied[k].length;
        return n ? [{ what: SAID[k][which(n)], count: n, how: "nearly", as: SAID[k][n === 1 ? 2 : 3], on: { relations: tied[k] } }] : [];
      }),
      ...(Object.keys(UNTIED) as (keyof typeof UNTIED)[]).flatMap((k): NotCarried[] => (untied[k] ? [{ what: UNTIED[k][which(untied[k])], count: untied[k], how: "left-out" }] : [])),
    ],
  };
}
