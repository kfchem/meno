/**
 * The places a structure leaves open for a configuration, those that stand only one way to each other taken as one, and which of them
 * decide the compound: what the count of stereoisomers (./isomers) starts from, and what the page asks as a bond is drawn. Nothing is tried
 * in space here: whether two sets of tied centres can stand both ways is asked of who is given for it (`Tried`; ./ringTried `together`
 * for the count). The page's own thread tries nothing: what would need it is asked of a worker (chem/decidingOff `decidingHere`).
 */
import { candidates } from "./perception/stereo/candidates";
import { hydrogensFolded } from "./perception/fold";
import { identity, placesOpen, type IdentityInput } from "./identity";
import { heldOnMetals, LONE_PAIR, tiesOf, volumeOfThree, type Tie } from "./perception/stereo/ties";
import { ringSystemsOf, sharesThreeAtoms, SMALL_RING, smallestRings } from "./perception/rings";
import { cageAtoms } from "./perception/cages";
import { partsOf } from "./perception/parts";
import { metal } from "./perception/elements";
import { bowlTrans, heldCis, notKnownTrans, partedBy, type Standing, type Together } from "./ringRoom";

/** Who says how two sets of tied centres of one ring system may stand to each other (./ringTried `together`), or null: each is taken to stand both ways. */
export type Tried = ((g: IdentityInput, system: readonly number[], one: Standing, other: Standing) => Together) | null;
const BOTH: Together = { as: "yes", turned: "yes" };

/**
 * The most ways of giving the open places their configurations `isomersOf` writes: two to the tenth, ten open places. MEASURED,
 * one machine: inositol's 64 ways in 79 ms; a cholesterol skeleton's 256 (its eight centres, 256 stereoisomers) in 0.7 s; ten
 * centres on a chain, 1024 ways, in 1.6 s. Past it the count grows twofold a place: worked out off the drawing's thread by
 * whoever asks, never on it.
 */
export const ASSIGNMENTS_TRIED = 1024;

/** A place `isomersOf` gives a configuration to - a centre by its atom - and how: up or down, cis or trans, one sense of an axis or the other; `of`, what it is in the structure. */
export type Open = { at?: number; neighbours?: readonly number[]; set: (g: IdentityInput, up: boolean) => IdentityInput; of: Place };

/** What an open place is in the structure: its centres (a set of tied ones, several), its double bond, or its run's two ends. */
type Place = { atoms?: readonly number[]; bond?: number; ends?: readonly [number, number] };

/**
 * The open places whose choice changes the compound (`isomersOf`): those where giving the other sense alone writes another identity
 * for at least one way of giving the rest - by atom, by bond, a run by its two ends (lowest first). A centre whose two senses are one
 * compound whatever the rest (methylcyclohexane's ring CH) is none; one that matters only with others (pentane-2,3,4-triol's C3, both
 * ring atoms of 1,4-dimethylcyclohexane) is one.
 */
export type Deciding = { atoms: number[]; bonds: number[]; runs: [number, number][] };

/** A way of standing not known to hold in a ring system: whether a structure, every place given, has it, and what it is, in words. */
export type Unsure = { has: (g: IdentityInput) => boolean; why: string };

/** What is left out of a count, by the rule that leaves it out: what no ring system of its kind can take. */
const LEFT_OUT = {
  cage: "a bridgehead turned into its cage",
  small: "a small ring joined trans",
  bond: "a small ring that could not close",
  metal: "a donor turned to the other side of its ring",
  space: "bridgeheads turned against each other, which their ring system does not take in space",
} as const;

/** Why a stereoisomer kept is not known to hold (`Stereoisomer.unsure`). */
const UNSURE = {
  trans: "a ring of three joined trans to a ring of six",
  bowl: "a ring of five joined trans in a bowl of three",
  space: "how the parts of its ring system stand to each other",
} as const;

/** What is said where a cage or a bridged system is left open (`isomersOf`): what the structure has, not how it is counted. */
export const NOT_COUNTED_CAGE = "Its stereoisomers are not counted: a cage or a bridged ring system in it has a configuration not given";

