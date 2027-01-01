import { newmansIn } from "../../projections/newman";
import { sayOfWorkspace } from "../../../../notices";
import type { ShowBox } from "../../utils/viewShow";
import type { DocumentStore } from "../../../../../lib/doc";
import { gestureStep } from "../../../../../lib/doc/document";
import { marksAll } from "../../../../../lib/chem/captions";
import * as ops from "../../document";
import type { WorkspaceDocument } from "../../document";
import { notePut } from "../putSeen";
import { EditorState, type Atom, type Model } from "../types";
import type { LeftOut } from "../../utils/readNotes";
import { StoreApi } from "zustand";
import { styleOf, type StyleChoice } from "../../../../../lib/chem/style";
import { style3dIn, type Workspace3D } from "../../../../../lib/chem/workspaceStyle3d";
import { useAppSettings } from "../../../../../lib/settings/appSettings";
import { fitResultSets } from "../../workflow/setsLaid";
import { reachOverFrames } from "../../utils/molecule3d";
import { isElementSymbol } from "../../../../../lib/roles/molblock";
import { keptAsWords, madeWords, shortLabel, wordsSaid } from "../../chem/keptAsWords";
import { typedOutward } from "../../chem/labelOutward";
import { labelKeptOver, labelReading, labelTextOf, readLabel } from "../../utils/labelTyping";
import { sayWords } from "../../utils/noticeWhile";
import { abbreviationOf, labelRefused } from "../../../../../lib/chem/abbreviations";
import { alkeneTyped } from "../../chem/eta";
import { undrawnHydrogens } from "../../../../../lib/layout/drawingOf";
import { hydrogensKept } from "../../../../../lib/chem/labelOnBonds";
import { rAtomTyped } from "../../../../../lib/chem/rNumbers";
import { ELEMENTS } from "../../../../../lib/chem/elements";
import { twoWays } from "../../../../../lib/chem/labelTurned";
import { residueBegins } from "../../../../../lib/chem/residueTable";
import { keptLabel } from "../../../../../lib/chem/smartLabel";
import { restyledDocument } from "../../restyle";
import { easeStyle } from "../../styleEase";
import { haworthLabelsStepped, haworthStemsClose } from "../../projections/haworthLabels";
import { editorLayoutOptions } from "../../layoutOptions";

type SetState = StoreApi<EditorState>["setState"];
type GetState = StoreApi<EditorState>["getState"];

/** How many label edits have begun: each its own number. */
let labelEdits = 0;

