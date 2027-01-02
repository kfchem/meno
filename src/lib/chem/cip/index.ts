/**
 * R/S and E/Z by Meno's own reading of the CIP rules (docs/CIP.md), from a
 * structure's configuration as drawn (lib/layout/drawn `readStereo`) or as
 * read: the descriptors of its centres and its double bonds, or why one
 * has none. Rules 1a to 5, as Hanson et al. 2018 state them on BB 2013,
 * and their proposed rule 6 (`byRule6`): R and S, r and s for a
 * pseudoasymmetric centre, E and Z - seqCis and seqTrans said as Z and E
 * that turn in the mirror image (`turns`). A tie only an axis's M or P
 * could break is said not worked out, never guessed.
 *
 * Which atoms and bonds are units is Meno's identity's to say
 * (lib/chem/identity `unitsOf`, foundation part 13): this ranks what it is
 * given, and gives a descriptor only on a unit - a wedge on C(CH3)2Br is a
 * configuration, and no centre, by the ranking and by identity alike.
 */
import { isMetal } from "../../layout/perceive";
import { unitsOf, type GivenPlace, type IdentityInput } from "../identity";
import { Digraph, HYDROGEN, NODE_BUDGET, PHANTOM, STEP_BUDGET, TooLarge, type Budget, type CipNode } from "./digraph";
import { lonePairs, MOST_STRUCTURES, prepared, type Prepared } from "./prepare";
import { parity, Ranker, RULE_5, Unknown } from "./rank";
import { runsThrough } from "../perception/stereo/runs";
import { candidates, smallRingSidesDropped } from "../perception/stereo/candidates";
import type { Place as OpenPlace } from "../perception/stereo/open";
import { cageAtoms } from "../perception/cages";
import { endsAlike } from "../perception/chalcogenEnds";
import { tiesOf, volumeOfThree } from "../perception/stereo/ties";

/**
 * Why a unit has no descriptor:
 * - `alike`: two of its ligands are alike, by every rule (no centre);
 * - `open`: it hangs on a place the drawing leaves open: a double bond
 *   (`bond`), or a centre, an allene's axis or an odd cumulene, which set
 *   one way gives it another descriptor than set the other, or none
 *   (`whicheverWay`);
 * - `unsure`: a ligand it would have to look past cannot be told from the
 *   drawing - a charged or radical mesomeric system whose usual structures
 *   give different labels, or more of them than `MOST_VARIANTS`, a metal, a
 *   star - or it is no centre the rules can complement (three bonds and no
 *   lone pair, or two: T-shaped, its ligands in one plane; four bonds and
 *   a lone pair or two: a see-saw or a square);
 * - `large`: its digraph grows past what is worked out;
 * - `impossible`: a cage's bridgehead, or a small fused bicycle's junction, drawn the way round its ring system cannot take - in,out, or
 *   joined trans - with the centre it is tied to (perception/stereo/ties): no label for a compound that cannot be (225).
 */
export type CipWhy = "alike" | "open" | "unsure" | "large" | "impossible";
/**
 * A unit's descriptor: R or S, or r or s for a pseudoasymmetric centre; E or
 * Z, `turns` where it turns in the mirror image (seqCis or seqTrans, Hanson
 * et al. 2018 p. 1761, shown as Z or E: docs/CIP.md); an axis's M or P, m or
 * p where pseudoasymmetric - or why it has none.
 */
export type CipResult = { label: "R" | "S" | "r" | "s" | "E" | "Z" | "M" | "P" | "m" | "p"; turns?: true } | { why: CipWhy; bond?: number };

/**
 * A unit's result as worked out on one structure, with the unsure atom it
 * stopped at, if it did (`agreed`) - or, ligands alike and three paths or
 * more back to the root, rule 6 to be asked (`byRule6`).
 */
type Said = (CipResult | { why: "rule 6" }) & { at?: number };