/** The places a structure leaves open once its ties are given (`tiedPlaces`): each, the structure with those given followed into the rest, what is left out, what of the rest is not known to hold, and whether some are tied by ./ringRoom, which the structure's symmetry alone does not know of (`byRoom`). */
export type Tied = { open: Open[]; base: IdentityInput; leftOut: string[]; unsure: Unsure[]; byRoom: boolean };

/**
 * The places `open` left once ties are given (`tiesOf`, `bondTies`, ./ringRoom `heldCis`): each set of tied centres one place - its first
 * given one way, the rest by their ties - and those given among them followed into the rest (`base`). Two sets in one ring system that
 * are not known to stand apart (`setsApart`, ./ringRoom `partedBy`) are asked of `tried`: one place where they stand one way alone. Where a given set is the impossible way round, none counted, said.
 */
export function tiedPlaces(g: IdentityInput, open: Open[], tried: Tried): Tied | { notCounted: string } {
  const ties = tiesOf(g);
  const openAt = new Map(open.flatMap((o) => (o.at != null ? [[o.at, o] as const] : [])));
  const neighboursOf = (at: number) => g.atoms[at].tetra?.neighbours ?? openAt.get(at)?.neighbours;
  // (a tie whose ends are both centres, given or open)
  const both = (t: Tie) => !!neighboursOf(t.a) && !!neighboursOf(t.b);
  // (and two centres side by side that the small rings through their bond hold one way round to each other - `bondTies` - and a small
  //  ring on a bond a cage holds, joined cis alone: ./ringRoom)
  const held = bondTies(g, neighboursOf);
  const cis = heldCis(g, ties).filter(both);
  // (an atom, or a tied set, that is no place but for how a drawing says a metal's donors stand is left ungiven: ./perception/stereo/open, rule 5)
  const onMetal = g.arrangements?.length || g.shaped?.length ? heldOnMetals(g, ties) : new Map<number, number>();
  const places = onMetal.size ? placesOpen(g) : null;
  const ownHand = (at: number) => !onMetal.has(at) || places!.centre(at) !== null;
  const choices = open.filter((o) => o.at == null || ownHand(o.at));
  const usable = [...ties.filter(both), ...held, ...cis];
  const tiedAlready = new Set(usable.map((t) => pairKey(t.a, t.b)));
  const notKnown = (ts: readonly Tie[], why: string): Unsure[] => ts.flatMap((t) => (both(t) && !tiedAlready.has(pairKey(t.a, t.b)) ? [{ has: (h: IdentityInput) => broken(h, t), why }] : []));
  const unsure: Unsure[] = [...notKnown(notKnownTrans(g), UNSURE.trans), ...notKnown(bowlTrans(g), UNSURE.bowl)];
  if (!ties.length && !usable.length) return { open: choices, base: g, leftOut: [], unsure, byRoom: false };
  const leftOut = new Set<string>([
    ...ties.filter(both).map((t) => (t.metal != null ? LEFT_OUT.metal : t.ta.includes(t.b) ? LEFT_OUT.small : LEFT_OUT.cage)),
    ...held.map(() => LEFT_OUT.bond),
    ...cis.map(() => LEFT_OUT.small),
  ]);
  // (the sets tied together)
  const by = new Map<number, Tie[]>();
  for (const t of usable) for (const x of [t.a, t.b]) by.set(x, [...(by.get(x) ?? []), t]);
  // (each set's volumes, from one of it set one way: undefined where they cannot be one structure)
  const follow = (start: number, volume: 1 | -1): Map<number, 1 | -1> | undefined => {
    const got = new Map<number, 1 | -1>([[start, volume]]);
    const todo = [start];
    while (todo.length) {
      const x = todo.pop()!;
      for (const t of by.get(x) ?? []) {
        const [from, to, tf, tt] = t.a === x ? [t.a, t.b, t.ta, t.tb] : [t.b, t.a, t.tb, t.ta];
        const want = -volumeOfThree(neighboursOf(from)!, got.get(from)!, tf) as 1 | -1;
        const v = volumeOfThree(neighboursOf(to)!, want, tt);
        if (got.has(to)) {
          if (got.get(to) !== v) return undefined;
        } else {
          got.set(to, v);
          todo.push(to);
        }
      }
    }
    return got;
  };
  // (the sets, each with its volumes one way - turned over, all of them the other: ties that share a centre, joined - adamantane's,
  //  cubane's and twistane's each one)
  const sets: Map<number, 1 | -1>[] = [];
  const seen = new Set<number>();
  for (const x of by.keys()) {
    if (seen.has(x)) continue;
    const up = follow(x, 1);
    if (!up) return { notCounted: NOT_COUNTED_CAGE };
    for (const y of up.keys()) seen.add(y);
    sets.push(up);
  }
  // (a cage's centre with no tie to follow, the bridgehead across from it none - a bridgehead double bond's - is a set of its own)
  const caged = cageAtoms(g);
  for (const o of choices) if (o.at != null && caged.has(o.at) && !by.has(o.at)) sets.push(new Map([[o.at, 1]]));
  // (two sets in one ring system: each one place where they are known to stand apart - each a cage's bridgeheads, the cages two:
  //  aconitine's, gibberellic acid's, sesquinorbornene's; or one a pair whose bond parts the ring system: an epoxide on norbornane, on
  //  either face; else as the ring system lets them in space - one place where that is one way alone, homoadamantane's)
  const standing = (set: ReadonlyMap<number, 1 | -1>): Standing => new Map([...set].map(([at, volume]) => [at, { neighbours: neighboursOf(at)!, volume }]));
  const systems = sets.length > 1 ? systemsOf(g) : [];
  const systemOf = (set: ReadonlyMap<number, unknown>) => systems.find((sys) => sys.includes(set.keys().next().value!));
  for (let j = 0; j < sets.length; j++)
    for (let k = j + 1; k < sets.length; k++) {
      const [one, other] = [sets[j], sets[k]];
      const system = systemOf(one);
      if (!system || system !== systemOf(other) || setsApart(g, usable, [new Set(one.keys()), new Set(other.keys())])) continue;
      const pairs = [one, other].map((s) => [...s.keys()]).filter((s) => s.length === 2);
      if (pairs.some(([u, v]) => partedBy(g, system, u, v))) continue;
      const found = tried ? tried(g, system, standing(one), standing(other)) : BOTH;
      if (found.as === "no" || found.turned === "no") {
        leftOut.add(LEFT_OUT.space);
        if (found.as !== found.turned) {
          // (one place, the second set turned over where that is how the two stand)
          for (const [at, volume] of other) one.set(at, found.as === "no" ? (-volume as 1 | -1) : volume);
          sets.splice(k, 1);
          k = j;
        }
        continue;
      }
      const [p, q] = [[...one][0], [...other][0]];
      for (const [how, alike] of [["as", true], ["turned", false]] as const) {
        if (found[how] !== "not known") continue;
        const same = (h: IdentityInput, [at, volume]: readonly [number, 1 | -1]) => h.atoms[at].tetra?.volume === volume;
        unsure.push({ has: (h) => (same(h, p) === same(h, q)) === alike, why: UNSURE.space });
      }
    }
  const setVolumes = (h: IdentityInput, vs: ReadonlyMap<number, 1 | -1>, over: boolean): IdentityInput => ({
    ...h,
    atoms: h.atoms.map((a, i) => (vs.has(i) ? { ...a, tetra: { neighbours: neighboursOf(i)!, volume: over ? (-vs.get(i)! as 1 | -1) : vs.get(i)! } } : a)),
  });
  const inSet = new Set(sets.flatMap((s) => [...s.keys()]));
  let base = g;
  const left = choices.filter((o) => o.at == null || !inSet.has(o.at));
  for (const set of sets) {
    // (a set of tied centres: those given decide it; none given, one place)
    const given = [...set].find(([y]) => g.atoms[y].tetra);
    if (given) {
      const over = g.atoms[given[0]].tetra!.volume !== given[1];
      if ([...set].some(([y, v]) => g.atoms[y].tetra && (g.atoms[y].tetra!.volume !== v) !== over)) return { notCounted: NOT_COUNTED_TIED };
      base = setVolumes(base, set, over);
      continue;
    }
    const all = [...set.keys()];
    if (!all.some(ownHand)) continue;
    left.push({ at: all[0], set: (h, isUp) => setVolumes(h, set, !isUp), of: { atoms: all } });
  }
  return { open: left, base, leftOut: [...leftOut], unsure, byRoom: cis.length > 0 || leftOut.has(LEFT_OUT.space) };
}

