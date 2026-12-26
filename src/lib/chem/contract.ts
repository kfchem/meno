/**
 * Which parts of a structure Clean-up writes as their labels
 * (docs/EDITOR-2D.md, "Clean-up"): a named group hanging by one bond, drawn
 * as the chemist would write it rather than atom by atom.
 *
 * - A protecting, activating or leaving group (`role`, ./abbreviations) is
 *   written by its name wherever it does that work - on a heteroatom or a
 *   metal (TBS even on ethanol), or, by an atom of its own that is not
 *   carbon, on a carbon (TMS, Bpin, Ts) - but not where the rest of the
 *   molecule is one atom or none: that is the group's own reagent (TsCl,
 *   Boc2O, B2pin2), and is drawn. On a carbon by a carbon it is something
 *   else - Boc so is a tert-butyl ester, MOM a methoxymethyl - and is
 *   counted with the other groups.
 * - Any other named group of three atoms or more hanging from a heteroatom
 *   or a metal is written by its name where it is under 15% of the
 *   molecule's atoms (`SHARE`): taxol's OAc and OBz, Pd(PPh3)4's phenyls;
 *   not aspirin's acetyl, a quarter of it. Methyl and ethyl are always
 *   drawn.
 * - Where the drawing still hides something, the largest groups left,
 *   alike ones together, are written by name too, as long as that hides
 *   less (`contractionTrials`).
 * - A group written as its formula wherever it hangs - an atom and the
 *   halogens on it (CF3, CCl3, CHF2, SF5) and a nitro group, NO2 - is
 *   written so, but where the rest of the molecule is one atom or none
 *   (CF3I). CO2H, CN, SO2Cl, SO3H and PO3H2 are drawn.
 * - A group the user has just drawn out (`keep`) is left drawn out, and so
 *   is one that holds a bond to stay drawn (`ContractGraph`'s `kept`).
 * - A whole ion - one centre with four or more atoms of one element on it,
 *   nothing else, charged - is written as its formula: PF6-, BF4-, SbF6-,
 *   ClO4-, where Meno reads that formula as the same atoms (`wholeIon`).
 *
 * Asked to write every group by its name (*Labels* *Written by name*,
 * ./cleanUpOptions), every group Meno has a name for - methyl and ethyl
 * too - and every formula is written, the largest first, as long as two
 * atoms of the structure stay drawn (`namedContractions`); asked so with
 * alkyls drawn (*Written by name, alkyls drawn*), the same but an alkyl,
 * vinyl or allyl on a carbon, drawn, and the ring a structure is built
 * on, drawn.
 *
 * A heteroatom that hangs by one bond, all else on it now named, is written
 * with them in one label, as chemists write it: OTBS, NHBoc, PPh3, PPh2 -
 * and, where the atom's symbol run together with the group's name would
 * read as something else (P and t-Bu as Pt, N and iPr as Ni, O and s-Bu as
 * Os), with the group in parentheses, its count outside: P(t-Bu)3, N(iPr)2,
 * drawn at a left end as (t-Bu)3P (IUPAC, Brecher 2008, GR-2.2, GR-2.3.5,
 * GR-2.3.7; `atomWithGroups`).
 */
import { GROUPS, abbreviationStructure, longestUnits, type Abbreviation } from "./abbreviations";
import type { CleanUpOptions } from "./cleanUpOptions";
import type { GroupStructure } from "./ligands";
import { kekuleOrders } from "./kekulize";
import { hydrogenCounts, type Radical, type ValenceBond } from "./perception/hydrogens";
import { readSmiles } from "./smiles";
import type { Layout2D } from "../layout/engine";
import { layoutMetrics } from "../layout/metrics";
import { isMetal, type LayoutInput } from "../layout/perceive";

/** Under this share of a molecule's atoms, a named group on a heteroatom or a metal is written by name. */
export const SHARE = 0.15;

/**
 * A structure as contraction reads it: its atoms - elements, or labels - each with the H it carries that are not drawn, and its bonds, by
 * index. A bond `kept` stays drawn: no label takes in both its atoms.
 */
export type ContractGraph = {
  atoms: { el: string; charge?: number; hs: number }[];
  bonds: ({ a: number; b: number; kept?: true } & ValenceBond)[];
};

/**
 * A structure's atoms and bonds, by index, as contraction reads them: a
 * haptic bond's star joined to each atom of its pi system, so that a ring
 * bound to a metal so is not taken for a group hanging free; and each
 * atom's H not drawn, those given (`hs`) or by the one count
 * (./perception/hydrogens).
 */
