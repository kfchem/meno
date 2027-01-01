/**
 * *Draw as chair*, *Flip chair* and *Draw flat* on the rings a menu is on (docs/EDITOR-2D.md, *Projections*): the ring right-clicked inside,
 * or the rings a selection holds whole - every ring outside them keeping its form. Each ring is drawn by the tool that draws one ring
 * (`chairFromFlat`, `flipBeside`, ./flatBeside), one after another on the drawing as the last left it, and what they change is one change:
 * one step to undo. Pure: the drawing and the rings in, what changes out; the window runs what is chosen.
 */
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { canonicalRanks } from "../../../../lib/layout/canonical";
import { chairFaults, GROUP_TURN, LINK_ANGLE, linkAngleHeld } from "../../../../lib/layout/chairTurns";
import { implicitHydrogens } from "../../../../lib/chem/molecule";
import { isName } from "../../../../lib/layout/names";
import { fragmentOf, fragmentsHolding } from "../chem/pieces";
import { partOf } from "../chem/structuresIn";
import { drawingOf, readAs } from "../chem/drawing";
import { sameStereo } from "../chem/sameStereo";
import { heldSaying } from "../chem/heldGroup";
import { identityInputOf } from "../chem/identityOf";
import type { Atom, Bond, Model } from "../store/types";
import { ringsOf } from "../utils/rings";
import { chairDrawing, chairOf, depthRings, placeHeld, ringAlone, type Moves } from "./chair";
import { flipBeside, FLIP_CHANGED, type Flip } from "./flip";
import { chairAsked, chairFromFlat, flatRingOf, graphOf, withChair, type FromFlat } from "./fromFlat";
import { withFlatKept } from "./flatAgain";
import { newmansIn } from "./newman";
import { isProjection, projectedAtoms } from "./projection";

/** A ring's atoms, ascending, joined: the same ring whichever atom it is read from. */
const keyOf = (ring: readonly number[]) => [...ring].sort((a, b) => a - b).join(",");

/** The rings of five or six atoms of a drawing all of whose atoms are among `atoms` (a selection's, or a ring right-clicked inside), each as atom ids in order round it. */
export function ringsAmongAtoms(model: Model, atoms: ReadonlySet<number>): number[][] {
  return ringsOf(model)
    .filter((r) => (r.ids.length === 6 || r.ids.length === 5) && r.ids.every((id) => atoms.has(id)))
    .map((r) => r.ids);
}

/**
 * The atoms of a structure (`part`, its atoms and bonds alone) that hold a projection other than the rings `rings`: the ring atoms of every
 * other ring drawn with depth (a chair, a Haworth ring, a ring of a cage), a Newman pair's two atoms, and every atom of a ring system drawn in
 * perspective by hand (lib/chem/perception/projection/depth `recognisedSaid`) not among the rings. What a ring drawn afresh beside them moves
 * along whole, never turned - a group drawn with depth beside a chair is its chair's, moved with it.
 */
export function heldBeside(part: Model, rings: readonly (readonly number[])[]): Set<number> {
  const mine = new Set(rings.map(keyOf));
  const inMine = new Set(rings.flat());
  const out = new Set<number>();
  for (const ring of [...depthRings(part, 6), ...depthRings(part, 5)]) if (!mine.has(keyOf(ring))) for (const id of ring) out.add(id);
  for (const n of newmansIn(part)) {
    out.add(n.front);
    out.add(n.back);
  }
  if (part.bonds.length) {
    const { atoms, bonds } = drawingOf(part);
    for (const i of recognisedSaid(atoms, bonds).keys()) {
      const id = part.atoms[i]?.id;
      if (id != null && !inMine.has(id)) out.add(id);
    }
  }
  return out;
}

/** Each atom's canonical rank in its structure (`part`), by id: which of two alike goes first, by the structure - never by the atoms' ids. */
export function ranksOf(part: Model): Map<number, number> {
  const rank = canonicalRanks(identityInputOf(part).input);
  return new Map(part.atoms.map((a, i) => [a.id, rank[i]]));
}

/**
 * The structures holding the rings `rings`, each its atoms with its rings, in the order of their first ring - each piece of a structure of
 * several parts on its own where `pieces`, as Clean-up lays them out (chem/cleanUp `fragmentsHolding`).
 */
