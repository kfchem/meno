/**
 * The labels round a metal, each clear of the others and of the other ligands' bonds (docs/LAYOUT-2D.md, *A complex put down*): the M of an
 * MsO on the 2 of the NH2 beside it, an NH2's 2 under the Pd-O bond. First each label's other side - OMs, its H over the N -, which moves
 * nothing; and where none is clear, the ligand turned about the metal to where there is room.
 *
 * Pure: no DOM, no store.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { pairingDrawn } from "../../../../lib/chem/arrangement";
import type { Atom as Drawn, Bond as DrawnBond, LayoutOptions } from "../../../../lib/chem/layout2d";
import { STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import { segmentsCross } from "../../../../lib/layout/geometry";
import { LABEL_CLEARANCE, labelsLandingIn, LANDS_WITHIN } from "../../../../lib/layout/labelsRead";
import { isName, rowSideFree, type LabelSide } from "../../../../lib/layout/names";
import { isMetal } from "../../../../lib/layout/perceive";
import * as ownMath from "../../../../lib/ownMath";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";
import { drawingOf, readAs } from "./drawing";

/** The turns of a ligand about its metal that are tried, in degrees, the least first: past the last, a donor would stand at another's place. */
const TURNS = [5, 10, 15, 20, 25, 30, 35, 40];
/** The least angle between two donors a turn may leave, in degrees: nearer, the two bonds read as one ligand's. */
const LEAST_BETWEEN = 45;
/** The least angle a turn may leave at a donor of two bonds, in degrees: a drawn one's is 120, or the 109 of its bends. */
const LEAST_BENT = 100;
/** How near two atoms of different ligands may come by a turn, in bonds, as ./namedWhereCrossed counts two atoms too near to be read apart. */
const TOO_NEAR = 0.5;
/** A name reads either way where its one bond is within this of upright, in degrees (lib/layout/names `namesLaid`). */
const UPRIGHT = 35;
/** The most labels tried each way together. */
const MOST_LABELS = 3;

type Pt = { x: number; y: number };
/** A drawing as it is tried: every atom as the page draws it, where it is put and the way its label is put to read. */
type Placed = readonly Drawn[];
/** A drawing tried, and at how many places its labels lie (`lying`). */
type Tried = { at: Placed; lying: number };
/** Where a label comes too near something: the labels, by atom, and the two atoms of the line, where it is one. */
type Lies = { labels: number[]; line: number[] };
/** A metal whose ligands may be turned about it: its donors, and the ligands - each its donor and all the ligand's atoms -, the smallest first. */
type Metal = { at: number; donors: readonly number[]; turned: readonly { donor: number; atoms: ReadonlySet<number> }[] };