export function contractGraph(
  atoms: readonly { el: string; charge?: number; hs?: number; radical?: Radical }[],
  bonds: readonly ({ a1: number; a2: number; endpoints?: readonly number[]; kept?: true } & Partial<ValenceBond>)[],
): ContractGraph {
  const drawn = bonds.map((b) => ({
    a: b.a1,
    b: b.a2,
    order: b.order ?? 1,
    ...(b.dative ? { dative: true } : {}),
    ...(b.coordination ? { coordination: true } : {}),
    ...(b.hydrogen ? { hydrogen: true } : {}),
    ...(b.kept ? { kept: true as const } : {}),
  }));
  const hs = hydrogenCounts(atoms, drawn);
  return {
    atoms: atoms.map((a, i) => ({ el: a.el, charge: a.charge, hs: hs[i] })),
    bonds: drawn.flatMap((d, k) => [d, ...(bonds[k].endpoints ?? []).map((e) => ({ a: d.b, b: e, order: 0 }))]),
  };
}

/** A part to write as a label: these atoms, shown as one labelled `label` where `at` is. */
export type Contraction = { atoms: number[]; at: number; label: string };

type Pattern = {
  group: Abbreviation;
  atoms: { el: string; charge: number; hs: number }[];
  bonds: { a: number; b: number; order: number }[];
  /** The atom it is attached by. */
  root: number;
  aromatic: Set<string>;
};

const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
const ELEMENT = /^[A-Z][a-z]?$/;

/**
 * The bonds of six-membered rings whose bonds alternate single and double
 * - a benzene ring however its Kekulé structure is drawn - by key.
 */
function aromaticBonds(n: number, bonds: readonly { a: number; b: number; order: number }[]): Set<string> {
  const order = new Map(bonds.map((b) => [key(b.a, b.b), b.order]));
  const next: number[][] = Array.from({ length: n }, () => []);
  for (const b of bonds) {
    next[b.a].push(b.b);
    next[b.b].push(b.a);
  }
  const out = new Set<string>();
  const walk = (path: number[]) => {
    const last = path[path.length - 1];
    if (path.length === 6) {
      if (!next[last].includes(path[0])) return;
      const keys = path.map((a, i) => key(a, path[(i + 1) % 6]));
      const orders = keys.map((k) => order.get(k));
      if (orders.every((o, i) => o !== orders[(i + 1) % 6] && (o === 1 || o === 2))) keys.forEach((k) => out.add(k));
      return;
    }
    for (const v of next[last]) if (v > path[0] && !path.includes(v)) walk([...path, v]);
  };
  for (let a = 0; a < n; a++) walk([a]);
  return out;
}

let patterns: Pattern[] | null = null;

/** The dictionary's groups, each as a graph to look for: its atoms after the "*", by index. */
function groupPatterns(): Pattern[] {
  if (patterns) return patterns;
  patterns = [];
  for (const group of GROUPS) {
    const read = readSmiles(group.smiles);
    const star = read.atoms.findIndex((a) => a.el === "*");
    const orders = kekuleOrders(read.atoms, read.bonds);
    const keep = read.atoms.map((_, i) => i).filter((i) => i !== star);
    const at = new Map(keep.map((i, k) => [i, k]));
    const rootBond = read.bonds.find((b) => b.a1 === star || b.a2 === star);
    if (!rootBond) continue;
    const bonds = read.bonds.flatMap((b, i) =>
      b.a1 === star || b.a2 === star ? [] : [{ a: at.get(b.a1)!, b: at.get(b.a2)!, order: orders[i] }],
    );
    patterns.push({
      group,
      atoms: keep.map((i) => ({ el: read.atoms[i].el, charge: read.atoms[i].charge ?? 0, hs: read.hydrogens[i] })),
      bonds,
      root: at.get(rootBond.a1 === star ? rootBond.a2 : rootBond.a1)!,
      aromatic: aromaticBonds(keep.length, bonds),
    });
  }
  return patterns;
}

/** The graph made ready to look in: neighbours, bond orders - aromatic as one - heavy atoms, and the H on each atom, drawn or not. */
function prepared(g: ContractGraph) {
  const n = g.atoms.length;
  const next: number[][] = Array.from({ length: n }, () => []);
  for (const b of g.bonds) {
    next[b.a].push(b.b);
    next[b.b].push(b.a);
  }
  const aromatic = aromaticBonds(n, g.bonds);
  const order = new Map(g.bonds.map((b) => [key(b.a, b.b), aromatic.has(key(b.a, b.b)) ? 0 : b.order]));
  const isH = (a: number) => g.atoms[a].el === "H";
  const heavy = (a: number) => next[a].filter((v) => !isH(v));
  const hydrogens = hydrogensWithDrawn(g);
  return { n, next, order, isH, heavy, hydrogens };
}

type Prepared = ReturnType<typeof prepared>;