/** Whether a tie does not hold in `g`, both its centres given: the way its ring system does not take, or is not known to. */
function broken(g: IdentityInput, t: Tie): boolean {
  const [a, b] = [g.atoms[t.a].tetra, g.atoms[t.b].tetra];
  return !!a && !!b && volumeOfThree(a.neighbours, a.volume, t.ta) === volumeOfThree(b.neighbours, b.volume, t.tb);
}

const pairKey = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);

/** The atoms of each ring system of `g`. */
function systemsOf(g: IdentityInput): number[][] {
  return ringSystemsOf(g.atoms.length, smallestRings(g.atoms.length, g.bonds.map((b) => [b.a, b.b] as const))).map((s) => [...s.atoms]);
}

/** `g` with no bond of a metal's: its ligands, each by itself, every atom in its place. */
function offMetals(g: IdentityInput): Pick<IdentityInput, "atoms" | "bonds"> {
  const isMetal = (i: number) => metal.has(g.atoms[i].el.replace(/[\^.].*$/, ""));
  return { atoms: g.atoms, bonds: g.bonds.filter((b) => !isMetal(b.a) && !isMetal(b.b)) };
}

/**
 * Whether the tied `sets` of `g` (joined by `ties`) are each one place apart from the others: none shares a ring system with another but
 * by a metal they are both on (`offMetals`: two ligands of one metal), or each that does holds bridgeheads of a cage - a group of rings
 * each sharing three atoms or more with another of them - and no cage of another set. A set's cages are those its bridgeheads' ties span
 * (a tie across a bridge, never one along a bond); two cages joined only by rings fused on a side, as aconitine's two are, stand either
 * way round to each other unless a bond's rings hold them (`bondTies`, already among `ties`).
 */
