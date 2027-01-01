import { gestureStep } from "../../../../../lib/doc/document";
import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import * as ops from "../../document";
import type { WorkspaceDocument } from "../../document";
import type { Drawn, EditorState, Presenting, Slide, SlideChange, SlideStep, StepMotion, Thing } from "../types";
import { arrowsIn, cyclesIn, inBox, molecules3dIn } from "../../utils/selection";
import { sheetMiddle } from "../../utils/textSheets";
import { pdfBounds, pointOf } from "../../../../../lib/pdf/layout";
import { flowIn } from "../../workflow/parts";
import { conversationsIn } from "../../conversation/selected";
import { boxOf } from "../../presenting/slides";
import { talkOf } from "../../presenting/printFrames";
import { strokesBounds } from "../../../../../lib/chem/ink";
import { addSlideStep, changeSlideStep, changeToSlide, leaveSlideStep, orderSlideStep, removeSlideStep, thingLists, thingOpened } from "../../presenting/slideSteps";
import { actsSoFar, scrollsSoFar } from "../../components/pressHeld";
import { doWith } from "../../parts/asked";
import { toCome, type Doors } from "../../parts/registry";
import { centredAt, middleOf as middleOfPart } from "../../utils/copyPaste";
import { partTaken } from "../../utils/partTaken";
import { groupSelection } from "../../utils/smartSelect";
import type { ShowBox } from "../../utils/viewShow";
import { hiddenInStacks } from "../../utils/stacks";
import { middleOf } from "../../../../../lib/chem/shapes";
import { freeOrbitals } from "../../../../../lib/chem/relation";
import { arrowsAsLaid } from "../../utils/arrowWords";
import { editorLayoutOptions } from "../../layoutOptions";
import { styleOf } from "../../../../../lib/chem/style";

type SetState = StoreApi<EditorState>["setState"];
type GetState = StoreApi<EditorState>["getState"];

/**
 * Slides on the page (docs/PRESENTING.md): edits to the document, so that
 * undo takes them back and Save keeps them; which are selected, which is
 * under the pointer and the talk being given from them, the view's. What a
 * step is given to, what becomes something else and where a talk goes is
 * worked out by the part that has slides (../../parts/presenting), there
 * wherever one is on the page. `on`: the store, whose page says that it
 * could not be fetched.
 */
