/**
 * The hydrogens of a protein's and a nucleic acid's chains
 * (docs/WORKSPACE.md, *A protein's hydrogens*): what of them the chemist is
 * asked (`chainsSurvey` - each residue whose hydrogens have more than one
 * way to be, and the way it stands at first), and the hydrogens put as
 * chosen, with the bond orders and charges that go with them
 * (`chainHydrogens`).
 *
 * Each residue is Meno's own table's (./chainResidues), its atoms found by
 * their names. An atom has the hydrogens its valence leaves room for beside
 * its bonds: a bond to another residue takes the place of one; a bond to a
 * metal is by a lone pair, and takes none. A residue that is not the
 * table's as it stands - an atom missing, one more, a bond that should not
 * be there - is left whole as it is and said to be: nothing of it is made
 * up. No atom there already is moved. A cap - an acetyl, an amide's NH2 -
 * is a residue of the chain it closes. Water is bonded to no residue,
 * however near an entry has it.
 *
 * Pure: over atoms, bonds and what the entry says of them.
 */
import { chainRuns, hydrogensAlone, isWater, type Biopolymer } from "./biopolymer";
import { currentName, hydrogenNames, RESIDUES, type ResidueKind } from "./chainResidues";
import { metal } from "./perception/elements";
import { D_ORBITAL_VALENCE, octetValence } from "./perception/hydrogens";
import { angleOf, lengthOf, opposite, pairOn, staggered, turned, type Point, type Shape } from "./placeHydrogens";

/** A molecule with chains, as much of it as is read here. */
export type ChainMolecule = {
  atoms: readonly (Point & { el: string; charge?: number })[];
  bonds: readonly { a1: number; a2: number; order: number }[];
  biopolymer: Biopolymer;
};

/** What a residue is asked: its own side chain's, a chain's end's, or a hydroxyl's that holds a metal. */
export type SiteKind = "asp" | "glu" | "his" | "cys" | "lys" | "arg" | "start" | "end" | "phosphate" | "hydroxyl";

/** One way a residue's hydrogens can be: what it is called, the charge it brings, and what it changes of the residue as the table draws it - by its atoms' names. */
export type ChainForm = { key: string; name: string; charge: number; charges: Record<string, number>; orders: [string, string, 1 | 2][] };

const form = (key: string, name: string, charges: Record<string, number> = {}, orders: ChainForm["orders"] = []): ChainForm => ({
  key,
  name,
  charge: Object.values(charges).reduce((s, c) => s + c, 0),
  charges,
  orders,
});

const carboxyl = (c: string, o1: string, o2: string, d1: string, d2: string) => [
  form("charged", "COO−", { [o2]: -1 }),
  form("second", `COOH, H on ${d2}`),
  form("first", `COOH, H on ${d1}`, {}, [
    [c, o1, 1],
    [c, o2, 2],
  ]),
];

/** The ways each kind can be, as the card lists them: the way it stands at first, where it stands one way, before the others. */
export const FORMS: Record<SiteKind, ChainForm[]> = {
  asp: carboxyl("CG", "OD1", "OD2", "Oδ1", "Oδ2"),
  glu: carboxyl("CD", "OE1", "OE2", "Oε1", "Oε2"),
  his: [
    form("delta", "H on Nδ", {}, [
      ["ND1", "CE1", 1],
      ["CE1", "NE2", 2],
    ]),
    form("epsilon", "H on Nε", {}, [["ND1", "CE1", 2]]),
    form("both", "H on both, charged", { ND1: 1 }, [["ND1", "CE1", 2]]),
  ],
  cys: [form("thiol", "SH"), form("thiolate", "S−", { SG: -1 })],
  lys: [form("charged", "NH3+", { NZ: 1 }), form("neutral", "NH2")],
  arg: [
    form("charged", "Charged", { NH2: 1 }, [["CZ", "NH2", 2]]),
    form("ne", "Neutral, no H on Nε", {}, [["NE", "CZ", 2]]),
    form("nh1", "Neutral, one H on Nη1", {}, [["CZ", "NH1", 2]]),
    form("nh2", "Neutral, one H on Nη2", {}, [["CZ", "NH2", 2]]),
  ],
  start: [form("charged", "Charged", { N: 1 }), form("neutral", "Neutral")],
  end: [form("charged", "COO−", { OXT: -1 }), form("neutral", "COOH")],
  phosphate: [form("two", "PO3, 2−", { OP3: -1 }), form("one", "PO3H, 1−")],
  hydroxyl: [form("oh", "OH"), form("o", "O−")],
};

/** A histidine between two metals: an imidazolate, neither nitrogen with a hydrogen. Not chosen: it follows from its bonds. */
const IMIDAZOLATE = form("none", "", { NE2: -1 }, [["ND1", "CE1", 2]]);

/** A residue the chemist is asked of: which, what, the atoms asked of, the way it stands at first (`forms`'s key) or null, to be chosen. */
export type ChainSite = { kind: SiteKind; residue: number; atoms: number[]; start: string | null };

/** Why a residue is left as it is: atoms of it missing (`names`), a residue Meno does not know, two residues in one place, or bonds or atoms (`names`) it should not have. */
export type LeftResidue = { residue: number; why: "missing" | "unknown" | "twice" | "bonds"; names: string[] };

export type ChainsSurvey = {
  /** What is asked, residue by residue, in the entry's order. */
  sites: ChainSite[];
  /** The residues left as they are. */
  left: LeftResidue[];
  /** The residues given hydrogens. */
  given: number[];
  /** Cysteines bonded to each other by their sulfurs. */
  disulfides: [number, number][];
  /** Residues that hold a metal by an atom that would else be asked of: how they are follows from that. */
  onMetal: number[];
  /** Residues bonded to another beside their chain, but no disulfide, each with that other: an asparagine and its sugar. */
  linked: [number, number][];
  /** Bonds the residues' kinds have and the molecule had not, its atoms further apart than its bonds were found by: given with the hydrogens. */
  bonds: [number, number][];
  /** Residues beside a gap in their chain, or at an end that is not the chain's - its last atom, or by the entry's own word whole residues, not there: nothing is put on the atom the next one is bonded to. */
  open: number[];
  /** The first and the last residues of chains given an end's hydrogens where the entry does not say whether the chain goes on beyond them. */
  unsaid: { start: number[]; end: number[] };
};

