/**
 * The stereoisomers of a structure, counted by Meno (foundation part 13, E): every way of giving a configuration to each place the
 * core's candidates leave open (perception/stereo/candidates: a centre, a double bond, a run of cumulated double bonds, by shape),
 * those given kept, each written by Meno's identity - the distinct identities are the stereoisomers, each with one way that makes
 * it. Dependent places fall out: a meso form's two writings, a centre that sets nothing, are one identity. A biaryl's axis is
 * none to give: only a drawing states one, so atropisomers are not counted (`NOT_COUNTED_AXES`, to say beside a count). A cage's
 * bridgeheads, a small fused bicycle's junctions (`tiesOf`), and two centres side by side whose bond's small rings leave them one
 * way round (`bondTies`), and a small ring joined to a bond a cage holds (./ringRoom `heldCis`) stand only one way to each other: each
 * set tied together is one place, the rest following; given the impossible way round, no count, said (`NOT_COUNTED_TIED`). Two sets in
 * one ring system are a place each where they hold the bridgeheads of two cages (`setsApart`: aconitine's), or one is a pair whose bond
 * parts the ring system (norbornene oxide's epoxide, on either face); else the ring system is tried in space both ways (./ringTried
 * `together`: homoadamantane's stand one way alone). What a ring system cannot take is left out, saying which (`leftOut`); a
 * stereoisomer not known to hold is kept, saying why (`Stereoisomer.unsure`). Centres of an AND or OR group are turned as one
 * (`isomersOfGroups`). A place that decides nothing whatever the rest (an isopropyl's CH, a cyclohexyl's) is given one way alone, by the
 * structure's symmetry (`decidesApart`), and makes no ways: a peptide with ten leucines and one centre open has two. Past
 * `ASSIGNMENTS_TRIED` ways of the rest, none is written and the answer says how many there were.
 */
import { hydrogensFolded } from "./perception/fold";
import { identity, type IdentityInput } from "./identity";
import { ASSIGNMENTS_TRIED, decidesApart, decidingBy, decidingWaitedBy, openDecidingBy, openPlaces, tiedPlaces, type Deciding, type OpenDeciding, type Tied } from "./isomerPlaces";
import { together } from "./ringTried";

export { NOT_COUNTED_CAGE, NOT_COUNTED_TIED, type Deciding, type OpenDeciding } from "./isomerPlaces";

/** The open places of `g`, those tied taken as one, sets that share a ring system tried in space. */
const tiedIn = (g: IdentityInput): Tied | { notCounted: string } => tiedPlaces(g, openPlaces(g), together);

/** One stereoisomer: its identity text and the structure, every open place given, that makes it - and, of one not known to hold in its rings, why (`unsure`). */
export type Stereoisomer = { text: string; input: IdentityInput; unsure?: string[] };

/**
 * What is said beside a count (`isomersOf`): what it leaves out - an axis no drawing states, and a bridged ring's in,in and out,out
 * forms, which share one configuration (bicyclo[4.4.1]undecane's: told apart by shape, never by a sense).
 */
export const NOT_COUNTED_AXES = "Atropisomers, and a bridged ring's in,in and out,out forms apart, are not counted";

/**
 * The stereoisomers of `input` (see the file's header), in the order of their identity texts, and whether every identity was
 * written in full (`identity`'s `complete`), the open places whose choice changes the compound (`Deciding`), and what is left out, each
 * way a ring system cannot take in words (`leftOut`) - or, past `most` ways, how many there were.
 */
