/**
 * Names whose parent is one atom of phosphorus, arsenic, boron or sulfur with its oxygens: the acids and their esters (P-67.1.1, P-67.1.3.2, P-68.1.4.1), a row
 * P-O-P (P-67.2.5.2), their chlorides and amides (P-67.1.2.5.1, P-67.1.2.6.1), and an oxide of phosphane, which has the ending of a ketone (P-68.3.2.3.1, P-74.2.1.4).
 * Beside them the parents that are made like these: hydroxylamine (P-68.3.1.1.1.2), nitrous amide (P-67.1.2.6.3), sulfur with =N- (P-68.4.3) and the row Si-O-Si (P-21.2.3.1).
 * The atom numbers of ../perception do not build on them. Here the atoms of such a parent are found, and a likeness of the structure is made
 * in which they belong to no class, so that what is left can be named: its groups, and whether one of them is senior.
 */
import { identity, type IdentityInput } from "../identity";
import { CLASS, groupsOf } from "../perception/locantGroups";
import { MADE_WITH } from "./table/everyday";
import { ALIKE_ACIDS, ARSANE_OXIDE, ATOM_ACIDS, ATOM_DERIVED, CYANIDIC, HALIDIC, KEPT_HYDROGEN, NITRAMIDE, NITROUS_AMIDE, PHOSPHANE_OXIDE, POLYPHOSPHORIC, SILOXANE, SULFUR_IMINES, THIO_ACIDS } from "./table/others";
import { nearOf } from "./writeMultiplied";

export interface AtomParent {
  /** What the name ends with, and with groups before it in words of their own. */
  word: string;
  esters: { o: number; r: number; /** Which phosphorus of a row it is on, from one end. */ at?: number }[];
  /** How many OH an ester keeps (P-67.1.3.2). */
  kept: number;
  /** The atoms groups stand on, and each one's groups. */
  on: { atom: number; groups: number[] }[];
  /** How many groups the parent has room for. */
  room: number;
  /** Each place is the letter of its atom, with primes on a second and a third nitrogen (P-67.1.2.6.1). */
  letters?: true;
  /** A hydride of its first atom with an ending: that atom's letter stands in front of the whole name without brackets (P-93.2.3). */
  hydride?: true;
  /** The atom each ester's group is on is said (P-67.1.3.2). */
  onOxygen?: true;
  /** A row of so many phosphorus atoms whose esters need their places, O1, O3 and on from either end (P-67.2.2.2). */
  row?: number;
  /** Not said to be preferred: an acyl group or nitrogen in an ester (P-67.1.3.3), one acid of several (P-65.6.3.3.3.2, method (2)). */
  unsure?: true;
  seen: IdentityInput;
  /** The principal group of the rest may only be of a class after this one. */
  after: number;
  /** Beside a principal group of a class before `before` the phosphorus is in a group of that one's parent (P-67.1.4.1.1): a likeness in which it has no class. */
  group?: { seen: IdentityInput; before: number; /** Of several: what else the name is given of stays as it is. */ whole?: true };
}

type Near = readonly (readonly { to: number; order: number }[])[];
type Change = ReadonlyMap<number, { el: string; hs: number }>;

/** The elements of a compound that has no acid of phosphorus, arsenic or boron. */
const USUAL = /^(C|H|N|O|S|F|Cl|Br|I)$/;

/** A likeness: the atoms of `change` are others there, and have single bonds to each other. */
const changed = (m: IdentityInput, change: Change): IdentityInput => ({
  atoms: m.atoms.map((a, i) => (change.has(i) ? { ...a, ...change.get(i)!, tetra: undefined } : a)),
  bonds: m.bonds.map((b) => (change.has(b.a) && change.has(b.b) ? { ...b, order: 1 } : b)),
});

/** The atoms that are the centre of an acid of this file: phosphorus, arsenic, boron, and sulfur with four oxygens. */
const acidCentres = (m: IdentityInput, near: Near): number[] =>
  m.atoms.flatMap((a, i) => (/^(P|B|As)$/.test(a.el) || (a.el === "S" && near[i].filter((n) => m.atoms[n.to].el === "O").length === 4) ? [i] : []));

/** How many acids apart from each other are named at the most. */
const MOST_APART = 5;

const HYDROXYLAMINE = MADE_WITH.oxime.of;

/**
 * The atoms of H2N-O-C, where that is the parent: "O-methylhydroxylamine" (P-68.3.1.1.1.2), one of them and no group of its class
 * or a senior one beside it (then it is "aminooxy"). An acyl group on the O gives a name for general use, "O-benzoylhydroxylamine", the preferred one being a ketone's;
 * the N may have groups of carbon then, "O-acetyl-N,N-dimethylhydroxylamine" (P-65.6.3.4.1), where with any other group on the O it is an amine (P-68.3.1.1.1.3).
 */
