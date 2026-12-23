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
 * up. No atom there already is moved.
 *
 * Pure: over atoms, bonds and what the entry says of them.
 */
import { chainRuns, isWater, type Biopolymer } from "./biopolymer";
import { currentName, hydrogenNames, RESIDUES, type ResidueKind } from "./chainResidues";
import { metal } from "./perception/elements";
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
  /** Residues bonded to another beside their chain, but no disulfide: a sugar's asparagine. */
  linked: number[];
  /** Bonds the residues' kinds have and the molecule had not, its atoms further apart than its bonds were found by: given with the hydrogens. */
  bonds: [number, number][];
  /** Residues beside a gap in their chain, or at an end whose last atoms are not in the entry: nothing is put on the atom the next one is bonded to. */
  open: number[];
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

/** How many bonds an atom makes, uncharged; a charge adds to it (N+ 4) or takes from it (O- 1). */
const VALENCE: Record<string, number> = { C: 4, N: 3, O: 2, S: 2, Se: 2, P: 5 };

/**
 * How far apart, in ångströms, two atoms of a residue may stand and still
 * be bonded as its kind has them: as far as atoms with one between them do
 * (propane's ends). Bonds found by distance end well short of it, and an
 * old entry's worst places do not.
 */
const STRETCHED = 2.5;

/** The hydroxyls that may hold a metal with their hydrogen or without: by residue, the atom, and the way it stands at first - a phenol loses its own to a metal, an alcohol keeps it. */
const HYDROXYLS: Record<string, [string, string]> = { SER: ["OG", "oh"], THR: ["OG1", "oh"], TYR: ["OH", "o"] };

/** The chains' residues, by place: those the entry's ATOM records give, and any in a run of a chain (a selenomethionine's HETATM records); no water. */
export function chainResidues(m: Pick<ChainMolecule, "biopolymer" | "atoms">): number[] {
  const bp = m.biopolymer;
  const inRun = new Uint8Array(bp.residues.length);
  for (const run of chainRuns(bp, m.atoms)) for (const r of run.residues) inRun[r] = 1;
  return bp.residues.flatMap((r, i) => ((r.standard || inRun[i]) && !isWater(r) ? [i] : []));
}

