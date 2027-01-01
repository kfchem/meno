/**
 * What stands inside a ring of another structure, bonded to none of it, stays where it stood against that ring as the structure is cleaned
 * up (docs/EDITOR-2D.md, *Clean up*): the iron ion in the middle of a porphyrin's four N, a K+ in a crown ether, a guest in a larger ring.
 * Clean-up lays each piece out about its own middle, and a ring's middle is seldom its structure's: the ion, left where it was on the
 * page, came to lie on one of the N.
 */
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { smallestRings } from "../../../../lib/chem/perception/rings";
import { insidePolygon } from "../../../../lib/chem/shapes";
import type { Relayout } from "../document";
import type { Model } from "../store/types";
import type { Ion } from "./ionsBeside";
import { middleOf, placesAfter, relayoutMoved } from "./wayRound";

type Pt = { x: number; y: number };

/** One that stands in the middle of a ring stood no further off it than this. */
const MIDDLE = L / 2;

/** A piece inside a ring of another: their places among the pieces, the ring's atoms in turn, and those of them the ring holds with - its N, O and S; all, where they are fewer than three. */
export type Guest = { guest: number; host: number; ring: number[]; holds: number[] };

/** The guests among some pieces, by their places (null: none there): each with all its atoms inside a ring of another - the smallest there is. None where either is shown magnified. */
export function guestsIn(pieces: readonly (Model | null)[]): Guest[] {
  const boxes = pieces.map((m) => (m && m.atoms.length && !m.atoms.some((a) => a.magnified) ? boxOf(m.atoms) : null));
  const rings = new Map<number, { ids: number[]; at: Pt[]; size: number }[]>();
  const ringsIn = (i: number) => {
    let known = rings.get(i);
    if (known) return known;
    const { atoms, bonds } = pieces[i]!;
    const index = new Map(atoms.map((a, k) => [a.id, k]));
    const edges = bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [[index.get(b.a)!, index.get(b.b)!] as [number, number]] : []));
    known = smallestRings(atoms.length, edges).map((r) => ({ ids: r.map((k) => atoms[k].id), at: r.map((k) => atoms[k]), size: Math.abs(area(r.map((k) => atoms[k]))) }));
    rings.set(i, known);
    return known;
  };
  return boxes.flatMap((g, guest): Guest[] => {
    if (!g) return [];
    const within = boxes.flatMap((h, host) => {
      if (!h || host === guest || pieces[host]!.bonds.length < 3 || !(h.x0 < g.x0 && g.x1 < h.x1 && h.y0 < g.y0 && g.y1 < h.y1)) return [];
      return ringsIn(host).flatMap((r) => (pieces[guest]!.atoms.every((a) => insidePolygon(a, r.at)) ? [{ host, ...r }] : []));
    });
    if (!within.length) return [];
    const { host, ids } = within.reduce((p, q) => (q.size < p.size ? q : p));
    const el = new Map(pieces[host]!.atoms.map((a) => [a.id, a.el]));
    const holding = ids.filter((id) => /^(N|O|S|P|Se|Te|As)(?![a-z])/.test(el.get(id)!));
    return [{ guest, host, ring: ids, holds: holding.length >= 3 ? holding : ids }];
  });
}

/**
 * What is made of each piece (`out`, as `all` is laid out), each guest moved to where it stood against its ring: in the middle of what the
 * ring holds it with, where it stood about there; else as far from it on the side it was on, by the ring's own turn and size - and in the
 * middle again, where that is not inside the ring as it is now drawn, or nearer an atom of it than the guest stood. A guest of a structure
 * left as it is drawn stays with it.
 */
export function guestsKept(all: readonly (Ion | null)[], out: readonly (Relayout | null)[], guests: readonly Guest[]): (Relayout | null)[] {
  const kept = [...out];
  // (a guest's own guest after it: the ones further out first)
  const depth = (g: Guest): number => 1 + Math.max(0, ...guests.filter((h) => h.guest === g.host).map(depth));
  for (const g of [...guests].sort((p, q) => depth(p) - depth(q))) {
    const [host, guest] = [all[g.host], all[g.guest]];
    const change = kept[g.host];
    if (!host || !guest || !change) continue;
    const before = new Map(host.part.atoms.map((a) => [a.id, a as Pt]));
    const after = placesAfter(host.laid?.part ?? host.part, change);
    if (g.ring.some((id) => !after.has(id))) continue;
    const at = (ids: readonly number[], places: ReadonlyMap<number, Pt>) => ids.map((id) => places.get(id)!);
    const [was, now] = [middleOf(at(g.holds, before)), middleOf(at(g.holds, after))];
    const stood = middleOf(guest.part.atoms);
    let to = now;
    if (Math.hypot(stood.x - was.x, stood.y - was.y) > MIDDLE) {
      const by = carried(at(g.ring, before), at(g.ring, after), was, now, stood);
      const near = (p: Pt, places: ReadonlyMap<number, Pt>) => Math.min(...at(g.ring, places).map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
      if (insidePolygon(by, at(g.ring, after)) && near(by, after) >= Math.min(L, near(stood, before))) to = by;
    }
    const part = guest.laid?.part ?? guest.part;
    const own = kept[g.guest] ?? { atoms: [], bonds: [] };
    const lies = middleOf(placesAfter(part, own).values());
    const by = { x: to.x - lies.x, y: to.y - lies.y };
    if (Math.hypot(by.x, by.y) > 1e-6 * L) kept[g.guest] = relayoutMoved(part, own, by);
  }
  return kept;
}

/** Where `p` comes to as a ring goes from `was` to `now`, its middle from `from` to `to`: turned with it - turned over with it, where it is - and as much further off as the ring is wider. */
function carried(was: readonly Pt[], now: readonly Pt[], from: Pt, to: Pt, p: Pt): Pt {
  // (the turn that lays the one best on the other, as it is and turned over; in complex numbers, the sum of now times was's conjugate - or times was)
  const sum = (over: 1 | -1) =>
    was.reduce(
      (s, w, i) => {
        const [a, b, c, d] = [w.x - from.x, over * (w.y - from.y), now[i].x - to.x, now[i].y - to.y];
        return { x: s.x + c * a + d * b, y: s.y + d * a - c * b };
      },
      { x: 0, y: 0 },
    );
  const [plain, turned] = [sum(1), sum(-1)];
  const over = Math.hypot(turned.x, turned.y) > Math.hypot(plain.x, plain.y) ? -1 : 1;
  const t = over === 1 ? plain : turned;
  const wide = (ps: readonly Pt[], m: Pt) => ps.reduce((s, q) => s + Math.hypot(q.x - m.x, q.y - m.y), 0);
  const k = wide(now, to) / (wide(was, from) || 1) / (Math.hypot(t.x, t.y) || 1);
  const [x, y] = [p.x - from.x, over * (p.y - from.y)];
  return { x: to.x + k * (t.x * x - t.y * y), y: to.y + k * (t.y * x + t.x * y) };
}

const boxOf = (ps: readonly Pt[]) => ({ x0: Math.min(...ps.map((p) => p.x)), x1: Math.max(...ps.map((p) => p.x)), y0: Math.min(...ps.map((p) => p.y)), y1: Math.max(...ps.map((p) => p.y)) });
const area = (ps: readonly Pt[]) => ps.reduce((s, p, i) => s + p.x * ps[(i + 1) % ps.length].y - ps[(i + 1) % ps.length].x * p.y, 0) / 2;
