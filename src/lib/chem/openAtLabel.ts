/**
 * A double bond into a label, where the label is drawn out: NBoc on a C=N, written so by hand or read from a file. The label shows no
 * side of that bond, so nobody has stated its E or Z, and the group drawn out lies on one side only because it has to lie somewhere:
 * the bond is marked open, as the page marks every double bond whose E or Z is not stated (docs/EDITOR-2D.md, *What a label does not
 * say*). A group that a label holds as it was drawn (its atom's `abbrev`) lies as it was drawn, and keeps the side it had - but where the
 * label stands in line with the double bond, or both groups of an end come to one side of it (`openInLine`); likewise a centre beside it.
 * Where a move put the page's bonds in line there, that is marked on the double bond (`leftInLine`): it says neither, whatever the group does.
 */
import { openDoubleBonds, readStereo } from "../layout/drawn";
import { degrees, drawingOf, narrowEnd, type DrawingModel } from "../layout/drawingOf";
import { structuresOf } from "./magnified2d";
import { groupRead, structureCentre } from "./perception/stereo/from2d";
import { cumulatedRuns } from "./perception/stereo/runs";

/** What the mark (`Bond.unsure`) of a double bond that a move left in line begins with; after it, that of a mark the bond had before. */
export const IN_LINE_MARK = "in line|";

/**
 * Whether a move has left the double bond `b`, at a label that holds a group, with the page showing no side of it: it says neither E nor Z.
 * What the group says of it still is carried for the next move alone (ui/features/Workspace/chem/heldGroup `inLineMarked`).
 */
export const leftInLine = (b: { order: number; stereo?: string; unsure?: { as: string } }): boolean =>
  b.order === 2 && (b.stereo ?? "none") === "none" && !!b.unsure?.as.startsWith(IN_LINE_MARK);

/** `model` with each double bond a move left in line (`leftInLine`) as of neither E nor Z: as all but the next move read it. `model` itself where there is none. */
export function inLineOpen<M extends { bonds: readonly (Parameters<typeof leftInLine>[0])[] }>(model: M): M {
  return model.bonds.some(leftInLine) ? { ...model, bonds: model.bonds.map((b) => (leftInLine(b) ? { ...b, stereo: "either" as const } : b)) } : model;
}

/** A drawing's atoms and bonds as its double bonds are found in it, by id. */
type Doubled<B> = { atoms: readonly { id: number; el?: string; charge?: number }[]; bonds: readonly B[] };

/** The runs of cumulated double bonds in `model` (perception/stereo/runs): the atoms of each end to end, by id, and whether it is of an odd number of them. */
export function runsIn(model: Doubled<{ a: number; b: number; order: number }>): { odd: boolean; atoms: readonly number[] }[] {
  const doubled = model.bonds.flatMap((b) => (b.order === 2 ? [b.a, b.b] : []));
  if (new Set(doubled).size === doubled.length) return [];
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const bonds = model.bonds.map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }));
  return cumulatedRuns({ atoms: model.atoms, bonds }).map((r) => ({ odd: r.odd, atoms: r.atoms.map((i) => model.atoms[i].id) }));
}

/**
 * What E or Z is told across in `model`: each double bond, and each odd run of cumulated ones as one (a butatriene's) - its `atoms` end to
 * end, by id, and the `bonds` a mark that it says neither may stand on, the double bond's own or that of either end of the run. A double
 * bond of an even run, an allene's, is none: it has an axis.
 */
export function doublesAcross<B extends { a: number; b: number; order: number }>(model: Doubled<B>): { atoms: readonly number[]; bonds: readonly B[] }[] {
  const doubles = model.bonds.filter((b) => b.order === 2);
  const runs = runsIn(model);
  const alone = (b: B) => ({ atoms: [b.a, b.b], bonds: [b] });
  const within = new Set(runs.flatMap(({ atoms }) => atoms.slice(1).map((x, k) => pair(atoms[k], x))));
  const of = (p: number, q: number) => doubles.find((b) => pair(b.a, b.b) === pair(p, q))!;
  return [
    ...doubles.filter((b) => !within.has(pair(b.a, b.b))).map(alone),
    ...runs.flatMap(({ odd, atoms }) => (odd ? [{ atoms, bonds: [of(atoms[0], atoms[1]), of(atoms[atoms.length - 2], atoms[atoms.length - 1])] }] : [])),
  ];
}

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
 * saying neither marked as of neither E nor Z: at an end of it the one other bond goes straight on from it or back along it, or both go to
 * one side of it (perception/stereo/from2d `groupRead`), so that the drawing says neither, while a file's places alone, read by another
 * program, would name one; and each a move left in line (`leftInLine`), whatever it could have. A stereocentre with a bond into or out of such a group likewise,
 * whose wedges say neither hand - two of its bonds in line, mostly (`openCentres`). `model` itself where there is none, as mostly.
 */
