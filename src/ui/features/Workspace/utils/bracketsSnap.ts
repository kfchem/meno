import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bracketedGroups } from "../../../../lib/chem/layout2d";
import type { SgroupMark } from "../../../../lib/chem/molecule";
import { outlinesOf } from "../../../../lib/chem/shapes";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { EditorState, Shape } from "../store/types";
import { bracketedOf, bracketsFor, bracketsSaid, boxRound, unitRound, withTheirStructures } from "./bracketsRound";

/**
 * Where a pair of brackets taken from Quick Add comes to stand
 * (docs/PRESENTING.md, *Brackets*): under the pointer, small, on empty
 * page; round what is selected - a repeat unit's on its bonds - where the
 * pointer is on it; else round the structure the pointer is on.
 */

type Pt = { x: number; y: number };
type Box = { x0: number; y0: number; x1: number; y1: number };
/** What brackets are put round: a repeat unit's atoms, or atoms they follow. */
export type BracketsPlace = { kind: "unit" | "round"; ids: ReadonlySet<number>; key: string; box: Box; lines: Pt[][] };

/** A pair put on empty page: how wide and how tall, in page units. */
const FREE = { w: 2.4 * NOMINAL_BOND_LENGTH, h: 2 * NOMINAL_BOND_LENGTH };

/** The box of a pair free on the page, about the pointer. */
export const freeBox = (p: Pt): Box => ({ x0: p.x - FREE.w / 2, y0: p.y - FREE.h / 2, x1: p.x + FREE.w / 2, y1: p.y + FREE.h / 2 });

/** The two lines of brackets, the left one (the lower) first, each from its lower end up: so that one pair eases into another line by line. */
export function pairOf(lines: readonly (readonly Pt[])[]): Pt[][] {
  const mid = (l: readonly Pt[]) => l.reduce((m, p) => ({ x: m.x + p.x / l.length, y: m.y + p.y / l.length }), { x: 0, y: 0 });
  return lines
    .map((l) => (l[0].y > l[l.length - 1].y ? [...l].reverse() : [...l]))
    .sort((a, b) => mid(a).x - mid(b).x || mid(a).y - mid(b).y);
}

/** The lines of brackets standing on a box. */
export const linesOf = (box: Box): Pt[][] => pairOf(outlinesOf({ kind: "brackets", ...box }, 1).map((o) => o.points));

type Drawn = Pick<EditorState, "model" | "shapes" | "docStyle" | "sel">;

/** Where brackets round the atoms `ids` stand, the charge they show standing at no atom. */
export function roundBox(st: Pick<Drawn, "model" | "shapes" | "docStyle">, ids: ReadonlySet<number>): Box | null {
  const b = boxRound(st.model, ids, st.docStyle);
  if (!b) return null;
  const { aside } = bracketsSaid([...st.shapes, { id: 0, kind: "brackets", ...b, around: [...ids] } as Shape], st.model);
  return aside.size ? boxRound(st.model, ids, st.docStyle, aside) : b;
}

/** The lines a repeat unit's brackets round `ids` would be drawn with. */
function unitLines(st: Drawn, ids: ReadonlySet<number>): Pt[][] {
  const mark: SgroupMark = { id: -1, type: "SRU", label: "n" };
  const index = new Map(st.model.atoms.map((a, i) => [a.id, i]));
  const atoms = st.model.atoms.map((a) => ({ ...layoutAtomOf(a), sgroups: ids.has(a.id) ? [mark] : undefined }));
  const [g] = bracketedGroups(atoms, layoutBonds(st.model.bonds, index), editorLayoutOptions(styleOf(st.docStyle)), 1);
  return g ? pairOf(g.lines) : [];
}

/** The places there are for brackets in the drawing, asked at each move of the pointer: worked out once, where first asked for. */
export function bracketsPlaces(st: Drawn): (p: Pt) => BracketsPlace | null {
  const made = new Map<string, BracketsPlace | null>();
  const taken = (ids: ReadonlySet<number>) => st.shapes.some((s) => s.kind === "brackets" && s.around?.length === ids.size && s.around.every((id) => ids.has(id)));
  const place = (key: string, ids: ReadonlySet<number>, kind: "unit" | "round"): BracketsPlace | null => {
    if (made.has(key)) return made.get(key)!;
    const box = (kind === "unit" ? unitRound(st.model, ids) != null : taken(ids)) ? null : roundBox(st, ids);
    const at = box && { kind, ids, key: `${kind}:${key}`, box, lines: kind === "unit" ? unitLines(st, ids) : linesOf(box) };
    made.set(key, at);
    return at;
  };
  const chosen = bracketedOf(st.sel, st.model);
  const structures: { ids: Set<number>; box: Box }[] = [];
  const seen = new Set<number>();
  for (const a of st.model.atoms) {
    if (seen.has(a.id)) continue;
    const ids = withTheirStructures(st.model.bonds, [a.id]);
    for (const id of ids) seen.add(id);
    const at = st.model.atoms.filter((x) => ids.has(x.id));
    const [xs, ys] = [at.map((x) => x.x), at.map((x) => x.y)];
    // (as far as brackets round it could stand: its labels and the gap with it)
    structures.push({ ids, box: { x0: Math.min(...xs) - NOMINAL_BOND_LENGTH, y0: Math.min(...ys) - NOMINAL_BOND_LENGTH, x1: Math.max(...xs) + NOMINAL_BOND_LENGTH, y1: Math.max(...ys) + NOMINAL_BOND_LENGTH } });
  }
  const inside = (p: Pt, b: Box) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
  const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
  return (p) => {
    if (chosen.size) {
      const at = place("selection", chosen, bracketsFor(st.model, chosen));
      if (at && inside(p, at.box)) return at;
    }
    const under = structures
      .filter((s) => inside(p, s.box))
      .flatMap((s) => place(String(Math.min(...s.ids)), s.ids, "round") ?? [])
      .filter((s) => inside(p, s.box))
      .sort((a, b) => area(a.box) - area(b.box));
    return under[0] ?? null;
  };
}