function setsApart(g: IdentityInput, ties: readonly Tie[], sets: readonly Set<number>[]): boolean {
  const rings = smallestRings(g.atoms.length, g.bonds.map((b) => [b.a, b.b] as const));
  const systemOf = new Map<number, number>();
  ringSystemsOf(g.atoms.length, rings).forEach((sys, k) => sys.atoms.forEach((a) => systemOf.set(a, k)));
  const group = rings.map((_, k) => k);
  const groupOf = (k: number): number => (group[k] === k ? k : (group[k] = groupOf(group[k])));
  rings.forEach((r, j) => rings.forEach((q, k) => k > j && sharesThreeAtoms(r, q) && (group[groupOf(k)] = groupOf(j))));
  const bonded = new Set(g.bonds.map((b) => `${Math.min(b.a, b.b)},${Math.max(b.a, b.b)}`));
  const cagesOf = sets.map((all) => {
    const cages = new Set<number>();
    for (const t of ties) {
      if (!all.has(t.a) || !all.has(t.b) || bonded.has(`${Math.min(t.a, t.b)},${Math.max(t.a, t.b)}`)) continue;
      const k = rings.findIndex((r) => r.includes(t.a) && r.includes(t.b));
      if (k >= 0) cages.add(groupOf(k));
    }
    return cages;
  });
  const systems = sets.map((all) => systemOf.get([...all][0]));
  const parts = partsOf(offMetals(g));
  const ligands = sets.map((all) => parts.findIndex((p) => p.atoms.includes([...all][0])));
  return sets.every((_, j) =>
    sets.every((_, k) => k <= j || systems[j] == null || systems[j] !== systems[k] || ligands[j] !== ligands[k] || (cagesOf[j].size > 0 && cagesOf[k].size > 0 && ![...cagesOf[j]].some((c) => cagesOf[k].has(c)))),
  );
}