/** A residue as it is worked on: its table, its atoms by name, the bonds out of it, what is fixed of it, and which of its atoms are given nothing. */
type Given = {
  residue: number;
  kind: ResidueKind;
  name: string;
  at: Map<string, number>;
  /** The table's bonds of it, and its end's (OXT, OP3). */
  bonds: { a: string; b: string; order: 1 | 2 }[];
  /** By atom: the atoms of other residues it is bonded to, no metals; and the metals it holds. */
  out: Map<string, number[]>;
  metals: Map<string, number[]>;
  /** The form of each of its sites that is not asked. */
  fixed: ChainForm[];
  /** Its atoms at a gap: given no hydrogen. */
  bare: Set<string>;
  /** Its atoms whose hydrogens its bonds leave unsaid: it is left as it is. */
  unsure: string[];
};

/** How many bonds a residue's atom makes with its charge: by its octet (N+ 4, O- 1); a sulfur or a selenium two, a phosphate's phosphorus five, and its charge. */
const bondsMade = (el: string, charge: number) => octetValence(el, charge) ?? (el === "P" ? 5 : D_ORBITAL_VALENCE[el]) + charge;

/**
 * How far apart, in ångströms, two atoms of a residue may stand and still
 * be bonded as its kind has them: as far as atoms with one between them do
 * (propane's ends). Bonds found by distance end well short of it, and an
 * old entry's worst places do not.
 */
const STRETCHED = 2.5;

/** The hydroxyls that may hold a metal with their hydrogen or without: by residue, the atom, and the way it stands at first - a phenol loses its own to a metal, an alcohol keeps it. */
const HYDROXYLS: Record<string, [string, string]> = { SER: ["OG", "oh"], THR: ["OG1", "oh"], TYR: ["OH", "o"] };

/** Whether a residue's name is a cap's: a small group that closes a protein's chain (./chainResidues). */
export const isCap = (name: string) => RESIDUES.get(name)?.type === "cap";

/** The elements that carry hydrogens in what an entry holds: a residue of none of them - an ion's - has none to be without. */
const CARRY = new Set(["C", "N", "O", "P", "S", "Se"]);

/** The chains' residues, by place: those the entry's ATOM records give, any in a run of a chain (a selenomethionine's HETATM records), and the caps on its ends; no water, and no ion, which a dynamics program writes among the ATOM records. */
export function chainResidues(m: Pick<ChainMolecule, "biopolymer" | "atoms">): number[] {
  const bp = m.biopolymer;
  const inChain = new Uint8Array(bp.residues.length);
  for (const run of chainRuns(bp, m.atoms)) for (const r of run.residues) inChain[r] = 1;
  const carries = new Uint8Array(bp.residues.length);
  m.atoms.forEach((a, i) => {
    if (CARRY.has(a.el)) carries[bp.residueOf[i]] = 1;
  });
  bp.residues.forEach((r, i) => {
    inChain[i] = ((r.standard && carries[i]) || inChain[i]) && !isWater(r) ? 1 : 0;
  });
  for (const r of chainCaps(m, inChain)) inChain[r] = 1;
  return bp.residues.flatMap((_, i) => (inChain[i] ? [i] : []));
}

/** The caps an entry's HETATM records give (./chainResidues): each as near a residue's nitrogen, or its carbonyl's carbon, of its own chain as a bond is. */
function chainCaps(m: Pick<ChainMolecule, "biopolymer" | "atoms">, inChain: Uint8Array): number[] {
  const bp = m.biopolymer;
  const caps = bp.residues.flatMap((r, i) => (!inChain[i] && isCap(r.name) ? [i] : []));
  if (!caps.length) return [];
  const named = (n: string, of: (r: number) => boolean) => m.atoms.flatMap((_, i) => (bp.names[i] === n && of(bp.residueOf[i]) ? [i] : []));
  const ends = { N: named("N", (r) => !!inChain[r]), C: named("C", (r) => !!inChain[r]) };
  const isIts = new Set(caps);
  const by = { N: named("N", (r) => isIts.has(r)), C: named("C", (r) => isIts.has(r)) };
  return caps.filter((r) => {
    // (an acetyl's C on a residue's N; an amide's N on a residue's C)
    const [mine, theirs] = RESIDUES.get(bp.residues[r].name)!.links.after ? [by.C, ends.N] : [by.N, ends.C];
    return mine.some((i) => bp.residueOf[i] === r && theirs.some((j) => bp.residues[bp.residueOf[j]].chain === bp.residues[r].chain && apart(m.atoms[i], m.atoms[j]) <= STRETCHED));
  });
}

