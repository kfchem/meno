import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import { gestureStep } from "../../../../../lib/doc/document";
import type { WorkspaceDocument } from "../../document";
import { addConversation, clearSaid, removeConversations, scrolledConversation, updateConversation, type ConversationPatch } from "../../conversation/ops";
import { connectionFor } from "../../conversation/connections";
import { runTurn, type Connection, type Trial, type Turn } from "../../conversation/turn";
import { changesCounted, goneOf, type Gone } from "../../conversation/changesSaid";
import type { Lit } from "../../conversation/change";
import { askerOf, proposedOf, type Proposed } from "../../workflow/asked";
import { proposedSettled } from "../../workflow/rowsProposed";
import type { View3D } from "../../conversation/tools";
import type { EditorState } from "../types";
import { framedForCard } from "../../pageGl/conversationCard";
import { freePlace, pageBoxes } from "../../utils/freePlace";
import { styleOf } from "../../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { structureBox, type Asked, type Picked } from "../../conversation/ask";
import { joinedThere, setTrial } from "../../conversation/outside";
import { selectable } from "../../conversation/selected";

type SetState = StoreApi<EditorState>["setState"];
type GetState = StoreApi<EditorState>["getState"];

/**
 * A turn's state, the view's: whether it runs, whether Stop was asked, the model's words so far as its reply comes (`heard`), and what it
 * changed - its change set's key, the atoms and bonds of a drawing it changed in place (lit on the page till kept or discarded), what it
 * deleted (drawn faint till then), its card's words for it all (`changes`), and the steps it makes run again. Lit, faint and counted as
 * it goes; kept or discarded once it is done. While a command waits on a program, what it is doing, in the table's words (`working`).
 */
export type Talking = { running: boolean; stop?: true; heard?: string; changed?: string; lit?: Lit; gone?: Gone; changes?: string; runsAgain?: string[]; said?: string; working?: string; proposed?: Proposed };

/** What a turn's changes so far show: lit, deleted and drawn faint, and counted in words. */
const shownOf = (soFar: Pick<Turn, "lit" | "pages" | "shown">): Pick<Talking, "lit" | "gone" | "changes" | "proposed"> => ({
  proposed: soFar.pages && proposedOf(soFar.pages.was, soFar.pages.now),
  lit: soFar.lit,
  gone: soFar.pages && goneOf(soFar.pages.was, soFar.pages.now),
  changes: soFar.pages && changesCounted(soFar.pages.was, soFar.pages.now, soFar.shown),
});

/** None of a turn's changes shown: kept, discarded, or a new turn begun. */
const SHOWN_NONE = { changed: undefined, lit: undefined, gone: undefined, changes: undefined, runsAgain: undefined, proposed: undefined } as const;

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
  const settleProposed = (p: Proposed | undefined, how: "keep" | "discard") => {
    const n = (p?.of ?? []).reduce((sum, { keys, ...of }) => sum + keys.filter((k) => askerOf(doc.getState(), of)?.proposed?.[k]).length, 0);
    if (!p || !n) return;
    const at = Date.now();
    doc.edit(`${how} ${n === 1 ? "an answer" : `${n} answers`}`, (d) => p.of.reduce((now, { keys, ...of }) => proposedSettled(now, of, how, keys, at), d));
  };
  /** Each turn whose changes were answers alone, none of them standing any more, waits for nothing: its card says so. */
  const settled = () => {
    for (const [id, t] of Object.entries(get().talking)) if (!t.running && t.proposed?.alone && !t.proposed.of.some(({ keys, ...of }) => keys.some((k) => askerOf(doc.getState(), of)?.proposed?.[k]))) talk(Number(id), SHOWN_NONE);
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
      const c = doc.getState().conversations?.find((x) => x.id === id);
      // (nor while a session outside Meno is joined there: its field is off - conversation/outside)
      if (!c || get().talking[id]?.running || !words.trim() || joinedThere(doc, id)) return;
      const connection = connectionFor(c);
      if (!connection) {
        talk(id, { running: false, said: "no-connection" });
        return;
      }
      const before = new Map((doc.getState().steps ?? []).map((s) => [s.id, s]));
      talk(id, { running: true, stop: undefined, heard: undefined, ...SHOWN_NONE, said: undefined, working: undefined });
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
          made: (soFar) => talk(id, shownOf(soFar)),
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
      const box = structureBox(doc.getState().model, q.atoms, styleOf(doc.getState().style));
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
      settleProposed(get().talking[id]?.proposed, "keep");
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
    /** A turn's changes dropped, as an undo would - unless a step it made is running, which the person stops first. */
    discardConversationChanges: (id: number): "dropped" | "running" | "since" | "none" => {
      const key = get().talking[id]?.changed;
      if (!key) return "none";
      // (a step it made that is running: the person's to stop first, as undo asks of one)
      const before = new Set((doc.peek("undo")?.steps ?? []).map((s) => s.id));
      if ((doc.getState().steps ?? []).some((s) => s.running && !before.has(s.id))) return "running";
      // (changed since, by the person: undo is theirs, step by step)
      const proposed = get().talking[id]?.proposed;
      if (!doc.drop(key)) {
        // (but answers that still wait to be kept are let go all the same, whatever else was done since: an edit of its own)
        settleProposed(proposed, "discard");
        if (!proposed?.alone) return "since";
      }
      talk(id, SHOWN_NONE);
      return "dropped";
    },
  };
}
