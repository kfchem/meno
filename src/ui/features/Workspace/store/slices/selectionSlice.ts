import { hiddenInStacks, stacksKeptWhole } from "../../utils/stacks";
import { EditorState, type Sel, type SelFlow } from "../types";
import { StoreApi } from "zustand";
import { fragmentOf } from "../../chem/cleanUp";
import { atomsTaken, pathBetween } from "../../utils/selection";
import { selectable } from "../../conversation/selected";
import { smartSelection, type HeldThing } from "../../utils/smartSelect";
import { selectionHeld } from "../oneSelection";
import { freeSelected } from "../../utils/orbitals";
import { selects } from "../../utils/pdfSelection";

type SetState = StoreApi<EditorState>["setState"];

const none = (): Sel => ({ atoms: new Set(), bonds: new Set() });

/** Nothing selected, every kind of it. */
const clearedSel = () => ({ ...nothingSelected(), sel: none(), selAnchor: null });

/**
 * Whether anything is selected - atoms or bonds, molecules in 3D, a
 * workflow's sets, steps or wires, pictures, texts' sheets, PDFs - or a page of one spread - slides, shapes,
 * arrows and "+" signs, conversations by their cards, the arrows on the atoms and the marks - and whether any of it is the drawing's: what the
 * keys act on, and whose menu a right-click on empty space opens.
 */
export function selectedOf(st: Pick<EditorState, "sel" | "sel3d" | "selFlow" | "selPictures" | "selTexts" | "selCaptions" | "selPdfs"> & Partial<Pick<EditorState, "selSlides" | "selShapes" | "selArrows" | "selPluses" | "selInks" | "selCycles" | "selConversations" | "selPushes" | "selMarks" | "selPdfPage">>): { any: boolean; drawing: boolean } {
  const drawing = st.sel.atoms.size > 0 || st.sel.bonds.size > 0;
  return {
    drawing,
    any:
      drawing ||
      st.sel3d.size > 0 ||
      st.selFlow.sets.size > 0 ||
      st.selFlow.steps.size > 0 ||
      st.selPictures.size > 0 ||
      st.selTexts.size > 0 ||
      st.selCaptions.size > 0 ||
      st.selPdfs.size > 0 ||
      st.selPdfPage != null ||
      (st.selSlides?.size ?? 0) > 0 ||
      (st.selShapes?.size ?? 0) > 0 ||
      (st.selArrows?.size ?? 0) > 0 ||
      (st.selPluses?.size ?? 0) > 0 ||
      (st.selInks?.size ?? 0) > 0 ||
      (st.selCycles?.size ?? 0) > 0 ||
      (st.selConversations?.size ?? 0) > 0 ||
      (st.selFlow.wires?.size ?? 0) > 0 ||
      (st.selPushes?.size ?? 0) > 0 ||
      (st.selMarks?.size ?? 0) > 0,
  };
}

/**
 * Whether the page's one selection holds anything at all (docs/WORKSPACE.md, *Selecting*): what `selectedOf` says, the atoms and bonds
 * selected in a molecule in 3D, and the words selected, or a box drawn, in a PDF. What a copy, a cut and a Delete ask before they take
 * what is under the pointer.
 */
export const anySelected = (st: Parameters<typeof selectedOf>[0] & Partial<Pick<EditorState, "chosen3d" | "pdfSel" | "pdfBox">>): boolean => selectedOf(st).any || st.chosen3d != null || selects(st.pdfSel ?? null) || st.pdfBox != null;

/** Whether the selection is the atom `id` alone: no other atom, no bond, nothing else selected. */
export function selectionIsAtom(st: Parameters<typeof selectedOf>[0], id: number): boolean {
  if (st.sel.atoms.size !== 1 || !st.sel.atoms.has(id) || st.sel.bonds.size > 0) return false;
  return !selectedOf({ ...st, sel: { ...st.sel, atoms: new Set(), bonds: new Set() } }).any;
}