/** Each chain's residues of `chains` (`chainResidues`), in order, by the place they stand at in it, by its letter: where the entry finds two residues at one, by alternate locations, both are of that place - listed one after the other, or in turn, atom by atom. */
export function chainPlaces(bp: Biopolymer, chains: readonly number[]): Map<string, number[][]> {
  const order = new Map<string, number[][]>();
  const samePlace = (r: number, s: number) => bp.residues[r].seq === bp.residues[s].seq && bp.residues[r].iCode === bp.residues[s].iCode;
  for (const r of chains) {
    const steps = order.get(bp.residues[r].chain) ?? [];
    order.set(bp.residues[r].chain, steps);
    const last = steps[steps.length - 1];
    if (last && samePlace(last[0], r)) last.push(r);
    else steps.push([r]);
  }
  return order;
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Each atom's neighbours, as a molecule's bonds have them - but water is no neighbour of another residue's, whatever the bonds say: a molecule opened when they were found by distance alone may have one so. And which bonds those are (`none`), by place. A hydrogen listed apart from its residue's other atoms (./biopolymer `hydrogensAlone`) is water's own, where it is bonded to it. */
function neighbours(m: ChainMolecule): { near: number[][]; none: number[] } {
  const bp = m.biopolymer;
  const water = bp.residues.map(isWater);
  const alone = hydrogensAlone(bp, m.atoms);
  const near: number[][] = m.atoms.map(() => []);
  const none: number[] = [];
  m.bonds.forEach((b, k) => {
    const [r, s] = [bp.residueOf[b.a1], bp.residueOf[b.a2]];
    if (r !== s && (water[r] || water[s]) && !alone[r] && !alone[s]) {
      none.push(k);
      return;
    }
    near[b.a1].push(b.a2);
    near[b.a2].push(b.a1);
  });
  return { near, none };
}

/**
 * Which residues have hydrogens, by place; and of which a hydrogen is
 * bonded to nothing (`loose`), so that it cannot be told which atom has it.
 * A hydrogen is its residue's; listed apart from its residue's other atoms
 * (./biopolymer `hydrogensAlone`), the residue's whose atom it is bonded to,
 * or else, bonded to none, of every residue with its name and number.
 */
function residuesWithH(m: ChainMolecule, near: readonly number[][]): { has: boolean[]; loose: boolean[] } {
  const bp = m.biopolymer;
  const alone = hydrogensAlone(bp, m.atoms);
  const has = bp.residues.map(() => false);
  const loose = bp.residues.map(() => false);
  const nameOf = (r: number) => `${bp.residues[r].chain}|${bp.residues[r].seq}|${bp.residues[r].iCode}|${bp.residues[r].name}`;
  const named = new Set<string>();
  m.atoms.forEach((a, i) => {
    if (a.el !== "H") return;
    const r = bp.residueOf[i];
    has[r] = true;
    if (alone[r]) {
      for (const j of near[i]) has[bp.residueOf[j]] = true;
      if (!near[i].length) named.add(nameOf(r));
    } else if (!near[i].length) loose[r] = true;
  });
  if (named.size) bp.residues.forEach((_, r) => named.has(nameOf(r)) && (has[r] = loose[r] = true));
  return { has, loose };
}

/** Whether an entry's chains have hydrogens: any of their residues, but for a cap, whose own may have been given with a ligand's, before Meno knew it for the chain's. */
export function chainsHaveHydrogens(m: ChainMolecule): boolean {
  if (!m.atoms.some((a) => a.el === "H")) return false;
  const { has } = residuesWithH(m, neighbours(m).near);
  return chainResidues(m).some((r) => has[r] && !isCap(m.biopolymer.residues[r].name));
}

/** What of an entry should carry hydrogens and has none, counted: whole residues of its chains, chains' ends cut short, water molecules, and lone atoms beside them. */
export type Bare = { residues: number; ends: number; waters: number; others: number };

/** The atoms by which a residue of a chain is bonded to the next, and what of the next each is bonded to, by element. */
const ONWARD: Record<string, string> = { C: "N", N: "C", O: "P", P: "O" };

/**
 * What an entry is still without (`Bare`), each a place that is certain to
 * lack something: a residue of its chains, or a water, with no hydrogen on
 * any of its atoms, or a residue with a carbon that should have one and does
 * not - a file may give those on nitrogen and oxygen alone; a chain's
 * nitrogen, carbonyl or phosphate with neither a neighbour nor a hydrogen
 * where the next residue would be, and no such residue so near that it is
 * the next, its bond too long to be found; and an atom by itself that is no
 * ion as it stands - an ammonia's nitrogen. Where a residue's hydrogens are
 * bonded to nothing, it cannot be told what they leave bare, and nothing is.
 * What a ligand of several atoms lacks is another rule's (./skeleton), as
 * is a residue the ATOM records give that is in no chain and none Meno
 * knows.
 */
export function bareOf(m: ChainMolecule): Bare {
  const bp = m.biopolymer;
  const inRun = new Set(chainRuns(bp, m.atoms).flatMap((run) => run.residues));
  const chains = new Set(chainResidues(m).filter((r) => inRun.has(r) || RESIDUES.has(bp.residues[r].name)));
  const { near } = neighbours(m);
  const { has, loose } = residuesWithH(m, near);
  const kindOf = (i: number) => RESIDUES.get(bp.residues[bp.residueOf[i]].name);
  const nameOf = (i: number) => currentName(bp.residues[bp.residueOf[i]].name, bp.names[i]);
  // (a carbon with bonds to spare by its residue's kind, and none of them taken: by a hydrogen, another residue, or an atom its kind has not)
  const lacking = new Set<number>();
  m.atoms.forEach((a, i) => {
    const r = bp.residueOf[i];
    if (a.el !== "C" || !has[r] || loose[r] || !chains.has(r)) return;
    const kind = kindOf(i);
    const n = nameOf(i);
    // (an arginine's CZ: its double bond is its form's - FORMS - and not its kind's)
    if (!kind?.atoms.has(n) || n === kind.links.after || (bp.residues[r].name === "ARG" && n === "CZ")) return;
    const its = kind.bonds.filter((b) => b.a === n || b.b === n);
    if (near[i].some((j) => m.atoms[j].el === "H" || bp.residueOf[j] !== r || !its.some((b) => (b.a === n ? b.b : b.a) === nameOf(j)))) return;
    if (its.reduce((s, b) => s + b.order, 0) < 4) lacking.add(r);
  });
  const placeOf = (r: number) => `${bp.residues[r].chain}|${bp.residues[r].seq}|${bp.residues[r].iCode}`;
  let residues = 0;
  let before = "";
  for (const r of chains) {
    const whole = has[r] && !lacking.has(r);
    // (two residues at one place are one residue of the chain)
    if (!whole && placeOf(r) !== before) residues++;
    before = whole ? "" : placeOf(r);
  }
  const waters = bp.residues.filter((r, i) => isWater(r) && !has[i]).length;
  /** The atoms at which a chain is not bonded on; and those at which it may be, its bond too long to be found: these, and a nitrogen with the one hydrogen it has in a chain. */
  const open: number[] = [];
  const loosely: number[] = [];
  let others = 0;
  m.atoms.forEach((a, i) => {
    const r = bp.residueOf[i];
    if (chains.has(r)) {
      const kind = kindOf(i);
      const n = nameOf(i);
      if (!kind || (n !== kind.links.before && n !== kind.links.after) || !ONWARD[a.el]) return;
      const least = a.el === "N" || a.el === "O" ? kind.bonds.filter((b) => b.a === n || b.b === n).length + 1 : a.el === "P" ? 4 : 3;
      if (near[i].some((j) => bp.residueOf[j] !== r)) return;
      const bare = near[i].length < least && !near[i].some((j) => m.atoms[j].el === "H");
      if (bare) open.push(i);
      if (bare || (a.el === "N" && near[i].length <= 2)) loosely.push(i);
      // (an entry's atom of an element, its residue named so: an oxide, a sulfide)
    } else if (!has[r] && !isWater(bp.residues[r]) && !near[i].length && LONE.has(a.el) && (a.charge ?? 0) >= 0 && bp.residues[r].name !== a.el.toUpperCase()) others++;
  });
  const isCut = (i: number) => {
    const r = bp.residueOf[i];
    return has[r] && !lacking.has(r) && !loose[r] && !loosely.some((j) => bp.residueOf[j] !== r && m.atoms[j].el === ONWARD[m.atoms[i].el] && apart(m.atoms[i], m.atoms[j]) <= STRETCHED);
  };
  const ends = new Set(open.filter(isCut).map((i) => bp.residueOf[i])).size;
  return { residues, ends, waters, others };
}
/** The elements whose atom by itself, uncharged, is a molecule without its hydrogens - ammonia, methane, water by another name, hydrogen sulfide - and no ion or noble gas. */
const LONE = new Set(["C", "N", "O", "P", "S"]);

type Worked = { survey: ChainsSurvey; given: Given[]; near: number[][]; none: number[] };
const known = new WeakMap<object, { atoms: unknown; biopolymer: unknown; v: Worked }>();

/** The residues of the chains, worked through once for a molecule as it is: those that can be given hydrogens, and what is said and asked of all. */
function workedThrough(m: ChainMolecule): Worked {
  const was = known.get(m.bonds);
  if (was && was.atoms === m.atoms && was.biopolymer === m.biopolymer) return was.v;
  const v = work(m);
  known.set(m.bonds, { atoms: m.atoms, biopolymer: m.biopolymer, v });
  return v;
}

function work(m: ChainMolecule): Worked {
  const bp = m.biopolymer;
  const chains = chainResidues(m);
  const survey: ChainsSurvey = { sites: [], left: [], given: [], disulfides: [], onMetal: [], linked: [], bonds: [], open: [], unsaid: { start: [], end: [] } };
  const members = new Map<number, number[]>(chains.map((r) => [r, []]));
  m.atoms.forEach((_, i) => members.get(bp.residueOf[i])?.push(i));
  const { near, none } = neighbours(m);
  const { has: hydrogens } = residuesWithH(m, near);
  const order = chainPlaces(bp, chains);
  const places = new Map<number, Place>();
  for (const steps of order.values()) steps.forEach((here, k) => here.forEach((r) => places.set(r, { before: steps[k - 1] ?? [], here, after: steps[k + 1] ?? [] })));
  // (a residue's bonds, and one residue's to the next, are known by their kinds: one longer than bonds are found by is there all the same)
  const byName = new Map(chains.map((r) => [r, new Map(members.get(r)!.map((i) => [currentName(bp.residues[r].name, bp.names[i]), i]))]));
  const bond = (p: number | undefined, q: number | undefined) => {
    if (p == null || q == null || near[p].includes(q) || apart(m.atoms[p], m.atoms[q]) > STRETCHED) return;
    near[p].push(q);
    near[q].push(p);
    survey.bonds.push([p, q]);
  };
  /** The atoms by which a place is linked to the one before it, or after: one, or one of each residue found there. */
  const linksAt = (place: readonly number[], where: "before" | "after") =>
    place.flatMap((r) => {
      const n = RESIDUES.get(bp.residues[r].name)?.links[where];
      const i = n == null ? undefined : byName.get(r)!.get(n);
      return i == null ? [] : [i];
    });
  for (const steps of order.values())
    steps.forEach((here, k) => {
      for (const r of here) for (const b of RESIDUES.get(bp.residues[r].name)?.bonds ?? []) bond(byName.get(r)!.get(b.a), byName.get(r)!.get(b.b));
      const [from, to] = [linksAt(here, "after"), linksAt(steps[k + 1] ?? [], "before")];
      // (a carbonyl and a nitrogen, a sugar's oxygen and a phosphorus: not one of each)
      if (from.length && to.length && (m.atoms[from[0]].el === "C") === (m.atoms[to[0]].el === "N") && !from.some((p) => to.some((q) => near[p].includes(q)))) bond(from[0], to[0]);
    });

  const given: Given[] = [];
  for (const r of chains) {
    const { here } = places.get(r)!;
    const { name } = bp.residues[r];
    const left = (why: LeftResidue["why"], names: string[] = []) => survey.left.push({ residue: r, why, names });
    if (here.length > 1) {
      // (each residue found there said once, however many times the entry's list comes back to it)
      if (here.find((s) => bp.residues[s].name === name) === r) left("twice");
      continue;
    }
    const kind = RESIDUES.get(name);
    if (!kind) {
      left("unknown");
      continue;
    }
    // (a cap given its hydrogens with a ligand's, or by the entry itself: it has them)
    if (kind.type === "cap" && hydrogens[r]) continue;
    const g = given1(m, near, r, kind, members.get(r)!, places);
    if ("why" in g) {
      left(g.why, g.names);
      continue;
    }
    given.push(g);
  }
  // (a site for each thing asked, once every residue is known)
  const sulfurs = new Set(given.flatMap((g) => (g.name === "CYS" ? [g.at.get("SG")!] : [])));
  const wrong = new Set<Given>();
  for (const g of given) {
    const first = survey.sites.length;
    asked(m, near, g, sulfurs, members, survey);
    // (over its valence, or a hydrogen's atom on a metal that is no amine or hydroxyl: not a residue as the table has it)
    const forms = [...g.fixed, ...survey.sites.slice(first).map((s) => FORMS[s.kind].find((f) => f.key === (s.start ?? "delta"))!)];
    const drawn = drawnAs(g, forms);
    const names = [...g.at.keys()].filter((n) => g.unsure.includes(n) || drawn.room(n) < 0 || (drawn.room(n) > 0 && !g.bare.has(n) && g.metals.has(n) && (g.kind.atoms.get(n) === "C" || drawn.flat(n))));
    if (names.length || !placesOf(m, near, g, drawn)) {
      wrong.add(g);
      survey.left.push({ residue: g.residue, why: "bonds", names });
    }
  }
  const kept = given.filter((g) => !wrong.has(g));
  const has = new Set(kept.map((g) => g.residue));
  survey.sites = survey.sites.filter((s) => has.has(s.residue));
  survey.disulfides = survey.disulfides.filter((pair) => pair.some((r) => has.has(r)));
  survey.onMetal = survey.onMetal.filter((r) => has.has(r));
  survey.linked = survey.linked.filter((pair) => pair.some((r) => has.has(r)));
  survey.open = kept.filter((g) => g.bare.size).map((g) => g.residue);
  // (a chain's first and last residue - no other has a link free and not bare - its end given what an end has, and the entry not saying whether the chain goes on: an end's own last atom there says it does not)
  const free = (g: Given, n: string) => g.at.has(n) && !g.out.has(n) && !g.bare.has(n);
  for (const g of kept) {
    const { tip } = bp.residues[g.residue];
    const start = g.kind.type === "protein" ? free(g, "N") : g.kind.type === "nucleic" && !g.at.has("P");
    if (start && tip !== "first" && tip !== "both") survey.unsaid.start.push(g.residue);
    if (g.kind.type === "nucleic" && free(g, "O3'") && tip !== "last" && tip !== "both") survey.unsaid.end.push(g.residue);
  }
  survey.left.sort((p, q) => p.residue - q.residue);
  survey.given = kept.map((g) => g.residue);
  survey.bonds = survey.bonds.filter((pair) => pair.every((i) => has.has(bp.residueOf[i])));
  return { survey, given: kept, near, none };
}

/** Where a residue stands in its chain: the residues of the place before it, of its own, and of the one after - one each, two where the entry finds two there, none at an end. */
type Place = { before: readonly number[]; here: readonly number[]; after: readonly number[] };

/** One residue's atoms found by name and its bonds checked against the table's, or why it is left. */
function given1(m: ChainMolecule, near: readonly number[][], r: number, kind: ResidueKind, atoms: readonly number[], places: ReadonlyMap<number, Place>): Given | { why: LeftResidue["why"]; names: string[] } {
  const bp = m.biopolymer;
  const { name, unseen } = bp.residues[r];
  const { before, after } = places.get(r)!;
  // (whether its chain goes on either way, the entry with the next residue or without)
  const [goesBefore, goesAfter] = [before.length > 0 || unseen === "before" || unseen === "both", after.length > 0 || unseen === "after" || unseen === "both"];
  const at = new Map<string, number>();
  const strange: string[] = [];
  const end = kind.type === "protein" ? "OXT" : kind.type === "nucleic" ? "OP3" : null;
  for (const i of atoms) {
    const n = currentName(name, bp.names[i]);
    const el = kind.atoms.get(n) ?? (n === end ? "O" : null);
    if (el !== m.atoms[i].el || at.has(n)) strange.push(bp.names[i] || m.atoms[i].el);
    else at.set(n, i);
  }
  // (a chain's first nucleotide may have no phosphate: its O5' is a hydroxyl's)
  const phosphate = ["P", "OP1", "OP2"];
  const bareStart = kind.type === "nucleic" && !goesBefore && phosphate.every((n) => !at.has(n));
  const missing = [...kind.atoms.keys()].filter((n) => !at.has(n) && !(bareStart && phosphate.includes(n)));
  if (missing.length) return { why: "missing", names: missing };
  if (strange.length) return { why: "bonds", names: strange };
  const bonds = kind.bonds.filter((b) => at.has(b.a) && at.has(b.b));
  if (end && at.has(end)) bonds.push({ a: kind.type === "protein" ? "C" : "P", b: end, order: 1 });
  // (its bonds within it are the table's, each and no other; and to the residue before it and the one after, its chain's alone - or a disulfide)
  const nameOf = new Map([...at].map(([n, i]) => [i, n]));
  const pair = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  const want = new Set(bonds.map((b) => pair(b.a, b.b)));
  const out = new Map<string, number[]>();
  const metals = new Map<string, number[]>();
  const wrong = new Set<string>();
  const onward = new Set(["N C", "C N", "P O3'", "O3' P", "SG SG"]);
  let within = 0;
  for (const [n, i] of at) {
    for (const j of near[i]) {
      const other = nameOf.get(j);
      if (other != null) {
        within++;
        if (!want.has(pair(n, other))) wrong.add(n).add(other);
      } else {
        const its = bp.residueOf[j];
        if ((before.includes(its) || after.includes(its)) && !onward.has(`${n} ${currentName(bp.residues[its].name, bp.names[j])}`)) wrong.add(n);
        const to = metal.has(m.atoms[j].el) ? metals : out;
        // (of two residues found at one place, one is there at a time: bonded to either, an atom is bonded once - to the first)
        const either = places.get(its)?.here ?? [];
        if (either.length > 1 && to.get(n)?.some((k) => either.includes(bp.residueOf[k]))) continue;
        to.set(n, [...(to.get(n) ?? []), j]);
      }
    }
  }
  if (within / 2 !== want.size) for (const b of bonds) if (!near[at.get(b.a)!].includes(at.get(b.b)!)) wrong.add(b.a).add(b.b);
  if (wrong.size) return { why: "bonds", names: [...wrong] };
  // (where the chain goes on but the next residue is not there, or an end's own last atom is not)
  const bare = new Set<string>();
  if (kind.type === "protein") {
    if (goesBefore && !out.has("N")) bare.add("N");
    if (!out.has("C") && !at.has("OXT")) bare.add("C");
  } else if (kind.type === "nucleic") {
    if (at.has("P") && !out.has("P") && !at.has("OP3")) bare.add("P");
    if (goesAfter && !out.has("O3'")) bare.add("O3'");
  } else for (const n of Object.values(kind.links)) if (!out.has(n)) bare.add(n);
  return { residue: r, kind, name, at, bonds, out, metals, fixed: [], bare, unsure: [] };
}

/** What a residue is asked, and what of it follows from its bonds: added to the survey. */
function asked(m: ChainMolecule, near: readonly number[][], g: Given, sulfurs: ReadonlySet<number>, chains: ReadonlyMap<number, unknown>, survey: ChainsSurvey) {
  const { at, out, metals, residue } = g;
  const ask = (kind: SiteKind, names: string[], start: string | null = FORMS[kind][0].key) => survey.sites.push({ kind, residue, atoms: names.map((n) => at.get(n)!), start });
  const fix = (kind: SiteKind, key: string) => g.fixed.push(FORMS[kind].find((f) => f.key === key)!);
  let onMetal = false;
  const holds = (...names: string[]) => {
    const on = names.some((n) => metals.has(n));
    onMetal ||= on;
    return on;
  };
  const linkedAt = (...names: string[]) => names.some((n) => out.has(n));

  if (g.kind.type === "protein") {
    if (!out.has("N") && !g.bare.has("N")) {
      if (holds("N")) fix("start", "neutral");
      else ask("start", ["N"]);
    }
    if (at.has("OXT")) {
      if (holds("OXT")) fix("end", "charged");
      else ask("end", ["O", "OXT"]);
    }
  } else if (at.has("OP3")) {
    if (holds("OP3")) fix("phosphate", "two");
    else ask("phosphate", ["OP3"]);
  }
  if (g.name === "ASP" || g.name === "GLU") {
    const [kind, os] = g.name === "ASP" ? (["asp", ["OD1", "OD2"]] as const) : (["glu", ["OE1", "OE2"]] as const);
    if (holds(...os)) fix(kind, "charged");
    // (an ester's oxygen: its own hydrogen's place taken - on the first, that one single)
    else if (linkedAt(...os)) fix(kind, linkedAt(os[1]) ? "second" : "first");
    else ask(kind, [...os]);
  }
  if (g.name === "HIS") {
    const [d, e] = [metals.has("ND1"), metals.has("NE2")];
    holds("ND1", "NE2");
    if (linkedAt("ND1")) fix("his", "delta");
    else if (linkedAt("NE2")) fix("his", "epsilon");
    else if (d && e) g.fixed.push(IMIDAZOLATE);
    else if (d || e) fix("his", d ? "epsilon" : "delta");
    else ask("his", ["ND1", "NE2"], null);
  }
  if (g.name === "CYS") {
    if (linkedAt("SG")) fix("cys", "thiol");
    else if (holds("SG")) fix("cys", "thiolate");
    else ask("cys", ["SG"]);
  }
  if (g.name === "LYS") {
    // (bonded to a carbonyl's carbon, an amide's nitrogen; to another - an imine's, an amine's - the entry does not say which)
    const amide = (out.get("NZ") ?? []).every((j) => m.atoms[j].el === "C" && near[j].some((o) => m.atoms[o].el === "O" && near[o].length === 1));
    if (!amide) g.unsure.push("NZ");
    if (linkedAt("NZ") || holds("NZ")) fix("lys", "neutral");
    else ask("lys", ["NZ"]);
  }
  if (g.name === "ARG") {
    if (linkedAt("NE", "NH1", "NH2") || holds("NE", "NH1", "NH2")) fix("arg", "charged");
    else ask("arg", ["NE", "NH1", "NH2"]);
  }
  const hydroxyl = HYDROXYLS[g.name];
  if (hydroxyl && !linkedAt(hydroxyl[0]) && metals.has(hydroxyl[0])) ask("hydroxyl", [hydroxyl[0]], hydroxyl[1]);
  if (onMetal) survey.onMetal.push(residue);

  // (bonds beside the chain's own: a disulfide, once; any other said, once, with the residue it is to - a peptide's, and a phosphate's to the sugar before it, are the chain's)
  const { links } = g.kind;
  for (const [n, to] of out)
    for (const j of to) {
      const other = m.biopolymer.residueOf[j];
      if (n === "SG" && sulfurs.has(j)) {
        if (residue < other) survey.disulfides.push([residue, other]);
        continue;
      }
      const theirs = RESIDUES.get(m.biopolymer.residues[other].name)?.links;
      const name = currentName(m.biopolymer.residues[other].name, m.biopolymer.names[j]);
      if (chains.has(other) && ((n === links.before && (!theirs || name === theirs.after)) || (n === links.after && (!theirs || name === theirs.before)))) continue;
      if (!survey.linked.some((pair) => pair.includes(residue) && pair.includes(other))) survey.linked.push([residue, other]);
    }
}

/** A residue as its forms draw it: each atom's charge and hydrogens, each bond's order, and whether an atom is flat. */
function drawnAs(g: Given, forms: readonly ChainForm[]) {
  const pair = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  const orders = new Map(g.bonds.map((b) => [pair(b.a, b.b), b.order]));
  const charges = new Map(Object.entries(g.kind.charges).filter(([n]) => g.at.has(n)));
  for (const f of forms) {
    for (const [a, b, order] of f.orders) orders.set(pair(a, b), order);
    for (const [n, c] of Object.entries(f.charges)) charges.set(n, c);
  }
  // (a hydroxyl on a metal, without its hydrogen: its form does not know which atom)
  if (forms.some((f) => f === FORMS.hydroxyl[1])) charges.set(HYDROXYLS[g.name][0], -1);
  const nearOf = (n: string) => g.bonds.flatMap((b) => (b.a === n ? [b.b] : b.b === n ? [b.a] : []));
  const orderOf = (a: string, b: string) => orders.get(pair(a, b)) ?? 1;
  const double = (n: string) => nearOf(n).some((o) => orderOf(n, o) === 2);
  // (what an atom's bonds leave of its valence; its bonds to metals take none)
  const room = (n: string) => bondsMade(g.kind.atoms.get(n) ?? "O", charges.get(n) ?? 0) - nearOf(n).reduce((s, o) => s + orderOf(n, o), 0) - (g.out.get(n)?.length ?? 0);
  // (a nitrogen beside a double bond shares its pair with it, and is flat; the peptide's, beside a carbon of another residue)
  const flat = (n: string) => double(n) || ((g.kind.atoms.get(n) ?? "O") === "N" && !(charges.get(n) ?? 0) && (nearOf(n).some(double) || (g.out.get(n)?.length ?? 0) > 0));
  const hydrogens = (n: string) => (g.bare.has(n) ? 0 : Math.max(0, room(n)));
  return { orders, orderOf, charges, nearOf, double, room, flat, hydrogens };
}

/** What of the chains the chemist is asked, and what is said of the rest. */
export const chainsSurvey = (m: ChainMolecule): ChainsSurvey => workedThrough(m).survey;

/** The way chosen for each of a survey's sites, by the site's place in it: a form's key. Null, not chosen yet. */
export type Chosen = readonly (string | null)[];

const formOf = (s: ChainSite, key: string | null) => FORMS[s.kind].find((f) => f.key === key) ?? null;

/** The chosen forms of each residue; null where one is not chosen. */
function formsByResidue(survey: ChainsSurvey, chosen: Chosen): Map<number, ChainForm[]> | null {
  const by = new Map<number, ChainForm[]>();
  for (const [k, s] of survey.sites.entries()) {
    const f = formOf(s, chosen[k] ?? null);
    if (!f) return null;
    by.set(s.residue, [...(by.get(s.residue) ?? []), f]);
  }
  return by;
}

/** How many hydrogens the chains would be given as chosen, and the charge of the residues given them; null until every site is chosen. */
export function chainsTotal(m: ChainMolecule, chosen: Chosen): { hydrogens: number; charge: number } | null {
  const { survey, given } = workedThrough(m);
  const by = formsByResidue(survey, chosen);
  if (!by) return null;
  let [hydrogens, charge] = [0, 0];
  for (const g of given) {
    const d = drawnAs(g, [...g.fixed, ...(by.get(g.residue) ?? [])]);
    for (const n of g.at.keys()) hydrogens += d.hydrogens(n);
    for (const c of d.charges.values()) charge += c;
  }
  return { hydrogens, charge };
}

/** A hydrogen put on an atom: which, its name in the entry, and where it stands. */
export type PlacedHydrogen = Point & { on: number; name: string };

/** The chains' hydrogens as chosen, in the order of their atoms; the charge of every atom of a residue given them, and the order of every bond within one, by place; the bonds given with them (`ChainsSurvey` `bonds`); and those the molecule has that are none, by place: a residue's to water; and the residues that could not be given any after all, as chosen (`failed`). Null until every site is chosen. */
export type ChainHydrogens = { hydrogens: PlacedHydrogen[]; charges: Map<number, number>; orders: Map<number, 1 | 2>; bonds: { a1: number; a2: number; order: 1 | 2 }[]; none: ReadonlySet<number>; failed: number[] };

/** How near a hydrogen comes to another atom before they are in each other's way, in ångströms: under their radii's sum, as an O-H…O's own hydrogen is nearer. */
const ROOM: Record<string, number> = { H: 2.0, C: 2.4, N: 1.7, O: 1.7, S: 2.3 };
const ROOM_ELSE = 2.3;
const REACH = 2.5;

/** The atoms about a point, found by cells as wide as `REACH`. */
export function surroundings() {
  const cells = new Map<number, (Point & { el: string; id: number })[]>();
  const cell = (v: number) => Math.floor(v / REACH);
  // (a cell by one number: two far apart may share it, and their atoms are then too far to count)
  const keyOf = (i: number, j: number, k: number) => ((i & 1023) << 20) | ((j & 1023) << 10) | (k & 1023);
  return {
    put(p: Point, el: string, id: number) {
      const key = keyOf(cell(p.x), cell(p.y), cell(p.z));
      const there = cells.get(key);
      const atom = { x: p.x, y: p.y, z: p.z, el, id };
      if (there) there.push(atom);
      else cells.set(key, [atom]);
    },
    /** How much a hydrogen at `p` is in the way of the atoms there but `apart`: nought, it has room. */
    crowding(p: Point, apart: readonly number[]): number {
      let sum = 0;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (let k = -1; k <= 1; k++)
            for (const q of cells.get(keyOf(cell(p.x) + i, cell(p.y) + j, cell(p.z) + k)) ?? []) {
              if (apart.includes(q.id)) continue;
              const short = (ROOM[q.el] ?? ROOM_ELSE) - Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
              if (short > 0) sum += short * short;
            }
      return sum;
    },
  };
}

/** Some of an atom's hydrogens: their places - or, of one or two that turn about its bond, the places they could have, how many of them they take, and the atoms not counted in their way. */
type Places = { on: number; names: string[] } & ({ at: Point[] } | { of: Point[]; count: number; apart: number[] });

/** Where the hydrogens of one residue's atoms go, as its forms draw it (`d`); null where its atoms and bonds are such that this cannot be worked out: it is left, and the others are not. */
function placesOf(m: ChainMolecule, near: readonly number[][], g: Given, d: ReturnType<typeof drawnAs>): Places[] | null {
  try {
    const its = [...g.at].flatMap(([n, i]) => (d.hydrogens(n) ? [placesOn(m, near, g, d, n, i)] : []));
    return its.every((p) => ("at" in p ? p.at : p.of).every((q) => Number.isFinite(q.x + q.y + q.z))) ? its : null;
  } catch {
    return null;
  }
}

/** Where the hydrogens of one atom of a residue go: `n`, by its name in the table. */
function placesOn(m: ChainMolecule, near: readonly number[][], g: Given, d: ReturnType<typeof drawnAs>, n: string, i: number): Places {
  const point = (name: string) => m.atoms[g.at.get(name)!];
  const count = d.hydrogens(n);
  const el = m.atoms[i].el;
  const shape: Shape = d.flat(n) ? "flat" : "tetrahedral";
  const inside = d.nearOf(n);
  // (a charged group's nitrogens are alike, whichever of them its charge is drawn on)
  const length = lengthOf(el, shape, [n, ...inside.flatMap((o) => d.nearOf(o))].some((o) => (d.charges.get(o) ?? 0) > 0));
  const names = hydrogenNames(g.kind, n, count);
  const put = (at: Point[]): Places => ({ on: i, names, at });
  const choose = (of: Point[], apart: number[]): Places => ({ on: i, names, of, count, apart });
  const others = (of: string) => (g.out.get(of) ?? []).map((j) => m.atoms[j]);
  const beside: Point[] = [...inside.map(point), ...others(n), ...(g.metals.get(n) ?? []).map((j) => m.atoms[j])];
  if (beside.length > 1) {
    if (count === 2) return put(pairOn(m.atoms[i], [beside[0], beside[1]], length));
    if (beside.length === 2 && shape === "tetrahedral" && el === "N") return choose(pairOn(m.atoms[i], [beside[0], beside[1]], length), [i]);
    // (an amino acid's alpha carbon: L, by its residue's name, where its coordinates do not say; a glycine's, bonded to another residue, has no such hand)
    if (g.kind.type === "protein" && n === "CA" && g.at.has("CB")) return put([opposite(m.atoms[i], ["N", "C", "CB"].map(point), length, 1)]);
    return put([opposite(m.atoms[i], beside, length)]);
  }
  // (an amide's NH2, a residue by itself: in the plane of the carbonyl it is on, the first on the side of the chain - as an asparagine's)
  if (!inside.length) {
    const on = g.out.get(n)![0];
    const chain = near[on].find((j) => j !== i && m.atoms[j].el === "C");
    return put([0, 180].map((t) => turned(m.atoms[i], m.atoms[on], chain == null ? null : m.atoms[chain], angleOf(el, shape), t, length)));
  }
  // (on an atom at a chain's tip: turned about its one bond, by the atoms beyond it)
  const next = inside[0];
  const beyond = [...d.nearOf(next).filter((o) => o !== n)];
  const angle = angleOf(el, shape);
  const turnedTo = (ref: Point | null, torsion: number) => turned(m.atoms[i], point(next), ref, angle, torsion, length);
  const apart = [i, g.at.get(next)!];
  // (a phosphorus drawn with a double bond is a tetrahedron all the same)
  if (!d.double(next) || g.kind.atoms.get(next) === "P") {
    const outward = [...beyond.map(point), ...others(next)];
    const first = staggered(m.atoms[i], point(next), outward);
    const three = [0, 120, 240].map((t) => turnedTo(outward[0] ?? null, first + t));
    return count === 3 ? put(three) : choose(three, apart);
  }
  if (count === 3) {
    // (a methyl on a flat carbon: by the atom on its single bond - an acetyl's, the nitrogen it closes)
    const single = beyond.find((o) => d.orderOf(next, o) === 1);
    return put([0, 120, 240].map((t) => turnedTo(single ? point(single) : (others(next)[0] ?? point(beyond[0])), 180 + t)));
  }
  if (count === 2) return put([0, 180].map((t) => turnedTo(point(beyond[0]), t)));
  // (an acid's, over its C=O as acids' stand; a phenol's or an imine's, either side in the plane)
  const oxo = el === "O" ? beyond.find((o) => g.kind.atoms.get(o) === "O" && d.orderOf(next, o) === 2) : undefined;
  return oxo ? put([turnedTo(point(oxo), 0)]) : choose([180, 0].map((t) => turnedTo(point(beyond[0]), t)), apart);
}

/**
 * The chains' hydrogens, put as chosen. Those an atom's neighbours place
 * come first; then those that turn about a bond and have more than one
 * staggered place - a hydroxyl's, a thiol's, a neutral amine's - each in
 * the first with room, half a turn from the chain before the others, or
 * the one with the most.
 */
export function chainHydrogens(m: ChainMolecule, chosen: Chosen): ChainHydrogens | null {
  const { survey, given, near, none } = workedThrough(m);
  const by = formsByResidue(survey, chosen);
  if (!by) return null;
  const around = surroundings();
  m.atoms.forEach((a, i) => around.put(a, a.el, i));
  const charges = new Map<number, number>();
  const orders = new Map<number, 1 | 2>();
  const bondAt = new Map<string, number>();
  const pairAt = (p: number, q: number) => (p < q ? `${p} ${q}` : `${q} ${p}`);
  m.bonds.forEach((b, k) => bondAt.set(pairAt(b.a1, b.a2), k));
  const more = new Map(survey.bonds.map(([a1, a2]) => [pairAt(a1, a2), { a1, a2, order: 1 as 1 | 2 }]));
  // (each atom's hydrogens, by atom, so that they are given in the atoms' order)
  const on = new Map<number, PlacedHydrogen[]>();
  const give = ({ on: i, names }: Places, points: readonly Point[]) => {
    on.set(i, points.map((p, k) => ({ on: i, name: names[k], x: p.x, y: p.y, z: p.z })));
    for (const p of points) around.put(p, "H", -1);
  };
  const later: Extract<Places, { of: Point[] }>[] = [];
  const failed: number[] = [];
  for (const g of given) {
    const d = drawnAs(g, [...g.fixed, ...(by.get(g.residue) ?? [])]);
    const places = placesOf(m, near, g, d);
    if (!places) {
      failed.push(g.residue);
      continue;
    }
    for (const i of g.at.values()) charges.set(i, 0);
    for (const [n, c] of d.charges) charges.set(g.at.get(n)!, c);
    for (const b of g.bonds) {
      const pair = pairAt(g.at.get(b.a)!, g.at.get(b.b)!);
      const there = bondAt.get(pair);
      if (there != null) orders.set(there, d.orderOf(b.a, b.b));
      else more.get(pair)!.order = d.orderOf(b.a, b.b);
    }
    for (const p of places) {
      if ("at" in p) give(p, p.at);
      else later.push(p);
    }
  }
  for (const p of later) {
    const c = p.of.map((q) => around.crowding(q, p.apart));
    // (one, where there is most room; two of three, all but where there is least)
    const [most, least] = [c.indexOf(Math.min(...c)), c.lastIndexOf(Math.max(...c))];
    give(p, p.count === 1 ? [p.of[most]] : p.of.filter((_, k) => k !== least));
  }
  const its = new Set(survey.given.filter((r) => !failed.includes(r)));
  const ofIts = (i: number) => its.has(m.biopolymer.residueOf[i]);
  return {
    hydrogens: [...on.keys()].sort((p, q) => p - q).flatMap((i) => on.get(i)!),
    charges,
    orders,
    bonds: [...more.values()].filter((b) => ofIts(b.a1) && ofIts(b.a2)),
    none: new Set(none.filter((k) => ofIts(m.bonds[k].a1) || ofIts(m.bonds[k].a2))),
    failed,
  };
}