type Worked = { survey: ChainsSurvey; given: Given[] };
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
  const survey: ChainsSurvey = { sites: [], left: [], given: [], disulfides: [], onMetal: [], linked: [], bonds: [], open: [] };
  const members = new Map<number, number[]>(chains.map((r) => [r, []]));
  m.atoms.forEach((_, i) => members.get(bp.residueOf[i])?.push(i));
  const near: number[][] = m.atoms.map(() => []);
  for (const b of m.bonds) {
    near[b.a1].push(b.a2);
    near[b.a2].push(b.a1);
  }
  const placeOf = (r: number) => `${bp.residues[r].chain}|${bp.residues[r].seq}|${bp.residues[r].iCode}`;
  const places = new Map<string, number>();
  for (const r of chains) places.set(placeOf(r), (places.get(placeOf(r)) ?? 0) + 1);
  // (each chain's residues of either kind, in order: which has one before it, and one after)
  const order = new Map<string, number[]>();
  for (const r of chains) order.set(bp.residues[r].chain, [...(order.get(bp.residues[r].chain) ?? []), r]);
  const place = new Map<number, [number | null, number | null]>();
  for (const rs of order.values()) rs.forEach((r, k) => place.set(r, [rs[k - 1] ?? null, rs[k + 1] ?? null]));
  // (a residue's bonds, and one residue's to the next, are known by their kinds: one longer than bonds are found by is there all the same)
  const byName = new Map(chains.map((r) => [r, new Map(members.get(r)!.map((i) => [currentName(bp.residues[r].name, bp.names[i]), i]))]));
  const bond = (p: number | undefined, q: number | undefined) => {
    if (p == null || q == null || near[p].includes(q)) return;
    const [a, b] = [m.atoms[p], m.atoms[q]];
    if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > STRETCHED) return;
    near[p].push(q);
    near[q].push(p);
    survey.bonds.push([p, q]);
  };
  for (const rs of order.values())
    rs.forEach((r, k) => {
      const [kind, next] = [RESIDUES.get(bp.residues[r].name), k + 1 < rs.length ? RESIDUES.get(bp.residues[rs[k + 1]].name) : undefined];
      for (const b of kind?.bonds ?? []) bond(byName.get(r)!.get(b.a), byName.get(r)!.get(b.b));
      if (kind && kind.type === next?.type) {
        const [from, to] = kind.type === "protein" ? ["C", "N"] : ["O3'", "P"];
        bond(byName.get(r)!.get(from), byName.get(rs[k + 1])!.get(to));
      }
    });

  const given: Given[] = [];
  for (const r of chains) {
    const left = (why: LeftResidue["why"], names: string[] = []) => survey.left.push({ residue: r, why, names });
    const { name } = bp.residues[r];
    if (places.get(placeOf(r))! > 1) {
      left("twice");
      continue;
    }
    const kind = RESIDUES.get(name);
    if (!kind) {
      left("unknown");
      continue;
    }
    const g = given1(m, near, r, kind, members.get(r)!, place.get(r)!);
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
    asked(m, near, g, sulfurs, survey);
    // (over its valence, or a hydrogen's atom on a metal that is no amine or hydroxyl: not a residue as the table has it)
    const forms = [...g.fixed, ...survey.sites.slice(first).map((s) => FORMS[s.kind].find((f) => f.key === (s.start ?? "delta"))!)];
    const drawn = drawnAs(g, forms);
    const names = [...g.at.keys()].filter((n) => g.unsure.includes(n) || drawn.room(n) < 0 || (drawn.room(n) > 0 && !g.bare.has(n) && g.metals.has(n) && (g.kind.atoms.get(n) === "C" || drawn.flat(n))));
    if (names.length) {
      wrong.add(g);
      survey.left.push({ residue: g.residue, why: "bonds", names });
    }
  }
  const kept = given.filter((g) => !wrong.has(g));
  const has = new Set(kept.map((g) => g.residue));
  survey.sites = survey.sites.filter((s) => has.has(s.residue));
  survey.disulfides = survey.disulfides.filter((pair) => pair.some((r) => has.has(r)));
  survey.onMetal = survey.onMetal.filter((r) => has.has(r));
  survey.linked = survey.linked.filter((r) => has.has(r));
  survey.open = kept.filter((g) => g.bare.size).map((g) => g.residue);
  survey.left.sort((p, q) => p.residue - q.residue);
  survey.given = kept.map((g) => g.residue);
  survey.bonds = survey.bonds.filter((pair) => pair.every((i) => has.has(bp.residueOf[i])));
  return { survey, given: kept };
}

/** One residue's atoms found by name and its bonds checked against the table's, or why it is left. */
function given1(m: ChainMolecule, near: readonly number[][], r: number, kind: ResidueKind, atoms: readonly number[], [before, after]: [number | null, number | null]): Given | { why: LeftResidue["why"]; names: string[] } {
  const bp = m.biopolymer;
  const { name } = bp.residues[r];
  const at = new Map<string, number>();
  const strange: string[] = [];
  const end = kind.type === "protein" ? "OXT" : "OP3";
  for (const i of atoms) {
    const n = currentName(name, bp.names[i]);
    const el = kind.atoms.get(n) ?? (n === end ? "O" : null);
    if (el !== m.atoms[i].el || at.has(n)) strange.push(bp.names[i] || m.atoms[i].el);
    else at.set(n, i);
  }
  // (a chain's first nucleotide may have no phosphate: its O5' is a hydroxyl's)
  const phosphate = ["P", "OP1", "OP2"];
  const bareStart = kind.type === "nucleic" && before == null && phosphate.every((n) => !at.has(n));
  const missing = [...kind.atoms.keys()].filter((n) => !at.has(n) && !(bareStart && phosphate.includes(n)));
  if (missing.length) return { why: "missing", names: missing };
  if (strange.length) return { why: "bonds", names: strange };
  const bonds = kind.bonds.filter((b) => at.has(b.a) && at.has(b.b));
  if (at.has(end)) bonds.push({ a: kind.type === "protein" ? "C" : "P", b: end, order: 1 });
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
        if ((its === before || its === after) && !onward.has(`${n} ${currentName(bp.residues[its].name, bp.names[j])}`)) wrong.add(n);
        const to = metal.has(m.atoms[j].el) ? metals : out;
        to.set(n, [...(to.get(n) ?? []), j]);
      }
    }
  }
  if (within / 2 !== want.size) for (const b of bonds) if (!near[at.get(b.a)!].includes(at.get(b.b)!)) wrong.add(b.a).add(b.b);
  if (wrong.size) return { why: "bonds", names: [...wrong] };
  // (where the chain goes on but the next residue is not there, or an end's own last atom is not)
  const bare = new Set<string>();
  if (kind.type === "protein") {
    if (before != null && !out.has("N")) bare.add("N");
    if (!out.has("C") && !at.has(end)) bare.add("C");
  } else {
    if (at.has("P") && !out.has("P") && !at.has(end)) bare.add("P");
    if (after != null && !out.has("O3'")) bare.add("O3'");
  }
  return { residue: r, kind, name, at, bonds, out, metals, fixed: [], bare, unsure: [] };
}