/** How many H each atom of `g` has, whatever its element: those drawn on it and those it carries that are not. */
function hydrogensWithDrawn(g: ContractGraph): number[] {
  const hs = g.atoms.map((a) => a.hs);
  for (const b of g.bonds) {
    if (b.hydrogen || b.order === 0) continue;
    if (g.atoms[b.b].el === "H") hs[b.a]++;
    if (g.atoms[b.a].el === "H") hs[b.b]++;
  }
  return hs;
}

/**
 * The atoms beyond `c` from `p` - all of them, H too - or null where the
 * bond is in a ring (they come back round to `p`), or where there are more
 * than `limit` of them.
 */
function beyond(P: Prepared, p: number, c: number, limit = Infinity): number[] | null {
  const seen = new Set([c]);
  const todo = [c];
  while (todo.length) {
    const u = todo.pop()!;
    for (const v of P.next[u]) {
      if (u === c && v === p) continue;
      if (v === p) return null;
      if (!seen.has(v)) {
        seen.add(v);
        if (seen.size > limit) return null;
        todo.push(v);
      }
    }
  }
  return [...seen];
}

/** The atoms of `g` in a ring: the two ends of each bond whose sides meet again beyond it (`beyond`). */
function ringAtoms(g: ContractGraph, P: Prepared): Set<number> {
  const out = new Set<number>();
  for (const b of g.bonds) {
    if (beyond(P, b.a, b.b) != null) continue;
    out.add(b.a);
    out.add(b.b);
  }
  return out;
}

/** Whether the heavy atoms `side`, attached by `c`, are exactly the group `pat`, the H on each as many as the group's. */
function matches(g: ContractGraph, P: Prepared, side: number[], c: number, pat: Pattern): boolean {
  const heavySide = side.filter((a) => !P.isH(a));
  if (heavySide.length !== pat.atoms.length) return false;
  const inSide = new Set(heavySide);
  const patNext: number[][] = pat.atoms.map(() => []);
  for (const b of pat.bonds) {
    patNext[b.a].push(b.b);
    patNext[b.b].push(b.a);
  }
  const patOrder = new Map(pat.bonds.map((b) => [key(b.a, b.b), pat.aromatic.has(key(b.a, b.b)) ? 0 : b.order]));
  const map = new Map<number, number>();
  const used = new Set<number>();
  const fits = (u: number, v: number) => {
    const a = g.atoms[v];
    if (a.el !== pat.atoms[u].el || (a.charge ?? 0) !== pat.atoms[u].charge || P.hydrogens[v] !== pat.atoms[u].hs) return false;
    // as many heavy neighbours as the group's atom has - the root one more, its bond out
    const deg = P.heavy(v).filter((w) => inSide.has(w)).length;
    if (deg !== patNext[u].length || P.heavy(v).length !== deg + (u === pat.root ? 1 : 0)) return false;
    for (const w of patNext[u]) {
      const x = map.get(w);
      if (x != null && P.order.get(key(v, x)) !== patOrder.get(key(u, w))) return false;
    }
    return true;
  };
  const order: number[] = [pat.root];
  for (let i = 0; i < order.length; i++) for (const w of patNext[order[i]]) if (!order.includes(w)) order.push(w);
  const place = (i: number): boolean => {
    if (i === order.length) return true;
    const u = order[i];
    const from = patNext[u].find((w) => map.has(w));
    const candidates = from == null ? [c] : P.heavy(map.get(from)!).filter((v) => inSide.has(v) && !used.has(v));
    for (const v of candidates) {
      if (!fits(u, v)) continue;
      map.set(u, v);
      used.add(v);
      if (place(i + 1)) return true;
      map.delete(u);
      used.delete(v);
    }
    return false;
  };
  return place(0);
}

/** A named group found hanging: from `p`, by `c`, its atoms (H too). */
type Found = { group: Abbreviation; p: number; c: number; atoms: number[]; heavy: number };

/** Every named group hanging by one bond, the largest first. */
function found(g: ContractGraph, P: Prepared): Found[] {
  const pats = groupPatterns();
  const sizes = new Set(pats.map((p) => p.atoms.length));
  // (a group's H counted too, the largest with all of its drawn)
  const limit = 3 * Math.max(...sizes);
  const out: Found[] = [];
  for (const b of g.bonds) {
    // (a group hangs by a single bond)
    if (b.order !== 1) continue;
    for (const [p, c] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      if (P.isH(c) || P.isH(p) || !ELEMENT.test(g.atoms[c].el)) continue;
      const side = beyond(P, p, c, limit);
      if (!side) continue;
      const heavy = side.filter((a) => !P.isH(a)).length;
      if (!sizes.has(heavy) || side.some((a) => !ELEMENT.test(g.atoms[a].el) || isMetal(g.atoms[a].el))) continue;
      const pat = pats.find((q) => q.atoms.length === heavy && matches(g, P, side, c, q));
      if (pat) out.push({ group: pat.group, p, c, atoms: side, heavy });
    }
  }
  return out.sort((x, y) => y.heavy - x.heavy);
}

