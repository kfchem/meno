/**
 * Where two groups at a place are alike - the one test every comparison of configurations asks (./compare `compared`, its `alike`), and
 * every reader that asks whether a wedge at an atom can say anything.
 *
 * Two groups at a place are alike where the structure, with every other configuration as read, maps one onto the other and keeps the
 * place: an automorphism (perception/symmetry `symmetryOrbits`: one that keeps every centre's sense and every double bond's side) that
 * holds the place's own atom, its partner across a double bond or an axis and that partner's groups, and the place's other groups, and
 * takes the one group onto the other. Such a swap turns the place over and changes nothing else, so a configuration there says nothing:
 * an isopropyl's CH, a ring carbon with two methyls, a CH=C(CH3)2's end, the middle carbon of a pentane-2,3,4-triol between two centres
 * of one sense. Two groups that only look alike are not: the middle carbon between an R and an S (a pseudoasymmetric centre, whose two
 * arms are mirror images, not one onto the other), and a ring carbon of a 1,4-disubstituted cyclohexane whose far carbon is given
 * (turning the near one makes the cis form trans). It is the same question identity's units answer by writing (lib/chem/identity
 * `unitsOf`), asked of the symmetry, with no writing.
 *
 * Asked of a structure's atoms by index, its hydrogens not drawn (`hs`) being groups of their own: two of them are always alike. The
 * classes of the constitution (`symmetryClasses`, which never part two atoms an automorphism joins) answer first where no two of the
 * groups share one. Two groups that each hang from the place alone - cut from it, no way back but through it - are alike where they
 * are one group: written out with the place's atom marked on each, their configurations with them, one text (`canonicalWritten`) - a
 * map of the one onto the other, the rest kept, is then the swap; none, and no map keeps the place and takes one onto the other. A
 * group goes on through a metal's pi ligand, as identity's does (./units `withStars`): a ferrocenyl is all of the ferrocene. Two
 * groups joined round it (a ring's two branches) are asked of a search of that ring and what hangs from it alone, all past the place
 * held; where they cannot stand alone, or that search or a text was not complete, of one search of the whole structure.
 *
 * Two end chalcogens of one element on a P, As, Sb, S, Se or Te - each bonded to nothing else, their bonds single or double - are alike
 * whatever their bonds, charges and hydrogens as drawn: they share them (../chalcogenEnds), so a phosphate diester's P, between its =O
 * and its O-H or O(-), is no centre, as identity's own units say (lib/chem/identity `unitsOf`).
 */
import { canonicalWritten, symmetryClasses, symmetryOrbits, type SymmetryInput } from "../symmetry";
import { endElement, endsCentre, sharingEnd } from "../chalcogenEnds";
import { runsThrough } from "./runs";
import { ofGroup, withStars } from "./units";
import type { Alike } from "./compare";

/**
 * The one test (`alikeIn`): whether two of the groups at `at` are alike, `besides` (its partner across a double bond, a cumulated run or
 * an axis) left out; and which pairs of them are, by atom (-1 a hydrogen not drawn), each pair once. `complete` is false once a search
 * asked has run out of steps before it found two groups alike: those it said were not may be. `atAGlance`: whether two groups at `at`
 * are alike by themselves, the whole not searched (`bareChains`, `ringOver`); no, and `pairs` may still find them so.
 */
export type AlikeTest = Alike & { pairs: (at: number, besides?: number) => (readonly [number, number])[]; complete: () => boolean; atAGlance: (at: number) => boolean };

/** The structure with no configuration at all: its constitution. */
const unconfigured = (g: SymmetryInput): SymmetryInput => ({
  atoms: g.atoms.map(({ tetra: _tetra, ...a }) => a),
  bonds: g.bonds.map(({ stereo: _stereo, ...b }) => b),
});

/**
 * Where two groups at a place of `g` are alike (see the file's header), the configurations `g` gives read with it. The place's own
 * configuration is not: a centre's own sense, a double bond's own side, a run's or an axis's own - its two senses are what is asked.
 */
