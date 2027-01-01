/**
 * A structure carried over a reaction arrow (docs/EDITOR-2D.md, *A step put
 * in*): the arrow lit and its row opened under the pointer, eased, to show
 * the room the structure takes; let go there, it is a step put in
 * (./stepPutIn). Carried off again, the row eases shut. All of it edits of
 * the drag's own step: one undo for all, and Escape takes all back. What is
 * carried is never held back for it: the room is worked out a piece at a
 * time, as many in a frame as there is time for - the half of the arrow under
 * the pointer first, the other while the row opens.
 */
import { DURATION, easeOut } from "../../../theme/motion";
import { headSides } from "../chem/atomMap";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import type { LayoutOptions } from "../../../../lib/chem/layout2d";
import { editorLayoutOptions } from "../layoutOptions";
import type { EditorStore } from "../store";
import { selectedOf } from "../store/slices/selectionSlice";
import type { EditorState } from "../store/types";
import type { RoomBox } from "../../../../lib/chem/schemeRoom";
import { arrowsAsLaid } from "./arrowWords";
import type { selectionCarried } from "./dragSelection";
import { goTogether, together } from "./lineUpMove";
import { partOf, type StepPlace } from "./stepGoing";
import { numbersRunOn, runsOnFrom } from "./stepNumbers";
import { arrowLike, overRow, placeOver, sayStep, sideAt } from "./stepPutIn";
import { roomWorked, underIt, type Pieces, type Side, type StepRoom } from "./stepRows";
import { drawnStructureBox, structureOf } from "./tiedCaptions";

type Pt = { x: number; y: number };
type Carried = ReturnType<typeof selectionCarried>;

