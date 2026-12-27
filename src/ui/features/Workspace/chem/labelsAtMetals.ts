/**
 * The labels round a metal, each clear of the others and of the other ligands' bonds, none reading on into the next (docs/LAYOUT-2D.md, *The
 * labels round a metal*): the M of an MsO on the 2 of the NH2 beside it, an NH2's 2 under the Pd-O bond, an H2 right before the Pd - H2Pd.
 * Nor does one stand inside a ring of another ligand, nor a metal's bond run through one (./insideRings).
 * First each label's other side - OMs, its H over the N -, which moves nothing; where none is clear, the ligand turned about the metal or set
 * out from it to where there is room; and then the metal set out from its chelate.
 *
 * Pure: no DOM, no store.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { pairingDrawn } from "../../../../lib/chem/arrangement";
import type { Atom as Drawn, Bond as DrawnBond, LayoutOptions } from "../../../../lib/chem/layout2d";
import { STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import { segmentsCross } from "../../../../lib/layout/geometry";
import { LABEL_CLEARANCE, labelsLandingIn, labelsReadingOn } from "../../../../lib/layout/labelsRead";
import { hydrogenSpot, isName, rowSideFree, type LabelSide } from "../../../../lib/layout/names";
import { isMetal } from "../../../../lib/layout/perceive";
import * as ownMath from "../../../../lib/ownMath";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";
import { atOnce, type Steps } from "../utils/inTurns";
import { drawingOf, readAs } from "./drawing";
import { closedRings, insideRings, throughRings } from "./insideRings";

/** The turns of a ligand about its metal that are tried, in degrees, the least first: past the last, a donor would stand at another's place. */
const TURNS = [5, 10, 15, 20, 25, 30, 35, 40];
/** How far a ligand is set out along its bond to the metal at most, in bonds; it is set out as far as a turn would carry its donor, so that each step moves it as little either way. */
const MOST_OUT = 0.4;
/** How far a metal is set out from a chelate, in bonds, the least first: its two bonds of one length, 1, come near the 1.4 of the others'. */
const METAL_OUT = [0.2, 0.4];
/** The least angle between two donors a turn may leave, in degrees: nearer, the two bonds read as one ligand's. */
const LEAST_BETWEEN = 45;
/** The least angle a turn may leave at a donor of two bonds, in degrees: a drawn one's is 120, or the 109 of its bends. */
const LEAST_BENT = 100;
/** How near two atoms of different ligands may come by a turn, in bonds, as ./namedWhereCrossed counts two atoms too near to be read apart. */
const TOO_NEAR = 0.5;
/** What rounding may take from an angle or a distance that stays as it was: a drawing and the same one moved are judged alike. */
const ROUNDED = 1e-6;
/** A name reads either way where its one bond is within this of upright, in degrees (lib/layout/names `namesLaid`). */
const UPRIGHT = 35;
/** How far to a side of its donor a metal lies, as the share of their bond, for an H on that side to stand between the two: past about 17 degrees. */
const TOWARDS = 0.3;
/** What a label inside a ring, or a metal's bond through one, counts for, in places labels lie: more than any drawing has of those. */
const IN_A_RING = 1000;
/** The most labels tried each way together. */
const MOST_LABELS = 3;

type Pt = { x: number; y: number };
/** A drawing as it is tried: every atom as the page draws it, where it is put and the way its label is put to read. */
type Placed = readonly Drawn[];
/** A drawing tried, and at how many places its labels lie (`lying`). */
type Tried = { at: Placed; lying: number };
/** Where a label comes too near something: the labels, by atom, and the two atoms of the line, where it is one. */
type Lies = { labels: number[]; line: number[] };
/** An atom with what may be turned about it: its neighbours, and those turned - each with all that hangs on it -, the smallest first. A metal's: its donors, and the ligands held by one atom; a donor's: a methyl on the N of a chelate. `stands`: a metal whose donors stay where they are, so that a ligand is turned about its donor alone. */
type Hub = { at: number; next: readonly number[]; metal: boolean; stands?: boolean; turned: readonly { by: number; atoms: ReadonlySet<number> }[] };

