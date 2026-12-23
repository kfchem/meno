import type { Drawn, EditorState } from "../store/types";
import { fragmentsOf } from "../../../../lib/chem/fragments";
import { relationAtoms } from "../../../../lib/chem/relation";
import { setMembers } from "../workflow/entries";
import { partsOf } from "../workflow/parts";
import { numberTextOff } from "./atomNumbers";
import type { partTaken } from "./partTaken";
import { refPageOf } from "./relations";
import { fillsAmong } from "./rings";

type Taken = NonNullable<ReturnType<typeof partTaken>>;
type Thing = { id: number };

const alike = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** The things of a page a cut takes each for itself, as the clipboard is given them: not the page a PDF is open at, nor how it is read. */
const ON_THEIR_OWN = {
  captions: (s: EditorState) => s.captions,
  arrows: (s: EditorState) => s.arrows,
  pluses: (s: EditorState) => s.pluses,
  pictures: (s: EditorState) => s.pictures,
  slides: (s: EditorState) => s.slides,
  shapes: (s: EditorState) => s.shapes,
  inks: (s: EditorState) => s.inks,
  cycles: (s: EditorState) => s.cycles,
  pdfs: (s: EditorState) => s.pdfs.map(({ page: _p, reading: _r, ...p }) => p),
  sheets: (s: EditorState) => s.texts.map(({ id, name, text, markdown, at, icon }) => ({ id, name, text, markdown, at, icon })),
} as const satisfies Partial<Record<keyof Drawn, (s: EditorState) => readonly Thing[]>>;

/** Of the things `ids`, those that go - on the page `now` as they `was` - those that stay, changed since, and nothing of those gone already. */
function sorted(ids: readonly number[], was: readonly Thing[], now: readonly Thing[], open: (id: number) => boolean = () => false): { go: Set<number>; stay: Set<number> } {
  const [before, after] = [was, now].map((xs) => new Map(xs.map((x) => [x.id, x])));
  const go = new Set<number>();
  const stay = new Set<number>();
  for (const id of ids) if (after.has(id)) (!open(id) && alike(before.get(id), after.get(id)) ? go : stay).add(id);
  return { go, stay };
}

/** The structures cut (`cut`) that stay, each by its atoms: one changed since, one written or drawn on now, one something is bonded or drawn to since. */
function structuresThatStay(cut: Drawn, was: EditorState, now: EditorState): Set<number>[] {
  const at = new Map(cut.atoms.map((a, i) => [a.id, i]));
  const joined = cut.bonds.flatMap((b) => (at.has(b.a) && at.has(b.b) ? [{ a1: at.get(b.a)!, a2: at.get(b.b)! }] : []));
  const pieces = fragmentsOf(cut.atoms.length, joined).map((p) => new Set(p.map((i) => cut.atoms[i].id)));
  const pieceOf = new Map(pieces.flatMap((p) => [...p].map((id) => [id, p] as const)));
  // (what each structure is on a page: its atoms, the bonds and arrows within it and the fills of its rings - and those that join it to
  //  the rest, which go with it)
  const seen = (s: EditorState) => {
    const model = s.fullModel ?? s.model;
    const page = refPageOf(model);
    const of = new Map(pieces.map((p) => [p, { atoms: [] as unknown[], within: [] as unknown[], out: new Map<string, unknown>(), fills: fillsAmong(s.ringFills, p) }]));
    for (const a of model.atoms) if (pieceOf.has(a.id)) of.get(pieceOf.get(a.id)!)!.atoms.push(numberTextOff(a));
    const joins = (key: string, x: unknown, ids: readonly number[]) => {
      for (const p of new Set(ids.flatMap((id) => pieceOf.get(id) ?? []))) {
        if (ids.every((id) => p.has(id))) of.get(p)!.within.push(x);
        else of.get(p)!.out.set(key, x);
      }
    };
    for (const b of model.bonds) joins(`bond ${b.id}`, b, [b.a, b.b, ...(b.endpoints ?? [])]);
    for (const r of s.relations ?? []) joins(`arrow ${r.id}`, r, relationAtoms(r, page) ?? []);
    return of;
  };
  const [before, after] = [seen(was), seen(now)];
  const inHand = new Set<number | null | undefined>([
    ...(now.labelEdit.active ? [now.labelEdit.atomId, ...(now.labelEdit.atoms ?? [])] : []),
    ...(now.moveDrag.active ? [now.moveDrag.atomId, now.moveDrag.bond?.with] : []),
    ...(now.extend.active ? [now.extend.atomId] : []),
  ]);
  return pieces.filter((p) => {
    const [a, b] = [before.get(p)!, after.get(p)!];
    if (!b.atoms.length) return false;
    return (
      [...p].some((id) => inHand.has(id)) ||
      !alike([a.atoms, a.within, a.fills], [b.atoms, b.within, b.fills]) ||
      [...b.out].some(([key, x]) => !alike(a.out.get(key), x))
    );
  });
}