export function createUiSlice(
  doc: DocumentStore<WorkspaceDocument>,
  set: SetState,
  get: GetState,
) {
  // A slider's drag in the Drawing style card, by its key: the workspace as
  // the drag began, each tick converted from it - the starting style to the
  // current one, never tick upon tick, so no error builds up - and the
  // workspace the last tick left, to tell a drag gone on from one begun
  // after another edit (docs/WORKSPACE.md, *Drawing style*).
  let drag: { key: string; start: WorkspaceDocument; last: WorkspaceDocument } | null = null;
  return {
    setCover: (px: number) => {
      if (Math.abs(get().cover - px) > 0.25) set({ cover: px });
    },
    setShownMarks: (marks: EditorState["shownMarks"]) => {
      if (get().shownMarks !== marks) set({ shownMarks: marks });
    },
    markSavedAs: (path: string, written?: WorkspaceDocument, jobsSaved: EditorState["jobsSaved"] = new Map()) => {
      set((prev: EditorState) => ({ ...prev, savedPath: path, jobsSaved }));
      doc.markSaved(written);
    },
    writing: () => doc.getState(),
    markLeftOnOpen: (left: LeftOut | null) => set({ leftOnOpen: left ? { left, kept: false } : null }),
    markLeftKept: () => set((prev: EditorState) => (prev.leftOnOpen && !prev.leftOnOpen.kept ? { leftOnOpen: { ...prev.leftOnOpen, kept: true } } : {})),
    markOpenedOver: (name: string) =>
      set((prev: EditorState) => ({ ...prev, savedPath: null, openedName: name })),

    beginLabelEdit: (atomId: number, initial = "", how?: { select?: boolean; atoms?: readonly number[]; quiet?: boolean }) =>
      set((prev: EditorState) => {
        const base = prev.model.atoms.find((a) => a.id === atomId);
        // (an atom no longer drawn has no label to write)
        if (!base) return prev;
        // (the two atoms of a Newman pair are drawn at one place: neither has room for a label of its own, and both are carbon - said)
        if (newmansIn(prev.model).some((p) => p.front === atomId || p.back === atomId)) {
          sayOfWorkspace({ id: "newman-label", title: "Newman projection", text: "The two atoms of a Newman projection are drawn at one place and have no room for a label of their own: both are carbon." }, undefined, doc);
          return prev;
        }
        // (with its charge and mass number, as they are typed: N+, 13C - or the letter it is begun with, as typed)
        const val = initial.length ? initial : base ? labelTextOf(base) : "";
        return {
          ...prev,
          labelEdit: {
            active: true,
            atomId,
            value: val,
            opened: { at: typeof performance !== "undefined" ? performance.now() : Date.now(), value: val },
            n: ++labelEdits,
            grow: initial.length > 0 && !how?.select,
            selectAll: !!how?.select,
            // (opened by a click again on the atom: a corner's with no C, and kept as it was, nothing done - `commitLabelEdit`)
            ...(how?.quiet ? { quiet: true } : {}),
            // (on the selection's atoms: those of them still drawn, the one begun on among them)
            ...(how?.atoms && how.atoms.length > 1 ? { atoms: [...new Set([atomId, ...how.atoms])].filter((x) => prev.model.atoms.some((a) => a.id === x)) } : {}),
          },
        };
      }),

    setLabelEditValue: (value: string) =>
      set((prev: EditorState) => ({
        ...prev,
        labelEdit: { ...prev.labelEdit, value },
      })),

    /**
     * A label written on atoms `ids` - the first the one it is written on, the rest those a
     * label begun on a selection writes it on too - as one step, read as a label typed is read
     * (utils/labelTyping `readLabel`): an element with its H's, charge and mass number, a group,
     * an Rgroup, else words. `typed` is what was typed where it reads as something else;
     * `untouched`, a carbon opened from the menu and kept as it was. A residue's symbol straight after
     * the charge key on the same atoms is the symbol with its hyphen (`hyphenTyped`), one step with it.
     * True where it changed anything.
     */
    writeLabel: (on: readonly number[], text: string, how?: { typed?: string; untouched?: boolean }) => {
      const ids = [...on];
      const hyphened = hyphenTyped(doc, ids, text, how?.typed ?? text);
      const value = hyphened ?? text;
      const id = ids[0];
      const typed = how?.typed;
      const atom = get().model.atoms.find((a) => a.id === id);
      if (id == null || !value || !atom) return false;
      const read = readLabel(value, isElementSymbol);
      const named = read.kind === "element" && isElementSymbol(value) && abbreviationOf(value);
      // (a carbon typed - C alone, or with its H: how many were typed - written out: a bare C would say it has none, IUPAC
      // GR-2.1.1)
      const typedC = read.kind === "element" && read.el === "C" ? /^\d*C(H(\d*))?/.exec(value) : null;
      // (the H typed with an element, of a carbon or any other: NH2, OH)
      const typedH = read.kind === "element" && !named ? /^\d*[A-Z][a-z]?H(\d*)/.exec(value) : null;
      // (not the C a corner opens with from the menu, kept as it was with nothing typed: that carbon stays as it is drawn - one
      //  opened so is never one begun by a letter typed, `grow`)
      const untouched = !!how?.untouched;
      const written = !!typedC && (!untouched || !!atom.shown);
      // (what of a charge and a mass number was typed: none typed, a carbon written out over a carbon keeps its own)
      const signTyped = /[+\-−]/.test(value);
      const massTyped = /^\d/.test(value);
      const keepsCarbon = (at: Atom) => written && at.el === "C";
      // (an element with H the drawing would not give it - NaH, a PdH, an NH3 on an atom that has bonds -: its letters kept)
      const lettersKept = (d: Pick<WorkspaceDocument, "model">, i: number) => read.kind === "element" && hydrogensKept(value, d.model.bonds.some((b) => b.a === i || b.b === i));
      const chem = (d: WorkspaceDocument, at: Atom) =>
        lettersKept(d, at.id)
          ? { el: value }
          : named
          ? { el: value, abbrev: ops.groupHeldAt(d, at.id, value) }
          : read.kind === "charge"
          ? { ...at, charge: read.charge }
          : read.kind === "element"
            ? {
                el: read.el,
                // (a carbon written out over a carbon keeps its charge and its mass number, as it keeps an unpaired electron: CH over
                //  the 2-propyl cation's carbon is that cation's CH+ - another is given by typing it, CH2-, 13CH3)
                charge: keepsCarbon(at) && !signTyped ? at.charge : read.charge,
                isotope: keepsCarbon(at) && !massTyped ? at.isotope : read.isotope,
                // (an unpaired electron stays with its element)
                radical: read.el === at.el ? at.radical : undefined,
                // (a carbon typed - C, CH2, H2C, CH3 - written out with its hydrogens, not a bare vertex)
                ...(written ? { shown: true as const } : {}),
              }
            : // R1, R2: an Rgroup, drawn R¹ (IUPAC GR-9.1)
              rAtomTyped(read.el)
              ? { el: "R#", rgroups: rAtomTyped(read.el)! }
              : { el: typedOutward(d.model, at.id, read.el) };
      // (what was typed, where it is read as something else: to be had back from the atom's menu)
      // (and an NH3 or an OH2 with no bond yet, drawn as the atom it is: what a bond to a metal then keeps, document `addBond`)
      const as = typed != null && typed.normalize("NFKC").trim() !== value ? typed.normalize("NFKC").trim() : typedH && hydrogensKept(value, true) && !hydrogensKept(value, false) ? value : undefined;
      // (what each atom was, where it was an element or a group: its symbol or its label)
      const before = new Map(
        ids.flatMap((i) => {
          const a = get().model.atoms.find((x) => x.id === i);
          return a && keptAsWords(get().model, i) !== "nothing" ? [[i, a.el] as const] : [];
        }),
      );
      const beforeEdit = get().model;
      const changed = doc.edit(ids.length > 1 ? `change ${ids.length} atoms to ${value}` : value ? `change atom to ${value}` : "change atom", (d) => {
        const written = ids.reduce((acc, i) => {
          const at = acc.model.atoms.find((a) => a.id === i);
          // (the label it has already, an R atom's number in it that what is behind it says: that atom as it is, nothing written)
          return at && !labelKeptOver(at, value) ? ops.setAtomChemistry(acc, i, chem(acc, at), as) : acc;
        }, d);
        // (CH typed on a carbon of a C=C with two plain lines to a metal says that it is an alkene: chem/eta)
        const alkene = typedH ? alkeneTyped(written.model, ids, typedH[1] ? Number(typedH[1]) : 1) : null;
        const labelled = alkene?.size ? { ...written, model: { ...written.model, atoms: written.model.atoms.map((a) => (alkene.has(a.id) ? { ...a, valence: alkene.get(a.id)! } : a)) } } : written;
        // (the labels inside the Haworth ring an atom labelled belongs to, set clear of each other and of the ring's bonds, in the
        //  same step: projections/haworthLabels)
        const steps = haworthLabelsStepped(labelled.model, editorLayoutOptions(styleOf(labelled.style), { ownCuts: false }), new Set(ids));
        // (and each label's bond inside the ring stops close to it, so that its stem shows as the figures draw it)
        const close = haworthStemsClose(labelled.model);
        return steps.length || close.length ? ops.placeAtoms(labelled, steps, close) : labelled;
      }, hyphened ? { joinTop: true, onto: doc.getState() } : undefined);
      // (the step it joined was named for the charge)
      if (changed && hyphened) doc.named(`change atom to ${value}`, doc.getState());
      // (the H typed are not what its bonds give - CH2 on a carbon of three bonds, NH2 in a chain - said: it is drawn with its bonds'
      // own, the compound as drawn; a label never changes it)
      if (changed && typedH) {
        const typedCount = typedH[1] ? Number(typedH[1]) : 1;
        const el = read.kind === "element" ? read.el : "";
        const model = get().model;
        const off = ids.flatMap((i) => {
          const a = model.atoms.find((x) => x.id === i);
          // (its letters kept - NaH, NH3 on a carbon - it is words, or a ligand: ../../chem/keptAsWords)
          if (!a || a.el !== el) return [];
          const has = hydrogensDrawn(model, a);
          return has === typedCount ? [] : [{ has, drawn: labelTextOf({ ...a, el: `${el}${has === 0 ? "" : has === 1 ? "H" : `H${has}`}` }) || el }];
        });
        if (off.length) {
          const { has, drawn } = off[0];
          const left = HYDROGENS[has] ?? `${has} H`;
          sayOfWorkspace({
            id: "carbon-written-hydrogens",
            title: "Hydrogens as the bonds give them",
            text:
              el === "C"
                ? `${value} was typed on a carbon whose bonds leave it ${left}: it is drawn ${drawn}, as its bonds have it.`
                : `${value} was typed where the bonds leave ${NAMES.get(el) ?? el} ${left}: it is drawn ${drawn}, as its bonds have it.`,
          }, undefined, doc);
        }
      }
      // (letters that read as nothing - CH2CH2 - are kept as typed, as words: typed over an atom that was an element or a group, the
      // structure has lost it, and that is said, never left silent)
      // (a formula a reader refused - MoO2NO3, H2MnO4, CrO5 - kept as words, and said: not read as written, and how to have its
      // structure. What it would have been read as, and the rule, are the docs' (CTFILE), not the notice's)
      // (a label that is two compounds, each as usual - Ph2PO, (EtO)2PO -: read as neither, and both ways to write it said)
      const both = changed && read.kind === "text" ? twoWays(value) : null;
      if (both) {
        sayOfWorkspace({ id: "label-two-ways", title: "Kept as words", text: `${value} may be ${both[0]} or ${both[1]}. Type the one you mean; until then the label is words.` }, undefined, doc);
      } else if (changed && read.kind === "text" && labelRefused(value)) {
        sayOfWorkspace({ id: "label-refused", title: "Not read", text: `${value} is not read as written. Draw it to give it its structure; the label is kept as words.` }, undefined, doc);
      } else if (changed && !named) {
        // (or a compound's name or formula on an atom of a structure - MeOH, THF, NH3 on a carbon -, which it is no part of)
        const model = get().model;
        const words = ids.flatMap((i) => {
          const was = before.get(i);
          const as = was != null && (keptAsWords(model, i) ?? shortLabel(model, i));
          const at = model.atoms.find((x) => x.id === i)!;
          return as ? [{ atom: i, was, as, label: read.kind === "charge" ? labelTextOf(at) : value }] : [];
        })[0];
        if (words) {
          const { as, label } = words;
          const was = words.was === "C" ? "carbon" : words.was;
          const undo = read.kind === "charge" ? "Undo brings its charge back as it was." : `Undo brings the ${was} back.`;
          const text =
            as === "nothing" || as === "compound"
              ? `${label} is ${as === "compound" ? "a compound, not a group" : "not an element or a group Meno reads"}, so it is kept as words, and this atom is no longer ${was === "carbon" ? "a carbon" : was}. ${undo}`
              : `${wordsSaid(label, as)}${typeof as === "object" ? "" : ` ${undo}`}`;
          sayWords(doc, words.atom, as, text);
        }
        // (or a ligand's beside it, its metal another element now: NH3, PPh3 or CO on what was a palladium)
        const beside = words ? null : madeWords(beforeEdit, model);
        const was = before.get(id);
        if (beside && was != null) sayWords(doc, beside.atom, beside.as, `${wordsSaid(beside.label, beside.as)} Undo brings the ${was === "C" ? "carbon" : was} back.`);
      }
      return changed;
    },

    commitLabelEdit: (typed?: string, byEnter?: boolean) => {
      const { labelEdit } = get();
      if (!labelEdit.active || labelEdit.atomId == null) return;
      const id = labelEdit.atomId;
      // (full-width letters, from an input method, as the ordinary ones)
      const value = labelEdit.value.normalize("NFKC").trim();
      // An empty input keeps the current label.
      // An element with a charge, or a charge alone, sets the atom's
      // chemistry (labelTyping); a group named as an element is - Ac, Pr,
      // Ts, Fm, At - is the group (the maintainer, 2026-10-10), holding it;
      // anything else is a label as typed.
      const atom = get().model.atoms.find((a) => a.id === id);
      // (written on the atoms the edit was begun on, in the one step - those decided as it began, `atoms`, shown on each while it
      // was typed (utils/labelTyping `labelBegunOn`, the menu's *Edit label*); else on the one atom alone, whatever is selected)
      const ids = labelEdit.atoms && labelEdit.atoms.length > 1 ? [id, ...labelEdit.atoms.filter((x) => x !== id)] : [id];
      // (not the C a corner opens with from the menu, kept as it was with nothing typed: that carbon stays as it is drawn)
      const untouched = !!labelEdit.selectAll && value === labelEdit.opened?.value;
      // (opened by a click again and left as it was: nothing written - no step, a ring's drawing as it was - and nothing armed
      // for an Enter after it; what was typed, read as it was typed, where it is given)
      const unchanged = !!labelEdit.quiet && (typed ?? labelEdit.value).trim() === (labelEdit.opened?.value ?? "").trim();
      const changed = !unchanged && !!value && !!atom && get().writeLabel(ids, value, { typed, untouched });
      // (a CHOH or a CHPh in the middle of a chain, where its row would lie on the next bond: a branch, in a step of its own)
      const branch = changed ? get().drawBranchesOut(ids) : null;
      set((prev: EditorState) => ({
        ...prev,
        labelEdit: { active: false, atomId: null, value: "" },
        labelEnd: labelEdit.n != null ? { n: labelEdit.n, atomId: id, how: changed ? "kept" : "same" } : prev.labelEnd,
        // (written anew: drawn as written until the drawing's own label is)
        labelLeft: changed && labelEdit.n != null ? { atomId: id, n: labelEdit.n, text: value, ...(ids.length > 1 ? { atoms: ids } : {}) } : prev.labelLeft,
        // (kept by Enter - changed or as it was: a label typed over one that already said it, as a structure read from a
        // figure has its groups - an Enter straight after draws it out, or its branch's label; the drawing and its selection as they are now, to tell nothing came between)
        labelKept: byEnter && atom && !unchanged ? { atomId: branch ?? id, model: prev.model, sel: prev.sel } : null,
      }));
    },

    keyAfterLabel: (enter: boolean) => {
      const kept = get().labelKept;
      if (!kept) return false;
      set((prev: EditorState) => ({ ...prev, labelKept: null }));
      // (nothing in between: the drawing and what is selected the same; a label that cannot be drawn out stays as it is, nothing said)
      const st = get();
      if (enter && st.model === kept.model && st.sel === kept.sel && st.model.atoms.some((a) => a.id === kept.atomId)) st.expandAbbreviation(kept.atomId);
      return true;
    },

    forgetLabelKept: () => set((prev: EditorState) => (prev.labelKept ? { ...prev, labelKept: null } : prev)),

    labelAsTyped: (atomId: number) => {
      const atom = get().model.atoms.find((a) => a.id === atomId);
      if (!atom?.typed) return;
      const typed = atom.typed;
      doc.edit("keep label as typed", (d) => ops.setAtomChemistry(d, atomId, { el: typed }));
    },

    labelShown: () => set((prev: EditorState) => (prev.labelLeft ? { ...prev, labelLeft: null } : prev)),

    cancelLabelEdit: () =>
      set((prev: EditorState) => ({
        ...prev,
        labelEdit: { active: false, atomId: null, value: "" },
        labelEnd:
          prev.labelEdit.active && prev.labelEdit.n != null && prev.labelEdit.atomId != null
            ? { n: prev.labelEdit.n, atomId: prev.labelEdit.atomId, how: "cancelled" }
            : prev.labelEnd,
      })),

    setAromaticEnabled: (v: boolean) => {
      doc.edit("change aromatic circles", (d) => ops.setAromaticEnabled(d, v));
    },

    setDocumentStyle: (style: StyleChoice, coalesceKey?: string) => {
      // (once: the style set and the page converted with it, one step)
      if (!coalesceKey) {
        drag = null;
        doc.edit("change drawing style", (d) => restyledDocument(d, style));
        return;
      }
      // (a slider's tick: from the workspace as its drag began; a new drag,
      // or one after another edit, begins again from the workspace as it is)
      const now = doc.getState();
      if (!drag || drag.key !== coalesceKey || drag.last !== now) drag = { key: coalesceKey, start: now, last: now };
      const start = drag.start;
      doc.edit("change drawing style", () => restyledDocument(start, style), { coalesceKey });
      drag.last = doc.getState();
    },

    setDocumentStyle3d: (style3d: Workspace3D, coalesceKey?: string) => {
      // (its molecules go over to it, eased, as they are drawn: Workspace/style3d `useEasedStyle3D` - and a result
      // set they no longer fit in it laid out again, its frame widened: the same step to undo)
      const style = style3dIn(style3d, useAppSettings.getState().style3d);
      const { turns3d } = get();
      doc.edit(
        "change 3D style",
        (d) => fitResultSets(ops.setDocumentStyle3d(d, style3d), (m, turn) => reachOverFrames({ ...m, id: 0 }, style, turn), (id) => turns3d[id]),
        coalesceKey ? { coalesceKey } : undefined,
      );
    },

    adoptSettingsStyles: (drawing: StyleChoice | null, roles: Pick<Workspace3D, "primary" | "secondary"> | null) => {
      // (one step for both: the looks first, then the drawing's bond eased in the same step)
      drag = null;
      const step = gestureStep(`settings-styles:${performance.now()}`);
      if (roles) {
        const style3d = { ...doc.getState().style3d, ...roles };
        const style = style3dIn(style3d, useAppSettings.getState().style3d);
        const { turns3d } = get();
        doc.edit("change 3D style", (d) => fitResultSets(ops.setDocumentStyle3d(d, style3d), (m, turn) => reachOverFrames({ ...m, id: 0 }, style, turn), (id) => turns3d[id]), step);
      }
      if (drawing) easeStyle(doc, drawing, undefined, step);
    },

    easeDocumentStyle: (style: StyleChoice) => {
      // (a preset chosen: its bond eased in, one step - ./styleEase)
      drag = null;
      easeStyle(doc, style);
    },

    toggleAromatic: () => {
      doc.edit("change aromatic circles", (d) =>
        ops.setAromaticEnabled(d, !d.aromaticEnabled),
      );
    },

    colourParts: (parts: { atoms: Iterable<number>; bonds: Iterable<number>; pushes?: Iterable<number> }, which: "color" | "highlight", color: string | null, gesture?: string) => {
      doc.edit(which === "color" ? "colour" : "highlight", (d) => ops.colourParts(d, parts, which, color), gesture ? gestureStep(`colour:${which}:${gesture}`) : undefined);
    },

    // (one colour given to all a selection holds - atoms and bonds, electron
    // arrows, words, reaction arrows, writing by hand, catalytic cycles - as one step; the
    // system's chooser dragged through colours, one step for all of it)
    colourTogether: (
      what: { atoms?: Iterable<number>; bonds?: Iterable<number>; pushes?: Iterable<number>; words?: readonly number[]; arrows?: readonly number[]; inks?: readonly number[]; cycles?: readonly number[] },
      color: string | null,
      gesture?: string,
    ) => {
      doc.edit(
        "colour",
        (d) => {
          let n = ops.colourParts(d, { atoms: what.atoms ?? [], bonds: what.bonds ?? [], pushes: what.pushes ?? [] }, "color", color);
          if (what.words?.length) n = ops.markCaptions(n, what.words, (c) => marksAll(c.text, c.marks, { color }));
          if (what.arrows?.length) n = ops.setArrowForm(n, what.arrows, { color });
          if (what.inks?.length) n = ops.colourInks(n, what.inks, color);
          for (const id of what.cycles ?? []) n = ops.updateCycle(n, id, { color });
          return n;
        },
        gesture ? gestureStep(`colour:color:${gesture}`) : undefined,
      );
    },

    fillRings: (keys: readonly string[], color: string | null, gesture?: string) => {
      doc.edit("fill ring", (d) => ops.fillRings(d, keys, color), gesture ? gestureStep(`fill:${gesture}`) : undefined);
    },

    setRingEnabled: (key: string, v: boolean) => {
      doc.edit("change aromatic circle", (d) => ops.setRingEnabled(d, key, v));
    },

    toggleRing: (key: string) => {
      doc.edit("change aromatic circle", (d) =>
        ops.ringToggled(d, key),
      );
    },

    requestFit: (byHand = false) =>
      set((prev: EditorState) => ({ ...prev, fitNonce: prev.fitNonce + 1, fitKept: prev.fitNonce + 1, ...(byHand ? { fitByHand: prev.fitNonce + 1 } : {}) })),
    fitAsOpened: (at: { x: number; y: number } | null = null) => set((prev: EditorState) => ({ ...prev, fitNonce: prev.fitNonce + 1, openedFit: { n: prev.fitNonce + 1, at } })),
    keepFit: () => set((prev: EditorState) => ({ ...prev, fitKept: prev.fitNonce })),
    viewWithStep: () => {
      const before = doc.peek("undo");
      if (before) notePut(doc, before, get());
    },

    requestShow: (box: ShowBox, larger?: true) =>
      set((prev: EditorState) => ({ ...prev, showRequest: { box, n: (prev.showRequest?.n ?? 0) + 1, ...(larger ? { larger } : {}) } })),
    requestPan: (dx: number, dy: number) => set((prev: EditorState) => ({ ...prev, panRequest: { dx, dy, n: (prev.panRequest?.n ?? 0) + 1 } })),
    requestPanBack: () => set((prev: EditorState) => ({ ...prev, panRequest: { dx: 0, dy: 0, back: true, n: (prev.panRequest?.n ?? 0) + 1 } })),

    beginAutoFitSuspend: () =>
      set((prev: EditorState) => ({ ...prev, autoFitSuspended: true })),

    endAutoFitSuspend: () =>
      set((prev: EditorState) => ({ ...prev, autoFitSuspended: false })),

    suppressDoubleClick: (ms = 120) =>
      set((prev: EditorState) => ({
        ...prev,
        suppressDblClickUntil: Math.max(
          prev.suppressDblClickUntil,
          (typeof performance !== "undefined"
            ? performance.now()
            : Date.now()) + ms,
        ),
      })),
  };
}