const no = (why: CipWhy, bond?: number): CipResult => (bond == null ? { why } : { why, bond });
const RULE_6_ASKED: Said = { why: "rule 6" };
const fromUnknown = (u: Unknown): Said => (u.at == null ? no(u.why, u.bond) : { ...no(u.why, u.bond), at: u.at });

/**
 * Ligands put in order, highest first, by every rule; or why they cannot
 * be: a comparison that cannot be made, or two alike - and then whether
 * rules 4 and 5, or rule 6, might yet tell them apart.
 */
function inOrder(rank: Ranker, ligands: readonly CipNode[], root: readonly number[]): { order: number[]; rule: number } | Said {
  const order = ligands.map((_, i) => i);
  let rule = -1;
  for (let i = 1; i < order.length; i++) {
    for (let j = i; j > 0; j--) {
      const d = rank.decided(ligands[order[j - 1]], ligands[order[j]]);
      if (d instanceof Unknown) return fromUnknown(d);
      if (d.c === 0) return tied(rank, ligands, root);
      rule = Math.max(rule, d.rule);
      if (d.c > 0) break;
      [order[j - 1], order[j]] = [order[j], order[j - 1]];
    }
  }
  return { order, rule };
}

/** Why two ligands alike by every rule leave no descriptor: alike, or for rule 6 to try. */
function tied(rank: Ranker, ligands: readonly CipNode[], root: readonly number[]): Said {
  const blocked = new Set(root);
  // (three paths or more back to the root: the proposed rule 6 might - Hanson et al. 2018 p. 1762)
  const back = ligands.filter((l) => l.atom >= 0 && ligands.some((m) => m !== l && m.atom >= 0 && rank.region([l.atom], blocked).has(m.atom)));
  return back.length >= 3 ? RULE_6_ASKED : no("alike");
}

/** Whether a centre is one the rules complement as it is configured: a tetrahedron of its neighbours and H - four and no lone pair, or three and their one lone pair. */
function refusedCentre(p: Prepared, c: number): boolean {
  const t = p.input.atoms[c].tetra!;
  if (p.unsure[c] || p.dups[c].length) return true;
  // (bonded to a metal or a star: ligancy complementation says nothing of it)
  if (p.around[c].some((b) => isMetal(p.input.atoms[b].el) || p.input.atoms[b].el === "*" || (p.unsure[b] && !Number.isFinite(p.z[b])))) return true;
  const drawn = t.neighbours.filter((n) => n >= 0);
  const hs = t.neighbours.length - drawn.length;
  if (hs !== p.hs[c] || drawn.length !== p.around[c].length || drawn.some((n) => !p.around[c].includes(n))) return true;
  // (four, and no lone pair: a tetrahedron. With one - SF4, a sulfurane SR4, TeCl4 - it is a see-saw, and with two - IF4-, XeF4 -
  //  square planar: no centre R or S names)
  if (t.neighbours.length === 4) return lonePairs(p, c) !== 0;
  // (three, and the fourth its lone pair: an atom with exactly one - not a B, nor a C+, nor an atom with two, which is T-shaped
  //  with its three ligands in one plane, as a three-bonded halogen's I in ArI(OAc)2 or Cl in ClF3: no centre)
  return t.neighbours.length !== 3 || lonePairs(p, c) !== 1;
}

