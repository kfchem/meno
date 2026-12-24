/**
 * A double bond into a label, where the label is drawn out: NBoc on a C=N, written so by hand or read from a file. The label shows no
 * side of that bond, so nobody has stated its E or Z, and the group drawn out lies on one side only because it has to lie somewhere:
 * the bond is marked open, as the page marks every double bond whose E or Z is not stated (docs/EDITOR-2D.md, *What a label does not
 * say*). A group that a label holds as it was drawn (its atom's `abbrev`) lies as it was drawn, and keeps the side it had - but where the
 * label stands in line with the double bond, on neither side of it (`openInLine`).
 */
import { openDoubleBonds } from "../layout/drawn";
import { drawingOf, type DrawingModel } from "../layout/drawingOf";
import * as ownMath from "../ownMath";
import { structuresOf } from "./magnified2d";
import { IN_LINE } from "./perception/stereo/from2d";

/**
 * `model` with those of its double bonds `ids` that could have an E and a Z (lib/layout/drawn `openDoubleBonds`) marked as of neither: a
 * label was just drawn out at an end of each. One already marked stays as it is. `model` itself where there is none. Asked of each
 * bond's own structure alone, one at a time: what else is on the page has no say in it, and asked of the whole page it took seconds.
 */
export function openAtLabel<M extends DrawingModel & { bonds: readonly (DrawingModel["bonds"][number] & { id: number })[] }>(model: M, ids: readonly number[]): M {
  const bonds: readonly (DrawingModel["bonds"][number] & { id: number })[] = model.bonds;
  return openOf(model, bonds.filter((b) => ids.includes(b.id)));
}

/**
 * `model`, the groups held under labels in it drawn out as the atoms `own`, with each double bond at one of them that such a label leaves
 * in line marked as of neither E nor Z: at an end of it the one other bond goes straight on from it (perception/stereo/from2d `IN_LINE`),
 * so that the drawing says neither, while a file's places alone would still lie to one side of it by a hair. `model` itself where there
 * is none, as mostly.
 */
export function openInLine<M extends DrawingModel>(model: M, own: ReadonlySet<number>): M {
  if (!own.size) return model;
  const doubles = model.bonds.filter((b) => b.order === 2);
  const ends = new Map<number, number[]>(doubles.flatMap((b): [number, number[]][] => [[b.a, []], [b.b, []]]));
  for (const b of model.bonds) {
    ends.get(b.a)?.push(b.b);
    ends.get(b.b)?.push(b.a);
  }
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const straightOn = (e: number, f: number): boolean => {
    const others = ends.get(e)!.filter((w) => w !== f);
    const [p, u] = [at.get(e)!, at.get(f)!];
    return (
      others.length > 0 &&
      [e, f, ...others].some((w) => own.has(w)) &&
      others.every((w) => {
        const [ux, uy, wx, wy] = [p.x - u.x, p.y - u.y, at.get(w)!.x - p.x, at.get(w)!.y - p.y];
        return Math.abs(ownMath.atan2(ux * wy - uy * wx, ux * wx + uy * wy)) < IN_LINE;
      })
    );
  };
  return openOf(model, doubles.filter((b) => straightOn(b.a, b.b) || straightOn(b.b, b.a)));
}

/** `model` with those of the bonds `among` that could have an E and a Z marked as of neither. */
function openOf<M extends DrawingModel>(model: M, among: DrawingModel["bonds"]): M {
  const asked = among.filter((b) => b.order === 2 && (b.stereo ?? "none") === "none");
  if (!asked.length) return model;
  const ends = new Set(asked.flatMap((b) => [b.a, b.b]));
  const marked = new Set<string>();
  for (const places of structuresOf(model.atoms, model.bonds)) {
    if (places.some((i) => ends.has(model.atoms[i].id))) for (const p of openPairsOf(model, new Set(places.map((i) => model.atoms[i].id)))) marked.add(p);
  }
  const here = new Set(asked.filter((b) => marked.has(pair(b.a, b.b))));
  return here.size ? { ...model, bonds: model.bonds.map((b) => (here.has(b) ? { ...b, stereo: "either" as const } : b)) } : model;
}

/** The double bonds of one structure, its atoms given, that could have an E and a Z and state neither, by their two atoms. */
function openPairsOf(model: DrawingModel, own: ReadonlySet<number>): string[] {
  const m = { ...model, atoms: model.atoms.filter((a) => own.has(a.id)), bonds: model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
  const d = drawingOf(m);
  const open = openDoubleBonds({
    atoms: d.atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: d.bonds.map(({ a, b, order }) => ({ a, b, order })),
  });
  const straight = new Set(open.straight);
  return d.bonds.flatMap((b, k) => (open.either.includes(k) || (b.order === 2 && straight.has(b.a) && straight.has(b.b)) ? [pair(m.atoms[b.a].id, m.atoms[b.b].id)] : []));
}

const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