/**
 * -Cys, typed over atoms `ids`: "-" there is the charge key, and then come the letters. Where the step just made is that key on these very
 * atoms and `text` is a residue's symbol, which may be bonded on either side, the hyphen was the symbol's - `-Cys` - and no charge; so it
 * was where a symbol and another hyphen begin what was `typed`: -Phe-OMe, and -Phe-Xyz, which reads as nothing and stays as it was typed.
 * Null for any other text, which leaves the charge as it is read today.
 */
function hyphenTyped(doc: DocumentStore<WorkspaceDocument>, ids: readonly number[], text: string, typed: string): string | null {
  const all = `-${typed.normalize("NFKC").trim()}`;
  const whole = residueBegins(all) ? (useAppSettings.getState().labels.smart ? keptLabel(all, labelReading) : all) : null;
  const said = twoWays(text)?.[0] === `-${text}` ? `-${text}` : whole;
  if (!said || doc.history().undoLabel !== "change charge") return null;
  const was = new Map(doc.peek("undo")?.model.atoms.map((a) => [a.id, a.charge ?? 0]));
  const lowered = doc.getState().model.atoms.filter((a) => (a.charge ?? 0) !== was.get(a.id));
  return lowered.length === ids.length && lowered.every((a) => ids.includes(a.id) && (a.charge ?? 0) === (was.get(a.id) ?? 0) - 1) ? said : null;
}

/** A count of H in words, as the notices say it. */
const HYDROGENS = ["no H", "one H", "two H", "three H", "four H"];

const NAMES = new Map(ELEMENTS.map((e) => [e.symbol, e.name]));

/** How many H an atom of `model` carries, as its bonds leave it (lib/layout/drawingOf). */
function hydrogensDrawn(model: Pick<Model, "atoms" | "bonds">, a: Atom): number {
  return undrawnHydrogens(model).get(a.id) ?? 0;
}