/**
 * What of a cut leaves the page once the clipboard is written (docs/EDITOR-2D.md, *Copy, cut and paste*): what it took is fixed when the
 * key is pressed (`taken`, of the page as it `was`), by what each thing is and not by where the pointer is since. Each - a structure, a
 * caption, a molecule in 3D - goes only where the page holds it `now` as the clipboard was given it: `part` and `ids3d`, none of them
 * with nothing left to take. One changed since stays, and so does one being written in or drawn on; `stay`, how many. What is only looked
 * at - how a molecule in 3D is turned, drawn, or which of its frames is shown, the page a PDF is open at - is no change.
 */
export function cutLands(taken: Taken, was: EditorState, now: EditorState): { part: Drawn | null; ids3d: number[]; stay: number } {
  const cut = taken.cut ?? taken.part;
  const held = structuresThatStay(cut, was, now);
  let stay = held.length;
  const kept = new Set(held.flatMap((p) => [...p]));
  const [modelWas, modelNow] = [was, now].map((s) => s.fullModel ?? s.model);
  const onPage = new Set(modelNow.atoms.map((a) => a.id));
  const cutAtoms = new Set(cut.atoms.map((a) => a.id));
  const count = (s: ReturnType<typeof sorted>) => {
    stay += s.stay.size;
    return s;
  };
  // (a bond, or an arrow on the atoms, that goes alone: its atoms stay where they are)
  const bonds = count(sorted(cut.bonds.filter((b) => !cutAtoms.has(b.a) && !cutAtoms.has(b.b)).map((b) => b.id), modelWas.bonds, modelNow.bonds));
  const page = refPageOf(modelWas);
  const onKept = (ids: readonly number[] | null) => !!ids?.some((id) => kept.has(id));
  const relationsCut = cut.relations ?? [];
  const alone = relationsCut.filter((r) => !relationAtoms(r, page)?.some((id) => cutAtoms.has(id))).map((r) => r.id);
  const relations = count(sorted(alone, was.relations ?? [], now.relations ?? []));
  const part: Drawn = {
    ...cut,
    atoms: cut.atoms.filter((a) => !kept.has(a.id) && onPage.has(a.id)),
    bonds: cut.bonds.filter((b) => (cutAtoms.has(b.a) || cutAtoms.has(b.b) ? !onKept([b.a, b.b]) && onPage.has(b.a) && onPage.has(b.b) : bonds.go.has(b.id))),
    relations: relationsCut.filter((r) => (alone.includes(r.id) ? relations.go.has(r.id) : !onKept(relationAtoms(r, page)))),
  };
  for (const kind of Object.keys(ON_THEIR_OWN) as (keyof typeof ON_THEIR_OWN)[]) {
    const things = cut[kind] as readonly Thing[] | undefined;
    if (!things?.length) continue;
    const { go } = count(sorted(things.map((x) => x.id), ON_THEIR_OWN[kind](was), ON_THEIR_OWN[kind](now), (id) => kind === "captions" && now.captionEdit?.id === id));
    Object.assign(part, { [kind]: things.filter((x) => go.has(x.id)) });
  }
  // (as the document holds each, and what its search has found so far: a conformer come in since is not on the clipboard)
  const held3d = (s: EditorState) => s.molecules3d.map(({ look: _l, ...m }) => m);
  const in3d = count(sorted(taken.ids3d, held3d(was), held3d(now)));
  if (cut.flow) {
    const ids = { sets: new Set(cut.flow.sets.map((b) => b.id)), steps: new Set(cut.flow.steps.map((s) => s.id)) };
    // (a set stays with a thing in it that stays, or that came into it since; a result set's frame is fitted to what it holds by itself)
    const goes = { atoms: new Set(part.atoms.map((a) => a.id)), pictures: new Set((part.pictures ?? []).map((p) => p.id)) };
    const complete = (id: number) => {
      const set = now.sets.find((b) => b.id === id);
      if (!set) return true;
      const m = setMembers(now, set);
      return m.structures.flat().every((a) => goes.atoms.has(a)) && m.molecules.every((x) => in3d.go.has(x)) && m.pictures.every((x) => goes.pictures.has(x));
    };
    const flow = (s: EditorState) => partsOf(s, ids.sets, ids.steps);
    const [a, b] = [flow(was), flow(now)];
    const frameOff = (sets: typeof a.sets) => sets.map((x) => (x.made || was.sets.some((w) => w.id === x.id && w.made) ? { ...x, x0: 0, y0: 0, x1: 0, y1: 0 } : x));
    const sets = count(sorted([...ids.sets], frameOff(a.sets), frameOff(b.sets), (id) => !complete(id)));
    const begun = (id: number) => !!now.steps.find((s) => s.id === id)?.running && !was.steps.find((s) => s.id === id)?.running;
    const steps = count(sorted([...ids.steps], a.steps, b.steps, begun));
    part.flow = { ...cut.flow, sets: cut.flow.sets.filter((x) => sets.go.has(x.id)), steps: cut.flow.steps.filter((x) => steps.go.has(x.id)) };
  }
  const ids3d = [...in3d.go];
  const any = ids3d.length || part.flow?.sets.length || part.flow?.steps.length || part.bonds.length || part.atoms.length || part.relations?.length || Object.keys(ON_THEIR_OWN).some((k) => (part[k as keyof typeof ON_THEIR_OWN]?.length ?? 0) > 0);
  return { part: any ? part : null, ids3d, stay };
}