/** A number on its way from where it was to where it is to be, over `DURATION.move`. */
class Eased {
  private from: number;
  private to: number;
  private start = 0;
  constructor(at = 0) {
    this.from = this.to = at;
  }
  at(now: number): number {
    return this.from + (this.to - this.from) * easeOut(Math.min(1, Math.max(0, (now - this.start) / (DURATION.move * 1000))));
  }
  go(to: number, now: number): void {
    if (to === this.to) return;
    this.from = this.at(now);
    this.to = to;
    this.start = now;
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

/** What a row's room asks of the page whatever arrow it is at, read ahead and kept with the page: what stands at each arrow (lib/chem/arrowSides), and its words as they are laid (./arrowWords). */
function* readAhead(page: EditorState, opts: LayoutOptions): Pieces {
  for (const a of page.arrows) {
    headSides(page.model, a, page.pluses, page.arrows, page.cycles);
    yield;
  }
  arrowsAsLaid(page, opts);
  yield;
}

/** Whether two things of a page say the same: one moved and put back is another object, its place the same but for the rounding. */
function alike(p: unknown, q: unknown): boolean {
  if (typeof p === "number" && typeof q === "number") return Math.abs(p - q) < 1e-9;
  if (p === q || !p || !q || typeof p !== "object" || typeof q !== "object") return p === q;
  const of = Object.entries(p);
  return of.length === Object.keys(q).length && of.every(([k, v]) => alike(v, (q as Record<string, unknown>)[k]));
}

/** The words of the structure of the atoms `atoms`. */
const wordsOf = (st: EditorState, atoms: ReadonlySet<number>) => st.captions.filter((c) => c.of && "atom" in c.of && atoms.has(c.of.atom));

/** How far something is with the row `e` of the way open, and the arrow there `t` of the way over from standing before the compound to standing past it. */
const part = (by: Record<Side, Pt>, e: number, t: number): Pt => ({ x: e * (by.head.x + (by.tail.x - by.head.x) * t), y: e * (by.head.y + (by.tail.y - by.head.y) * t) });

/** `of`, `from` as far on, all the way back. */
const onFrom = (of: Carried, from: Pt) => ({ of: { ...of, at: (dx: number, dy: number) => of.at(from.x + dx, from.y + dy) }, by: { x: -from.x, y: -from.y } });

/** How long a frame of a drag works out a row's room for, in ms: then no further piece of it is begun. */
const SPARE = 3;
/** As many of `pieces` as there is time for in the frame begun at `now`, one at the least; whether any may be left. */
function worked(pieces: Pieces, now: number): boolean {
  for (;;) {
    if (pieces.next().done) return false;
    if (performance.now() - now >= SPARE) return true;
  }
}
const past = (side: Side) => (side === "tail" ? 1 : 0);

/**
 * An arrow come upon: where the step would go, and the `side` of it the
 * pointer was last over; the room it takes, `known` for the halves in `of`,
 * and the `work` still to be done for it; what its scheme is numbered `from`,
 * where the numbers run on (./stepNumbers). How far the row is `open`, how
 * far the arrow with its words has gone over to the `past` side of it, and
 * both as they were `put` last.
 */
type Row = { place: StepPlace; side: Side; known: StepRoom | null; of: Set<Side>; work: Pieces; from: number | null; open: Eased; past: Eased; put: [number, number]; gesture: string };

export function arrowDrop(store: EditorStore) {
  const began = store.getState();
  const framed = began.writing();
  let room: Row | null = null;
  let over = false;
  const light = (id: number | null) => {
    if (id != null || (room && store.getState().hoveredArrow === room.place.arrow.id)) store.setState({ hoveredArrow: id });
  };

  /** The page without the structure carried, the same from frame to frame while nothing else of it changes - a row opened and shut again leaves it so - and what is still to be read of it: each thing read of it is read once in a drag. */
  let still: { page: EditorState; opts: LayoutOptions; reading: Pieces } | null = null;
  const stillPage = (st: EditorState, atoms: ReadonlySet<number>) => {
    let page = without(st, atoms);
    if (still) {
      const was = still.page;
      let same = page.docStyle === was.docStyle;
      const as = <T>(p: readonly T[], q: readonly T[]) => {
        const kept = p.length === q.length && p.every((x, i) => alike(x, q[i]));
        same &&= kept;
        return (kept ? p : q) as T[];
      };
      const model = { ...page.model, atoms: as(was.model.atoms, page.model.atoms), bonds: as(was.model.bonds, page.model.bonds) };
      page = { ...page, captions: as(was.captions, page.captions), arrows: as(was.arrows, page.arrows), pluses: as(was.pluses, page.pluses), cycles: as(was.cycles, page.cycles) };
      page.model = same ? was.model : model;
      if (same) return (still = { ...still, page });
    }
    const opts = editorLayoutOptions(styleOf(page.docStyle));
    return (still = { page, opts, reading: readAhead(page, opts) });
  };

  /** The room at the arrow come upon, worked out on the page as it was then: the half the pointer is over, then the other, where a step can be put in there too. */
  function* workedOut(at: Row, page: EditorState, st: EditorState, atoms: ReadonlySet<number>, box: RoomBox): Pieces {
    const { opts, reading } = still!;
    yield* reading;
    at.from = runsOnFrom(page, at.place.arrow.id);
    yield;
    const its = { atoms: st.model.atoms.filter((a) => atoms.has(a.id)), bonds: st.model.bonds.filter((b) => atoms.has(b.a)), box, under: underIt(st, box, wordsOf(st, atoms), at.from != null) };
    const { half, known } = roomWorked(page, at.place, its, { opts });
    for (const n of at.place.branched ? [1] : [1, 2]) {
      const side: Side = n === 1 ? at.side : at.of.has("tail") ? "head" : "tail";
      yield* half(side);
      yield;
      at.known = known();
      at.of.add(side);
      // (opened for the half it is worked out for first: gone over to the other from there)
      if (n === 1) [at.past, at.put] = [new Eased(past(side)), [0, past(side)]];
      yield;
    }
  }

  const come = (p: Pt, atoms: ReadonlySet<number>, gesture: string, now: number): Row | null => {
    const st = store.getState();
    // (first by the lines alone: most frames of a drag are over none)
    if (!st.arrows.some((a) => Math.hypot(p.x - a.x, p.y - a.y) <= a.length + NOMINAL_BOND_LENGTH) || !oneStructure(st, atoms)) return null;
    const { page, reading } = stillPage(st, atoms);
    const place = placeOver(page, p);
    // (near one, and over none yet)
    if (!place) worked(reading, now);
    const box = place && drawnStructureBox(st.model, atoms, st.docStyle);
    if (!place || !box) return null;
    // (one of the arrow's own compounds, moved: a move as ever)
    const was = began.arrows.find((a) => a.id === place.arrow.id);
    const sides = was && headSides(began.model, was, began.pluses, began.arrows, began.cycles);
    if (sides && [...sides.reactants, ...sides.heads.flatMap((h) => h.products)].flat().some((id) => atoms.has(id))) return null;
    const row: Row = { place, side: sideAt(place, p), known: null, of: new Set(), work: undefined!, from: null, open: new Eased(), past: new Eased(), put: [0, 0], gesture };
    row.work = workedOut(row, page, st, atoms, box);
    return row;
  };

  /** The row as far open as it is to be now: an edit only where that is not where it was put last. */
  const put = (gesture: string, now: number) => {
    if (!room?.known) return;
    const [e, t] = [room.open.at(now), room.past.at(now)];
    if (e === room.put[0] && t === room.put[1]) return;
    room.put = [e, t];
    const at = [...room.known.going, room.known.arrow].map(({ of, by }) => (({ x, y }) => of.at(x, y))(part(by, e, t)));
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
      if (!room) room = come(p, atoms, gesture, now);
      if (!room) return (over = false);
      over = overRow(room.place.row, p);
      light(over ? room.place.arrow.id : null);
      put(gesture, now);
      // (what is left of the room to work out, as far as this frame has time)
      if (over) room.side = sideAt(room.place, p);
      const left = over && worked(room.work, now);
      room.open.go(over && room.known ? 1 : 0, now);
      if (over && room.of.has(room.side)) room.past.go(past(room.side), now);
      if (left || room.open.going(now) || room.past.going(now)) return true;
      // (shut: the page as it was, and another arrow may be come upon)
      if (!over) room = null;
      return false;
    },
    /** Let go: over the arrow, the structure to its place with an arrow of its own - and true; else the row shut the rest of its way. */
    drop(gesture: string, atoms: ReadonlySet<number>): boolean {
      if (!room || room.gesture !== gesture) return false;
      const now = performance.now();
      const { place, side, open, past, put } = room;
      const [e, t] = [open.at(now), past.at(now)];
      light(null);
      // (let go before the room for it is worked out: the rest of that now)
      if (over) while (!room.of.has(side)) room.work.next();
      const { from, known } = room;
      room = null;
      // (come upon, and nothing moved for it yet)
      if (!known) return false;
      const { going, arrow, made, compound, parted, said } = known;
      if (!over) {
        goTogether(store, gesture, [...going, arrow].map(({ of, by }) => onFrom(of, part(by, e, t))), framed);
        return false;
      }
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
      sayStep(store, st, { parted }, said[side]);
      return true;
    },
    /** The drag taken back: nothing lit. */
    end(): void {
      light(null);
      room = null;
    },
  };
}