const HALOGENS = ["F", "Cl", "Br", "I"];

/**
 * The groups written as their formulas wherever they hang (by one single
 * bond): an atom and the halogens on it, two or more - CF3, CCl3, CHF2,
 * SF5 - and a nitro group, NO2. (Not one whose atoms beyond the first
 * carry H, nor a carbonyl's or a sulfonyl's: CO2H, CN, SO2Cl, SO3H and
 * PO3H2 are drawn.) Each with its formula, where Meno reads that formula
 * as the same atoms.
 */
function formulas(g: ContractGraph, P: Prepared): Found[] {
  const out: Found[] = [];
  const terminal = (t: number, c: number) => P.heavy(t).length === 1 && P.heavy(t)[0] === c && !P.next[t].some(P.isH);
  for (const b of g.bonds) {
    if (b.order !== 1) continue;
    for (const [p, c] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      const el = g.atoms[c].el;
      if (P.isH(p) || P.isH(c) || !ELEMENT.test(el) || isMetal(el) || !ELEMENT.test(g.atoms[p].el)) continue;
      const ends = P.heavy(c).filter((t) => t !== p);
      if (ends.length < 2 || !ends.every((t) => terminal(t, c))) continue;
      const els = ends.map((t) => g.atoms[t].el);
      let label: string | null = null;
      if (els.every((x) => HALOGENS.includes(x)) && !(g.atoms[c].charge ?? 0)) {
        // its H, drawn or not, after it (CHCl2 with its H drawn is CHCl2); then the halogens, the most first
        const hs = P.hydrogens[c];
        const counts = HALOGENS.map((x) => [x, els.filter((y) => y === x).length] as const)
          .filter(([, n]) => n > 0)
          .sort((u, v) => v[1] - u[1]);
        label = `${el}${hs ? `H${hs > 1 ? hs : ""}` : ""}${counts.map(([x, n]) => `${x}${n > 1 ? n : ""}`).join("")}`;
      } else if (el === "N" && els.length === 2 && els.every((x) => x === "O")) {
        label = "NO2";
      }
      if (!label) continue;
      const atoms = beyond(P, p, c);
      if (!atoms) continue;
      // (read as the same atoms, each with the same H: N(OH)2 is no NO2)
      const read = abbreviationStructure(label);
      if (!read || read.attach.length !== 1 || shapeOfStructure(read, bondOut(g, c, p)) !== shapeOf(g, atoms)) continue;
      out.push({ group: { label, smiles: "", name: label }, p, c, atoms, heavy: 1 + ends.length });
    }
  }
  return out;
}

/** How many atoms a structure's atoms stand for: a label its group's heavy atoms. */
function weightOf(el: string): number {
  if (el === "H" || el === "*") return 0;
  if (ELEMENT.test(el)) return 1;
  return abbreviationStructure(el)?.atoms.filter((a) => a.el !== "H" && a.el !== "*").length ?? 1;
}

/** Whether these atoms hold both atoms of a bond of `g` that is to stay drawn (`ContractGraph`): in no label then. */
function holdsKept(g: ContractGraph, atoms: readonly number[]): boolean {
  return g.bonds.some((b) => b.kept && atoms.includes(b.a) && atoms.includes(b.b));
}

/** Whether `f` is a protecting, activating or leaving group doing its work: on a heteroatom or a metal, or by an atom not carbon. */
function doingItsWork(g: ContractGraph, f: Found): boolean {
  return f.group.role === "protecting" && (g.atoms[f.p].el !== "C" || g.atoms[f.c].el !== "C");
}

/**
 * What of `g` Clean-up writes as labels, by the rules above: the groups
 * `keep` holds none of (the user's last drawing out), and, after them,
 * `extra` - found by `crowdedContractions` where the drawing hid something.
 */
