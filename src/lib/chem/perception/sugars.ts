/**
 * What a sugar is, once (docs/LAYOUT-2D.md, *Sugars and nucleosides*): its units, the chains they make, each chain's reducing end and
 * whether it is free. Asked through `Facts.sugars`, worked out on its first asking from the facts' rings; the definition knows no names.
 *
 * A **sugar unit** is a ring of the smallest set for which all five hold:
 * (a) five or six atoms, exactly one of them an O, the rest carbons;
 * (b) every bond at its atoms single - a glycal, a lactone, a ring ketone are none;
 * (c) it stands alone: no ring shares an atom with it and nothing leads from one of its atoms back to another outside it (a spiroketal,
 *     a fused pyran, an anhydro sugar are none) - every atom of it in no other ring of the smallest set;
 * (d) its anomeric carbon C1 can be named: of the two ring carbons beside the ring O exactly one carries an O, an N or an S outside the
 *     ring; where neither does, the one whose carbon outside the ring carries more carbon, the other's being a one-carbon group or none
 *     (a C-glycoside); where that names none or both, or both carry an O, an N or an S, the ring is no unit;
 * (e) at least two of its carbons carry an O or an N outside the ring (C1's counted).
 * A unit's atoms are numbered from C1 away from the ring O, the ring O last; C5 is the ring carbon beside the ring O that is not C1 (in a
 * five-ring the same carbon by its place).
 *
 * A **sugar chain** is units joined from a C1 through one O, N or S to a carbon of another unit or of that unit's one-carbon group,
 * branches too; a unit joined to none is a chain of one. Its **reducing end** is the unit whose C1 is joined to no unit of the chain
 * (two units joined C1 to C1: the aldose's, its C1 bound to one carbon). Its **aglycone** is what that C1 is bound to outside the chain,
 * where that holds a ring; a chain with none is **free**.
 */
import type { ChemGraph } from "./graph";
import type { Facts } from "./facts";
import { canonicalRanks } from "./symmetry";

/** A sugar unit: its ring's index in the smallest set, its atoms from C1 round away from the ring O (the ring O last), C1, C5 and the ring O. */
export type SugarUnit = { ring: number; atoms: readonly number[]; c1: number; c5: number; o: number };

/** A link of a chain: the unit whose C1 it leaves (`from`), the O, N or S it runs through, the unit it reaches and the carbon of it it is bound to. */
export type SugarLink = { from: number; via: number; to: number; at: number };

/**
 * A sugar chain: its units by their index in `Sugars.units`, the reducing end first; its links; the atoms its reducing end's C1 is bound
 * to outside the chain where they hold a ring (the aglycone's atom), none for a free chain.
 */
export type SugarChain = { units: readonly number[]; reducing: number; links: readonly SugarLink[]; aglycone: readonly number[]; free: boolean };

export type Sugars = { units: readonly SugarUnit[]; chains: readonly SugarChain[]; unitAt: ReadonlyMap<number, number> };

const HETERO = new Set(["O", "N", "S"]);

