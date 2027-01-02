/**
 * A tree of ./grammar made into structures: every way its places allow where the name leaves one out (P-14.3.4), none chosen. Parent first,
 * then double and triple bonds, suffix or free valence (P-31.1.4), then the groups on it.
 */
import { hydratedCarotene } from "./carotenes";
import { everyLeast, mostPairs } from "../perception/matching";
import { valencesAt } from "../perception/hydrogens";
import { EPOXY } from "./table/fusion";
import { DEHYDRO } from "./table/naturalParents";
import { placed, symbolOf, type Isotope, type IsotopeMark } from "./isotopes";
import { BRIDGES, DIOXY, KETONE, KETONES_IN_USE } from "./table/stereoparents";
import { fragmentOf, structuresOf, type Fragment, type Row } from "./table";
import { RINGS_MEANT } from "./table/rings";
import { THIOPHENYL } from "./table/everyday";
import type { Cage } from "./cages";
import { letterIsOf, placesOf, type Hand3 } from "./stereoparents";
import type { Hand } from "./words";
import { hydronGone, isAlkyl, onParent, onRing, OverBudget, rowOnPhenyl } from "./grammar";
import { HYDRONATED, recharged, YLIUM } from "./ions";
import type { Centre, Ending, Group, Hydro, Item, Joint, Stereo, Whole } from "./grammar";
import { arrangements, benzenes, bondsOf, paired, understood } from "./rings";
import { meantPlace } from "./meantPlaces";
import type { Meant } from "./meantPlaces";
import * as say from "./refusals";

export type Atom = { el: string; charge: number; h: number; isotope?: number; /** Of a group before "perfluoro". */ hydrogensStay?: true };
export type Bond = { a: number; b: number; order: number };
/** What a name says of a configuration, for the atoms from `from` to `to`; `atom` and `next` where it gives the place. */
export type Mark = { label: string; locant: string; atom?: number; next?: number; from: number; to: number; /** Said before like parents, in one bracket for all of them. */ ofAll?: true; /** What is said is an isotope (./isotopes). */ isotope?: IsotopeMark };
/**
 * How a structure goes against the rules its name was read by: a place left out that had a choice, brackets left out, a place where groups
 * would have made the parent's chain longer (P-44.3), a ketone at a chain's end (P-64.1.1, P-66.6.1). "parted" and "beside": a group and the
 * acyl word right after it are read as two groups of one parent, which the rules ask for (P-16.5.1.1) and the names in use do not mean;
 * "beside" where a name could be meant so, and "apart" where it is the first thing meant. "word": the groups are on a word in use that
 * begins with an acyl word, as "acetylacetone". "branched": a group on the carbon with an alkyl group's free valence, as "1-methylpropyl", which the
 * preferred names have as "butan-2-yl" (P-29.3.2.1, P-29.3.2.2). "strung": two groups without brackets are both on what comes after them, where the first is meant
 * for the second, as in "carboxymethylamino". "spread": isotopes are said of the groups after them as well as of the parent, where they are
 * the nearest part's (P-82.2.1). "second" and "never": a group on an ethyl or a propyl group that N, O or S holds is not where general use has it
 * (./meantPlaces).
 */
export type Fault = "place" | "bracket" | "longer" | "terminal" | "aldehyde" | "parted" | "beside" | "apart" | "word" | "strung" | "branched" | "spread" | "moved" | "second" | "never";
export type Piece = {
  atoms: Atom[];
  bonds: Bond[];
  /** The atoms of each locant. */
  places: Map<string, number>;
  /** The parent's own atoms in the order of their locants: where a group without one may go. */
  open: number[];
  join: { atom: number; order: number } | null;
  /** Of what joins like parents: an atom for each of its free valences, their hydrogens still there. */
  arms?: number[];
  /** An unbranched chain held by its end: its length. */
  tail: number;
  /** The parent is a chain: its length. */
  chain: number;
  /** Of a chain: the atoms of its suffixes, free valences and multiple bonds, which the parent must hold whatever its length (P-44.1.1). */
  kept?: number[];
  /** Its places are all alike, or a locant left out means the first (P-14.3.4.2, P-31.1.4). */
  even: boolean;
  faults: ReadonlySet<Fault>;
  marks: Mark[];
  /** The oxygen atoms that take an ester's groups, and the locants of its acid groups. */
  esters: { atom: number; locant: string; /** The letter alone, where the parent has several such acids: "S" of "S1" (P-65.6.3.3.7.1). */ letter?: string }[];
  /** A ketone's carbon whose place was not given. */
  ketones: number[];
  /** The one of them that has a hydrogen, an aldehyde's until what links it to another of its kind is put there: "1,1'-(1,4-phenylene)bis(ethan-1-one)". */
  formyl?: number;
  /** Benzene's place for the one of two groups that an "o-", "m-" or "p-" is counted from. */
  first?: number;
  /** The amino acids in it by their own names: the centres of the L form, and the hand that was said. */
  /**
   * The steroids in it, its own parent first: the hands the name implies, the rings A to D, the sides said (`next`: the group a side is said
   * of, null for whatever is there beside the parent's own atoms) and, of its own parent only, the side each way of writing a place says.
   */
  steroids?: { own?: Map<string, string>; ends?: readonly number[]; open?: number[]; hands: Hand3[]; rings: number[][]; bonds: { a: number; b: number }[]; sides: { atom: number; next: number | null; side: string; locant: string }[] }[];
  acids?: { hand: Hand | null; /** It is no centre where two of its groups are alike. */ spatial?: true; centres: NonNullable<Fragment["centres"]> }[];
  /** The words in it that say a configuration by themselves. */
  words?: WordHands[];
  /** A group on a short chain without its place: how that place is meant where N, O or S holds the chain. */
  held?: Meant;
};
/**
 * A word with the configuration it says of its OWN structure (`f`, its atoms here from `from` on): `marks` are letters of that structure, not of what
 * the name makes of it. `on`: the atom a group's word is attached to. `related`: how its centres stand to each other only, each way a reading.
 */
export type WordHands = { f: Fragment; marks: Mark[]; key: string; related: boolean; /** What the name itself says at a place goes before the word. */ yields: boolean; from: number; on: number | null; across?: Row["across"] };

export const MOST_PIECES = 256;
/** Atoms put down for one name, over all its trees: what the building and the telling apart of its structures take time by. */
export const MOST_ATOMS = 30_000;
/** What stopped the building, with the place in the name. */
export class NotBuilt extends Error {
  /** `open`: the structure is made, and a sign without a place could stand at several of its places. */
  constructor(said: string, readonly at: number, readonly to: number, readonly open = false) {
    super(said);
  }
}

/** A parent held by `at`: a formyl carbon held there is no aldehyde's any more. */
const unended = (p: Piece, at: number): Piece => (at === p.formyl ? { ...p, faults: new Set([...p.faults].filter((f) => f !== "terminal" && f !== "aldehyde")) } : p);

const withFault = (f: ReadonlySet<Fault>, ...more: Fault[]): ReadonlySet<Fault> => (more.length ? new Set([...f, ...more]) : f);
/** Whether an atom of a chain, a saturated ring or a hydride can be named with a bonding number: two or more above its usual one, to its highest (P-14.1.2, P-14.1.3). */
/** The faults of a chain whose group's place general use says: that place is open no more. */
const meantFaults = (f: ReadonlySet<Fault>, meant: Meant): ReadonlySet<Fault> => withFault(new Set([...f].filter((x) => x !== "place")), ...(meant === "first" ? [] : [meant]));
const bondsHigher = (el: string, n: number): boolean => {
  const [usual, most = usual] = valencesAt(el);
  return n > usual && n <= most && (n - usual) % 2 === 0;
};
/** A ring or chain before its double bonds are set: `h` is what each atom would hold without any. */
type Bare = { atoms: Atom[]; bonds: Bond[]; locants: string[]; /** The bonds that can be double, where the last of them join rings. */ able?: number };
const bare = (els: string[], bonds: { a: number; b: number }[], locants = els.map((_, i) => String(i + 1))): Bare => {
  const atoms = els.map((el) => ({ el, charge: 0, h: bondsOf(el) }));
  for (const b of bonds) for (const x of [b.a, b.b]) atoms[x].h--;
  return { atoms, bonds: bonds.map(({ a, b }) => ({ a, b, order: 1 })), locants };
};
/** The place after one, with its primes: 6' after 5'. */
const oneOn = (locant: string) => locant.replace(/^\d+/, (n) => String(Number(n) + 1));
/** The numbers below `n` in every order. */
const orders = (n: number): number[][] => (n ? orders(n - 1).flatMap((o) => Array.from({ length: n }, (_, i) => [...o.slice(0, i), n - 1, ...o.slice(i)])) : [[]]);
/** Whether a letter can be said of its place at all: E and Z of a double bond in no ring, R and S of an atom with four others, one hydrogen at the most. `taken`: atoms that lose a hydrogen yet. */
const canSay = (p: Piece, { label, atom }: Mark, taken: readonly number[]): boolean => {
  const near = p.bonds.filter((b) => b.a === atom || b.b === atom);
  if (!/^[EZ]$/.test(label)) return near.every((b) => b.order === 1) && p.atoms[atom!].h - taken.filter((a) => a === atom).length < 2;
  const ring = (a: number, b: number) => {
    const seen = new Set([a]);
    for (const x of seen) for (const o of p.bonds) if ((o.a === x || o.b === x) && !(x === a && (o.a === b || o.b === b))) seen.add(o.a === x ? o.b : o.a);
    return seen.has(b);
  };
  return near.some((b) => b.order === 2 && !ring(b.a, b.b));
};
const round = (size: number, ring: boolean) => Array.from({ length: ring ? size : size - 1 }, (_, i) => ({ a: i, b: (i + 1) % size }));
/** Whether the groups on a ring differ once it is turned about its axis: on neither side of it, or alike on both, they do not. */
const lopsided = (ring: readonly string[], items: Group["items"], core: Group["core"]): boolean => {
  const on = ring.map((l) => [...items.flatMap((x, i) => (x.locants?.includes(l) ? [i] : [])), ...(core.end?.locants?.includes(l) ? ["end"] : [])].join());
  return on.join(";") !== on.slice().reverse().join(";");
};
const pieceOf = ({ atoms, bonds, locants }: Bare, more: Partial<Piece> = {}): Piece => ({ atoms: atoms.map((a) => ({ ...a })), bonds: bonds.slice(), places: new Map(locants.flatMap((l, i) => (l ? [[l, i] as [string, number]] : []))), open: locants.flatMap((l, i) => (l ? [i] : [])), join: null, tail: 0, chain: 0, even: false, faults: new Set(), marks: [], esters: [], ketones: [], ...more });
/** With the hydrogen of these acid groups gone: an anion. One whose hydrogen a group has taken has none to lose: "O5-methyl-L-glutamate". */
const freed = (p: Piece, lost: readonly number[]): Piece => ({ ...p, atoms: p.atoms.map((a, i) => (lost.includes(i) && p.bonds.filter((b) => b.a === i || b.b === i).length < 2 ? { ...a, h: 0, charge: -1 } : a)) });
/**
 * Whether a chain of `tail` atoms at place `k` of a chain makes a longer one with a part of it: that one is the parent (P-44.3), but only where it holds
 * all that the parent must (P-44.1.1). "2-ethylhexan-1-ol" has seven carbons in a row, and the OH is on none of them. An alkyl group's chain begins at
 * its free valence (P-29.3.2.1), so that "2-ethylhexyl" is right, and "1-methylpropyl" beside the preferred "butan-2-yl".
 */
function longerBy(p: Piece, tail: number, k: number): Fault | null {
  if (!tail || !p.chain) return null;
  const kept = p.kept ?? [];
  if (k + 1 + tail > p.chain && kept.every((a) => a <= k)) return "longer";
  if (p.chain - k + tail <= p.chain || !kept.every((a) => a >= k)) return null;
  return p.join && p.tail && !k ? "branched" : "longer";
}
/** Whether a group is held by an atom of a ring beside a double bond, as phenyl is. */
const arylic = (q: Piece): boolean => {
  const by = q.bonds.filter((b) => b.a === q.join!.atom || b.b === q.join!.atom);
  return q.atoms[q.join!.atom].el === "C" && by.length > 1 && by.some((b) => b.order === 2 && q.atoms[b.a].el === "C" && q.atoms[b.b].el === "C");
};
/** Whether an atom is an aldehyde's carbon, its hydrogen still on it. */
const aldehydic = (p: Piece, at: number) => p.atoms[at].el === "C" && p.atoms[at].h === 1 && !p.ketones.includes(at)
  && p.bonds.some((b) => b.order === 2 && (b.a === at || b.b === at) && p.atoms[b.a === at ? b.b : b.a].el === "O")
  // (on nitrogen it is an amide's: "(phenylformamido)")
  && p.bonds.every((b) => (b.a !== at && b.b !== at) || p.atoms[b.a === at ? b.b : b.a].el !== "N");