/** `m` with every label at a metal clear of the others and of the other ligands' bonds, in each of Meno's styles and in `style`; `m` itself where all are, or where nothing tried is clearer. `still`: no atom of it may move, its labels alone turned. A side the chemist set (`labelSide`) is read as they set it, whatever is tried. */
export const labelsClearAtMetals = (m: Model, style?: DrawingStyle, still = false): Model => atOnce(labelsClearing(m, style, still));

/** `labelsClearAtMetals`, a step at a time (utils/inTurns `Steps`): each a drawing judged in one style, so that a page of complexes goes on meanwhile. */
export function* labelsClearing(m: Model, style?: DrawingStyle, still = false): Steps<Model> {
  const metals = new Set(m.atoms.flatMap((a, i) => (isMetal(readAs(a)) ? [i] : [])));
  if (!metals.size) return m;
  // (the same drawing cleared before, whatever its atoms are numbered: a complex put down is laid out once whole and once more as the key lays it out)
  const place = new Map(m.atoms.map((a, i) => [a.id, i]));
  const text = JSON.stringify([
    m.atoms.map((a) => ({ ...a, id: 0 })),
    m.bonds.map((b) => ({ ...b, id: 0, a: place.get(b.a), b: place.get(b.b), ...(b.endpoints ? { endpoints: b.endpoints.map((e) => place.get(e)) } : {}) })),
    style ?? null,
    still,
  ]);
  let clear = cleared.get(text);
  cleared.delete(text);
  if (clear === undefined) {
    const now = yield* clearing(m, metals, style, still);
    clear = now === m ? null : now.atoms.map((a, i) => (a === m.atoms[i] ? null : { x: a.x, y: a.y, ...(a.reads ? { reads: a.reads } : {}) }));
  }
  cleared.set(text, clear);
  for (const k of cleared.keys()) if (cleared.size > CLEARED_KEPT) cleared.delete(k);
  if (!clear) return m;
  return {
    ...m,
    atoms: m.atoms.map((a, i) => {
      if (!clear[i]) return a;
      const { reads: _reads, ...rest } = a;
      return { ...rest, ...clear[i] };
    }),
  };
}

/**
 * How near something else a label at a metal may come, in bond lengths, before the two read as joined: a pixel at the size a drawing
 * prints, where a bond is 19 of them (14.4 points, 96 pixels to the inch) - DavePhos Pd G2's Cl, 0.027 from a corner of a cyclohexyl,
 * read as bonded to it there.
 */
export const JOINED_WITHIN = 0.05;

/** What the drawings cleared last came to, by all they are (`labelsClearing`): each atom that was moved or put to read another way, or null, none. */
const cleared = new Map<string, readonly ({ x: number; y: number; reads?: LabelSide } | null)[] | null>();
/** How many of them are kept: those of one complex put down. */
const CLEARED_KEPT = 16;
/** Lets go of them. */
export const forgetCleared = (): void => cleared.clear();