/** `m` with every label at a metal clear of the others and of the other ligands' bonds, in each of Meno's styles and in `style`; `m` itself where all are, or where nothing tried is clearer. `still`: no atom of it may move, its labels alone turned. A side the chemist set (`labelSide`) is read as they set it, whatever is tried. */
export function labelsClearAtMetals(m: Model, style?: DrawingStyle, still = false): Model {
  const metals = new Set(m.atoms.flatMap((a, i) => (isMetal(readAs(a)) ? [i] : [])));
  if (!metals.size) return m;
  const place = new Map(m.atoms.map((a, i) => [a.id, i]));
  const next = m.atoms.map(() => [] as number[]);
  const join = (p: number, q: number) => {
    next[p].push(q);
    next[q].push(p);
  };
  for (const b of m.bonds) {
    const [p, q] = [place.get(b.a)!, place.get(b.b)!];
    join(p, q);
    // (a ring bound face-on goes with the star at its middle: dppf is one ligand, held by its iron too)
    for (const e of b.endpoints ?? []) join(m.atoms[p].el === "*" ? p : q, place.get(e)!);
  }
  const donors = new Set([...metals].flatMap((i) => next[i]));
  const ligand = ligandsOf(next, metals);
  const hydrogens = drawingOf(m).atoms.map((a) => a.hs);
  const bonds = layoutBonds(m.bonds, place);
  const given: Placed = m.atoms.map((a) => layoutAtomOf(a));
  const ofMetal = (a: number) => metals.has(a) || donors.has(a);
  /** Where a label comes within `within` of something in style `as`: a metal's own, a donor's or one turned here of anything, any other of another ligand. */
  const lies = (at: Placed, within: number, as: LayoutOptions): Lies[] =>
    [...labelsLandingIn(at, bonds, as, String, within, undefined, within)].flatMap((k) => {
      const [labels, line] = [k.split("/")[0], k.split("/")[1] ?? ""].map((p) => (p ? p.split(/[~-]/).map(Number) : []));
      return labels.some((a) => ofMetal(a) || at[a].reads !== given[a].reads) || new Set([...labels, ...line].map((a) => ligand[a])).size > 1 ? [{ labels, line }] : [];
    });
  // (the style it lies in at the most places asked first: what lies there is not asked of in the others)
  const styles = [...STYLE_PRESETS.map((p) => p.style), ...(style && !STYLE_PRESETS.some((p) => p.style === style) ? [style] : [])]
    .map((s) => editorLayoutOptions(s, { minLinePx: 0, ownCuts: false }))
    .map((as) => ({ as, touching: lies(given, LANDS_WITHIN, as) }))
    .sort((p, q) => q.touching.length - p.touching.length);
  const lyingAt = (at: Placed) => styles.flatMap(({ as }) => lies(at, LANDS_WITHIN, as));
  let was = styles.flatMap((s) => s.touching);
  if (!was.some((p) => p.labels.some(ofMetal))) return m;
  /** At how many places labels lie, over the styles: nearer something than the room the page keeps round a label, and where they touch it once more. As soon as that is no fewer than `most`, that is said. */
  const lying = (at: Placed, most = Infinity): number => {
    let n = 0;
    for (const { as } of styles) {
      const close = lies(at, LABEL_CLEARANCE, as).length;
      n += close;
      if (close && n < most) n += lies(at, LANDS_WITHIN, as).length;
      if (n >= most) break;
    }
    return n;
  };
  /** The other ways the label of `a` may be put to read where the drawing is `at`: a name's other way on an upright bond; an H beside its symbol, under or over it, where no bond goes. */
  const sidesOf = (at: Placed, a: number): LabelSide[] => {
    const { el, reads } = at[a];
    if (m.atoms[a].z != null || metals.has(a) || el === "*") return [];
    const ways = next[a].map((b) => {
      const d = ownMath.hypot(at[b].x - at[a].x, at[b].y - at[a].y) || 1;
      return { x: (at[b].x - at[a].x) / d, y: (at[b].y - at[a].y) / d };
    });
    const upright = ways.length === 1 && Math.abs(ways[0].x) <= ownMath.sin((UPRIGHT * Math.PI) / 180);
    const all: LabelSide[] = isName(el) ? (upright ? ["left", "right"] : []) : hydrogens[a] > 0 && el !== "C" ? ["left", "right", "below", "above"] : [];
    return all.filter((s) => s !== reads && rowSideFree(ways, s));
  };
  /** The clearest reading of `labels` where the drawing is `at`, clearer than `than`: the fewest of them turned. */
  const readBest = (at: Placed, labels: readonly number[], than: number): Tried | null => {
    let ways = [{ at, turned: 0 }];
    for (const a of labels.slice(0, MOST_LABELS)) {
      const sides = sidesOf(at, a);
      ways = ways.flatMap((w) => [w, ...sides.map((reads) => ({ at: w.at.map((x, i) => (i === a ? { ...x, reads } : x)), turned: w.turned + 1 }))]);
    }
    let best: Tried | null = null;
    for (const w of ways.sort((p, q) => p.turned - q.turned)) {
      const n = lying(w.at, best?.lying ?? than);
      if (n < (best?.lying ?? than)) best = { at: w.at, lying: n };
      if (!n) break;
    }
    return best;
  };
  const labelsIn = (places: readonly Lies[]) => [...new Set(places.flatMap((p) => p.labels))].sort((p, q) => Number(ofMetal(q)) - Number(ofMetal(p)));
  let now: Tried = { at: given, lying: lying(given) };
  // (first the labels alone, which moves nothing: where that leaves each the room the page keeps round a label, no more is asked)
  const read = readBest(given, labelsIn(was), now.lying);
  // (else a ligand of those that touch turned about the metal, its labels read the clearest way there, as little as does it)
  const round = still || (read && !read.lying) ? [] : [...metals].flatMap((i) => metalRound(m, next, ligand, i));
  for (let pass = 0; pass < 2 && was.length && round.length; pass++) {
    const of = new Set(was.flatMap((p) => [...p.labels, ...p.line]));
    let best = null as Tried | null;
    for (const deg of TURNS) {
      for (const metal of round) {
        for (const { donor, atoms } of metal.turned) {
          if (![...atoms].some((a) => of.has(a))) continue;
          // (about the metal; and what one atom of it is bound by - a mesylate's S on its O - about that atom)
          const bent = next[donor].length === 2 && atoms.size > 1 ? next[donor].find((a) => a !== metal.at) : undefined;
          for (const about of bent == null ? [metal.at] : [metal.at, donor]) {
            for (const t of [deg, -deg]) {
              const at = turnedAbout(now.at, about, atoms, t);
              if (bent != null && between(at[donor], at[metal.at], at[bent]) < LEAST_BENT) continue;
              if (roomFor(at, now.at, metal, donor, atoms, bonds)) best = readBest(at, labelsIn(was), best?.lying ?? now.lying) ?? best;
            }
          }
        }
      }
      if (best && !best.lying) break;
    }
    if (!best) break;
    now = best;
    was = lyingAt(now.at);
  }
  if (read && read.lying <= now.lying) now = read;
  if (now.at === given) return m;
  return {
    ...m,
    atoms: m.atoms.map((a, i) => {
      if (now.at[i] === given[i]) return a;
      const { reads: _reads, ...rest } = a;
      const moved = now.at[i].x !== given[i].x || now.at[i].y !== given[i].y;
      return { ...rest, ...(moved ? { x: now.at[i].x, y: now.at[i].y } : {}), ...(now.at[i].reads ? { reads: now.at[i].reads } : {}) };
    }),
  };
}