export function alikeIn(g: SymmetryInput): AlikeTest {
  const near: { to: number; order: number }[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    if (b.a === b.b) continue;
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  let classes: number[] | null = null;
  const constitution = () => (classes ??= symmetryClasses(unconfigured(g)));
  const known = new Map<string, (readonly [number, number])[]>();
  let whole = true;
  const around = withStars(g);
  // (the atoms reached from `root` not through `at`: the group `root` begins, where it holds no more than `GROUP_MOST`)
  const hanging = (at: number, root: number): Set<number> | null => {
    const seen = new Set([root]);
    const todo = [root];
    while (todo.length) {
      for (const y of around[todo.pop()!]) {
        if (y === at || seen.has(y)) continue;
        if (seen.size >= GROUP_MOST) return null;
        seen.add(y);
        todo.push(y);
      }
    }
    return seen;
  };
  // (a group with `at` marked on it, bonded to it by `roots`, its configurations with it; null where one of them reaches past it)
  const alone = (at: number, roots: readonly number[], group: ReadonlySet<number>): SymmetryInput | null => {
    const atoms = [at, ...group];
    const index = new Map(atoms.map((a, i) => [a, i]));
    const out: SymmetryInput = {
      atoms: atoms.map((a, i) => {
        if (i === 0) return { el: "^\u0001at", hs: 0 };
        const { tetra, ...rest } = ofGroup(g.atoms[a], index);
        return tetra ? { ...rest, tetra: { ...tetra, neighbours: tetra.neighbours.map((m) => (m < 0 ? m : (index.get(m) ?? -2))) } } : rest;
      }),
      bonds: g.bonds.flatMap(({ stereo, ...b }) => {
        if (!index.has(b.a) || !index.has(b.b) || (b.a === at && !roots.includes(b.b)) || (b.b === at && !roots.includes(b.a))) return [];
        const bond = { ...b, a: index.get(b.a)!, b: index.get(b.b)! };
        return stereo ? [{ ...bond, stereo: { ...stereo, refs: stereo.refs.map((m) => index.get(m) ?? -2) as unknown as readonly [number, number] } }] : [bond];
      }),
    };
    const reaching = (xs: readonly number[]) => xs.some((m) => m === -2);
    if (out.atoms.some((a) => a.tetra && reaching(a.tetra.neighbours)) || out.bonds.some((b) => b.stereo && reaching(b.stereo.refs))) return null;
    for (const x of [...(g.axes ?? []), ...(g.cumulated ?? [])]) if (x.atoms.some((m) => group.has(m)) || x.refs.some((m) => group.has(m))) return null;
    // (which atoms are across from each other at one of its atoms - a metal's donors, those round SF4Cl2's S - with that atom: all of them are
    //  in the group, but for `at`)
    const arrangements = (g.arrangements ?? []).flatMap((x) => (group.has(x.metal) ? [{ metal: index.get(x.metal)!, pairs: x.pairs.map(([p, q]) => [index.get(p) ?? -2, index.get(q) ?? -2] as const) }] : []));
    if (arrangements.some((x) => x.pairs.some(reaching))) return null;
    const shaped = (g.shaped ?? []).flatMap((x) => (group.has(x.metal) ? [{ ...x, metal: index.get(x.metal)!, sites: x.sites.map((d) => index.get(d) ?? -2) }] : []));
    if (shaped.some((x) => reaching(x.sites))) return null;
    return { ...out, ...(arrangements.length ? { arrangements } : {}), ...(shaped.length ? { shaped } : {}), ...(g.alikeByFirst ? { alikeByFirst: true } : {}), ...(g.atomByAtom ? { atomByAtom: true } : {}) };
  };
  // (the text of the group `root` begins, alone; null where it cannot stand alone, or where the search was not complete)
  const textOf = (at: number, root: number, group: ReadonlySet<number>): string | null => {
    const own = alone(at, [root], group);
    const written = own && canonicalWritten(own);
    return written?.complete ? written.text : null;
  };
  // (whether a symmetry of the one group `x` and `y` both begin - a ring's two branches - takes the one onto the other, `at` and all
  //  past it held; null where it cannot stand alone, or was not told)
  const turnsOver = (at: number, x: number, y: number, group: ReadonlySet<number>): boolean | null => {
    const own = alone(at, [x, y], group);
    if (!own) return null;
    const index = [at, ...group];
    const { orbit, complete } = symmetryOrbits(own);
    return orbit[index.indexOf(x)] === orbit[index.indexOf(y)] || (complete ? false : null);
  };
  // (the atoms a configuration, an arrangement or a pi system names)
  let named: Set<number> | null = null;
  const naming = () =>
    (named ??= new Set([
      ...g.atoms.flatMap((a, i) => [...(a.tetra ? [i] : []), ...(a.pi?.length ? [i, ...a.pi] : [])]),
      ...g.bonds.flatMap((b) => (b.stereo ? [b.a, b.b, ...b.stereo.refs] : [])),
      ...[...(g.axes ?? []), ...(g.cumulated ?? [])].flatMap((x) => [...x.atoms, ...x.refs]),
      ...(g.arrangements ?? []).flatMap((x) => [x.metal, ...x.pairs.flat()]),
      ...(g.shaped ?? []).flatMap((x) => [x.metal, ...x.sites]),
    ]));
  // (whether the group `root` begins at `at` is a chain, branched or not, with no ring and nothing `naming` has)
  const bare = (at: number, root: number): boolean => {
    const todo = [[root, at]];
    const seen = new Set([at]);
    while (todo.length) {
      const [x, from] = todo.pop()!;
      if (seen.has(x) || naming().has(x)) return false;
      seen.add(x);
      for (const { to } of near[x]) if (to !== from) todo.push([to, x]);
    }
    return true;
  };
  // (two such chains whose first atoms share a class are one group: the classes of a chain with no ring tell it whole, however long)
  const bareChains = (at: number, x: number, y: number): boolean => {
    const order = (a: number) => near[at].find((e) => e.to === a)!.order;
    return constitution()[x] === constitution()[y] && order(x) === order(y) && bare(at, x) && bare(at, y);
  };
  const ringOver = (at: number, x: number, y: number): boolean => {
    if (constitution()[x] !== constitution()[y]) return false;
    const group = hanging(at, x);
    return !!group?.has(y) && !near[at].some(({ to }) => to !== x && to !== y && group.has(to)) && turnsOver(at, x, y, group) === true;
  };
  const atAGlance = (at: number): boolean => near[at].some(({ to: x }, i) => near[at].slice(i + 1).some(({ to: y }) => bareChains(at, x, y) || ringOver(at, x, y)));
  const pairs = (at: number, besides?: number): (readonly [number, number])[] => {
    if (at < 0 || at >= g.atoms.length) return [];
    const key = `${at},${besides ?? ""}`;
    const had = known.get(key);
    if (had) return had;
    // (the place's partner, and the atom its end runs on through toward it: an allene's middle carbon - neither is a group of `at`)
    const through = besides == null ? undefined : runsThrough(near[at], besides);
    const groups = near[at].map((e) => e.to).filter((x) => x !== besides && x !== through);
    const out: (readonly [number, number])[] = [];
    const hs = g.atoms[at].hs ?? 0;
    if (hs >= 2) out.push([-1, -1]);
    // (two ends of one element sharing their centre's double bonds, charges and hydrogens: alike as drawn, before any class is asked)
    const sharing = endsCentre(g.atoms[at].el) ? near[at].filter((e) => groups.includes(e.to) && sharingEnd(g.atoms[e.to], e.order, near[e.to].length)) : [];
    const ends = new Set<string>();
    for (let i = 0; i < sharing.length; i++)
      for (let j = i + 1; j < sharing.length; j++) {
        const [x, y] = [sharing[i].to, sharing[j].to];
        if (endElement(g.atoms[x].el) !== endElement(g.atoms[y].el)) continue;
        out.push([x, y]);
        ends.add(`${x},${y}`).add(`${y},${x}`);
      }
    const c = groups.some((x, i) => groups.slice(i + 1).some((y) => constitution()[x] === constitution()[y])) ? constitution() : null;
    if (c) {
      // (the place's own configuration left out: its two senses are what is asked)
      const own = (p: number, q: number) => (p === at && q === besides) || (p === besides && q === at);
      const left: SymmetryInput = {
        ...g,
        atoms: besides == null ? g.atoms.map(({ tetra, ...a }, i) => (i === at || !tetra ? a : { ...a, tetra })) : g.atoms,
        bonds: besides == null ? g.bonds : g.bonds.map(({ stereo, ...b }) => (own(b.a, b.b) || !stereo ? b : { ...b, stereo })),
        ...(g.cumulated ? { cumulated: g.cumulated.filter((x) => besides == null || !own(x.atoms[0], x.atoms[1])) } : {}),
        ...(g.axes ? { axes: g.axes.filter((x) => besides == null || !own(x.atoms[0], x.atoms[1])) } : {}),
      };
      // (the partner's own groups held where they are: the swap is to turn this end over, not the whole unit)
      const far = besides == null ? [] : near[besides].map((e) => e.to).filter((x) => x !== runsThrough(near[besides], at));
      // (an atom that stays where it is: the partner, its groups, the run between them, the place's other groups - asked per pair)
      const kept = new Set([...(besides == null ? [] : [besides]), ...(through == null ? [] : [through]), ...far]);
      let pair: readonly number[] = [];
      const held = (a: number) => kept.has(a) || (groups.includes(a) && !pair.includes(a));
      for (let i = 0; i < groups.length; i++)
        for (let j = i + 1; j < groups.length; j++) {
          const [x, y] = [groups[i], groups[j]];
          if (c[x] !== c[y] || ends.has(`${x},${y}`)) continue;
          pair = [x, y];
          if (bareChains(at, x, y)) {
            out.push([x, y]);
            continue;
          }
          // (each group alone where it hangs from `at`: alike where they write one text, not where they write two)
          const [gx, gy] = [hanging(at, x), hanging(at, y)];
          if (gx && gy && (gx.has(y) || [...gx].some((a) => held(a)) || [...gy].some((a) => held(a)))) {
            // (one part with the other, or holding an atom that stays where it is - the partner, another group: no map takes one
            //  onto the other but by a search; two parts, one holding an atom held, are never alike)
            if (!gx.has(y)) continue;
            const turned = [...gx].some((a) => held(a)) ? null : turnsOver(at, x, y, gx);
            if (turned) out.push([x, y]);
            if (turned != null) continue;
          } else if (gx && gy) {
            const [tx, ty] = [textOf(at, x, gx), textOf(at, y, gy)];
            if (tx && ty) {
              if (tx === ty) out.push([x, y]);
              continue;
            }
          }
          // (each atom held by a mark of its own, for this search only - after a "^", which every reader of an element takes off)
          const marks = new Map<number, string>([[at, "at"]]);
          if (besides != null) marks.set(besides, "far");
          far.forEach((f, k) => marks.set(f, `far${k}`));
          groups.forEach((o, k) => o !== x && o !== y && marks.set(o, `near${k}`));
          const marked = { ...left, atoms: left.atoms.map((a, k) => (marks.has(k) ? { ...a, el: `${a.el}^\u0001${marks.get(k)}` } : a)) };
          const { orbit, complete } = symmetryOrbits(marked);
          if (orbit[x] === orbit[y]) out.push([x, y]);
          else if (!complete) whole = false;
        }
    }
    known.set(key, out);
    return out;
  };
  return Object.assign((at: number, besides?: number) => pairs(at, besides).length > 0, { pairs, complete: () => whole, atAGlance });
}

/** The most atoms a group may hold to be written out on its own: a larger one is asked of the whole structure's search. */
const GROUP_MOST = 64;