export function contractions(g: ContractGraph, keep: ReadonlySet<number> = new Set(), extra: readonly Found[] = []): Contraction[] {
  const P = prepared(g);
  const total = g.atoms.reduce((s, a) => s + weightOf(a.el), 0);
  const taken = new Set<number>();
  const chosen: Found[] = [];
  const free = (f: Found) => f.atoms.every((a) => !taken.has(a) && !keep.has(a)) && !taken.has(f.p) && !holdsKept(g, f.atoms);
  const take = (f: Found) => {
    chosen.push(f);
    f.atoms.forEach((a) => taken.add(a));
  };
  const all = found(g, P);
  // protecting groups, where something besides them is drawn
  const roles: Found[] = [];
  const inRoles = new Set<number>();
  const working = (f: Found) => doingItsWork(g, f);
  for (const f of all) {
    if (!working(f) || !free(f) || f.atoms.some((a) => inRoles.has(a))) continue;
    roles.push(f);
    f.atoms.forEach((a) => inRoles.add(a));
  }
  const rest = total - roles.reduce((s, f) => s + f.heavy, 0);
  if (rest > 1) roles.forEach(take);
  // groups written as their formulas, where something besides them is
  // drawn - two atoms or more, a label counting as one (CF3I and the
  // Ruppert-Prakash reagent's CF3 on its TMS are drawn)
  let drawn = g.atoms.filter((_, i) => !P.isH(i) && !taken.has(i)).length + chosen.length;
  for (const f of formulas(g, P)) {
    if (!free(f) || drawn - f.heavy < 2) continue;
    take(f);
    drawn -= f.heavy - 1;
  }
  // other named groups, small beside the molecule, on a heteroatom or a metal
  for (const f of all) {
    if (working(f) || f.heavy < 3 || !free(f)) continue;
    const on = g.atoms[f.p].el;
    if (!ELEMENT.test(on) || on === "C" || on === "H") continue;
    if (f.heavy / total < SHARE) take(f);
  }
  for (const f of extra) if (free(f)) take(f);
  return merged(g, P, chosen, keep);
}

/**
 * What of `g` to try writing as labels, in turn: what the rules choose
 * (`contractions`), and then, while the layout drawn with the last still
 * hides something (`hiddenIn`, sent back by the caller), that and the
 * largest groups left besides - alike ones together - for as long as each
 * try hides less than the one before. The caller keeps the try that hid
 * least.
 */
export function* contractionTrials(
  g: ContractGraph,
  keep: ReadonlySet<number> = new Set(),
): Generator<Contraction[], void, number> {
  let extra: Found[] = [];
  let chosen = contractions(g, keep);
  let hidden = yield chosen;
  while (hidden > 0) {
    const more = crowdedContractions(g, keep, chosen);
    if (!more.length) return;
    extra = [...extra, ...more];
    const next = contractions(g, keep, extra);
    const size = (cs: Contraction[]) => cs.reduce((t, c) => t + c.atoms.length, 0);
    if (size(next) <= size(chosen)) return;
    const now = yield next;
    if (now >= hidden) return;
    chosen = next;
    hidden = now;
  }
}

/**
 * What of `g` to try writing as labels, in turn, as *Labels* asks (./cleanUpOptions): "kept", nothing - the labels already there stay
 * as they are, and no other is written; a whole ion, as its formula (`wholeIon`), under every other; "byName", every group by its name
 * (`namedContractions`, of two alike in size the one written already, `written`), one try - "byNameAlkylsDrawn" the same, an alkyl on a
 * carbon drawn; "auto" and "drawnOut", what the rules write and then more while something is hidden
 * (`contractionTrials`) - "drawnOut" draws them out again where they stand, after.
 */
export function* labelTrials(
  g: ContractGraph,
  keep: ReadonlySet<number>,
  labels: CleanUpOptions["labels"],
  written: ReadonlySet<number> = new Set(),
): Generator<Contraction[], void, number> {
  if (labels === "kept") {
    yield [];
    return;
  }
  const ion = wholeIon(g, keep);
  if (ion) {
    yield [ion];
    return;
  }
  if (labels === "byName" || labels === "byNameAlkylsDrawn") {
    yield namedContractions(g, keep, written, labels === "byNameAlkylsDrawn");
    return;
  }
  yield* contractionTrials(g, keep);
}

/**
 * `g` as one label, where it is a whole ion: one centre, four or more atoms of one other element on it and on nothing else, and a
 * charge of one in all - written as its formula, the centre, the element and its count, the sign last (PF6-, BF4-, SbF6-, AlCl4-,
 * ClO4-), where Meno reads that label as the same atoms, charges and bonds. None where `keep` holds any of its atoms, or where
 * the formula is not read so (NH4+: Meno has no group for it, and draws it; four O double-bonded to a Cl-: not perchlorate).
 */