function hydroxylamineOf(m: IdentityInput, near: readonly { to: number; order: number }[][]): { n: number; o: number; on: number; acyl: boolean; groups: number[] } | null {
  const el = (i: number) => m.atoms[i].el;
  const oxy = (i: number) => near[i].filter((x) => el(x.to) === "O" && near[x.to].length === 2);
  const plain = (c: number) => el(c) === "C" && near[c].every((y) => y.order === 1 || el(y.to) === "C");
  const n = m.atoms.findIndex((a, i) => a.el === "N" && !a.charge && oxy(i).length === 1 && near[i].every((x) => x.order === 1 && (x.to === oxy(i)[0].to || plain(x.to)) && !joined(near, x.to, i, i)));
  if (n < 0 || m.atoms.some((a) => a.charge && a.el !== "N" && a.el !== "O") || m.atoms.some((a) => !USUAL.test(a.el))) return null;
  const o = oxy(n)[0].to;
  const groups = near[n].filter((x) => x.to !== o).map((x) => x.to);
  const on = near[o].find((x) => x.to !== n)!.to;
  const acyl = near[on].some((x) => x.order === 2 && el(x.to) === "O") && near[on].every((x) => x.to === o || (x.order === 2 ? el(x.to) === "O" : x.order === 1 && el(x.to) === "C"));
  if (groups.length && !acyl) return null;
  if (acyl ? !/^[CS]$/.test(el(on)) : el(on) !== "C" || near[on].some((x) => x.order > 1 && el(x.to) !== "C")) return null;
  const ringed = m.atoms.map((_, i) => near[i].some((x) => joined(near, x.to, i, i)));
  const beside = groupsOf(m.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), m.bonds, ringed, true).filter((g) => !g.atoms.includes(n) && !(acyl && g.atoms.includes(on)));
  return beside.some((g) => g.rank <= CLASS.amine) ? null : { n, o, on, acyl, groups };
}

/**
 * The atoms of ON-NH2 or O2N-NH2 with groups of carbon on the amine, where that is the parent: "dimethylnitrous amide" (P-67.1.2.6.3). One of
 * them, the amine in no ring (that is the ring's nitrogen) and with no acyl group, and no senior class beside it (P-41).
 */
function nitrousAmideOf(m: IdentityInput, near: Near): { n: number; x: number; oxygens: number[] } | null {
  const el = (i: number) => m.atoms[i].el;
  const found = m.atoms.flatMap((a, x) => {
    const oxygens = near[x].filter((o) => el(o.to) === "O" && near[o.to].length === 1).map((o) => o.to);
    const n = near[x].find((y) => el(y.to) === "N")?.to;
    return a.el === "N" && n != null && near[x].some((o) => o.order === 2 && oxygens.includes(o.to)) && oxygens.length === near[x].length - 1 ? [{ n, x, oxygens }] : [];
  });
  if (found.length !== 1) return null;
  const { n, x } = found[0];
  const on = near[n].filter((y) => y.to !== x);
  if (m.atoms[n].charge || !on.length || on.some((c) => c.order !== 1 || el(c.to) !== "C" || joined(near, c.to, n) || near[c.to].some((y) => y.order > 1 && el(y.to) !== "C"))) return null;
  const ringed = m.atoms.map((_, i) => near[i].some((y) => joined(near, y.to, i, i)));
  const beside = groupsOf(m.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), m.bonds, ringed, true).filter((g) => !g.atoms.includes(n));
  return beside.some((g) => g.rank < CLASS.nitrile) ? null : found[0];
}

/**
 * Sulfur with =N-, and with or without =O, where that is the parent: "dimethyl(phenylimino)-lambda6-sulfanone" (P-68.4.3.6), where the N is in a group,
 * and "S,S-diethyl-N-phenyl-lambda4-sulfanimine" (P-68.4.3.3), where it has a place. One of them, in no ring, with groups of carbon alone: an N with an
 * acyl or sulfonyl group is an amide's, which is the parent then.
 */