/** The sugar units and chains of a graph, from its facts. */
export function sugarsOf(g: ChemGraph, f: Facts): Sugars {
  const units: SugarUnit[] = [];
  f.rings.forEach((r, i) => {
    const u = unitOf(g, f, r, i);
    if (u) units.push(u);
  });
  const unitAt = new Map<number, number>();
  units.forEach((u, k) => u.atoms.forEach((a) => unitAt.set(a, k)));
  if (!units.length) return { units, chains: [], unitAt };
  const el = (a: number) => g.atoms[a]?.el;
  // (one-carbon groups of each unit: a carbon off one of its ring carbons that carries no other carbon - a CH2OH, a CH3, a COOH)
  const oneCarbonOf = new Map<number, number>();
  units.forEach((u, k) =>
    u.atoms.forEach((a) => {
      for (const b of f.around[a]) if (!unitAt.has(b) && el(b) === "C" && !f.around[b].some((c) => c !== a && el(c) === "C")) oneCarbonOf.set(b, k);
    }),
  );
  const links: SugarLink[] = [];
  units.forEach((u, k) => {
    for (const x of f.around[u.c1]) {
      if (unitAt.has(x) || !HETERO.has(el(x)!)) continue;
      for (const y of f.around[x]) {
        if (y === u.c1 || el(y) !== "C") continue;
        const to = unitAt.get(y) ?? oneCarbonOf.get(y);
        if (to != null && to !== k) links.push({ from: k, via: x, to, at: y });
      }
    }
  });
  // (the chains: units joined by a link either way)
  const chainOf = new Array<number>(units.length).fill(-1);
  const chains: SugarChain[] = [];
  for (let s = 0; s < units.length; s++) {
    if (chainOf[s] >= 0) continue;
    const members = [s];
    chainOf[s] = chains.length;
    for (let h = 0; h < members.length; h++) {
      for (const l of links) {
        const other = l.from === members[h] ? l.to : l.to === members[h] ? l.from : -1;
        if (other >= 0 && chainOf[other] < 0) {
          chainOf[other] = chains.length;
          members.push(other);
        }
      }
    }
    const own = links.filter((l) => chainOf[l.from] === chains.length);
    const reducing = reducingEnd(g, f, units, members, own);
    const aglycone = aglyconeOf(f, units, members, reducing, unitAt);
    const order = [reducing, ...members.filter((m) => m !== reducing).sort((p, q) => p - q)];
    chains.push({ units: order, reducing, links: own, aglycone, free: !aglycone.length });
  }
  return { units, chains, unitAt };
}

/**
 * A ring drawn as a sugar's ring: its atoms in order round it (a unit's from C1, so `atoms[1]` is C2), its ring O, its acetal carbons (the
 * ring O's ring neighbours that carry an O or an N outside the ring: a unit's C1 alone), and whether it is a sugar unit.
 */
export type RingDrawnAsSugar = { atoms: readonly number[]; o: number; acetal: readonly number[]; unit: boolean };

/**
 * The rings a drawing convention is for - the ring O at the back, the acetal carbon to the right, the carbons numbered clockwise from it -
 * as chemists draw a saturated oxygen ring oxygenated on its carbons, a sugar's or not. The convention's scope, not a statement that such a
 * ring is a sugar: every sugar unit, and every other ring of the smallest set of five or six atoms, exactly one of them an O and the rest
 * carbons, every bond at its atoms single (in the ring and out of it), two or more of its carbons carrying an O outside the ring - a
 * spiroketal's ring, a polyether's.
 */
export function ringsDrawnAsSugars(g: ChemGraph, f: Facts): RingDrawnAsSugar[] {
  const el = (a: number) => g.atoms[a]?.el;
  const { units } = f.sugars;
  const out: RingDrawnAsSugar[] = units.map((u) => ({ atoms: u.atoms, o: u.o, acetal: [u.c1], unit: true }));
  const unitRings = new Set(units.map((u) => u.ring));
  f.rings.forEach((r, i) => {
    if (unitRings.has(i) || (r.length !== 5 && r.length !== 6)) return;
    const os = r.filter((a) => el(a) === "O");
    if (os.length !== 1 || r.some((a) => el(a) !== "C" && el(a) !== "O")) return;
    if (r.some((a) => f.bondsAt[a].some((b) => g.bonds[b].order !== 1))) return;
    const inRing = new Set(r);
    const outside = (a: number) => f.around[a].filter((b) => !inRing.has(b));
    if (r.filter((a) => el(a) === "C" && outside(a).some((b) => el(b) === "O")).length < 2) return;
    const o = os[0];
    const acetal = f.around[o].filter((c) => inRing.has(c) && outside(c).some((b) => el(b) === "O" || el(b) === "N"));
    out.push({ atoms: r, o, acetal, unit: false });
  });
  return out;
}

/**
 * A nucleoside's furanose: its ring's atoms from C1' round away from the ring O, the ring O last; C1', bound to the base's N (`base`);
 * C4', the ring O's other ring neighbour; C5', the one carbon bound to C4' outside the ring (-1 where it has none, or two); and where
 * C5' carries an atom on no ring bound to a P - a nucleotide's O5' and its phosphate - that atom (`o5`) and that P (`p`), else -1 for
 * both.
 */
export type Nucleoside = { atoms: readonly number[]; o: number; c1: number; c4: number; c5: number; base: number; o5: number; p: number };