function byStructure(model: Model, rings: readonly (readonly number[])[], pieces = false): { ids: Set<number>; rings: number[][] }[] {
  const out: { ids: Set<number>; rings: number[][] }[] = [];
  for (const ring of rings) {
    const have = out.find((s) => s.ids.has(ring[0]));
    if (have) have.rings.push([...ring]);
    else out.push({ ids: pieces ? (fragmentsHolding(model, [ring[0]], false)[0] ?? new Set(ring)) : fragmentOf(model, ring[0]), rings: [[...ring]] });
  }
  return out;
}

/**
 * The rings `rings` of one structure (`part`) in the order they are drawn one after another: a sugar's units from its chain's reducing end
 * outward, link by link (lib/chem/perception/sugars) - the order Clean-up's own chairs are the chairs drawn by hand in - and every other ring
 * after them; of two alike, the one whose lowest atom ranks lowest in the canonical order.
 */
function inOrder(part: Model, rings: readonly number[][]): number[][] {
  const ranks = ranksOf(part);
  const { graph, index } = graphOf(part);
  const sugars = factsOf(graph).sugars;
  // (each unit's steps from its chain's reducing end, link by link)
  const steps = new Map<number, number>();
  for (const chain of sugars.chains) {
    steps.set(chain.reducing, 0);
    const queue = [chain.reducing];
    for (let h = 0; h < queue.length; h++) {
      for (const l of chain.links) {
        const other = l.from === queue[h] ? l.to : l.to === queue[h] ? l.from : -1;
        if (other < 0 || steps.has(other)) continue;
        steps.set(other, steps.get(queue[h])! + 1);
        queue.push(other);
      }
    }
  }
  const keyed = rings.map((ring) => {
    const u = sugars.unitAt.get(index.get(ring[0])!);
    const unit = u != null && ring.every((id) => sugars.units[u].atoms.includes(index.get(id)!)) ? u : null;
    return { ring, step: unit != null ? (steps.get(unit) ?? Infinity) : Infinity, rank: Math.min(...ring.map((id) => ranks.get(id) ?? Infinity)) };
  });
  return keyed.sort((p, q) => p.step - q.step || p.rank - q.rank).map((k) => k.ring);
}

/**
 * *Draw as chair* on every flat six-ring among `rings` that the tool draws (`chairFromFlat`), one after another - each ring drawn before, and
 * every other projection of its structure, moved along whole beside the next - as one change. `refused`, the first ring's reason, where none
 * of them can be drawn and one says why (its configuration not drawn); none where none of them is one the tool draws.
 */
export function chairsOn(model: Model, rings: readonly (readonly number[])[]): FromFlat | { refused: string } | null {
  let m = model;
  const atoms = new Map<number, Atom>();
  const bonds = new Map<number, Bond>();
  let why: string | null = null;
  for (const s of byStructure(model, rings.filter((r) => r.length === 6))) {
    for (const ring of inOrder(partOf(model, s.ids), s.rings)) {
      const ids = fragmentOf(m, ring[0]);
      const part = partOf(m, ids);
      const held = isProjection(m, ids) ? projectedAtoms(part) : new Set(part.atoms.filter((a) => a.z != null).map((a) => a.id));
      const drawn = chairFromFlat(part, ring[0], held);
      if (!drawn) continue;
      if ("refused" in drawn) {
        why ??= drawn.refused;
        continue;
      }
      // (the flat drawing it replaces kept on what it changes, for *Draw flat* to give back: ./flatAgain)
      const round = flatRingOf(part, ring[0]);
      const made = round ? withFlatKept(part, round, drawn, held) : drawn;
      m = withChair(m, made);
      for (const a of made.atoms) atoms.set(a.id, a);
      for (const b of made.bonds) bonds.set(b.id, b);
    }
  }
  if (atoms.size) return { atoms: [...atoms.values()], bonds: [...bonds.values()] };
  return why ? { refused: why } : null;
}

/**
 * Whether *Draw as chair* is offered on the rings `rings` (`chairAsked`, what `chairsOn` asks of each ring before it draws it): where one
 * flat six-ring of them is one the tool draws; else the first one's reason where one says why not (its configuration not drawn); else none.
 * What a menu reads as it opens - the chairs drawn only once the row is chosen.
 */