function sulfurImineOf(m: IdentityInput, near: Near): AtomParent | null {
  const el = (i: number) => m.atoms[i].el;
  const found = m.atoms.flatMap((a, x) => (a.el === "S" && near[x].some((n) => n.order === 2 && el(n.to) === "N") ? [x] : []));
  if (found.length !== 1 || m.atoms.some((a) => a.charge || !USUAL.test(a.el))) return null;
  const x = found[0];
  // (beside an acid of sulfur that is a parent of this file too which comes first is not asked here)
  if (m.atoms[x].hs || m.atoms.some((a, i) => i !== x && a.el === "S" && near[i].length === 4 && near[i].every((n) => /^[ON]$/.test(el(n.to))))) return null;
  const twice = near[x].filter((n) => n.order === 2), groups = near[x].filter((n) => n.order === 1);
  const oxygens = twice.filter((n) => el(n.to) === "O"), imines = twice.filter((n) => el(n.to) === "N");
  const ofCarbon = (c: number, from: number) => el(c) === "C" && !joined(near, c, from) && near[c].every((n) => n.order === 1 || el(n.to) === "C" || joined(near, n.to, c));
  if (twice.length + groups.length !== near[x].length || oxygens.length + imines.length !== twice.length || groups.some((g) => !ofCarbon(g.to, x))) return null;
  if (imines.some(({ to: n }) => near[n].some((c) => c.to !== x && (c.order !== 1 || !ofCarbon(c.to, n))))) return null;
  const word = SULFUR_IMINES[`${oxygens.length} ${imines.length} ${2 * twice.length + groups.length}`];
  if (!word) return null;
  const seen = (by: string) => changed(m, new Map([[x, { el: by, hs: 0 }], ...oxygens.map((o) => [o.to, { el: "F", hs: 0 }] as const), ...imines.map((n) => [n.to, { el: "C", hs: (m.atoms[n.to].hs ?? 0) + 2 }] as const)]));
  const after = oxygens.length ? CLASS.ketone : CLASS.imine;
  const on = oxygens.length ? [{ atom: x, groups: [...groups, ...imines].map((n) => n.to) }] : [{ atom: x, groups: groups.map((n) => n.to) }, ...imines.map(({ to: atom }) => ({ atom, groups: near[atom].filter((n) => n.to !== x).map((n) => n.to) }))];
  // (the rules' examples with no group on an N leave the places of sulfur out or do not show them)
  const unsure = !oxygens.length && (imines.length > 1 || near[imines[0].to].length < 2);
  return { word, esters: [], kept: 0, on, room: 0, hydride: true, ...(unsure ? { unsure: true as const } : {}), ...(oxygens.length ? {} : { letters: true as const }), seen: seen("Si"), after, group: { seen: seen("Ge"), before: after } };
}