export function wholeIon(g: ContractGraph, keep: ReadonlySet<number> = new Set()): Contraction | null {
  const n = g.atoms.length;
  if (n < 5 || g.atoms.some((_, i) => keep.has(i)) || g.bonds.some((b) => b.kept)) return null;
  const charge = g.atoms.reduce((t, a) => t + (a.charge ?? 0), 0);
  if (Math.abs(charge) !== 1) return null;
  const bonds = g.bonds.filter((b) => b.order > 0);
  if (bonds.length !== n - 1) return null;
  const degree = g.atoms.map(() => 0);
  for (const b of bonds) {
    degree[b.a]++;
    degree[b.b]++;
  }
  const centre = degree.findIndex((d) => d === n - 1);
  if (centre < 0) return null;
  const ligands = g.atoms.flatMap((a, i) => (i === centre ? [] : [a.el]));
  const el = g.atoms[centre].el;
  const lig = ligands[0];
  if (!ELEMENT.test(el) || !ELEMENT.test(lig) || lig === el || ligands.some((x) => x !== lig)) return null;
  const label = `${el}${lig}${n - 1}${charge > 0 ? "+" : "-"}`;
  const read = abbreviationStructure(label);
  if (!read || read.attach.length) return null;
  // (the same atoms, charges, H and bonds: the centre's element, charge and H, and each atom on it with its own and its bond's order)
  const said = (x: ContractGraph) => {
    const hs = hydrogensWithDrawn(x);
    const heavy = x.atoms.flatMap((a, i) => (a.el === "H" ? [] : [i]));
    const middle = heavy.find((i) => x.atoms[i].el === el);
    const one = (i: number) => `${x.atoms[i].el}${x.atoms[i].charge ?? 0}H${hs[i]}`;
    const on = x.bonds.flatMap((b) => (b.order > 0 && (b.a === middle || b.b === middle) ? [`${one(b.a === middle ? b.b : b.a)}:${b.order}`] : []));
    return middle == null ? "" : `${heavy.length} ${one(middle)} ${on.sort().join(" ")}`;
  };
  if (said(contractGraph(read.atoms, read.bonds)) !== said(g)) return null;
  return { atoms: g.atoms.map((_, i) => i), at: centre, label };
}

/**
 * Every group of `g` that has a name, written by it - each group the dictionary names, methyl and ethyl too, and each written as its
 * formula (CF3, NO2) - the largest first, a group inside a larger one going with it, as long as two atoms of the structure stay drawn
 * beside the labels: none where that would leave the structure one atom and its labels (toluene's phenyl; its methyl is written).
 * None that `keep` holds. A heteroatom with its groups written in one label, as the rules write them (`merged`) - or, where that
 * label would leave one atom drawn, the heteroatom drawn and the group beside it (tert-butyl methyl ether: t-Bu, O, CH3). Of two
 * groups alike in size, the one whose atoms are all `written` - a label already on the drawing - first: phenylcyclohexane with its
 * phenyl written keeps it so, and draws the cyclohexyl.
 *
 * `alkylsDrawn` (*Written by name, alkyls drawn*): a chain of carbons alone, in no ring, on a carbon - methyl, ethyl, isopropyl,
 * tert-butyl, and vinyl and allyl too - is drawn, a terminal bond read as a methyl (IUPAC, Brecher 2008, GR-1.4): toluene, styrene and
 * allylbenzene are drawn, and anisole's methyl is written, OMe. And a group holding a ring - Ph, Cy, Bz - is written only where the
 * structure is built on a ring besides, one in no group that has a name: the ring it is built on stays drawn - anisole's and
 * trifluorotoluene's phenyl are drawn, their OMe and CF3 written; cyclohexylbenzene is drawn, each ring a group of the other's;
 * 4-cyclohexylpiperidine is built on its piperidine, and its Cy written - but for a protecting group doing its work, written whatever
 * it holds (OTs on ethanol).
 *
 * `staysDrawn`: how many atoms are to stay drawn beside the labels, where not two - a complex's metal alone, its four PPh3 written.
 */
export function namedContractions(
  g: ContractGraph,
  keep: ReadonlySet<number> = new Set(),
  written: ReadonlySet<number> = new Set(),
  alkylsDrawn = false,
  staysDrawn = 2,
): Contraction[] {
  const P = prepared(g);
  const was = (f: Found) => (f.atoms.every((a) => P.isH(a) || written.has(a)) ? 1 : 0);
  const named = found(g, P);
  const rings = alkylsDrawn ? ringAtoms(g, P) : new Set<number>();
  const holdsRing = (f: Found) => f.atoms.some((a) => rings.has(a));
  const chain = (f: Found) => f.atoms.every((a) => P.isH(a) || (g.atoms[a].el === "C" && !rings.has(a)));
  // (built on a ring: one with an atom in no group that has a name)
  const builtOnRing = [...rings].some((r) => !named.some((f) => f.atoms.includes(r)));
  const writes = (f: Found) => !alkylsDrawn || (!(g.atoms[f.p].el === "C" && chain(f)) && (!holdsRing(f) || doingItsWork(g, f) || builtOnRing));
  const all = [...named, ...formulas(g, P)].filter(writes).sort((x, y) => y.heavy - x.heavy || was(y) - was(x));
  const heavy = g.atoms.flatMap((_, i) => (P.isH(i) ? [] : [i]));
  // (the atoms left drawn, not in any label: two or more)
  const left = (cs: readonly Contraction[]) => {
    const inLabel = new Set(cs.flatMap((c) => c.atoms));
    return heavy.filter((i) => !inLabel.has(i)).length;
  };
  let chosen: Found[] = [];
  // (the atoms a group is written on that stay drawn, not written in one label with it: where that one label would leave one atom)
  const apart = new Set(keep);
  for (const f of all) {
    const taken = new Set(chosen.flatMap((c) => c.atoms));
    if (taken.has(f.p) || f.atoms.some((a) => taken.has(a) || keep.has(a)) || holdsKept(g, f.atoms)) continue;
    const next = [...chosen, f];
    if (left(merged(g, P, next, apart)) >= staysDrawn) chosen = next;
    else if (left(merged(g, P, next, new Set([...apart, f.p]))) >= staysDrawn) {
      chosen = next;
      apart.add(f.p);
    }
  }
  return merged(g, P, chosen, apart);
}

