/**
 * A step, a set or a conversation moved by itself - a step by its card, a
 * Repeat, a set or a conversation by its tab - as the guides see it
 * (docs/PRESENTING.md, *Guides*; utils/guiding `guideMove`): its own box,
 * what moves with it, and the boxes of the other steps, sets and
 * conversations there to line up with, besides all else on the page.
 */
import type { EditorState } from "../store/types";
import { setMembers } from "../workflow/entries";
import { cardHighOf } from "../workflow/kinds";
import { CARD_W } from "../workflow/look";
import { unseenSets } from "../workflow/onPage";
import { repeatBox } from "../workflow/repeat";
import type { Box } from "./extent";

/** One of them moved by itself. */
export type FrameAlone = { step: number } | { set: number } | { conversation: number };

type Page = Pick<EditorState, "model" | "molecules3d" | "pictures" | "steps" | "sets" | "wires" | "conversations">;
type Step = Page["steps"][number];

/** What moves, and what it is lined up with: `box`, its own; `carried`, what moves with it - not to be lined up with; `frames`, the other steps', sets' and conversations' boxes. */
export type FramedMove = { box: Box; carried: { atoms: Set<number>; molecules: Set<number>; pictures: Set<number> }; frames: Box[] };

/** How far a box may stand past a frame's line and still lie inside it, in the page's units: a rounding. */
const EPS = 1e-9;

/** The box round a step's card shut (workflow/parts `partsBounds`), and round a Repeat's frame too. */
export function stepBox(s: Pick<Step, "x" | "y" | "kind" | "frame">): Box {
  const card = { x0: s.x, y0: s.y - cardHighOf(s.kind), x1: s.x + CARD_W, y1: s.y };
  if (!s.frame) return card;
  const f = repeatBox({ x: s.x, y: s.y, frame: s.frame });
  return { x0: Math.min(card.x0, f.x0), y0: Math.min(card.y0, f.y0), x1: Math.max(card.x1, f.x1), y1: Math.max(card.y1, f.y1) };
}

/** A frame's box, its corners in order. */
const frameBox = (f: { x0: number; y0: number; x1: number; y1: number }): Box => ({ x0: Math.min(f.x0, f.x1), y0: Math.min(f.y0, f.y1), x1: Math.max(f.x0, f.x1), y1: Math.max(f.y0, f.y1) });

/** Whether `box` lies inside `frame`. */
const inside = (box: Box, frame: Box) => box.x0 >= frame.x0 - EPS && box.x1 <= frame.x1 + EPS && box.y0 >= frame.y0 - EPS && box.y1 <= frame.y1 + EPS;

/**
 * What `alone` is as it is moved by itself, on the page `st`: its own box -
 * a step's card shut, a Repeat's frame with its card, a set's or a
 * conversation's frame - what moves with it - a set's members, a Repeat's
 * steps and the sets they make with theirs; nothing of a conversation's, what
 * lies inside it staying where it is (docs/CONVERSATIONS.md) - and the other
 * steps' cards, Repeats' frames, sets' frames on the page and conversations'
 * frames, to line up with. A frame it lies inside as it begins to move -
 * a Repeat round a step, say, which settles round its steps' cards as they
 * are let go - is not lined up with. None for a conversation of the whole
 * page, which has no frame, or for one not on the page.
 */
export function frameAlone(st: Page, alone: FrameAlone): FramedMove | null {
  const carried = { atoms: new Set<number>(), molecules: new Set<number>(), pictures: new Set<number>() };
  const steps = new Set<number>();
  const sets = new Set<number>();
  const conversations = new Set<number>();
  const take = (b: Page["sets"][number]) => {
    sets.add(b.id);
    const m = setMembers(st, b);
    for (const s of m.structures) for (const id of s) carried.atoms.add(id);
    for (const id of m.molecules) carried.molecules.add(id);
    for (const id of m.pictures) carried.pictures.add(id);
  };
  let box: Box;
  if ("step" in alone) {
    const s = st.steps.find((x) => x.id === alone.step);
    if (!s) return null;
    box = stepBox(s);
    steps.add(s.id);
    // (a Repeat moves with the steps it holds and the sets they make, with what those hold: workflow/model `moveStep`)
    if (s.kind === "repeat" && s.holds?.length) {
      for (const id of s.holds) steps.add(id);
      for (const b of st.sets) if (b.made && s.holds.includes(b.made.step)) take(b);
    }
  } else if ("set" in alone) {
    const b = st.sets.find((x) => x.id === alone.set);
    if (!b) return null;
    box = frameBox(b);
    take(b);
  } else {
    const c = st.conversations.find((x) => x.id === alone.conversation);
    if (!c || c.wholePage) return null;
    box = frameBox(c);
    conversations.add(c.id);
  }
  const unseen = unseenSets(st);
  const frames: Box[] = [];
  const add = (f: Box, round: boolean) => {
    if (!(round && inside(box, f))) frames.push(f);
  };
  for (const s of st.steps) {
    if (steps.has(s.id)) continue;
    // (a Repeat's frame - which may be round it - apart from its card, which is not)
    const card = stepBox({ x: s.x, y: s.y, kind: s.kind });
    add(card, false);
    if (s.frame) add(frameBox(repeatBox({ x: s.x, y: s.y, frame: s.frame })), true);
  }
  for (const b of st.sets) if (!sets.has(b.id) && !unseen.has(b.id)) add(frameBox(b), true);
  for (const c of st.conversations) if (!conversations.has(c.id) && !c.wholePage) add(frameBox(c), true);
  return { box, carried, frames };
}
