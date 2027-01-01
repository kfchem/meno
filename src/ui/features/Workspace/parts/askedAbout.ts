/**
 * What is asked of a selection, done to the things that were selected (./asked): kept by their ids, so that where the part that does it is
 * still to come, it is done to them as they stand then, what is gone of them left out, and nothing with none of them left. The place it
 * takes is worked out from them then. Where the part is there, as it always is in the app, all of it in the same turn.
 */
import { styleOf } from "../../../../lib/chem/style";
import { hostOf } from "../../../../lib/page/host";
import { boxOf } from "../presenting/slides";
import type { EditorStore } from "../store";
import type { EditorState, Slide } from "../store/types";
import { style3dOf } from "../style3dOf";
import type { Box } from "../utils/extent";
import { labelReachOf } from "../utils/labelHits";
import { roomSelected } from "../utils/roomSelected";
import { structuresOf, type Frame } from "../workflow/entries";
import { selectionFrame } from "../workflow/selectionSet";
import { askedAlready, onceThere } from "./asked";
import { toCome, type PartName } from "./registry";

/** Each kind the page selects by its ids, and where its things are. */
const KINDS = {
  sel3d: "molecules3d", selPictures: "pictures", selTexts: "texts", selCaptions: "captions", selPdfs: "pdfs", selSlides: "slides", selShapes: "shapes", selArrows: "arrows",
  selPluses: "pluses", selInks: "inks", selCycles: "cycles", selConversations: "conversations", selPushes: "relations",
} as const;
type Kind = keyof typeof KINDS;
const EACH = Object.keys(KINDS) as Kind[];

/** What is selected, as the page has it. */
type Selected = Pick<EditorState, Kind | "sel" | "selFlow">;
const selectedIn = (st: EditorState): Selected => ({ sel: st.sel, selFlow: st.selFlow, ...(Object.fromEntries(EACH.map((kind) => [kind, st[kind]])) as Pick<EditorState, Kind>) });

const kept = <T>(ids: ReadonlySet<T>, there: (id: T) => boolean): Set<T> => new Set([...ids].filter(there));
const among = (things: readonly { id: number }[]) => {
  const ids = new Set(things.map((x) => x.id));
  return (id: number) => ids.has(id);
};

/** What of `was` is on the page still; a structure of which every atom was selected (`whole`: its atoms) with what was drawn on it since. */
function stillThere(was: Selected, whole: ReadonlySet<number>, st: EditorState): Selected {
  const on = among(st.model.atoms);
  const grown = whole.size ? structuresOf(st.model).filter((ids) => ids.some((id) => whole.has(id))).flat() : [];
  return {
    ...(Object.fromEntries(EACH.map((kind) => [kind, kept(was[kind], among(st[KINDS[kind]]))])) as Pick<EditorState, Kind>),
    sel: { atoms: new Set([...kept(was.sel.atoms, on), ...grown]), bonds: kept(was.sel.bonds, among(st.model.bonds)) },
    selFlow: { sets: kept(was.selFlow.sets, among(st.sets)), steps: kept(was.selFlow.steps, among(st.steps)), wires: kept(was.selFlow.wires ?? new Set<number>(), among(st.wires)) },
  };
}

const alike = (a: ReadonlySet<unknown>, b: ReadonlySet<unknown>) => a.size === b.size && [...a].every((x) => b.has(x));
/** Whether what is selected now is what was, but for what is gone since, and for what was drawn on its structures: selected with them, or not. */
const selectedStill = (was: Selected, there: Selected, now: Selected): boolean =>
  EACH.every((kind) => alike(there[kind], now[kind])) &&
  alike(there.selFlow.sets, now.selFlow.sets) &&
  alike(there.selFlow.steps, now.selFlow.steps) &&
  [...now.sel.atoms].every((id) => there.sel.atoms.has(id)) &&
  [...there.sel.atoms].every((id) => now.sel.atoms.has(id) || !was.sel.atoms.has(id));