export function openInLine<M extends DrawingModel>(model: M, own: ReadonlySet<number>): M {
  if (!own.size) return model;
  const marked = inLineOpen(model);
  const across = doublesAcross(marked);
  const ends = new Map<number, number[]>(across.flatMap(({ atoms }): [number, number[]][] => [[atoms[0], []], [atoms[atoms.length - 1], []]]));
  for (const b of model.bonds) {
    ends.get(b.a)?.push(b.b);
    ends.get(b.b)?.push(b.a);
  }
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  // (the first of `atoms` an end, the next the one it goes on through)
  const saysNeither = (atoms: readonly number[]): boolean => {
    const [e, f] = atoms;
    const others = ends.get(e)!.filter((w) => w !== f);
    return others.length > 0 && [...atoms, ...others].some((w) => own.has(w)) && endReadAt((x) => at.get(x)!, e, f, others, () => inSomeRing(model.bonds, e, others)) == null;
  };
  const neither = across.filter(({ atoms, bonds }) => !bonds.some((b) => b.stereo === "either") && (saysNeither(atoms) || saysNeither([...atoms].reverse())));
  return openCentres(openOf(marked, neither.map(({ bonds }) => bonds[0])), own);
}

/**
 * `model` with the wedges narrow at a stereocentre bonded into or out of the atoms `own` that the drawing reads no hand from taken as saying
 * neither: a wavy bond, or a plain one where a wavy one would say as much of its other end - a double bond's, or another centre.
 */
function openCentres<M extends DrawingModel>(model: M, own: ReadonlySet<number>): M {
  const degree = degrees(model.bonds);
  const wedged = model.bonds.flatMap((bond) => (bond.stereo === "up" || bond.stereo === "down" ? [{ bond, at: narrowEnd(bond, degree) }] : []));
  const crossed = new Set(model.bonds.flatMap((b) => (own.has(b.a) !== own.has(b.b) ? [b.a, b.b] : [])));
  const asked = new Set(wedged.flatMap(({ at }) => (crossed.has(at) ? [at] : [])));
  if (!asked.size) return model;
  const opened = new Map<DrawingModel["bonds"][number], "wavy" | "none">();
  for (const places of structuresOf(model.atoms, model.bonds)) {
    const ids = new Set(places.map((i) => model.atoms[i].id));
    const here = [...asked].filter((c) => ids.has(c));
    if (!here.length) continue;
    const { atoms, bonds, index } = drawingOf({ atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) });
    const said = readStereo(atoms, bonds);
    const doubled = new Set(bonds.flatMap((b) => (b.order === 2 ? [b.a, b.b] : [])));
    for (const c of here) {
      if (said.tetra.has(index.get(c)!) || !structureCentre(atoms, bonds, index.get(c)!).is) continue;
      for (const { bond, at } of wedged) {
        if (at !== c) continue;
        const far = index.get(bond.a === c ? bond.b : bond.a)!;
        opened.set(bond, doubled.has(far) || structureCentre(atoms, bonds, far).is ? "none" : "wavy");
      }
    }
  }
  return opened.size ? { ...model, bonds: model.bonds.map((b) => (opened.has(b) ? { ...b, stereo: opened.get(b)! } : b)) } : model;
}

/**
 * The one of the bonds from the double bond's end `e` to `others` that E or Z is read by there, the double bond's other end `f`, each atom at
 * `place`: none where the drawing says neither (perception/stereo/from2d `groupRead`). `ringed`: whether a ring holds one of those bonds,
 * asked where it matters.
 */
export function endReadAt(place: (id: number) => { x: number; y: number }, e: number, f: number, others: readonly number[], ringed: () => boolean): number | undefined {
  const at = [e, f, ...others].map(place);
  const groups = others.map((_, k) => k + 2);
  const [open, held] = [false, true].map((h) => groupRead(at, 0, 1, groups, h));
  return others[(open === held || !ringed() ? open : held) - 2];
}

/** Whether a ring holds the bond from `e` to one of `others`, of `bonds`. */
export function inSomeRing(bonds: readonly { a: number; b: number }[], e: number, others: readonly number[]): boolean {
  const near = new Map<number, number[]>();
  for (const { a, b } of bonds) {
    near.set(a, [...(near.get(a) ?? []), b]);
    near.set(b, [...(near.get(b) ?? []), a]);
  }
  return others.some((w) => {
    const seen = new Set([w]);
    for (const x of seen) for (const y of near.get(x)!) if (x !== w || y !== e) seen.add(y);
    return seen.has(e);
  });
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

/** The double bonds of one structure, its atoms given, that could have an E and a Z and state neither, by their two atoms: of an odd run of cumulated ones that of either end. */
function openPairsOf(model: DrawingModel, own: ReadonlySet<number>): string[] {
  const m = { ...model, atoms: model.atoms.filter((a) => own.has(a.id)), bonds: model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
  const d = drawingOf(m);
  const open = openDoubleBonds({
    atoms: d.atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: d.bonds.map(({ a, b, order }) => ({ a, b, order })),
  });
  const straight = new Set(open.straight.map((i) => m.atoms[i].id));
  const either = new Set(open.either.map((k) => pair(m.atoms[d.bonds[k].a].id, m.atoms[d.bonds[k].b].id)));
  return doublesAcross(m).flatMap(({ atoms, bonds }) => {
    const pairs = bonds.map((b) => pair(b.a, b.b));
    return pairs.some((p) => either.has(p)) || (straight.has(atoms[0]) && straight.has(atoms[atoms.length - 1])) ? pairs : [];
  });
}

const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
