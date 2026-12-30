/**
 * *Draw as chair* (docs/EDITOR-2D.md, *Projections*): a flat drawing's six-membered ring drawn as a chair of the tool's - its ring on the
 * solid's places (`chairDrawing`), each group moved onto the free position that states the configuration the flat drawing states, the rest
 * of each group carried with it as drawn, turned as its bond to the ring turns (`turnedWith`): a centre off the ring, its wedges kept,
 * reads as it did. The configuration is the one the reader reads from the flat drawing (Brecher 2006, ST-0.3, ST-1.10);
 * nothing else is taken from it. Pure: the model in, the atoms and bonds to change out.
 *
 * Which of the two chairs is drawn is no rule of any text: it is this tool's convention, by the KIND of each group - the atom bound to
 * the ring (`groupKind`), ordered after published conformational energies (A-values), with no value of them here - the first of: fewer
 * axial tertiary alkyl groups (a carbon of four single bonds whose three other neighbours are carbons: an axial tert-butyl costs more
 * than two small groups axial); fewer groups axial; the axial groups' kinds, largest first, the smaller axial; their sizes by their
 * non-hydrogen atoms; the group whose first atom ranks lowest in the canonical order equatorial. So cis-4-tert-butylcyclohexanol and its
 * tosylate both have the tert-butyl equatorial. Of the twelve ways round it can be seen, it lies the way the fewest of its groups' bonds
 * cross a bond of the ring; then with two groups that stand 1,4 at the chair's two ends (`ringCrossed`, `atTheEnds`; asked of the one ring
 * of its structure this tool draws: with a second, how the two lie at their link comes first); then as near to the flat drawing as it can,
 * a tie to form 1 (ST-3.1: from above and from the right). A pyranose's ring - its ring O beside a carbon that carries an O outside
 * the ring, on a single bond - lies with that O at the back and that carbon at the right-hand end (McNaught 1996, 2-Carb-7, Chart III), in
 * either chair: so a pyranose in its 1C4 chair is the picture with its up end at the right, not form 1. The chart draws it so; it is not to
 * be mended to form 1. Where both carbons beside the ring O carry one (a 2,6-dialkoxyoxane), that rule does not choose, and the ring lies
 * as any other. *Flip chair* draws the other chair; 3D never takes the drawn conformation.
 *
 * Offered on a single saturated six-ring in this build: no ring fused, spiro or bridged on it, no double bond at its atoms, no depth yet.
 * Not offered where the ring has stereocentres and the drawing gives the configuration of none (ST-3.2: a perspective drawing states the
 * configuration of every centre with no wavy bond; one wholly unknown is drawn flat). A ring centre the drawing leaves open keeps it open:
 * its group equatorial, on a wavy bond. The ring atoms that can be centres are the core's (lib/chem/perception/stereo/candidates): a ring P,
 * or a sulfoxide's S, keeping its configuration by its lone pair, as a carbon does; a protonated amine's N, turning over as its amine's,
 * none. A ring carbon whose wedges state no centre of the compound (a wedge and a hash on a
 * gem-dimethyl, on an oxane's C-4) has its groups on the faces they are drawn on, and one drawn plain is read as no centre in the chair: the
 * chair says, atom by atom, what the flat drawing says - as the page's guard reads them, which is asked before the item is offered.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { aromaticIn } from "../../../../lib/chem/aromaticity";
import { implicitHydrogens } from "../../../../lib/chem/molecule";
import { segmentsCross } from "../../../../lib/layout/geometry";
import { smallestRings } from "../../../../lib/layout/rings";
import { chairFaults, chairsPlaced, GROUP_TURN, linkAngleHeld, type ChairPicture } from "../../../../lib/layout/chairTurns";
import { isName } from "../../../../lib/layout/names";
import { readAs } from "../chem/drawing";
import { identityText } from "../../../../lib/chem/identity";
import { canonicalRanks } from "../../../../lib/layout/canonical";
import type { Tetrahedral } from "../../../../lib/layout/stereo";
import { stereoOf } from "../chem/stereoOf";
import { sameStereo } from "../chem/sameStereo";
import { heldSaying } from "../chem/heldGroup";
import { identityInputOf, identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import type { Atom, Bond, Model } from "../store/types";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { candidates } from "../../../../lib/chem/perception/stereo/candidates";
import { hydrogensFolded, plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import { chairWays, groupKind as coreGroupKind } from "../../../../lib/chem/perception/chairChoice";
import type { ChemGraph } from "../../../../lib/chem/perception/graph";
import { chairDrawing, chairOf, chairsIn, chairSide, FIRST_FORM, placeHeld, ringAlone, seenPlaces, turnedWith, type ChairDrawing } from "./chair";

/** A group's kind on a ring (the core's `groupKind`), asked of a drawing by atom id: `aromatic` the aromatic atoms' ids. */
export function groupKind(part: Model, x: number, ring: number, aromatic: ReadonlySet<number>): number {
  const { graph, index } = graphOf(part);
  return coreGroupKind(graph, index.get(x) ?? -1, index.get(ring) ?? -1, new Set([...aromatic].flatMap((id) => (index.has(id) ? [index.get(id)!] : []))));
}

