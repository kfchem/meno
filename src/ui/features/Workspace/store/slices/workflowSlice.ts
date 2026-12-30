import type { Table } from "../../../../../lib/table";
import { moveSteps } from "../../../../../lib/doc/takeSteps";
import { amendedState, gestureStep } from "../../../../../lib/doc/document";
import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import { givenOnly, valuesOf } from "../../../../../lib/options";
import { useAppSettings } from "../../../../../lib/settings/appSettings";
import type { WorkspaceDocument } from "../../document";
import { extentIn, style3dOf } from "../../style3dOf";
import { ONE_INPUT } from "../../workflow/kinds";
import { reachOverFrames } from "../../utils/molecule3d";
import { comingIntoView } from "../../utils/appear";
import { conversationRooms, freeOutside, outOfRooms, pageBoxes, roomInFrame, standing } from "../../utils/freePlace";
import { styleOf } from "../../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { byOf, kindsOf, optionsFor, stepRole } from "../../workflow/doers";
import { doWith } from "../../parts/asked";
import { searchesSolids } from "../../workflow/flow";
import type { StepKind } from "../../workflow/kinds";
import type { Bound } from "../../../../../lib/boundOptions";
import * as wf from "../../workflow/model";
import { answered, handedTo, proposed } from "../../workflow/asked";
import { rowsAnswered } from "../../workflow/rowsAsked";
import { rowsHandedTo, rowsProposed } from "../../workflow/rowsProposed";
import { heldSets } from "../../workflow/onPage";
import { flowLeaves } from "../../workflow/leaves";
import { questionNow, type DeleteQuestion } from "../../workflow/deleteAsked";
import { appendParts, partsBounds, type FlowParts } from "../../workflow/parts";
import { BETWEEN, CARD_TALL, CARD_W, GAP, PORT_DOWN } from "../../workflow/look";
import { cardKeepsOff, placeCard } from "../../workflow/place";
import { proceduresSaved } from "../../workflow/procedures";
import type { RunWith } from "../../workflow/run";
import { fitResultSets, placeAsSet } from "../../workflow/setsLaid";
import { framesSettled, setSized, turnsKept } from "../../workflow/fitFrames";
import type { Side } from "../../pageGl/hits";
import { placedRecord, structureIdAt, type Frame } from "../../workflow/entries";
import type { DrawnModel, DrawnRecord, EditorState, Molecule3D, WireEnd, WorkflowView } from "../types";
import { stepRunsOf } from "./runs";
import { joinedStructures } from "../../utils/joinedParts";
import { numberedApart } from "../../utils/renumbered";
import { positionIds } from "../../workflow/positions";
import type { CompoundRow } from "../../utils/compoundSet";
import { chosenAsSet, drawnAsSet, compoundsFilled, compoundSetAdded, compoundSetOf, compoundsThere } from "../../utils/compoundSetPage";

type SetState = StoreApi<EditorState>["setState"];
type GetState = StoreApi<EditorState>["getState"];

/** The role a kind of step's defaults are kept under, as who does it takes them - set in Settings, Calculations (lib/settings/appSettings `options`). */
export { stepRole };

/**
 * A workflow on the page (docs/WORKFLOWS.md): its sets, steps and wires,
 * edits to the document - so that undo takes each back and Save keeps it;
 * what is under the pointer, chosen, open or being drawn, the view's.
 */