/** "4-O-" on a kept word: the oxygen of the one hydroxy group its place 4 has, never that of an acid's C(=O)OH. */
function hydroxyAt(p: Piece, locant: string): number | undefined {
  const on = /^O(\d+'*)$/.exec(locant) && p.places.get(locant.slice(1));
  if (on == null) return undefined;
  const beside = p.bonds.flatMap((b) => (b.a === on ? [{ i: b.b, order: b.order }] : b.b === on ? [{ i: b.a, order: b.order }] : [])).filter(({ i }) => p.atoms[i].el === "O");
  return p.atoms[on].el === "C" && beside.length === 1 && beside[0].order === 1 && p.atoms[beside[0].i].h === 1 ? beside[0].i : undefined;
}
const copy = (p: Piece): Piece => ({ ...p, atoms: p.atoms.map((a) => ({ ...a })), bonds: p.bonds.slice(), places: new Map(p.places), marks: p.marks.slice(), esters: p.esters.slice(), ketones: p.ketones.slice() });
/**
 * "4-hydroxy-4-oxido-3,5-dioxa-4\u03bb5-phosphaheptane": with two O of the chain, O(-) and OH phosphorus of five bonds has room for no other oxygen, so that the O(-) is
 * that of P(+)-O(-), the other form of P=O (P-74.2.1.4), and the whole a phosphoric diester. Null where a phosphorus has anything else on it.
 */
function phosphates(p: Piece): Piece | null {
  const out = copy(p);
  const near = (i: number) => p.bonds.flatMap((b, k) => (b.a === i ? [{ to: b.b, k, order: b.order }] : b.b === i ? [{ to: b.a, k, order: b.order }] : []));
  for (const [i, x] of p.atoms.entries()) {
    if (!["P", "S"].includes(x.el) || !x.h || x.charge) continue;
    const at = near(i);
    const held = at.filter(({ to }) => p.atoms[to].el === "O" && near(to).length === 2);
    const acid = at.filter(({ to }) => p.atoms[to].el === "O" && near(to).length === 1 && p.atoms[to].h === 1);
    const minus = at.filter(({ to }) => p.atoms[to].el === "O" && p.atoms[to].charge === -1);
    if (x.el !== "P" || x.h !== 1 || at.length !== 4 || at.some((b) => b.order !== 1) || held.length !== 2 || acid.length !== 1 || minus.length !== 1) return null;
    out.atoms[i].h = 0;
    out.atoms[minus[0].to].charge = 0;
    out.bonds[minus[0].k] = { ...out.bonds[minus[0].k], order: 2 };
  }
  return out;
}
/** Fluorine for the hydrogens on carbon, but for an aldehyde's, which is part of its group, and those its free valences take. */
function perfluorinated(p: Piece): Piece {
  const out = copy(p);
  p.atoms.forEach((a, i) => {
    const aldehyde = p.bonds.some((b) => b.order === 2 && (b.a === i || b.b === i) && p.atoms[b.a === i ? b.b : b.a].el === "O");
    const n = a.h - (p.arms ?? []).filter((x) => x === i).length;
    if (a.el !== "C" || a.hydrogensStay || aldehyde || n < 1) return;
    out.atoms[i].h -= n;
    for (let k = 0; k < n; k++) out.bonds.push({ a: i, b: out.atoms.push({ el: "F", charge: 0, h: 0 }) - 1, order: 1 });
  });
  return out;
}
/** A group held by a double bond, as one that joins two: each of its free valences for itself. */
const apart = (p: Piece, atom: number): Piece => ({ ...copy(p), atoms: p.atoms.map((a, i) => (i === atom ? { ...a, h: a.h + 2 } : { ...a })), join: null, arms: [atom, atom] });

/** A word that means one of its two forms by itself, in that form unless a group is where the other one has it: "3-methylxanthine" is 7H, "9-methylxanthine" is not. */
function inItsForm(g: Group): Group {
  const { base, end } = g.core;
  if (!("row" in base) || !base.row.alone) return g;
  const { unless, structure, locants } = base.row.alone;
  if (g.items.some((i) => i.locants?.includes(unless)) || end?.locants?.includes(unless)) return g;
  return { ...g, core: { ...g.core, base: { ...base, row: { ...base.row, structure, locants } } } };
}

/** A chain whose double bonds have no places of their own but hands with places: each is the lower place of its double bond (P-93.4.2.1.1), "(9Z)-octadecenoic acid". */
function placedByHands(g: Group): Group {
  const { base, unsaturated } = g.core;
  const [e] = unsaturated;
  if (!("size" in base) || base.ring || base.atoms.length || unsaturated.length !== 1 || e.locants || e.row.value !== 2) return g;
  const places = g.stereo.flatMap((s) => ("label" in s && /^[EZ]$/.test(s.label) && /^\d+$/.test(s.locant) && +s.locant < base.size ? [s.locant] : []));
  return places.length === e.n ? { ...g, core: { ...g.core, unsaturated: [{ ...e, locants: places }] } } : g;
}

/**
 * "phenylethylamine": by P-16.5.1.1 a group on a group has brackets, so that without them both are on the nitrogen; but the word is in use for
 * (phenylethyl)amine too, and neither reading goes before the other. A plain alkyl group stays on the nitrogen: "methylethylamine".
 */
function onChain(item: Item, { core }: Group): boolean {
  const on = item.group;
  if (!isAmine({ core }) || on === "acid hydrogen" || !on.loose || item.locants || !isChain(on.core)) return false;
  const [inner] = on.items;
  return !inner.locants && inner.group !== "acid hydrogen" && (!inner.group.loose || isAmino(inner.group.core)) && (inner.group.items.length > 0 || !isChain(inner.group.core));
}
/**
 * Whether a group and the acyl word right after it can be meant as two groups of one parent: they stand in the order of their letters ("aminobenzoyl"),
 * the first is an alkyl group said to be on nitrogen, or the parent is a ring whose places are alike, as benzene, and its number is not a lone group's ("4-bromoacetylbenzene") or there is none and it is
 * no halogen ("dimethoxyacetylbenzene").
 * Never on an amino acid, where both would be on one nitrogen, nor a halogen without a number: "trifluoromethanesulfonyl" is one group.
 */
function meantApart({ core, items }: Group, close: number, even: boolean): boolean {
  const before = items[close - 1];
  if ("row" in core.base && core.base.row.amino) return false;
  const halogen = before.group !== "acid hydrogen" && isHalogen(before.group.core);
  if (halogen && !before.locants) return false;
  if (even && before.locants?.[0] !== "1") return true;
  return items[close].close!.ordered || (!!before.locants && (before.locants.every((l) => /^N/.test(l)) && before.group !== "acid hydrogen" && isChain(before.group.core)));
}
/** A group of carbon and hydrogen only, with nothing on it: what a nitrogen with an acyl group commonly holds too. */
function isHydrocarbon({ core: { base, end }, items }: Group): boolean {
  if (items.length || (end && (end.row.kind !== "valence" || end.row.structure))) return false;
  return "size" in base ? !base.atoms.length : "row" in base && /^\*C[C()=\d]*$/.test((base.isomer ? base.row.isomers![base.isomer] : base.row.structure) ?? "");
}
/** A group held by a carbon that has carbon and hydrogen only beside it: what an acid's oxygen holds in an ester, not an acyl group or a cyano group. */
const byCarbon = ({ atoms, bonds, join }: Piece): boolean => !!join && atoms[join.atom].el === "C" && bonds.every(({ a, b }) => (a !== join.atom && b !== join.atom) || atoms[a === join.atom ? b : a].el === "C");
/** An acyl group of a carboxylic acid, held by its carbon: "acetyl", not "carboxy" or "carbamoyl"; nor "formyl", which is as often an aldehyde's. */
const ofAcyl = ({ atoms, bonds, join }: Piece): boolean => {
  if (!join || join.order !== 1 || atoms[join.atom].el !== "C") return false;
  const beside = bonds.flatMap(({ a, b, order }) => (a === join.atom ? [{ el: atoms[b].el, order }] : b === join.atom ? [{ el: atoms[a].el, order }] : []));
  return beside.length === 2 && beside.some((x) => x.el === "O" && x.order === 2) && beside.every((x) => x.el === "C" || (x.el === "O" && x.order === 2));
};
/** The oxygens of the hydroxy groups of a carboxylic acid or its anion; none where the parent is no such acid. */
function hydroxyOfAcid({ atoms, bonds }: Piece): number[] {
  const near = (i: number) => bonds.flatMap(({ a, b, order }) => (a === i ? [{ i: b, order }] : b === i ? [{ i: a, order }] : []));
  const carboxyl = (c: number) => atoms[c].el === "C" && near(c).some((x) => atoms[x.i].el === "O" && x.order === 2) && near(c).some((x) => atoms[x.i].el === "O" && x.order === 1);
  if (!atoms.some((_, i) => carboxyl(i))) return [];
  return atoms.flatMap((a, i) => (a.el === "O" && a.h === 1 && !a.charge && near(i).length === 1 && atoms[near(i)[0].i].el === "C" && !carboxyl(near(i)[0].i) ? [i] : []));
}
/** What atoms with hydrogen hold in a name whose brackets are left out: carbon any group, nitrogen one by C, O or S, sulfur one by C; an OH is never meant for it. */
const HOLDS: Readonly<Record<string, RegExp>> = { C: /./, N: /^(C|O|S)$/, S: /^C$/ };
/** The group whose word comes first in an item: what stands right before the item is on this one, if on any. */
function foremost({ from, group }: Item): Group | null {
  if (group === "acid hydrogen") return null;
  const [inner] = group.items;
  return inner?.from !== from ? group : inner.n > 1 || inner.locants ? null : foremost(inner);
}
/** The word "amine" alone, whose groups are before it. */
const isAmine = ({ core: { base, end } }: Pick<Group, "core">): boolean => "row" in base && base.row.kind === "parent" && base.row.structure === "N" && !end;
const onNitrogen = ({ locants }: Item): boolean => !!locants?.some((l) => /^N/.test(l));
/** A nitrogen that takes the groups before it: "amine", "amino", "hydrazine". */
const isNitrogen = ({ core: { base, end } }: Pick<Group, "core">): boolean => "row" in base && !end && /^\*?NN?$/.test(base.row.structure ?? "");
const isUrea = ({ core: { base, end } }: Pick<Group, "core">): boolean => "row" in base && !end && /^NC\(=(O|S|\[Se\])\)N$/.test(base.row.structure ?? "");
const isNitroso = ({ group }: Item): boolean => group !== "acid hydrogen" && "row" in group.core.base && group.core.base.row.structure === "*N=O";
/**
 * Groups before "phenyl", none with a place, are on the parent with it where that has one atom and so needs no places (P-14.3.4.2, P-16.5.1.1):
 * always on silicon, germanium and tin; on carbon two alkyl groups, which with phenyl fill it ("dimethylphenylmethanol"), as one alkyl group or
 * the halogens of a benzyl alcohol are as often the ring's.
 */
const onOneAtom = ({ core }: Group, [item, more]: readonly Item[]): boolean => {
  if (!item || item.locants || item.group === "acid hydrogen" || more?.locants) return false;
  if ("row" in core.base) return /^\*?\[(?:Si|Ge|Sn)H\d\]$/.test(core.base.row.structure ?? "") && !item.group.items.length;
  return "size" in core.base && core.base.size === 1 && !core.base.ring && !core.base.atoms.length && !!core.end?.row.structure && core.end.row.kind !== "valence" && !core.end.locants && item.n === 2 && isAlkylItem(item) && !item.group.items.length;
};

const isAlkylItem = (item: Item | undefined): boolean => !!item && item.group !== "acid hydrogen" && isAlkyl(item.group.core);
const isHalogen = ({ base }: Group["core"]): boolean => "row" in base && /^\*(F|Cl|Br|I)$/.test(base.row.structure ?? "");
const isAmino = ({ base }: Group["core"]): boolean => "row" in base && base.row.structure === "*N";
const isChain = ({ base, unsaturated }: Group["core"]): boolean => "size" in base && !base.ring && !base.atoms.length && !unsaturated.length;

/** The row, and the row by the other numbering its word is used with. Where the name has a place of its own for the nitrogen that a plain "N" would be too, "N" is another one. */
const numberings = (row: Row, items: readonly Item[]): Row[] => {
  const all = row.otherLocants ? [row, { ...row, locants: row.otherLocants, also: row.otherAlso }] : [row];
  const said = new Set(items.flatMap((i) => i.locants ?? []));
  if (row.moved && said.has(row.moved.at)) return [{ ...row, structure: row.moved.structure, locants: row.moved.locants }];
  if (!row.amino || !said.has("N")) return all;
  const apart = ({ also = {}, locants }: Row) => !also.N || locants!.includes("N") || ![...said].some((l) => l !== "N" && (also[l] ?? l) === also.N);
  return all.filter(apart);
};

/** Every way `n` alike go on places that hold `room` of them each, in order. */
/** The carbon of an acid's group by its number, which takes no group and has no place of its own: 1 of acetic acid and of formic acid, 4 of succinic acid. */
function numberedBeside(p: Piece, locant: string): number | undefined {
  const own = new Set(p.places.values());
  // (and of formic acid and its amide the only one)
  const carbons = p.atoms.flatMap((a, i) => (a.el === "C" ? [i] : []));
  if (locant === "1" && carbons.length === 1 && !own.has(carbons[0])) return carbons[0];
  const next = [-1, 1].flatMap((d) => p.places.get(String(Number(locant) + d)) ?? []);
  const found = p.bonds.flatMap(({ a, b }) => (next.includes(a) ? [b] : next.includes(b) ? [a] : [])).filter((i) => p.atoms[i].el === "C" && !own.has(i));
  return found.length === 1 ? found[0] : undefined;
}

function choices(room: number[], n: number, from = 0): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  // (none from where too few places are left: 22 hydrogens on a ring of 25 atoms)
  let left = room.slice(from).reduce((a, b) => a + b, 0);
  for (let i = from; left >= n && i < room.length && out.length <= MOST_PIECES; left -= room[i++])
    if (room[i] > 0) for (const rest of choices(room.map((r, k) => (k === i ? r - 1 : r)), n - 1, i)) out.push([i, ...rest]);
  return out;
}

/** One way of setting a ring's double bonds: the atoms without one, and the bonds. */
type Way = { without: ReadonlySet<number>; doubled: readonly number[] };

/**
 * The place a ring's group without one is held by in general use; null where there is no such use. Of a ring by its own word the table says it; a
 * triazole, benzotriazole too, is held by the nitrogen that has its hydrogen, and so is an azepine with hydro prefixes, which is an amine like piperidine.
 */
function heldBy(r: Bare, row: Row | undefined, hydrogens: readonly string[], hydro: boolean): string | null {
  const isN = (l: string) => r.atoms[r.locants.indexOf(l)]?.el === "N";
  const own = hydrogens.find(isN);
  // (benzotriazole, like 1H-1,2,3-triazole)
  if (r.bonds.length === r.atoms.length + 1 && r.atoms.length === 9 && r.atoms.filter((a) => a.el === "N").length === 3 && ["1", "2", "3"].every(isN)) return own ?? "1";
  if (row) return row.heldBy ? (own && isN(row.heldBy) ? own : row.heldBy) : null;
  if (r.bonds.length !== r.atoms.length || r.atoms.some((a) => a.el !== "C" && a.el !== "N")) return null;
  const size = r.atoms.length;
  const n = r.atoms.filter((a) => a.el === "N").length;
  return (size === 5 && n === 3) || (size === 7 && n === 1 && hydro) ? (own ?? "1") : null;
}

/** The bonds a group takes of the atom it is put on: two for "oxo", "imino" and "methylidene". */
const bondsTaken = ({ core: { base, end } }: Group): number => (end?.row.kind === "valence" ? end.row.value! : "row" in base && base.row.structure ? Math.max(1, ...fragmentOf(base.row).joins.map((j) => j.order)) : 1);
/** Whether the bridge that leaves the rings at `from` by `first` ends, by a carbon, at an atom of them that is not beside `from`. */
function bridgedToCarbon({ els, bonds, rings }: NonNullable<Cage["parent"]>, from: number, first: number): boolean {
  const near = (x: number) => bonds.flatMap(({ a, b }) => (a === x ? [b] : b === x ? [a] : []));
  const inRing = (x: number) => rings.some((r) => r.includes(x));
  const way = new Set([first]);
  for (const x of way) for (const n of near(x)) {
    if (!inRing(n)) way.add(n);
    else if (n !== from && els[x] === "C" && !near(n).includes(from)) return true;
  }
  return false;
}
const sided = (all: NonNullable<Piece["steroids"]>, more: NonNullable<Piece["steroids"]>[number]["sides"][number]) => all.map((s, i) => (i ? s : { ...s, sides: [...s.sides, more] }));

/** What an acid's hydrogen, or its ester's group, can be on. */
const ACID_ENDS: readonly string[] = ["O", "S", "Se", "Te"];

export class Builder {
  private atoms = 0;
  constructor(private readonly name: string) {}

  private said(from: number, to: number) {
    return this.name.slice(from, to);
  }

  private stop(said: string, x: { from: number; to: number }): never {
    throw new NotBuilt(said, x.from, x.to);
  }

