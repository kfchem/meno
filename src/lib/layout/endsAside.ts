/**
 * A group of one atom - an OH, a methyl - turned a little about the atom it hangs from, where its label lies on a bond or its bond runs
 * through a label, and no reading of the label clears it (docs/LAYOUT-2D.md, *Room*): tacrolimus's OH on a carbon with four bonds, its H
 * on the wedge of the methyl on the next. Only such a group is moved, whole and at its own length; a ring, a chain and all else stand as
 * they were drawn.
 */
import { angleOf, cross, dot, rotate, sub, TIE, type Point } from "./geometry";
import type { Layout2D } from "./engine";
import { isMetal, type LayoutInput } from "./perceive";

/** How far one is turned at most, in degrees: past that its bond no longer reads as standing where the lattice puts it. */
export const ASIDE_MOST = 20;
/** How near its bond may come to another at the same atom, in degrees: nearer, a wedge there and the line beside it run together. */
const BONDS_APART = 35;

/** The angle between two bonds, in degrees. */
const between = (p: Point, q: Point): number => (Math.abs(angleOf({ x: dot(p, q), y: cross(p, q) })) * 180) / Math.PI;

/** The room it is turned for, in that the page keeps round a label (labelsRead `LABEL_CLEARANCE`): twice that, to be seen at once, or what there is. */
const ROOMS = [2, 1.5, 1];

/**
 * `laid`, a whole drawing with its labels read as they finally are, with each such group turned by the least angle that gives its place
 * room. `places`: each place where a bond or a label comes nearer to a label than `by` of the room the page keeps round one (`a/b-c`,
 * `a~b`, labelsRead `landingOf`). A turn is taken only where that place is gone and no other came as near, and where `noWorse` finds the
 * drawing as good as before.
 */
export function endsAside(input: LayoutInput, laid: Layout2D, places: (out: Layout2D, by: number) => ReadonlySet<string>, noWorse: (out: Layout2D, than: Layout2D) => boolean): Layout2D {
  const tight = places(laid, 1);
  if (!tight.size) return laid;
  const near = input.atoms.map(() => [] as { to: number; order: number }[]);
  for (const b of input.bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  const at = (out: Layout2D, a: number): Point => ({ x: out.x[a], y: out.y[a] });
  const faceOn = new Set(input.atoms.flatMap((a) => a.pi ?? []));
  // (an atom at the end of one single bond, on an atom with others on it; neither drawn in depth, nor bound to a metal, whose shape says where)
  // (nor on one whose four bonds stand as a cross, which is itself what is drawn: BrF4-, SF4)
  const isCross = (on: number) => {
    const ways = near[on].map((b) => sub(at(laid, b.to), at(laid, on)));
    return ways.length === 4 && ways.every((p) => ways.filter((q) => Math.abs(between(p, q) - 90) < 1).length === 2);
  };
  const isEnd = (a: number) => {
    const on = near[a].length === 1 && near[a][0].order === 1 ? near[a][0].to : null;
    return on != null && near[on].length > 1 && !isCross(on) && laid.depth[a] == null && laid.depth[on] == null && !isMetal(input.atoms[on].el) && !faceOn.has(a) && !faceOn.has(on);
  };
  const below = (p: number, q: number) => (Math.abs(laid.y[p] - laid.y[q]) > TIE ? laid.y[p] - laid.y[q] : laid.x[p] - laid.x[q]);
  // (by where they lie, a bare one before one with a label: what is turned must not hang on the order the atoms are given in)
  const groups = [...tight].map((place) => ({
    place,
    ends: [...new Set(place.split(/[/~-]/).filter((k) => /^\d+$/.test(k)).map(Number))]
      .filter(isEnd)
      .sort((p, q) => Number(input.atoms[q].el === "C") - Number(input.atoms[p].el === "C") || below(p, q)),
  })).filter(({ ends }) => ends.length);
  groups.sort((p, q) => below(p.ends[0], q.ends[0]));
  let out = laid;
  for (const { place, ends } of groups) {
    const from = out;
    if (!places(from, 1).has(place)) continue;
    const turned = (end: number, deg: number): Layout2D | null => {
      const on = near[end][0].to;
      const was = sub(at(from, end), at(from, on));
      const to = rotate(was, (deg * Math.PI) / 180);
      const others = near[on].filter((b) => b.to !== end).map((b) => sub(at(from, b.to), at(from, on)));
      if (others.some((o) => between(o, to) < Math.min(BONDS_APART, between(o, was)))) return null;
      return { ...from, x: from.x.map((x, a) => (a === end ? from.x[on] + to.x : x)), y: from.y.map((y, a) => (a === end ? from.y[on] + to.y : y)) };
    };
    const cleared = (by: number): Layout2D | null => {
      const were = places(from, by);
      for (let deg = 1; deg <= ASIDE_MOST; deg++) {
        for (const end of ends) for (const way of [1, -1]) {
          const tried = turned(end, way * deg);
          if (!tried) continue;
          const then = places(tried, by);
          if (!then.has(place) && [...then].every((k) => were.has(k)) && noWorse(tried, from)) return tried;
        }
      }
      return null;
    };
    for (const by of ROOMS) {
      const tried = cleared(by);
      if (!tried) continue;
      out = tried;
      break;
    }
  }
  return out;
}
