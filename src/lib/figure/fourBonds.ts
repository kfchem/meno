/**
 * The atoms of four bonds, in no ring, of a structure read from a figure and made regular (lib/layout/regularise): each set in the form the
 * figure draws it in (the page's figures `modelOf`). Three forms are drawn: the cross, four bonds at 90 degrees; the fan, three bonds at 60
 * degrees opposite the fourth - a tert-butyl's, a CF3's; and the pair, two bonds at 60 degrees opposite two at 120 - a CMe2's in a chain. A
 * program draws the last two at whatever width it has, 60 to 80 degrees; bond by bond, a fan drawn at 70 is near enough a cross to have been
 * made one, and an atom whose first bond was turned as it was made regular came out as none of the three. Which form is drawn is told here, by
 * all four gaps at once. Pure.
 */
import { isMetal, perceive } from "../layout/perceive";
import * as ownMath from "../ownMath";

type Pt = { x: number; y: number };
type Atom = Pt & { el: string; charge?: number };
type Bond = { a: number; b: number; order: number; stereo?: boolean };

const DEG = Math.PI / 180;
/** The forms, by the gaps between their bonds going round, in degrees; the cross first, so that it is taken where two are as near. */
const FORMS: readonly (readonly number[])[] = [
  [90, 90, 90, 90],
  [120, 60, 60, 120],
  [120, 90, 60, 90],
];
/** How far a gap may be drawn from a form's, in degrees, for the atom to be drawn in it: by convention, as no text gives an angle. */
const MOST_OFF = 25;
/** How near two atoms not bonded may come, in bonds, where they are not drawn so near (as lib/layout/regularise has it). */
const NEAREST = 0.45;

/** The form four gaps are drawn in, in the gaps' own order; none where they are near none. */
export function formDrawn(gaps: readonly number[]): readonly number[] | null {
  let best: { form: readonly number[]; off: number } | null = null;
  for (const f of FORMS)
    for (let turn = 0; turn < 4; turn++) {
      const form = f.map((_, i) => f[(i + turn) % 4]);
      const off = Math.max(...form.map((g, i) => Math.abs(g - gaps[i])));
      if (!best || off < best.off - 1e-6) best = { form, off };
    }
  return best && best.off <= MOST_OFF ? best.form : null;
}

/**
 * Where each atom of a structure made regular (`made`) goes, the bonds of its four-bond atoms at the angles of the form each is `drawn` in: the
 * largest part at such an atom stays, the others are turned about it, each whole. Left as made: an atom of a ring, whose groups go by its ring; a
 * metal and its neighbours; an atom with a wedge or a hash, read by where its bonds lie; one drawn in none of the forms; and one whose parts,
 * so turned, would come to lie on something, or cross it.
 */
export function inFormsDrawn(made: readonly Pt[], drawn: readonly Atom[], bonds: readonly Bond[], bond: number): Pt[] {
  let at: Pt[] = made.map(({ x, y }) => ({ x, y }));
  const mol = perceive({ atoms: drawn.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) })), bonds: bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })) });
  const other = (i: number) => isMetal(drawn[i].el) || drawn[i].el === "*";
  const way = (p: readonly Pt[], u: number, v: number) => ownMath.atan2(p[v].y - p[u].y, p[v].x - p[u].x) / DEG;
  const round = (d: number) => ((d % 360) + 360) % 360;
  mol.neighbours.forEach((ns, u) => {
    if (ns.length !== 4 || mol.systemOf[u] >= 0 || other(u) || ns.some(other) || bonds.some((b) => b.stereo && (b.a === u || b.b === u))) return;
    // (what hangs on each bond, all of it: the atom is in no ring)
    const parts = ns.map((v) => {
      const part = new Set([v]);
      for (const i of part) for (const n of mol.neighbours[i]) if (n !== u) part.add(n);
      return part;
    });
    // (the bonds in their order round the atom, from the one that stays)
    const stays = ns[parts.reduce((m, p, i) => (p.size > parts[m].size ? i : m), 0)];
    const from = (p: readonly Pt[], v: number) => (v === stays ? 0 : round(way(p, u, v) - way(p, u, stays)));
    const order = [...ns].sort((v, w) => from(drawn, v) - from(drawn, w));
    if (order.some((v, k) => k > 0 && from(at, v) <= from(at, order[k - 1]))) return;
    const form = formDrawn(order.map((v, k) => (k < 3 ? from(drawn, order[k + 1]) : 360) - from(drawn, v)));
    if (!form) return;
    const set = at.map((p) => ({ ...p }));
    let to = 0;
    order.slice(1).forEach((v, k) => {
      to += form[k];
      const by = (to - from(at, v)) * DEG;
      const [c, s] = [ownMath.cos(by), ownMath.sin(by)];
      for (const n of parts[ns.indexOf(v)]) {
        const d = { x: at[n].x - at[u].x, y: at[n].y - at[u].y };
        set[n] = { x: at[u].x + d.x * c - d.y * s, y: at[u].y + d.x * s + d.y * c };
      }
    });
    if (!meets(set, at, bonds, NEAREST * bond)) at = set;
  });
  return at;
}

/** Whether two atoms not bonded are nearer than `near`, or two bonds cross, that are not `before`. */
function meets(now: readonly Pt[], before: readonly Pt[], bonds: readonly Bond[], near: number): boolean {
  const bonded = new Set(bonds.flatMap((b) => [`${b.a},${b.b}`, `${b.b},${b.a}`]));
  const close = (p: readonly Pt[], i: number, j: number) => ownMath.hypot(p[i].x - p[j].x, p[i].y - p[j].y) < near;
  const side = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const cross = (p: readonly Pt[], b: Bond, c: Bond) =>
    side(p[b.a], p[b.b], p[c.a]) * side(p[b.a], p[b.b], p[c.b]) < 0 && side(p[c.a], p[c.b], p[b.a]) * side(p[c.a], p[c.b], p[b.b]) < 0;
  return (
    now.some((_, i) => now.some((_, j) => j > i && !bonded.has(`${i},${j}`) && close(now, i, j) && !close(before, i, j))) ||
    bonds.some((b, i) => bonds.some((c, j) => j > i && b.a !== c.a && b.a !== c.b && b.b !== c.a && b.b !== c.b && cross(now, b, c) && !cross(before, b, c)))
  );
}