/** A drawing's structure as the core reads it, by atom index, and each atom id's index: its elements and bonds, the drawing's order kept. */
export function graphOf(part: Model): { graph: ChemGraph; index: Map<number, number> } {
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const bonds = part.bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [{ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }] : []));
  // (an atom with an unpaired electron given its H as its bonds and that leave: the core counts none for it)
  const count = (id: number) => part.bonds.filter((b) => b.a === id || b.b === id).length;
  const atoms = part.atoms.map((a) => ({ el: readAs(a), ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { hs: implicitHydrogens(a.el, count(a.id), a.charge ?? 0, a.radical) } : {}) }));
  return { graph: { atoms, bonds }, index };
}

/** The sugar unit (the core's `Facts.sugars`) a ring of a drawing is, by atom id: none where it is none. */
function sugarUnitOf(part: Model, ring: readonly number[]): { o: number; c1: number } | null {
  const { graph, index } = graphOf(part);
  const sugars = factsOf(graph).sugars;
  const k = sugars.unitAt.get(index.get(ring[0])!);
  if (k == null) return null;
  const unit = sugars.units[k];
  if (!ring.every((id) => unit.atoms.includes(index.get(id)!))) return null;
  return { o: part.atoms[unit.o].id, c1: part.atoms[unit.c1].id };
}

/**
 * The sugars' chairs of a drawing other than at `ring` - each a sugar unit (`read`: the drawing with its labels drawn out) drawn as a chair,
 * its atom ids from C-1 round to its ring O, last - as Clean-up's chairs are given (lib/layout/chairTurns).
 */
function chairsBefore(now: Model, read: Model, ring: readonly number[]): number[][] {
  return chairsIn(now, new Set(now.atoms.map((a) => a.id))).flatMap((r) => {
    if (r.some((id) => ring.includes(id))) return [];
    const unit = sugarUnitOf(read, r);
    if (!unit) return [];
    const from = r.indexOf(unit.c1);
    const way = r[(from + 1) % 6] === unit.o ? -1 : 1;
    return [r.map((_, i) => r[(from + way * i + 6) % 6])];
  });
}

/**
 * How far, in degrees, the bond to each group of the chairs `rings` stands off its place (chair `placeHeld`), by the atom's index in
 * `now` (`at2`), the way chairTurns counts a turn: none drawn off it by more than Meno reads a bond on its place by - such a group is never
 * turned (an infinite turn).
 */
function offPlacesOf(now: Model, rings: readonly (readonly number[])[], at2: ReadonlyMap<number, number>): (number | undefined)[] {
  const out = new Array<number | undefined>(now.atoms.length).fill(undefined);
  const pos = new Map(now.atoms.map((a) => [a.id, a]));
  const near = (x: number) => now.bonds.flatMap((b) => (b.a === x ? [b.b] : b.b === x ? [b.a] : []));
  for (const ring of rings) {
    const found = chairOf(now, ring);
    if (!found) continue;
    const drawn = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 1, length: found.scale });
    for (const r of ring) {
      for (const g of near(r)) {
        if (ring.includes(g)) continue;
        const [p, q] = [pos.get(r)!, pos.get(g)!];
        const seen = placeHeld(drawn, found.index.get(r)!, p, q);
        const v = { x: q.x - p.x, y: q.y - p.y };
        const w = seen?.direction;
        out[at2.get(g)!] = w ? (Math.atan2(w.x * v.y - w.y * v.x, w.x * v.x + w.y * v.y) * 180) / Math.PI : Infinity;
      }
    }
  }
  return out;
}

/** What *Draw as chair* changes: the atoms moved (with their depth and flags) and the bonds whose look changes, whole. */
export type FromFlat = { atoms: Atom[]; bonds: Bond[] };

/** Why *Draw as chair* is not offered on a ring that is otherwise one it would draw: its configuration is not drawn. */
export const NOT_DRAWN = "Its configuration is not drawn: a chair would state one.";

/** `model` with what *Draw as chair* changes put in, by id, the groups its labels hold saying what they said (chem/heldGroup). */
export function withChair(model: Model, made: FromFlat): Model {
  const atoms = new Map(made.atoms.map((a) => [a.id, a]));
  const bonds = new Map(made.bonds.map((b) => [b.id, b]));
  return heldSaying(model, { ...model, atoms: model.atoms.map((a) => atoms.get(a.id) ?? a), bonds: model.bonds.map((b) => bonds.get(b.id) ?? b) });
}