function centre(p: Prepared, c: number): Said {
  const t = p.input.atoms[c].tetra!;
  if (refusedCentre(p, c)) return no("unsure");
  const budget: Budget = { left: NODE_BUDGET, steps: STEP_BUDGET };
  try {
    const g = new Digraph(p, [c], budget);
    const subs = g.substituentsOf(g.roots[0], null);
    // (the root's ligands kept on it, for an auxiliary unit's way back through it - digraph `rootwardOf`)
    g.roots[0].kids = subs;
    const h = subs.find((s) => s.atom === HYDROGEN);
    const lone = subs.find((s) => s.atom === PHANTOM);
    const ligands = t.neighbours.map((n) => (n === -1 ? h! : subs.find((s) => !s.dup && s.atom === n)!));
    if (t.neighbours.length === 3) ligands.push(lone!);
    const rank = new Ranker(p, budget);
    // (the configuration's volume, its first three as drawn, turned to the order of rank by the permutation's parity: R where, the
    //  lowest away, the three highest turn clockwise - the volume they span, seen from the centre, negative)
    const sense = (r: Ranker): boolean | Said => {
      const o = inOrder(r, ligands, [c]);
      return "order" in o ? r.volumeOf(c) * parity(o.order) < 0 : o;
    };
    const labelBy = (r: Ranker): Said => {
      const o = inOrder(r, ligands, [c]);
      if (!("order" in o)) return o;
      const up = r.volumeOf(c) * parity(o.order) < 0;
      if (o.rule < RULE_5) return { label: up ? "R" : "S" };
      // (decided by rule 5: pseudoasymmetric, r or s, where the mirror image reads it the same - Hanson et al. 2018 p. 1761)
      const m = sense(r.mirror);
      if (typeof m !== "boolean") return m;
      return { label: m === up ? (up ? "r" : "s") : up ? "R" : "S" };
    };
    const first = labelBy(rank);
    return "why" in first && first.why === "rule 6" ? byRule6(rank, ligands, sense) : first;
  } catch (e) {
    if (e instanceof TooLarge) return no("large");
    throw e;
  }
}

/**
 * Rule 6, the 2018 proposal (Hanson et al. 2018 pp. 1761-1762): where
 * rules 1a to 5 leave ligands alike and three paths or more lead back to
 * the root, one undifferentiated node - each ligand alike with another, in
 * turn - is promoted above the rest, and the unit worked out again, as
 * drawn and in its mirror image (read back: its R for an S). Each
 * promotion that tells every ligand apart gives R or S; those that come in
 * pairs, R and S, are set aside, and what is left over is the unit's ("a
 * full application of Rule 6 tests all possible promotions ... Any
 * matching R and S pairs are ignored; if a descriptor remains, it is
 * valid", p. 1762). None left over: its ligands are alike after all -
 * cubane's, its promotions' R in its mirror image's S.
 */
function byRule6(rank: Ranker, ligands: readonly CipNode[], senseBy: (r: Ranker) => boolean | Said): Said {
  const alike = new Set<number>();
  for (let i = 0; i < ligands.length; i++)
    for (let j = i + 1; j < ligands.length; j++) {
      const c = rank.ranked(ligands[i], ligands[j]);
      if (c instanceof Unknown) return fromUnknown(c);
      if (c === 0) alike.add(i).add(j);
    }
  let r = 0;
  for (const i of alike) {
    if (ligands[i].atom < 0) continue;
    const promoted = rank.withPromoted(ligands[i].atom);
    for (const [read, back] of [
      [promoted, false],
      [promoted.mirror, true],
    ] as const) {
      const up = senseBy(read);
      if (typeof up === "boolean") r += up !== back ? 1 : -1;
      // (one that cannot be told: the unit neither; one still alike: no descriptor of its own - Hanson's outcome (a))
      else if ("why" in up && up.why !== "alike" && up.why !== "rule 6") return up;
    }
  }
  return r === 0 ? no("alike") : { label: r > 0 ? "R" : "S" };
}