/** Whether the selection is the bond `id` alone: no atom, no other bond, nothing else selected. */
export function selectionIsBond(st: Parameters<typeof selectedOf>[0], id: number): boolean {
  if (st.sel.bonds.size !== 1 || !st.sel.bonds.has(id) || st.sel.atoms.size > 0) return false;
  return !selectedOf({ ...st, sel: { atoms: new Set(), bonds: new Set() } }).any;
}

/**
 * Whether a drag of the atom `id` moves the selection: the atom is in it,
 * or is an end of a bond in it, with anything else - another atom, or a
 * picture, a shape, words, a molecule in 3D. (Until 2026-10-13 only other atoms counted: an atom
 * selected with a picture was dragged off alone.)
 */
export function dragsSelection(st: Parameters<typeof selectedOf>[0] & { model: Pick<EditorState["model"], "atoms" | "bonds"> }, id: number): boolean {
  // (an end of a bond selected is taken by its move, though not selected itself: utils/selection `atomsTaken`)
  const taken = atomsTaken(st.model, st.sel);
  if (!taken.has(id)) return false;
  if (taken.size > 1) return true;
  return selectedOf({ ...st, sel: { atoms: new Set(), bonds: new Set() } }).any;
}
const noFlow = (): SelFlow => ({ sets: new Set(), steps: new Set(), wires: new Set() });

/**
 * Whether the selection holds anything with a place of its own - what the arrow keys or a drag move: all but the arrows and the
 * orbitals on the atoms, a repeat unit's brackets and the wires, which follow what they join (docs/EDITOR-2D.md, *Selecting*). An
 * orbital free on the page has one.
 */
export function selectionMoves(st: Parameters<typeof selectedOf>[0] & Partial<Pick<EditorState, "relations">>): boolean {
  const { relations, selPushes } = st;
  const selMarks = st.selMarks && new Set([...st.selMarks].filter((key) => !key.startsWith("unit:")));
  return selectedOf({ ...st, selMarks, selPushes: relations && selPushes ? new Set(freeSelected({ relations: relations, selPushes }).map((r) => r.id)) : undefined, selFlow: { sets: st.selFlow.sets, steps: st.selFlow.steps } }).any;
}

/**
 * Whether the arrow `id` - a reaction's, or one on the atoms (`push`) - is selected among others: with anything else that has a place of its
 * own (`selectionMoves`). A press on it anywhere is then the selection's, and it shows no handles.
 */
export function selectedAmong(st: Parameters<typeof selectionMoves>[0] & Pick<EditorState, "selArrows" | "selPushes">, kind: "arrow" | "push", id: number): boolean {
  const key = kind === "arrow" ? "selArrows" : "selPushes";
  return st[key].has(id) && selectionMoves({ ...st, [key]: new Set([...st[key]].filter((x) => x !== id)) });
}

/** Nothing selected, of every kind the page selects (but `sel` and its anchor, set by who uses it). */
const nothingSelected = () => ({ sel3d: new Set<number>(), chosen3d: null, selFlow: noFlow(), pdfSel: null, pdfBox: null, selPictures: new Set<number>(), selTexts: new Set<number>(), selCaptions: new Set<number>(), selPdfs: new Set<number>(), selSlides: new Set<number>(), selShapes: new Set<number>(), selArrows: new Set<number>(), selPluses: new Set<number>(), selInks: new Set<number>(), selCycles: new Set<number>(), selConversations: new Set<number>(), selPushes: new Set<number>(), selMarks: new Set<string>() });

/** The things a right-click selects alone (`selectAlone`): each kind the page selects. */
export type SelectableKind = "atom" | "bond" | "molecule3d" | "arrow" | "plus" | "caption" | "text" | "ink" | "cycle" | "shape" | "picture" | "pdf" | "slide" | "set" | "step" | "conversation" | "push" | "wire";

/**
 * What is selected, and the last atom chosen - where a Shift+click's path
 * starts from. The selection is the view's, not the document's: it is not
 * undone, and it forgets what an edit takes away (modelSlice).
 */