/**
 * The ties of two centres side by side that the small rings through their bond hold one way round to each other. Along the bond,
 * each of one centre's three other groups stands across (anti) from one of the other's; a ring of `SMALL_RING` atoms or fewer through
 * the bond, with no shorter way across itself (no chord), turns about it by well under the third of a turn that would set its two
 * atoms beside the bond across from each other - so every such ring rules out the pairings that would. The six pairings are of two
 * kinds, one for each way round the two centres can stand to each other; where every pairing the rings leave is of one kind, the
 * centres are tied (aconitine's C5 to its C11 and C10 to its C9, ibogaine's indole-bearing carbon to its bridgehead). A tie as
 * `tiesOf` writes them: `ta` about `a`, `tb` about `b`, of opposite volumes.
 */
function bondTies(g: IdentityInput, neighboursOf: (at: number) => readonly number[] | undefined): Tie[] {
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const out: Tie[] = [];
  for (const b of g.bonds) {
    const [u, v] = [b.a, b.b];
    const nu = neighboursOf(u);
    const nv = neighboursOf(v);
    if (!nu || !nv) continue;
    // (each centre's three other groups, a hydrogen or lone pair written as its neighbours write it)
    const us = (nu.length === 3 ? [...nu, LONE_PAIR] : nu).filter((x) => x !== v);
    const vs = (nv.length === 3 ? [...nv, LONE_PAIR] : nv).filter((x) => x !== u);
    if (us.length !== 3 || vs.length !== 3) continue;
    // (the pairs - u's group i, v's group j - some small ring without a chord runs through: i ... j, by way of u-v)
    const ruled = new Set<string>();
    const walk = (i: number, path: number[]) => {
      const at = path[path.length - 1];
      const j = vs.indexOf(at);
      if (j >= 0 && chordless([u, ...path, v], around)) ruled.add(`${i},${j}`);
      if (path.length + 2 >= SMALL_RING) return;
      for (const n of around[at]) if (n !== u && n !== v && !path.includes(n)) walk(i, [...path, n]);
    };
    us.forEach((x, i) => x >= 0 && walk(i, [x]));
    // (the pairings left: i's partner `p[i]`, those that keep the turning order (even) and those that swap two (odd))
    const kinds = new Set(PAIRINGS.filter((p) => p.every((j, i) => !ruled.has(`${i},${j}`))).map((p) => PAIRINGS.indexOf(p) < 3));
    if (kinds.size !== 1) continue;
    // (seen along the bond, an even pairing has u's groups and v's turning opposite ways about their centres, as the volumes of a
    //  `tiesOf` tie: v's first two as they are; an odd one, alike: v's first two swapped)
    out.push({ a: u, b: v, ta: [v, us[0], us[1]], tb: kinds.has(true) ? [u, vs[0], vs[1]] : [u, vs[1], vs[0]] });
  }
  return out;
}

/** The six ways three groups pair with three: the three that keep their turning order first, then the three that swap two. */
const PAIRINGS = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
  [0, 2, 1],
  [2, 1, 0],
  [1, 0, 2],
];

/** Whether the ring `cycle` (its atoms in order) has no bond across it between two atoms not beside each other. */
function chordless(cycle: readonly number[], around: readonly (readonly number[])[]): boolean {
  const n = cycle.length;
  for (let p = 0; p < n; p++) for (let q = p + 2; q < n; q++) if (!(p === 0 && q === n - 1) && around[cycle[p]].includes(cycle[q])) return false;
  return true;
}

/**
 * What is said where a cage's bridgeheads, a small fused bicycle's junctions or centres held by their bond's rings are given in a way
 * their rings cannot take (`isomersOf`).
 */
export const NOT_COUNTED_TIED =
  "Not counted: its bridgeheads or ring junctions are given in a way the ring system cannot take (in,out, a small bicycle joined trans, or a small ring that could not close)";