export function chairsAsked(model: Model, rings: readonly (readonly number[])[]): true | { refused: string } | null {
  let why: string | null = null;
  for (const s of byStructure(model, rings.filter((r) => r.length === 6))) {
    const part = partOf(model, s.ids);
    const held = isProjection(model, s.ids) ? projectedAtoms(part) : undefined;
    for (const ring of s.rings) {
      const asked = chairAsked(part, ring[0], held);
      if (!asked) continue;
      if (!("refused" in asked)) return true;
      why ??= asked.refused;
    }
  }
  return why ? { refused: why } : null;
}

/** Whether *Flip chair* is offered on the rings `rings`: where one of them is a chair of the tool's that stands alone (`flipBeside`). */
export function flipsAsked(model: Model, rings: readonly (readonly number[])[]): boolean {
  return rings.some((r) => r.length === 6 && chairOf(model, r) != null && ringAlone(model, r));
}

/** What is said where the chairs flipped would lie on top of each other at a link that cannot be set again: nothing moved. */
export const LINK_FOLDED = "Flipped, these chairs would lie on top of each other at their link, so nothing was moved.";

/**
 * *Flip chair* on every chair of the tool's among `rings`, one after another, each beside every other projection of its structure
 * (`flipBeside`): one change, guarded - the compound the same after it, or nothing moved and Meno says so. None where none of them is a
 * chair that can be flipped. Then every link the flips have bent out of a link's bounds is set again (`linksOpened`); where one cannot be
 * and its rings would come nearer than a bond, nothing moves and Meno says so (`LINK_FOLDED`).
 */
export function flipsOn(model: Model, rings: readonly (readonly number[])[]): Flip | null {
  let m = model;
  const moved = new Set<number>();
  for (const s of byStructure(model, rings.filter((r) => r.length === 6 && chairOf(model, r)))) {
    const ordered = inOrder(partOf(model, s.ids), s.rings);
    const flipped: number[][] = [];
    for (const ring of ordered) {
      const part = partOf(m, s.ids);
      const moves = flipBeside(m, ring, heldBeside(part, [ring]), ranksOf(part));
      if (!moves) continue;
      m = placed(m, moves);
      flipped.push(ring);
      for (const id of moves.keys()) moved.add(id);
    }
    const opened = linksOpened(model, m, s.ids, flipped);
    if (opened.folded) return { refused: LINK_FOLDED };
    m = placed(m, opened.moves);
    for (const id of opened.moves.keys()) moved.add(id);
  }
  if (!moved.size) return null;
  if (!sameStereo(model, heldSaying(model, m))) return { refused: FLIP_CHANGED };
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  return { moves: [...moved].map((id) => ({ id, x: at.get(id)!.x, y: at.get(id)!.y, ...(at.get(id)!.z != null ? { z: at.get(id)!.z } : {}) })) };
}

/**
 * The links between units (an atom of two bonds out of every ring, a glycosidic O) that the flip of the chairs `flipped` has bent out of a
 * link's bounds (lib/layout/chairTurns `LINK_ANGLE`), set again. An axial bond of a link is never turned: it stays upright, parallel to
 * its chair's other axial bonds. Any other bond of it may turn off its place by at most the turn Meno still reads a bond on its place by
 * (`GROUP_TURN`), the link's atom moved with it and the side of the link farther from the first chair flipped (from the reducing end
 * outward) moved along whole. That side may also be turned over - the same chairs seen from their other side, mirrored top to bottom with
 * every depth negated, a half turn about the page's horizontal, as Clean-up turns a sugar over on its link - where every atom of it drawn
 * with depth is of a chair or bound to one and no bond of it carries a stereo mark (a wedge, hashes, a wavy bond) or is drawn in
 * perspective, so that it reads the same from its other side; where only the other side does (a reducing end's open C1 on its wavy
 * bond), the other side is the one moved. Of the ways, the one whose angle is nearest the bounds; then the one whose moved side comes
 * within half a bond of the rest the fewest times; then whose ring atoms come nearer than a bond to another ring's the fewest times; then
 * the least turned; then, for a link set straight before, the one turned over, else the one not. None where none is nearer than as drawn.
 * So two chairs flipped side by side that hang their link O on two axial bonds pointing the same way, which would put the rings on one
 * point, are set one above the other: both bonds upright, the link straight through its O, the rings two bonds apart. A link set straight
 * so (its two bonds axial, at 180 degrees) is set again on the next flip of one of its chairs, turned back over where that does as well:
 * flipped back, the chairs side by side again. A link the flips leave within its bounds is left as they draw it, every group at it
 * too. After a link is set, what hangs from a ring atom of either unit at it with no ring in it (a CH2OH) is drawn mirrored across its
 * bond to that atom where that leaves fewer labels meeting a label or a bond (chairTurns `chairFaults`, Clean-up's own check) and the
 * compound the same (`sameStereo`).
 * `folded`: a link that cannot be set nearer whose two rings lie nearer than a bond - nothing is flipped then (`LINK_FOLDED`).
 */