/** What is said where drawing a ring as a chair would have changed the compound: Meno's fault, nothing changed. */
export const CHAIR_CHANGED = "Drawing it as a chair would have changed the compound, so nothing was changed. That is a fault in Meno, not in the drawing.";

/** The six-membered rings through atom `id` of a drawing, each as atom ids in order round it. */
function sixRingsThrough(model: Model, id: number): number[][] {
  const near = new Map<number, number[]>();
  for (const b of model.bonds) {
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  const found = new Map<string, number[]>();
  const walk = (path: number[]) => {
    const last = path[path.length - 1];
    for (const n of near.get(last) ?? []) {
      if (path.length === 6 && n === id) found.set([...path].sort((p, q) => p - q).join(","), [...path]);
      else if (path.length < 6 && !path.includes(n)) walk([...path, n]);
    }
  };
  walk([id]);
  return [...found.values()];
}

/** The ring of the drawing's flat six-ring through `id` that *Draw as chair* would draw: none where there is none it can (see the module). */
export function flatRingOf(model: Model, id: number): number[] | null {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const rings = sixRingsThrough(model, id);
  if (rings.length !== 1) return null;
  const ring = rings[0];
  const inRing = new Set(ring);
  if (ring.some((r) => at.get(r)?.z != null)) return null;
  // (every bond at a ring atom single: a cyclohexanone's C=O or a cyclohexene's C=C is not in this build)
  if (model.bonds.some((b) => (inRing.has(b.a) || inRing.has(b.b)) && b.order !== 1)) return null;
  if (!ringAlone(model, ring)) return null;
  return ring;
}

/** The atoms and bonds of the structure holding `ring`, and the ring's centres: those the drawing gives, and those it leaves open. */
function centresOf(part: Model, ring: readonly number[]): { given: Map<number, Tetrahedral>; open: Set<number>; ranks: Map<number, number> } {
  const { input } = identityInputOf(part);
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const near = (i: number) => input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  // (each ring atom that can be a centre, as the core has it - lib/chem/perception/stereo/candidates: four groups, or three and a lone
  //  pair it keeps, a ring P or a sulfoxide's S as a carbon - asked of the structure with its plain hydrogens counted on their atoms, as
  //  identity reads it; with no configuration read, given one, to ask whether it is a centre: its implicit H last, a lone pair understood)
  const folded = plainHydrogenAtoms(input);
  const inputAt: number[] = [];
  input.atoms.forEach((_, i) => folded[i] || inputAt.push(i));
  const centres = new Set(candidates(hydrogensFolded(input)).flatMap((c) => (c.kind === "centre" ? [inputAt[c.at]] : [])));
  const trial = new Map<number, Tetrahedral>();
  for (const id of ring) {
    const i = index.get(id)!;
    if (input.atoms[i].tetra || !centres.has(i)) continue;
    trial.set(i, { neighbours: [...near(i), ...(input.atoms[i].hs ? [-1] : [])], volume: 1 });
  }
  const asked = { ...input, atoms: input.atoms.map((a, i) => (trial.has(i) ? { ...a, tetra: trial.get(i)! } : a)) };
  // (the ring's centres: every configuration, drawn or tried, kept but one that sets nothing - turned over, the rest held, the
  //  structure's identity the same, as identity's own fill reads it - taken out ONE at a time, in canonical order, and the rest asked
  //  again: in cis,trans-1,3,5-trimethylcyclohexane either carbon of the two alike may be turned alone, not both)
  const rank = canonicalRanks(input);
  const setsSomething = (g: typeof input, i: number) =>
    identityText({ ...g, atoms: g.atoms.map((a, k) => (k === i ? { ...a, tetra: { ...a.tetra!, volume: a.tetra!.volume === 1 ? -1 : 1 } } : a)) }) !== identityText(g);
  const order = ring.map((id) => index.get(id)!).sort((p, q) => rank[p] - rank[q] || p - q);
  let kept: typeof input = asked;
  for (;;) {
    const idle = order.find((i) => kept.atoms[i].tetra && !setsSomething(kept, i));
    if (idle == null) break;
    kept = { ...kept, atoms: kept.atoms.map(({ tetra, ...a }, k) => (k === idle || !tetra ? a : { ...a, tetra })) };
  }
  const given = new Map<number, Tetrahedral>();
  const open = new Set<number>();
  for (const id of ring) {
    const i = index.get(id)!;
    if (!kept.atoms[i].tetra) continue;
    if (trial.has(i)) open.add(id);
    else {
      // (its neighbours by atom id, an implicit H -1, as the drawing's ids go)
      const t = input.atoms[i].tetra!;
      given.set(id, { ...t, neighbours: t.neighbours.map((n) => (n < 0 ? n : part.atoms[n].id)) });
    }
  }
  return { given, open, ranks: new Map(part.atoms.map((a, i) => [a.id, rank[i]])) };
}

/** A way of drawing the ring as a chair: which chair, which form, which ring atom stands at which of the solid's atoms, and how good it is. */
type Way = { d: ChairDrawing; at: Map<number, number>; places: Map<number, { x: number; y: number; z: number }>; wavy: number[]; key: number[] };

/**
 * Whether *Draw as chair* is offered on the flat six-ring through atom `id` of the structure `part` - what `chairFromFlat` asks before it
 * draws, and no more: the ring and its centres where it is; why not where the ring has centres and none is given (`NOT_DRAWN`); none where
 * the tool does not draw this ring. What a menu reads as it opens, the chair drawn only once the row is chosen.
 */
export function chairAsked(
  part: Model,
  id: number,
  held: ReadonlySet<number> = new Set(part.atoms.filter((a) => a.z != null).map((a) => a.id)),
): { ring: number[]; given: Map<number, Tetrahedral>; open: Set<number>; ranks: Map<number, number> } | { refused: string } | null {
  const ring = flatRingOf(part, id);
  if (!ring || ring.some((r) => held.has(r))) return null;
  const { given, open, ranks } = centresOf(part, ring);
  if (!given.size && open.size) return { refused: NOT_DRAWN };
  return { ring, given, open, ranks };
}

/**
 * *Draw as chair* on the flat six-ring through atom `id` of the structure `part`: the atoms and bonds that change, the compound the same; a
 * line saying why where the ring has centres and none is given (`NOT_DRAWN`); none where the tool does not draw this ring (see the module).
 * `held`: the atoms of the structure that hold a projection already - a chair drawn before on another of its rings, by their depth, or a
 * ring drawn by hand in perspective - none of them the ring's own; what hangs from a group of the ring and holds one of them is moved
 * along whole, never turned with its bond, so that it stays the projection it is (`heldSides`). Unset: the atoms drawn with depth.
 */
export function chairFromFlat(part: Model, id: number, held: ReadonlySet<number> = new Set(part.atoms.filter((a) => a.z != null).map((a) => a.id))): FromFlat | { refused: string } | null {
  const asked = chairAsked(part, id, held);
  if (!asked || "refused" in asked) return asked;
  const { ring, given, open, ranks } = asked;
  // (what the drawing's wedges say at each ring atom, by atom id, centre or not: at a carbon whose two groups are alike - a gem-dimethyl - or
  //  that the ring makes no centre - an oxane's C-4 - they state no configuration of the compound, but which group is up is drawn, and kept)
  const drawnSays = stereoOf(part);
  const said = drawnSays.centres;
  // (the ring atoms the chair is read at as centres: those whose configuration the flat drawing states or leaves open, and each CH2, which
  //  is none however it is read - a ring carbon whose groups make no centre and drawn plain states none in the chair either)
  const stated = new Set(ring.filter((r) => given.has(r) || open.has(r) || said.has(r) || (drawnSays.hydrogens.get(r) ?? 0) >= 2));
  const at = new Map(part.atoms.map((a) => [a.id, a]));
  const inRing = new Set(ring);
  const near = (x: number) => part.bonds.flatMap((b) => (b.a === x ? [b.b] : b.b === x ? [b.a] : []));
  const groups = new Map(ring.map((r) => [r, near(r).filter((n) => !inRing.has(n))]));
  // (what hangs from each group's first atom, the ring left out: carried with it as drawn)
  const hanging = (from: number, first: number): number[] => {
    const out = [first];
    const seen = new Set([from, first]);
    for (let h = 0; h < out.length; h++) {
      for (const n of near(out[h])) {
        if (seen.has(n) || inRing.has(n)) continue;
        seen.add(n);
        out.push(n);
      }
    }
    return out;
  };
  // (the groups whose side holds a projection already - another ring drawn as a chair before, a sugar's next unit - each moved along whole,
  //  never turned: the one holding the most of it stays where it is, the new chair set beside it, its bond to it on the chair's place)
  const sides = heldSides(ring, groups, hanging, held, ranks);
  // (a group typed as a label - tBu, iPr, Ph, OMe - read as the atoms it holds: its size and kind are its structure's, its first atom keeping
  //  its id; what moves is the drawing's)
  const read = labelsDrawnOut(part);
  const middle = { x: ring.reduce((s, r) => s + at.get(r)!.x, 0) / 6, y: ring.reduce((s, r) => s + at.get(r)!.y, 0) / 6 };
  const ringBonds = ring.map((r, i) => Math.hypot(at.get(r)!.x - at.get(ring[(i + 1) % 6])!.x, at.get(r)!.y - at.get(ring[(i + 1) % 6])!.y));
  const length = ringBonds.reduce((s, l) => s + l, 0) / 6 || NOMINAL_BOND_LENGTH;
  // (a pyranose's ring - a sugar unit, as the core has it (lib/chem/perception/sugars): its ring O, and C-1 - the structure's own, its
  //  labels drawn out; none where the ring is no unit, a 2,6-dialkoxyoxane: laid as any other ring)
  const unit = sugarUnitOf(read, ring);
  const ringO = unit ? [unit.o] : [];
  const c1 = unit?.c1;
  // (each group's kind, by the atom bound to the ring: the core's aromatic rule asked of the structure's rings)
  const index = new Map(read.atoms.map((a, i) => [a.id, i]));
  const readGraph = graphOf(read).graph;
  const aromatic = aromaticIn(readGraph.atoms, readGraph.bonds, smallestRings(read.atoms.length, readGraph.bonds.map((b) => [b.a, b.b] as const)));
  // (still tied, the group whose first atom ranks lowest in the canonical order equatorial)
  const allGroups = [...groups.values()].flat();
  const lowest = allGroups.length ? allGroups.reduce((m, g) => (ranks.get(g)! < ranks.get(m)! ? g : m)) : undefined;
  // (which group of each ring atom goes axial in each of the two chairs, and how good each chair is: the core's one rule, asked of the
  //  structure - its labels drawn out - and the configuration the flat drawing states; by atom index there)
  const toIndex = (id: number) => (id < 0 ? id : index.get(id)!);
  const centres = new Map<number, Tetrahedral>();
  for (const r of ring) {
    const t = given.get(r) ?? (open.has(r) ? undefined : said.get(r));
    if (t) centres.set(toIndex(r), { ...t, neighbours: t.neighbours.map(toIndex) });
  }
  const chairs = chairWays(readGraph, ring.map(toIndex), { centres, open: new Set([...open].map(toIndex)) }, {
    aromatic,
    ...(lowest != null ? { lowest: toIndex(lowest) } : {}),
  });
  if (!chairs) return null;
  const idOf = (i: number) => read.atoms[i].id;
  // (the ring atoms, by the first of each two that face each other - 1 and 4 - that both carry a group)
  const facing = [0, 1, 2].filter((i) => groups.get(ring[i])!.length && groups.get(ring[i + 3])!.length);
  // (one of several such rings of a structure, or beside a projection, lies by the link between them; a sugar's ring by its own rule, asked
  //  before this one, which leaves one way alone)
  const byItself = !sides.held.length && !part.atoms.some((a) => !inRing.has(a.id) && flatRingOf(part, a.id));
  const ways: Way[] = [];
  for (const flip of [false, true]) {
    for (const form of [0, 1] as const) {
      const d = chairDrawing({ at: middle, form, flip, firstId: 1, firstBondId: 1, length });
      for (let turn = 0; turn < 6; turn++) {
        for (const dir of [1, -1]) {
          const k = new Map(ring.map((r, i) => [r, (turn + dir * i + 6) % 6]));
          // (the chair this way round is: whether its axial bond at the ring's first atom points to the face the ring runs clockwise from)
          const side = chairSide(d, ring.map((r) => k.get(r)!));
          const way = chairs[side];
          const places = new Map<number, { x: number; y: number; z: number }>();
          for (const r of ring) {
            const free = seenPlaces(d, k.get(r)!);
            const c = d.atoms[k.get(r)!].z!;
            const spot = (f: (typeof free)[number]) => ({ x: f.place.x, y: f.place.y, z: c + f.direction.z * d.scale });
            const on = way.places.get(toIndex(r))!;
            if (on.eq != null && on.eq >= 0) places.set(idOf(on.eq), spot(free.find((f) => f.free.kind === "equatorial")!));
            if (on.ax != null && on.ax >= 0) places.set(idOf(on.ax), spot(free.find((f) => f.free.kind === "axial")!));
          }
          // (lying as near the flat drawing as it can: how far the ring atoms move)
          const moved = ring.reduce((s, r) => s + Math.hypot(d.atoms[k.get(r)!].x - at.get(r)!.x, d.atoms[k.get(r)!].y - at.get(r)!.y) ** 2, 0);
          // (a pyranose's: C-1 at the right-hand end and its ring O behind it, the far one of C-1's two ring neighbours - and, where a side
          //  of it is held, C-1 still at the right-hand end, its ring O behind where each held side's link keeps its angle so, else in front:
          //  the same chair seen from its other side, as Clean-up turns a sugar over on its link)
          let right = 0;
          let behind = 0;
          if (c1 != null) {
            const p1 = d.atoms[k.get(c1)!];
            right = ring.every((r) => d.atoms[k.get(r)!].x <= p1.x + 1e-9) ? 0 : 1;
            const other = near(c1).find((n) => inRing.has(n) && n !== ringO[0])!;
            behind = d.atoms[k.get(ringO[0])!].z! < d.atoms[k.get(other)!].z! ? 0 : 1;
          }
          // (each held side's link: a glycosidic O's angle between its bond to the new chair, on the chair's place, and its own bond, which
          //  it keeps - within a link's bounds, as Clean-up holds a sugar's link; a ring atom's bond to the new chair still on its own place)
          const links = sides.held.filter((g) => !linkHeld(g.first, places.get(g.first), d.atoms[k.get(g.at)!], near, at, g.at)).length;
          // (and, all that tied, the new chair - its ring atoms and its other groups' first atoms - clear of every held side as it will lie:
          //  the fewest of them within half a bond of an atom of one)
          const meets = sides.held.length ? meetsHeld(sides, ring.map((r) => d.atoms[k.get(r)!]), groups, places, at, length) : 0;
          // (then the ring seen from where the fewest of its groups' bonds cross a bond of it, and with two groups that stand 1,4 at the
          //  chair's two ends, not at two of the four corners between)
          const corners = ring.map((r) => d.atoms[k.get(r)!]);
          const crossing = !byItself ? 0 : ringCrossed(ring, corners, groups, places);
          const between = !byItself || !facing.length || facing.some((i) => atTheEnds(corners, i)) ? 0 : 1;
          ways.push({ d, at: k, places, wavy: way.wavy.map(idOf), key: [...way.key, way.tie, right, links, behind, meets, crossing, between, Math.round(moved * 1e6) / 1e6, form === FIRST_FORM ? 0 : 1] });
        }
      }
    }
  }
  if (!ways.length) return null;
  ways.sort((p, q) => {
    for (let i = 0; i < p.key.length; i++) if (p.key[i] !== q.key[i]) return p.key[i] - q.key[i];
    return 0;
  });
  const best = ways[0];
  // (where a side is held, the chair moved whole so that the side holding the most stays where it is: its first atom on the chair's place)
  const kept = sides.kept;
  const keptAt = kept ? best.places.get(kept.first) : undefined;
  const shift = kept && keptAt ? { x: at.get(kept.first)!.x - keptAt.x, y: at.get(kept.first)!.y - keptAt.y } : { x: 0, y: 0 };
  // (the ring atoms on the chair's places with its depth; each group's first atom on its place, what hangs from it carried as drawn - turned
  //  as its bond to the ring turns, or, a held side, moved along whole)
  const atoms = new Map<number, Atom>();
  for (const r of ring) {
    const p = best.d.atoms[best.at.get(r)!];
    const { stereoCentre: _c, ...was } = at.get(r)!;
    atoms.set(r, { ...was, x: p.x + shift.x, y: p.y + shift.y, z: p.z, ...(stated.has(r) ? { stereoCentre: true } : {}) });
  }
  const heldFirst = new Map(sides.held.map((g) => [g.first, g]));
  for (const r of ring) {
    for (const g of groups.get(r)!) {
      const placed = best.places.get(g);
      if (!placed) continue;
      const p = { x: placed.x + shift.x, y: placed.y + shift.y };
      const a = at.get(g)!;
      const side = heldFirst.get(g);
      if (side) {
        if (side === kept) continue;
        for (const h of side.atoms) {
          const b = at.get(h)!;
          atoms.set(h, { ...b, x: b.x + p.x - a.x, y: b.y + p.y - a.y });
        }
        continue;
      }
      const q = atoms.get(r)!;
      const turned = turnedWith(at.get(r)!, a, q, p);
      for (const h of hanging(r, g)) {
        const b = at.get(h)!;
        atoms.set(h, { ...(atoms.get(h) ?? b), ...turned(b) });
      }
    }
  }
  // (the chair's groups turned clear of the labels they meet, a sugar's as every chair of a sugar is, and any other ring's where two of its
  //  labels lie on each other - an inositol's: the one place - lib/layout/chairTurns)
  {
    const now = withChair(part, { atoms: [...atoms.values()], bonds: [] });
    const at2 = new Map(now.atoms.map((a, i) => [a.id, i]));
    const neighbours = now.atoms.map((): number[] => []);
    const orders = now.atoms.map(() => 0);
    for (const b of now.bonds) {
      const [i, j] = [at2.get(b.a), at2.get(b.b)];
      if (i == null || j == null) continue;
      neighbours[i].push(j);
      neighbours[j].push(i);
      orders[i] += b.order;
      orders[j] += b.order;
    }
    const hs = now.atoms.map((a, i) => (isName(readAs(a)) ? 0 : implicitHydrogens(readAs(a), orders[i], a.charge ?? 0, a.radical)));
    // (the ring from C-1 round to the ring O, last; one that is no sugar's from its atom furthest right, clockwise, by its lie alone)
    const xOf = (id: number) => atoms.get(id)!.x;
    const yOf = (id: number) => atoms.get(id)!.y;
    const from = unit ? ring.indexOf(unit.c1) : ring.reduce((k, id, i) => (xOf(id) > xOf(ring[k]) ? i : k), 0);
    const next = (step: number) => ring[(from + step + 6) % 6];
    const way = unit ? (next(1) === unit.o ? -1 : 1) : yOf(next(1)) < yOf(next(-1)) ? 1 : -1;
    const ordered = ring.map((_, i) => ring[(from + way * i + 6) % 6]);
    // (with every other sugar's chair drawn before, as it stands - its links as drawn, each of its groups turned no further off its place
    //  in all than Clean-up turns one - so that a label of the new chair and one of a chair beside it are kept apart as on Clean-up's
    //  chairs; and clear of what else is drawn round it - a ring drawn flat, a link's O to it - which stays where it is: every atom within
    //  four bonds of the new chair's middle)
    const before = chairsBefore(now, read, ring);
    const units = [ordered, ...before].map((r) => r.map((id) => at2.get(id)!));
    const offPlace = offPlacesOf(now, before, at2);
    const middle = { x: ordered.reduce((t, id) => t + atoms.get(id)!.x, 0) / 6, y: ordered.reduce((t, id) => t + atoms.get(id)!.y, 0) / 6 };
    const around = now.atoms.flatMap((a, i) => (Math.hypot(a.x - middle.x, a.y - middle.y) <= 4 * length ? [i] : []));
    const picture: ChairPicture = {
      x: now.atoms.map((a) => a.x),
      y: now.atoms.map((a) => a.y),
      el: now.atoms.map((a) => readAs(a)),
      hs,
      neighbours,
      sides: now.atoms.map((a) => a.labelSide),
      reads: now.atoms.map((a) => a.reads),
      L: length,
      units,
      around,
      offPlace,
      asDrawn: true,
    };
    const placed = unit || chairFaults(picture, 0).some((f) => f.kind === "labels") ? chairsPlaced(picture) : { ...picture, reads: now.atoms.map((a) => a.reads) };
    // (the turns move only free groups of the chairs, which reach no ring: never a side holding another ring's projection; and a label of
    //  one read the other way where only that clears it, HO for OH)
    now.atoms.forEach((a, i) => {
      const moved = Math.hypot(placed.x[i] - a.x, placed.y[i] - a.y) > 1e-12;
      if (!moved && placed.reads[i] === a.reads) return;
      const { reads: _r, ...was } = atoms.get(a.id) ?? a;
      atoms.set(a.id, { ...was, x: placed.x[i], y: placed.y[i], ...(placed.reads[i] ? { reads: placed.reads[i] } : {}) });
    });
  }
  // (the ring's wedges gone - the configuration is in the depth now - and an open centre's group on a wavy bond; a wedge narrow at an
  //  atom off the ring is that atom's, a centre the chair does not draw, and stays: its group turned with its bond, it reads as it did)
  const degree = (x: number) => part.bonds.filter((b) => b.a === x || b.b === x).length;
  const bonds: Bond[] = [];
  for (const b of part.bonds) {
    const atRing = inRing.has(b.a) || inRing.has(b.b);
    if (!atRing) continue;
    const narrow = b.narrow ?? (degree(b.a) >= degree(b.b) ? b.a : b.b);
    if ((b.stereo === "up" || b.stereo === "down") && !inRing.has(narrow)) continue;
    const other = inRing.has(b.a) ? b.b : b.a;
    const wavy = !(inRing.has(b.a) && inRing.has(b.b)) && best.wavy.includes(other);
    const { stereo: _s, narrow: _n, ...rest } = b;
    const next: Bond = wavy ? { ...rest, stereo: "wavy" } : rest;
    if (next.stereo !== b.stereo || b.narrow != null) bonds.push(next);
  }
  // (the last check: the chair is the compound the flat drawing is, or nothing is drawn and the fault is said)
  const made = { atoms: [...atoms.values()], bonds };
  //  - read as the page's own guard reads it, by atom id, so that what is offered is what the page then draws
  const chair = withChair(part, made);
  if (identityOfDrawn(chair).text !== identityOfDrawn(part).text || !sameStereo(part, chair)) return { refused: CHAIR_CHANGED };
  return made;
}

/** How many of the bonds from a ring to its groups, drawn on `places`, cross a bond of the ring drawn on `corners`. */
function ringCrossed(ring: readonly number[], corners: readonly { x: number; y: number }[], groups: ReadonlyMap<number, number[]>, places: ReadonlyMap<number, { x: number; y: number }>): number {
  let crossed = 0;
  for (const [i, r] of ring.entries()) {
    for (const g of groups.get(r)!) {
      const to = places.get(g);
      if (!to) continue;
      for (let j = 0; j < 6; j++) if (j !== i && (j + 1) % 6 !== i && segmentsCross(corners[i], to, corners[j], corners[(j + 1) % 6])) crossed++;
    }
  }
  return crossed;
}

/** Whether a chair's `i`th ring atom and the one that faces it stand at its two ends: one furthest to the left, the other to the right. */
function atTheEnds(corners: readonly { x: number }[], i: number): boolean {
  const xs = corners.map((c) => c.x);
  const [p, q] = [xs[i], xs[i + 3]];
  return Math.min(p, q) <= Math.min(...xs) + 1e-9 && Math.max(p, q) >= Math.max(...xs) - 1e-9;
}

/** A group of the ring held whole: its ring atom, its first atom, every atom hanging from it, and how many of them hold a projection. */
type HeldSide = { at: number; first: number; atoms: number[]; holds: number };

/**
 * The groups of `ring` whose side holds an atom of `held` (a projection drawn already), and the one of them that stays where it is: the one
 * holding the most such atoms, of two alike the one whose first atom ranks lowest in the canonical order (`ranks`) - by the structure, never
 * the atoms' ids. None kept where none is held.
 */
function heldSides(
  ring: readonly number[],
  groups: ReadonlyMap<number, number[]>,
  hanging: (from: number, first: number) => number[],
  held: ReadonlySet<number>,
  ranks: ReadonlyMap<number, number>,
): { held: HeldSide[]; kept: HeldSide | null } {
  const sides: HeldSide[] = [];
  for (const r of ring) {
    for (const g of groups.get(r) ?? []) {
      const atoms = hanging(r, g);
      const holds = atoms.filter((h) => held.has(h)).length;
      if (holds) sides.push({ at: r, first: g, atoms, holds });
    }
  }
  const kept = sides.reduce<HeldSide | null>((m, s) => (!m || s.holds > m.holds || (s.holds === m.holds && (ranks.get(s.first) ?? 0) < (ranks.get(m.first) ?? 0)) ? s : m), null);
  return { held: sides, kept };
}

/**
 * Whether a held side's link keeps its angles with the new chair, its first atom `first` put on the chair's place `place` for it off its ring
 * atom (at `ringAt` in the chair): of two bonds - a glycosidic O - the angle there within a link's bounds (lib/layout/chairTurns
 * `LINK_ANGLE`, as Clean-up holds a sugar's link); of three or more - a ring atom of a chair drawn before - its bond to the ring still where
 * it was drawn, on its own chair's place, within the turn Meno reads a bond on its place by (chairTurns `GROUP_TURN`; chair `placeHeld`).
 */
export function linkHeld(
  first: number,
  place: { x: number; y: number } | undefined,
  ringAt: { x: number; y: number },
  near: (x: number) => number[],
  at: ReadonlyMap<number, Atom>,
  ringAtom: number,
): boolean {
  if (!place) return false;
  const back = { x: ringAt.x - place.x, y: ringAt.y - place.y };
  const a = at.get(first)!;
  const degrees = (v: { x: number; y: number }) => (Math.abs(Math.atan2(back.x * v.y - back.y * v.x, back.x * v.x + back.y * v.y)) * 180) / Math.PI;
  const own = near(first).filter((n) => n !== ringAtom);
  if (own.length !== 1) {
    const r = at.get(ringAtom)!;
    return degrees({ x: r.x - a.x, y: r.y - a.y }) <= GROUP_TURN + 1e-6;
  }
  const b = at.get(own[0])!;
  return linkAngleHeld(degrees({ x: b.x - a.x, y: b.y - a.y }));
}

/**
 * How many atoms of a new chair - its ring atoms at `ringAt` and each of its groups' first atoms on its place, held sides' aside - would lie
 * within half a bond of an atom of a held side, every held side where it will lie: the one kept where it is, any other moved along to its
 * place. The chair's places are its own; the kept side's place sets where it all goes.
 */
function meetsHeld(
  sides: { held: HeldSide[]; kept: HeldSide | null },
  ringAt: readonly { x: number; y: number }[],
  groups: ReadonlyMap<number, number[]>,
  places: ReadonlyMap<number, { x: number; y: number }>,
  at: ReadonlyMap<number, Atom>,
  length: number,
): number {
  const kept = sides.kept!;
  const keptAt = places.get(kept.first);
  if (!keptAt) return 0;
  const shift = { x: at.get(kept.first)!.x - keptAt.x, y: at.get(kept.first)!.y - keptAt.y };
  const firsts = new Set(sides.held.map((g) => g.first));
  const mine = [
    ...ringAt,
    ...[...groups.values()].flat().flatMap((g) => (firsts.has(g) || !places.has(g) ? [] : [places.get(g)!])),
  ].map((p) => ({ x: p.x + shift.x, y: p.y + shift.y }));
  const theirs = sides.held.flatMap((g) => {
    const p = places.get(g.first);
    const a = at.get(g.first)!;
    const move = g === kept || !p ? { x: 0, y: 0 } : { x: p.x + shift.x - a.x, y: p.y + shift.y - a.y };
    return g.atoms.map((h) => ({ x: at.get(h)!.x + move.x, y: at.get(h)!.y + move.y }));
  });
  return mine.filter((p) => theirs.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < length / 2)).length;
}
