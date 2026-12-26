/**
 * A structure carried over a reaction arrow (docs/EDITOR-2D.md, *A step put
 * in*): the arrow lit and its row opened under the pointer, eased, to show
 * the room the structure takes; let go there, it is a step put in
 * (./stepPutIn). Carried off again, the row eases shut. All of it edits of
 * the drag's own step: one undo for all, and Escape takes all back.
 */
import { DURATION, easeOut } from "../../../theme/motion";
import { headSides } from "../chem/atomMap";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { EditorStore } from "../store";
import { selectedOf } from "../store/slices/selectionSlice";
import type { EditorState } from "../store/types";
import type { selectionCarried } from "./dragSelection";
import { goTogether, together } from "./lineUpMove";
import { partOf, type StepPlace } from "./stepGoing";
import { numbersRunOn, runsOnFrom } from "./stepNumbers";
import { arrowLike, overRow, placeOver, sayStep, sideAt } from "./stepPutIn";
import { stepRoom, underIt, type Side, type StepRoom } from "./stepRows";
import { drawnStructureBox, structureOf } from "./tiedCaptions";

type Pt = { x: number; y: number };
type Carried = ReturnType<typeof selectionCarried>;

/** A number on its way from where it was to where it is to be, over `DURATION.move`. */
class Eased {
  private from = 0;
  private to = 0;
  private start = 0;
  at(now: number): number {
    return this.from + (this.to - this.from) * easeOut(Math.min(1, Math.max(0, (now - this.start) / (DURATION.move * 1000))));
  }
  go(to: number, now: number): void {
    if (to === this.to) return;
    this.from = this.at(now);
    this.to = to;
    this.start = now;
  }
  /** Where it is to be. */
  get goal(): number {
    return this.to;
  }
  going(now: number): boolean {
    return this.at(now) !== this.to;
  }
}

/** The structure the atoms `atoms` are, selected alone but for its own words; none, where they are more, or part of one, or something else is selected with them. */
function oneStructure(st: EditorState, atoms: ReadonlySet<number>): boolean {
  const [first] = atoms;
  if (first == null || structureOf(st.model.bonds, first).size !== atoms.size) return false;
  const words = st.captions.every((c) => !st.selCaptions.has(c.id) || !!(c.of && "atom" in c.of && atoms.has(c.of.atom)));
  return words && !selectedOf({ ...st, sel: { atoms: new Set(), bonds: new Set() }, selCaptions: new Set() }).any;
}

/** `st` without the structure of the atoms `atoms` and its words: the page it is carried over. */
function without(st: EditorState, atoms: ReadonlySet<number>): EditorState {
  const model = { ...st.model, atoms: st.model.atoms.filter((a) => !atoms.has(a.id)), bonds: st.model.bonds.filter((b) => !atoms.has(b.a) && !atoms.has(b.b)) };
  return { ...st, model, captions: st.captions.filter((c) => !(c.of && "atom" in c.of && atoms.has(c.of.atom))) };
}

/** The words of the structure of the atoms `atoms`. */
const wordsOf = (st: EditorState, atoms: ReadonlySet<number>) => st.captions.filter((c) => c.of && "atom" in c.of && atoms.has(c.of.atom));

/** How far something is with the row `e` of the way open, and the arrow there `t` of the way over from standing before the compound to standing past it. */
const part = (by: Record<Side, Pt>, e: number, t: number): Pt => ({ x: e * (by.head.x + (by.tail.x - by.head.x) * t), y: e * (by.head.y + (by.tail.y - by.head.y) * t) });

/** `of`, `from` as far on, all the way back. */
const onFrom = (of: Carried, from: Pt) => ({ of: { ...of, at: (dx: number, dy: number) => of.at(from.x + dx, from.y + dy) }, by: { x: -from.x, y: -from.y } });