/**
 * The nucleosides of a graph (docs/LAYOUT-2D.md, *Sugars and nucleosides*): each ring drawn as a sugar's (`ringsDrawnAsSugars`) of five
 * atoms with an acetal carbon, C1', bound outside the ring to an N in another ring, one that shares no atom with it - the base's N, the
 * N-glycoside a nucleoside is: adenosine's, a nucleotide's, NAD+'s two, cyclic AMP's (its ring fused to its cyclic phosphate's), an
 * anhydronucleoside's (its base's N in a ring fused to the furanose as well). A free sugar's ring, an O-glycoside's, a C-glycoside's
 * (pseudouridine's), a pyranose's, a sugar's ring with an N only in a ring fused to it are none. In the order of `drawn`, the rings
 * drawn as a sugar's where already asked.
 */
export function nucleosidesOf(g: ChemGraph, f: Facts, drawn: readonly RingDrawnAsSugar[] = ringsDrawnAsSugars(g, f)): Nucleoside[] {
  const el = (a: number) => g.atoms[a]?.el;
  const out: Nucleoside[] = [];
  for (const ring of drawn) {
    if (ring.atoms.length !== 5) continue;
    const inRing = new Set(ring.atoms);
    // (the base's N: in a ring that shares no atom with the furanose)
    const baseOf = (c: number) => f.around[c].find((b) => !inRing.has(b) && el(b) === "N" && f.ringsAt[b].some((r) => f.rings[r].every((a) => !inRing.has(a))));
    const c1 = ring.acetal.find((c) => baseOf(c) != null);
    if (c1 == null) continue;
    const base = baseOf(c1)!;
    const k = ring.atoms.indexOf(c1);
    const step = ring.atoms[(k + 1) % 5] === ring.o ? -1 : 1;
    const atoms = ring.atoms.map((_, j) => ring.atoms[(k + step * j + 10) % 5]);
    const c4 = atoms[3];
    const outside = f.around[c4].filter((b) => !inRing.has(b) && el(b) === "C");
    const c5 = outside.length === 1 ? outside[0] : -1;
    // (the phosphate on C5': the atom on it in no ring - its O5' - that carries a P)
    const o5 = c5 < 0 ? -1 : (f.around[c5].find((b) => !f.ringsAt[b].length && f.around[b].some((q) => el(q) === "P")) ?? -1);
    const p = o5 < 0 ? -1 : f.around[o5].find((q) => el(q) === "P")!;
    out.push({ atoms, o: ring.o, c1, c4, c5, base, o5, p });
  }
  return out;
}

/**
 * Two nucleosides joined 5' to 5' through their phosphates, one atom between their two P - a dinucleotide's diphosphate: NAD+'s,
 * NADP+'s; two on one P are not. Each pair by the nucleosides' places in `nucleosides`, and the atom between their P.
 */
export type Dinucleotide = { one: number; other: number; bridge: number };

/** The dinucleotides among a graph's nucleosides (`Dinucleotide`). */
export function dinucleotidesOf(f: Facts, nucleosides: readonly Nucleoside[]): Dinucleotide[] {
  const out: Dinucleotide[] = [];
  for (let i = 0; i < nucleosides.length; i++) {
    for (let j = i + 1; j < nucleosides.length; j++) {
      const [s, t] = [nucleosides[i], nucleosides[j]];
      if (s.p < 0 || t.p < 0 || s.p === t.p) continue;
      const bridge = f.around[s.p].find((o) => f.around[o].includes(t.p));
      if (bridge != null) out.push({ one: i, other: j, bridge });
    }
  }
  return out;
}

/**
 * Whether a ring stands alone: no ring shares an atom with it and nothing leads from one of its atoms back to another outside it - every
 * atom of it in no other ring of the smallest set (a ring fused, spiro or bridged on it puts one in two). `ring`: its atoms.
 */
export function standsAlone(f: Facts, ring: readonly number[]): boolean {
  return ring.every((a) => f.ringsAt[a]?.length === 1);
}