/** Which ligand each atom is of, by a number: the atoms joined to it other than through a metal. A metal is of none but itself. */
function ligandsOf(next: readonly (readonly number[])[], metals: ReadonlySet<number>): number[] {
  const of = next.map(() => -1);
  next.forEach((_, i) => {
    if (of[i] >= 0) return;
    of[i] = i;
    for (const todo = metals.has(i) ? [] : [i]; todo.length; ) {
      for (const b of next[todo.pop()!]) {
        if (of[b] >= 0 || metals.has(b)) continue;
        of[b] = i;
        todo.push(b);
      }
    }
  });
  return of;
}

/**
 * Metal `at` with the ligands that may be turned about it: those bound by one atom, to it alone, with nothing of them drawn in space. None at
 * a metal drawn in space, or with a wedge on it, or of six donors; nor of four that are each a ligand of its own, which stand as an X or a
 * cross for their own sake (docs/LAYOUT-2D.md, *At an atom in no ring*).
 */
function metalRound(m: Model, next: readonly (readonly number[])[], ligand: readonly number[], at: number): Metal[] {
  const donors = next[at];
  const id = m.atoms[at].id;
  if (m.atoms[at].z != null || donors.length > 5 || m.bonds.some((b) => b.stereo !== "none" && (b.a === id || b.b === id))) return [];
  if (donors.length > 3 && new Set(donors.map((d) => ligand[d])).size === donors.length) return [];
  const turned = donors.flatMap((donor) => {
    const atoms = new Set(ligand.flatMap((l, a) => (l === ligand[donor] ? [a] : [])));
    const bound = [...atoms].flatMap((a) => next[a].filter((b) => !atoms.has(b)));
    return bound.length === 1 && [...atoms].every((a) => m.atoms[a].z == null && m.atoms[a].el !== "*") ? [{ donor, atoms }] : [];
  });
  return [{ at, donors, turned: turned.sort((p, q) => p.atoms.size - q.atoms.size) }];
}

/** The angle at `c` between `p` and `q`, in degrees. */
function between(c: Pt, p: Pt, q: Pt): number {
  const turn = ownMath.atan2(p.y - c.y, p.x - c.x) - ownMath.atan2(q.y - c.y, q.x - c.x);
  return (Math.abs(ownMath.atan2(ownMath.sin(turn), ownMath.cos(turn))) * 180) / Math.PI;
}

/** The drawing with `atoms` turned about atom `c` by `deg` degrees. */
function turnedAbout(at: Placed, c: number, atoms: ReadonlySet<number>, deg: number): Placed {
  const [cos, sin] = [ownMath.cos((deg * Math.PI) / 180), ownMath.sin((deg * Math.PI) / 180)];
  return at.map((a, i) => {
    if (!atoms.has(i)) return a;
    const [x, y] = [a.x - at[c].x, a.y - at[c].y];
    return { ...a, x: at[c].x + x * cos - y * sin, y: at[c].y + x * sin + y * cos };
  });
}

/** Whether the ligand `atoms`, turned about `metal` from where it `was`, has room there: its `donor` apart from the others, the same donors across, no bond of it over another and no atom of it by one that it was not by. */
function roomFor(at: Placed, was: Placed, metal: Metal, donor: number, atoms: ReadonlySet<number>, bonds: readonly DrawnBond[]): boolean {
  const c = metal.at;
  if (metal.donors.some((d) => d !== donor && between(at[c], at[d], at[donor]) < LEAST_BETWEEN)) return false;
  const angle = (p: Placed, d: number) => ownMath.atan2(p[d].y - p[c].y, p[d].x - p[c].x);
  const across = (p: Placed) => String(pairingDrawn(metal.donors.map((d) => angle(p, d))));
  if (metal.donors.length === 4 && across(at) !== across(was)) return false;
  const mine = bonds.filter((b) => atoms.has(b.a1) || atoms.has(b.a2));
  const others = bonds.filter((b) => !atoms.has(b.a1) && !atoms.has(b.a2));
  const meet = (b: DrawnBond, o: DrawnBond) => b.a1 === o.a1 || b.a1 === o.a2 || b.a2 === o.a1 || b.a2 === o.a2;
  if (mine.some((b) => others.some((o) => !meet(b, o) && segmentsCross(at[b.a1], at[b.a2], at[o.a1], at[o.a2])))) return false;
  const apart = (p: Placed, a: number, b: number) => ownMath.hypot(p[a].x - p[b].x, p[a].y - p[b].y) / NOMINAL_BOND_LENGTH;
  return [...atoms].every((a) => at.every((_, b) => atoms.has(b) || (a === donor && b === c) || apart(at, a, b) >= Math.min(TOO_NEAR, apart(was, a, b))));
}