export function createSlidesSlice(doc: DocumentStore<WorkspaceDocument>, set: SetState, get: GetState, on: () => object) {
  type Door = Doors["presenting"];
  /** Done with the part: in the same turn where it is there, and what it gives given back. */
  const withPart = <T>(act: (door: Door) => T): T | undefined => {
    const made: { of?: T } = {};
    doWith("presenting", on(), (door) => void (made.of = act(door)));
    return made.of;
  };
  const gone = (to: (p: Presenting, slides: readonly Slide[], door: Door) => Presenting) =>
    get().presenting &&
    withPart((door) =>
      set((prev: EditorState) => {
        const presenting = prev.presenting && to(prev.presenting, prev.slides, door);
        if (!presenting || presenting === prev.presenting) return prev;
        // (a pen's writing over the slide goes as the slide does)
        return { ...prev, presenting, ...(presenting.at !== prev.presenting!.at ? { talkInk: [] } : {}) };
      }),
    );
  /** What the chemist has done so far, a turn of the wheel too. */
  const doneSoFar = () => actsSoFar() + scrollsSoFar();
  return {
    setHoveredSlide: (id: number | null) => set((prev: EditorState) => (prev.hoveredSlide === id ? prev : { ...prev, hoveredSlide: id })),
    // (only those on the page, as pictures)
    selectSlides: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selSlides: new Set([...(add ? prev.selSlides : []), ...[...ids].filter((id) => prev.slides.some((x) => x.id === id))]) })),
    toggleSlideSel: (id: number) =>
      set((prev: EditorState) => {
        const selSlides = new Set(prev.selSlides);
        if (!selSlides.delete(id)) selSlides.add(id);
        return { ...prev, selSlides };
      }),
    addSlide: (slide: Omit<Slide, "id">) => {
      const id = doc.getState().nextSlideId ?? 1;
      return doc.edit(slide.paper ? "add print frame" : "add slide", (d) => ops.addSlide(d, slide)) ? id : null;
    },
    updateSlide: (id: number, patch: Partial<Pick<Slide, "x" | "y" | "w" | "h" | "paper">> & { around?: boolean }, gesture?: string) =>
      doc.edit(
        patch.paper !== undefined ? "paper of print frame" : patch.around !== undefined ? "show the page about a slide" : patch.w !== undefined || patch.h !== undefined ? "resize slide" : "move slide",
        (d) => ops.updateSlide(d, id, patch),
        gesture ? gestureStep(`slide:${id}:${gesture}`) : {},
      ),
    // what is on a slide, selected - all of it whose middle lies in it, as a box selects; the slide, and the slides within it, with it
    selectOnSlide: (id: number) => {
      const st = get();
      const s = st.slides.find((x) => x.id === id);
      if (!s) return;
      const b = boxOf(s);
      const box = [
        { x: b.x0, y: b.y0 },
        { x: b.x1, y: b.y1 },
      ];
      const within = (p: { x: number; y: number }) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
      st.clearSel();
      // (a stack whole, by the one it shows, as a box and Select All have it: utils/stacks `stacksTaken`)
      const outOfSight = hiddenInStacks(st.molecules3d, st.stacksShown);
      st.selectMolecules3d(molecules3dIn(st.molecules3d.filter((m) => !outOfSight.has(m.id)), "box", box), false, true);
      st.selectPictures(molecules3dIn(st.pictures.map((p) => ({ id: p.id, at: p })), "box", box));
      st.selectTexts(molecules3dIn(st.texts.flatMap((t) => (t.at ? [{ id: t.id, at: sheetMiddle(t.at, t.text, !!t.markdown, pointOf(t)) }] : [])), "box", box));
      // (and writing by hand on it, each piece by its middle, as a box takes it)
      st.selectInks(st.inks.filter((k) => {
        const m = strokesBounds(k.strokes, 0);
        return m != null && within({ x: (m.x0 + m.x1) / 2, y: (m.y0 + m.y1) / 2 });
      }).map((k) => k.id));
      st.selectPdfs(
        molecules3dIn(
          st.pdfs.map((p) => {
            const r = pdfBounds(p);
            return { id: p.id, at: { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 } };
          }),
          "box",
          box,
        ),
      );
      st.selectCaptions(st.captions.filter((c) => within(c)).map((c) => c.id));
      // (and the shapes whose middles lie in it)
      st.selectShapes(st.shapes.filter((x) => within(middleOf(x))).map((x) => x.id));
      // (and the orbitals free on the page whose middles do: one on an atom goes with it)
      st.selectPushes(freeOrbitals(st.relations).filter((r) => within(r.at)).map((r) => r.id));
      st.selectFlow(flowIn(st, "box", box));
      // (the drawing's last: a molecule in 3D selected alone lets it go)
      st.setSel(inBox(st.model, box[0], box[1]));
      st.selectSlides([id, ...st.slides.filter((x) => x.id !== id && within(x) && within({ x: x.x - x.w / 2, y: x.y - x.h / 2 }) && within({ x: x.x + x.w / 2, y: x.y + x.h / 2 })).map((x) => x.id)]);
      // (and the arrows standing wholly on it - each end and corner - and the "+" signs: those among its atoms carried with them, once)
      st.selectArrows(arrowsIn(arrowsAsLaid(st, editorLayoutOptions(styleOf(st.docStyle))), "box", box));
      st.selectPluses(st.pluses.filter(within).map((p) => p.id));
      // (and the catalytic cycles whose whole circle it holds, and the conversations whose card's middle it does, as a box takes them)
      st.selectCycles(cyclesIn(st.cycles, "box", box));
      st.selectConversations(conversationsIn(st.conversations, "box", box));
    },
    orderSlide: (id: number, to: number) => doc.edit("reorder slides", (d) => ops.orderSlide(d, id, to)),
    removeSlide: (id: number) => {
      if (doc.edit(get().slides.find((x) => x.id === id)?.paper ? "delete print frame" : "delete slide", (d) => ops.removeSlides(d, [id])))
        set((prev: EditorState) => ({ ...prev, hoveredSlide: prev.hoveredSlide === id ? null : prev.hoveredSlide }));
    },
    setSlideSeen: (id: number | null) => set((prev: EditorState) => (prev.slideSeen === id ? prev : { ...prev, slideSeen: id })),
    // (over what the column showed, as a conversation is; back to it as the list is closed)
    showStepList: (shown: boolean) =>
      set((prev: EditorState) => {
        if (shown) return { ...prev, stepListShown: true, textsOpen: true, conversationShown: null, setTableShown: null, pdfShown: null };
        const nothing = prev.pdfShown == null && prev.setTableShown == null && !prev.texts.some((t) => t.id === prev.textShown && t.reading !== false) && !prev.textsLost.some((t) => t.id === prev.textShown);
        return { ...prev, stepListShown: false, ...(nothing ? { textsOpen: false } : {}) };
      }),
    addStepsForSelection: (motion: StepMotion, view: ShowBox | null) =>
      withPart((door) => {
        const to = door.stepTargets(get(), view);
        return to.length > 0 && doc.edit(to.length > 1 ? "add steps" : "add step", (d) => to.reduce((next, { slide, things }) => addSlideStep(next, slide, { motion, things }), d));
      }) ?? false,
    changeSlideStep: (id: number, patch: Partial<Pick<SlideStep, "start" | "seconds" | "motion">>) =>
      doc.edit(patch.seconds !== undefined ? "length of step" : patch.start !== undefined ? "start of step" : "motion of step", (d) => changeSlideStep(d, id, patch)),
    orderSlideStep: (id: number, to: number) => doc.edit("reorder steps", (d) => orderSlideStep(d, id, to)),
    removeSlideStep: (id: number) => doc.edit("delete step", (d) => removeSlideStep(d, id)),
    changeToSlide: (id: number, change: SlideChange | null) => doc.edit("change of slide", (d) => changeToSlide(d, id, change)),
    noteSlide: (id: number, notes: string) => doc.edit("edit notes", (d) => ops.noteSlide(d, id, notes), { coalesceKey: `slide-notes:${id}` }),
    selectThings: (things: readonly Thing[]) => void withPart(({ groupOfThings, seenFor }) => set((prev: EditorState) => ({ ...prev, ...groupSelection(groupOfThings(prev, things.flatMap(seenFor(prev))), null) }))),
    morphSelected: (view: ShowBox | null) =>
      void withPart(({ morphOffered, paired, oneSeenFor }) => {
        const of = morphOffered(get(), view, true);
        if (of && "from" in of) set((prev: EditorState) => ({ ...prev, morphFrom: of.from }));
        else if (of) doc.edit("add morph", (d) => paired(d, of.pairs, oneSeenFor(get())));
      }),
    morphInto: (into: Thing, view: ShowBox | null) =>
      void withPart(({ pairingOf, paired, oneSeenFor }) => {
        const st = get();
        const pair = st.morphFrom && pairingOf(st, st.morphFrom, into, view, true);
        st.dropMorph();
        if (pair) doc.edit("add morph", (d) => paired(d, [pair], oneSeenFor(st)));
      }),
    dropMorph: () => set((prev: EditorState) => (prev.morphFrom ? { ...prev, morphFrom: null } : prev)),
    swapMorph: (step: number) => void withPart((door) => doc.edit("swap morph", (d) => door.turnedRound(d, step))),
    leaveMorph: (step: number, thing: Thing) => doc.edit("delete morph", (d) => leaveSlideStep(d, step, thing)),
    removeSlidePair: (slide: number, at: number) => void withPart((door) => doc.edit("delete morph", (d) => door.unpaired(d, slide, at))),
    duplicateSlide: (id: number) =>
      withPart(({ besideItsCopy, besideSlide, endsWith, groupOfThings, oneSeenFor }) => {
        const st = get();
        const slide = st.slides.find((s) => s.id === id && !s.paper);
        if (!slide) return null;
        // (what is seen on it once its steps are done, and a workflow's parts, as a copy takes them - the selection left as it is until then)
        const things = endsWith(st, slide);
        const b = boxOf(slide);
        const flow = flowIn(st, "box", [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]);
        const taken = partTaken({ ...st, ...groupSelection({ ...groupOfThings(st, things), ...flow, slides: [id] }, null) });
        const part = taken?.part;
        const middle = part && middleOfPart(part);
        if (!middle) return null;
        const { steps: _steps, change: _change, ...bare } = slide;
        const to = besideSlide(st, slide);
        const put: Drawn = centredAt({ ...part, slides: [bare] }, { x: middle.x + to.x - slide.x, y: middle.y + to.y - slide.y });
        const before = doc.getState();
        const [start, copy] = [before.nextId, before.nextSlideId ?? 1];
        st.pasteModel(put, "duplicate slide");
        if (!get().slides.some((s) => s.id === copy)) return null;
        // (its atoms are numbered on from `start`, in the part's order, and each other thing put down in its place among its kind - of a
        //  kind of which any could not be, none is known: store/slices/modelSlice)
        const atoms = new Map(part.atoms.map((a, i) => [a.id, start + i]));
        const lists = thingLists(doc.getState(), before);
        const all = lists.picture.length === (part.pictures?.length ?? 0) && lists.text.length === (part.sheets?.length ?? 0);
        const opened = thingOpened((atom) => atoms.get(atom), all ? lists : { ...lists, picture: [], text: [] });
        const copied = things.flatMap((from) => {
          const at = taken.at?.(from);
          const into = at && opened(at);
          return into ? [{ from, into }] : [];
        });
        doc.edit("duplicate slide", (d) => besideItsCopy(d, id, copy, copied, oneSeenFor(st)), { joinTop: true, onto: doc.getState() });
        get().requestShow(boxOf({ ...slide, ...to }));
        return copy;
      }) ?? null,
    // (a talk: begun at a slide, gone on to another, ended - the view's, never a step to undo)
    present: (from: number) => {
      // (the talk's slides: print frames are not in it)
      const slides = () => (get().presenting ? 0 : talkOf(get().slides).length);
      if (!slides()) return;
      // (what gives a talk still to come: begun once it is there, heard of from its beginning - and not where the chemist went on meanwhile)
      const late = toCome("presenting");
      const done = doneSoFar();
      withPart((door) => {
        const n = slides();
        if (!n || (late && doneSoFar() !== done)) return;
        if (late) door.talkFadesOf(on() as Parameters<Door["talkFadesOf"]>[0]);
        const st = get();
        // (nothing under way or selected on the page as it begins: what the talk shows is the page alone)
        st.letGo();
        st.clearSel();
        st.setWorkflowView({ openStep: null, chosenSet: null, workflowMenu: null });
        // (and no pen's card over the talk: a pen writes over the slide as it is)
        set((prev: EditorState) => ({ ...prev, presenting: { at: Math.max(0, Math.min(n - 1, from)) }, talkInk: [], inkMode: null }));
      });
    },
    presentAt: (at: number) => void gone((p, slides, door) => door.goneTo(p, slides, at)),
    presentOn: () => void gone((p, slides, door) => door.goneOn(p, slides)),
    presentBack: () => void gone((p, slides, door) => door.goneBack(p, slides)),
    presentCome: () => void gone((p, slides, door) => door.hasCome(p, slides)),
    endPresenting: () => set((prev: EditorState) => (prev.presenting ? { ...prev, presenting: null, talkInk: [] } : prev)),
  };
}