/** What a residue is asked, and what of it follows from its bonds: added to the survey. */
function asked(m: ChainMolecule, near: readonly number[][], g: Given, sulfurs: ReadonlySet<number>, survey: ChainsSurvey) {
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

  // (bonds beside the chain's own: a disulfide, once; any other said - a peptide's, and a phosphate's to the sugar before it, are the chain's)
  for (const [n, to] of out) {
    if (n === "SG") {
      const j = to.find((j) => sulfurs.has(j));
      if (j != null) {
        const other = m.biopolymer.residueOf[j];
        if (residue < other) survey.disulfides.push([residue, other]);
        continue;
      }
    }
    const chain = (n === "N" && to.every((j) => m.atoms[j].el === "C")) || (n === "C" && to.every((j) => m.atoms[j].el === "N")) || (n === "P" && to.every((j) => m.atoms[j].el === "O")) || (n === "O3'" && to.every((j) => m.atoms[j].el === "P"));
    if (!chain && !survey.linked.includes(residue)) survey.linked.push(residue);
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
  const room = (n: string) => VALENCE[g.kind.atoms.get(n) ?? "O"] + (charges.get(n) ?? 0) - nearOf(n).reduce((s, o) => s + orderOf(n, o), 0) - (g.out.get(n)?.length ?? 0);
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

/** The chains' hydrogens as chosen, in the order of their atoms; the charge of every atom of a residue given them, and the order of every bond within one, by place; and the bonds given with them (`ChainsSurvey` `bonds`). Null until every site is chosen. */
export type ChainHydrogens = { hydrogens: PlacedHydrogen[]; charges: Map<number, number>; orders: Map<number, 1 | 2>; bonds: { a1: number; a2: number; order: 1 | 2 }[] };

/** How near a hydrogen comes to another atom before they are in each other's way, in ångströms: under their radii's sum, as an O-H…O's own hydrogen is nearer. */
const ROOM: Record<string, number> = { H: 2.0, C: 2.4, N: 1.7, O: 1.7, S: 2.3 };
const ROOM_ELSE = 2.3;
const REACH = 2.5;

/** The atoms about a point, found by cells as wide as `REACH`. */
function surroundings() {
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

/**
 * The chains' hydrogens, put as chosen. Those an atom's neighbours place
 * come first; then those that turn about a bond and have more than one
 * staggered place - a hydroxyl's, a thiol's, a neutral amine's - each in
 * the first with room, half a turn from the chain before the others, or
 * the one with the most.
 */
export function chainHydrogens(m: ChainMolecule, chosen: Chosen): ChainHydrogens | null {
  const { survey, given } = workedThrough(m);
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
  const later: (() => void)[] = [];
  for (const g of given) {
    const d = drawnAs(g, [...g.fixed, ...(by.get(g.residue) ?? [])]);
    for (const i of g.at.values()) charges.set(i, 0);
    for (const [n, c] of d.charges) charges.set(g.at.get(n)!, c);
    for (const b of g.bonds) {
      const pair = pairAt(g.at.get(b.a)!, g.at.get(b.b)!);
      const there = bondAt.get(pair);
      if (there != null) orders.set(there, d.orderOf(b.a, b.b));
      else more.get(pair)!.order = d.orderOf(b.a, b.b);
    }
    const point = (n: string) => m.atoms[g.at.get(n)!];
    for (const [n, i] of g.at) {
      const count = d.hydrogens(n);
      if (!count) continue;
      const el = m.atoms[i].el;
      const shape: Shape = d.flat(n) ? "flat" : "tetrahedral";
      const inside = d.nearOf(n);
      // (a charged group's nitrogens are alike, whichever of them its charge is drawn on)
      const length = lengthOf(el, shape, [n, ...inside.flatMap((o) => d.nearOf(o))].some((o) => (d.charges.get(o) ?? 0) > 0));
      const names = hydrogenNames(g.kind, n, count);
      const give = (points: readonly Point[]) => {
        on.set(i, points.map((p, k) => ({ on: i, name: names[k], x: p.x, y: p.y, z: p.z })));
        for (const p of points) around.put(p, "H", -1);
      };
      const beside: Point[] = [...inside.map(point), ...(g.out.get(n) ?? []).map((j) => m.atoms[j]), ...(g.metals.get(n) ?? []).map((j) => m.atoms[j])];
      if (beside.length > 1) {
        if (count === 2) give(pairOn(m.atoms[i], [beside[0], beside[1]], length));
        else if (beside.length === 2 && shape === "tetrahedral" && el === "N") later.push(() => give([roomiest(pairOn(m.atoms[i], [beside[0], beside[1]], length), [i])]));
        else give([opposite(m.atoms[i], beside, length)]);
        continue;
      }
      // (on an atom at a chain's tip: turned about its one bond, by the atoms beyond it)
      const next = inside[0];
      const beyond = [...d.nearOf(next).filter((o) => o !== n)];
      const angle = angleOf(el, shape);
      const put = (ref: Point | null, torsion: number) => turned(m.atoms[i], point(next), ref, angle, torsion, length);
      const apart = [i, g.at.get(next)!];
      // (a phosphorus drawn with a double bond is a tetrahedron all the same)
      if (!d.double(next) || g.kind.atoms.get(next) === "P") {
        const outward = [...beyond.map(point), ...(g.out.get(next) ?? []).map((j) => m.atoms[j])];
        const first = staggered(m.atoms[i], point(next), outward);
        const three = [0, 120, 240].map((t) => put(outward[0] ?? null, first + t));
        if (count === 3) give(three);
        else if (count === 2) later.push(() => give(three.filter((p) => p !== crowdedest(three, apart))));
        else later.push(() => give([roomiest(three, apart)]));
      } else if (count === 3) {
        // (a methyl on a flat carbon: by the atom on its single bond)
        const single = beyond.find((o) => d.orderOf(next, o) === 1) ?? beyond[0];
        give([0, 120, 240].map((t) => put(point(single), 180 + t)));
      } else if (count === 2) give([0, 180].map((t) => put(point(beyond[0]), t)));
      else {
        // (an acid's, over its C=O as acids' stand; a phenol's or an imine's, either side in the plane)
        const oxo = el === "O" ? beyond.find((o) => g.kind.atoms.get(o) === "O" && d.orderOf(next, o) === 2) : undefined;
        if (oxo) give([put(point(oxo), 0)]);
        else later.push(() => give([roomiest([180, 0].map((t) => put(point(beyond[0]), t)), apart)]));
      }
    }
  }
  const crowdings = (places: readonly Point[], apart: readonly number[]) => places.map((p) => around.crowding(p, apart));
  function roomiest(places: readonly Point[], apart: readonly number[]): Point {
    const c = crowdings(places, apart);
    return places[c.indexOf(Math.min(...c))];
  }
  function crowdedest(places: readonly Point[], apart: readonly number[]): Point {
    const c = crowdings(places, apart);
    return places[c.lastIndexOf(Math.max(...c))];
  }
  for (const put of later) put();
  return { hydrogens: [...on.keys()].sort((p, q) => p - q).flatMap((i) => on.get(i)!), charges, orders, bonds: [...more.values()] };
}
