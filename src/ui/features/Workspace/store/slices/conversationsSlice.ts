import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import { amendedState, gestureStep, type EditMeta } from "../../../../../lib/doc/document";
import type { WorkspaceDocument } from "../../document";
import { addConversation, clearSaid, removeConversations, scrolledConversation, updateConversation, type ConversationPatch } from "../../conversation/ops";
import type { Asked, Picked } from "../../conversation/ask";
import { discardsHeeded } from "../../conversation/discarded";
import type { SetPages } from "../../conversation/takenBack";
import { setTrial } from "../../conversation/trial";
import type { Connection, Trial } from "../../conversation/turn";
import type { Waiting } from "../../conversation/waiting";
import { SHOWN_NONE, waitingOf } from "../../conversation/waits";
import { part, whenThere } from "../../parts/registry";
import { noteTurns } from "../turnJournal";
import { noteFrames } from "../frameJournal";
import { askerOf, type Proposed } from "../../workflow/asked";
import { proposedSettled } from "../../workflow/rowsProposed";
import type { View3D } from "../../conversation/tools";
import type { EditorState } from "../types";
import { framedForCard } from "../../pageGl/conversationFrame";
import { freePlace, pageBoxes } from "../../utils/freePlace";
import { styleOf } from "../../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { selectable } from "../../conversation/selected";

type SetState = StoreApi<EditorState>["setState"];
type GetState = StoreApi<EditorState>["getState"];

/**
 * A turn's state, the view's: whether it runs, whether Stop was asked, the model's words so far as its reply comes (`heard`), and what it
 * changed - its change set's key, the atoms and bonds of a drawing it changed in place (lit on the page till kept or discarded), what it
 * deleted (drawn faint till then), its card's words for it all (`changes`), and the steps it makes run again. Lit, faint and counted as
 * it goes; kept or discarded once it is done. While a command waits on a program, what it is doing, in the table's words (`working`).
 */
export type Talking = { running: boolean; stop?: true; heard?: string; changed?: string; said?: string; working?: string } & Omit<Waiting, "changed"> & {
  /** Change sets of it from before the one shown - the page changed otherwise since, or their *Discard* was refused: waiting along with it, the oldest first, till each is kept or taken back. */
  earlier?: Waiting[];
};

/** How long a frame is where there is none to wait for (no window: tests, a worker), in ms - one at 60 a second. */
export const HEARD_MS = 16;

/**
 * Where a conversation asked for in `frame` is put down: as large as its card
 * needs (`framedForCard`), moved to the nearest free room about the middle of
 * `frame` (utils/freePlace) - clear, by a bond's length, of every thing on
 * `st`'s page (`pageBoxes`) and of every other conversation's frame - so that
 * nothing lies inside it but what the chemist puts there.
 */
export function freeFrame(st: EditorState, frame: { x0: number; y0: number; x1: number; y1: number }): { x0: number; y0: number; x1: number; y1: number } {
  const f = framedForCard(frame);
  if (![f.x0, f.y0, f.x1, f.y1].every(Number.isFinite)) return frame;
  const at = { x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 };
  const foot = { x0: f.x0 - at.x, y0: f.y0 - at.y, x1: f.x1 - at.x, y1: f.y1 - at.y };
  const frames = (st.conversations ?? []).filter((c) => !c.wholePage).map((c) => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }));
  const p = freePlace([...pageBoxes(st, styleOf(st.docStyle)), ...frames], foot, at, NOMINAL_BOND_LENGTH);
  return { x0: p.x + foot.x0, y0: p.y + foot.y0, x1: p.x + foot.x1, y1: p.y + foot.y1 };
}

/** `show` run with the next frame drawn - the words of a reply coming in gathered till then, shown once a frame, never for each word; its cancelling. */
function nextFrame(show: () => void): () => void {
  if (typeof requestAnimationFrame === "function") {
    const f = requestAnimationFrame(show);
    return () => cancelAnimationFrame(f);
  }
  const t = setTimeout(show, HEARD_MS);
  return () => clearTimeout(t);
}

