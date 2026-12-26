/**
 * The H's drawn at a double bond that says cis or trans, or at an end of an allene that says its axis, as atoms are put elsewhere by hand (docs/EDITOR-2D.md, *Selecting*): what a
 * person gives a new place is the atom they drag, not the H on it, which the drawing says the same without. So the H is laid out from
 * where its double bond and its end's other group now are: E stays E, wherever the groups themselves say so.
 * Pure: no DOM, no store.
 */
import type { Model } from "../store/types";
import { doubleEndsAmong } from "./centres";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import * as ownMath from "../../../../lib/ownMath";

type Pt = { x: number; y: number };
type Move = Pt & { id: number };

/** Within this many radians of its double bond's line a group is on neither side of it, as the reader takes it (perception/stereo/from2d `IN_LINE`), and a little more. */
const NEAR_LINE = (12 * Math.PI) / 180;

/** Whether a group at `angle` from its double bond is on one side of it, clear of its line. */
const clear = (angle: number) => Math.abs(angle) > NEAR_LINE && Math.abs(angle) < Math.PI - NEAR_LINE;

/** The angle from `u` round to `v`, -pi to pi, anticlockwise positive. */
const angleTo = (u: Pt, v: Pt) => ownMath.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
const from = (p: Pt, q: Pt): Pt => ({ x: q.x - p.x, y: q.y - p.y });

/**
 * `moves` - atoms of `model` put elsewhere - with the H's drawn at the ends of the double bonds they move an end of:
 *
 * - at an end with another group, in the angle its two bonds leave free, as far across it as the H was: on the other side of the double
 *   bond from that group, whichever side that is now;
 * - at an end with H's alone (an imine's N-H), at the angle to its double bond it was at, and on the side that keeps cis or trans.
 *
 * An allene's end is as an end with another group: its H across from that group, about the double bond at that end.
 *
 * An H that is moved itself stays where it is put, but on the side of its double bond that would lose or exchange cis and trans.
 */
export function withDoubleHydrogens(model: Model, moves: readonly Move[]): Move[] {
  const to = new Map(moves.map((m) => [m.id, m]));
  const doubles = model.bonds.filter((b) => b.order === 2 && (to.has(b.a) || to.has(b.b)));
  if (!doubles.length) return [...moves];
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const next = new Map<number, number[]>(doubles.flatMap((b) => [[b.a, []], [b.b, []]]));
  const degree = new Map<number, number>();
  for (const b of model.bonds) {
    if (!ofTheStructure(b)) continue;
    next.get(b.a)?.push(b.b);
    next.get(b.b)?.push(b.a);
    for (const id of [b.a, b.b]) degree.set(id, (degree.get(id) ?? 0) + 1);
  }
  const isH = (id: number) => byId.get(id)?.el === "H" && degree.get(id) === 1;
  const drawn = doubles.filter((b) => [b.a, b.b].some((end) => next.get(end)!.some(isH)));
  if (!drawn.length) return [...moves];
  const said = doubleEndsAmong(model, drawn.flatMap((b) => [b.a, b.b]));
  const was = (id: number): Pt => byId.get(id)!;
  const now = (id: number): Pt => to.get(id) ?? was(id);
  const led = new Map(to);
  for (const b of drawn) {
    // (an allene's end is one of a double bond whose other atom is none: laid out by itself)
    if (!said.has(b.a) && !said.has(b.b)) continue;
    // (each end's one other group: the angle to it from the double bond, before and now)
    const [a, z] = [[b.a, b.b], [b.b, b.a]].map(([at, across]) => {
      const others = next.get(at)!.filter((id) => id !== across);
      const angle = (place: (id: number) => Pt, id: number) => angleTo(from(place(at), place(across)), from(place(at), place(id)));
      // (of two groups the one clear of the line, before and now: what cis and trans are read by)
      const groups = others.filter((id) => !isH(id));
      const group = groups.find((id) => clear(angle(was, id)) && clear(angle(now, id))) ?? groups[0];
      return { at, across, hs: others.filter(isH), angle, group: group == null ? null : { was: angle(was, group), now: angle(now, group) } };
    });
    for (const [end, other] of [[a, z], [z, a]]) {
      if (!said.has(end.at)) continue;
      // (its other end's group led across the line: the H's here cross with it)
      const crossed = said.has(other.at) && other.group != null && other.group.was * other.group.now < 0;
      for (const h of end.hs) {
        const own = end.angle(was, h);
        const angle = end.group ? acrossFrom(own, end.group.was, end.group.now) : crossed ? -own : own;
        if (angle == null) continue;
        const put = end.angle(now, h);
        if (to.has(h) && put * angle > 0 && (clear(put) || !clear(own))) continue;
        const at = now(end.at);
        const line = from(at, now(end.across));
        const reach = from(was(end.at), was(h));
        const k = ownMath.hypot(reach.x, reach.y) / (ownMath.hypot(line.x, line.y) || 1);
        const [c, s] = [ownMath.cos(angle), ownMath.sin(angle)];
        led.set(h, { id: h, x: at.x + k * (line.x * c - line.y * s), y: at.y + k * (line.x * s + line.y * c) });
      }
    }
  }
  return [...led.values()];
}

/**
 * The angle from its double bond of an H that was at `own` with its end's other group at `was`, that group now at `now`: across the double
 * bond from it, in the wide angle the two leave, as great a part of the way from its middle as it was. None where the H was not across.
 */
function acrossFrom(own: number, was: number, now: number): number | null {
  if (own * was >= 0) return null;
  // (from the double bond round by the group's own side: the group at `g`, the H past half a turn, `off` from the middle of the wide angle)
  const g = Math.abs(was);
  const off = Math.PI - Math.abs(own) - g / 2;
  const n = Math.abs(now);
  const kept = off < 0 ? (off * n) / g : (off * (Math.PI - n / 2)) / (Math.PI - g / 2);
  const round = Math.PI + n / 2 + kept;
  // (as an angle on the side across from the group)
  return (now < 0 ? 1 : -1) * (2 * Math.PI - round);
}