/** The parents of this kind a structure may be named on, one but where it has several such acids none of which comes first. */
export function atomParents(m: IdentityInput): AtomParent[] {
  const near = nearOf(m);
  const el = (i: number) => m.atoms[i].el;
  const like = (change: Change) => changed(m, change);
  const ether = hydroxylamineOf(m, near);
  if (ether) return [{ word: HYDROXYLAMINE, esters: [], kept: 0, on: [{ atom: ether.o, groups: [ether.on] }, ...(ether.groups.length ? [{ atom: ether.n, groups: ether.groups }] : [])], letters: true, room: 0, seen: like(new Map([[ether.n, { el: "C", hs: 3 - ether.groups.length }], [ether.o, { el: "C", hs: 2 }]])), ...(ether.acyl ? { after: CLASS.urea, unsure: true as const } : { after: CLASS.amine }) }];
  const nitrous = nitrousAmideOf(m, near);
  if (nitrous) {
    const { n, x, oxygens: of } = nitrous;
    const seen = like(new Map([[n, { el: "C", hs: (m.atoms[n].hs ?? 0) + 1 }], [x, { el: "Si", hs: 0 }], ...of.map((o) => [o, { el: "F", hs: 0 }] as const)]));
    return [{ word: of.length > 1 ? NITRAMIDE : NITROUS_AMIDE, esters: [], kept: 0, on: [{ atom: n, groups: near[n].filter((y) => y.to !== x).map((y) => y.to) }], room: 0, seen, after: CLASS.urea }];
  }
  const imine = sulfurImineOf(m, near);
  if (imine) return [imine];
  const silicon = m.atoms.flatMap((a, i) => (a.el === "Si" ? [i] : []));
  const between = m.atoms.findIndex((a, i) => a.el === "O" && near[i].length === 2 && near[i].every((n) => el(n.to) === "Si"));
  if (between >= 0) {
    // (N, P and their kin are senior to Si: P-44.1.2)
    if (silicon.length !== 2 || m.atoms.some((a) => !/^(C|Si|O|S|F|Cl|Br|I)$/.test(a.el) || a.charge)) return [];
    const on = silicon.map((atom) => ({ atom, groups: near[atom].filter((n) => n.to !== between).map((n) => n.to) }));
    if (silicon.some((s) => near[s].some((n) => n.order > 1 || (n.to !== between && /^[OS]$/.test(el(n.to))))) || joined(near, silicon[0], between, silicon[1])) return [];
    return [{ word: SILOXANE, esters: [], kept: 0, on, room: 6, seen: like(new Map([[between, { el: "C", hs: 2 }]])), after: CLASS.amine }];
  }
  const oxygens = (i: number) => near[i].filter((n) => el(n.to) === "O");
  let centres = acidCentres(m, near);
  // (SO2 with two nitrogens, or with one and an -O-, is such an acid's too: P-67.1.2.6.1)
  if (!centres.length) centres = m.atoms.flatMap((a, i) => (a.el === "S" && near[i].length === 4 && oxygens(i).length >= 2 && near[i].every((n) => /^[ON]$/.test(el(n.to))) ? [i] : []));
  // (phosphorus atoms of one row P-O-P are one acid)
  const rows: number[][] = [];
  for (const c of centres) {
    if (rows.some((r) => r.includes(c))) continue;
    const row = [c];
    for (const p of row) for (const o of near[p]) for (const n of el(o.to) === "O" && near[o.to].length === 2 ? near[o.to] : []) if (centres.includes(n.to) && !row.includes(n.to)) row.push(n.to);
    rows.push(row);
  }
  const named = (row: readonly number[], of: typeof like) => (row.length > 1 ? polyphosphate(m, near, row, of) : mononuclear(m, near, row[0], of));
  // (each way is a name of its own to put together: of more than these none is tried)
  if (rows.length > MOST_APART) return [];
  if (rows.length < 2) return rows.flatMap((r) => named(r, like) ?? []);
  // (of several acids apart from each other one is the parent, and the others are groups, P-65.6.3.3.3.2, method (2): an acid before an ester
  // with no hydrogen left and that before a halide and an amide, P-41, then by P-42.3 and P-42.4, then the one with more ester groups)
  const ways = rows.flatMap((row) => {
    const others = new Map(rows.filter((r) => r !== row).flat().flatMap((c) => [[c, { el: "Ge", hs: 0 }] as const, ...near[c].filter((n) => /^[OS]$/.test(el(n.to)) && near[n.to].length === 1).map((n) => [n.to, { el: "F", hs: 0 }] as const)] as [number, { el: string; hs: number }][]));
    const p = named(row, (change) => like(new Map([...others, ...change])));
    return p ? [{ p, key: [p.after, ...orderOf(p, m, near, row), -p.esters.length] }] : [];
  });
  const first = (a: readonly number[], b: readonly number[]) => a.map((n, i) => n - b[i]).find((d) => d) ?? 0;
  ways.sort((a, b) => first(a.key, b.key));
  return ways.filter((w) => !first(w.key, ways[0].key)).map(({ p }) => ({ ...p, unsure: true as const, group: p.group && { seen: m, before: p.group.before, whole: true as const } }));
}

/**
 * Where an acid stands in the order of acids, the lowest numbers first: one with groups on phosphorus, arsenic or boron itself (P-42.3) before one
 * without (P-42.4), and in each by its element, its atoms in a row, its OH (one fewer with each group there) and its oxidation number, the higher first.
 */
function orderOf(p: AtomParent, m: IdentityInput, near: Near, row: readonly number[]): number[] {
  const own = p.on[0].groups.length;
  return [own ? 0 : 1, ["P", "As", "B", "S"].indexOf(m.atoms[row[0]].el), -row.length, own, near[row[0]].some((n) => n.order === 2) ? 0 : 1];
}