/** Whether what was asked may let go of what is selected (`selected`), and take the keys (`keys`): not of what the person has selected, or gone on to, since. */
export type Still = { selected: boolean; keys: boolean };

/** Whom to tell of each thing waiting on a page, as it is done. */
const tells = new WeakMap<object, Map<string, unknown[]>>();

/**
 * `what` is asked of the selection on the page `store`: `act` done to it, once `name` is there, and `then` told what it gave - each `then`,
 * where the same was asked again of the same things before the part had come. `act` is given what of the selection is on the page by then,
 * or null where nothing was waited for; it gives null where it did nothing.
 */
export function onceThereAbout<T>(name: PartName, store: EditorStore, what: string, act: (there: Selected | null) => T | null, then: (made: T, still: Still) => void = () => {}): void {
  if (!toCome(name)) {
    const made = act(null);
    if (made !== null) then(made, { selected: true, keys: true });
    return;
  }
  const st = store.getState();
  const was = selectedIn(st);
  const whole = new Set(structuresOf(st.model).filter((ids) => ids.every((id) => was.sel.atoms.has(id))).flat());
  const same = JSON.stringify([what, ...[...EACH.map((kind) => was[kind]), was.sel.atoms, was.sel.bonds, was.selFlow.sets, was.selFlow.steps].map((ids) => [...ids].sort())]);
  const told = (tells.get(store) ?? tells.set(store, new Map()).get(store)!) as Map<string, ((made: T, still: Still) => void)[]>;
  if (askedAlready(store, same)) return void told.get(same)!.push(then);
  told.set(same, [then]);
  onceThere(
    name,
    store,
    () => {
      const now = store.getState();
      const there = stillThere(was, whole, now);
      // (the person gone on to words of the site's own, or to a Quick Add opened since: the keys are theirs)
      const still = { selected: selectedStill(was, there, selectedIn(now)), keys: hostOf(store).hears() && now.quickAdd === st.quickAdd };
      const made = act(there);
      const tell = told.get(same)!;
      told.delete(same);
      if (made !== null) for (const each of tell) each(made, still);
    },
    same,
  );
}

/** The frame a set made of what is selected takes (workflow/selectionSet `selectionFrame`), round its labels as they are drawn on the page - `of`, where it is not the page's selection now. */
export function frameOfSelection(store: EditorStore, of: Pick<Selected, "sel" | "sel3d"> = store.getState()): Frame | null {
  const st = store.getState();
  return selectionFrame(st.model, of.sel.atoms, st.molecules3d, of.sel3d, style3dOf(st), st.turns3d, st.frames3d, labelReachOf(store));
}

/** The selection made a set, an input of a workflow, in `frame`: once what draws a workflow is there, and round it as it stands then. `then` is told its id. */
export function selectionMadeSet(store: EditorStore, frame: Frame, then: (set: number, still: Still) => void): void {
  onceThereAbout(
    "workflow",
    store,
    "set",
    (there) => {
      const at = there ? frameOfSelection(store, there) : frame;
      return at && store.getState().addSet(at);
    },
    then,
  );
}

/** A slide or a print frame (`what`) put round the selection, `made` of the room it takes: once what draws them is there. `seen`: the view's zoom, and the height it is seen from. */
export function putAroundSelection(store: EditorStore, what: "slide" | "print frame", made: (room: Box) => Omit<Slide, "id">, seen: () => { zoom: number; eye?: number }): void {
  onceThereAbout("presenting", store, what, (there) => {
    const st = store.getState();
    const { zoom, eye } = seen();
    const room = roomSelected(there ? { ...st, ...there } : st, styleOf(st.docStyle), zoom, eye);
    const id = room && st.addSlide(made(room));
    // (a sheet of paper is wider than most of what it is put round, and may lie past the view's edges whole: eased to, where not all seen)
    const frame = what === "print frame" ? store.getState().slides.find((s) => s.id === id) : undefined;
    if (frame) store.getState().requestShow(boxOf(frame));
    return id;
  });
}