function doubleBond(p: Prepared, i: number): Said {
  const b = p.input.bonds[i];
  // (a double bond on a blended cycle is still the unit drawn: a cyclophane's bridge, its alternating cycle through both rings - Hanson et al. 2018 validation suite VS155)
  const k = b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`;
  if (p.order.get(k) !== 2 && !p.blended.has(k)) return no("unsure");
  return cisOrTrans(p, [b.a, b.b], [b.b, b.a], b.stereo!);
}

/** An atom's neighbours with the order of the bond to each (one where none is said), as perception/stereo/runs `runsThrough` takes them. */
const near = (p: Prepared, end: number) => p.around[end].map((n) => ({ to: n, order: p.order.get(end < n ? `${end},${n}` : `${n},${end}`) ?? 1 }));

/**
 * An odd cumulene's E or Z (a butatriene's: CIP 1966 p. 396, its ends'
 * groups in one plane as a double bond's are; the Blue Book via Hanson et
 * al. 2018 p. 1760): its two ends' groups ranked on a digraph rooted at
 * the ends, each end's but the cumulated double bond it runs on through,
 * as a double bond's are.
 */
function cumulene(p: Prepared, k: number): Said {
  const c = p.input.cumulated![k];
  const [i, j] = c.atoms;
  const [ti, tj] = [runsThrough(near(p, i)), runsThrough(near(p, j))];
  if (ti == null || tj == null) return no("unsure");
  return cisOrTrans(p, [i, j], [ti, tj], c);
}

/**
 * Z or E of the unit whose two ends are `ends`, each end's groups those but
 * `others` (the double bond's other end; a cumulene's next atom along it),
 * `stereo` its sides as drawn.
 */
function cisOrTrans(p: Prepared, [ea, eb]: readonly [number, number], [oa, ob]: readonly [number, number], stereo: { refs: readonly [number, number]; cis: boolean }): Said {
  if (p.unsure[ea] || p.unsure[eb]) return no("unsure");
  const budget: Budget = { left: NODE_BUDGET, steps: STEP_BUDGET };
  try {
    const g = new Digraph(p, [ea, eb], budget);
    const ends = [
      [0, ea, oa],
      [1, eb, ob],
    ] as const;
    // (each end's two groups, kept on it for an auxiliary unit's way back through it - digraph `rootwardOf`)
    for (const [k, , other] of ends) g.roots[k].kids = g.substituentsOf(g.roots[k], other);
    // (cis where, each end's higher group taken for its reference, the drawing's sides say so; and the last rule either end needed)
    const sense = (rank: Ranker): { cis: boolean; rule: number } | Said => {
      const high: number[] = [];
      let rule = -1;
      for (const [k, end, other] of ends) {
        const subs = g.roots[k].kids!;
        if (subs.length !== 2) return no("unsure");
        const o = inOrder(rank, subs, [end, other]);
        if (!("order" in o)) return o;
        high.push(subs[o.order[0]].atom);
        rule = Math.max(rule, o.rule);
      }
      return { cis: (stereo.cis !== (high[0] !== stereo.refs[0])) !== (high[1] !== stereo.refs[1]), rule };
    };
    const rank = new Ranker(p, budget);
    const here = sense(rank);
    if (!("cis" in here)) return here;
    const label = here.cis ? "Z" : "E";
    if (here.rule < RULE_5) return { label };
    // (decided by rule 5 at an end: seqCis or seqTrans where the mirror image reads it the other way - Hanson et al. 2018 p. 1761)
    const m = sense(rank.mirror);
    if (!("cis" in m)) return m;
    return m.cis === here.cis ? { label } : { label, turns: true };
  } catch (e) {
    if (e instanceof TooLarge) return no("large");
    throw e;
  }
}

/**
 * An axis's M or P (CIP 1966 pp. 395-396, helicity; the Blue Book via
 * Hanson et al. 2018 pp. 1760-1761): its two groups at each end ranked by
 * the rules on a digraph rooted at its ends, as a double bond's are - a
 * biaryl's bond, or an allene's two ends, each end's groups but the one the
 * axis runs on through - and the sense of the turn from the near end's
 * higher group to the far end's: P where it is clockwise looking along the
 * axis, else M. Rule 5 having decided it, m or p where the mirror image
 * reads it the same. Shown on the page as Ra (M) or Sa (P).
 */
function axis(p: Prepared, k: number): Said {
  const x = p.input.axes![k];
  const [i, j] = x.atoms;
  if (p.unsure[i] || p.unsure[j]) return no("unsure");
  // (the neighbour each end runs on to the other through: the other end, a biaryl's; its cumulated double bond, an allene's)
  const [ti, tj] = [runsThrough(near(p, i), j), runsThrough(near(p, j), i)];
  if (ti == null || tj == null) return no("unsure");
  const budget: Budget = { left: NODE_BUDGET, steps: STEP_BUDGET };
  try {
    const g = new Digraph(p, [i, j], budget);
    const ends = [
      [0, i, ti],
      [1, j, tj],
    ] as const;
    for (const [r, , other] of ends) g.roots[r].kids = g.substituentsOf(g.roots[r], other);
    // (P where, each end's higher group taken for its reference, the axis turns clockwise; and the last rule either end needed)
    const sense = (rank: Ranker): { p: boolean; rule: number } | Said => {
      const high: number[] = [];
      let rule = -1;
      for (const [r, end, other] of ends) {
        const subs = g.roots[r].kids!.filter((n) => n.atom !== PHANTOM);
        if (subs.length !== 2) return no("unsure");
        const o = inOrder(rank, subs, [end, other]);
        if (!("order" in o)) return o;
        high.push(subs[o.order[0]].atom);
        rule = Math.max(rule, o.rule);
      }
      const turned = (high[0] !== x.refs[0]) !== (high[1] !== x.refs[1]);
      return { p: (x.sense > 0) !== turned !== rank.mirrored, rule };
    };
    const rank = new Ranker(p, budget);
    const here = sense(rank);
    if (!("p" in here)) return here;
    if (here.rule < RULE_5) return { label: here.p ? "P" : "M" };
    const m = sense(rank.mirror);
    if (!("p" in m)) return m;
    return { label: m.p === here.p ? (here.p ? "p" : "m") : here.p ? "P" : "M" };
  } catch (e) {
    if (e instanceof TooLarge) return no("large");
    throw e;
  }
}

/**
 * The most structures one unit is worked out on (`agreed`): the usual
 * structures of the mesomeric systems its ranking reaches, each with each.
 * A unit past it is unsure, never guessed.
 */
export const MOST_VARIANTS = MOST_STRUCTURES;

/**
 * A unit's result where its ranking reaches a charged or radical mesomeric
 * system - a carboxylate, an enolate, an amidinate: Meno's own rule where
 * the Blue Book leaves the case open (Hanson et al. 2018 p. 1758; docs/
 * CIP.md, *Charged and radical mesomeric systems*). The unit is worked out
 * again with each usual structure of each system it reaches drawn, as many
 * systems as it goes on to reach so; it has a label where every one of
 * those gives the same, and is unsure where they differ, or where there
 * are more of them than `MOST_VARIANTS`. So no label hangs on which of its
 * usual structures was drawn.
 */
function agreed(p: Prepared, unit: (q: Prepared) => Said, variants: (systems: number[]) => Prepared[]): CipResult {
  const first = unit(p);
  const reached: number[] = [];
  let results = [first];
  for (;;) {
    const next = results.map((r) => (r.at == null ? -1 : p.systemOf[r.at])).find((i) => i >= 0 && p.systems[i].structures.length > 1 && !reached.includes(i));
    if (next == null) break;
    reached.push(next);
    if (reached.reduce((t, i) => t * p.systems[i].structures.length, 1) > MOST_VARIANTS) return no("unsure");
    results = variants(reached).map(unit);
  }
  // (rule 6 left asked - a double bond's end, which rule 6 is not worked out for: its groups alike)
  const plain = (r: Said): CipResult =>
    "label" in r ? (r.turns ? { label: r.label, turns: true } : { label: r.label }) : r.why === "rule 6" ? no("alike") : no(r.why, "bond" in r ? r.bond : undefined);
  const said = new Set(results.map((r) => JSON.stringify(plain(r))));
  return said.size === 1 ? plain(results[0]) : no("unsure");
}

/**
 * The most times one unit is worked out with its open places set
 * (`whicheverWay`): six open centres it hangs on, each way with each. Past
 * it the unit is said open, never guessed.
 */
export const MOST_WAYS = 64;

/** A structure as it is worked on: made ready for the rules, and made so again with each usual structure of its mesomeric systems (`agreed`). */
type Working = { p: Prepared; variants: (systems: number[]) => Prepared[] };

/** The structures `input` is with the open place `at` set each of its ways, a tied centre's (perception/stereo/ties) with the centres it is tied to. */
function waysOf(p: Prepared, place: OpenPlace): IdentityInput[] {
  const { input } = p;
  if (place.kind === "centre") {
    const ties = tiesOf(input).filter((t) => input.atoms[t.a] && input.atoms[t.b]);
    const about = (at: number) => [...p.around[at], ...(p.hs[at] ? [-1] : [])];
    return ([1, -1] as const).flatMap((volume): IdentityInput[] => {
      const set = new Map<number, 1 | -1>([[place.at, volume]]);
      const todo = [place.at];
      while (todo.length) {
        const from = todo.pop()!;
        for (const t of ties) {
          if (t.a !== from && t.b !== from) continue;
          const [to, tf, tt] = t.a === from ? [t.b, t.ta, t.tb] : [t.a, t.tb, t.ta];
          const wanted = -volumeOfThree(about(from), set.get(from)!, tf);
          const given = input.atoms[to].tetra;
          // (a centre given that it is tied to: the one way that goes with it)
          if (given && volumeOfThree(given.neighbours, given.volume, tt) !== wanted) return [];
          if (given || set.has(to)) continue;
          set.set(to, volumeOfThree(about(to), 1, tt) === wanted ? 1 : -1);
          todo.push(to);
        }
      }
      return [{ ...input, atoms: input.atoms.map((a, i) => (set.has(i) ? { ...a, tetra: { neighbours: about(i), volume: set.get(i)! } } : a)) }];
    });
  }
  const [i, j] = place.ends;
  const refs = ([[i, j], [j, i]] as const).map(([e, f]) => p.around[e].find((n) => n !== f && n !== runsThrough(near(p, e), f)));
  if (refs[0] == null || refs[1] == null) return [];
  const unit = { atoms: [i, j] as [number, number], refs: [refs[0], refs[1]] as [number, number] };
  if (place.kind === "axis") return ([1, -1] as const).map((sense) => ({ ...input, axes: [...(input.axes ?? []), { ...unit, sense }] }));
  if (place.kind === "cumulated") return [true, false].map((cis) => ({ ...input, cumulated: [...(input.cumulated ?? []), { ...unit, cis }] }));
  return [];
}

/**
 * A unit's result whichever way the places the drawing leaves open are set
 * (docs/CIP.md, *A letter that hangs on an open place*). Rules 3 to 5 read
 * the descriptors of other units, and read a centre, an axis or an odd
 * cumulene with no configuration for none; the ranker keeps each it read so
 * (`Prepared.unset`). Where a configuration can stand there, it is set each
 * way and the unit worked out again, as often as it goes on to read another
 * - so a place its ranking never comes to costs nothing. The descriptor is
 * the unit's where every way gives that one; else it is open.
 */
function whicheverWay(w: Working, unit: (q: Prepared) => Said, onUnit: (r: CipResult, input: IdentityInput) => CipResult, openAt: () => ReadonlyMap<number, OpenPlace>, working: (input: IdentityInput) => Working): CipResult {
  let left = MOST_WAYS;
  let one: CipResult | undefined;
  // (a way that gives another result than the one before, or cannot be told: the answer, and no more are asked)
  const differs = (now: Working, set: ReadonlySet<OpenPlace>): CipResult | null => {
    const read = new Set<number>();
    const said = agreed(now.p, (q) => {
      q.unset.clear();
      const r = unit(q);
      for (const a of q.unset) read.add(a);
      return r;
    }, now.variants);
    // (a double bond left open, an unsure ligand, a digraph too large: so whichever way the rest is set)
    if ("why" in said && said.why !== "alike") return said;
    let next: OpenPlace | undefined;
    for (const a of read) {
      const at = openAt().get(a);
      if (at && !set.has(at) && !(at.kind === "centre" && now.p.input.atoms[a].tetra)) {
        next = at;
        break;
      }
    }
    if (next) {
      const ways = waysOf(now.p, next);
      if (!ways.length) return no("open");
      for (const way of ways) {
        const other = differs(working(way), new Set([...set, next]));
        if (other) return other;
      }
      return null;
    }
    if (--left < 0) return no("open");
    // (a label only on a unit of the structure as it is set: turned over, a centre can leave the same compound one way and not the other)
    const here = onUnit(said, now.p.input);
    one ??= here;
    return JSON.stringify(one) === JSON.stringify(here) ? null : no("open");
  };
  return differs(w, new Set()) ?? one!;
}

/** The tied centres of a cage or a small fused bicycle that are given the way round no ring system can take: every one `cipLabels` calls `impossible`. */
export function impossibleCentres(input: IdentityInput): Set<number> {
  const impossible = new Set<number>();
  if (input.atoms.filter((a) => a.tetra).length < 2) return impossible;
  for (const t of tiesOf(input)) {
    const [ta, tb] = [input.atoms[t.a]?.tetra, input.atoms[t.b]?.tetra];
    if (ta && tb && volumeOfThree(ta.neighbours, ta.volume, t.ta) === volumeOfThree(tb.neighbours, tb.volume, t.tb)) impossible.add(t.a).add(t.b);
  }
  return impossible;
}

/**
 * The descriptors of a structure's configured centres (by atom index),
 * double bonds (by bond index), axes (by their index in `axes`) and odd
 * cumulenes (by theirs in `cumulated`) - all of them, or those asked for.
 */
export function cipLabels(
  input: IdentityInput,
  ask?: { centres?: Iterable<number>; bonds?: Iterable<number>; axes?: Iterable<number>; cumulated?: Iterable<number>; /** By the ligands alone, whether or not the rings can be built so, and a place not yet set read for none: for who is still setting hands, not for what is shown. */ anyWay?: boolean },
): { centres: Map<number, CipResult>; bonds: Map<number, CipResult>; axes: Map<number, CipResult>; cumulated: Map<number, CipResult> } {
  // (a double bond in a ring of seven atoms or fewer has no E or Z, whoever wrote a side on it: dropped before anything is labelled
  //  or ranked, as identity drops it - perception/stereo/candidates `smallRingSidesDropped`)
  input = smallRingSidesDropped(input);
  const working = (input: IdentityInput): Working => {
    const p = prepared(input);
    const made = new Map<string, Prepared>();
    // (the structure with each combination of usual structures of `systems` drawn, each made once)
    const variants = (systems: number[]): Prepared[] => {
      let combos: number[][] = [[]];
      for (const i of systems) combos = combos.flatMap((c) => p.systems[i].structures.map((_, k) => [...c, k]));
      return combos.map((combo) => {
        const key = systems.map((i, j) => `${i}:${combo[j]}`).join(" ");
        let q = made.get(key);
        if (!q) {
          const atoms = input.atoms.map((a) => ({ ...a }));
          const bonds = input.bonds.map((b) => ({ ...b }));
          const asDrawn = new Set<number>();
          systems.forEach((i, j) => {
            const s = p.systems[i].structures[combo[j]];
            for (const [a, c] of s.charges) atoms[a].charge = c;
            for (const [k, o] of s.orders) bonds[p.bondAt.get(k)!].order = o;
            for (const a of p.systems[i].atoms) asDrawn.add(a);
          });
          q = prepared({ ...input, atoms, bonds }, asDrawn);
          made.set(key, q);
        }
        return q;
      });
    };
    return { p, variants };
  };
  const whole = working(input);
  // (the places a configuration can stand at, by the atoms a ranking reads them at: asked for only where one has read a place for none.
  //  One tied to a centre given - a cage's other bridgehead, its N - is not open, and is read as it was: none; nor is a
  //  phosphate diester's P, between its =O and its O-H)
  let open: Map<number, OpenPlace> | undefined;
  const openAt = () => {
    if (open) return open;
    const given = new Set(tiesOf(input).flatMap((t) => (input.atoms[t.a]?.tetra ? [t.b] : input.atoms[t.b]?.tetra ? [t.a] : [])));
    return (open = new Map(candidates(input).flatMap((x): [number, OpenPlace][] => (x.kind === "centre" ? (given.has(x.at) || endsAlike(input, x.at) ? [] : [[x.at, { kind: "centre", at: x.at }]]) : x.kind === "axis" || x.kind === "cumulated" ? x.ends.map((e): [number, OpenPlace] => [e, { kind: x.kind, ends: [x.ends[0], x.ends[1]] }]) : []))));
  };
  // (a label only on a unit: a configuration that sets nothing - turned over, the same identity - is alike, whatever the ranking
  //  says. Asked only of a place the ranking labels. A cage's atom is left to the ranking alone: turned alone it makes no
  //  structure, so identity writes it the same, yet its configuration is real and cited - camphor's 1R,4R - the chemistry
  //  check's ruling: `cageAtoms`)
  const units = new Map<IdentityInput, ReturnType<typeof unitsOf>>();
  const unitIn = (i: IdentityInput, place: GivenPlace) => (units.get(i) ?? units.set(i, unitsOf(i)).get(i)!)(place);
  let caged: Set<number> | undefined;
  const inCage = (place: GivenPlace) => place.kind === "centre" && (caged ??= cageAtoms(input)).has(place.at);
  const onUnit = (r: CipResult, place: GivenPlace, as: IdentityInput): CipResult => ("label" in r && !inCage(place) && !unitIn(as, place) ? no("alike") : r);
  const worked = (of: (q: Prepared) => Said, place: GivenPlace): CipResult =>
    ask?.anyWay ? onUnit(agreed(whole.p, of, whole.variants), place, input) : whicheverWay(whole, of, (r, as) => onUnit(r, place, as), openAt, working);
  const centres = new Map<number, CipResult>();
  const bonds = new Map<number, CipResult>();
  const atomsAsked = ask?.centres ? [...ask.centres] : input.atoms.map((_, i) => i);
  const bondsAsked = ask?.bonds ? [...ask.bonds] : input.bonds.map((_, i) => i);
  // (a tied pair - a cage's bridgeheads, a small fused bicycle's junctions - both given, the impossible way round: neither labelled, said)
  const impossible = ask?.anyWay ? new Set<number>() : impossibleCentres(input);
  for (const c of atomsAsked) {
    if (!input.atoms[c]?.tetra) continue;
    centres.set(c, impossible.has(c) ? no("impossible") : worked((q) => centre(q, c), { kind: "centre", at: c }));
  }
  for (const i of bondsAsked) {
    if (input.bonds[i]?.stereo) bonds.set(i, worked((q) => doubleBond(q, i), { kind: "bond", at: i }));
  }
  const axes = new Map<number, CipResult>();
  for (const k of ask?.axes ? [...ask.axes] : (input.axes ?? []).map((_, k) => k)) {
    if (input.axes?.[k]) axes.set(k, worked((q) => axis(q, k), { kind: "axis", at: k }));
  }
  const cumulated = new Map<number, CipResult>();
  for (const k of ask?.cumulated ? [...ask.cumulated] : (input.cumulated ?? []).map((_, k) => k)) {
    if (input.cumulated?.[k]) cumulated.set(k, worked((q) => cumulene(q, k), { kind: "cumulated", at: k }));
  }
  return { centres, bonds, axes, cumulated };
}