/** The parent with one phosphorus, arsenic, boron or sulfur, at `x`. */
function mononuclear(m: IdentityInput, near: Near, x: number, like: (change: Change) => IdentityInput): AtomParent | null {
  const el = (i: number) => m.atoms[i].el;
  const plain = (i: number) => !m.atoms[i].charge;
  const oxygens = (i: number) => near[i].filter((n) => el(n.to) === "O");
  const replaced = (by: string) => (el(x) === "P" || (el(x) === "S" && by === "N") ? near[x].filter((n) => el(n.to) === by && n.order === 1 && plain(n.to)) : []);
  // (a ring joined by its nitrogen is a group like one joined by carbon: "(piperidin-1-yl)phosphonochloridic acid", P-67.1.2.4.2)
  const ringed = (n: number) => el(x) === "P" && oxygens(x).some((o) => o.order === 1) && near[n].some((c) => c.to !== x && joined(near, c.to, n));
  const amides = replaced("N").filter((n) => !ringed(n.to));
  const halogens = Object.keys(HALIDIC).filter((e) => replaced(e).length);
  if (halogens.length > 1) return null;
  const chlorides = replaced(halogens[0]);
  // (-CN in place of -OH is said in the acid's own word, P-67.1.2.3.2: no group of carbon on it, while an -O- is left)
  const cyanides = !oxygens(x).some((n) => n.order === 1) ? [] : near[x].filter((n) => el(n.to) === "C" && n.order === 1 && near[n.to].some((c) => c.order === 3 && el(c.to) === "N"));
  // (S in place of an O: of esters with no hydrogen left, whose S and O are then not to be mistaken, P-67.1.3.2)
  const thio = el(x) === "P" ? near[x].filter((n) => el(n.to) === "S" && plain(n.to)) : [];
  const groups = near[x].filter((n) => el(n.to) !== "O" && ![...amides, ...chlorides, ...cyanides, ...thio].includes(n));
  // (a group held by a C=O, C=N or C=S of its own is an acyl group's: its anhydride or its amide. In a ring it depends on how the double bonds are drawn)
  const acyl = (c: number) => near[c].some((n) => n.order > 1 && el(n.to) !== "C" && !joined(near, n.to, c));
  // (while an -O- is left the acid comes before any amide of carbon, and its nitrogen may hold an acyl group or a double bond)
  const acidic = oxygens(x).some((o) => o.order === 1);
  if (amides.some(({ to: n }) => near[n].some((c) => c.to !== x && (el(c.to) !== "C" || (!acidic && (c.order !== 1 || acyl(c.to))) || joined(near, c.to, n))))) return null;
  if (!plain(x) || groups.some((n) => (el(n.to) !== "C" && !(el(n.to) === "N" && plain(n.to) && ringed(n.to))) || n.order !== 1) || near[x].some((n) => joined(near, n.to, x))) return null;
  const twice = [...oxygens(x), ...thio].filter((n) => n.order === 2);
  const once = [...oxygens(x), ...thio].filter((n) => n.order === 1);
  if (twice.length + once.length !== oxygens(x).length + thio.length || oxygens(x).some((n) => !plain(n.to))) return null;
  const esters = once.flatMap(({ to: o }) => near[o].filter((n) => n.to !== x).map((n) => ({ o, r: n.to })));
  // (an acyl group there makes an anhydride, and names with "acetyl ... phosphate" are for general use, P-67.1.3.3)
  // (whether a group on the N of sulfamic acid has "N" before it in the preferred name no example shows: carbamic acid has none, sulfamoyl chloride has it)
  const placed = el(x) === "S" && once.length > 0 && amides.some(({ to: n }) => near[n].length > 1);
  const unsure = placed || esters.some(({ r }) => el(r) !== "C" || acyl(r)) || amides.some(({ to: n }) => near[n].some((c) => c.order > 1 || (c.to !== x && acyl(c.to))));
  if (esters.some(({ r }) => !/^[CN]$/.test(el(r)) || !plain(r) || (thio.length && (el(r) !== "C" || acyl(r)))) || (thio.length && (!once.length || twice.length !== 1 || esters.length !== once.length || cyanides.length))) return null;
  const bonds = (m.atoms[x].hs ?? 0) + near[x].length + twice.length;
  const key = `${el(x)} ${twice.length} ${once.length} ${amides.length} ${chlorides.length + cyanides.length}`;
  const acid = cyanides.length ? CYANIDIC[key] : ATOM_ACIDS[key];
  const plainWord = (once.length ? acid?.[esters.length ? 1 : 0] : ATOM_DERIVED[key])?.replace(HALIDIC.Cl, HALIDIC[halogens[0] ?? "Cl"]);
  const word = thio.length ? plainWord && THIO_ACIDS(plainWord, thio.length) : plainWord;
  const oxide = /^(P|As)$/.test(el(x)) && twice.length === 1 && !once.length && !amides.length && !chlorides.length;
  if (!(word || oxide) || bonds !== (el(x) === "B" ? 3 : el(x) === "S" ? 6 : twice.length ? 5 : 3)) return null;
  const seen = like(new Map([[x, { el: "Si", hs: 0 }], ...[...twice, ...chlorides, ...cyanides, ...cyanides.flatMap((n) => near[n.to].filter((c) => c.to !== x))].map((n) => [n.to, { el: "F", hs: 0 }] as const), ...amides.map((n) => [n.to, { el: "C", hs: (m.atoms[n.to].hs ?? 0) + 1 }] as const), ...once.map((n) => [n.to, esters.some((e) => e.o === n.to) ? { el: "C", hs: 2 } : { el: "F", hs: 0 }] as const)]));
  const kept = esters.length ? once.length - esters.length : 0;
  // (an ester that keeps an OH is an acid. A ketone and an oxide are of one class, and which comes first is not settled here)
  const before = oxide ? CLASS.ketone : esters.length && !kept ? CLASS.carboxylicHalide : CLASS.oxoacid;
  const hidden = [...twice, ...once.filter((n) => !esters.some((e) => e.o === n.to))].map((n) => [n.to, { el: "F", hs: 0 }] as const);
  const after = oxide ? CLASS.ketone : once.length ? (esters.length && !kept ? CLASS.carbonicEster : CLASS.oxoacid) : chlorides.length ? CLASS.sulfinylHalide : CLASS.urea;
  // (phosphorus with N, Cl or S on it has no word as a group here: beside a senior class it stays what it is without one. Of boron only
  // the acid's own group is built, P-67.1.4.2)
  const own = el(x) !== "B" || (groups.length === 1 && !esters.length);
  // (an ester of an amide of phosphorus beside one of a carboxylic acid: that acid's is the parent, P-41, and the phosphorus is in a group on its nitrogen)
  const amidic = el(x) === "P" && amides.length > 0 && esters.length > 0 && !kept;
  const group = chlorides.length || cyanides.length || thio.length || (amides.length && !amidic) ? { seen: m, before: after + 1 } : own ? { seen: like(new Map([[x, { el: "Ge", hs: 0 }], ...hidden])), before } : undefined;
  return { ...(unsure ? { unsure: true as const } : {}), word: oxide ? (el(x) === "P" ? PHOSPHANE_OXIDE : ARSANE_OXIDE) : word, esters, kept, on: [{ atom: x, groups: groups.map((n) => n.to) }, ...amides.map(({ to: atom }) => ({ atom, groups: near[atom].filter((n) => n.to !== x).map((n) => n.to) }))], room: amides.length > 2 ? 6 : 0, seen, after, group, ...(amides.length ? { letters: true as const } : {}), ...(thio.length ? { onOxygen: true as const } : {}) };
}

