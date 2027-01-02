import type { DrawingStyle } from "../../../../lib/chem/style";
import type { EditorState } from "../store/types";
import { selectedBox, type Box } from "../utils/extent";
import { groupSelection, type Group } from "../utils/smartSelect";
import { cardRect } from "../pageGl/conversationFrame";
import { cardHighOf } from "../workflow/kinds";
import { CARD_W } from "../workflow/look";

type Pt = { x: number; y: number };

/** A thing of a group by its box: `words`, where that is all the form it has - its light's corners are round then. */
export type HeldBox = Box & { words?: boolean };

/** What of a group a hold lights, on the page: its structures' atoms and bonds, and a box for each other thing - a set's frame, a step's card, a conversation's card. */
export type HeldParts = { atoms: { id: number; x: number; y: number }[]; bonds: { id: number; a: Pt; b: Pt }[]; boxes: HeldBox[] };

const NOTHING: Group = { atoms: [], bonds: [], molecules: [], pictures: [], texts: [], pdfs: [], captions: [], arrows: [], pluses: [], shapes: [], inks: [], slides: [], cycles: [], sets: [], steps: [], wires: [], conversations: [], pushes: [] };

const within = (a: Box, b: Box) => a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;

/**
 * What a long press would take, as it is lit while held (HeldGroup2D): the
 * atoms and bonds of `g`, and the box of each other thing in it as it is
 * drawn (utils/extent `selectedBox`) - none for what lies inside a set's
 * frame that is lit itself, so nothing is lit twice over. `zoom`: the view's.
 */
export function heldParts(st: EditorState, g: Group, style: DrawingStyle, zoom = 1): HeldParts {
  const atomsIn = new Set(g.atoms);
  const atoms = st.model.atoms.filter((a) => atomsIn.has(a.id)).map((a) => ({ id: a.id, x: a.x, y: a.y }));
  const at = new Map(atoms.map((a) => [a.id, a]));
  const bondsIn = new Set(g.bonds);
  const bonds = st.model.bonds.flatMap((b) => {
    const p = at.get(b.a);
    const q = at.get(b.b);
    return bondsIn.has(b.id) && p && q ? [{ id: b.id, a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y } }] : [];
  });
  const frames: Box[] = [];
  for (const id of g.sets) {
    const b = st.sets.find((x) => x.id === id);
    if (b) frames.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });
  }
  const boxes: HeldBox[] = [...frames];
  const tables = new Set(st.captions.filter((c) => c.grid).map((c) => c.id));
  for (const id of g.steps) {
    const s = st.steps.find((x) => x.id === id);
    if (s) boxes.push({ x0: s.x, y0: s.y - cardHighOf(s.kind), x1: s.x + CARD_W, y1: s.y });
  }
  for (const id of g.conversations) {
    const c = st.conversations.find((x) => x.id === id);
    const r = c && !c.wholePage ? cardRect(c) : null;
    if (r) boxes.push(r);
  }
  // (each other thing by itself, as it is drawn: its box as the selection's, it alone selected)
  const alone = (part: Partial<Group>): Box | null => selectedBox({ ...st, ...groupSelection({ ...NOTHING, ...part }, null) }, style, zoom);
  const each: Partial<Group>[] = [
    ...g.molecules.map((id) => ({ molecules: [id] })),
    ...g.pictures.map((id) => ({ pictures: [id] })),
    ...g.texts.map((id) => ({ texts: [id] })),
    ...g.pdfs.map((id) => ({ pdfs: [id] })),
    ...g.captions.map((id) => ({ captions: [id] })),
    ...g.arrows.map((id) => ({ arrows: [id] })),
    ...g.pluses.map((id) => ({ pluses: [id] })),
    ...g.shapes.map((id) => ({ shapes: [id] })),
    ...g.inks.map((id) => ({ inks: [id] })),
    ...g.slides.map((id) => ({ slides: [id] })),
    ...g.cycles.map((id) => ({ cycles: [id] })),
    // (an orbital free on the page: one on an atom is lit with it, and has no box of its own)
    ...g.pushes.map((id) => ({ pushes: [id] })),
  ];
  for (const part of each) {
    const b = alone(part);
    if (b && !frames.some((f) => within(b, f))) boxes.push(part.captions?.some((id) => !tables.has(id)) || part.pluses ? { ...b, words: true } : b);
  }
  const framed = (p: Pt) => frames.some((f) => within({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }, f));
  return { atoms: atoms.filter((a) => !framed(a)), bonds: bonds.filter((b) => !framed(b.a) || !framed(b.b)), boxes };
}

/** How far from `from` the farthest of what is lit lies: where the light reaches just as the hold is done. */
export function heldReach(parts: HeldParts, from: Pt): number {
  const d = (p: Pt) => Math.hypot(p.x - from.x, p.y - from.y);
  const far = [...parts.atoms.map(d), ...parts.boxes.flatMap((b) => [b.x0, b.x1].flatMap((x) => [b.y0, b.y1].map((y) => d({ x, y }))))];
  return Math.max(1e-6, ...far);
}