/** `labelsClearing` of a drawing with metals (`metals`, by their places), worked out. */
function* clearing(m: Model, metals: ReadonlySet<number>, style: DrawingStyle | undefined, still: boolean): Steps<Model> {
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
  /** The places `keys` say (lib/layout/labelsRead) that are a metal's own, a donor's or a label's turned here with anything, or any other's of another ligand. */
  const ours = (at: Placed, keys: ReadonlySet<string>): Lies[] =>
    [...keys].flatMap((k) => {
      const [labels, line] = [k.split("/")[0], k.split("/")[1] ?? ""].map((p) => (p ? p.split(/[~-]/).map(Number) : []));
      return labels.some((a) => ofMetal(a) || at[a].reads !== given[a].reads) || new Set([...labels, ...line].map((a) => ligand[a])).size > 1 ? [{ labels, line }] : [];
    });
  /** Where a label comes within `within` of something in style `as`, and where one reads on into another. */
  const near = (at: Placed, within: number, as: LayoutOptions): Lies[] => ours(at, labelsLandingIn(at, bonds, as, String, within, undefined, within));
  const readOn = (at: Placed, as: LayoutOptions): Lies[] => ours(at, labelsReadingOn(at, bonds, as));
  const lies = function* (at: Placed, as: LayoutOptions): Steps<Lies[]> {
    const close = near(at, JOINED_WITHIN, as);
    yield;
    return [...close, ...readOn(at, as)];
  };
  const rings = closedRings(m);
  const labelled = given.flatMap((a, i) => (a.el !== "C" && a.el !== "*" && m.atoms[i].z == null ? [i] : []));
  const ofMetals = bonds.flatMap((b) => ([b.a1, b.a2].some((i) => metals.has(i)) && [b.a1, b.a2].every((i) => given[i].el !== "*") ? [[b.a1, b.a2] as const] : []));
  /** Where a label stands inside a ring of another ligand, and where a metal's bond runs through a ring: the same in every style. */
  const inRings = (at: Placed): Lies[] => [
    ...insideRings(at, labelled, rings).flatMap(({ atom, ring }) => (ligand[atom] === ligand[ring[0]] ? [] : [{ labels: [atom], line: [...ring] }])),
    ...throughRings(at, ofMetals, rings).map(({ bond, edge }) => ({ labels: bond.filter((i) => !metals.has(i)), line: edge })),
  ];
  // (the style it lies in at the most places asked first: what lies there is not asked of in the others)
  const styles: { as: LayoutOptions; touching: Lies[] }[] = [];
  for (const s of [...STYLE_PRESETS.map((p) => p.style), ...(style && !STYLE_PRESETS.some((p) => p.style === style) ? [style] : [])]) {
    const as = editorLayoutOptions(s, { minLinePx: 0, ownCuts: false });
    styles.push({ as, touching: yield* lies(given, as) });
    yield;
  }
  styles.sort((p, q) => q.touching.length - p.touching.length);
  const lyingAt = function* (at: Placed): Steps<Lies[]> {
    const all = inRings(at);
    for (const { as } of styles) {
      all.push(...(yield* lies(at, as)));
      yield;
    }
    return all;
  };
  const was = [...inRings(given), ...styles.flatMap((s) => s.touching)];
  if (!was.length) return m;
  /** The ways the bonds of `a` leave it, as unit vectors. */
  const waysOf = (at: Placed, a: number): Pt[] =>
    next[a].map((b) => {
      const d = ownMath.hypot(at[b].x - at[a].x, at[b].y - at[a].y) || 1;
      return { x: (at[b].x - at[a].x) / d, y: (at[b].y - at[a].y) / d };
    });
  /** The donors whose H may be put on another side: an N's, an O's, as Meno has them drawn. */
  const withH = [...donors].filter((a) => hydrogens[a] > 0 && !metals.has(a) && !isName(given[a].el) && given[a].el !== "C" && !m.atoms[a].labelSide && m.atoms[a].z == null);
  /** How many of those have it on the side their metal is: over the N of PCy3 Pd G3, H2 stands before the Pd. */
  const towards = (at: Placed): number =>
    withH.filter((a) => {
      const ways = waysOf(at, a);
      const { reads } = at[a];
      const h = hydrogenSpot(ways, reads && rowSideFree(ways, reads) ? reads : undefined);
      const long = ownMath.hypot(h.x, h.y);
      return ways.some((w, k) => metals.has(next[a][k]) && (w.x * h.x + w.y * h.y) / long >= TOWARDS);
    }).length;
  /** At how many places labels lie, over the styles: nearer something than the room the page keeps round a label, once more where they touch it, and twice where they read on into another; and once for an H on its metal's side; and more than all of these for each label in a ring, or metal's bond through one, in no style read as it is meant. As soon as that is no fewer than `most`, that is said. */
  const lying = function* (at: Placed, most = Infinity): Steps<number> {
    let n = towards(at) + IN_A_RING * inRings(at).length;
    if (n >= most) return n;
    for (const { as } of styles) {
      // (what is soonest found first)
      n += 2 * readOn(at, as).length;
      if (n >= most) break;
      yield;
      const close = near(at, LABEL_CLEARANCE, as).length;
      n += close;
      yield;
      if (close && n < most) n += near(at, JOINED_WITHIN, as).length;
      if (n >= most) break;
    }
    return n;
  };
  /** The other ways the label of `a` may be put to read where the drawing is `at`: a name's other way on an upright bond; an H beside its symbol, under or over it, where no bond goes. */
  const sidesOf = (at: Placed, a: number): LabelSide[] => {
    const { el, reads } = at[a];
    if (m.atoms[a].z != null || metals.has(a) || el === "*") return [];
    const ways = waysOf(at, a);
    const upright = ways.length === 1 && Math.abs(ways[0].x) <= ownMath.sin((UPRIGHT * Math.PI) / 180);
    const all: LabelSide[] = isName(el) ? (upright ? ["left", "right"] : []) : hydrogens[a] > 0 && el !== "C" ? ["left", "right", "below", "above"] : [];
    return all.filter((s) => s !== reads && rowSideFree(ways, s));
  };
  /** The clearest reading of `labels` where the drawing is `at`, clearer than `than`: the fewest of them turned. */
  const readBest = function* (at: Placed, labels: readonly number[], than: number): Steps<Tried | null> {
    let ways = [{ at, turned: 0 }];
    for (const a of labels.slice(0, MOST_LABELS)) {
      const sides = sidesOf(at, a);
      ways = ways.flatMap((w) => [w, ...sides.map((reads) => ({ at: w.at.map((x, i) => (i === a ? { ...x, reads } : x)), turned: w.turned + 1 }))]);
    }
    let best: Tried | null = null;
    for (const w of ways.sort((p, q) => p.turned - q.turned)) {
      const n: number = yield* lying(w.at, best?.lying ?? than);
      if (n < (best?.lying ?? than)) best = { at: w.at, lying: n };
      if (!n) break;
    }
    return best;
  };
  const labelsIn = (places: readonly Lies[]) => [...new Set(places.flatMap((p) => p.labels))].sort((p, q) => Number(ofMetal(q)) - Number(ofMetal(p)));
  let now: Tried = { at: given, lying: yield* lying(given) };
  // (first the labels alone, which moves nothing: where that leaves each the room the page keeps round a label, no more is asked)
  const read = yield* readBest(given, labelsIn(was), now.lying);
  if (read) now = read;
  const round = still || !now.lying ? [] : [...metals].flatMap((i) => hubsRound(m, next, ligand, metals, i));
  /** The drawings with one ligand of those that lie at `left` moved from where it is in `from`, by `deg` degrees: turned about the metal, or set out along its bond as far as that turn would carry it. */
  const movedAt = (from: Placed, left: readonly Lies[], deg: number): Placed[] => {
    const of = new Set(left.flatMap((p) => [...p.labels, ...p.line]));
    return round.flatMap((hub) =>
      hub.turned.flatMap(({ by, atoms }) => {
        if (![...atoms, ...(hub.metal ? [] : [hub.at])].some((a) => of.has(a))) return [];
        // (about the metal; and what one atom of it is bound by - a mesylate's S on its O - about that atom)
        const bent = hub.metal && next[by].length === 2 && atoms.size > 1 ? next[by].find((a) => a !== hub.at) : undefined;
        const turns = [...(hub.stands ? [] : [hub.at]), ...(bent == null ? [] : [by])].flatMap((about) => [deg, -deg].map((t) => turnedAbout(from, about, atoms, t)));
        const out = hub.metal && !hub.stands ? (deg * Math.PI * reach(from, hub.at, by)) / 180 : Infinity;
        return [...turns.filter((at) => bent == null || between(at[by], at[hub.at], at[bent]) >= LEAST_BENT - ROUNDED), ...(out <= MOST_OUT ? [setOut(from, hub.at, by, atoms, out)] : [])].filter((at) => roomFor(at, from, hub, by, atoms, bonds));
      }),
    );
  };
  /** The first drawing with a ligand moved, as little as does it, that has every label clear, its labels read the way that does. */
  const firstClear = function* (from: Placed): Steps<Tried | null> {
    const left = yield* lyingAt(from);
    const labels = labelsIn(left);
    for (const deg of TURNS) {
      for (const at of movedAt(from, left, deg)) {
        yield;
        const clear = yield* readBest(at, labels, 1);
        if (clear) return clear;
      }
    }
    return null;
  };
  // (else a ligand of those that touch moved; and then the metal set out from its chelate with all else on it - the N-Pd bond as long as the others -, and a ligand moved from there)
  const out = !round.length ? [] : [...metals].flatMap((i) => chelatesOf(m, next, ligand, metals, i)).flatMap((c) => METAL_OUT.map((by) => metalOut(given, c.at, c.donors, c.rest, by)).filter((at) => clearOf(at, given, c.rest, c.donors, c.at, bonds)));
  yield;
  let clear = round.length ? yield* firstClear(given) : null;
  for (const at of out) clear ??= (yield* readBest(at, labelsIn(yield* lyingAt(at)), 1)) ?? (yield* firstClear(at));
  if (clear) now = clear;
  // (none clear: the fewest places left, with a ligand moved, and another after it)
  else if (round.length) {
    let from: Tried = { at: given, lying: yield* lying(given) };
    for (let pass = 0; pass < 2; pass++) {
      const left = yield* lyingAt(from.at);
      if (!left.length) break;
      const start = from;
      for (const deg of TURNS) {
        for (const at of movedAt(start.at, left, deg)) from = (yield* readBest(at, labelsIn(left), from.lying)) ?? from;
        yield;
      }
      if (from === start) break;
    }
    if (from.lying < now.lying) now = from;
    // (and the metal set out, its labels read the best way there, where that leaves fewer)
    for (const at of out) now = (yield* readBest(at, labelsIn(yield* lyingAt(at)), now.lying)) ?? now;
  }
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

/** Whether metal `at` stays as it is drawn: one in space, or with a wedge on it. A bond that says nothing of one - as those of a SMILES do - has none. */
function staysDrawn(m: Model, at: number): boolean {
  const { id, z } = m.atoms[at];
  return z != null || m.bonds.some((b) => b.stereo && b.stereo !== "none" && (b.a === id || b.b === id));
}

/**
 * Metal `at` with the ligands that may be turned about it: those bound by one atom, to it alone, with nothing of them drawn in space; and the
 * donors of a chelate with a methyl or the like on them, or a Ph by its name, that may be turned about its donor. None at a metal drawn in
 * space, or with a wedge on it. Of six donors none is turned about the metal or set out from it, on the three lines they stand on; what is
 * on a chelate's donor is still turned about that, and the metal set out from the chelate (`chelatesOf`), as from the dppp whose Ph stood
 * on a Cl. Four donors that are each a ligand of its own stand as an X or a cross for their own sake
 * (docs/LAYOUT-2D.md, *At an atom in no ring*): what is on one of them is turned about it, and no donor about the metal (`stands`).
 */
function hubsRound(m: Model, next: readonly (readonly number[])[], ligand: readonly number[], metals: ReadonlySet<number>, at: number): Hub[] {
  const donors = next[at];
  if (staysDrawn(m, at)) return [];
  const stands = donors.length > 3 && new Set(donors.map((d) => ligand[d])).size === donors.length;
  const turned = donors.flatMap((by) => {
    const atoms = new Set(ligand.flatMap((l, a) => (l === ligand[by] ? [a] : [])));
    const bound = [...atoms].flatMap((a) => next[a].filter((b) => !atoms.has(b)));
    return bound.length === 1 && [...atoms].every((a) => m.atoms[a].z == null && m.atoms[a].el !== "*") ? [{ by, atoms }] : [];
  });
  const held = donors.filter((d) => m.atoms[d].z == null && !metals.has(d) && donors.some((o) => o !== d && ligand[o] === ligand[d]));
  const ends = held.map((d) => ({ at: d, next: next[d], metal: false, turned: next[d].filter((a) => next[a].length === 1 && m.atoms[a].z == null).map((a) => ({ by: a, atoms: new Set([a]) })) }));
  const about = donors.length > 5 ? [] : [{ at, next: donors, metal: true, stands, turned: turned.sort((p, q) => p.atoms.size - q.atoms.size) }];
  return [...about, ...ends.filter((h) => h.turned.length)];
}

/** The chelates of metal `at` that it may be set out from, each its donors and all that hangs on the metal but the chelate - the metal too -: none that another way joins to the rest, nor one with a part drawn in space or bound by a ring's face. */
function chelatesOf(m: Model, next: readonly (readonly number[])[], ligand: readonly number[], metals: ReadonlySet<number>, at: number): { at: number; donors: number[]; rest: ReadonlySet<number> }[] {
  if (staysDrawn(m, at)) return [];
  return [...new Set(next[at].filter((d) => !metals.has(d)).map((d) => ligand[d]))].flatMap((l) => {
    const donors = next[at].filter((d) => ligand[d] === l);
    const rest = new Set([at]);
    for (const a of rest) for (const b of next[a]) if (ligand[b] !== l) rest.add(b);
    const joined = [...rest].some((a) => a !== at && next[a].some((b) => ligand[b] === l));
    const flat = ligand.every((k, a) => (k !== l && !rest.has(a)) || (m.atoms[a].z == null && m.atoms[a].el !== "*"));
    return donors.length === 2 && !joined && flat ? [{ at, donors, rest }] : [];
  });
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

/** How far apart two atoms stand. */
const reach = (at: Placed, a: number, b: number): number => ownMath.hypot(at[a].x - at[b].x, at[a].y - at[b].y) / NOMINAL_BOND_LENGTH;

/** The drawing with `atoms` moved by `by` bonds the way `dx`, `dy` points. */
function movedBy(at: Placed, atoms: ReadonlySet<number>, dx: number, dy: number, by: number): Placed {
  const s = (by * NOMINAL_BOND_LENGTH) / (ownMath.hypot(dx, dy) || 1);
  return at.map((a, i) => (atoms.has(i) ? { ...a, x: a.x + dx * s, y: a.y + dy * s } : a));
}

/** The drawing with the ligand `atoms` set `by` bonds further out along the bond from atom `c` to its `donor`. */
const setOut = (at: Placed, c: number, donor: number, atoms: ReadonlySet<number>, by: number): Placed => movedBy(at, atoms, at[donor].x - at[c].x, at[donor].y - at[c].y, by);

/** The drawing with the metal `c`, and the `rest` on it, set out from the two `donors` of a chelate, straight away from the middle between them, till its bonds to them are `by` longer in the middle. */
function metalOut(at: Placed, c: number, [p, q]: readonly number[], rest: ReadonlySet<number>, by: number): Placed {
  const [dx, dy] = [at[c].x - (at[p].x + at[q].x) / 2, at[c].y - (at[p].y + at[q].y) / 2];
  const long = (o: Placed) => (reach(o, c, p) + reach(o, c, q)) / 2;
  let [low, high] = [0, 3 * by];
  for (let k = 0; k < 30; k++) {
    const mid = (low + high) / 2;
    if (long(movedBy(at, new Set([c]), dx, dy, mid)) < long(at) + by) low = mid;
    else high = mid;
  }
  return movedBy(at, rest, dx, dy, high);
}

/** Whether what hangs on `by`, `atoms`, turned about `hub` or set out from it from where it `was`, has room there: `by` apart from the hub's other neighbours, a metal's same donors across, and `clearOf` the rest. */
function roomFor(at: Placed, was: Placed, hub: Hub, by: number, atoms: ReadonlySet<number>, bonds: readonly DrawnBond[]): boolean {
  const c = hub.at;
  if (hub.next.some((d) => d !== by && between(at[c], at[d], at[by]) < LEAST_BETWEEN - ROUNDED)) return false;
  const angle = (p: Placed, d: number) => ownMath.atan2(p[d].y - p[c].y, p[d].x - p[c].x);
  const across = (p: Placed) => String(pairingDrawn(hub.next.map((d) => angle(p, d))));
  if (hub.metal && hub.next.length === 4 && across(at) !== across(was)) return false;
  return clearOf(at, was, atoms, [c], by, bonds);
}

/** Whether `atoms`, moved from where they `was`, lie clear of the rest: no bond of theirs over another, and none of them by an atom that it was not by - `held`, that `by` of theirs is bound to, apart. */
function clearOf(at: Placed, was: Placed, atoms: ReadonlySet<number>, held: readonly number[], by: number, bonds: readonly DrawnBond[]): boolean {
  const mine = bonds.filter((b) => atoms.has(b.a1) || atoms.has(b.a2));
  const others = bonds.filter((b) => !atoms.has(b.a1) && !atoms.has(b.a2));
  const meet = (b: DrawnBond, o: DrawnBond) => b.a1 === o.a1 || b.a1 === o.a2 || b.a2 === o.a1 || b.a2 === o.a2;
  if (mine.some((b) => others.some((o) => !meet(b, o) && segmentsCross(at[b.a1], at[b.a2], at[o.a1], at[o.a2])))) return false;
  return [...atoms].every((a) => at.every((_, b) => atoms.has(b) || (a === by && held.includes(b)) || reach(at, a, b) >= Math.min(TOO_NEAR, reach(was, a, b)) - ROUNDED));
}