export function createWorkflowSlice(doc: DocumentStore<WorkspaceDocument>, set: SetState, get: GetState, on: () => object) {
  const coalesce = (what: string, id: number, gesture?: string) => (gesture ? gestureStep(`${what}:${id}:${gesture}`) : {});
  /** An edit that brings a set's structures onto the page, or takes them off it: each comes into view, or leaves, eased (utils/appear). */
  const edit: typeof doc.edit = (...a) => comingIntoView(() => doc.edit(...a));
  /**
   * Where a step's card goes that the person puts down from Quick Add opened in a conversation's frame, its top left asked for at (x, y),
   * its port that takes where they pressed: in that frame (utils/freePlace `roomInFrame`), `BETWEEN` clear of its sides, its card and all
   * there is, wires too - a Repeat with the frame it is put down with. Null, where they pressed in none, or it has no room.
   */
  const cardInFrame = (d: WorkspaceDocument, kind: StepKind, x: number, y: number) => {
    const pressed = { x, y: y - PORT_DOWN };
    const { w, h } = kind === "repeat" ? wf.REPEAT_EMPTY : { w: CARD_W, h: CARD_TALL };
    const foot = { x0: -BETWEEN, x1: w + BETWEEN, y0: -h - BETWEEN, y1: BETWEEN };
    return roomInFrame(get(), foot, { x, y }, [pressed], () => [...standing(get(), styleOf(get().docStyle)), ...cardKeepsOff(d, pressed)], 0);
  };
  const { forgetJobs, ...runs } = stepRunsOf(doc, set, get, on, { extentOf: (m, turn) => reachOverFrames({ ...m, id: 0 }, style3dOf(get()), turn) });
  return {
    ...runs,
    forgetStepJobs: forgetJobs,
    setWorkflowView: (patch: Partial<Pick<EditorState, WorkflowView>>) => set(patch),
    fitResultSets: () => {
      // (each molecule's reach worked out once, however many of the history's states hold it)
      const style = style3dOf(get());
      const { turns3d } = get();
      const reach = new WeakMap<object, Frame>();
      const extentOf: RunWith["extentOf"] = (m, turn) => {
        if (!reach.has(m)) reach.set(m, reachOverFrames({ ...m, id: 0 }, style, turn));
        return reach.get(m)!;
      };
      doc.amend((d) => fitResultSets(d, extentOf, (id) => turns3d[id]));
    },
    // (the set made's id, where one was)
    placeAsSet: (ms: Omit<Molecule3D, "id" | "at">[], at: { x: number; y: number }, name?: string) => {
      const id = doc.getState().nextWorkflowId ?? 1;
      // (in free space nearest where it was asked for, as a file opened goes: utils/freePlace)
      const made = edit("place structures", (d) =>
        placeAsSet(d, ms, at, { extentOf: (m, turn) => reachOverFrames({ ...m, id: 0 }, style3dOf(get()), turn) }, (width, height) =>
          freeOutside(pageBoxes(get(), styleOf(get().docStyle)), conversationRooms(get()), { x0: -width / 2, x1: width / 2, y0: -height / 2, y1: height / 2 }, at, NOMINAL_BOND_LENGTH),
          name,
        ),
      );
      return made ? id : undefined;
    },
    placeChosen: (from: { x1: number; y1: number }, chosen: readonly { ids: readonly number[]; record?: DrawnRecord }[], name: string) => {
      const st = get();
      const id = doc.getState().nextWorkflowId ?? 1;
      const made = edit("place structures", (d) =>
        chosenAsSet(d, { ...st.model, relations: d.relations, ringFills: d.ringFills }, chosen, name, (w, h) =>
          freeOutside(pageBoxes(st, styleOf(st.docStyle)), conversationRooms(st), { x0: 0, x1: w, y0: -h, y1: 0 }, { x: from.x1 + GAP, y: from.y1 }, NOMINAL_BOND_LENGTH),
        ),
      );
      return made ? id : undefined;
    },
    placeDrawnAsSet: (drawn: readonly DrawnModel[], at: { x: number; y: number }, name: string) => {
      const st = get();
      const id = doc.getState().nextWorkflowId ?? 1;
      // (each a structure of its own, a salt's ions one: utils/joinedParts)
      const from = numberedApart(drawn.map((m) => joinedStructures(m, m.atoms.map((a) => a.id))));
      let first = 0;
      const chosen = drawn.map((m) => ({ ids: from.atoms.slice(first, (first += m.atoms.length)).map((a) => a.id), record: m.record }));
      const made = edit("place structures", (d) =>
        drawnAsSet(
          d,
          from,
          chosen,
          name,
          (w, h) => {
            const to = freeOutside(pageBoxes(st, styleOf(st.docStyle)), conversationRooms(st), { x0: -w / 2, x1: w / 2, y0: -h / 2, y1: h / 2 }, at, NOMINAL_BOND_LENGTH);
            return { x: to.x - w / 2, y: to.y + h / 2 };
          },
          (record, model, ids, k) => placedRecord(record, model, ids, (now) => structureIdAt(`set ${id}`, k, now)),
        ),
      );
      return made ? id : undefined;
    },
    renameSet: (id: number, name: string) => doc.edit("rename set", (d) => wf.renameSet(d, id, name)),
    keepSet: (id: number, keep: boolean) => doc.edit(keep ? "keep set in file" : "keep set out of file", (d) => wf.keepSet(d, id, keep)),
    keepRawOutputs: (id: number, keep: boolean) => doc.edit(keep ? "keep raw outputs" : "stop keeping raw outputs", (d) => wf.keepRawOutputs(d, id, keep)),
    leaveRawOut: (ids: readonly number[]) => {
      const keeping = (d: WorkspaceDocument, keep: boolean) => ids.filter((id) => d.steps?.some((s) => s.id === id && (s.keepRaw !== false) === keep));
      let left = keeping(doc.getState(), true);
      return doc.trial(
        "stop keeping raw outputs",
        (d) => left.reduce((at, id) => wf.keepRawOutputs(at, id, false), d),
        // (a step whose raw outputs the person has since kept again: from there on theirs to choose)
        (d) => {
          const again = keeping(d, true);
          left = left.filter((id) => !again.includes(id));
          return keeping(d, false).reduce((at, id) => (left.includes(id) ? wf.keepRawOutputs(at, id, true) : at), d);
        },
      );
    },
    addSet: (frame: { x0: number; y0: number; x1: number; y1: number }) => {
      const id = doc.getState().nextWorkflowId ?? 1;
      // (made by a press - a menu's row, the selection's port: its frame fitted to what it holds as the press is let go, `settleFrames`,
      //  is in this step, which it joins - one undo takes the set away whole)
      doc.edit("add set", (d) => wf.addSet(d, frame), gestureStep(`set-add:${id}`));
      return id;
    },
    placeTable: (table: Table, at: { x: number; y: number }, name?: string) => {
      const id = doc.getState().nextWorkflowId ?? 1;
      doc.edit("add table", (d) => wf.addTableSet(d, at, table, name));
      return id;
    },
    watchFrames: () => {
      // (the document as it was when a pointer went down, kept till it comes up: what it was let go on is settled then - after the gesture's own
      //  last edit, which is made as the pointer comes up: on the next turn)
      let down: WorkspaceDocument | null = null;
      const press = () => {
        down ??= doc.getState();
      };
      const release = () => {
        const was = down;
        down = null;
        if (was) window.setTimeout(() => get().settleFrames(was), 0);
      };
      // (the release heard before anything under the window can stop it: a molecule in 3D's drag ends with a stopPropagation on the canvas, and
      //  the settle - on the next turn, after the gesture's own last edit - would never be asked)
      window.addEventListener("pointerdown", press, true);
      window.addEventListener("pointerup", release, true);
      window.addEventListener("pointercancel", release, true);
      return () => {
        window.removeEventListener("pointerdown", press, true);
        window.removeEventListener("pointerup", release, true);
        window.removeEventListener("pointercancel", release, true);
      };
    },
    settleFrames: (down: WorkspaceDocument, inLast = false) => {
      // (the state an undo or a redo came to - a press on a button of the history, let go - is one that was settled when it was made: nothing is eased, and what is to redo stays)
      if (doc.travelled()) return;
      doc.edit("fit frames", (d) => framesSettled(turnsKept(d, down, get().turns3d), down, extentIn(d)), { joinTop: true, ...(inLast ? { onto: doc.getState() } : {}) });
    },
    moveSet: (id: number | readonly number[], dx: number, dy: number, gesture?: string) =>
      doc.edit("move set", (d) => wf.moveSet(d, id, dx, dy), coalesce("set-move", typeof id === "number" ? id : (id[0] ?? 0), gesture)),
    sizeSet: (id: number, side: Side, asked: Frame, gesture?: string) => doc.edit("resize set", (d) => setSized(d, id, side, asked, extentIn(d)), coalesce("set-size", id, gesture)),
    // (the one asked for shown in the column - a PDF read there before giving way, as a text asked for does)
    readSetTable: (id: number) => set((prev: EditorState) => ({ ...prev, setsRead: prev.setsRead.includes(id) ? prev.setsRead : [...prev.setsRead, id], setTableShown: id, textsOpen: true, pdfShown: null, conversationShown: null, stepListShown: false })),
    showSetTable: (id: number) => set({ setTableShown: id, textsOpen: true, pdfShown: null, conversationShown: null, stepListShown: false }),
    stopReadingSetTable: (id: number) =>
      set((prev: EditorState) => {
        const setsRead = prev.setsRead.filter((s) => s !== id);
        // (the one shown closed: the last of the others, or what the column showed before it)
        if (prev.setTableShown !== id) return { ...prev, setsRead };
        const next = setsRead[setsRead.length - 1] ?? null;
        const nothing = next == null && prev.pdfShown == null && !prev.texts.some((t) => t.id === prev.textShown && t.reading !== false) && !prev.textsLost.some((t) => t.id === prev.textShown);
        return { ...prev, setsRead, setTableShown: next, ...(nothing ? { textsOpen: false } : {}) };
      }),
    // (a PDF's compounds put in its set as one step - the one there is, or one made at `at` - each row as compoundsFilled puts it:
    //  utils/compoundSetPage; a conversation's *Compounds as a set*, by the numbers it names)
    putCompounds: (pdf: number, rows: readonly CompoundRow[], at: { x: number; y: number }) => {
      const p = get().pdfs.find((x) => x.id === pdf);
      if (!p || !rows.length) return null;
      const had = compoundSetOf(doc.getState(), p.sha256);
      if (had != null && compoundsThere(doc.getState(), had, rows)) return null;
      const id = had ?? doc.getState().nextWorkflowId ?? 1;
      // (asked for by their numbers: put where they were taken out before, too)
      const made = edit("compounds as a set", (d) => compoundsFilled(had != null ? d : compoundSetAdded(d, at, p), id, rows, { again: true }));
      return made ? id : null;
    },
    removeSet: (id: number | readonly number[], asked = false) => {
      const ids = typeof id === "number" ? [id] : [...id];
      // (one that holds its molecules itself, on no page, is asked about first: they go with it)
      if (!asked && flowLeaves(get(), { sets: ids, steps: [] }, "delete").stays.sets.length) return set({ askDelete: { sets: ids, steps: [] } });
      if (edit(ids.length > 1 ? "delete sets" : "delete set", (d) => ids.reduce((n, x) => wf.removeSet(n, x), d)))
        set((prev: EditorState) => ({
          ...prev,
          askDelete: null,
          setsRead: prev.setsRead.filter((s) => !ids.includes(s)),
          setTableShown: prev.setTableShown != null && ids.includes(prev.setTableShown) ? null : prev.setTableShown,
          hoveredSet: prev.hoveredSet != null && ids.includes(prev.hoveredSet) ? null : prev.hoveredSet,
          chosenSet: prev.chosenSet != null && ids.includes(prev.chosenSet) ? null : prev.chosenSet,
        }));
    },
    addStep: (kind: StepKind, by: string, x: number, y: number, from?: WireEnd, outside = false) => {
      const id = doc.getState().nextWorkflowId ?? 1;
      // (with the defaults Settings has for its kind, done by it - and, of one with no default, the chemist's own value
      // there, else none: an Energy window's window)
      const options = givenOnly(valuesOf(optionsFor(kind, by), useAppSettings.getState().options[stepRole(kind, by)]));
      // (where it was put down, or lower where something is there: never over a set, a card or a wire - or, brought by a wire
      //  from an exit's port, close by its card and wired, in the same step of the history: model `addStepFrom`)
      doc.edit("add step", (d) => {
        if (from) return wf.addStepFrom(d, kind, from, x, y, options, by, outside);
        // (put down by the person from Quick Add, in the conversation's frame it was opened in, or else out of every one; by a
        //  conversation, in its own)
        const at = (outside && cardInFrame(d, kind, x, y)) || placeCard(d, x, y, outside ? undefined : { x, y });
        return wf.addStep(d, kind, at.x, at.y, options, by, outside);
      });
      return id;
    },
    putDownStep: (kind: StepKind, by: string, x: number, y: number, from?: WireEnd) => {
      const id = get().addStep(kind, by, x, y, from, true);
      // (one that cannot run until a value of its options is given - a window, the chemist's own: its card opened, the field asking
      //  for it focused, so that the ask is seen as it is put down)
      const put = doc.getState().steps?.find((s) => s.id === id);
      // (a step's words are of the part that draws it: there before a step is put down, parts/asked `onceThere`)
      if (put) doWith("workflow", on(), (door) => void (door.optionsNeed(put, searchesSolids(doc.getState(), put)) && get().setWorkflowView({ openStep: id })));
      return id;
    },
    repeatSteps: (ids: readonly number[]) => {
      const before = doc.getState();
      const id = before.nextWorkflowId ?? 1;
      // (one that cannot be made round them says why, and nothing changes: workflow/model `repeatMade`)
      const made = wf.repeatMade(before, ids);
      if (made && "why" in made) return { why: made.why };
      doc.edit("repeat steps", (d) => wf.repeatAround(d, ids));
      return doc.getState().steps?.some((s) => s.id === id && s.kind === "repeat") ? id : null;
    },
    moveStep: (id: number, x: number, y: number, gesture?: string) => doc.edit("move step", (d) => wf.moveStep(d, id, x, y), coalesce("step-move", id, gesture)),
    answerQuestions: (step: number, answers: readonly { key: string; choice: string }[]) =>
      doc.edit(answers.length > 1 ? `answer ${answers.length} questions` : answers[0] && doc.getState().steps?.find((s) => s.id === step)?.answers?.[answers[0].key] ? "change an answer" : "answer a question", (d) => answered(d, step, answers, Date.now())),
    answerRows: (set: number, answers: readonly { key: string; choice: string }[]) => doc.edit(answers.length > 1 ? `answer ${answers.length} questions` : "answer a question", (d) => rowsAnswered(d, set, answers)),
    // (whom its questions are handed to is what one may do, not a thing on the page: no step, so that no undo hands them over again)
    handQuestions: (step: number, conversation: number | null) => doc.amend((d) => handedTo(d, step, conversation), { unsaved: true }),
    handRows: (set: number, conversation: number | null) => doc.amend((d) => rowsHandedTo(d, set, conversation), { unsaved: true }),
    proposeRows: (set: number, conversation: number, said: readonly { key: string; choice?: string; why?: string }[]) => !!doc.edit("propose answers", (d) => rowsProposed(d, set, conversation, said, Date.now())),
    proposeAnswers: (step: number, conversation: number, said: readonly { key: string; choice?: string; why?: string }[]) => !!doc.edit("propose answers", (d) => proposed(d, step, conversation, said, Date.now())),
    updateStep: (id: number, patch: { options?: Record<string, string | number | boolean>; kind?: StepKind; bound?: Bound }) => {
      const step = doc.getState().steps?.find((s) => s.id === id);
      if (!step) return;
      const by = byOf(step);
      if (patch.kind && patch.kind !== step.kind) {
        // (another kind its plugin fills: with the defaults Settings has for that one - those it shares with the step's, as the step has them)
        const kind = patch.kind;
        if (!kindsOf(by).includes(kind)) return;
        const options = givenOnly(valuesOf(optionsFor(kind, by), { ...useAppSettings.getState().options[stepRole(kind, by)], ...step.options }));
        doc.edit("change calculation", (d) => wf.updateStep(d, id, { kind, options }));
        return;
      }
      // (the step's alone: the defaults are Settings', and stay as they are - one undo step for a run of changes to the same
      // option, close together: a number stepped by an arrow key held down, as typing is)
      // (an option taken from a property, or given back its own value: one undo step each)
      if (patch.bound) {
        const bound = patch.bound;
        // (a name typed into it one undo step, as typing into a field is)
        const which = Object.keys(bound).sort().join(",");
        doc.edit(Object.keys(bound).length >= Object.keys(step.bound ?? {}).length ? "take an option from a property" : "give an option its own value", (d) => wf.updateStep(d, id, { bound }), { coalesceKey: `step-bound:${id}:${which}` });
      }
      if (patch.options) {
        const options = patch.options;
        const changed = Object.keys(options).filter((k) => options[k] !== step.options?.[k]).sort().join(",");
        doc.edit("change options", (d) => wf.updateStep(d, id, { options }), { coalesceKey: `step-options:${id}:${changed}` });
      }
    },
    /** An atom clicked while a step's atoms are chosen on the drawing (`choosingAtoms`): taken into that option, or out of it - an edit of the step's options, undone as one. */
    chooseAtom: (atom: number) => {
      const choosing = get().choosingAtoms;
      const step = choosing && doc.getState().steps?.find((s) => s.id === choosing.step);
      if (!choosing || !step) return;
      const was = positionIds(String(step.options?.[choosing.option] ?? ""));
      const now = was.includes(atom) ? was.filter((id) => id !== atom) : [...was, atom];
      doc.edit("choose atoms", (d) => wf.updateStep(d, step.id, { options: { ...step.options, [choosing.option]: now.join(" ") } }));
    },
    removeStep: (id: number, asked = false) => {
      const step = doc.getState().steps?.find((s) => s.id === id);
      if (!step) return;
      // (one running, or with a run the chemist keeps, is asked about first: workflow/leaves)
      if (!asked && flowLeaves(get(), { sets: [], steps: [id] }, "delete").stays.steps.length) return set({ askDelete: { sets: [], steps: [id] } });
      if (edit("delete step", (d) => wf.removeStep(d, id))) {
        forgetJobs(step);
        set((prev: EditorState) => ({
          ...prev,
          askDelete: null,
          openStep: prev.openStep === id ? null : prev.openStep,
          hoveredStep: prev.hoveredStep === id ? null : prev.hoveredStep,
        }));
      }
    },
    letDelete: (go: boolean, shown?: DeleteQuestion) => {
      const asked = get().askDelete;
      // (a yes to words that no longer hold is none: the question stands, as it is now)
      const now = go && shown ? questionNow(get()) : null;
      if (shown && now && (now.title !== shown.title || now.message !== shown.message)) return;
      set({ askDelete: null });
      if (!asked || !go) return;
      if (asked.selected) return get().deleteSelection(asked.selected);
      // (asked of a card's or a set's own menu: one step, or sets)
      asked.steps.forEach((id) => get().removeStep(id, true));
      if (asked.sets.length) get().removeSet(asked.sets, true);
    },
    holdUndo: (by: number) => {
      // (where they would come to, however many: a step running now and not there is taken away)
      const to = doc.peek(by);
      const gone = wf.runningGone(doc.getState(), to);
      if (!to || !gone.length) return false;
      set({ askUndo: { by, to, steps: gone.map((s) => s.id) } });
      return true;
    },
    letUndo: (go: boolean) => {
      const asked = get().askUndo;
      set({ askUndo: null });
      if (!asked || !go) return;
      // (to the page asked about, as many steps away as it is now: a step that came to its end meanwhile put its results on the page, one
      //  step more - none, where it is no longer among them)
      const way = Math.sign(asked.by);
      let by = way;
      for (let to = doc.peek(by); to && amendedState(to) !== amendedState(asked.to); to = doc.peek(by)) by += way;
      if (!doc.peek(by)) return;
      // (a step begun meanwhile that they would take away too: asked about first)
      const gone = wf.runningGone(doc.getState(), doc.peek(by));
      if (gone.some((s) => !asked.steps.includes(s.id))) return set({ askUndo: { by, to: asked.to, steps: [...new Set([...asked.steps, ...gone.map((s) => s.id)])] } });
      // (stopped as deleting them stops them: their jobs, and their files once ended)
      for (const step of gone) forgetJobs(step);
      moveSteps(doc, by);
    },
    putDownProcedure: (id: string, x: number, y: number) => {
      const procedure = proceduresSaved().find((p) => p.id === id);
      if (!procedure) return;
      // (its middle where Quick Add was opened, as a paste's is; put down, it is the selection - to be moved as one)
      // (and out of every conversation's frame, whole: utils/conversationRooms)
      const b = partsBounds(procedure.parts);
      const [w, h] = b ? [(b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2] : [0, 0];
      const at = outOfRooms(conversationRooms(get()), { x0: -w, y0: -h, x1: w, y1: h }, { x, y });
      const added = get().placeProcedure(procedure.parts, at.x, at.y);
      if (!added) return;
      set((prev: EditorState) => ({
        ...prev,
        sel: { atoms: new Set(), bonds: new Set() },
        sel3d: new Set(),
        selFlow: { sets: new Set(added.sets), steps: new Set(added.steps) },
      }));
    },
    placeProcedure: (parts: FlowParts, x: number, y: number) => {
      // (its middle at (x, y), as a paste's is)
      const b = partsBounds(parts);
      const dx = b ? x - (b.x0 + b.x1) / 2 : x;
      const dy = b ? y - (b.y0 + b.y1) / 2 : y;
      let added: { sets: number[]; steps: number[] } = { sets: [], steps: [] };
      const done = edit("put down procedure", (d) => {
        const r = appendParts(d, parts, dx, dy);
        added = r;
        return r.doc;
      });
      return done ? added : null;
    },
    connect: (from: Parameters<typeof wf.connect>[1], to: number, port?: string) => {
      const was = doc.getState();
      edit("add wire", (d) => wf.connect(d, from, to, port));
      return doc.getState() !== was;
    },
    /** A step's result set held off the page opened to be seen on it, or closed again (model `openedSet`, workflow/held): an edit, undone as one. */
    openHeld: (id: number, open: boolean) => {
      edit(open ? "open results" : "close results", (d) => wf.openedSet(d, id, open));
    },
    exitPortClicked: (id: number) => {
      const d = doc.getState();
      const b = d.sets?.find((x) => x.id === id);
      // (what the page draws the port with calls this alone: the rule is here, whatever draws it)
      if (b?.made && d.wires?.some((w) => w.from.set === id)) get().openHeld(id, !b.opened);
    },
    exitPortHovered: (id: number, on: boolean) => {
      if (on) set({ hoveredExit: id });
      else if (get().hoveredExit === id) set({ hoveredExit: null });
    },
    /**
     * A step's atoms chosen on the drawing, or no longer (`choosingAtoms`):
     * what comes into it held off the page opened first, in one edit - its
     * structures are where the atoms are chosen (workflow/held).
     */
    chooseAtomsFor: (step: number, option: string | null) => {
      if (option) {
        const d = doc.getState();
        const held = heldSets(d);
        const into = (d.wires ?? []).filter((w) => w.to.step === step && held.has(w.from.set)).map((w) => w.from.set);
        if (into.length) edit("open results", (s) => into.reduce((x, id) => wf.openedSet(x, id, true), s));
      }
      set({ choosingAtoms: option ? { step, option } : null });
    },
    removeWire: (id: number) => {
      if (edit("delete wire", (d) => wf.removeWire(d, id)))
        set((prev: EditorState) => ({ ...prev, hoveredWire: prev.hoveredWire === id ? null : prev.hoveredWire }));
    },
    rewire: (id: number, to: number, port?: string) => {
      edit("add wire", (d) => {
        const w = d.wires?.find((x) => x.id === id);
        const at = port ?? w?.to.port ?? ONE_INPUT;
        if (!w || (w.to.step === to && w.to.port === at)) return d;
        const moved = wf.connect(wf.removeWire(d, id), w.from, to, at);
        // (where it may not go there, it stays where it was)
        return moved.wires?.some((x) => x.to.step === to && x.to.port === at && JSON.stringify(x.from) === JSON.stringify(w.from)) ? moved : d;
      });
    },
  };
}