/**
 * The groups Clean-up would write by name next where the drawing still hides
 * something: the largest of those left, alike ones together - each found
 * group hanging by one bond, of three atoms or more, not one `keep` holds.
 */
function crowdedContractions(g: ContractGraph, keep: ReadonlySet<number>, already: readonly Contraction[]): Found[] {
  const P = prepared(g);
  const taken = new Set(already.flatMap((c) => c.atoms));
  const left = found(g, P).filter(
    (f) => f.heavy >= 3 && f.atoms.every((a) => !taken.has(a) && !keep.has(a)) && !taken.has(f.p) && !holdsKept(g, f.atoms),
  );
  if (!left.length) return [];
  const label = left[0].group.label;
  return left.filter((f) => f.group.label === label);
}

/**
 * The groups chosen, as contractions: each on its own, or - where they are
 * all on one heteroatom that hangs by one bond and is in no ring - that
 * atom and they in one label, where Meno reads that label as the same atoms
 * (OTBS, NHBoc, PPh3, PCy2) and `keep` does not hold the atom nor an H drawn
 * on it (a D). The H the label takes away are the H it says: an atom's drawn
 * H, an aluminium's as a silicon's, are written in it (AlHiBu), or the atom
 * stays drawn; so does one whose H is bonded to another atom besides.
 */
function merged(g: ContractGraph, P: Prepared, chosen: Found[], keep: ReadonlySet<number>): Contraction[] {
  const byParent = new Map<number, Found[]>();
  for (const f of chosen) byParent.set(f.p, [...(byParent.get(f.p) ?? []), f]);
  const out: Contraction[] = [];
  for (const [p, fs] of byParent) {
    const atom = g.atoms[p];
    const others = P.heavy(p).filter((v) => !fs.some((f) => f.c === v));
    const labels = new Set(fs.map((f) => f.group.label));
    const inRing = others.length === 1 && beyond(P, others[0], p) == null;
    const own = ELEMENT.test(atom.el) && atom.el !== "C" && !isMetal(atom.el) && !(atom.charge ?? 0);
    const drawnH = P.next[p].filter((v) => P.isH(v));
    const ownH = drawnH.every((h) => !keep.has(h) && P.next[h].length === 1);
    if (own && ownH && !keep.has(p) && others.length === 1 && labels.size === 1 && !inRing) {
      const atoms = [p, ...drawnH, ...fs.flatMap((f) => f.atoms)];
      const label = holdsKept(g, atoms) ? null : atomWithGroups(atom.el, P.hydrogens[p], fs[0].group.label, fs.length, shapeOf(g, atoms), bondOut(g, p, others[0]));
      if (label) {
        out.push({ atoms, at: p, label });
        continue;
      }
    }
    for (const f of fs) out.push({ atoms: f.atoms, at: f.c, label: f.group.label });
  }
  return out;
}

/**
 * The label of an atom with `hs` H and `count` of the group `name` on it,
 * as Clean-up writes it - or null where Meno would not read it back as
 * `replaced` (`shapeOf`, the atoms it stands for). Written run together - PPh3,
 * NHBoc, PiPr3 - where it reads, unit by unit, as the atom, its H and the
 * groups (`longestUnits`, the split by letters alone, by the element
 * table); otherwise with the group in parentheses, its count outside -
 * P(t-Bu)3, not Pt-Bu3; N(iPr)2, not NiPr2; O(s-Bu), not Os-Bu; NH(Su), not
 * NHSu - as IUPAC sets a branch apart (Brecher 2008, GR-2.3.5), no label
 * reading as an element's symbol (GR-2.2), the group furthest from the
 * bond (GR-2.3.7). Drawn at a left end, the units turned round: (t-Bu)3P.
 * `out`, the bond it hangs by (`bondOut`).
 */
