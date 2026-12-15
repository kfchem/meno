/**
 * Steps, sets and conversations as the guides see them as anything is moved
 * (docs/PRESENTING.md, *Guides*; utils/guiding `guideMove`). One moved by
 * itself - a step by its card, a Repeat, a set or a conversation by its tab:
 * its own box, what moves with it, and the boxes of the other steps, sets and
 * conversations there to line up with, besides all else on the page. Those
 * selected, as the selection is moved: each one's box as it has moved by
 * itself, and what moves with them. And for anything else moved - a
 * structure, a "+", an arrow, a PDF - the steps, sets and conversations there
 * to line up with.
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

/** What moves with them, not to be lined up with: what the sets that move hold. */
export type Carried = { atoms: Set<number>; molecules: Set<number>; pictures: Set<number> };

/** What moves, and what it is lined up with: `box`, its own; `carried`, what moves with it - not to be lined up with; `frames`, the other steps', sets' and conversations' boxes. */
export type FramedMove = { box: Box; carried: Carried; frames: Box[] };

/** The steps, sets and conversations that move - none of them there to line up with - and what moves with them. */
export type FramesMoving = { steps: Set<number>; sets: Set<number>; conversations: Set<number>; carried: Carried };

/** None of them moving: as an arrow, a "+" or a PDF moved by itself leaves them. */
const noneMoving = (): FramesMoving => ({ steps: new Set(), sets: new Set(), conversations: new Set(), carried: { atoms: new Set(), molecules: new Set(), pictures: new Set() } });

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

/** The set `b` moving, with what it holds (utils/dragSelection `selectionMover`; workflow/model `moveSet`). */
function takeSet(st: Page, m: FramesMoving, b: Page["sets"][number]): void {
  m.sets.add(b.id);
  const held = setMembers(st, b);
  for (const s of held.structures) for (const id of s) m.carried.atoms.add(id);
  for (const id of held.molecules) m.carried.molecules.add(id);
  for (const id of held.pictures) m.carried.pictures.add(id);
}

/**
 * What `alone` is as it is moved by itself, on the page `st`: its own box -
 * a step's card shut, a Repeat's frame with its card, a set's or a
 * conversation's frame - what moves with it - a set's members, a Repeat's
 * steps and the sets they make with theirs; nothing of a conversation's, what
 * lies inside it staying where it is (docs/CONVERSATIONS.md) - and the other
 * steps, sets and conversations to line up with (`framesBesides`). None for a
 * conversation of the whole page, which has no frame, or for one not on the
 * page.
 */
export function frameAlone(st: Page, alone: FrameAlone): FramedMove | null {
  const m = noneMoving();
  let box: Box;
  if ("step" in alone) {
    const s = st.steps.find((x) => x.id === alone.step);
    if (!s) return null;
    box = stepBox(s);
    m.steps.add(s.id);
    // (a Repeat moves with the steps it holds and the sets they make, with what those hold: workflow/model `moveStep`)
    if (s.kind === "repeat" && s.holds?.length) {
      for (const id of s.holds) m.steps.add(id);
      for (const b of st.sets) if (b.made && s.holds.includes(b.made.step)) takeSet(st, m, b);
    }
  } else if ("set" in alone) {
    const b = st.sets.find((x) => x.id === alone.set);
    if (!b) return null;
    box = frameBox(b);
    takeSet(st, m, b);
  } else {
    const c = st.conversations.find((x) => x.id === alone.conversation);
    if (!c || c.wholePage) return null;
    box = frameBox(c);
    m.conversations.add(c.id);
  }
  return { box, carried: m.carried, frames: framesBesides(st, box, m) };
}

/**
 * The steps, sets and conversations selected, as the selection is moved
 * (utils/dragSelection `selectionMover`): each one's box as it is moved by
 * itself (`frameAlone`) - a step's card shut, a Repeat's frame with its card,
 * a set's or a conversation's frame - in `boxes`; and, in `moving`, which they
 * are and what moves with them: what the sets hold. A Repeat selected moves
 * as itself, the steps it holds only where they are selected too; a set drawn
 * nowhere has no box, nor a conversation of the whole page, which stays.
 */
export function framesSelected(st: Page & Pick<EditorState, "selFlow" | "selConversations">): { boxes: Box[]; moving: FramesMoving } {
  const m = noneMoving();
  const boxes: Box[] = [];
  for (const s of st.steps) {
    if (!st.selFlow.steps.has(s.id)) continue;
    m.steps.add(s.id);
    boxes.push(stepBox(s));
  }
  const unseen = unseenSets(st);
  for (const b of st.sets) {
    if (!st.selFlow.sets.has(b.id)) continue;
    takeSet(st, m, b);
    if (!unseen.has(b.id)) boxes.push(frameBox(b));
  }
  for (const c of st.conversations) {
    if (!st.selConversations.has(c.id) || c.wholePage) continue;
    m.conversations.add(c.id);
    boxes.push(frameBox(c));
  }
  return { boxes, moving: m };
}

/**
 * The steps' cards, Repeats' frames, sets' frames on the page and
 * conversations' frames to line up with as `box` is moved - all but those
 * `moving` with it. A frame it lies inside as it begins to move - a Repeat
 * round a step, say, which settles round its steps' cards as they are let go,
 * a set round what it holds, a conversation round what lies inside it - is
 * not lined up with; nor is a set drawn nowhere.
 */
export function framesBesides(st: Page, box: Box | null, moving: FramesMoving = noneMoving()): Box[] {
  const unseen = unseenSets(st);
  const frames: Box[] = [];
  const add = (f: Box, round: boolean) => {
    if (!(round && box && inside(box, f))) frames.push(f);
  };
  for (const s of st.steps) {
    if (moving.steps.has(s.id)) continue;
    // (a Repeat's frame - which may be round it - apart from its card, which is not)
    const card = stepBox({ x: s.x, y: s.y, kind: s.kind });
    add(card, false);
    if (s.frame) add(frameBox(repeatBox({ x: s.x, y: s.y, frame: s.frame })), true);
  }
  for (const b of st.sets) if (!moving.sets.has(b.id) && !unseen.has(b.id)) add(frameBox(b), true);
  for (const c of st.conversations) if (!moving.conversations.has(c.id) && !c.wholePage) add(frameBox(c), true);
  return frames;
}
