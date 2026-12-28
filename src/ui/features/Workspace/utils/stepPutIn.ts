/**
 * One more step put into a scheme (docs/EDITOR-2D.md, *A step put in*): a
 * compound with an arrow of its own at a reaction arrow, everything further
 * along the row moved on by just the room it takes (lib/chem/schemeRoom), all
 * of it one step to undo. The arrow there was keeps its words and its map;
 * the new one is of the same form, with neither. What each arrow leads from
 * and to is read from where things lie, as ever: every side stands as far
 * from its arrow as before.
 */
import { sayOfWorkspace } from "../../../notices";
import { structuresNamed } from "../chem/atomMap";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { halfAt, onRow, type RoomBox, type Row } from "../../../../lib/chem/schemeRoom";
import type { EditorStore } from "../store";
import type { Arrow, Drawn, EditorState } from "../store/types";
import { partToCopy } from "./copyPaste";
import { goTogether } from "./lineUpMove";
import { withoutMapsLeft, withMapsTaken } from "./mapsCopied";
import { partOf, stepPlace, type MovedOn, type StepPlace } from "./stepGoing";
import { numbersRunOn, runsOnFrom } from "./stepNumbers";
import { stepRoom, underIt } from "./stepRows";
import { drawnStructureBox, structureOf } from "./tiedCaptions";

type Pt = { x: number; y: number };

/** What is said as a step is put in, once: the compounds that went on without another at their arrow, and what is `said` of the room made (./stepRows). Nothing, where every arrow has what it had and all has its place. */
export function sayStep(store: EditorStore, st: EditorState, { parted }: Pick<MovedOn, "parted">, more: readonly string[] = []): void {
  const said = parted.map(({ stay, go }) => `${structuresNamed(st.model, go)} went on with the row, and ${structuresNamed(st.model, stay)} stayed. Drag the arrow between them so that it reaches both again.`).concat(more);
  if (said.length) sayOfWorkspace({ id: "step-put-in", title: "Reaction step added", text: said.join(" ") }, undefined, store);
}

/** An arrow of `a`'s form, look and colour, straight as `at` says: no words, no map, no corners, no other heads. */
export function arrowLike(a: Arrow, at: Pick<Arrow, "x" | "y" | "angle" | "length">): Arrow {
  const { atomMap: _map, corners: _corners, branches: _branches, ...form } = a;
  return { ...form, ...at, id: 0 };
}

/**
 * *Add a reaction step*, at the arrow `id` pointed at `at`: a copy of its starting
 * material past its point - of several, of the first along the arrow - and a
 * new arrow from it on, all further along the row going on together. The copy
 * comes out from where what it is of stands and is left selected, to be
 * changed. Nothing where the arrow has no starting material.
 */
export function addStep(store: EditorStore, id: number, at: Pt, then?: () => void): void {
  const st = store.getState();
  const place = stepPlace(st, id, at);
  const from = place?.tail[0];
  const foot = from && drawnStructureBox(st.model, new Set(from), st.docStyle);
  const copied = from && partToCopy({ ...st.model, relations: st.relations }, { atoms: new Set(from), bonds: new Set() }, null);
  if (!place || !foot || !copied) return;
  const part = { ...withoutMapsLeft(withMapsTaken(copied, st as never, [])), pluses: [], captions: [], shapes: [] };
  putIn(store, place, "head", part, foot, then, true);
}

/**
 * `part` - one compound, as it is drawn there - put down at `place` with an
 * arrow of its own, and taken from where it is put down to its place as the
 * row makes room: before the words of the arrow there (`side` "tail"), which
 * goes on with all the rest, or after them. `copied`: a copy, to be changed
 * into the new compound: numbered as one, and as far off the row's line as
 * what it is of.
 */
function putIn(store: EditorStore, place: StepPlace, side: "tail" | "head", part: Drawn, foot: RoomBox, then?: () => void, copied = false): void {
  const st = store.getState();
  const from = runsOnFrom(st, place.arrow.id);
  const room = stepRoom(st, place, { atoms: part.atoms, bonds: part.bonds, box: foot, under: underIt(st, foot, part.captions ?? [], from != null) }, { level: copied, sides: [side] });
  const gesture = `step-${performance.now()}`;
  const framed = st.writing();
  st.pasteModel({ ...part, arrows: [arrowLike(place.arrow, place.straight)] }, undefined, gesture);
  // (the compound is what is selected: its arrow only stands by it)
  store.setState({ selArrows: new Set() });
  const now = store.getState();
  const made = <T extends { id: number }>(xs: readonly T[], had: readonly T[]) => {
    const there = new Set(had.map((x) => x.id));
    return new Set(xs.flatMap((x) => (there.has(x.id) ? [] : [x.id])));
  };
  const own = partOf(now, { selArrows: made(now.arrows, st.arrows) });
  const put = partOf(now, { sel: { atoms: made(now.model.atoms, st.model.atoms), bonds: new Set() }, selCaptions: made(now.captions, st.captions) });
  const going = numbersRunOn(store, gesture, place.arrow.id, from, [
    ...room.going.map(({ of, by }) => ({ of, by: by[side] })),
    { of: room.arrow.of, by: room.arrow.by[side] },
    { of: own, by: room.made[side] },
    { of: put, by: { x: room.compound[side].x0 - foot.x0, y: room.compound[side].y0 - foot.y0 } },
  ], copied ? put.atoms : undefined);
  goTogether(store, gesture, going, framed, then);
  sayStep(store, st, room, room.said[side]);
}

/** How far to either side of an arrow's line is over it, for a structure carried there: a bond. */
const OVER = NOMINAL_BOND_LENGTH;

/** Whether `p` is over the line of `row`: beside it, between its ends. */
export function overRow(row: Pick<Row, "from" | "u" | "length">, p: Pt): boolean {
  const { along, across } = onRow(row, p);
  return along >= 0 && along <= row.length && Math.abs(across) <= OVER;
}

/** Where a step can be put in at the arrow whose line `p` is over, the one on top first (`stepPlace`); none over none. */
export function placeOver(st: EditorState, p: Pt): StepPlace | null {
  for (const a of [...st.arrows].reverse()) {
    if (Math.hypot(p.x - a.x, p.y - a.y) > a.length + OVER) continue;
    const place = stepPlace(st, a.id, p);
    if (place && overRow(place.row, p)) return place;
  }
  return null;
}

/** The half of the row at `p` a compound goes to: past an arrow's head alone, where it has several. */
export const sideAt = (place: StepPlace, p: Pt): "tail" | "head" => (place.branched ? "head" : halfAt(place.row, p));

/**
 * A structure put down at `p` by a paste or from Quick add: over an
 * arrow's line, a step put in there - on the half `p` is over, before the
 * arrow's words or after them - and true. False anywhere else, and of
 * anything but one structure with its own words: put down as ever, then.
 */
export function stepDropped(store: EditorStore, part: Drawn, p: Pt, then?: () => void): boolean {
  const more = Object.entries(part).some(([k, v]) => !["atoms", "bonds", "relations", "captions"].includes(k) && Array.isArray(v) && v.length > 0);
  if (!part.atoms.length || more || part.flow || part.captions?.some((c) => !c.of) || structureOf(part.bonds, part.atoms[0].id).size !== part.atoms.length) return false;
  const st = store.getState();
  const place = placeOver(st, p);
  const foot = place && drawnStructureBox(part, new Set(part.atoms.map((a) => a.id)), st.docStyle);
  if (!place || !foot) return false;
  putIn(store, place, sideAt(place, p), part, foot, then);
  return true;
}
