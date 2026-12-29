/**
 * The groups a drawing a plugin's reader gives has in brackets (docs/PLUGINS.md, *What brackets say*): what a file states of some of
 * the drawing's atoms - a repeat unit, a part there so many times, a component of a mixture - made here Meno's own mark on those atoms
 * (lib/chem/molecule `SgroupMark`), as a MOL file's are. What the mark means for a formula, a mass or a SMILES, and which of them cannot
 * be said, is then worked out as for any drawing with one (lib/chem/repeatCount). Meno draws the brackets of every kind there is here
 * (lib/chem/layout2d `bracketedGroups`), so the shapes a file drew them with are taken away. Pure.
 */
import type { SgroupMark } from "../chem/molecule";

/** The kinds of group, each as the mark it becomes. A part there a known number of times is drawn once with its count, as a repeat unit is: so it is one. */
export const GROUP_KINDS = {
  unit: { type: "SRU" },
  times: { type: "SRU" },
  monomer: { type: "MON" },
  mer: { type: "MER" },
  copolymer: { type: "COP" },
  alternating: { type: "COP", subtype: "ALT" },
  random: { type: "COP", subtype: "RAN" },
  block: { type: "COP", subtype: "BLO" },
  crosslink: { type: "CRO" },
  graft: { type: "GRA" },
  modification: { type: "MOD" },
  component: { type: "COM" },
  mixture: { type: "MIX" },
  formulation: { type: "FOR" },
  generic: { type: "GEN" },
  anyPolymer: { type: "ANY" },
} as const satisfies Record<string, Pick<SgroupMark, "type" | "subtype">>;
/** How a group's copies are joined, where it is not head to tail. */
export const GROUP_JOINED = { "head-to-head": "HH", either: "EU" } as const;
/** How many groups lie in one another. */
export const GROUPS_DEEP = 16;

/** A group as a reader gives it, its fields read: its atoms by id, what it is, its count as written, how its copies are joined, a component's place, round brackets, the group it lies in, and the brackets it is drawn with. */
export type GroupGiven = { id: number; atoms: number[]; kind: keyof typeof GROUP_KINDS; count?: string; joined?: keyof typeof GROUP_JOINED; order?: number; round?: true; in?: number; shapes?: number[] };
type ShapeGiven = { id: number; kind: string; word?: string };

/** The groups that lie in themselves, by however many others. */
function inThemselves(groups: readonly GroupGiven[], byId: ReadonlyMap<number, GroupGiven>): Set<GroupGiven> {
  const seen = new Set<GroupGiven>();
  const round = new Set<GroupGiven>();
  for (const g of groups) {
    const way: GroupGiven[] = [];
    let x: GroupGiven | undefined = g;
    while (x && !seen.has(x)) {
      seen.add(x);
      way.push(x);
      x = x.in === undefined ? undefined : byId.get(x.in);
    }
    const from = x ? way.indexOf(x) : -1;
    if (from >= 0) for (const y of way.slice(from)) round.add(y);
  }
  return round;
}

/**
 * The mark of each group on its atoms, by atom, numbered from `firstId`; the shapes taken away, each with the atoms its brackets are
 * round; and how many fields were dropped - or null, where the groups hold more than `most` atoms, one in several counted in each. A
 * group in another has its atoms in that one too, whether they are listed there or not: it is what lying in it says, and what a count
 * outside multiplies.
 */
export function groupsMarked(groups: readonly GroupGiven[], shapes: readonly ShapeGiven[], firstId: number, most: number): { marks: Map<number, SgroupMark[]>; taken: Map<number, number[]>; dropped: number } | null {
  let dropped = 0;
  const byId = new Map(groups.map((g) => [g.id, g]));
  const round = inThemselves(groups, byId);
  const within = new Map<GroupGiven, GroupGiven>();
  for (const g of groups) {
    if (g.in === undefined) continue;
    const outer = byId.get(g.in);
    if (outer && !round.has(g)) within.set(g, outer);
    else dropped++;
  }
  // (how deep each lies: 1, in none)
  const deep = new Map<GroupGiven, number>();
  for (const g of groups) {
    const way: GroupGiven[] = [];
    let x: GroupGiven | undefined = g;
    for (; x && !deep.has(x); x = within.get(x)) way.push(x);
    let n = x ? deep.get(x)! : 0;
    for (const y of way.reverse()) deep.set(y, ++n);
  }
  const atomsOf = new Map(groups.map((g) => [g, new Set(g.atoms)]));
  let held = groups.reduce((n, g) => n + g.atoms.length, 0);
  if (held > most) return null;
  // (the innermost first, so that each hands on what it was handed)
  for (const g of [...groups].sort((p, q) => deep.get(q)! - deep.get(p)!)) {
    const outer = within.get(g);
    if (!outer) continue;
    const its = atomsOf.get(outer)!;
    for (const id of atomsOf.get(g)!) {
      if (its.has(id)) continue;
      its.add(id);
      if (++held > most) return null;
    }
  }
  const idOf = new Map(groups.map((g, i) => [g, firstId + i]));
  const marks = new Map<number, SgroupMark[]>();
  const brackets = new Map(shapes.filter((s) => s.kind === "brackets").map((s) => [s.id, s]));
  const taken = new Map<number, number[]>();
  for (const g of groups) {
    const outer = within.get(g);
    const lies = outer && deep.get(g)! <= GROUPS_DEEP;
    if (outer && !lies) dropped++;
    const mark: SgroupMark = {
      id: idOf.get(g)!,
      ...GROUP_KINDS[g.kind],
      ...(g.count ? { label: g.count.trim() } : {}),
      ...(g.joined ? { connect: GROUP_JOINED[g.joined] } : {}),
      ...(g.round ? { bracketStyle: "paren" as const } : {}),
      ...(g.order ? { componentNumber: g.order } : {}),
      ...(lies ? { parent: idOf.get(outer)! } : {}),
    };
    const atoms = [...atomsOf.get(g)!];
    for (const id of atoms) {
      const had = marks.get(id);
      if (had) had.push(mark);
      else marks.set(id, [mark]);
    }
    for (const id of g.shapes ?? []) {
      const s = brackets.get(id);
      if (!s) dropped++;
      // (a word that is not its count stands nowhere in Meno's own: those brackets stay, and their word with them)
      else if (!s.word || s.word.trim() === mark.label) taken.set(id, [...(taken.get(id) ?? []), ...atoms]);
    }
  }
  return { marks, taken, dropped };
}