/**
 * The open places whose choice changes the compound (`Deciding`, the same as `isomersOf`'s), found by witnesses without the whole
 * count: a place decides where some way of giving the others has it turned alone write another identity. First the first way
 * against each place turned alone from it (n + 1 identities: every place of an ordinary molecule settled); then, for the places
 * still without a witness only, the ways one turn away from the first, then the rest in order, each against the same way with that
 * place turned; a place with no witness after every way decides nothing - the longest case, every way written. Null where `isomersOf`
 * would not count: a cage left open, or past `most` ways - a way for every candidate, an isopropyl's CH among them. What the page asks
 * is `openDecidingBy`, which writes none; this is what that is held to.
 */
export function decidingBy(input: IdentityInput, tried: Tried, most = ASSIGNMENTS_TRIED): Deciding | null {
  const g = hydrogensFolded(input);
  const tied = tiedPlaces(g, openPlaces(g), tried);
  if ("notCounted" in tied) return null;
  const { open, base } = tied;
  const ways = 2 ** open.length;
  if (ways > most) return null;
  const texts = new Map<number, string>();
  const textOf = (way: number) => {
    const known = texts.get(way);
    if (known != null) return known;
    const t = identity(open.reduce((h, o, k) => o.set(h, (way & (1 << k)) === 0), base)).text;
    texts.set(way, t);
    return t;
  };
  const without = new Set(open.keys());
  const order = [0, ...open.map((_, k) => 1 << k)];
  for (let way = 1; way < ways; way++) if (way & (way - 1)) order.push(way);
  for (const way of order) {
    if (!without.size) break;
    for (const k of [...without]) if (textOf(way) !== textOf(way ^ (1 << k))) without.delete(k);
  }
  return decidingAmong(open.filter((_, k) => !without.has(k)));
}

/** The places `open` as `Deciding` lists them. */
export function decidingAmong(open: readonly Open[]): Deciding {
  const deciding: Deciding = { atoms: [], bonds: [], runs: [] };
  for (const { of } of open) {
    deciding.atoms.push(...(of.atoms ?? []));
    if (of.bond != null) deciding.bonds.push(of.bond);
    if (of.ends) deciding.runs.push(of.ends[0] < of.ends[1] ? [of.ends[0], of.ends[1]] : [of.ends[1], of.ends[0]]);
  }
  deciding.atoms.sort((p, q) => p - q);
  deciding.bonds.sort((p, q) => p - q);
  return deciding;
}

/** The places the candidates leave open in `g` (a structure with its plain hydrogens folded in), each as how to give it one way or the other. */
export function openPlaces(g: IdentityInput): Open[] {
  const around: number[][] = g.atoms.map(() => []);
  const order = new Map<string, number>();
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
    order.set(pair(b.a, b.b), b.order);
  }
  for (const a of around) a.sort((p, q) => p - q);
  // (a group on an end, besides `not` and the run's own double bonds)
  const groupOf = (end: number, not: number) => around[end].find((n) => n !== not && order.get(pair(end, n)) !== 2);
  const key = (xs: readonly number[]) => [...xs].sort((p, q) => p - q).join(",");
  const given = new Set([...(g.axes ?? []), ...(g.cumulated ?? [])].map((x) => key(x.atoms)));
  const out: Open[] = [];
  for (const c of candidates(g)) {
    if (c.kind === "centre") {
      const at = c.at;
      if (g.atoms[at].tetra) continue;
      const neighbours = [...around[at], ...((g.atoms[at].hs ?? 0) ? [-1] : [])];
      out.push({ at, neighbours, set: (h, up) => ({ ...h, atoms: h.atoms.map((a, i) => (i === at ? { ...a, tetra: { neighbours, volume: up ? 1 : -1 } } : a)) }), of: { atoms: [at] } });
    } else if (c.kind === "bond") {
      const k = c.at;
      const b = g.bonds[k];
      if (b.stereo) continue;
      const refs = [around[b.a].find((n) => n !== b.b)!, around[b.b].find((n) => n !== b.a)!] as const;
      out.push({ set: (h, up) => ({ ...h, bonds: h.bonds.map((x, i) => (i === k ? { ...x, stereo: { refs, cis: up } } : x)) }), of: { bond: k } });
    } else if (c.kind === "axis" || c.kind === "cumulated") {
      if (given.has(key(c.ends))) continue;
      const atoms = c.ends;
      const refs = [groupOf(atoms[0], -1)!, groupOf(atoms[1], -1)!] as const;
      const of = { ends: [atoms[0], atoms[1]] as const };
      if (c.kind === "axis") out.push({ set: (h, up) => ({ ...h, axes: [...(h.axes ?? []), { atoms, refs, sense: up ? 1 : -1 }] }), of });
      else out.push({ set: (h, up) => ({ ...h, cumulated: [...(h.cumulated ?? []), { atoms, refs, cis: up }] }), of });
    }
  }
  return out;
}