/**
 * An ester of a row P-O-P (P-67.2.5.2): every other -O- there has its hydrogen. One group on an end is said without its place, and so are groups
 * that are all alike and leave no hydrogen; others have the places of their oxygens.
 */
function polyphosphate(m: IdentityInput, near: Near, centres: readonly number[], like: (change: Change) => IdentityInput): AtomParent | null {
  const words = POLYPHOSPHORIC[centres.length];
  const el = (i: number) => m.atoms[i].el;
  if (!words || centres.some((p) => el(p) !== "P" || m.atoms[p].charge || near[p].length !== 4 || near[p].some((n) => el(n.to) !== "O" || m.atoms[n.to].charge) || near[p].filter((n) => n.order === 2).length !== 1)) return null;
  const once = [...new Set(centres.flatMap((p) => near[p].filter((n) => n.order === 1).map((n) => n.to)))];
  const bridges = once.filter((o) => near[o].length === 2 && near[o].every((n) => centres.includes(n.to)));
  const between = (p: number) => near[p].filter((n) => bridges.includes(n.to));
  const end = centres.find((p) => between(p).length === 1);
  if (bridges.length !== centres.length - 1 || end == null || centres.some((p) => between(p).length > 2)) return null;
  const row = [end];
  for (const p of row) for (const o of between(p)) for (const n of near[o.to]) if (!row.includes(n.to)) row.push(n.to);
  const esters = once.filter((o) => !bridges.includes(o)).flatMap((o) => near[o].filter((n) => !centres.includes(n.to)).map((n) => ({ o, r: n.to, at: row.findIndex((p) => near[p].some((x) => x.to === o)) })));
  if (!esters.length || esters.some(({ o, r }) => el(r) !== "C" || joined(near, r, o))) return null;
  const acyl = esters.some(({ r }) => near[r].some((n) => n.order > 1 && el(n.to) !== "C" && !joined(near, n.to, r)));
  const kept = once.length - bridges.length - esters.length;
  const alone = esters.length === 1 && [0, row.length - 1].includes(esters[0].at);
  const on = new Set(esters.map((e) => e.o));
  const hidden = centres.flatMap((p) => near[p].filter((n) => !on.has(n.to) && !bridges.includes(n.to)).map((n) => [n.to, { el: "F", hs: 0 }] as const));
  const as = (by: string) => centres.map((p) => [p, { el: by, hs: 0 }] as const);
  const seen = like(new Map<number, { el: string; hs: number }>([...as("Si"), ...hidden, ...[...on, ...bridges].map((b) => [b, { el: "C", hs: 2 }] as const)]));
  const before = kept ? CLASS.oxoacid : CLASS.carboxylicHalide;
  return { word: words[1], esters, kept, on: [{ atom: end, groups: [] }], room: 0, seen, after: kept ? CLASS.oxoacid : CLASS.carbonicEster, group: { seen: like(new Map<number, { el: string; hs: number }>([...as("Ge"), ...hidden])), before }, ...(alone ? {} : { row: row.length }), ...(acyl ? { unsure: true as const } : {}) };
}