function linksOpened(was: Model, now: Model, ids: ReadonlySet<number>, flipped: readonly number[][]): { moves: Moves; folded: boolean } {
  const out: Moves = new Map();
  const before = new Map(was.atoms.map((a) => [a.id, a]));
  const atom = new Map(now.atoms.map((a) => [a.id, a]));
  const at = new Map(now.atoms.filter((a) => ids.has(a.id)).map((a) => [a.id, { x: a.x, y: a.y, ...(a.z != null ? { z: a.z } : {}) }]));
  const near = new Map<number, number[]>();
  for (const b of now.bonds) {
    if (!ids.has(b.a) || !ids.has(b.b)) continue;
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  const lengths = now.bonds.filter((b) => at.has(b.a) && at.has(b.b)).map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y));
  const length = lengths.sort((p, q) => p - q)[lengths.length >> 1] ?? 1;
  const rings = ringsOf(now).map((r) => r.ids);
  const inRing = new Set(rings.flat());
  const first = new Set(flipped[0]);
  const gap = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
  const angleAt = (o: { x: number; y: number }, p: { x: number; y: number }, q: { x: number; y: number }) =>
    (Math.abs(Math.atan2((p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x), (p.x - o.x) * (q.x - o.x) + (p.y - o.y) * (q.y - o.y))) * 180) / Math.PI;
  const off = (deg: number) => Math.max(0, LINK_ANGLE.least - deg, deg - LINK_ANGLE.most);
  // (the atoms reached from `from` without passing `not`)
  const sideOf = (from: number, not: number): Set<number> => {
    const seen = new Set([from]);
    for (const q = [from]; q.length; ) {
      for (const n of near.get(q.pop()!) ?? []) {
        if (n === not || seen.has(n)) continue;
        seen.add(n);
        q.push(n);
      }
    }
    return seen;
  };
  const turned = (v: { x: number; y: number }, deg: number) => {
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
  };
  // (a six-ring that is a chair with the atoms at `m`; whether the bond from ring atom `r` to `x` lies on its axial place on one)
  const chairAt = (ring: readonly number[], m: ReadonlyMap<number, { x: number; y: number; z?: number }>) =>
    ring.length === 6 ? chairOf({ atoms: ring.map((id) => ({ ...atom.get(id)!, ...m.get(id)! })) }, ring) : null;
  const chairNow = (ring: readonly number[]) => !!chairAt(ring, at);
  const axial = (r: number, x: number, m: ReadonlyMap<number, { x: number; y: number; z?: number }> = at) =>
    rings.some((ring) => {
      const found = ring.includes(r) ? chairAt(ring, m) : null;
      if (!found) return false;
      const drawn = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 1, length: found.scale });
      return placeHeld(drawn, found.index.get(r)!, m.get(r)!, m.get(x)!)?.free.kind === "axial";
    });
  // (whether a side reads the same turned over)
  const overAllowed = (side: ReadonlySet<number>) => {
    const chairs = new Set(rings.filter((ring) => ring.some((id) => side.has(id)) && chairNow(ring)).flat());
    return (
      [...side].every((id) => at.get(id)!.z == null || chairs.has(id) || near.get(id)!.some((n) => chairs.has(n))) &&
      now.bonds.every((b) => !side.has(b.a) || ((!b.stereo || b.stereo === "none") && (!b.display || b.display === "plain")))
    );
  };
  // (how many labels meet another label or a bond on the chairs as the atoms stand now - lib/layout/chairTurns, Clean-up's own check)
  const index = new Map([...at.keys()].map((id, i) => [id, i]));
  const orders = new Map<number, number>();
  for (const b of now.bonds) if (index.has(b.a) && index.has(b.b)) for (const e of [b.a, b.b]) orders.set(e, (orders.get(e) ?? 0) + b.order);
  const labels = [...index.keys()].map((id) => {
    const a = atom.get(id)!;
    const el = readAs(a);
    return { el, hs: isName(el) ? 0 : implicitHydrogens(readAs(a), orders.get(id) ?? 0, a.charge ?? 0, a.radical) };
  });
  const faults = () =>
    chairFaults({
      x: [...index.keys()].map((id) => at.get(id)!.x),
      y: [...index.keys()].map((id) => at.get(id)!.y),
      el: labels.map((l) => l.el),
      hs: labels.map((l) => l.hs),
      neighbours: [...index.keys()].map((id) => (near.get(id) ?? []).map((n) => index.get(n)!)),
      sides: [...index.keys()].map((id) => atom.get(id)!.labelSide),
      L: length,
      units: rings.filter(chairNow).map((ring) => ring.map((id) => index.get(id)!)),
    }).length;
  let folded = false;
  for (const o of [...ids].sort((p, q) => p - q)) {
    const ends = near.get(o) ?? [];
    if (inRing.has(o) || ends.length !== 2 || !ends.every((e) => inRing.has(e))) continue;
    // (a link on a cycle is in a ring of its own, so the two sides of one reached here are apart)
    const angle0 = angleAt(before.get(o)!, before.get(ends[0])!, before.get(ends[1])!);
    // (set straight by a flip before: its two bonds axial, at 180 degrees)
    const straight = Math.abs(angle0 - 180) < 1e-6 && ends.every((e) => axial(e, o, before));
    if (!straight && !linkAngleHeld(angle0)) continue;
    // (the side that moves: the one farther from the first chair flipped - or the other where only that one reads the same turned over)
    let k = [...sideOf(ends[1], o)].some((id) => first.has(id)) ? 1 : 0;
    if (!overAllowed(sideOf(ends[1 - k], o)) && overAllowed(sideOf(ends[k], o))) k = 1 - k;
    const [root, far] = [ends[k], ends[1 - k]];
    const farSide = sideOf(far, o);
    const [O, R, F] = [at.get(o)!, at.get(root)!, at.get(far)!];
    // (how far out of its bounds the link is, in millionths of a degree)
    const now0 = Math.round(off(angleAt(O, R, F)) * 1e6);
    if (!now0 && !straight) continue;
    const [lr, lf] = [gap(O, R), gap(O, F)];
    const turnsOf = (r: number) => (axial(r, o) ? [0] : [-GROUP_TURN, 0, GROUP_TURN]);
    const rest = [...at.keys()].filter((id) => id !== o && !farSide.has(id));
    const restRings = rest.filter((id) => inRing.has(id));
    const ways = (overAllowed(farSide) ? [false, true] : [false]).flatMap((over) =>
      turnsOf(root).flatMap((tr) =>
        turnsOf(far).map((tf) => {
          const ur = turned({ x: (O.x - R.x) / lr, y: (O.y - R.y) / lr }, tr);
          const o2 = { x: R.x + ur.x * lr, y: R.y + ur.y * lr };
          // (turned over: mirrored top to bottom, every depth negated - a half turn about the page's horizontal, the configuration kept)
          const base = (id: number) => {
            const a = at.get(id)!;
            return over ? { x: a.x, y: 2 * F.y - a.y, ...(a.z != null ? { z: -a.z } : {}) } : a;
          };
          const fo = base(o);
          const uf = turned({ x: (fo.x - F.x) / lf, y: (fo.y - F.y) / lf }, tf);
          const shift = { x: o2.x - uf.x * lf - F.x, y: o2.y - uf.y * lf - F.y };
          const places = new Map(
            [...farSide].map((id) => {
              const b = base(id);
              return [id, { x: b.x + shift.x, y: b.y + shift.y, ...(b.z != null ? { z: b.z } : {}) }];
            }),
          );
          const angle = angleAt(o2, R, { x: F.x + shift.x, y: F.y + shift.y });
          // (how many atoms of the far side come within half a bond of the rest; how many ring atoms of the far side come nearer than a
          //  bond to a ring atom of the rest)
          const meets = [...places.values()].filter((q) => rest.some((id) => gap(at.get(id)!, q) < length / 2)).length;
          const ringsNear = [...places].filter(([id, q]) => inRing.has(id) && restRings.some((r) => gap(at.get(r)!, q) < length - 1e-9)).length;
          return { o2, places, over, key: [Math.round(off(angle) * 1e6), meets, ringsNear, Math.abs(tr) + Math.abs(tf), over === straight ? 0 : 1] };
        }),
      ),
    );
    ways.sort((a, b) => a.key.reduce((d, k, i) => d || k - b.key[i], 0));
    const best = ways[0];
    if (best.key[0] > now0 || (best.key[0] === now0 && !(straight && best.over))) {
      // (a link that cannot be set nearer, folded back: its rings nearer than a bond)
      const [ringR, ringF] = [root, far].map((e) => rings.find((ring) => ring.includes(e))!);
      if (ringR.some((x) => ringF.some((y) => gap(at.get(x)!, at.get(y)!) < length - 1e-9))) folded = true;
      continue;
    }
    at.set(o, { ...O, x: best.o2.x, y: best.o2.y });
    out.set(o, at.get(o)!);
    for (const [id, place] of best.places) {
      at.set(id, place);
      out.set(id, place);
    }
    // (what hangs from a ring atom of the two units at the link, mirrored across its bond to that atom where that leaves fewer labels
    //  meeting and the compound the same - a CH2OH, never a group whose centre a wedge draws)
    for (const r of rings.filter((ring) => ring.includes(root) || ring.includes(far)).flat()) {
      for (const g of near.get(r)!) {
        const part = sideOf(g, r);
        if ([...part].some((h) => inRing.has(h))) continue;
        const hanging = [...part].filter((h) => h !== g);
        const was0 = faults();
        const [a, f] = [at.get(r)!, at.get(g)!];
        const [ux, uy] = [f.x - a.x, f.y - a.y];
        const kept = new Map(hanging.map((h) => [h, at.get(h)!]));
        for (const h of hanging) {
          const m = at.get(h)!;
          const t = ((m.x - a.x) * ux + (m.y - a.y) * uy) / (ux * ux + uy * uy);
          at.set(h, { ...m, x: 2 * (a.x + t * ux) - m.x, y: 2 * (a.y + t * uy) - m.y });
        }
        if (faults() < was0 && sameStereo(now, placed(now, at))) for (const h of hanging) out.set(h, at.get(h)!);
        else for (const [h, m] of kept) at.set(h, m);
      }
    }
  }
  return { moves: out, folded };
}