/** `Deciding` as `openDecidingBy` tells it: `cut` where a search ran out of steps, and some of the places may decide nothing. */
export type OpenDeciding = Deciding & { cut?: true };

/**
 * The open places of `input` whose choice changes the compound (`Deciding`), told by the structure's symmetry (./identity `placesOpen`,
 * the one answer to "is a configuration missing here?": docs/CIP.md, *Open places*), each set of tied centres as one place. No
 * stereoisomer is written, so the number of ways is no limit: a peptide of two hundred residues with every centre given leaves none
 * open, its Val's and Leu's isopropyl CH being no places. The same places as `decidingBy` finds by writing them. Null where `isomersOf`
 * would not count a cage left open; `cut` where the symmetry was not worked out in full.
 */
export function openDecidingBy(input: IdentityInput, tried: Tried): OpenDeciding | null {
  const g = hydrogensFolded(input);
  const tied = tiedPlaces(g, openPlaces(g), tried);
  if ("notCounted" in tied) return null;
  // (places ./ringRoom ties, which the symmetry does not know of: found by writing them, where they are few)
  if (tied.byRoom && 2 ** tied.open.length <= WRITTEN_MOST) return decidingBy(input, tried);
  const places = placesOpen(g);
  const left = tied.open.filter((o) => opensOne(g, places, o.of));
  return { ...decidingAmong(left), ...(left.length && !places.complete ? { cut: true as const } : {}) };
}

/**
 * The places of `tied` whose choice can change the compound, and the structure with every other given its first way: what is left to be given
 * both ways. All of them, where the structure's symmetry does not tell (`Tied.byRoom`) or was not worked out in full.
 */
export function decidesApart(g: IdentityInput, tied: Tied): Pick<Tied, "open" | "base"> {
  const { open, base, byRoom } = tied;
  if (byRoom || open.length < 2) return { open, base };
  const places = placesOpen(g);
  if (!places.complete) return { open, base };
  const left = open.filter((o) => opensOne(g, places, o.of));
  return { open: left, base: open.reduce((h, o) => (left.includes(o) ? h : o.set(h, true)), base) };
}

/** Whether a place is open by the structure's symmetry (`placesOpen`): of a set of tied centres, where one of them is. */
function opensOne(g: IdentityInput, places: ReturnType<typeof placesOpen>, { atoms, bond, ends }: Place): boolean {
  if (atoms) return atoms.some((at) => places.centre(at) === "open");
  if (ends) return places.bond(ends[0], ends[1]) === "open";
  return bond != null && places.bond(g.bonds[bond].a, g.bonds[bond].b) === "open";
}

/** The most ways `openDecidingBy` writes, of a structure whose places ./ringRoom ties. */
const WRITTEN_MOST = 64;

/** The most atoms, hydrogens not counted, of a structure told in less than a frame of the page (2 to 8 ms at a hundred, measured): `decidingWaitedBy` waits for nothing there. */
const AT_ONCE = 100;

/**
 * `openDecidingBy`, `pause` awaited before it and after where the structure is large (past `AT_ONCE`): the caller's thread given back, or
 * the answer given up where `pause` throws. A small one is told at once: a wait for a frame is many times what it takes to tell, and a
 * large set of small structures would wait for two of each.
 */
export async function decidingWaitedBy(input: IdentityInput, tried: Tried, pause: () => Promise<void>): Promise<OpenDeciding | null> {
  const large = input.atoms.filter((a) => a.el !== "H").length > AT_ONCE;
  if (large) await pause();
  const found = openDecidingBy(input, tried);
  if (large) await pause();
  return found;
}