/** A likeness of a part of a structure, and which atom of the whole each of its first ones is. */
export type Alike = IdentityInput & { from: readonly number[] };

/** Two or more acids all alike with every hydrogen, held by one group: a likeness with a sulfonic acid in the place of each, and what the acids are called. */
export interface AlikeAcids { seen: Alike; count: number; word: string; ester: boolean }

/** "Ethane-1,2-diyl bis(dihydrogen phosphate)" (P-65.6.3.3.3.1) and "(ethane-1,2-diyl)bis(phosphonic acid)" (P-67.1.1.2); null where the acids are not so. */
export function alikeAcids(m: IdentityInput): AlikeAcids | null {
  const near = nearOf(m);
  const el = (i: number) => m.atoms[i].el;
  const centres = acidCentres(m, near);
  if (centres.length < 2 || m.axes?.length || m.cumulated?.length || m.arrangements?.length || m.shaped?.length) return null;
  const gone = new Set<number>(), held: number[] = [];
  let kind = "";
  for (const c of centres) {
    const open = near[c].filter((n) => el(n.to) === "O" && near[n.to].length === 1 && !m.atoms[n.to].charge);
    const [rest, ...more] = near[c].filter((n) => !open.includes(n));
    if (!rest || more.length || rest.order !== 1 || m.atoms[c].charge || m.atoms[c].hs) return null;
    const own = `${el(c)} ${open.filter((n) => n.order === 2).length} ${open.filter((n) => n.order === 1).length} ${el(rest.to)}`;
    if (!ALIKE_ACIDS[own] || (kind && kind !== own) || (el(rest.to) === "O" && near[rest.to].some((n) => n.to !== c && el(n.to) !== "C"))) return null;
    kind = own;
    for (const n of open) gone.add(n.to);
    if (el(rest.to) === "O") gone.add(c);
    held.push(el(rest.to) === "O" ? rest.to : c);
  }
  return { seen: withSulfonic(m, (i) => !gone.has(i), held), count: centres.length, word: ALIKE_ACIDS[kind], ester: kind.endsWith("O") };
}

/** The part of a structure that `stays`, its hands and sides kept. */
function part(m: IdentityInput, stays: (i: number) => boolean): { to: (i: number) => number; atoms: IdentityInput["atoms"][number][]; bonds: IdentityInput["bonds"][number][] } {
  const kept = m.atoms.flatMap((_, i) => (stays(i) ? [i] : []));
  const to = (i: number) => (i < 0 ? i : kept.indexOf(i));
  return {
    to,
    atoms: kept.map((i) => { const a = m.atoms[i]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(to) } } : a; }),
    bonds: m.bonds.filter((b) => stays(b.a) && stays(b.b)).map((b) => ({ ...b, a: to(b.a), b: to(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [to(b.stereo.refs[0]), to(b.stereo.refs[1])] as [number, number] } } : {}) })),
  };
}

/** What `stays` of a structure with a sulfonic acid in the place of each atom of `held`: its name says where the group is held, and how often. */
export function withSulfonic(m: IdentityInput, stays: (i: number) => boolean, held: readonly number[]): Alike {
  const { to, atoms, bonds } = part(m, stays);
  for (const h of held) {
    atoms[to(h)] = { el: "S", hs: 0 };
    for (const order of [2, 2, 1]) bonds.push({ a: to(h), b: atoms.push({ el: "O", hs: order === 1 ? 1 : 0 }) - 1, order });
  }
  return { atoms, bonds, from: m.atoms.flatMap((_, i) => (stays(i) ? [i] : [])) };
}

/** Two or more esters with one and the same acid on one group: that acid as its methyl ester. `arms`: each is on a chain of so many CH2 of its own, and those are on `seen`, or on one atom of the element `hub`. */
export interface AlikeEsters { acid: IdentityInput; /** Each one's acid, where they differ. */ acids: IdentityInput[]; count: number; ways: { seen: Alike | null; arms: number; hub?: string }[] }