export function atomWithGroups(el: string, hs: number, name: string, count: number, replaced: string, out: BondOut = SINGLE): string | null {
  const head = `${el}${hs ? `H${hs > 1 ? hs : ""}` : ""}`;
  const times = count > 1 ? String(count) : "";
  for (const label of [`${head}${name}${times}`, `${head}(${name})${times}`]) {
    const units = longestUnits(label);
    const meant = [...longestUnits(head), ...longestUnits(label.slice(head.length))];
    if (units.length !== meant.length || units.some((u, i) => u !== meant[i])) continue;
    const read = abbreviationStructure(label);
    if (read && shapeOfStructure(read, out) === replaced) return label;
  }
  return null;
}

/** The bond a part hangs by, as the H of the atom it is attached by are counted: the element it goes to, the bond, and whether that atom is the bond's first. */
type BondOut = { to: string; bond: ValenceBond; first: boolean };

/** A single bond to a carbon. */
const SINGLE: BondOut = { to: "C", bond: { order: 1 }, first: true };

/** The bond of `g` from its atom `a` to `to` (`BondOut`). */
function bondOut(g: ContractGraph, a: number, to: number): BondOut {
  const bond = g.bonds.find((b) => key(b.a, b.b) === key(a, to))!;
  return { to: g.atoms[to].el, bond, first: bond.a === a };
}

/**
 * The heavy atoms, each with how many H it has, and the bonds between them,
 * as one text alike for alike structures however numbered: each atom's
 * element and H, and then, round by round, its neighbours' - what a label
 * must be read back as. The H of every element, so that no label is
 * written that loses or adds one.
 */
function shape(els: readonly string[], bonds: readonly (readonly [number, number])[]): string {
  const next: number[][] = els.map(() => []);
  for (const [a, b] of bonds) {
    next[a].push(b);
    next[b].push(a);
  }
  let names = [...els];
  for (let round = 0; round < 4; round++) names = names.map((n, i) => `${n}(${next[i].map((j) => names[j]).sort().join(",")})`);
  return [...names].sort().join(" ");
}

/** The shape (`shape`) of `atoms` of `g`, the H on each counted, drawn or not. */
export function shapeOf(g: ContractGraph, atoms: readonly number[]): string {
  const hs = hydrogensWithDrawn(g);
  const heavy = atoms.filter((a) => g.atoms[a].el !== "H");
  const at = new Map(heavy.map((a, i) => [a, i]));
  const bonds = g.bonds.flatMap((b) => (at.has(b.a) && at.has(b.b) && b.order > 0 ? [[at.get(b.a)!, at.get(b.b)!] as const] : []));
  return shape(heavy.map((a) => `${g.atoms[a].el}${hs[a]}`), bonds);
}

/**
 * The shape (`shape`) of a label's structure, its stars left out, the H on each atom counted as the drawing's are once the label is
 * drawn out on the bond it hangs by (`out`): by the atom it is attached by, or its first (document `expandAbbreviation`).
 */
export function shapeOfStructure(s: GroupStructure, out: BondOut = SINGLE): string {
  const [head, end] = [s.attach[0] ?? 0, s.atoms.length];
  const hs = hydrogensWithDrawn(
    contractGraph(
      [...s.atoms.map(({ el, charge, hs }) => ({ el, charge, hs })), { el: out.to }],
      [...s.bonds, { ...out.bond, ...(out.first ? { a1: head, a2: end } : { a1: end, a2: head }) }],
    ),
  );
  const heavy = s.atoms.flatMap((a, i) => (a.el !== "H" && a.el !== "*" ? [i] : []));
  const at = new Map(heavy.map((a, i) => [a, i]));
  const bonds = s.bonds.flatMap((b) => (at.has(b.a1) && at.has(b.a2) ? [[at.get(b.a1)!, at.get(b.a2)!] as const] : []));
  return shape(heavy.map((a) => `${s.atoms[a].el}${hs[a]}`), bonds);
}

/**
 * How much a layout hides: atoms on each other, and atoms lying on bonds
 * they are not part of (../layout/metrics) - what writing more groups by
 * name is for.
 */
export function hiddenIn(input: LayoutInput, laid: Layout2D): number {
  const m = layoutMetrics({
    x: laid.x,
    y: laid.y,
    edges: input.bonds.map((b) => [b.a, b.b] as const),
    orders: input.bonds.map((b) => b.order),
    // (a star at a pi system's centre is drawn as nothing)
    labelled: input.atoms.map((a) => (a.el !== "C" && a.el !== "*") || !!a.charge),
    elements: input.atoms.map((a) => a.el),
    hydrogens: input.atoms.map((a) => a.hs ?? 0),
    perspective: laid.solid,
    depth: laid.depth,
  });
  return m.overlaps + m.clashes;
}