/** `model` with the atoms moved as `moves` says - a depth where it gives one. */
function placed(model: Model, moves: Moves): Model {
  return { ...model, atoms: model.atoms.map((a) => (moves.has(a.id) ? { ...a, ...moves.get(a.id)! } : a)) };
}

/** The rings among `rings` drawn with depth - a chair, a Haworth ring - that *Draw flat* lays flat. */
export function deepRings(model: Model, rings: readonly (readonly number[])[]): number[][] {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  return rings.filter((r) => r.every((id) => at.get(id)?.z != null)).map((r) => [...r]);
}

/**
 * Which structures *Draw flat* on the rings `rings` (those drawn with depth) lays out whole and which it lays flat beside what they keep:
 * a structure none of whose other projections stays (`heldBeside` empty) is laid out flat whole, through the one door as Clean-up lays it out
 * (chem/cleanUp `DRAWN_FLAT`); one that keeps another has its rings laid flat beside it (./flatBeside). Each by its atoms, each piece of a
 * structure of several parts on its own, as Clean-up lays them out.
 */
export function flatSplit(model: Model, rings: readonly (readonly number[])[]): { whole: Set<number>[]; beside: { ids: Set<number>; rings: number[][] }[] } {
  const whole: Set<number>[] = [];
  const beside: { ids: Set<number>; rings: number[][] }[] = [];
  for (const s of byStructure(model, deepRings(model, rings), true)) {
    if (heldBeside(partOf(model, s.ids), s.rings).size) beside.push(s);
    else whole.push(s.ids);
  }
  return { whole, beside };
}