/** "Ethane-1,2-diyl diacetate" and "1,4-phenylenebis(methylene) diacetate" (P-65.6.3.3.3.1): esters of carboxylic, sulfonic and carbamic acids; null where there is another ester in the compound, or the alcohol is not one. `mixed`: the acids differ (P-65.6.3.3.3.2). */
export function alikeEsters(m: IdentityInput, mixed = false): AlikeEsters | null {
  const near = nearOf(m);
  const el = (i: number) => m.atoms[i].el;
  if (m.axes?.length || m.cumulated?.length || m.arrangements?.length || m.shaped?.length || m.groups?.length) return null;
  const acidic = (i: number) => /^[CS]$/.test(el(i)) && near[i].filter((n) => n.order === 2 && /^[OS]$/.test(el(n.to))).length === (el(i) === "C" ? 1 : 2);
  // (a lactone's oxygen is in a ring, and that ring a parent like any other)
  const links = m.atoms.flatMap((a, o) => {
    if (!/^[OS]$/.test(a.el) || near[o].length !== 2 || near[o].some((n) => n.order !== 1)) return [];
    const acid = near[o].find((n) => acidic(n.to)), group = near[o].find((n) => n !== acid);
    return acid && group && !joined(near, acid.to, o) ? [{ o, x: acid.to, r: group.to }] : [];
  });
  if (links.length < 2 || links.some(({ o, x, r }) => el(o) !== "O" || el(r) !== "C" || acidic(r) || near[x].some((n) => n.order === 2 && el(n.to) !== "O"))) return null;
  const acids = links.map(({ o, x }) => { const all = new Set([x]); for (const i of all) for (const n of near[i]) if (n.to !== o) all.add(n.to); return all; });
  if (acids.some((of) => links.some(({ o }) => of.has(o)))) return null;
  const methyl = (k: number): IdentityInput => {
    const { to, atoms, bonds } = part(m, (i) => acids[k].has(i) || i === links[k].o || i === links[k].r);
    atoms[to(links[k].r)] = { el: "C", hs: 3 };
    return { atoms, bonds };
  };
  const text = identity(methyl(0)).text;
  if (links.some((_, k) => k > 0 && identity(methyl(k)).text !== text) !== mixed) return null;
  const rest = new Set(m.atoms.flatMap((_, i) => (acids.some((of) => of.has(i)) ? [] : [i])));
  const ways: AlikeEsters["ways"] = [{ seen: withSulfonic(m, (i) => rest.has(i), links.map((l) => l.o)), arms: 0 }];
  // (each CH2 from the oxygen on, as far as they go)
  const arms = links.map(({ o, r }) => {
    const row = [o];
    for (let x = r; el(x) === "C" && m.atoms[x].hs === 2 && near[x].length === 2 && !joined(near, x, row[row.length - 1]); x = near[x].find((n) => n.to !== row[row.length - 2])!.to) row.push(x);
    const last = row[row.length - 1];
    return { row, on: near[last].find((n) => n.to !== row[row.length - 2])?.to ?? -1 };
  });
  const long = arms[0].row.length - 1;
  if (long && arms.every((a) => a.row.length === long + 1 && !arms.some((b) => b.row.includes(a.on)))) {
    const gone = new Set(arms.flatMap((a) => a.row.slice(0, -1)));
    const hub = arms.every((a) => a.on === arms[0].on) && near[arms[0].on].length === arms.length && /^[OS]$/.test(el(arms[0].on)) ? el(arms[0].on) : undefined;
    ways.push({ seen: hub ? null : withSulfonic(m, (i) => rest.has(i) && !gone.has(i), arms.map((a) => a.row[long])), arms: long, ...(hub ? { hub } : {}) });
  }
  return { acid: methyl(0), acids: mixed ? links.map((_, k) => methyl(k)) : [], count: links.length, ways };
}

/**
 * The name of an anion by the neutral name of such an acid or its ester, `lost` of the hydrogens gone: the acid's word is its ester's, and the
 * hydrogens left are said before it (P-67.1.3.1). Null where the name is no such acid's, or has fewer.
 */
export function anionOf(name: string, lost: number, times: (n: number) => string): string | null {
  const said = (left: number) => (left > 0 ? `${times(left)}${KEPT_HYDROGEN} ` : "");
  // (the rows of phosphorus first: "diphosphoric acid" ends with the word of the acid of one too)
  for (const [key, [acid, ester]] of [...Object.entries(POLYPHOSPHORIC).map(([n, w]) => [`P ${n} ${Number(n) + 2}`, w] as const), ...Object.entries(ATOM_ACIDS), ...Object.entries(CYANIDIC)]) {
    if (name.endsWith(ester)) {
      for (const n of [1, 2, 3, 4]) {
        const [before, after] = name.split(` ${said(n)}`);
        if (after != null && n >= lost) return `${before} ${said(n - lost)}${after}`;
      }
    }
    const left = Number(key.split(" ")[2]) - lost;
    if (name.endsWith(acid) && left >= 0) return said(left) + name.slice(0, -acid.length) + ester;
  }
  return null;
}

/** Whether `a` comes back to `x` (or to `end`) by another way: the parent would be in a ring. */
function joined(near: readonly (readonly { to: number }[])[], a: number, x: number, end = x): boolean {
  const seen = new Set([a]);
  for (const i of seen) for (const n of near[i]) if (!(i === a && n.to === x)) { if (n.to === end) return true; seen.add(n.to); }
  return false;
}