/**
 * Conversations on the page (conversation/types; docs/CONVERSATIONS.md):
 * put down, moved, sized, changed and taken away as edits to the document;
 * read in the column; and talked to, a turn at a time (conversation/turn) -
 * each change tried first on a copy of the page, `trialOf` it (conversation/reach).
 */
export function createConversationsSlice(doc: DocumentStore<WorkspaceDocument>, set: SetState, get: GetState, trialOf: (doc: DocumentStore<WorkspaceDocument>, view: View3D) => Trial) {
  // (each turn's connection while it runs: Stop ends a reply it has under way)
  const live = new Map<number, Connection>();
  // (each turn's end while it runs: Stop lets go of a program a command waits on - a 3D structure being made)
  const ends = new Map<number, AbortController>();
  // (the question before the person, waiting on their answer: one at a time)
  let answering: ((picked: number | null) => void) | null = null;
  // (a session outside Meno's changes tried on the very copy a turn's are: conversation/outside)
  setTrial(doc, () => trialOf(doc, get()));
  const talk = (id: number, patch: Partial<Talking> | null) =>
    set((prev: EditorState) => {
      const talking = { ...prev.talking };
      if (patch) talking[id] = { ...(talking[id] ?? { running: false }), ...patch };
      else delete talking[id];
      return { ...prev, talking };
    });
  /** Answers proposed kept, or discarded, all those named in one step of the history - where any still stands. */
  const settleProposed = (p: Proposed | undefined, how: "keep" | "discard", meta?: EditMeta) => {
    const n = (p?.of ?? []).reduce((sum, { keys, ...of }) => sum + keys.filter((k) => askerOf(doc.getState(), of)?.proposed?.[k]).length, 0);
    if (!p || !n) return;
    const at = Date.now();
    doc.edit(`${how} ${n === 1 ? "an answer" : `${n} answers`}`, (d) => p.of.reduce((now, { keys, ...of }) => proposedSettled(now, of, how, keys, at), d), meta);
  };
  /** Each set whose changes were answers alone, none of them standing any more, waits for nothing: its card says so. */
  const settled = () => {
    const stands = (w: Waiting) => !w.proposed?.alone || w.proposed.of.some(({ keys, ...of }) => keys.some((k) => askerOf(doc.getState(), of)?.proposed?.[k]));
    for (const [id, t] of Object.entries(get().talking)) {
      const sets = waitingOf(t);
      if (!t.running && !sets.every(stands)) left(Number(id), sets.filter(stands));
    }
  };
  /** What still waits of a conversation's sets, the oldest first: its card shows the last, with those before it. */
  const left = (id: number, sets: readonly Waiting[]) => talk(id, { ...SHOWN_NONE, ...sets[sets.length - 1], ...(sets.length > 1 ? { earlier: sets.slice(0, -1) } : {}) });
  // (a Discard undone, what it took back waits again - conversation/discarded)
  const heedDiscard = discardsHeeded(doc, (id) => waitingOf(get().talking[id]), left);
  /**
   * A set taken back: dropped, where it is the newest step; else, where its conversation's own frame is as the set left it, by an edit
   * of its own that puts back what it changed and leaves what others did since (conversation/takenBack); or why not, and nothing is.
   * `together`, where several are taken back at one press: each by such an edit, all of them one step to undo.
   */
  const takeBack = (id: number, set: Waiting, together?: EditMeta): "dropped" | "running" | "since" => {
    const pages = set.pages && { was: amendedState(set.pages.was), now: amendedState(set.pages.now) };
    const steps = doc.getState().steps ?? [];
    const before = new Map((pages?.was.steps ?? []).map((s) => [s.id, s]));
    const own = new Map((pages?.now.steps ?? []).filter((s) => !before.has(s.id)).map((s) => [s.id, s]));
    // (a step it made that is running: the person's to stop first, as undo asks of one)
    if (steps.some((s) => s.running && own.has(s.id))) return "running";
    if (!together && doc.drop(set.changed)) return "dropped";
    // (answers alone, waiting to be kept: let go by an edit of its own, whatever else was done since)
    if (set.proposed?.alone) {
      settleProposed(set.proposed, "discard", together);
      return "dropped";
    }
    if (!pages || !takenOut(id, set, pages, together)) {
      if (together && doc.drop(set.changed)) return "dropped";
      // (but answers among them that still wait are let go all the same)
      settleProposed(set.proposed, "discard");
      return "since";
    }
    return "dropped";
  };
  const takenOut = (id: number, set: Waiting, pages: SetPages, together?: EditMeta): boolean => {
    const now = doc.getState();
    const st = get();
    const frames = [pages.now, now].flatMap((d) => (d.conversations ?? []).filter((c) => c.id === id));
    // (how it turned a molecule in 3D, and the frame it showed, the view's: as it left them too)
    const [turns, shown] = [set.shown?.turns ?? {}, set.shown?.frames ?? {}];
    const as = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    if (Object.entries(turns).some(([m, t]) => !as(st.turns3d[Number(m)], t.now)) || Object.entries(shown).some(([m, f]) => (st.frames3d[Number(m)] ?? 0) !== (f.now ?? 0))) return false;
    const talks = part("conversations");
    const page = talks && frames.length === 2 ? talks.takenBack(doc, pages, frames.map(talks.scopeOf)) : null;
    if (!page) return false;
    const end = <T, K extends "was" | "now">(r: Record<number, { was?: T; now: T }>, k: K) => Object.fromEntries(Object.entries(r).map(([m, x]) => [Number(m), x[k]])) as Record<number, T | undefined>;
    if (Object.keys(turns).length) noteTurns(doc, `${set.changed}:taken-back`, now, page, end(turns, "now"), end(turns, "was"));
    if (Object.keys(shown).length) noteFrames(doc, now, page, end(shown, "now"), end(shown, "was"));
    // (whole as it is: nothing settled anew, so that nothing else moves)
    return doc.edit("discard changes", () => page, { ...together, settled: true, putsBack: true });
  };
  /** Several sets taken back as one step, the newest first: how they had turned molecules in 3D, and the frames they showed, go back across it too. */
  const notedTogether = (sets: readonly Waiting[], gesture: string, was: WorkspaceDocument) => {
    const ends = <T>(of: (w: Waiting) => Record<number, { was?: T; now: T }> | undefined) => {
      const [before, after]: Record<number, T | undefined>[] = [{}, {}];
      for (const w of sets) for (const [m, x] of Object.entries(of(w) ?? {})) [before[Number(m)], after[Number(m)]] = [Number(m) in before ? before[Number(m)] : x.now, x.was];
      return [before, after] as const;
    };
    const [turns, frames] = [ends((w) => w.shown?.turns), ends((w) => w.shown?.frames)];
    if (Object.keys(turns[0]).length) noteTurns(doc, `${gesture}:taken-back`, was, doc.getState(), ...turns);
    if (Object.keys(frames[0]).length) noteFrames(doc, was, doc.getState(), ...frames);
  };
  return {
    setHoveredConversation: (id: number | null) => set((prev: EditorState) => (prev.hoveredConversation === id ? prev : { ...prev, hoveredConversation: id })),
    // (selected by their cards, as cycles and steps are: one of the whole page has none - conversation/selected)
    selectConversations: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selConversations: new Set([...(add ? prev.selConversations : []), ...[...ids].filter((id) => prev.conversations.some((c) => c.id === id && selectable(c)))]) })),
    // (put down empty: in free room nearest where it was asked for - clear of all there is on the page and of the other
    //  conversations' frames, as a file opened goes, utils/freePlace - so that it sees nothing the chemist did not put in it;
    //  where it is not seen whole, the view eases to it: utils/viewShow)
    addConversation: (frame: { x0: number; y0: number; x1: number; y1: number }) => {
      const id = doc.getState().nextConversationId ?? 1;
      const placed = freeFrame(get(), frame);
      if (!doc.edit("add conversation", (d) => addConversation(d, placed))) return null;
      get().requestShow(placed);
      return id;
    },
    moveConversation: (id: number, dx: number, dy: number, gesture?: string) => {
      const c = doc.getState().conversations?.find((x) => x.id === id);
      if (!c) return;
      doc.edit("move conversation", (d) => updateConversation(d, id, { frame: { x0: c.x0 + dx, y0: c.y0 + dy, x1: c.x1 + dx, y1: c.y1 + dy } }), gesture ? gestureStep(`conversation-move:${id}:${gesture}`) : {});
    },
    resizeConversation: (id: number, frame: { x0: number; y0: number; x1: number; y1: number }, gesture?: string) =>
      doc.edit("resize conversation", (d) => updateConversation(d, id, { frame }), gesture ? gestureStep(`conversation-size:${id}:${gesture}`) : {}),
    // (what it may do is what the person lets it, not a thing on the page: no step - so that no undo and no Discard gives back what was
    //  switched off, nor splits a turn's changes in two - and kept with the file)
    updateConversation: (id: number, { rights, ...patch }: ConversationPatch) => {
      if (rights) doc.amend((d) => updateConversation(d, id, { rights }), { unsaved: true });
      // (a question of its own before the person: whatever they picked would not be given - it goes)
      if (rights?.read === false && get().asked?.conversation === id) get().answerAsk(null);
      if (Object.keys(patch).length) doc.edit("change conversation", (d) => updateConversation(d, id, patch));
    },
    removeConversation: (id: number) => {
      if (get().talking[id]?.running) return;
      if (doc.edit("delete conversation", (d) => removeConversations(d, [id])))
        set((prev: EditorState) => ({
          ...prev,
          hoveredConversation: prev.hoveredConversation === id ? null : prev.hoveredConversation,
          ...(prev.conversationShown === id ? { conversationShown: null } : {}),
        }));
    },
    /** A conversation read in the column, over what it showed. */
    readConversation: (id: number) => set({ conversationShown: id, textsOpen: true, pdfShown: null, setTableShown: null, stepListShown: false }),
    stopReadingConversation: () =>
      set((prev: EditorState) => {
        const nothing = prev.pdfShown == null && prev.setTableShown == null && !prev.texts.some((t) => t.id === prev.textShown && t.reading !== false) && !prev.textsLost.some((t) => t.id === prev.textShown);
        return { ...prev, conversationShown: null, ...(nothing ? { textsOpen: false } : {}) };
      }),
    /** What was said and sent emptied (*Clear*): no step of the page's history. */
    clearConversation: (id: number) => doc.amend((d) => clearSaid(d, id), { unsaved: true }),
    /** A card left scrolled: view state, kept with the file and no step of the page's history, nor a change the file is asked to be saved for. */
    scrollConversation: (id: number, offset: number | null) => doc.amend((d) => scrolledConversation(d, id, offset)),
    /**
     * The person's words sent: a turn, through the conversation's
     * connection - none, and nothing is sent, said on the card. Its changes,
     * where it made any, wait to be kept or discarded, and what they make run
     * again is said.
     */
    sendToConversation: async (id: number, words: string) => {
      const talks = part("conversations");
      // (what a turn runs on still on its way: sent once it is there, and not at all where it does not come)
      if (!talks) return whenThere("conversations", () => void get().sendToConversation(id, words), () => talk(id, { running: false, said: "no-connection" }));
      const { askedAnew, changedOver, connectionFor, joinedThere, runTurn, shownOf } = talks;
      const c = doc.getState().conversations?.find((x) => x.id === id);
      // (nor while a session outside Meno is joined there: its field is off - conversation/outside)
      if (!c || get().talking[id]?.running || !words.trim() || joinedThere(doc, id)) return;
      const connection = connectionFor(c);
      if (!connection) {
        talk(id, { running: false, said: "no-connection" });
        return;
      }
      const before = new Map((doc.getState().steps ?? []).map((s) => [s.id, s]));
      talk(id, { running: true, stop: undefined, heard: undefined, ...askedAnew(get().talking[id]), said: undefined, working: undefined });
      // (the words of a reply as they come, shown once a frame at most: the latest, with the next frame; none once it has come)
      let latest = "";
      let showing: (() => void) | null = null;
      const heard = (soFar: string) => {
        latest = soFar;
        if (!soFar) {
          showing?.();
          showing = null;
          if (get().talking[id]?.heard !== undefined) talk(id, { heard: undefined });
          return;
        }
        showing ??= nextFrame(() => {
          showing = null;
          if (latest && get().talking[id]?.running) talk(id, { heard: latest });
        });
      };
      let turn: Awaited<ReturnType<typeof runTurn>> = { sent: true };
      live.set(id, connection);
      const end = new AbortController();
      ends.set(id, end);
      try {
        // (asked from a card left scrolled up: it goes to its latest, where the question and what follows are)
        doc.amend((d) => scrolledConversation(d, id, null));
        turn = await runTurn({
          doc,
          calls: get(),
          id,
          words,
          connection,
          turn: `${Date.now()}`,
          stop: () => !!get().talking[id]?.stop,
          heard,
          // (a picture of its scope on Export's path, the page as it is then: conversation/look)
          look: async (scope, asked) => (await import("../../conversation/look")).lookAt(get(), scope, asked),
          // (one thing in its scope as a file's text, as Export writes it: conversation/written)
          write: async (scope, thing, as) => (await import("../../conversation/written")).writtenAs(get(), scope, thing, as),
          made: (soFar, began) => talk(id, changedOver(doc, get().talking[id], soFar, began)),
          signal: end.signal,
          // (clear of all there is on the page, as the page measures it - what the person's own 3D structure and figure read keep clear of)
          boxes: () => pageBoxes(get(), styleOf(get().docStyle)),
          // (each change tried first on a copy of the page: nothing outside the frame goes with it - conversation/reach)
          tryOn: () => trialOf(doc, get()),
          working: (what) => talk(id, { working: what ?? undefined }),
          // (how the page shows its molecules in 3D at each moment it is asked: what read gives of them, and a turn or a frame is set from)
          view: () => get(),
          passes: () => get().repeatPasses,
          // (what the person has selected when list is asked: never what lies outside the frame - conversation/scope `selectedIn`)
          selected: () => {
            const st = get();
            return { atoms: st.sel.atoms, bonds: st.sel.bonds, arrows: st.selArrows, pluses: st.selPluses, captions: st.selCaptions, texts: st.selTexts, pictures: st.selPictures, pdfs: st.selPdfs, molecules: st.sel3d, sets: st.selFlow.sets, steps: st.selFlow.steps, relations: st.selPushes };
          },
        });
      } finally {
        live.delete(id);
        ends.delete(id);
        heard("");
        // (never left talking: whatever came of it, it may be sent to again, and taken away)
        if (get().talking[id]?.running) talk(id, { running: false, stop: undefined, working: undefined });
      }
      // (a step done before it whose options it changed: the next Run runs it again)
      const runsAgain = turn.changed
        ? (doc.getState().steps ?? []).filter((s) => {
            const was = before.get(s.id);
            return was?.ran?.ok && JSON.stringify(was.options) !== JSON.stringify(s.options);
          }).map((s) => String(s.id))
        : [];
      talk(id, { running: false, stop: undefined, working: undefined, ...(turn.changed ? { changed: turn.changed, ...shownOf(turn) } : {}), ...(runsAgain.length ? { runsAgain } : {}), ...(turn.sent ? {} : { said: turn.why }) });
      // (nothing changed by it: what waited from before is what the card shows)
      if (!turn.changed) left(id, get().talking[id]?.earlier ?? []);
    },
    /** Stop: the turn ends - a reply under way where it is, what it said so far kept; else at its next reply. */
    stopConversation: (id: number) => {
      // (a question it put to the person, and waits on: answered none - the turn then stops)
      if (get().asked?.conversation === id) get().answerAsk(null);
      talk(id, { stop: true });
      live.get(id)?.stop?.("Stopped, as asked");
      ends.get(id)?.abort();
    },
    /**
     * A question put to the person (conversation/ask): shown by its structure
     * till they pick an atom of it, or none - the view eased to it where it
     * is not in view. Nothing of it is a step of the history.
     */
    askPerson: (q: Asked) => {
      if (get().asked) return Promise.resolve<Picked>("busy");
      // (asked by a turn alone, which runs on the same part)
      const box = part("conversations")?.structureBox(doc.getState().model, q.atoms, styleOf(doc.getState().style));
      set({ asked: q });
      if (box) get().requestShow(box);
      return new Promise<Picked>((resolve) => {
        answering = resolve;
      });
    },
    answerAsk: (atom: number | null) => {
      const q = get().asked;
      // (only an atom of the structure it is about answers it)
      if (!q || (atom != null && !q.atoms.includes(atom))) return;
      const resolve = answering;
      answering = null;
      set({ asked: null });
      resolve?.(atom);
    },
    /** A turn's changes kept: nothing to undo of them but by undo itself. */
    keepConversationChanges: (id: number) => {
      // (the answers among them are the step's from now on: one edit, the person's)
      for (const set of waitingOf(get().talking[id])) settleProposed(set.proposed, "keep");
      talk(id, SHOWN_NONE);
    },
    // (one row's, or all of a step's, from the step's own card)
    keepProposed: (step: number, keys: readonly string[]) => {
      settleProposed({ of: [{ step, keys: [...keys] }], alone: true }, "keep");
      settled();
    },
    discardProposed: (step: number, keys: readonly string[]) => {
      settleProposed({ of: [{ step, keys: [...keys] }], alone: true }, "discard");
      settled();
    },
    // (and a set's, from the card of its rows to check)
    settleRows: (set: number, how: "keep" | "discard", keys: readonly string[]) => {
      settleProposed({ of: [{ set, keys: [...keys] }], alone: true }, how);
      settled();
    },
    /**
     * A conversation's changes that wait taken back, the newest set first, each as `takeBack` says - as an undo would where nothing came
     * after. One that cannot be stays offered, with why on it, till it is kept or the page allows it; one undone since has nothing to
     * take back, and waits no more.
     */
    discardConversationChanges: (id: number): "dropped" | "running" | "since" | "none" => {
      const waiting = waitingOf(get().talking[id]);
      if (!waiting.length) return "none";
      const sets = waiting.filter((w) => part("conversations")?.onPageYet(doc, w)).reverse();
      const [was, gesture] = [doc.getState(), `discard:${id}:${doc.editsMade()}`];
      const together: EditMeta | undefined = sets.length > 1 ? { coalesceKey: gesture, coalesceWithinMs: Infinity, evenIfAlike: true } : undefined;
      const stay: Waiting[] = [];
      const taken: Waiting[] = [];
      // (those an edit took back, not dropped from the history: undo comes to them again - and the page before it)
      const byEdit: Waiting[] = [];
      let before: WorkspaceDocument | null = null;
      for (const set of sets) {
        const [page, edits] = [doc.getState(), doc.editsMade()];
        const how = takeBack(id, set, together);
        if (how === "dropped") taken.push(set);
        else stay.unshift({ ...set, refused: how });
        if (how !== "dropped" || doc.editsMade() === edits) continue;
        byEdit.push(set);
        before ??= page;
      }
      if (taken.length > 1) notedTogether(taken, gesture, was);
      left(id, stay);
      if (before) heedDiscard({ conversation: id, was: before, had: waiting.filter((w) => byEdit.includes(w) || stay.some((x) => x.changed === w.changed)), stay });
      return stay.length ? stay[stay.length - 1].refused! : "dropped";
    },
  };
}