export function createSelectionSlice(set: SetState) {
  return {
    setSel: (sel: Sel, anchor: number | null = null) =>
      set((prev: EditorState) => ({ ...prev, sel, selAnchor: anchor })),

    // (alone: whatever else was selected - a picture, an arrow, words - let go, as the bond's click does; a double-click's
    // second puts all of it back)
    clickSelectAtom: (id: number) =>
      set((prev: EditorState) => {
        if (!prev.model.atoms.some((a) => a.id === id)) return prev;
        return {
          ...prev,
          ...nothingSelected(),
          sel: { atoms: new Set([id]), bonds: new Set<number>() },
          selAnchor: id,
          clickShade: { atomId: id, at: performance.now(), was: selectionHeld(prev), fresh: !prev.sel.atoms.has(id), back: false },
        };
      }),

    clickTakeBack: (id: number) => {
      let taken = false;
      set((prev: EditorState) => {
        const c = prev.clickShade;
        // (the click's selection as it left it: nothing chosen since)
        if (!c || c.back || c.atomId !== id || !selectionIsAtom(prev, id)) return prev;
        taken = true;
        return { ...prev, ...c.was, clickShade: { ...c, at: performance.now(), back: true } };
      });
      return taken;
    },

    clickSelectBond: (id: number) =>
      set((prev: EditorState) => {
        const b = prev.model.bonds.find((x) => x.id === id);
        if (!b) return prev;
        return { ...prev, ...nothingSelected(), sel: { atoms: new Set<number>(), bonds: new Set([id]) }, selAnchor: b.a, clickBond: { bondId: id, was: selectionHeld(prev) } };
      }),

    clickTakeBackBond: (id: number) => {
      let taken = false;
      set((prev: EditorState) => {
        const c = prev.clickBond;
        // (the click's selection as it left it: nothing chosen since)
        if (!c || c.bondId !== id || !selectionIsBond(prev, id)) return prev;
        taken = true;
        return { ...prev, ...c.was, clickBond: null };
      });
      return taken;
    },

    /** An atom added to the selection, or taken out of it (Ctrl or ⌘ and a click). */
    toggleAtomSel: (id: number) =>
      set((prev: EditorState) => {
        const atoms = new Set(prev.sel.atoms);
        const bonds = new Set(prev.sel.bonds);
        if (atoms.has(id)) {
          atoms.delete(id);
          // (a bond goes with either of its atoms)
          for (const b of prev.model.bonds) if (b.a === id || b.b === id) bonds.delete(b.id);
        } else {
          atoms.add(id);
        }
        return { ...prev, sel: { atoms, bonds }, selAnchor: atoms.has(id) ? id : prev.selAnchor };
      }),

    /**
     * A bond added to the selection, or taken out of it - the bond alone: its atoms are selected only where they are chosen too (the
     * maintainer, 2026-12-11: docs/EDITOR-2D.md, *Selecting*). A move, a copy or a turn of it takes its two atoms (utils/selection
     * `atomsTaken`).
     */
    toggleBondSel: (id: number) =>
      set((prev: EditorState) => {
        if (!prev.model.bonds.some((b) => b.id === id)) return prev;
        const bonds = new Set(prev.sel.bonds);
        if (bonds.has(id)) bonds.delete(id);
        else bonds.add(id);
        return { ...prev, sel: { atoms: prev.sel.atoms, bonds } };
      }),

    /** Everything along the bonds from the last atom chosen to this one, added (Shift and a click). */
    selectPathTo: (id: number) =>
      set((prev: EditorState) => {
        const from = prev.selAnchor;
        const path = from != null ? pathBetween(prev.model, from, id) : null;
        const add = path ?? { atoms: new Set([id]), bonds: new Set<number>() };
        return {
          ...prev,
          sel: {
            atoms: new Set([...prev.sel.atoms, ...add.atoms]),
            bonds: new Set([...prev.sel.bonds, ...add.bonds]),
          },
          selAnchor: id,
        };
      }),

    /** A whole structure: every atom bonded to this one, however far along, and their bonds. */
    selectStructure: (id: number) =>
      set((prev: EditorState) => {
        // (an atom no longer drawn - a long press's timer ending after an
        // undo took it away - selects nothing: it held an atom unseen,
        // which Delete and the menu then acted on)
        if (!prev.model.atoms.some((a) => a.id === id)) return prev;
        const atoms = fragmentOf(prev.model, id);
        const bonds = new Set(prev.model.bonds.filter((b) => atoms.has(b.a)).map((b) => b.id));
        return { ...prev, sel: { atoms, bonds }, selAnchor: id };
      }),

    /**
     * Everything on the canvas, the molecules in 3D, the pictures, texts' sheets, PDFs, slides, shapes, arrows, "+" signs, catalytic cycles,
     * the words, the workflow's sets, steps and wires, the conversations' cards, the arrows on the atoms, and the marks shown (`marks`) with it.
     */
    selectAll: (marks: Iterable<string> = []) =>
      set((prev: EditorState) => {
        // (a stack whole, by the one it shows: utils/stacks)
        const outOfSight = hiddenInStacks(prev.molecules3d, prev.stacksShown);
        const seen = new Set(prev.molecules3d.filter((m) => !outOfSight.has(m.id)).map((m) => m.id));
        return {
          ...prev,
          sel: { atoms: new Set(prev.model.atoms.map((a) => a.id)), bonds: new Set(prev.model.bonds.map((b) => b.id)) },
          ...stacksKeptWhole(prev, seen, seen),
          selPictures: new Set(prev.pictures.map((p) => p.id)),
          selTexts: new Set(prev.texts.filter((t) => t.at).map((t) => t.id)),
          selPdfs: new Set(prev.pdfs.map((p) => p.id)),
          selCaptions: new Set(prev.captions.map((c) => c.id)),
          selSlides: new Set(prev.slides.map((s) => s.id)),
          selShapes: new Set(prev.shapes.map((s) => s.id)),
          selArrows: new Set(prev.arrows.map((a) => a.id)),
          selPluses: new Set(prev.pluses.map((p) => p.id)),
          selInks: new Set(prev.inks.map((k) => k.id)),
          selCycles: new Set(prev.cycles.map((c) => c.id)),
          selFlow: { sets: new Set(prev.sets.map((b) => b.id)), steps: new Set(prev.steps.map((s) => s.id)), wires: new Set(prev.wires.map((w) => w.id)) },
          // (each conversation by its card: one of the whole page has none, and is no thing on the page to select)
          selConversations: new Set(prev.conversations.filter(selectable).map((c) => c.id)),
          selPushes: new Set(prev.relations.map((r) => r.id)),
          selMarks: new Set(marks),
        };
      }),

    /** Nothing selected: the atoms and bonds selected in a molecule in 3D let go with the rest. */
    clearSel: () =>
      set((prev: EditorState) =>
        prev.sel.atoms.size || prev.sel.bonds.size || prev.sel3d.size || prev.chosen3d || prev.selFlow.sets.size || prev.selFlow.steps.size || prev.selFlow.wires?.size || prev.pdfSel || prev.pdfBox || prev.selPictures.size || prev.selTexts.size || prev.selCaptions.size || prev.selPdfs.size || prev.selSlides.size || prev.selShapes.size || prev.selArrows.size || prev.selPluses.size || prev.selInks.size || prev.selCycles.size || prev.selConversations.size || prev.selPushes.size || prev.selMarks.size || prev.selPdfPage
          ? { ...prev, sel: none(), selAnchor: null, sel3d: new Set<number>(), chosen3d: null, selFlow: noFlow(), pdfSel: null, pdfBox: null, selPictures: new Set<number>(), selTexts: new Set<number>(), selCaptions: new Set<number>(), selPdfs: new Set<number>(), selPdfPage: null, selSlides: new Set<number>(), selShapes: new Set<number>(), selArrows: new Set<number>(), selPluses: new Set<number>(), selInks: new Set<number>(), selCycles: new Set<number>(), selConversations: new Set<number>(), selPushes: new Set<number>(), selMarks: new Set<string>() }
          : prev,
      ),

    /**
     * The thing right-clicked, selected alone - whatever was selected let go, as a file browser does (the maintainer,
     * 2026-11-14: docs/EDITOR-2D.md, *Selecting*). Not a step of the document. A kind with no selection of its own leaves the
     * selection as it is. A molecule in 3D is selected whole, the atoms and bonds selected in it let go with the rest.
     */
    selectAlone: (kind: SelectableKind, id: number) =>
      set((prev: EditorState) => {
        const cleared = clearedSel();
        const one = new Set([id]);
        switch (kind) {
          case "atom":
            return prev.model.atoms.some((a) => a.id === id) ? { ...prev, ...cleared, sel: { atoms: one, bonds: new Set<number>() }, selAnchor: id } : prev;
          case "bond": {
            const b = prev.model.bonds.find((x) => x.id === id);
            // (the bond alone, its atoms not with it; a Shift+click's path starts from its first atom)
            return b ? { ...prev, ...cleared, sel: { atoms: new Set<number>(), bonds: one }, selAnchor: b.a } : prev;
          }
          case "molecule3d":
            return { ...prev, ...cleared, sel3d: one };
          case "arrow":
            return { ...prev, ...cleared, selArrows: one };
          case "plus":
            return { ...prev, ...cleared, selPluses: one };
          case "caption":
            return { ...prev, ...cleared, selCaptions: one };
          case "text":
            return { ...prev, ...cleared, selTexts: one };
          case "ink":
            return { ...prev, ...cleared, selInks: one };
          case "cycle":
            return { ...prev, ...cleared, selCycles: one };
          case "shape":
            return { ...prev, ...cleared, selShapes: one };
          case "picture":
            return { ...prev, ...cleared, selPictures: one };
          case "pdf":
            return { ...prev, ...cleared, selPdfs: one };
          case "slide":
            return { ...prev, ...cleared, selSlides: one };
          case "set":
            return { ...prev, ...cleared, selFlow: { sets: one, steps: new Set<number>() } };
          case "step":
            return { ...prev, ...cleared, selFlow: { sets: new Set<number>(), steps: one } };
          case "conversation":
            return prev.conversations.some((c) => c.id === id && selectable(c)) ? { ...prev, ...cleared, selConversations: one } : prev;
          case "push":
            return prev.relations.some((r) => r.id === id) ? { ...prev, ...cleared, selPushes: one } : prev;
          case "wire":
            return prev.wires.some((w) => w.id === id) ? { ...prev, ...cleared, selFlow: { sets: new Set<number>(), steps: new Set<number>(), wires: one } } : prev;
        }
      }),

    /** A long press: the thing with what belongs to it, or the selection kept where it holds all of that already (utils/smartSelect). */
    holdSelect: (p: HeldThing) =>
      set((prev: EditorState) => {
        const next = smartSelection(prev, p);
        return next ? { ...prev, ...next } : prev;
      }),
    selectMarkAlone: (key: string) => set((prev: EditorState) => ({ ...prev, ...clearedSel(), selMarks: new Set([key]) })),

    /**
     * An atom or a bond of a molecule in 3D right-clicked (by index): it selected alone, everything else let go - or, where
     * it is among the atoms and bonds selected in that molecule (an atom of a bond selected among them), the selection as it
     * is, their order kept for a measurement (the maintainer, 2026-12-02: in 3D the thing under the pointer is the atom or the
     * bond). An atom or a bond the molecule has not selects nothing.
     */
    selectAlone3d: (id: number, part: { atom: number } | { bond: number }) =>
      set((prev: EditorState) => {
        const m = prev.molecules3d.find((x) => x.id === id);
        if (!m) return prev;
        const c = prev.chosen3d?.id === id ? prev.chosen3d : null;
        if ("atom" in part) {
          if (part.atom < 0 || part.atom >= m.atoms.length) return prev;
          if (c && (c.atoms.includes(part.atom) || c.bonds.some((b) => m.bonds[b]?.a1 === part.atom || m.bonds[b]?.a2 === part.atom))) return prev;
          return { ...prev, chosen3d: { id, atoms: [part.atom], bonds: [] } };
        }
        if (part.bond < 0 || part.bond >= m.bonds.length) return prev;
        if (c?.bonds.includes(part.bond)) return prev;
        return { ...prev, chosen3d: { id, atoms: [], bonds: [part.bond] } };
      }),

    /** Arrows and "+" signs selected for themselves - added to those selected, or in their place. */
    // (only those there: an id an undo has taken away is no selection - as for shapes)
    selectArrows: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selArrows: new Set([...(add ? prev.selArrows : []), ...[...ids].filter((id) => prev.arrows.some((a) => a.id === id))]) })),
    selectPluses: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selPluses: new Set([...(add ? prev.selPluses : []), ...[...ids].filter((id) => prev.pluses.some((p) => p.id === id))]) })),
    toggleArrowSel: (id: number) =>
      set((prev: EditorState) => {
        const selArrows = new Set(prev.selArrows);
        if (!selArrows.delete(id)) selArrows.add(id);
        return { ...prev, selArrows };
      }),
    togglePlusSel: (id: number) =>
      set((prev: EditorState) => {
        const selPluses = new Set(prev.selPluses);
        if (!selPluses.delete(id)) selPluses.add(id);
        return { ...prev, selPluses };
      }),

    /** A set, a step or a wire of a workflow added to the selection, or taken out of it (Ctrl or ⌘ and a click). */
    toggleFlowSel: (part: { set: number } | { step: number } | { wire: number }) =>
      set((prev: EditorState) => {
        const sets = new Set(prev.selFlow.sets);
        const steps = new Set(prev.selFlow.steps);
        const wires = new Set(prev.selFlow.wires);
        const [ids, id] = "set" in part ? [sets, part.set] : "step" in part ? [steps, part.step] : [wires, part.wire];
        if (ids.has(id)) ids.delete(id);
        else ids.add(id);
        return { ...prev, selFlow: { sets, steps, wires } };
      }),

    /** The sets and steps selected: these, or (`add`) these besides those already - the wires selected kept only so. */
    selectFlow: (flow: { sets: Iterable<number>; steps: Iterable<number> }, add = false) =>
      set((prev: EditorState) => ({
        ...prev,
        selFlow: {
          sets: new Set([...(add ? prev.selFlow.sets : []), ...flow.sets]),
          steps: new Set([...(add ? prev.selFlow.steps : []), ...flow.steps]),
          wires: new Set(add ? prev.selFlow.wires : []),
        },
      })),

    /** The wires selected for themselves: these, or (`add`) these besides those already - only those on the page. */
    selectWires: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({
        ...prev,
        selFlow: { ...prev.selFlow, wires: new Set([...(add ? (prev.selFlow.wires ?? []) : []), ...[...ids].filter((id) => prev.wires.some((w) => w.id === id))]) },
      })),

    /** The arrows on the atoms selected for themselves: these, or (`add`) these besides those already - only those on the page. */
    selectPushes: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selPushes: new Set([...(add ? prev.selPushes : []), ...[...ids].filter((id) => prev.relations.some((r) => r.id === id))]) })),
    togglePushSel: (id: number) =>
      set((prev: EditorState) => {
        const selPushes = new Set(prev.selPushes);
        if (!selPushes.delete(id)) selPushes.add(id);
        return { ...prev, selPushes };
      }),

    /** The marks selected for themselves, by their keys: these, or (`add`) these besides those already. */
    selectMarks: (keys: Iterable<string>, add = false) => set((prev: EditorState) => ({ ...prev, selMarks: new Set([...(add ? prev.selMarks : []), ...keys]) })),
    toggleMarkSel: (key: string) =>
      set((prev: EditorState) => {
        const selMarks = new Set(prev.selMarks);
        if (!selMarks.delete(key)) selMarks.add(key);
        return { ...prev, selMarks };
      }),

    setBoxSelect: (box: EditorState["boxSelect"]) => set((prev: EditorState) => ({ ...prev, boxSelect: box })),
  };
}