export function arrowDrop(store: EditorStore) {
  const began = store.getState();
  const framed = began.writing();
  /** The room opened: worked out once, as the arrow is come upon; how far it is open, and how far the arrow with its words has gone over to the other side of it. */
  let room: (StepRoom & { place: StepPlace; /** What its scheme is numbered from, where the numbers run on (./stepNumbers). */ from: number | null; open: Eased; past: Eased; put: [number, number]; gesture: string }) | null = null;
  let over = false;
  const light = (id: number | null) => {
    if (id != null || (room && store.getState().hoveredArrow === room.place.arrow.id)) store.setState({ hoveredArrow: id });
  };

  /** The page without the structure carried: the same drawing from frame to frame while nothing else of it changes, so that what stands at its arrows is read once in a drag. */
  let still: EditorState | null = null;
  const stillPage = (st: EditorState, atoms: ReadonlySet<number>): EditorState => {
    const page = without(st, atoms);
    const same = <T>(p: readonly T[], q: readonly T[]) => p.length === q.length && p.every((x, i) => x === q[i]);
    still = still && same(still.model.atoms, page.model.atoms) && same(still.model.bonds, page.model.bonds) ? { ...page, model: still.model } : page;
    return still;
  };

  const come = (p: Pt, atoms: ReadonlySet<number>, gesture: string) => {
    const st = store.getState();
    // (first by the lines alone: most frames of a drag are over none)
    if (!st.arrows.some((a) => Math.hypot(p.x - a.x, p.y - a.y) <= a.length + NOMINAL_BOND_LENGTH) || !oneStructure(st, atoms)) return null;
    const page = stillPage(st, atoms);
    const place = placeOver(page, p);
    const box = place && drawnStructureBox(st.model, atoms, st.docStyle);
    if (!place || !box) return null;
    // (one of the arrow's own compounds, moved: a move as ever)
    const was = began.arrows.find((a) => a.id === place.arrow.id);
    const sides = was && headSides(began.model, was, began.pluses, began.arrows, began.cycles);
    if (sides && [...sides.reactants, ...sides.heads.flatMap((h) => h.products)].flat().some((id) => atoms.has(id))) return null;
    const from = runsOnFrom(page, place.arrow.id);
    const its = { atoms: st.model.atoms.filter((a) => atoms.has(a.id)), bonds: st.model.bonds.filter((b) => atoms.has(b.a)), box, under: underIt(st, box, wordsOf(st, atoms), from != null) };
    return { place, from, ...stepRoom(page, place, its), open: new Eased(), past: new Eased(), put: [0, 0] as [number, number], gesture };
  };

  /** The row as far open as it is to be now: an edit only where that is not where it was put last. */
  const put = (gesture: string, now: number) => {
    if (!room) return;
    const [e, t] = [room.open.at(now), room.past.at(now)];
    if (e === room.put[0] && t === room.put[1]) return;
    room.put = [e, t];
    const at = [...room.going, room.arrow].map(({ of, by }) => (({ x, y }) => of.at(x, y))(part(by, e, t)));
    store.getState().moveAtoms(at.flatMap((q) => q.atoms), gesture, together(at.map((q) => q.marks)));
  };

  return {
    /**
     * The structure of the atoms `atoms` carried with the pointer at `p`, in the step `gesture` names: the row it is over opened, or on
     * its way shut again. Whether anything is on its way still, for another frame.
     */
    step(gesture: string, p: Pt, atoms: ReadonlySet<number>): boolean {
      const now = performance.now();
      // (the step let go of for another, a copy made of the move: the page is as it began, and the row anew)
      if (room && room.gesture !== gesture) {
        light(null);
        room = null;
      }
      if (!room) room = come(p, atoms, gesture);
      if (!room) return (over = false);
      over = overRow(room.place.row, p);
      const moving = () => room!.open.going(now) || room!.past.going(now);
      room.open.go(over ? 1 : 0, now);
      if (over) room.past.go(sideAt(room.place, p) === "tail" ? 1 : 0, now);
      light(over ? room.place.arrow.id : null);
      put(gesture, now);
      if (moving()) return true;
      // (shut: the page as it was, and another arrow may be come upon)
      if (!over) room = null;
      return false;
    },
    /** Let go: over the arrow, the structure to its place with an arrow of its own - and true; else the row shut the rest of its way. */
    drop(gesture: string, atoms: ReadonlySet<number>): boolean {
      if (!room || room.gesture !== gesture) return false;
      const now = performance.now();
      const { place, from, going, arrow, made, compound, open, past, put, parted, said } = room;
      const [e, t] = [open.at(now), past.at(now)];
      light(null);
      room = null;
      if (!over) {
        goTogether(store, gesture, [...going, arrow].map(({ of, by }) => onFrom(of, part(by, e, t))), framed);
        return false;
      }
      const side: Side = past.goal === 1 ? "tail" : "head";
      const st = store.getState();
      const box = drawnStructureBox(st.model, atoms, st.docStyle)!;
      const { x, y, ...way } = place.straight;
      const selected = { sel: st.sel, selCaptions: st.selCaptions, selArrows: st.selArrows };
      st.pasteModel({ atoms: [], bonds: [], arrows: [arrowLike(place.arrow, { ...way, x: x + made[side].x, y: y + made[side].y })] }, undefined, gesture);
      store.setState(selected);
      const words = new Set(wordsOf(st, atoms).map((c) => c.id));
      const page = store.getState();
      const own = partOf(page, { sel: { atoms: new Set(atoms), bonds: new Set() }, selCaptions: words });
      // (each from where it was put last: the row part of the way open already)
      const steps = [
        ...[...going, arrow].map(({ of, by }) => {
          const now = part(by, ...put);
          return { of: partOf(page, of.sel), by: { x: by[side].x - now.x, y: by[side].y - now.y } };
        }),
        { of: own, by: { x: compound[side].x0 - box.x0, y: compound[side].y0 - box.y0 } },
      ];
      goTogether(store, gesture, numbersRunOn(store, gesture, place.arrow.id, from, steps), framed);
      sayStep(st, { parted }, said[side]);
      return true;
    },
    /** The drag taken back: nothing lit. */
    end(): void {
      light(null);
      room = null;
    },
  };
}