  /** Like parents about one centre (P-15.3.2.1): a copy on each of its free valences, by the locant with as many primes as copies went before. */
  private multiplied(name: Group, { centre, n, locants, stereo = [], ester, hydrogens = 0 }: NonNullable<Whole["many"]>, free?: true): Piece[] {
    const on = this.said(name.core.from, name.core.to);
    const where = { from: centre.from, to: centre.to };
    if (locants && locants.length !== n) this.stop(say.nowhere(this.said(centre.from, centre.to), on), where);
    // ("ethylene dichloroacetate": dichloroacetic acid is an acid of its own, and two of chloroacetic acid are "bis", P-16.3.5)
    const first = name.items[0];
    if (ester && first && !first.locants && first.group !== "acid hydrogen" && /(?:^|[ )])(?:di|tri|tetra)$/i.test(this.name.slice(0, first.from))) this.stop(say.nowhere(this.said(centre.from, centre.to), on), where);
    return this.each(this.group(name).map((p) => (free ? freed(p, p.esters.map((e) => e.atom)) : p)), (p) => {
      let at: number[];
      // (a carbon that has an O, N or S of its own is not the one meant where there is another: "iminodiethanol" is held by carbon 2)
      const bears = (i: number) => p.bonds.some(({ a, b }) => (a === i && p.atoms[b].el !== "C") || (b === i && p.atoms[a].el !== "C"));
      const other = p.open.filter((i) => !bears(i)), meant = other.length ? other : p.open;
      if (ester) at = p.esters.length === 1 + hydrogens ? Array.from({ length: n }, () => p.esters[0].atom) : this.stop(say.groupsForPlaces(1 + hydrogens, p.esters.length, on), where);
      else if (locants) at = locants.map((l, k) => p.places.get(/^(.*?)('*)$/.exec(l)![2].length === k ? l.replace(/'+$/, "") : "") ?? this.stop(say.noPlace(l, on), where));
      else at = meant.length === 1 || p.even ? Array.from({ length: n }, () => meant[0] ?? p.open[0]) : this.stop(say.nowhere(this.said(centre.from, centre.to), on), where);
      return this.centre(centre).flatMap((c) => {
        if (c.arms!.length !== n) this.stop(say.groupsForPlaces(n, c.arms!.length, this.said(centre.from, centre.to)), where);
        const { own, ofCentre, ofWhole } = this.handsOf(stereo, p, at, c, on, where);
        const alike = at.every((a, k) => a === at[0] && own[k].map((m) => `${m.atom}${m.label}`).sort().join() === own[0].map((m) => `${m.atom}${m.label}`).sort().join());
        // (copies that differ, by the place that holds them or by a hand, go on the centre's ends any way round)
        const ways = alike ? [at.map((_, k) => k)] : n < 4 ? orders(n) : this.stop(say.nowhere(this.said(centre.from, centre.to), on), where);
        const marked = { ...c, marks: [...c.marks, ...ofCentre] };
        return ways.map((way) => {
          const made = way.reduce((out, i, k) => this.joined(out, this.held({ ...unended(p, at[i]), marks: [...p.marks, ...own[i]] }, at[i], where), [c.arms![k]], where, []), marked);
          return { ...made, marks: [...made.marks, ...ofWhole.map((m) => ({ ...m, to: made.atoms.length }))] };
        });
      });
    });
  }

  /** One alcohol with acids that differ (P-65.6.3.3.3.2, method (1)): each at the places said for it, or, where none are said, every way they can stand. */
  private ofAcids({ centre, anions }: NonNullable<Whole["mixed"]>): Piece[] {
    const where = { from: centre.from, to: centre.to }, middle = this.said(centre.from, centre.to);
    const which = anions.flatMap((a, k) => Array.from({ length: a.n }, (_, i) => ({ k, locant: a.locants?.[i] })));
    const said = which.filter((w) => w.locant).length;
    if (said && said < which.length) this.stop(say.nowhere(middle, this.said(anions[0].group.core.from, anions[0].group.core.to)), where);
    const on = (c: Piece, acids: readonly Piece[]): Piece[] => {
      const arms = c.arms!;
      if (arms.length !== which.length) this.stop(say.groupsForPlaces(which.length, arms.length, middle), where);
      const left = arms.map((_, i) => i);
      const placed = said ? which.map(({ locant }) => {
        const at = left.findIndex((i) => arms[i] === c.places.get(locant!));
        return at < 0 ? this.stop(say.noPlace(locant!, middle), where) : left.splice(at, 1)[0];
      }) : null;
      const ways = placed ? [placed] : which.length < 4 ? orders(which.length) : this.stop(say.nowhere(middle, this.said(anions[0].group.core.from, anions[0].group.core.to)), where);
      return ways.map((way) => way.reduce((out, arm, i) => {
        const p = acids[which[i].k], at = p.esters[0].atom;
        return this.joined(out, this.held(unended(p, at), at, where), [arms[arm]], where, []);
      }, c));
    };
    const each = (k: number, acids: readonly Piece[]): Piece[] =>
      k === anions.length ? this.centre(centre).flatMap((c) => on(c, acids)) : this.each(this.group(anions[k].group), (p) => (p.esters.length === 1 ? each(k + 1, [...acids, p]) : this.stop(say.groupsForPlaces(1, p.esters.length, this.said(anions[k].group.core.from, anions[k].group.core.to)), where)));
    return each(0, []);
  }

  /**
   * The letters before like parents, each where it belongs (P-15.3.2.1, P-91.3): with no prime it is the first parent's, with one the second's. One
   * that says what that place of a parent cannot have is the centre's, where the same place of the centre can: "(1E)-1,1'-(but-1-ene-1,4-diyl)bis...".
   */
  private handsOf(stereo: readonly Stereo[], p: Piece, at: readonly number[], centre: Piece, on: string, where: { from: number; to: number }): { own: Mark[][]; ofCentre: Mark[]; ofWhole: Mark[] } {
    const own = at.map((): Mark[] => []), ofCentre: Mark[] = [], ofWhole: Mark[] = [];
    for (const s of stereo) {
      if ("word" in s || !s.locant) {
        ofWhole.push({ label: "word" in s ? s.word : s.label, locant: "", from: 0, to: 0 });
        continue;
      }
      const [, place, primes] = /^(.*?)('*)$/.exec(s.locant)!;
      const onIt = (q: Piece): Mark | null => {
        const atom = q.places.get(place);
        return atom == null ? null : { label: s.label, locant: s.locant, from: 0, to: q.atoms.length, ofAll: true, atom, next: q.places.get(oneOn(place)) };
      };
      const copy = primes.length < at.length ? onIt(p) : null;
      const other = primes ? null : onIt(centre);
      if (copy && !(other && !canSay(p, copy, [at[0]]) && canSay(centre, other, centre.arms!))) own[primes.length].push(copy);
      else if (other) ofCentre.push(other);
      else this.stop(say.noPlace(s.locant + s.label, on), where);
    }
    return { own, ofCentre, ofWhole };
  }

  /** A parent held by one of its atoms. */
  private held(p: Piece, atom: number, where: { from: number; to: number }): Piece {
    const out = copy(p);
    this.take(out, atom, 1, where, "");
    return { ...out, join: { atom, order: 1 } };
  }

  private centre({ from, to, of, arms }: Centre): Piece[] {
    const made = (joint: Joint): Piece[] => {
      if (!("row" in joint)) return this.group(joint).map((p) => (p.join?.order === 2 ? apart(p, p.join.atom) : p));
      const p = this.ofRow(joint.row, joint.isomer ? joint.row.isomers![joint.isomer] : joint.row.structure);
      return [{ ...p, arms: p.esters.map((e) => e.atom), esters: [] }];
    };
    const where = { from, to };
    const on = (c: Piece, arm: Piece): Piece => {
      const left: number[] = [];
      const out = c.arms!.reduce((p, a) => {
        left.push(...arm.arms!.slice(1).map((x) => x + p.atoms.length));
        return this.joined(p, this.held(arm, arm.arms![0], where), [a], where, []);
      }, c);
      return { ...out, arms: left };
    };
    return (arms ?? []).reduce((all, { of: strand, n }) => {
      for (const c of all) if (c.arms!.length !== n) this.stop(say.groupsForPlaces(n, c.arms!.length, this.said(from, to)), where);
      return strand.reduce((some, joint) => some.flatMap((c) => made(joint).map((arm) => on(c, arm))), all);
    }, made(of));
  }

  /** Isotopes said before a part, each at its place; they are put there where the whole is made (`labelled`). */
  private marked(p: Piece, isotopes: readonly Isotope[] | undefined, on: { from: number; to: number }): Piece {
    if (!isotopes) return p;
    const scope = { from: 0, to: p.atoms.length };
    const marks = isotopes.flatMap(({ el, mass, n, locants }): Mark[] => {
      const label = symbolOf({ el, mass });
      if (!locants.length) return [{ label, locant: "", ...scope, isotope: { el, mass, n: n ?? 1 } }];
      const all = locants.length === 1 ? Array.from({ length: n ?? 1 }, () => locants[0]) : locants;
      if (n != null && n !== all.length) this.stop(say.isotopeCount(label, n, all.length), on);
      return all.map((locant) => {
        const atom = p.places.get(locant) ?? numberedBeside(p, locant);
        const letter = /^[NOSP]/.exec(locant)?.[0];
        if (atom == null && (!letter || locant !== letter)) this.stop(say.noPlace(locant, this.said(on.from, on.to)), on);
        return { label, locant, ...scope, ...(atom != null ? { atom } : {}), isotope: { el, mass, n: 1, ...(atom == null ? { letter } : {}) } };
      });
    });
    return { ...p, marks: [...p.marks, ...marks] };
  }

  /** A whole structure with the isotopes its name says, every way they can stand: those with a place first. */
  labelled(p: Piece): Piece[] {
    const said = p.marks.filter((m) => m.isotope);
    if (!said.length) return [p];
    let ways: Piece[] = [{ ...p, marks: p.marks.filter((m) => !m.isotope) }];
    for (const m of [...said.filter((x) => x.locant), ...said.filter((x) => !x.locant)])
      ways = ways.flatMap((w) => {
        const { letter } = m.isotope!;
        const within = Array.from({ length: m.to - m.from }, (_, i) => m.from + i).filter((i) => !letter || w.atoms[i].el === letter);
        const made = placed(w, m.isotope!, m.atom != null ? [m.atom] : within);
        if (typeof made === "string") throw new NotBuilt(made === "none" ? say.noIsotopeThere(m.label, m.locant) : say.isotopeOpen(m.label), 0, this.name.length);
        return made;
      });
    return ways;
  }

  whole(whole: Whole): Piece[] {
    return this.each(this.parts(whole), (p) => {
      // ("4-hydroxy-4-oxido-3,5-dioxa-4\u03bb5-phosphaheptane" says HO-P-O(-) with H on phosphorus: an acid's P=O is meant, or its anion, and the name does not say which)
      const odd = p.atoms.some((x, i) => {
        const bonds = { P: [5], S: [4, 6] }[x.el];
        if (!bonds || x.charge || x.h < 1) return false;
        const at = p.bonds.flatMap(({ a, b, order }) => (a === i ? [{ to: b, order }] : b === i ? [{ to: a, order }] : []));
        const oxygens = at.filter((b) => p.atoms[b.to].el === "O");
        return bonds.includes(at.reduce((n, b) => n + b.order, x.h)) && oxygens.every((b) => b.order === 1) && oxygens.some((b) => p.atoms[b.to].charge < 0);
      });
      const meant = odd && phosphates(p);
      if (meant) return [meant];
      return odd ? this.stop(say.acidUnclear(this.said(whole.name.core.from, whole.name.core.to)), whole.name.core) : [p];
    });
  }

  private parts({ groups, name, free, many, mixed }: Whole): Piece[] {
    if (mixed) return this.few(this.ofAcids(mixed));
    if (many) return this.few(this.multiplied(name, many, free));
    let out = this.group(name);
    if (!groups.length && !free) return out;
    const all = groups.reduce((n, g) => n + g.n, 0);
    const on = { from: name.core.from, to: name.core.to };
    // ("disulfanyl", "disilanyl" are groups of two atoms: two of the smaller one are "bis", P-16.3.6)
    for (const item of groups) if (item.group !== "acid hydrogen" && item.n > 1 && !item.locants && this.chainsWithANumber(item.group)) this.stop(say.nowhere(this.said(item.from, item.to), this.said(on.from, on.to)), item);
    out = this.each(out, (p) => {
      if (free ? p.esters.length <= all : p.esters.length !== all) this.stop(say.groupsForPlaces(all, p.esters.length, this.said(on.from, on.to)), groups.length ? { from: groups[0].from, to: groups[groups.length - 1].to } : on);
      // (an acid with one acid group has no place to say for its ester, P-65.6.3.3.2.1: the 1 of "1-chloroethyl propanoate" is the ethyl group's own)
      if (p.esters.length === 1 && groups.some((g) => g.either)) this.stop(say.noPlace(groups.find((g) => g.either)!.locants![0], this.said(on.from, on.to)), groups[0]);
      let ways: { p: Piece; left: number[] }[] = [{ p, left: p.esters.map((_, i) => i) }];
      for (const item of groups)
        ways = ways.flatMap(({ p: q, left }) => {
          // (an acid with S in place of one O: whether the groups are on O or S has to be said, P-67.1.3.2)
          if (!item.locants && q.esters.some((e) => eitherWay(q, e.atom, p.atoms.length))) this.stop(say.nowhere(this.said(item.from, item.to), this.said(on.from, on.to)), item);
          // (a letter without its number is any acid's of that element: "S,S-dimethyl ethanebis(thioate)", P-65.6.3.3.7.1)
          const named = item.locants?.reduce<number[][]>((all, l) => {
            const next = all.flatMap((taken) => {
              const open = left.filter((i) => !taken.includes(i));
              // (its place alone, where the acid has no other element to hold a group: "1-ethyl 4-methyl ...dicarbodithioate")
              const own = open.filter((i) => q.esters[i].locant === l || (q.esters[i].letter && q.esters[i].locant === q.esters[i].letter + l && !eitherWay(q, q.esters[i].atom, p.atoms.length))).slice(0, 1);
              return (own.length ? own : open.filter((i) => q.esters[i].letter === l)).map((i) => [...taken, i].sort((x, y) => x - y));
            });
            return next.length ? next.filter((w, i) => next.findIndex((v) => v.join() === w.join()) === i) : this.stop(say.noPlace(l, this.said(on.from, on.to)), item);
          }, [[]]);
          if (named && item.locants!.length !== item.n) this.stop(say.nowhere(this.said(item.from, item.to), this.said(on.from, on.to)), item);
          if (item.group === "acid hydrogen") return choices(left.map(() => 1), item.n).map((c) => ({ p: c.length < left.length ? { ...q, faults: withFault(q.faults, "place") } : q, left: left.filter((_, i) => !c.includes(i)) }));
          const inner = item.group;
          const picks = named ?? choices(left.map(() => 1), item.n).map((c) => c.map((k) => left[k]));
          return picks.flatMap((pick) => this.group(inner).map((g) => ({ p: this.joined(q, g, pick.map((i) => q.esters[i].atom), item, picks.length > 1 ? ["place"] : []), left: left.filter((i) => !pick.includes(i)) })));
        });
      return ways.map(({ p: q, left }) => {
        return free ? freed(q, left.map((i) => q.esters[i].atom)) : q;
      });
    });
    return this.few(out);
  }

  group(said: Group): Piece[] {
    const { perfluoro } = said;
    if (perfluoro != null) return this.group({ ...said, perfluoro: undefined, items: said.items.map((i) => (i.from < perfluoro ? { ...i, beforePerfluoro: true as const } : i)) }).map(perfluorinated);
    const g = inItsForm(placedByHands(said));
    const filled = "row" in g.core.base ? g.core.base.row.filled : undefined;
    const count = g.items.reduce((n, i) => n + i.n, 0);
    if (filled && count !== filled) this.stop(say.groupsForPlaces(count, filled, this.said(g.core.from, g.core.to)), g.core);
    // (a group between two others has one of them on its own atom, whatever is on its nitrogen: "N-methylcarbonimidoyl" alone is none, P-65.2.1.5)
    const needy = "row" in g.core.base && g.core.base.row.needs ? Object.entries(g.core.base.row.also ?? {}).find(([, as]) => as === "*")?.[0] : undefined;
    if (needy && g.items.length && g.items.every((i) => i.locants && !i.locants.includes(needy))) this.stop(say.groupsForPlaces(0, 1, this.said(g.core.from, g.core.to)), g.core);
    // (the one place of "acetyl" needs no number: in "2-bromoacetylpyridine" the 2 is the ring's)
    const unusual = g.loose === "bracket" || (g.loose === "row" && !this.meantOn(g.items[0], g));
    const inOrder = (p: Piece): Piece => {
      const [first] = g.items;
      if (!first || g.items.some((i) => i.locants || i.group === "acid hydrogen")) return p;
      // (a chain that holds a group and is one itself is meant to hold it at its end: "hydroxyethylamino", "phenylethylamine")
      if (g.loose === "row" && isChain(g.core)) return { ...p, open: p.open.slice().reverse() };
      // (an amide's nitrogen is said, "N-": without, a group is meant for its carbon first, as in "phenylacetamido"; an alkyl group would have made
      // that chain longer and a halogen is on carbon only)
      const row = "row" in g.core.base ? g.core.base.row : null;
      if (!row || !/^\*N(C=O|C\(=O\)C)$/.test(row.structure ?? "")) return p;
      const n = p.places.get("N")!;
      const carbon = p.open.filter((a) => a !== n);
      const on = g.items.map((i) => i.group as Group);
      if (on.some((x) => isAlkyl(x.core))) return row.structure === "*NC=O" ? { ...p, open: [n] } : p;
      return { ...p, open: on.some((x) => isHalogen(x.core)) ? carbon : [...carbon, n] };
    };
    const parents = this.core(g).map((p) => this.marked(p, g.core.isotopes, g.core)).map((p) => (unusual || (g.loose && p.open.length === 1 && g.items[0].locants) ? { ...p, faults: withFault(p.faults, "bracket") } : p));
    // (the places that are given first, so that one left out is sought among those still free)
    const items = [...g.items.filter((i) => i.locants), ...g.items.filter((i) => !i.locants)];
    const older = items.some((i) => i.locants?.some((l) => /^([omp]|N)$/.test(l)));
    let out = this.each(parents.map(inOrder), (bare) => items.reduce<Piece[]>((all, item) => this.each(all, (p) => this.item(p, item, g)), [older ? lettered(bare, items) : bare]));
    const close = g.items.findIndex((i) => i.close);
    if (close > 0) out = out.map((p) => {
      const onAmide = this.onAmide(g, close, p);
      // (the amide's nitrogen being said, the acyl group is on the one carbon there is)
      return { ...p, faults: withFault(onAmide && p.open.length === 1 ? new Set([...p.faults].filter((f) => f !== "place")) : p.faults, onAmide ? "apart" : this.apart(g, close, p)) };
    });
    // (three alike and more are not meant for the middle of such a word: "trifluoroacetylacetone" is CF3's)
    else if ("row" in g.core.base && g.core.base.row.begins && g.items.length && !g.items.some((i) => !i.locants && i.n > 2)) out = out.map((p) => ({ ...p, faults: withFault(p.faults, "word") }));
    // (a plain chain or ring has its free valence at the lowest number there is, P-31.1.4: "2-propyl", not "2-ethyl", "3-butyl" or "3-cyclohexyl")
    const { base, end, unsaturated } = g.core;
    if (!g.items.length && "size" in base && !base.cage && !base.atoms.length && !unsaturated.length && end?.row.kind === "valence" && !end.row.structure && end.n === 1 && end.locants?.some((l) => +l > (base.ring ? 1 : base.size + 1 - +l))) this.stop(say.noPlace(end.locants[0], this.said(g.core.from, g.core.to)), g.core);
    // (a group meant for the next one is there first, and both on the parent come after that; where general use has both on the parent, the other way about)
    const amine = isAmine(g);
    const foremosts = g.items.slice(1).map((item, i) => ({ item, first: g.items[i], on: foremost(item) }));
    const strung = foremosts.some(({ item, first, on }) => item.strung && !(amine && onNitrogen(first)) && !this.sideBySide(g, first, first.locants, on) && this.meantOn(first, on));
    const aside = foremosts.some(({ item, first, on }) => item.strung && this.sideBySide(g, first, first.locants, on));
    const chained = g.items.some((i) => i.group !== "acid hydrogen" && i.group.loose && i.group.items.length > 0 && this.name[i.to - 1] !== ")" && this.sideBySide(g, i.group.items[0], i.locants, i.group));
    // (of two places said one after the other before "phenyl", one on the parent and one on the ring)
    const split = g.items.slice(1).some(({ group, locants, held }, i) => !held && !locants && group !== "acid hydrogen" && rowOnPhenyl(group) && group.items.length > 0 && group.items.every(onRing) && onRing(g.items[i]) && this.name[g.items[i].to] === "-");
    if (chained || split || (THIOPHENYL === this.name.slice(g.core.from, g.core.to).toLowerCase() && isAlkylItem(g.items[0]))) out = out.map((p) => ({ ...p, faults: withFault(p.faults, "strung") }));
    // (an alkyl group on thioacetamide's carbon would have made that chain longer, P-44.3: "2-methylthioacetamide" is (methylthio)acetamide)
    if ("row" in g.core.base && g.core.base.row.structure === "NC(=S)C" && g.items.some((i) => isAlkylItem(i) && !onNitrogen(i))) out = out.map((p) => ({ ...p, faults: withFault(p.faults, "longer") }));
    // (two alkyl groups in brackets and one more are an amine's three: "bis(2-hydroxyethyl)dodecylamine" has none of them on the chain)
    if (amine && g.items.length === 1 && g.items[0].group !== "acid hydrogen" && g.items[0].n === 1 && g.items[0].group.loose === "row" && isAlkylItem(g.items[0])) {
      const [inner, more] = g.items[0].group.items;
      if (!more && inner?.n === 2 && !inner.locants && isAlkylItem(inner) && this.name[inner.to - 1] === ")") out = out.map((p) => ({ ...p, faults: withFault(p.faults, "never") }));
    }
    // (on urea: the nitroso group and the other on one nitrogen, an acyl group on the other one)
    if (aside && isUrea(g)) {
      const one = g.items.some(isNitroso);
      const meant = (p: Piece) => p.atoms.some((x) => x.el === "N" && x.h === 2) === one;
      out = [...out.filter(meant), ...out.filter((p) => !meant(p)).map((p) => ({ ...p, faults: withFault(p.faults, "strung") }))];
    }
    // (of silicon, phosphorus or an ammonium ion every group is said: "dimethylphenylphosphine" has three)
    const lone = "row" in g.core.base && !g.core.end && /^\*?\[?(?!H|C[^a-z]|C$|N[^+]*$)[A-Z][a-z]?(H\d?)?\+?\]?$/.test(g.core.base.row.structure ?? "");
    if (strung) {
      // (a substituted amino group on the nitrogen of "amine" would be a hydrazine, which has that name, P-68.3.1.2)
      const hydrazine = amine && g.items.some((i) => i.group !== "acid hydrogen" && isAmino(i.group.core) && i.group.items.length > 0);
      out = out.map((p) => (lone && !p.atoms[0].h ? p : onOneAtom(g, g.items) ? { ...p, faults: new Set([...p.faults].filter((f) => f !== "longer")) } : { ...p, faults: withFault(p.faults, hydrazine ? "parted" : "strung") }));
    }
    // (and the other way about where the two fill all the places there are)
    else if (g.items.length === 1 && g.items[0].group !== "acid hydrogen" && g.items[0].group.loose === "row" && rowOnPhenyl(g.items[0].group) && onOneAtom(g, g.items[0].group.items)) out = out.map((p) => ({ ...p, faults: withFault(p.faults, "strung") }));
    else if (lone && g.items.some((i) => i.group !== "acid hydrogen" && i.group.loose === "row")) out = out.map((p) => (p.atoms[0].h === 1 ? { ...p, faults: withFault(p.faults, "strung") } : p));
    if (g.isotopes) out = out.map((p) => ({ ...this.marked(p, g.isotopes, g.core), faults: withFault(p.faults, "spread") }));
    const sides = g.stereo.flatMap((s) => ("label" in s && /[\u03b1\u03b2\u03be]/.test(s.label) ? [s] : []));
    for (const s of sides) out = out.flatMap((p) => {
      const atom = p.steroids?.[0]?.own && p.places.get(s.locant);
      if (atom == null) return this.stop(say.noPlace(s.locant + s.label, this.said(g.core.from, g.core.to)), g.core);
      // (where the parent has a chain the letter is the chain's, in front of the name as before the parent, P-101.2.6.1.1: "(17alpha)-17-hydroxypregn-4-en-20-yn-3-one")
      const own = p.steroids![0];
      const beside = (bonds: readonly { a: number; b: number }[]) => bonds.flatMap(({ a, b }) => (a === atom ? [b] : b === atom ? [a] : []));
      const chain = beside(own.bonds).filter((n) => !own.rings.some((r) => r.includes(n)) && !own.open?.includes(n));
      const drawn = own.hands.some((h) => h.atom === atom && h.side);
      const next = !drawn && own.rings.some((r) => r.includes(atom)) && chain.length && chain.length < 3 && chain.every((n) => p.atoms[n].el === "C") ? letterIsOf(chain, (n) => [...p.places].find(([, i]) => i === n)?.[0] ?? "") : null;
      // (in print it is as often said of a group there, and the name does not tell which; only an "-20-yn-" is always written with the chain's)
      const group = next == null || p.bonds.some((b) => b.order === 3 && (b.a === next || b.b === next)) ? [] : beside(p.bonds).filter((n) => !beside(own.bonds).includes(n));
      return [next, ...group].map((of) => ({ ...p, steroids: sided(p.steroids!, { atom, next: of, side: s.label, locant: s.locant }) }));
    });
    return out.map((p) => {
      const scope = { from: 0, to: p.atoms.length };
      const marks = g.stereo.filter((s) => !(sides as unknown[]).includes(s)).map((s): Mark => {
        if ("word" in s) return { label: s.word, locant: "", ...scope };
        const atom = s.locant ? p.places.get(s.locant) : undefined;
        if (s.locant && atom == null) this.stop(say.noPlace(s.locant, this.said(g.core.from, g.core.to)), g.core);
        return { label: s.label, locant: s.locant, ...scope, ...(atom != null ? { atom, next: p.places.get(oneOn(s.locant)) } : {}) };
      });
      // (with a double bond at the chain's end its carbon has no hydrogen left and is a ketene's: no ketone either)
      const ends = (a: number) => p.atoms[a].el === "C" && p.bonds.filter((b) => (b.a === a || b.b === a) && !(b.order === 2 && p.atoms[b.a === a ? b.b : b.a].el === "O")).length < 2;
      // (two C=O or more whose places are all said leave nothing open, whatever the ending: "1,2-propanedione")
      const clear = p.ketones.length > 1 && !p.faults.has("place");
      const aldehyde = !clear && p.atoms.length > 2 && p.ketones.some((a) => p.atoms[a].el === "C" && p.atoms[a].h > 0);
      const terminal = aldehyde || (!clear && p.atoms.length > 2 && p.ketones.some(ends));
      const formyl = aldehyde && p.ketones.length === 1 ? { formyl: p.ketones[0] } : {};
      const place = meantPlace(g, p);
      return { ...p, ...formyl, ...(place && !place.own ? { held: place.meant } : {}), marks: [...p.marks, ...marks], ketones: [], faults: withFault(place?.own ? meantFaults(p.faults, place.meant) : p.faults, ...(terminal ? (["terminal"] as const) : []), ...(aldehyde ? (["aldehyde"] as const) : [])) };
    });
  }

  /** What a group is held by, and what kind of group that makes it; null where it cannot be built alone. */
  private heldBy(group: Group): { el: string; ring: boolean; rings: boolean; acyl?: "said" | "bracket"; double: boolean; size: number } | null {
    let p: Piece;
    try {
      p = this.group(group)[0];
    } catch (e) {
      if (e instanceof NotBuilt) return null;
      throw e;
    }
    if (!p?.join) return null;
    const { atom } = p.join;
    const next = (x: number) => p.bonds.flatMap((b) => (b.a === x ? [{ to: b.b, order: b.order }] : b.b === x ? [{ to: b.a, order: b.order }] : []));
    const inRing = (x: number) => next(x).some(({ to }) => {
      const seen = new Set([x, to]);
      const todo = next(to).filter((n) => n.to !== x);
      while (todo.length) {
        const { to: y } = todo.pop()!;
        if (!seen.has(y)) for (const n of (seen.add(y), next(y))) {
          if (n.to === x) return true;
          todo.push(n);
        }
      }
      return false;
    });
    const at = next(atom);
    const oxo = at.filter((n) => n.order === 2 && p.atoms[n.to].el === "O").length;
    const el = p.atoms[atom].el;
    const acyl = !oxo || (el !== "C" && el !== "S") ? undefined : el === "S" || at.every((n) => n.order === 2 || p.atoms[n.to].el === "C") ? "said" : "bracket";
    const double = el === "C" && !inRing(atom) && p.bonds.some((b) => b.order > 1 && p.atoms[b.a].el === "C" && p.atoms[b.b].el === "C" && !inRing(b.a) && !inRing(b.b));
    return { el, ring: inRing(atom), rings: p.atoms.some((_, x) => inRing(x)), ...(acyl ? { acyl } : {}), double, size: p.atoms.length };
  }

  /**
   * Whether two groups in a row without brackets are in general use both on what comes after them, though the first could be on the second:
   * a nitroso group and an alkyl group, two rings' groups, on an amine an alkyl or acyl group and a ring's, an acyl or a benzyl group and an alkyl;
   * and a group whose place the second does not have, "4-methoxyallylbenzene". `places`: those said before the first.
   */
  private sideBySide(g: Group, first: Item, places: string[] | null, on: Group | null): boolean {
    if (!on || first.group === "acid hydrogen" || first.bridge) return false;
    const [by, alkyl] = [first.group, isAlkyl(on.core)];
    const said = !!places?.some((l) => !/^N/.test(l));
    const second = this.heldBy({ stereo: [], items: [], core: on.core });
    // (a longer chain before its oxygen has a name of its own, "allylmethoxy" none)
    if (isAlkyl(by.core) && second?.el === "O" && second.size === 2) return true;
    if (said) return !!second?.double && /^(N|O|S|F|Cl|Br|I)$/.test(this.heldBy(by)?.el ?? "");
    if (isNitroso(first)) return alkyl;
    const amine = isNitrogen(g);
    if (isAlkyl(by.core) && by.items.every(isNitroso)) return amine && !!second?.ring;
    const held = second && this.heldBy(by);
    if (!held) return false;
    if (held.ring && second.ring) return true;
    if (!amine && !isUrea(g)) return false;
    if (held.acyl && (held.acyl === "said" || this.name[first.to - 1] === ")")) return alkyl || second.rings;
    return amine && alkyl && held.el === "C" && held.rings && !held.ring && !held.acyl && !by.items.length && "row" in by.core.base;
  }

  /**
   * Whether a group right before another, without brackets, is meant for that one: where it has an atom for it, as "carboxymethylamino" is
   * (carboxymethyl)amino. Not an alkyl group before an alkyl group, as a chain is never named so: "ethylmethylamino" has both on nitrogen;
   * nor one said to be on nitrogen, "N-methylphenylacetamide".
   */
  private meantOn(item: Item, on: Group | null): boolean {
    if (!on || item.apart || item.bridge || item.group === "acid hydrogen") return false;
    // (brackets of a simple group, "(hydroxy)phenylacetate", and groups in brackets one after the other set each apart, P-16.5.1.3)
    const { core, items } = item.group;
    if (this.name[item.to - 1] === ")" && (this.name.slice(item.from - 1, item.from + 1) === ")(" || (!items.length && "row" in core.base && core.base.row.kind === "prefix" && !/\d/.test(core.base.row.structure ?? "")))) return false;
    if ((isAlkyl(item.group.core) && isAlkyl(on.core)) || (onNitrogen(item) && (isAlkyl(item.group.core) || this.name[item.to - 1] === ")"))) return false;
    let [by, p]: (Piece | undefined)[] = [];
    try {
      [by, p] = [this.group(item.group)[0], this.core({ stereo: [], items: [], core: on.core })[0]];
    } catch (e) {
      if (!(e instanceof NotBuilt)) throw e;
    }
    if (!by?.join || !p) return false;
    const { atoms, bonds, join } = by;
    const { open, atoms: held } = p;
    // (a nitrogen with carbon only is held by nitrogen too: "4-methylpiperazin-1-yliminomethyl")
    const beside = bonds.flatMap(({ a, b }) => (a === join.atom ? [atoms[b].el] : b === join.atom ? [atoms[a].el] : []));
    const el = atoms[join.atom].el === "N" && beside.length > 1 && beside.every((x) => x === "C") ? "C" : atoms[join.atom].el;
    return open.some((a) => held[a].h > 0 && HOLDS[held[a].el]?.test(el));
  }

  /**
   * How a group and the acyl word after it stand as two groups of one parent. Where the name begins with "N-" and the acyl group has more than one
   * place, its own place for the group is not said and the nitrogen is: a hydrocarbon group is then meant for the nitrogen first ("N-methylbenzoylglycine").
   * Not where the acyl group itself would have to go elsewhere for it, as on proline's carbon.
   */
  private apart(g: Group, close: number, made: Piece): Fault {
    const [before, { group }] = [g.items[close - 1], g.items[close]];
    if (close === 1 && !made.faults.has("place") && before.group !== "acid hydrogen" && group !== "acid hydrogen" && before.locants?.every((l) => /^N/.test(l))) {
      const [p] = this.core(group);
      if (p.open.filter((a) => p.atoms[a].h > 0).length > 1) return isHydrocarbon(before.group) ? "apart" : "beside";
    }
    return meantApart(g, close, made.even) ? "beside" : "parted";
  }

  /**
   * Whether the group said to be on "N-" is on an amide's own nitrogen and the acyl word after it on the amide's carbon: "N-phenylbenzoylacetamide".
   * For a hydrocarbon group, and for one in brackets of its own.
   */
  private onAmide({ core, items }: Group, close: number, made: Piece): boolean {
    const [before, { group }] = [items[close - 1], items[close]];
    if (close !== 1 || !("row" in core.base) || core.base.row.amino || core.end || before.group === "acid hydrogen" || group === "acid hydrogen") return false;
    if (!before.locants?.every((l) => l === "N") || !(isHydrocarbon(before.group) || this.name[before.to - 1] === ")")) return false;
    const [n, [p]] = [made.places.get("N"), this.core(group)];
    // (an aniline's nitrogen is no amide's: "N-methylbenzoylaniline" is the anilide of methylbenzoic acid first)
    const [own] = this.core({ stereo: [], items: [], core });
    const beside = (x: number) => own.bonds.flatMap(({ a, b, order }) => (a === x ? [{ atom: b, order }] : b === x ? [{ atom: a, order }] : []));
    const amide = n != null && beside(n).some((c) => beside(c.atom).some((o) => o.order === 2 && own.atoms[o.atom].el === "O"));
    return amide && made.atoms[n!].h === 2 - before.n && p.open.filter((a) => p.atoms[a].h > 0).length > 1;
  }

  /** Whether a group is a hydride's of one atom but carbon, by its systematic word: with "di" before it, it is the next longer chain's ("sulfanyl", "silanyl", "azaniumyl", not "silyl"). */
  private chainsWithANumber({ core, items }: Group): boolean {
    if (items.length || this.name[core.from - 1] === "(" || !/an(?:ium|id)?yl$/i.test(this.name.slice(core.from, core.to))) return false;
    const [{ atoms }] = this.core({ stereo: [], items: [], core });
    return atoms.length === 1 && atoms[0].el !== "C";
  }

  /** What `make` gives for each; one that cannot be made is left out while another can. */
  private each<T, U>(all: T[], make: (x: T) => U[]): U[] {
    if (all.length === 1) return make(all[0]);
    let why: NotBuilt | null = null;
    const out = all.flatMap((x) => {
      try {
        return make(x);
      } catch (e) {
        if (!(e instanceof NotBuilt)) throw e;
        why = why ?? e;
        return [];
      }
    });
    if (!out.length && why) throw why as NotBuilt;
    return this.few(out);
  }

  private few<T>(all: T[]): T[] {
    if (all.length > MOST_PIECES) throw new NotBuilt(say.overBudget, 0, this.name.length);
    return all;
  }

  private item(p: Piece, item: Item, g: Group): Piece[] {
    if (item.bridge) return [this.bridged(p, item, item.bridge, this.said(g.core.from, g.core.to), new Map(g.stereo.flatMap((s) => ("label" in s ? [[s.locant, s.label] as const] : []))))];
    const on = this.said(g.core.from, g.core.to);
    const all = item.group === "acid hydrogen" ? [] : this.group(item.group);
    const made = item.beforePerfluoro ? all.map((q) => ({ ...q, atoms: q.atoms.map((a) => ({ ...a, hydrogensStay: true as const })) })) : all;
    const short = item.group !== "acid hydrogen" && "row" in item.group.core.base && item.group.core.base.row.onAmino;
    if (short && !("row" in g.core.base && g.core.base.row.amino)) this.stop(say.aminoOnly(this.said(item.from, item.to)), item);
    // ("1,1-dioxidopenam": the charge on oxygen is the older way to write S=O, P-65.6.3.5.2)
    const sulfurs = p.steroids && item.locants?.length === item.n && made.length === 1 && made[0].atoms.length === 1 && made[0].atoms[0].el === "O" && made[0].atoms[0].charge === -1 ? item.locants.map((l) => p.places.get(l) ?? -1) : [];
    if (sulfurs.length && sulfurs.every((a) => p.atoms[a]?.el === "S" && p.atoms[a].h === 0 && sulfurs.filter((x) => x === a).length < 3)) {
      const room = copy(p);
      for (const a of sulfurs) room.atoms[a].h += 2;
      const [oxo] = made;
      return [this.joined(room, { ...oxo, atoms: [{ ...oxo.atoms[0], charge: 0 }], join: { ...oxo.join!, order: 2 } }, sulfurs, item, [], item.locants!)];
    }
    const pieces = onChain(item, g) ? made.map((q) => ({ ...q, faults: new Set([...q.faults].filter((f) => f !== "place" && f !== "bracket")) })) : isAmine(g) && onNitrogen(item) && item.group !== "acid hydrogen" && item.group.loose === "row" ? made.map((q) => ({ ...q, faults: withFault(q.faults, "bracket") })) : made;
    if (pieces.some((q) => !q.join)) this.stop(say.manyPlaces(this.said(item.from, item.to)), item);
    if (p.first != null && (item.locants ? item.locants.length === 1 && /^[omp]$/.test(item.locants[0]) : item.n === 1)) {
      const way = item.locants ? [p.places.get(item.locants[0])!, ...(item.n === 2 ? [p.first] : [])] : [p.first];
      return pieces.map((q) => this.joined(p, q, way, item, []));
    }
    if (item.locants) {
      if (item.locants.length !== item.n) this.stop(say.nowhere(this.said(item.from, item.to), on), item);
      const at = item.locants.map((l) => p.places.get(l) ?? hydroxyAt(p, l) ?? this.stop(say.noPlace(l, on), item));
      return pieces.map((q) => this.joined(p, q, at, item, [], item.locants!));
    }
    return pieces.flatMap((q) => {
      const order = q.join!.order;
      // (on an amino acid, a group that protects nitrogen: on each nitrogen that has hydrogen and a place, the one of the centre first)
      if ("row" in g.core.base && g.core.base.row.amino && protectsNitrogen(q)) {
        const nitrogens = [...new Set(p.places.values())].filter((a) => p.atoms[a].el === "N" && p.atoms[a].h > 0).sort((a, b) => a - b);
        const ways = choices(nitrogens.map((a) => p.atoms[a].h), item.n);
        if (ways.length) return this.few(ways).map((w) => this.joined(p, q, w.map((k) => nitrogens[k]), item, ways.length > 1 ? ["place"] : []));
      }
      // (an acyl group before an acid that has a hydroxy group by its own name is that group's ester: "acetylcarnitine", "benzoylglycolic acid")
      if ("row" in g.core.base && !g.core.base.row.amino && g.core.base.row.kind === "functional" && !g.core.end && ofAcyl(q)) {
        const oxygens = hydroxyOfAcid(p);
        const ways = choices(oxygens.map(() => 1), item.n);
        if (ways.length) return this.few(ways).map((w) => this.joined(p, q, w.map((k) => oxygens[k]), item, ways.length > 1 ? ["place"] : []));
      }
      // (the O of an amino acid's carboxyl group holds a group only where the name says its place: "O4-")
      const said = "row" in g.core.base && g.core.base.row.amino ? [...p.places].filter(([l]) => /^O\d$/.test(l)).map(([, a]) => a) : [];
      // (the hydrogen of an aldehyde is the last a name without places takes: with a group there it is an aldehyde no more, P-66.6.1.1.1)
      const free = p.open.filter((a) => !said.includes(a));
      const others = free.filter((a) => !aldehydic(p, a));
      const waysOn = (of: number[]) => choices(of.map((a) => Math.floor(p.atoms[a].h / order)), item.n);
      // (but an aryl group beside an oxo group that the name puts on the chain's last carbon is meant there first: "4-oxo-phenylbutanoic acid", as the acylation of benzene gives it)
      const ends = item.n === 1 && order === 1 && !p.formyl && g.core.end?.row.word !== "al" && arylic(q) ? free.filter((a) => aldehydic(p, a)) : [];
      const open = waysOn(others).length ? [...ends, ...others] : free;
      const ways = waysOn(open);
      // (the acid's two oxygens are alike: one way for one group, one for two)
      const acid = "row" in g.core.base && g.core.base.row.onAcid && order === 1 && byCarbon(q) ? p.bonds.flatMap(({ a, b }) => (p.atoms[a].el === "P" && p.atoms[b].el === "O" && p.atoms[b].h > 0 ? [b] : [])) : [];
      if (acid.length >= item.n) {
        const on = acid.slice(0, item.n);
        const made = this.joined(p, q, on, item, ["apart"]);
        return [{ ...made, esters: made.esters.filter((e) => !on.includes(e.atom)) }, ...this.few(ways).map((w) => this.joined(p, q, w.map((k) => open[k]), item, []))];
      }
      // (a group of carbon on a parent that has nitrogen too: "dimethylacetamide" has them on the one or the other, and both are given)
      const letters = "row" in g.core.base && !g.core.end && q.atoms[q.join!.atom].el === "C" ? [...p.places].filter(([l, a]) => /^N'*$/.test(l) && !p.open.includes(a)).map(([, a]) => a) : [];
      const onN = choices(letters.map((a) => Math.floor(p.atoms[a].h / order)), item.n).map((w) => this.joined(p, q, w.map((k) => letters[k]), item, ["place"]));
      if (!ways.length && !onN.length) this.stop(say.nowhere(this.said(item.from, item.to), on), item);
      return this.few([...onN, ...this.few(ways).map((w) => {
        const chained = w.map((k) => longerBy(p, q.tail, open[k]));
        return this.joined(p, q, w.map((k) => open[k]), item, [...(ways.length > 1 || onN.length ? (["place"] as const) : []), ...chained.flatMap((f) => (f ? [f] : []))]);
      })]);
    });
  }

  /** Two places of a steroid joined, by what is between: a side said of one end is the side of both. */
  private bridged(p: Piece, item: Item, word: string, on: string, front: ReadonlyMap<string, string>): Piece {
    const own = p.steroids?.[0]?.own;
    const ends = item.locants!.map((l) => p.places.get(l));
    if (ends.some((a) => a == null)) return this.stop(say.nowhere(word, on), item);
    if (!DEHYDRO[word] && ends.length > 2) return [0, 2].reduce((q, k) => this.bridged(q, { ...item, locants: item.locants!.slice(k, k + 2) }, word, on, front), p);
    const [a, b] = ends as number[];
    // (an atom that has a double bond already is bridged by "dihydro" said too, P-31.2.2)
    // (two oxygen atoms with carbon between close a ring over two neighbours, of an aromatic ring too)
    if (item.anyParent && DIOXY.includes(word)) {
      if (!p.bonds.some((i) => (i.a === a && i.b === b) || (i.a === b && i.b === a))) return this.stop(say.nowhere(word, on), item);
    } else if (item.anyParent && ends.some((x) => p.bonds.some((i) => i.order > 1 && (i.a === x || i.b === x)))) return this.stop(say.nowhere(word, on), item);
    const out = copy(p);
    if (DEHYDRO[word]) {
      for (let k = 0; k < ends.length; k += 2) {
        const i = out.bonds.findIndex((x) => (x.a === ends[k] && x.b === ends[k + 1]) || (x.b === ends[k] && x.a === ends[k + 1]));
        if (i < 0) return this.stop(say.nowhere(word, on), item);
        for (const d of [0, 1]) this.take(out, ends[k + d]!, 1, item, item.locants![k + d]);
        out.bonds[i] = { ...out.bonds[i], order: out.bonds[i].order + 1 };
      }
      return out;
    }
    for (const [k, x] of [a, b].entries()) this.take(out, x, 1, item, item.locants![k]);
    const from = out.atoms.length;
    const f = fragmentOf({ word, kind: "prefix", structure: BRIDGES[word] } as Row);
    // (one atom between has no place for both its bonds on one carbon)
    if (a === b && f.joins[0].atom === f.joins[1].atom) return this.stop(say.nowhere(word, on), item);
      out.atoms.push(...f.atoms.map(({ locant: _, ...a }) => a));
    out.bonds.push(...f.bonds.map((x) => ({ a: x.a + from, b: x.b + from, order: x.order })), ...f.joins.map((j, k) => ({ a: k ? b : a, b: j.atom + from, order: 1 })));
    // (on a parent with no sides of its own, a flavonoid or a lignan, the two places are all that is said)
    if (a === b || !own) return out;
    const inRing = (x: number) => p.steroids![0].rings.some((r) => r.includes(x));
    // (in front of the whole name too: "(11beta,16alpha)-...-16,17-[(1-methylethylidene)bis(oxy)]pregna...")
    const said = item.locants!.map((l) => own.get(l) ?? [front.get(l)].find((s) => s && /[\u03b1\u03b2]/.test(s)));
    const side = said.find((s) => s);
    // (R or S said at both ends says it too: "(9S,11R)-9,11-epidioxyprostane")
    if (!side && item.locants!.every((l) => /^[RS]$/.test(front.get(l) ?? ""))) return out;
    if (!side) {
      // (two atoms of double bonds lie in one plane; where one end is a methyl of the parent and the other has its hand from the parent, there is one place left)
      const inParent = (x: number) => p.bonds.filter((i) => (i.a === x || i.b === x) && p.steroids![0].bonds.some((j) => (j.a === i.a && j.b === i.b) || (j.a === i.b && j.b === i.a)));
      const [flat, held, end] = [(x: number) => inParent(x).some((i) => i.order === 2), (x: number) => p.steroids![0].hands.some((h) => h.atom === x), (x: number) => inParent(x).length === 1];
      if ((flat(a) && flat(b)) || (held(a) && end(b)) || (held(b) && end(a))) return out;
      return this.stop(say.bridgeSide(word), item);
    }
    [a, b].forEach((x, k) => {
      if (inRing(x)) out.steroids = sided(out.steroids!, { atom: x, next: from + f.joins[k].atom, side: said[k] ?? side, locant: item.locants![k] });
    });
    return out;
  }

  /** `q` on each of the atoms `at` of `p`. */
  private joined(p: Piece, q: Piece, at: number[], where: { from: number; to: number }, faults: Fault[], locants: string[] = []): Piece {
    const out = copy(p);
    at.forEach((a, k) => {
      const side = p.steroids?.[0]?.own?.get(locants[k]);
      if (side) out.steroids = sided(out.steroids!, { atom: a, next: out.atoms.length + q.join!.atom, side, locant: locants[k] });
      if (q.steroids) {
        const n = out.atoms.length;
        const moved = q.steroids.map((s) => ({ ends: s.ends?.map((x) => x + n), hands: s.hands.map((h) => ({ ...h, atom: h.atom + n, neighbours: h.neighbours.map((x) => (x < 0 ? x : x + n)) })), rings: s.rings.map((r) => r.map((x) => x + n)), bonds: s.bonds.map((b) => ({ a: b.a + n, b: b.b + n })), sides: s.sides.map((x) => ({ ...x, atom: x.atom + n, next: x.next == null ? null : x.next + n })) }));
        // (the first is the parent's own, or none)
        out.steroids = [...(out.steroids ?? [{ hands: [], rings: [], bonds: [], sides: [] }]), ...moved];
      }
      const from = out.atoms.length;
      if (!q.join) this.stop(say.manyPlaces(this.said(where.from, where.to)), where);
      const { atom, order } = q.join!;
      // ("diazo" is a group of carbon only, P-61.4: "diazoamino" is another word, for three nitrogens in a row)
      if (order === 2 && q.atoms[atom].charge && out.atoms[a].el !== "C") this.stop(say.onlyOnCarbon(this.said(where.from, where.to)), where);
      this.take(out, a, order, where, locants[k] ?? "");
      out.atoms.push(...q.atoms.map((x) => ({ ...x })));
      out.bonds.push(...q.bonds.map((b) => ({ a: b.a + from, b: b.b + from, order: b.order })), { a, b: atom + from, order });
      out.marks.push(...q.marks.map((m) => ({ ...m, from: m.from + from, to: m.to + from, ...(m.atom != null ? { atom: m.atom + from } : {}), ...(m.next != null ? { next: m.next + from } : {}) })));
      if (q.words) out.words = [...(out.words ?? []), ...q.words.map((w) => ({ ...w, from: w.from + from, on: w.on != null ? w.on + from : w.f.joins.length ? a : null }))];
      if (q.acids) out.acids = [...(out.acids ?? []), ...q.acids.map((x) => ({ ...x, centres: x.centres.map((c) => ({ ...c, atom: c.atom + from, neighbours: c.neighbours.map((n) => (n < 0 ? n : n + from)) })) }))];
    });
    if ((this.atoms += out.atoms.length) > MOST_ATOMS) throw new OverBudget();
    const inner = q.held && at.every((a) => /^[NOS]$/.test(p.atoms[a].el)) ? meantFaults(q.faults, q.held) : q.faults;
    return { ...out, faults: withFault(withFault(p.faults, ...inner), ...faults) };
  }

  /** `n` hydrogens of an atom given up for bonds. */
  private take(p: Piece, atom: number, n: number, where: { from: number; to: number }, locant: string) {
    const a = p.atoms[atom];
    if (a.h < n) this.stop(say.noRoom(a.el, locant || ([...p.places].find(([, i]) => i === atom)?.[0] ?? "")), where);
    a.h -= n;
  }

  /** The parent with its ending. */
  /**
   * "3-oxoandrostanone": a ketone by its ending beside groups that have places, its own place left out. Of a steroid it is the one of the two places
   * general use has ketones at that no group has ("androstanedione": both). Elsewhere an oxo group beside it with a place may be the same ketone said twice, and where two places are left nothing says which is meant.
   */
  private ketone({ core, items }: Group): { core: Group["core"]; /** What is said where more than one place is left. */ unsure?: string } {
    const { base, end } = core;
    if (!end || end.row.word !== KETONE || end.locants || ("size" in base ? !base.ring : !("row" in base) || base.row.mancude)) return { core };
    const said = this.said(core.from, core.to);
    const usual = "size" in base && base.cage?.parent ? KETONES_IN_USE.find(({ of }) => of.test(said))?.at : undefined;
    const placed = items.filter((i) => i.locants && i.group !== "acid hydrogen");
    if (usual) {
      const left = usual.filter((l) => !placed.some((i) => i.locants!.some((x) => /^\d+/.exec(x)?.[0] === l)));
      if (left.length === end.n) return { core: { ...core, end: { ...end, locants: left } } };
    }
    const oxo = placed.some(({ group }) => group !== "acid hydrogen" && "row" in group.core.base && group.core.base.row.structure === "*=O");
    return { core, ...(usual || oxo ? { unsure: say.whichKetone(said) } : {}) };
  }

  private core(group: Group): Piece[] {
    const { core, unsure } = this.ketone(group);
    const out = this.coreAt({ ...group, core });
    return unsure && out.length > 1 ? this.stop(unsure, core) : out;
  }

  private coreAt({ core, hydro = [], items }: Group): Piece[] {
    const { base } = core;
    let out: Piece[];
    if ("rings" in base) return this.assembly(base, core, hydro, items);
    if ("row" in base && base.row.facing?.every((ring) => lopsided(ring, items, core))) this.stop(say.facing(this.said(core.from, core.to)), core);
    const hydrated = "row" in base && hydro.length && hydro.every((h) => h.locants?.length === h.n) ? hydratedCarotene(base.row, hydro.flatMap((h) => h.locants!)) : null;
    if (hydrated) return this.core({ core: { ...core, base: { ...base, row: hydrated } }, items } as Group);
    const set = "row" in base ? !!base.row.mancude : !!base.ending && !base.ending.full;
    if (!set && hydro.length) this.stop(say.nowhere(this.said(hydro[0].from, hydro[0].to), this.said(core.from, core.to)), hydro[0]);
    if (set) {
      const rings = "row" in base ? (base.isomer ? [base.row.isomers![base.isomer]] : base.row.structure ? [base.row.structure] : structuresOf(base.row)).map((s) => this.ofRing(base.row, s)) : this.mixed(base, core);
      const whole = this.each(rings, (r) => this.shared(r, core, hydro, items) ?? this.withHydrogen(r, core, hydro, "row" in base && base.row.hydrogen ? [base.row.hydrogen] : [], items, "row" in base ? base.row : undefined));
      return this.each(core.unsaturated.reduce((all, e) => this.each(all, (p) => [this.beside(p, e, core, ("row" in base && base.row.holds) || [])]), whole), (p) => this.withRoom(p, core));
    }
    if ("row" in base) out = (base.isomer ? [base.row.isomers![base.isomer]] : structuresOf(base.row)).flatMap((s) => numberings(base.row, items).map((row) => this.ofRow(row, row.structure === base.row.structure ? s : row.structure!, core.hand)));
    else if (base.ending) out = this.mixed(base, core).map((r) => pieceOf(r));
    else {
      const { size, ring, cage } = base;
      if (ring && size < 3) this.stop(say.ringTooSmall(size), core);
      // (the two of ethane are alike too: its one suffix is at 1)
      const chain = { chain: ring || base.hydride ? 0 : size, even: (ring || size === 2) && !cage && (!base.atoms.length || base.hydride === "like") };
      out = cage?.parent ? [this.steroid(cage, core)] : (base.atoms.length ? this.mixed(base, core) : [bare(Array.from({ length: size }, () => "C"), cage ? cage.bonds : round(size, ring))]).map((r) => this.raised(pieceOf(r, chain), core));
      const suffix = core.end?.row.kind === "suffix" || core.end?.row.kind === "ester";
      // (the carbons that are aldehydes' have no bond to spare: a double bond without a place is not at them, which would make a ketene)
      const aldehydes = core.end?.row.word === "al" && !ring ? [0, size - 1].slice(0, core.end.n) : [];
      for (const e of core.unsaturated) out = this.few(out.flatMap((p) => this.unsaturated(p, e, core, ring && !cage && !base.atoms.length && !suffix && core.unsaturated.length === 1, cage, aldehydes)));
    }
    if ("row" in base || base.ending) out = out.map((p) => this.raised(p, core));
    out = this.each(out, (p) => this.finished(p, core));
    return this.each(out, (p) => this.withRoom(p, core));
  }

  /** A parent whose atoms have room for their bonds: one with more than it has, "5-azaspiro[4.5]decane", is a compound as an ion only, "5-azaspiro[4.5]decan-5-ium". */
  private withRoom(p: Piece, core: Group["core"]): Piece[] {
    const over = p.atoms.findIndex((a) => a.h < 0);
    return over < 0 ? [p] : this.stop(say.noRoom(p.atoms[over].el, [...p.places].find(([, i]) => i === over)?.[0] ?? ""), core);
  }

  /** A steroid's parent: its numbers each way they are written, its hands, and the sides said before it. */
  private steroid({ parent, faces = [] }: Cage, core: Group["core"]): Piece {
    const { places, sides } = placesOf(parent!);
    const made = pieceOf(bare(parent!.els, parent!.bonds, parent!.locants), { chain: 0, even: false });
    made.places = new Map(places);
    // (the C=O of a lactone)
    parent!.bonds.forEach((b, i) => {
      if (b.order === 1) return;
      made.bonds[i] = { ...made.bonds[i], order: b.order };
      for (const x of [b.a, b.b]) made.atoms[x].h -= b.order - 1;
    });
    const said = faces.map(({ locant, side }) => {
      const atom = made.places.get(locant);
      if (atom == null) this.stop(say.noPlace(locant, this.said(core.from, core.to)), core);
      if (!parent!.rings.some((r) => r.includes(atom!))) this.stop(say.noSide(`${locant}${side}`), core);
      // (of a chain or methyl of the parent the letter is the chain's own, P-101.2.6.1.1)
      const out = parent!.bonds.flatMap(({ a, b }) => (a === atom ? [b] : b === atom ? [a] : [])).filter((n) => !parent!.rings.some((r) => r.includes(n)) && !parent!.open?.includes(n));
      const closed = parent!.closed?.find((c) => c.atom === atom);
      if (closed) return { atom: atom!, next: closed.next, side, locant };
      if (parent!.hands.some((h) => h.atom === atom && h.side)) return { atom: atom!, next: null, side, locant };
      if (out.length === 2 && out.every((n) => parent!.els[n] === "C")) return { atom: atom!, next: letterIsOf(out, (n) => parent!.locants[n]), side, locant };
      // (of morphinan's 9 too: its nitrogen is the one end of the bridge whose other end, at 13, is a carbon)
      return { atom: atom!, next: out.length === 1 && (parent!.els[out[0]] === "C" || bridgedToCarbon(parent!, atom!, out[0])) ? out[0] : null, side, locant };
    });
    return { ...made, steroids: [{ own: sides, ends: parent!.ends, open: parent!.open, hands: parent!.hands, rings: parent!.rings, bonds: parent!.bonds, sides: [...(parent!.closed ?? []).map((c) => ({ ...c, locant: parent!.locants[c.atom] })), ...said] }] };
  }

  /** A chain or ring with its atoms that are not carbon, where the name puts them; each way where it does not say. */
  private mixed(base: { size: number; ring: boolean; atoms: Ending[]; ending?: Row; cage?: Cage; hydride?: "like" | "turn" }, core: Group["core"]): Bare[] {
    const { size, ring, atoms } = base;
    const all = atoms.flatMap((a) => Array.from({ length: a.n }, (_, k) => ({ el: fragmentOf(a.row).atoms[0].el, locant: a.locants?.[k] })));
    const on = this.said(core.from, core.to);
    let ways: string[][];
    if (all.every((a) => a.locant)) {
      const els = Array.from({ length: size }, () => "C");
      for (const a of all) {
        const i = Number(a.locant) - 1;
        if (els[i] !== "C") this.stop(say.noPlace(a.locant!, on), core);
        els[i] = a.el;
      }
      // (a ring's place 1 is such an atom, P-22.2.2.1.1 and .2: in "1-methyl-3-oxetanone" the 3 is not the oxygen's, and there is no such compound)
      if (ring && !base.cage && els[0] === "C") this.stop(say.noPlace(all[0].locant!, on), core);
      ways = [els];
    } else ways = ring && !base.cage && all.every((a) => !a.locant) ? this.few(arrangements(size, all.map((a) => a.el))) : [];
    if (!ways.length || size < 3 && ring) this.stop(say.nowhere(on.slice(0, 24), on), core);
    if (ring && ways.length && !all.some((a) => a.locant)) {
      // (a halogen has one bond: a ring holds one only where its name says of more, P-14.1.3)
      if (!core.high && all.some((a) => bondsOf(a.el) === 1)) this.stop(say.halogenInRing(on), core);
      // (the places may be left out only where there is no choice, P-22.2.2.1.7: nobody means all eight rings of "tetrazocane")
      const mancude = !!base.ending && !base.ending.full;
      // (the ending says there is a double bond: "pentathiepine" has its two carbons side by side)
      const held = mancude ? ways.filter((els) => els.some((el, i) => bondsOf(el) > 2 && bondsOf(els[(i + 1) % size]) > 2)) : ways;
      if (all.length > 3 && held.length > 1) {
        const meant = RINGS_MEANT.find((r) => r.size === size && r.atoms === all.map((a) => a.el).join(""));
        if (!meant || !mancude) this.stop(say.placesNeeded(on, all.length), core);
        ways = ways.filter((els) => els.every((el, i) => (el !== "C") === meant!.places.includes(i + 1)));
      }
    }
    return ways.map((els) => bare(els, base.cage ? base.cage.bonds : round(size, ring)));
  }

  /** Like rings joined in a row (P-28): each with its own locants, the second's primed, or the ring's number before them; its double bonds are set with the junctions there (P-28.2.3). */
  private assembly(base: { rings: number; junctions: [string, string][] | null; double?: true; of: { size: number; ring: boolean; atoms: Ending[]; ending?: Row } | { row: Row; isomer?: string } }, core: Group["core"], hydro: Hydro[], items: Group["items"]): Piece[] {
    const { rings, of } = base;
    const junctions = base.junctions ?? [["1", "1'"] as [string, string]];
    const composite = junctions.some((p) => p.join().includes("^"));
    const shapes = "row" in of ? (of.isomer ? [of.row.isomers![of.isomer]] : of.row.structure ? [of.row.structure] : structuresOf(of.row)).map((s) => this.ofRing(of.row, s)) : of.ending || of.atoms.length ? this.mixed(of, core) : [bare(Array.from({ length: of.size }, () => "C"), round(of.size, true))];
    const mancude = "row" in of ? !!of.row.mancude || fragmentOf(of.row, of.isomer ? of.row.isomers![of.isomer] : undefined).bonds.some((b) => b.order > 1) : !!of.ending && !of.ending.full;
    const named = (l: string, k: number) => (!l ? "" : composite ? `${k + 1}^${l}` : l + "'".repeat(k));
    return this.each(shapes, (one) => {
      const n = one.atoms.length;
      const many = Array.from({ length: rings }, (_, k) => k);
      const locants = many.flatMap((k) => one.locants.map((l) => named(l, k)));
      const at = (l: string) => (locants.includes(l) ? locants.indexOf(l) : this.stop(say.noPlace(l, this.said(core.from, core.to)), core));
      const within = many.flatMap((k) => one.bonds.map((b) => ({ a: b.a + k * n, b: b.b + k * n })));
      // (each joins a ring to the next one: what it says else is no row)
      const between = junctions.map(([p, q], k) => {
        const [a, b] = [at(p), at(q)];
        return Math.floor(a / n) === k && Math.floor(b / n) === k + 1 ? { a, b } : this.stop(say.noPlace(q, this.said(core.from, core.to)), core);
      });
      const r: Bare = { ...bare(many.flatMap(() => one.atoms.map((a) => a.el)), [...within, ...between], locants), able: within.length };
      if (base.double)
        for (const b of r.bonds.slice(within.length)) {
          b.order = 2;
          for (const x of [b.a, b.b]) r.atoms[x].h--;
        }
      for (const a of r.atoms) if (a.h < 0) this.stop(say.nowhere(this.said(core.from, core.to), this.said(core.from, core.to)), core);
      if (!mancude) {
        if (hydro.length || core.hydrogens) this.stop(say.hydrogenUnfit(this.said(core.from, core.to)), core);
        const p = pieceOf(r);
        return this.finished(p, core);
      }
      const usual = "row" in of && of.row.hydrogen ? many.map((k) => named(of.row.hydrogen!, k)) : [];
      return this.withHydrogen(r, core, hydro, usual, items, "row" in of ? of.row : undefined);
    });
  }

  private ofRing(row: Row, structure: string): Bare {
    const f = fragmentOf(row, structure);
    return bare(f.atoms.map((a) => a.el), f.bonds, f.atoms.map((a) => a.locant));
  }

  /** The atoms with the bonding numbers the name says, where no double bond of a ring is set by them (P-14.1.3). */
  private raised(p: Piece, core: Group["core"]): Piece {
    if (!core.high) return p;
    const atoms = p.atoms.map((a) => ({ ...a }));
    for (const [l, n] of core.high) {
      const atom = atoms[l ? (p.places.get(l) ?? -1) : p.open[0]];
      // (of N and O as an ion only, and anything else is no bonding number)
      if (!atom || !bondsHigher(atom.el, n)) return { ...p, atoms: this.bonded(p.atoms, core, (x) => (x ? (p.places.get(x) ?? -1) : p.open[0])) };
      atom.h += n - bondsOf(atom.el);
    }
    return { ...p, atoms };
  }

  /** Atoms with the hydrogen of their bonding numbers (P-14.1.3): read for sulfur with two bonds in its ring and phosphorus with two or three only. */
  private bonded<A extends { el: string; h: number }>(atoms: A[], core: Group["core"], at: (l: string) => number): A[] {
    const made = atoms.map((a) => ({ ...a }));
    for (const [l, n] of core.high ?? []) {
      const atom = made[at(l)];
      // (a ring's N, O or S with a bond more is a cation's only, P-73.3.1; where two rings meet on it, it has more bonds than hydrogen to give)
      const cation = [core.ium, core.end].some((e) => e && onParent(e) && e.row.value === 0 && (!e.locants || e.locants.includes(l)));
      if (!atom || (atom.h > 0 && atom.el !== "P") || !(atom.el === "S" ? n === 4 || n === 6 : (atom.el === "P" && n === 5) || cation && n === bondsOf(atom.el) + 2)) this.stop(say.noPlace(l, this.said(core.from, core.to)), core);
      atom.h += n - bondsOf(atom.el);
    }
    return made;
  }

  /**
   * A ring with as many double bonds as it can have, by the hydrogen its name gives: the atoms indicated, those the hydro prefixes and a suffix
   * take out of the double bonds; where one more has to be and the name does not say which, every way (P-14.7, P-31.2.2).
   */
  private withHydrogen(ring: Bare, core: Group["core"], hydro: Hydro[], usual: readonly string[], items: Group["items"], row?: Row, exact = false): Piece[] {
    // (what the name states of nitrogen goes before the forms its word may have)
    if (row?.tautomers && !core.hydrogens) {
      const held = (on: readonly string[], only: boolean) => this.withHydrogen(ring, core, hydro, usual, items, { ...row, tautomers: undefined, holds: [...(row.holds ?? []), ...on] }, only);
      return hydro.length ? this.ofForms(ring, core, hydro, items, row, held) : row.tautomers.flatMap((on) => held(on, exact));
    }
    const r = { ...ring, atoms: this.bonded(ring.atoms, core, (l) => ring.locants.indexOf(l)) };
    const high = new Set((core.high ?? []).map(([l]) => r.locants.indexOf(l)));
    const on = this.said(core.from, core.to);
    const at = (l: string) => {
      const i = r.locants.indexOf(l);
      return i < 0 ? this.stop(say.noPlace(l, on), core) : i;
    };
    // (the hydrogen that "ylium" takes from an atom with a bond more is none of a double bond: an N two rings share has no other, P-73.3.1)
    const hydride = [core.ium, core.end].find((e) => e && onParent(e) && e.row.value === 0);
    const leaving = (i: number) => (hydride && high.has(i) && (!hydride.locants || hydride.locants.includes(r.locants[i])) ? 1 : 0);
    const can = r.atoms.flatMap((a, i) => ((bondsOf(a.el) > 2 || high.has(i)) && a.h - leaving(i) > 0 && !row?.bridge?.includes(r.locants[i]) ? [i] : []));
    const { end } = core;
    // ("pyridin-1(2H)-ide": the other of the two hydrogens added is at the charge, which takes it as a hydron, P-72.2.2.1.1)
    const need = !end ? 0 : end.row.kind === "valence" ? end.row.value! : end.added?.length && end.row.kind === "ion" && end.row.value === -1 ? 1 : end.row.structure ? fragmentOf(end.row).joins.reduce((n, j) => n + j.order, 0) + (end.row.at === "end" ? 1 : 0) : 0;
    const said = [...(core.hydrogens ?? []), ...(row?.holds ?? []), ...(end?.added ?? [])];
    // (each place the suffix may be at, where its own is left out)
    const hydronated = !core.ium || core.high || hydronGone(core.ium) ? [] : (core.ium.locants?.map(at) ?? this.onlyOne(r, core.ium));
    const plus = (l: string) => (hydronated.includes(at(l)) ? 1 : 0);
    const forced = (ls: string[]) => ls.filter((l) => r.atoms[at(l)].h - 1 + plus(l) < need * ls.filter((x) => x === l).length);
    // (a hydron asks for no hydrogen of the ring: its place is sought when the double bonds are set)
    const all = !end || (!need && !end.locants) ? [null] : end.locants ? [end.locants] : choices(r.atoms.map((a, i) => (r.locants[i] ? Math.floor(a.h / need) : 0)), end.n).map((w) => w.map((i) => r.locants[i]));
    // (a place that needs no more hydrogen goes before one that does: a pyridinecarbonitrile is not on nitrogen)
    const least = Math.min(...all.map((ls) => (ls ? forced(ls).length : 0)));
    // (but the nitrogen with the ring's own hydrogen is one too where general use holds the ring by it, "imidazolyl", and after the carbon in use: "pyrrolyl")
    const meant = end?.row.kind === "valence" && need === 1 && end.n === 1 && !end.locants ? heldBy(r, row, said, hydro.length > 0) : null;
    const places = all.filter((ls) => !ls || forced(ls).length === least || ls[0] === meant || (meant && ls[0] === row?.hydrogen));
    const out = places.flatMap((locants) => {
      const given = new Set([...said, ...hydro.flatMap((h) => h.locants ?? [])].map(at));
      for (const l of forced(locants ?? [])) given.add(at(l));
      const indicated = new Set((core.hydrogens ?? []).map(at));
      // (the hydrogen the name gives is the ring's own where the ring cannot be without; "octadecahydro-1H-cycloundeca[e]indene" counts it among the eighteen)
      const needed = indicated.size > 0 && !paired(new Set(can), r.bonds.slice(0, r.able));
      const loose = hydro.reduce((n, h) => n + (h.locants ? 0 : h.n), 0);
      // (they are added in pairs, P-31.1.4.2.4: one without a place would be lost in the ring's own)
      if (loose === 1) this.stop(say.hydrogenUnfit(this.said(core.from, core.to)), core);
      const sets = (n: number, beside: ReadonlySet<number> = given): Way[] => {
        const free = can.filter((i) => !beside.has(i));
        // (more hydrogens than places: only where those a suffix asks for are counted with them, "tetrahydrofuran-2(3H)-one" - what the ring itself must
        //  have never is - or, where the name gives none, the nitrogen two rings share is: "decahydroquinolizine")
        const counted = needed ? [...beside].filter((i) => !indicated.has(i)).length : beside.size;
        const shared = core.hydrogens || n % 2 ? 0 : r.atoms.filter((a, i) => a.el === "N" && !can.includes(i)).length;
        if (n > free.length && n !== free.length + counted && n !== free.length + shared) return [];
        return choices(free.map(() => 1), Math.min(n, free.length)).flatMap((w) => {
          const without = new Set([...beside, ...w.map((k) => free[k])]);
          const doubled = paired(new Set(can.filter((i) => !without.has(i))), r.bonds.slice(0, r.able));
          return doubled ? [{ without, doubled }] : [];
        });
      };
      // (an atom whose groups leave it no bond more is none of a double bond either, and printed names do not say so: 10 and 13 of a steroid)
      const taken = new Map<number, number>();
      const take = (l: string, n: number) => r.locants.includes(l) && taken.set(at(l), (taken.get(at(l)) ?? 0) + n);
      const held = items.flatMap(({ group, locants: ls }) => (group === "acid hydrogen" ? [] : (ls ?? []).map((l) => ({ l, n: bondsTaken(group) }))));
      for (const { l, n } of held) take(l, n);
      for (const l of need ? (locants ?? []) : []) take(l, need);
      const ion = [core.ium, end].find((e) => e?.row.kind === "ion");
      const room = (i: number) => r.atoms[i].h + (ion && r.atoms[i].el !== "C" && (ion.locants?.includes(r.locants[i]) ?? true) ? 1 : 0);
      const stated = new Set([...given, ...[...taken].flatMap(([i, n]) => (can.includes(i) && n >= room(i) ? [i] : []))]);
      const own = (ways: Way[]) => (usual.length ? ways.filter((w) => usual.every((l) => w.without.has(at(l)) || !can.includes(at(l)))) : []);
      let ways: Way[];
      if (!loose) {
        // (no more hydrogen than lets every other atom have a double bond)
        const least = (on: ReadonlySet<number>) => everyLeast(new Set(can.filter((i) => !on.has(i))), r.bonds.slice(0, r.able), MOST_PIECES)?.map((w) => new Set([...on, ...w]));
        // (`exact`: and none that the name does not say)
        ways = (least(stated) ?? this.stop(say.overBudget, core)).filter((on) => !exact || on.size === stated.size).flatMap((on) => sets(0, on));
        // (a hydron gone from an atom before the free valence: of the ways with as many hydrogens, those that have one there)
        const gone = core.ium && hydronGone(core.ium) ? ways.filter((w) => core.ium!.locants?.every((l) => w.without.has(at(l)))) : [];
        if (gone.length) ways = gone;
        if (ways.length > 1) ways = own(ways).length ? own(ways) : understood(r, ways);
        const grouped = stated.size > given.size;
        const more = !!hydro.length || need > 1 || held.some(({ l, n }) => n > 1 && r.locants.includes(l));
        const bare = !said.length && hydro.every((h) => h.n % 2 === 0);
        if (ways.length) ways = this.clear(r, ways, stated, can, { bare, grouped, more, open: places.length > 1 });
        // (that a group has no room is said of the group)
        if (!ways.length && !exact && grouped && bare) ways = understood(r, (least(given) ?? []).filter((on) => on.size <= given.size + 1).flatMap((on) => sets(0, on))).slice(0, 1);
      } else {
        const fit = (all: Way[]) => all.filter((w) => [...stated].every((i) => w.without.has(i)));
        ways = fit(sets(loose));
        if (!ways.length && !exact && !said.length && hydro.every((h) => h.n % 2 === 0)) {
          // (joined rings may each have one)
          let more = 0;
          while (!ways.length && more < (r.able == null ? 1 : 6)) ways = fit(sets(loose + ++more));
          if (own(ways).length) ways = own(ways);
          else if ((r.able ?? r.bonds.length) > r.atoms.length) {
            // (where the hydro prefixes' places are left out too, they are any beside the hydrogen of the ring itself)
            const on = fit(understood(r, sets(more)).flatMap((u) => sets(loose, u.without)));
            if (on.length) ways = on.filter((w, i) => on.findIndex((x) => [...x.without].every((a) => w.without.has(a))) === i);
          }
        }
      }
      // (an oxygen on two atoms side by side is no bridge of a fused system, P-25.4.1.2, but on them as on any parent: the "dihydro" of
      //  "1,2-epoxynaphthalene" is to be said, P-31.2.2. Across a ring it is one, and the double bonds are set once it is in, P-25.4.3.4.1)
      const pair = (row?.epoxy ?? []).map(at);
      const under = pair.filter((i, k) => can.includes(i) && r.bonds.some((b) => (b.a === i && b.b === pair[k ^ 1]) || (b.b === i && b.a === pair[k ^ 1])));
      const whole = ways;
      ways = ways.filter((w) => under.every((i) => w.without.has(i)));
      if (whole.length && !ways.length) this.stop(say.nowhere(EPOXY, on), core);
      return this.few(ways).map(({ without, doubled }) => {
        const p = pieceOf(r);
        // (a group on the one place that turns the ring into another than its word alone is: "2-hydroxyindoleacetic acid" with both groups on 2)
        const moved = !hydro.length && !core.hydrogens && usual.some((l) => can.includes(at(l)) && !without.has(at(l)));
        for (const i of doubled) {
          p.bonds[i] = { ...p.bonds[i], order: 2 };
          p.atoms[p.bonds[i].a].h--;
          p.atoms[p.bonds[i].b].h--;
        }
        return { p: { ...p, faults: withFault(p.faults, ...(ways.length > 1 || places.length > 1 ? (["place"] as const) : []), ...(moved ? (["moved"] as const) : []), ...(meant && locants && locants[0] !== meant ? (["second"] as const) : [])) }, locants };
      });
    });
    if (!out.length) this.stop(say.hydrogenUnfit(on), { from: hydro[0]?.from ?? core.from, to: core.to });
    return this.few(out.flatMap(({ p, locants }) => this.finished(p, core, end && { ...end, locants })));
  }

  /**
   * A ring whose word says which nitrogens have hydrogen, with hydro prefixes: these add what they say and no more (P-31.2.2). Where they leave
   * no double bonds for the word's own form, as many other nitrogens have the hydrogen, as few as can be moved; where none can, it is refused.
   */
  private ofForms(ring: Bare, core: Group["core"], hydro: Hydro[], items: Group["items"], row: Row, held: (on: readonly string[], only: boolean) => Piece[]): Piece[] {
    const forms = row.tautomers!;
    const said = [...(row.holds ?? []), ...hydro.flatMap((h) => h.locants ?? [])];
    const nitrogens = ring.locants.filter((l, i) => ring.atoms[i].el === "N" && ring.atoms[i].h > 0 && !said.includes(l));
    const moved = choices(nitrogens.map(() => 1), forms[0].length).map((w) => w.map((i) => nitrogens[i]));
    const kept = (on: string[]) => Math.max(...forms.map((f) => f.filter((l) => on.includes(l)).length));
    const tries = [forms, ...Array.from({ length: forms[0].length }, (_, k) => moved.filter((on) => kept(on) === forms[0].length - 1 - k))].filter((all) => all.length);
    let why: NotBuilt | null = null;
    for (const all of tries) {
      try {
        return this.each([...all], (on) => held(on, true));
      } catch (e) {
        if (!(e instanceof NotBuilt)) throw e;
        why = why ?? e;
      }
    }
    // (two bonds of its groups at a place without a hydro prefix, as of an oxo group, ask for hydrogen of their own)
    const bonds = (l: string) => items.reduce((n, { group, locants }) => n + (group === "acid hydrogen" ? 0 : (locants ?? []).filter((x) => x === l).length * bondsTaken(group)), 0);
    if (core.end || ring.locants.some((l) => l && !said.includes(l) && bonds(l) > 1)) return forms.flatMap((on) => held(on, false));
    throw why!;
  }

  /**
   * Of the ways that put hydrogen where the name says none (beside `stated`), those a name may leave to the reader, for the structure is clear
   * without (P-31.1.4): hydrogen on an atom beside which no other can have a double bond, then on nitrogen. `bare`: the name states no hydrogen of
   * the ring, or pairs of it only, and one more may be anywhere; `grouped`: its groups say where some is; `more`: hydro prefixes or a C=O ask for
   * more than the ring has by itself, as groups alone do not; `open`: the suffix's own place is left out too.
   */
  private clear(r: Bare, ways: Way[], stated: ReadonlySet<number>, can: readonly number[], { bare, grouped, more, open }: { bare: boolean; grouped: boolean; more: boolean; open: boolean }): Way[] {
    const bonds = r.bonds.slice(0, r.able).filter((b) => can.includes(b.a) && can.includes(b.b));
    const many = ways[0].without.size - stated.size;
    const one = bare && many <= (r.able == null ? 1 : 6);
    if (one && !grouped) return ways;
    // (a ring whose word has an ending for double bonds has one: of the sulfur rings "pentathiepine" is the one with its two carbons side by side)
    if (!more && many > 1 && !ways[0].doubled.length) return [];
    // (a carbon between two atoms that have no double bond in any case, as in 1,3-dioxole, is not counted)
    const inRow = new Set(bonds.flatMap((b) => [b.a, b.b]));
    const own = (w: Way) => [...w.without].filter((i) => inRow.has(i));
    const added = (w: Way) => own(w).filter((i) => !stated.has(i));
    if (!added(ways[0]).length) return ways;
    if (!more && (!one || own(ways[0]).length > inRow.size - mostPairs(inRow, bonds).size)) return [];
    if (one) return ways;
    if (open) return [];
    const carbons = (w: Way) => added(w).filter((i) => r.atoms[i].el === "C");
    const few = Math.min(...ways.map((w) => carbons(w).length));
    const least = ways.filter((w) => carbons(w).length === few);
    const settled = (w: Way) => carbons(w).every((i) => bonds.every((b) => (b.a !== i && b.b !== i) || w.without.has(b.a === i ? b.b : b.a)));
    return few > 1 || !settled(least[0]) ? [] : least;
  }

  private ofRow(row: Row, structure?: string, hand: Hand | null = null): Piece {
    const f = fragmentOf(row, structure);
    const places = new Map<string, number>();
    f.atoms.forEach((a, i) => a.locant && a.locant !== "*" && places.set(a.locant, i));
    for (const [l, as] of Object.entries(row.also ?? {})) places.set(l, as === "*" ? f.atoms.findIndex((a) => a.locant === "*") : places.get(as)!);
    // (a letter locant beside numbers is never left out: "chloroaniline" has its chlorine on carbon)
    const numbered = !row.amino && f.atoms.some((a) => /^\d/.test(a.locant));
    // (the O or S of an acid takes an ester's group, a word of its own: what stands right before "carbamothioate" is on N)
    const acidic = (l: string) => /^O\d$/.test(l) || (!!row.ester && !row.amino && /^[OS]$/.test(l) && f.atoms.some((x) => /^([NP]|As)$/.test(x.locant)));
    const open = f.atoms.flatMap((a, i) => (a.locant && !acidic(a.locant) && (!numbered || /^\d/.test(a.locant)) ? [i] : []));
    const atoms = f.atoms.map(({ locant: _, ...a }) => a);
    const made = { atoms, bonds: f.bonds.slice(), places, open, join: f.joins[0] ?? null, tail: 0, chain: row.kind === "prefix" && row.structure === "*C(=O)C" ? 2 : 0, even: open.length === atoms.length && atoms.every((a) => a.el === "C" && a.h === atoms[0].h), faults: new Set<Fault>(), esters: [] as Piece["esters"], ketones: [], ...(f.centres?.length ? { acids: [{ hand: row.spatial ? ("L" as const) : hand, ...(row.spatial ? { spatial: true as const } : {}), centres: f.centres }] } : {}) };
    const marks = (row.marks?.split(",") ?? []).map((m) => ({ label: m.slice(-1), locant: m.slice(0, -1), from: 0, to: atoms.length, atom: places.get(m.slice(0, -1)), next: places.get(oneOn(m.slice(0, -1))) }));
    const words: WordHands[] = marks.length ? [{ f, marks, key: `${structure ?? row.structure ?? row.skeleton}|${marks.map((m) => `${m.label}${m.atom}`).join()}`, related: !!row.related, yields: !!row.marksYield, from: 0, on: null, across: row.across }] : [];
    if (row.ester) made.esters = acidOxygens(f);
    if (row.kind !== "class" && row.kind !== "centre") return { ...made, marks: [], ...(words.length ? { words } : {}) };
    // (a class name's groups stand where its structure leaves them room)
    for (const j of f.joins) atoms[j.atom].h += j.order;
    return { ...made, marks: [], join: null, esters: f.joins.map((j) => ({ atom: j.atom, locant: "" })) };
  }

  /** A double bond in a part of a spiro name that has none of its own, from its place to the next one of that part. */
  private beside(p: Piece, e: Ending, core: { from: number; to: number }, holds: readonly string[]): Piece {
    const out = copy(p);
    for (const l of e.locants ?? [""]) {
      const [, n, primes, far] = /^(\d+)('*)(?:\((\d+)'*\))?$/.exec(l) ?? [];
      const next = far ?? String(Number(n) + 1);
      const ends = [n + primes, next + primes];
      const [x, y] = ends.map((k) => (holds.includes(k) ? p.places.get(k) : undefined));
      const i = p.bonds.findIndex((b) => (b.a === x && b.b === y) || (b.a === y && b.b === x));
      if (x == null || y == null || i < 0) this.stop(say.noPlace(l, this.said(core.from, core.to)), core);
      for (const a of [x, y]) this.take(out, a, e.row.value! - 1, core, "");
      out.bonds[i] = { ...out.bonds[i], order: out.bonds[i].order + e.row.value! - 1 };
    }
    return out;
  }

  /** Double or triple bonds; `first`: the one of a ring without a suffix is at 1 (P-31.1.3.1). */
  private unsaturated(p: Piece, e: Ending, core: { from: number; to: number }, first: boolean, cage?: Cage, full: readonly number[] = []): Piece[] {
    const more = e.row.value! - 1;
    const raised = (bonds: number[], faults: Fault[]) => {
      const out = copy(p);
      for (const i of bonds) {
        const b = out.bonds[i];
        this.take(out, b.a, more, core, "");
        this.take(out, b.b, more, core, "");
        out.bonds[i] = { ...b, order: b.order + more };
      }
      if (out.chain) out.kept = [...(out.kept ?? []), ...bonds.flatMap((i) => [out.bonds[i].a, out.bonds[i].b])];
      return { ...out, faults: withFault(out.faults, ...faults) };
    };
    if (e.locants)
      return [
        raised(
          e.locants.map((l) => {
            const m = /^(\d+)(?:\((\d+)\))?$/.exec(l);
            if (p.steroids) {
              const s = /^(\d+a?)(?:\((\d+(?:\^\d)?a?)\))?$/.exec(l);
              const next = s && (s[2] ?? (!s[1].endsWith("a") && p.places.get(`${s[1]}a`) !== p.places.get(s[1]) && p.places.has(`${s[1]}a`) ? `${s[1]}a` : String(parseInt(s[1], 10) + 1)));
              const [x, y] = s ? [p.places.get(s[1]), p.places.get(next!)] : [];
              const k = x == null || y == null ? -1 : p.bonds.findIndex((b) => (b.a === x && b.b === y) || (b.a === y && b.b === x));
              return k < 0 ? this.stop(say.noPlace(l, this.said(core.from, core.to)), core) : k;
            }
            const [a, b] = m ? [Number(m[1]) - 1, m[2] ? Number(m[2]) - 1 : cage && Number(m[1]) - 1 === cage.last ? 0 : cage ? Number(m[1]) : Number(m[1]) % p.open.length] : [-1, -1];
            const i = p.bonds.findIndex((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
            return i < 0 ? this.stop(say.noPlace(l, this.said(core.from, core.to)), core) : i;
          }),
          [],
        ),
      ];
    if (first && e.n === 1) return [raised([0], [])];
    const ways = this.few(choices(p.bonds.map((b) => (full.includes(b.a) || full.includes(b.b) ? 0 : 1)), e.n)).filter((w) => p.atoms.every((a, i) => a.h >= more * w.filter((k) => p.bonds[k].a === i || p.bonds[k].b === i).length));
    if (!ways.length) this.stop(say.nowhere(e.row.word.replace(/[()]/g, ""), this.said(core.from, core.to)), core);
    // (two double bonds on one carbon are the last that are meant: "hexadienoic acid")
    const cumulated = (w: readonly number[]) => w.some((k, i) => w.some((l, j) => j > i && [p.bonds[l].a, p.bonds[l].b].some((a) => a === p.bonds[k].a || a === p.bonds[k].b)));
    return [...ways.filter((w) => !cumulated(w)), ...ways.filter(cumulated)].map((w) => raised(w, ways.length > 1 ? ["place"] : []));
  }

  /**
   * A cation at an atom that has one bond more in the ring than in the neutral one - N that rings share, O or S - and no hydrogen: what "quinolizinium"
   * and "phenothiazin-5-ium" are in use, by the structure that P-73.3.1 names "5\u03bb5-...-5-ylium". Null where the hydrogens named leave no such ring.
   */
  private shared(r: Bare, core: Group["core"], hydro: Hydro[], items: Group["items"]): Piece[] | null {
    const e = [core.ium, core.end].find((x) => x && onParent(x) && x.row.value === 1);
    if (!e || core.high) return null;
    const bonds = (i: number) => r.bonds.filter((b) => b.a === i || b.b === i).length;
    const at = e.locants ? e.locants.map((l) => r.locants.indexOf(l)) : this.onlyOne(r, e);
    if (!at.length || at.some((i) => i < 0 || r.atoms[i].h || r.atoms[i].el === "C" || bonds(i) < 2)) return null;
    const locants = at.map((i) => r.locants[i]);
    const ylium: Ending = { ...e, locants, row: YLIUM };
    const raised = { ...core, high: locants.map((l, k): [string, number] => [l, bondsOf(r.atoms[at[k]].el) + 2]), ...(core.ium ? { ium: ylium } : { end: ylium }) };
    try {
      const ways = this.withHydrogen(r, raised, hydro, [], items, undefined, true).filter((p) => at.every((i) => !p.atoms[i].h && p.bonds.some((b) => b.order === 2 && (b.a === i || b.b === i))));
      return ways.length ? ways : null;
    } catch (fault) {
      if (fault instanceof NotBuilt) return null;
      throw fault;
    }
  }

  /** The one atom a charge without a place can be at, if there is one only. */
  private onlyOne({ atoms }: Bare, { n }: Ending): number[] {
    const first = HYDRONATED.map((els) => atoms.flatMap((a, i) => (els.includes(a.el) ? [i] : []))).find((x) => x.length);
    return n === 1 && first?.length === 1 ? first : [];
  }

  /** A hydron on an atom of the parent that is not carbon (P-73.1.1.2): nitrogen first, without a place on one that has no hydrogen where there is one. */
  private hydron(p: Piece, e: Ending, core: Group["core"]): Piece[] {
    const on = this.said(core.from, core.to);
    const takes = HYDRONATED.map((els) => p.atoms.flatMap((a, i) => (els.includes(a.el) && !a.charge ? [i] : [])));
    const all = e.locants ? takes.flat() : (takes.find((t) => t.length) ?? []);
    const bare = all.filter((a) => !p.atoms[a].h);
    const ways = e.locants ? [e.locants.map((l) => p.places.get(l) ?? this.stop(say.noPlace(l, on), core))] : e.n === 1 ? (bare.length ? bare : all).map((a) => [a]) : [];
    if (!ways.length || ways.some((w) => new Set(w).size < w.length || w.some((a) => !all.includes(a)))) this.stop(say.nowhere(e.row.word, on), core);
    return ways.map((w) => ({ ...copy(p), atoms: p.atoms.map((a, i) => (w.includes(i) ? { ...a, charge: 1, h: a.h + 1 } : { ...a })), faults: withFault(p.faults, ...(ways.length > 1 ? (["place"] as const) : [])) }));
  }

  /** With the charge named before its ending, and the ending. */
  private finished(p: Piece, core: Group["core"], end: Ending | null = core.end): Piece[] {
    const first = core.ium ? this.ended(p, core.ium, core) : [p];
    return end ? this.each(first, (q) => this.ended(q, end, core)) : first;
  }

  private ended(p: Piece, e: Ending, core: Group["core"]): Piece[] {
    const on = this.said(core.from, core.to);
    if (e.row.kind === "ion" && !e.row.structure && e.row.value !== 1) return recharged(p, e, (said) => this.stop(said, core), on);
    if (e.row.kind === "ion" && !e.row.structure) return this.hydron(p, e, core);
    const valence = e.row.kind === "valence";
    const acyl = e.row.kind === "acyl";
    const several = valence && e.n > 1 && e.row.value === 1 && !e.row.structure;
    if ((valence || acyl) && e.n > 1 && !several) this.stop(say.manyPlaces(this.said(core.from, core.to)), core);
    const f = e.row.structure ? fragmentOf(e.row) : null;
    const need = valence ? e.row.value! : f!.joins.reduce((n, j) => n + j.order, 0);
    const ring = p.even && p.open.length > 1;
    let ways: number[][];
    if (e.locants?.some((l) => /^[omp]$/.test(l))) p = lettered(p, []);
    if (e.locants) ways = [e.locants.map((l) => p.places.get(l) ?? this.stop(say.noPlace(l, on), core))];
    // (the oxygen of "oxiranyl" has no room: on one of the others, P-44.1.2.1)
    // (a chain's free valence is at its end, P-29.3.2.1, and a ring's one suffix or valence at 1: P-14.3.4.2 (c), P-31.1.4)
    else if (e.n === 1 && (e.row.at === "end" || ring || (valence && !core.onWhole && p.atoms[p.open[0]].h >= need))) ways = [[p.open[0]]];
    else if (e.row.at === "end") ways = e.n === 2 && p.open.length > 1 ? [[p.open[0], p.open[p.open.length - 1]]] : [];
    else ways = this.few(choices(p.open.map((a) => Math.floor(p.atoms[a].h / need)), e.n)).map((w) => w.map((k) => p.open[k]));
    // (an aldehyde's carbon is the chain's own last one: on a ring it is "carbaldehyde", P-66.6.1.1.3, and "carbothialdehyde", P-66.6.3)
    if (e.row.at === "end" && /^\*=[OS]$/.test(e.row.structure ?? "")) {
      const chained = ways.filter((w) => !w.some((i) => ringBound(p, i)));
      if (ways.length && !chained.length) this.stop(say.nowhere(e.row.word, on), core);
      ways = chained;
    }
    if (e.row.onRing) ways = ways.filter((w) => w.every((a) => ringBound(p, a)));
    if (!ways.length) this.stop(say.nowhere(e.row.word, on), core);
    return ways.map((way) => {
      const out = copy(p);
      const held = valence && ways.length > 1 && "row" in core.base ? core.base.row.heldBy : undefined;
      const fault: Fault[] = ways.length > 1 ? (held && way[0] !== p.places.get(held) ? ["place", "second"] : ["place"]) : [];
      if (out.chain) out.kept = [...(out.kept ?? []), ...way];
      if (several) {
        // ("estra-1,3,5(10)-triene-3,17beta-diyl diacetate": the side of each is said of what will be there)
        way.forEach((a, k) => {
          const side = e.locants && p.steroids?.[0]?.own?.get(e.locants[k]);
          if (side) out.steroids = sided(out.steroids!, { atom: a, next: null, side, locant: e.locants![k] });
        });
        return { ...out, arms: way, faults: withFault(out.faults, ...fault) };
      }
      way.forEach((a, k) => {
        const locant = [...p.places].find(([l, i]) => i === a && /^\d/.test(l))?.[0] ?? String(p.open.indexOf(a) + 1);
        this.take(out, a, need, core, locant);
        const side = e.locants && p.steroids?.[0]?.own?.get(e.locants[k]);
        if (side) out.steroids = sided(out.steroids!, { atom: a, next: f ? out.atoms.length + (valence ? 0 : f.joins[0].atom) : null, side, locant: e.locants![k] });
        if (!f || valence) {
          const at = f ? out.atoms.push({ el: f.atoms[0].el, charge: f.atoms[0].charge, h: f.atoms[0].h - need }) - 1 : a;
          if (f) out.bonds.push({ a, b: at, order: 1 });
          out.join = { atom: at, order: need };
          out.tail = !f && p.chain && a === p.open[0] ? p.chain : 0;
          return;
        }
        const from = out.atoms.length;
        out.atoms.push(...f.atoms.map(({ locant: _, ...a }) => a));
        out.bonds.push(...f.bonds.map((b) => ({ a: b.a + from, b: b.b + from, order: b.order })), ...f.joins.map((j) => ({ a, b: j.atom + from, order: j.order })));
        for (const { el, mass, n } of e.isotopes ?? []) out.marks = [...out.marks, { label: symbolOf({ el, mass }), locant: "", from, to: out.atoms.length, isotope: { el, mass, n: n ?? 1 } }];
        if (e.row.onRing && e.n === 1) f.atoms.forEach((x, i) => x.locant && out.places.set(x.locant, from + i));
        if (acyl) {
          // (an amide's group is held by its N, which may have a group more: P-66.1.1.4.3; an imidic acid's by its carbon, P-65.1.7.2.2, and a sulfonimidic acid's by its sulfur, P-65.3.2.2.2)
          const n = f.atoms.findIndex((x) => x.el === "N");
          const double = f.joins.some((j) => j.atom === n && j.order === 2) || f.bonds.some((b) => b.order === 2 && (b.a === n || b.b === n));
          // (a hydrazide's by its outer nitrogen, P-66.3.2.3)
          const outer = f.atoms[n]?.h === 1 ? f.bonds.flatMap((b) => (b.order === 1 && (b.a === n || b.b === n) ? [b.a === n ? b.b : b.a] : [])).find((i) => f.atoms[i].el === "N" && f.atoms[i].h === 2) : undefined;
          const atom = n >= 0 && !double ? from + (outer ?? n) : e.row.at === "end" ? a : from + f.joins[0].atom;
          if (n >= 0) out.places.set("N", from + n);
          // (the others of the amides of more kinds are N' and N'', as in the amide itself: P-66.4.1.4.1)
          if (!double) f.atoms.flatMap((x, i) => (x.el === "N" && x.h > 0 && i !== n ? [i] : [])).forEach((i, k) => out.places.set(`N${"'".repeat(k + 1)}`, from + i));
          this.take(out, atom, 1, core, locant);
          out.join = { atom, order: 1 };
          return;
        }
        if (e.row.kind === "ester") {
          const acid = f.atoms.findIndex((x) => ACID_ENDS.includes(x.el) && x.h > 0);
          // (of an acid with S for O the place is the letter, with the chain's place where there are two: "S1", P-65.6.3.3.7.1; of a peroxy group with S in it both letters, "OS")
          const before = f.bonds.map((b) => (b.a === acid ? b.b : b.b === acid ? b.a : -1)).find((i) => i >= 0 && ACID_ENDS.includes(f.atoms[i].el) && f.bonds.filter((b) => b.a === i || b.b === i).length + f.joins.filter((j) => j.atom === i).length === 2);
          const letter = before != null && !(f.atoms[before].el === "O" && f.atoms[acid].el === "O") ? f.atoms[before].el + f.atoms[acid].el : f.atoms[acid].el;
          out.esters.push({ atom: from + acid, ...(e.row.rule !== "P-65.6.3.3.7.1" ? { locant } : e.n > 1 ? { locant: letter + locant, letter } : { locant: letter }) });
        }
        // (the suffix's own atoms have letter locants: N, N' for a second, and with the parent's locant, N1: P-62.2.4.1.2)
        f.atoms.forEach((x, i) => {
          if (x.el === "C" || x.h === 0) return;
          // (an amidine's nitrogen of its double bond, and the outer one of a hydrazide: N', P-66.4.1.3.1, P-66.3.2.1)
          const earlier = e.n === 1 ? f.atoms.filter((y, j) => j < i && y.el === x.el && y.h > 0).length : 0;
          const key = x.el + "'".repeat(earlier || k);
          if (!out.places.has(key)) out.places.set(key, from + i);
          // (the second on one and the same place: N'3)
          let own = x.el;
          while (out.places.has(own + locant)) own += "'";
          out.places.set(own + locant, from + i);
        });
        // (ethane's two places are alike as a ring's are, and both are a chain's ends: "ethanone" alone is acetaldehyde, "1-phenylethanone" a ketone)
        if (e.row.at === "within" && (!ring || (p.atoms.length === 2 && e.n === 1))) out.ketones.push(a);
      });
      // (of a chain with the one group at its end, \u03b1 is the carbon beside an acid's own, or the one an amine's N or an alcohol's O is on)
      if (way.length === 1 && p.chain === p.atoms.length && p.places.get("1") === way[0]) {
        ["\u03b1", "\u03b2", "\u03b3", "\u03b4"].forEach((l, i) => { const at = p.places.get(String(i + (e.row.at === "end" ? 2 : 1))); if (at != null) out.places.set(l, at); });
      }
      return { ...out, faults: withFault(out.faults, ...fault) };
    });
  }
}

/**
 * The places older names give by a letter: o, m and p from the one place taken on a benzene ring (P-14.3.1), or from the first of two groups on
 * benzene itself, which then has place 1; N where one nitrogen only has hydrogen to give ("N-methylmorpholine").
 */
function lettered(p: Piece, items: readonly Item[]): Piece {
  const out = copy(p);
  const nitrogens = p.atoms.flatMap((a, i) => (a.el === "N" && a.h > 0 ? [i] : []));
  if (!p.places.has("N") && nitrogens.length === 1) out.places.set("N", nitrogens[0]);
  // (piperazine's two are alike while nothing is on its carbons)
  if (nitrogens.length === 2 && !p.join && p.atoms.length === 6 && p.bonds.length === 6 && nitrogens[1] - nitrogens[0] === 3 && p.atoms.every((a) => a.el === "N" || a.h === 2) && items.every((i) => i.locants?.every((l) => /^N'?$/.test(l)))) ["N", "N'"].forEach((l, k) => out.places.set(l, nitrogens[k]));
  const rings = benzenes(p.atoms.map((a) => a.el), p.bonds);
  const ring = rings[0];
  if (rings.length !== 1) return out;
  const taken = ring.filter((a) => !p.atoms[a].h);
  const alone = !taken.length && p.atoms.length === 6 && !p.join && items.reduce((n, i) => n + i.n, 0) === 2;
  if (taken.length !== 1 && !alone) return out;
  const k = alone ? 0 : ring.indexOf(taken[0]);
  (["o", "m", "p"] as const).forEach((l, i) => out.places.set(l, ring[(k + i + 1) % 6]));
  if (alone) out.first = ring[0];
  return out;
}

/** Whether an atom is in a ring: one of its neighbours is reached from another without it. */
function ringBound(p: Pick<Piece, "bonds">, atom: number): boolean {
  const near = (i: number) => p.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  return near(atom).some((first) => {
    const seen = new Set([atom, first]);
    for (const i of seen) if (i !== atom) near(i).forEach((n) => seen.add(n));
    return near(atom).some((n) => n !== first && seen.has(n));
  });
}

/** Whether a group is one that protects nitrogen: held by C=O with carbon or an O that has carbon on it, by SO2 with carbon on it, or by a carbon with three benzene rings. */
function protectsNitrogen(q: Piece): boolean {
  const near = (i: number) => q.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  const held = q.join!.atom;
  const oxo = near(held).filter((n) => n.order === 2 && q.atoms[n.to].el === "O").length;
  const others = near(held).filter((n) => n.order === 1).map((n) => n.to);
  const carbon = (i: number) => q.atoms[i].el === "C";
  if (q.atoms[held].el === "S") return oxo === 2 && others.some(carbon);
  if (!carbon(held)) return false;
  if (oxo === 1) return others.some((i) => carbon(i) || (q.atoms[i].el === "O" && !q.atoms[i].h && !q.atoms[i].charge));
  const rings = benzenes(q.atoms.map((a) => a.el), q.bonds);
  return others.length === 3 && others.every((i) => rings.some((r) => r.includes(i)));
}

/** Whether an acid's atom that takes an ester's group could as well be the other element: O and S are both on the atom it is on. */
function eitherWay(p: Piece, atom: number, own: number): boolean {
  const beside = (i: number) => p.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  const acid = (i: number) => /^[OS]$/.test(p.atoms[i].el);
  const on = beside(atom).find((i) => i < own && p.atoms[i].el !== "H");
  const els = new Set(on == null ? [] : beside(on).filter((i) => acid(i) && beside(i).every((x) => x === on)).map((i) => p.atoms[i].el));
  return els.size > 1;
}

/**
 * The hydroxy groups of an acid, of carbon or of another atom (P-67.1.1), that take an ester's groups, with the locant of the ring atom the acid group is on.
 * (The number beside an acid group at a chain's end is the chain's next atom's, and no place of the ester: "acetate" has none.)
 */
function acidOxygens(f: Fragment): Piece["esters"] {
  const near = (i: number) => f.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  return f.atoms.flatMap((a, i) => {
    const letter = /^(?:[OS]|O\d|Se|Te|OS|SO)$/.test(a.locant) ? a.locant : null;
    if ((a.el !== "O" && !letter) || !a.h) return [];
    const on = near(i)[0].to;
    const carbon = f.atoms[on].el === "C";
    if (carbon && !near(on).some((n) => n.order === 2 && (f.atoms[n.to].el === "O" || (letter && /^(?:N|S|Se|Te)$/.test(f.atoms[n.to].el))))) return [];
    return [{ atom: i, locant: letter ?? near(on).filter((n) => !carbon || ringBound(f, n.to)).map((n) => f.atoms[n.to].locant).find((l) => /^\d/.test(l)) ?? "" }];
  });
}