/** The unit ring `r` (index `i`) is, or none (see the module). */
function unitOf(g: ChemGraph, f: Facts, r: readonly number[], i: number): SugarUnit | null {
  const el = (a: number) => g.atoms[a]?.el;
  if (r.length !== 5 && r.length !== 6) return null;
  const os = r.filter((a) => el(a) === "O");
  if (os.length !== 1 || r.some((a) => el(a) !== "C" && el(a) !== "O")) return null;
  // (b) every bond at its atoms single
  if (r.some((a) => f.bondsAt[a].some((b) => g.bonds[b].order !== 1))) return null;
  // (c) it stands alone
  if (!standsAlone(f, r)) return null;
  const inRing = new Set(r);
  const outside = (a: number) => f.around[a].filter((b) => !inRing.has(b));
  const o = os[0];
  const k = r.indexOf(o);
  const beside = [r[(k + 1) % r.length], r[(k + r.length - 1) % r.length]];
  const hetero = (c: number) => outside(c).some((b) => HETERO.has(el(b)!));
  // (d) C1
  let c1: number | undefined;
  const carrying = beside.filter(hetero);
  if (carrying.length === 1) c1 = carrying[0];
  else if (carrying.length === 0) {
    // (a C-glycoside: the one whose carbon outside carries carbon, the other's a one-carbon group or none)
    const beyond = (c: number) => outside(c).filter((b) => el(b) === "C");
    const carriesCarbon = (c: number) => beyond(c).some((b) => f.around[b].some((d) => d !== c && el(d) === "C"));
    const oneOrNone = (c: number) => beyond(c).length <= 1 && !carriesCarbon(c);
    const named = beside.filter((c) => carriesCarbon(c));
    if (named.length === 1 && oneOrNone(beside.find((c) => c !== named[0])!)) c1 = named[0];
  }
  if (c1 == null) return null;
  // (e) two of its carbons with an O or an N outside
  const withON = r.filter((a) => el(a) === "C" && outside(a).some((b) => el(b) === "O" || el(b) === "N")).length;
  if (withON < 2) return null;
  // (numbered from C1 away from the ring O)
  const at1 = r.indexOf(c1);
  const step = r[(at1 + 1) % r.length] === o ? -1 : 1;
  const atoms = r.map((_, j) => r[(at1 + step * j + 2 * r.length) % r.length]);
  return { ring: i, atoms, c1, c5: atoms[atoms.length - 2], o };
}

/** The reducing end of a chain: the unit whose C1 is joined to no unit of it; of two joined C1 to C1, the aldose's. */
function reducingEnd(g: ChemGraph, f: Facts, units: readonly SugarUnit[], members: readonly number[], links: readonly SugarLink[]): number {
  const giving = new Set(links.map((l) => l.from));
  const free = members.filter((m) => !giving.has(m));
  if (free.length) return free[0];
  // (C1 to C1: each gives to the other; the aldose first - its C1 bound to one carbon - then the one first by structure)
  const paired = members.filter((m) => links.some((l) => l.from === m && l.at === units[l.to].c1));
  const carbons = (m: number) => f.around[units[m].c1].filter((b) => g.atoms[b].el === "C").length;
  const aldoses = paired.filter((m) => carbons(m) <= 1);
  const among = aldoses.length ? aldoses : paired.length ? paired : [...members];
  if (among.length === 1) return among[0];
  const rank = canonicalRanks(g);
  return among.reduce((best, m) => (rank[units[m].c1] < rank[units[best].c1] ? m : best));
}

/** The atoms the reducing end's C1 is bound to outside the chain whose side holds a ring that is no unit of the chain: none for a free chain. */
function aglyconeOf(f: Facts, units: readonly SugarUnit[], members: readonly number[], reducing: number, unitAt: ReadonlyMap<number, number>): number[] {
  const ofChain = new Set(members.flatMap((m) => units[m].atoms));
  const inChain = (a: number) => ofChain.has(a) && members.includes(unitAt.get(a)!);
  const c1 = units[reducing].c1;
  const out: number[] = [];
  for (const first of f.around[c1]) {
    if (inChain(first)) continue;
    const seen = new Set([c1, first]);
    const todo = [first];
    let ring = false;
    while (todo.length && !ring) {
      const a = todo.pop()!;
      if (f.ringsAt[a].length) {
        ring = true;
        break;
      }
      for (const b of f.around[a]) {
        if (seen.has(b) || inChain(b)) continue;
        seen.add(b);
        todo.push(b);
      }
    }
    if (ring) out.push(first);
  }
  return out;
}