export function isomersOf(
  input: IdentityInput,
  most = ASSIGNMENTS_TRIED,
): { isomers: Stereoisomer[]; complete: boolean; deciding: Deciding; leftOut: string[] } | { tooMany: number } | { notCounted: string } {
  const g = hydrogensFolded(input);
  // (a cage's bridgeheads, a small fused bicycle's junctions and centres held by their bond's rings stand only one way to each other
  //  (`tiesOf`, `bondTies`): each set of them tied together is one place, given one way or the other, the rest following; one given
  //  in a way the ring system cannot take, said)
  const tied = tiedIn(g);
  if ("notCounted" in tied) return tied;
  const { leftOut, unsure } = tied;
  const { open, base } = decidesApart(g, tied);
  const ways = 2 ** open.length;
  if (ways > most) return { tooMany: ways };
  const found = new Map<string, IdentityInput>();
  const texts: string[] = [];
  let complete = true;
  for (let way = 0; way < ways; way++) {
    const given = open.reduce((h, o, k) => o.set(h, (way & (1 << k)) === 0), base);
    const w = identity(given);
    complete &&= w.complete;
    texts.push(w.text);
    if (!found.has(w.text)) found.set(w.text, given);
  }
  const why = (made: IdentityInput) => [...new Set(unsure.flatMap((u) => (u.has(made) ? [u.why] : [])))];
  const isomers = [...found].map(([text, made]): Stereoisomer => ({ text, input: made, ...(why(made).length ? { unsure: why(made) } : {}) })).sort((p, q) => (p.text < q.text ? -1 : p.text > q.text ? 1 : 0));
  // (a place decides where some two ways that differ there alone wrote two identities)
  const deciding: Deciding = { atoms: [], bonds: [], runs: [] };
  open.forEach((o, k) => {
    if (!texts.some((t, way) => t !== texts[way ^ (1 << k)])) return;
    deciding.atoms.push(...(o.of.atoms ?? []));
    if (o.of.bond != null) deciding.bonds.push(o.of.bond);
    if (o.of.ends) deciding.runs.push(o.of.ends[0] < o.of.ends[1] ? [o.of.ends[0], o.of.ends[1]] : [o.of.ends[1], o.of.ends[0]]);
  });
  deciding.atoms.sort((p, q) => p - q);
  deciding.bonds.sort((p, q) => p - q);
  return { isomers, complete, deciding, leftOut };
}

/** The stereoisomers of a structure with AND or OR groups (`isomersOfGroups`): of each way of turning them, by which are `turned`, those its open places make - none, and `why`, where its rings cannot take it. */
export type GroupWay = { turned: number[]; isomers: Stereoisomer[]; why?: string };

/**
 * The stereoisomers of `input` whose AND and OR groups (`groups`: the atoms of each, all of them given) are each as drawn or turned over
 * as a whole: every way of turning them, the first group the lowest bit, each with what its open places make of it (`isomersOf`) - or,
 * past `most` ways in all, how many there were. Two ways that are one compound - a meso form's - are both given: which half each is, is
 * for who asks (Workspace/chem/groupHalves).
 */
export function isomersOfGroups(input: IdentityInput, groups: readonly (readonly number[])[], most = ASSIGNMENTS_TRIED): { ways: GroupWay[]; leftOut: string[] } | { tooMany: number } | { notCounted: string } {
  const turns = 2 ** groups.length;
  if (turns > most) return { tooMany: turns };
  const ways: GroupWay[] = [];
  const leftOut = new Set<string>();
  for (let way = 0; way < turns; way++) {
    const turned = groups.flatMap((_, k) => (way & (1 << k) ? [k] : []));
    const over = new Set(turned.flatMap((k) => groups[k]));
    const atoms = input.atoms.map((a, i) => (over.has(i) && a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a));
    const got = isomersOf(way ? { ...input, atoms } : input, Math.floor(most / turns));
    if ("tooMany" in got) return { tooMany: got.tooMany * turns };
    if ("notCounted" in got) {
      if (!way) return got;
      ways.push({ turned, isomers: [], why: got.notCounted });
      continue;
    }
    got.leftOut.forEach((x) => leftOut.add(x));
    ways.push({ turned, isomers: got.isomers });
  }
  return { ways, leftOut: [...leftOut] };
}

/**
 * One stereoisomer of `input` without the count: the first way `isomersOf` tries, every open place given its first way round (a
 * tied set as one place) - what is made of a structure with more ways than the count tries. Null where it is not counted.
 */
export function firstWayOf(input: IdentityInput): Stereoisomer | null {
  const g = hydrogensFolded(input);
  const tied = tiedIn(g);
  if ("notCounted" in tied) return null;
  const given = tied.open.reduce((h, o) => o.set(h, true), tied.base);
  return { text: identity(given).text, input: given };
}

/** ./isomerPlaces `decidingBy`, sets that share a ring system tried in space: what `openDeciding` is held to. */
export const decidingOf = (input: IdentityInput, most = ASSIGNMENTS_TRIED): Deciding | null => decidingBy(input, together, most);

/** ./isomerPlaces `openDecidingBy`, in the same way. */
export const openDeciding = (input: IdentityInput): OpenDeciding | null => openDecidingBy(input, together);

/** ./isomerPlaces `decidingWaitedBy`, in the same way. */
export const decidingWaited = (input: IdentityInput, pause: () => Promise<void>): Promise<OpenDeciding | null> => decidingWaitedBy(input, together, pause);

/**
 * Whether any place left open decides the compound (`openDeciding`'s not empty). Where that does not count, every candidate stays open
 * (chem/menoIsomers): yes.
 */
export function decidesAny(input: IdentityInput): boolean {
  const d = openDeciding(input);
  return !d || d.atoms.length + d.bonds.length + d.runs.length > 0;
}
