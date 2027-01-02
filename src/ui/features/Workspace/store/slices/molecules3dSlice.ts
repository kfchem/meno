import { lookedAt } from "../lookedAt";
import { appearedNow } from "../../utils/appear";
import type { StoreApi } from "zustand";
import { ASK_COPIES } from "../../workflow/copies";
import { setsOnPage } from "../../workflow/onPage";
import type { DocumentStore } from "../../../../../lib/doc";
import { gestureStep, type EditMeta } from "../../../../../lib/doc/document";
import * as ops from "../../document";
import type { WorkspaceDocument } from "../../document";
import type { ChainsChange } from "../../../../../lib/chem/biopolymer";
import type { EditorState, Growing3D, Grown3D, Look3D, Model, Molecule3D, Rising3D, Turn3D } from "../types";
import { chosenPath, isForming, lookOf, reachOf, solidOf, bondsAt, reachOverFrames, withGrowth, withLooks } from "../../utils/molecule3d";
import { editedCopy, isResult, movingAtoms, placesOf, stereoAfter, withValue } from "../../utils/edit3d";
import { withoutParts } from "../../utils/partOf3d";
import { kindOf } from "../../utils/measure3d";
import { style3dOf } from "../../style3dOf";
import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { noteTurns } from "../turnJournal";
import { noteFrames } from "../frameJournal";
import { keepBack, nextFrame, sayKeptBack } from "../keptBack";
import { moveDropped, moveFrame, settledAfter } from "../moveSettled";
import { firstTurn, frameUntold } from "../../utils/firstTurn";
import { lowestFrame } from "../../utils/barsAbove";
import { inDocument } from "../../utils/shownAs";
import { signatureOf } from "../../utils/drawnLink";
import { rowsOfList } from "../../utils/motions";
import { gridPlaces, middleOf, shownOf, stackMembers, stacksKeptWhole } from "../../utils/stacks";
import { fitResultSets } from "../../workflow/setsLaid";
import { heldAt, heldViewId, shownIn } from "../../workflow/heldView";
import { CHIP } from "../../workflow/look";
import { conversationRooms, freePlace, offCycles, pageBoxes } from "../../utils/freePlace";
import { styleOf } from "../../../../../lib/chem/style";
import { whileMoving } from "../../chem/crossings";
import { joinable, joined, notOneCompound } from "../../utils/asConformers";
import { asSuperposed, besideFirst, laidWith, wholesOf } from "../../utils/superposition3d";
import { NOT_WORKED_OUT, notLaidWords } from "../../utils/superposedSaid";
import { superposedOff } from "../../utils/superposeOff";
import type { Superposition } from "../../../../../lib/chem/superpose";
import { askerFor } from "../../workflow/configurationsAsker";
import { putInPlace } from "../../presenting/slideSteps";
import type { Asker } from "../../workflow/configurations";

type SetState = StoreApi<EditorState>["setState"];
type GetState = StoreApi<EditorState>["getState"];

/** The most atoms a measurement takes: four, for a torsion angle; and the most bonds, three. */
const MOST_CHOSEN = 4;

/** How long after a 3D structure is made what its search goes on to bring joins that step, where nothing came between, in ms: past the time a search takes at most (chem/conformerRounds `SEARCH_BUDGET_MS`), and its waiting. */
const GROWN_JOINS_MS = 60 * 60_000;

/** A molecule's frame `f`, as its places: its own geometry first, then its frames. */
const placesAt = (m: Pick<Molecule3D, "atoms" | "frames">, f: number): number[] =>
  f === 0 ? m.atoms.flatMap((a) => [a.x, a.y, a.z]) : [...(m.frames?.[f - 1] ?? [])];

/** How far, as an RMSD over its atoms in A, a conformer kept may be from where it was and still be it: the app's one rule for the same conformer (docs/WORKSPACE.md, 0.01 A). A conformer kept never moves (chem/growing); this only takes up the places' rounding. */
const SAME_RMSD = 0.01;

/** Which of `grown`'s frames is nearest `xyz`, atom by atom - the conformer shown, where it is still among them - and whether it is that very one: no further from it than `SAME_RMSD`. */
function nearestFrame(grown: Grown3D, xyz: readonly number[]): { frame: number; same: boolean } {
  const n = 1 + (grown.frames?.length ?? 0);
  let best = 0;
  let least = Infinity;
  for (let f = 0; f < n; f++) {
    const p = placesAt(grown, f);
    if (p.length !== xyz.length) continue;
    let d = 0;
    for (let i = 0; i < p.length && d < least; i++) d += (p[i] - xyz[i]) ** 2;
    if (d < least) [best, least] = [f, d];
  }
  return { frame: best, same: least <= (xyz.length / 3) * SAME_RMSD ** 2 };
}

/** `r` without `id`'s: the same object where it has none. */
function without<T>(r: Readonly<Record<number, T>>, id: number): Readonly<Record<number, T>> {
  if (!(id in r)) return r;
  const out = { ...r };
  delete out[id];
  return out;
}
const MOST_BONDS = 3;

/** Molecules made in 3D together rise one after another, this far apart. */
const RISE_STAGGER_MS = 120;

/** How many steps have been kept with turns of their own: each its own. */
let kept = 0;

/**
 * Molecules in 3D on the page: where they stand, how they look and what is
 * measured on them are the document's, and are undone; how they are turned,
 * which frame they show, which is under the pointer and what is selected of
 * them - whole, or their atoms and bonds - are the view's - save that a turn of several as one body,
 * which moves them, a turn by the selection's handle and molecules made
 * (or made again) are undone with their turns (../turnJournal).
 */
export function createMolecules3dSlice(doc: DocumentStore<WorkspaceDocument>, set: SetState, get: GetState) {
  /**
   * A result is never edited: the edit is a copy of it, `copy`, beside it - out of any set it would fall in - turned as it is; one
   * step, `label`. The copy's id.
   */
  const copyBeside = (m: Molecule3D, copy: Omit<Molecule3D, "id">, label: string, meta?: EditMeta): number => {
    const style = style3dOf(get());
    const reach = (k: Molecule3D) => reachOf(k, solidOf(k, style), lookOf(k));
    const own = reach({ ...copy, id: 0 });
    const y = m.at.y;
    let left = m.at.x + reach(m) + NOMINAL_BOND_LENGTH + own;
    // (a set drawn nowhere lies nowhere: workflow/held)
    // (nor in a conversation's frame, but one the result itself lies in)
    const rooms = conversationRooms(get(), m.at).sort((a, b) => a.x0 - b.x0);
    for (const b of [...setsOnPage(doc.getState(), doc.getState().sets ?? []), ...rooms]) if (left >= b.x0 && left <= b.x1 && y >= b.y0 && y <= b.y1) left = b.x1 + NOMINAL_BOND_LENGTH + own;
    const newId = doc.getState().nextMolecule3dId ?? 1;
    doc.edit(label, (d) => ops.addMolecule3d(d, { ...copy, at: { x: left, y } }), meta);
    const turn = get().turns3d[m.id];
    set((prev) => ({ ...prev, ...(turn ? { turns3d: { ...prev.turns3d, [newId]: turn } } : {}), copied3d: { from: m.id, copy: newId, at: performance.now() } }));
    return newId;
  };
  return {
    setHovered3d: (h: { id: number } | null) =>
      set((prev) => (prev.hovered3d?.id === h?.id ? prev : { ...prev, hovered3d: h })),
    setHoveredAtom3d: (id: number, atom: number | null) =>
      set((prev) => {
        const was = prev.hoveredAtom3d;
        // (one molecule's atom left as another's is come to: that one's stays)
        if (atom == null) return was?.id === id ? { ...prev, hoveredAtom3d: null } : prev;
        return was?.id === id && was.atom === atom ? prev : { ...prev, hoveredAtom3d: { id, atom } };
      }),
    setPressed3d: (p: { id: number; atom: number | null; bond: number | null } | null) =>
      set((prev) => (prev.pressed3d?.id === p?.id && prev.pressed3d?.atom === p?.atom && prev.pressed3d?.bond === p?.bond ? prev : { ...prev, pressed3d: p })),
    setHoveredMeasure3d: (h: { id: number; measure: number } | null) =>
      set((prev) =>
        prev.hoveredMeasure3d?.id === h?.id && prev.hoveredMeasure3d?.measure === h?.measure
          ? prev
          : { ...prev, hoveredMeasure3d: h },
      ),
    setTurn3d: (id: number, turn: Turn3D) =>
      set((prev) => ({ ...prev, turns3d: { ...prev.turns3d, [id]: turn } })),
    riseMolecules3d: (given: ({ m: Omit<Molecule3D, "id">; turn: Turn3D } & Omit<Rising3D, "start">)[], replacing: number[] = [], key?: string) => {
      if (!given.length) return [];
      // (made again, the chip under it hidden: under what is made in its place, too)
      const replaced = (doc.getState().molecules3d ?? []).filter((m) => replacing.includes(m.id));
      const made = replaced.length && replaced.every((m) => m.chipHidden) ? given.map((g) => ({ ...g, m: { ...g.m, chipHidden: true as const } })) : given;
      const first = doc.getState().nextMolecule3dId ?? 1;
      const label = made.length > 1 ? `make ${made.length} 3D structures` : replacing.length ? "make 3D structure again" : "make 3D structure";
      const ids = made.map((_, i) => first + i);
      // (an undo puts back how the one made again was turned; a redo, how
      // the ones made were)
      const before = doc.getState();
      const was = get().turns3d;
      const turnsBefore: Record<number, Turn3D | undefined> = Object.fromEntries(replacing.map((id) => [id, was[id]]));
      const turnsAfter: Record<number, Turn3D> = Object.fromEntries(made.map(({ turn }, i) => [ids[i], turn]));
      // (made with a key, what their search goes on to bring joins this step, where nothing came between: settleGrown3d)
      // (a slide's steps on the one made again: on those made in its place, each stereoisomer of it)
      const inPlace = () => [{ was: replacing.map((id) => ({ thing: "molecule" as const, id })), now: ids.map((id) => ({ thing: "molecule" as const, id })) }];
      const again = (d: WorkspaceDocument) => putInPlace(made.reduce((x, { m }) => ops.addMolecule3d(x, m), ops.removeMolecules3d(d, replacing)), inPlace);
      doc.edit(label, (d) => (replacing.length ? again(d) : made.reduce((x, { m }) => ops.addMolecule3d(x, m), d)), key ? { coalesceKey: key, coalesceWithinMs: GROWN_JOINS_MS } : undefined);
      // (several - a structure's stereoisomers - come out one after another)
      const start = performance.now();
      set((prev) => ({
        ...prev,
        turns3d: { ...prev.turns3d, ...turnsAfter },
        rising3d: {
          ...prev.rising3d,
          ...Object.fromEntries(made.map(({ from, flat }, i) => [ids[i], { from, start: start + i * RISE_STAGGER_MS, flat }])),
        },
      }));
      const after = doc.getState();
      if (after !== before) noteTurns(doc, `made-${++kept}`, before, after, turnsBefore, turnsAfter);
      return ids;
    },
    openList3d: (id: number, list: string) =>
      set((prev) =>
        prev.lists3d[id]?.list === list ? prev : { ...prev, lists3d: { ...prev.lists3d, [id]: { list, row: null, pointed: null } } },
      ),
    chooseRow3d: (id: number, row: number | null) =>
      set((prev) => {
        const l = prev.lists3d[id];
        // (another row's surface drawn at its own value, not the last one's)
        if (!l || l.row === row) return prev;
        const { iso: _, ...rest } = l;
        return { ...prev, lists3d: { ...prev.lists3d, [id]: { ...rest, row } } };
      }),
    setIso3d: (id: number, iso: number) =>
      set((prev) => {
        const l = prev.lists3d[id];
        return !l || l.iso === iso ? prev : { ...prev, lists3d: { ...prev.lists3d, [id]: { ...l, iso } } };
      }),
    pointRow3d: (id: number, row: number | null) =>
      set((prev) => {
        const l = prev.lists3d[id];
        return !l || l.pointed === row ? prev : { ...prev, lists3d: { ...prev.lists3d, [id]: { ...l, pointed: row } } };
      }),
    closeList3d: (id: number) =>
      set((prev) => {
        if (!(id in prev.lists3d)) return prev;
        const { [id]: _, ...rest } = prev.lists3d;
        return { ...prev, lists3d: rest };
      }),
    setOverlay3d: (id: number, on: boolean) =>
      set((prev) => {
        if (!!prev.overlay3d[id] === on) return prev;
        const { [id]: _, ...rest } = prev.overlay3d;
        return { ...prev, overlay3d: on ? { ...rest, [id]: true as const } : rest };
      }),
    setOverlayByShare3d: (id: number, on: boolean) =>
      set((prev) => {
        if (!!prev.overlayByShare3d[id] === on) return prev;
        const { [id]: _, ...rest } = prev.overlayByShare3d;
        return { ...prev, overlayByShare3d: on ? { ...rest, [id]: true as const } : rest };
      }),
    drawFormula3d: (id: number, model: Model, link: (number | null)[]) => {
      const start = doc.getState().nextId;
      // (come into view, as every structure put down does - marked first, in the same render: utils/appear)
      set((prev) => ({ ...prev, appeared: appearedNow(prev.appeared, start, model.atoms.length, performance.now()) }));
      doc.edit("draw as formula", (d) => {
        const { doc: drawn, to } = ops.modelAppended(d, model);
        const drawnFrom = link.map((a) => (a == null ? null : (to.atoms.get(a) ?? null)));
        // (a drawing whose atoms are not known to be the molecule's, `lib/chem/tiedAtoms`: put down beside it, what the molecule is tied to left)
        if (!drawnFrom.some((a) => a != null)) return drawn;
        return ops.linkMolecule3d(drawn, id, drawnFrom, signatureOf(drawn.model, drawnFrom.filter((a): a is number => a != null)));
      });
    },
    risen3d: (id: number) =>
      set((prev) => {
        if (!(id in prev.rising3d)) return prev;
        const { [id]: _, ...rest } = prev.rising3d;
        return { ...prev, rising3d: rest };
      }),
    // (back to how it was first seen, by the one rule it was first seen by (utils/firstTurn): along its principal axes in the
    //  frame it is first shown at - HCN side-on, a path at its end - but one tied to a drawing as the drawing lies, unturned)
    resetTurn3d: (id: number) =>
      set((prev) => {
        const m = prev.molecules3d.find((x) => x.id === id);
        const first = m ? firstTurn(m) : undefined;
        if (first) return { ...prev, turns3d: { ...prev.turns3d, [id]: first } };
        if (!(id in prev.turns3d)) return prev;
        const { [id]: _was, ...turns3d } = prev.turns3d;
        return { ...prev, turns3d };
      }),
    // (a conformer picked - by a step through them, the keys, a workflow or a step - ends following the lowest, and says that the chemist
    //  has seen what the chip's dot told: it goes; docs/WORKSPACE.md, *As its search goes on*)
    setFrame3d: (id: number, frame: number) =>
      set((prev) => {
        const lowerFound3d = without(prev.lowerFound3d, id);
        const following3d = without(prev.following3d, id);
        if (prev.frames3d[id] === frame && lowerFound3d === prev.lowerFound3d && following3d === prev.following3d) return prev;
        return { ...prev, lowerFound3d, following3d, frames3d: prev.frames3d[id] === frame ? prev.frames3d : { ...prev.frames3d, [id]: frame } };
      }),
    // (the chip's dot pressed: the lowest shown - eased, as a step to it is - the dot gone, and the lowest followed again)
    followLowest3d: (id: number) =>
      set((prev) => {
        if (!prev.molecules3d.some((m) => m.id === id)) return prev;
        const frames3d = (prev.frames3d[id] ?? 0) === 0 ? prev.frames3d : { ...prev.frames3d, [id]: 0 };
        const following3d = prev.following3d[id] ? prev.following3d : { ...prev.following3d, [id]: true as const };
        return { ...prev, frames3d, following3d, lowerFound3d: without(prev.lowerFound3d, id) };
      }),
    // (a molecule let go that follows the lowest, and a lower one came while it was in hand: shown now)
    setInHand3d: (ids: readonly number[]) =>
      set((prev) => {
        if (ids.length === prev.inHand3d.length && ids.every((x, k) => prev.inHand3d[k] === x)) return prev;
        let frames3d = prev.frames3d;
        for (const id of prev.inHand3d)
          if (!ids.includes(id) && prev.following3d[id] && (frames3d[id] ?? 0) !== 0) frames3d = { ...frames3d, [id]: 0 };
        return { ...prev, inHand3d: [...ids], frames3d };
      }),
    showInStack: (stack: number, id: number) =>
      set((prev) => {
        const was = shownOf(prev.molecules3d, stack, prev.stacksShown);
        if (was === id || !stackMembers(prev.molecules3d, stack).some((m) => m.id === id)) return prev;
        // (turned as the one it showed was, so that each is seen against the last as it was)
        const turn = was != null ? prev.turns3d[was] : undefined;
        const turns3d = { ...prev.turns3d };
        if (turn) turns3d[id] = turn;
        else delete turns3d[id];
        // (selected, the one shown now is, in place of the one out of sight - or with it, where both are, as the whole of a stack pasted is)
        const selected = was != null && prev.sel3d.has(was) && !prev.sel3d.has(id) ? stacksKeptWhole(prev, new Set([...prev.sel3d].filter((x) => x !== was).concat(id))) : {};
        return { ...prev, stacksShown: { ...prev.stacksShown, [stack]: id }, turns3d, ...selected };
      }),
    showHeld: (setId: number, index: number) =>
      set((prev) => {
        const b = prev.sets.find((x) => x.id === setId);
        if (!b?.collection || !Number.isInteger(index) || index < 0 || index >= b.collection.length) return prev;
        const was = shownIn(b, prev.heldShown);
        if (index === was) return prev;
        // (turned as the one it showed was, so that each is seen against the last as it was)
        const turn = prev.turns3d[heldViewId(setId, was)];
        const turns3d = { ...prev.turns3d };
        if (turn) turns3d[heldViewId(setId, index)] = turn;
        else delete turns3d[heldViewId(setId, index)];
        return { ...prev, heldShown: { ...prev.heldShown, [setId]: index }, turns3d };
      }),
    spreadStack: (stack: number) => {
      const members = stackMembers(get().molecules3d, stack);
      if (members.length < 2 || members[0].stack?.spread) return;
      const style = style3dOf(get());
      const places = gridPlaces(members[0].at, members.map((m) => reachOf(m, solidOf(m, style), lookOf(m))));
      doc.edit("lay out as a grid", (d) => ops.spreadStack(d, stack, new Map(members.map((m, i) => [m.id, places[i]]))));
    },
    gatherStack: (stack: number, shown: number) => {
      const members = stackMembers(get().molecules3d, stack);
      if (members.length < 2 || !members[0].stack?.spread) return;
      doc.edit("gather into a stack", (d) => ops.gatherStack(d, stack, middleOf(members.map((m) => m.at))));
      get().showInStack(stack, shown);
    },
    selectMolecules3d: (ids: Iterable<number>, add = false, round = false) =>
      set((prev) => {
        const taken = new Set(ids);
        const sel3d = new Set([...(add ? prev.sel3d : []), ...taken]);
        // (a stack a box is round is taken whole, by the one it shows; and stays so as others are added: utils/stacks `stacksTaken`)
        const whole = add || round ? stacksKeptWhole(prev, sel3d, round ? taken : undefined) : { sel3d };
        // (alone: the drawing's selection goes, as a click on one part lets the others go; with others or alone, the atoms
        //  and bonds selected in 3D go - one selection: ../oneSelection)
        return add
          ? { ...prev, ...whole }
          : { ...prev, ...whole, sel: { atoms: new Set(), bonds: new Set() }, selAnchor: null, chosen3d: null, selFlow: { sets: new Set(), steps: new Set() } };
      }),
    toggleMolecule3dSel: (id: number) =>
      set((prev) => {
        const sel3d = new Set(prev.sel3d);
        if (sel3d.has(id)) sel3d.delete(id);
        else sel3d.add(id);
        return { ...prev, ...stacksKeptWhole(prev, sel3d) };
      }),
    chooseAtom3d: (id: number, atom: number) =>
      set((prev) => ({ ...prev, chosen3d: chosenWith(prev.chosen3d, id, "atoms", atom, MOST_CHOSEN) })),
    chooseAtoms3d: (id: number, atoms: Iterable<number>) =>
      set((prev) => {
        const m = prev.molecules3d.find((x) => x.id === id);
        const of = m ? [...new Set(atoms)].filter((i) => i >= 0 && i < m.atoms.length) : [];
        return of.length ? { ...prev, chosen3d: { id, atoms: of, bonds: [] } } : prev;
      }),
    chooseBond3d: (id: number, bond: number) =>
      set((prev) => ({ ...prev, chosen3d: chosenWith(prev.chosen3d, id, "bonds", bond, MOST_BONDS) })),
    turnMolecules3d: (
      moves: { id: number; at: { x: number; y: number; z?: number }; turn: Turn3D }[],
      gesture: string,
      drawing?: { id: number; x: number; y: number }[],
      marks?: ops.MarkPlaces,
    ) => {
      const before = doc.getState();
      const was = get().turns3d;
      const turnsBefore: Record<number, Turn3D | undefined> = {};
      for (const m of moves) turnsBefore[m.id] = was[m.id];
      const places = moves.map(({ id, at }) => ({ id, at }));
      // (one step however long the hand pauses in it: the turns go with the
      // whole step, and with nothing less)
      const meta = { ...gestureStep(gesture), evenIfAlike: true as const };
      // (a drawing that cannot go there - a group a label holds could not say what it said - stays, and all turned with it)
      let refused = false;
      if (drawing?.length) moveFrame(doc, gesture);
      nextFrame(doc);
      const turned = (d: WorkspaceDocument) => {
        const to = ops.movedWith(d, drawing ?? [], { ...marks, molecules3d: places });
        refused = to === d && keepBack(doc, gesture, d, drawing ?? []);
        return to;
      };
      if (drawing?.length || marks) whileMoving(() => doc.edit("turn selection", turned, meta));
      else doc.edit("turn molecules", (d) => ops.moveMolecules3d(d, places), meta);
      if (refused) return;
      const turnsAfter: Record<number, Turn3D> = {};
      for (const m of moves) turnsAfter[m.id] = m.turn;
      set((prev) => ({ ...prev, turns3d: { ...prev.turns3d, ...turnsAfter } }));
      const after = doc.getState();
      if (after !== before) noteTurns(doc, gesture, before, after, turnsBefore, turnsAfter);
    },
    settleTurn3d: (gesture: string, atoms: Iterable<number>) => {
      sayKeptBack(doc, gesture);
      const moved = new Set(atoms);
      if (!moved.size) return;
      const settled = settledAfter(doc, gesture, moved);
      const before = doc.getState();
      if (settled(before.model) === before.model) return;
      doc.edit("turn selection", (d) => ({ ...d, model: settled(d.model) }), gestureStep(gesture));
      // (the same step still, its end the drawing settled: an undo of it puts the molecules' turns back too)
      noteTurns(doc, gesture, before, doc.getState(), {}, {});
    },
    dropTurnMolecules3d: (gesture: string, turnsBefore: Record<number, Turn3D | undefined>) => {
      moveDropped(doc);
      if (!doc.drop(gesture)) return;
      set((prev) => {
        const turns3d = { ...prev.turns3d };
        for (const [id, turn] of Object.entries(turnsBefore)) {
          if (turn) turns3d[Number(id)] = turn;
          else delete turns3d[Number(id)];
        }
        return { ...prev, turns3d };
      });
    },
    keepTurns3d: (turnsBefore: Record<number, Turn3D | undefined>, turnsAfter: Record<number, Turn3D>) => {
      const before = doc.getState();
      // (where they stand is as it was: a step of the document's all the
      // same, for the turns to go with)
      doc.edit(Object.keys(turnsAfter).length > 1 ? "turn molecules" : "turn molecule", (d) => ({ ...d }));
      const after = doc.getState();
      if (after !== before) noteTurns(doc, `kept-${++kept}`, before, after, turnsBefore, turnsAfter);
    },
    keepFrames3d: (framesBefore: Record<number, number | undefined>, framesAfter: Record<number, number>) => {
      const before = doc.getState();
      // (what is in the page is as it was: a step of the document's all the same, for the frames to go with - as a turn's)
      doc.edit(Object.keys(framesAfter).length > 1 ? "show frames" : "show frame", (d) => ({ ...d }));
      noteFrames(doc, before, doc.getState(), framesBefore, framesAfter);
    },
    moveMolecule3d: (id: number, at: { x: number; y: number }, gesture?: string) => {
      doc.edit("move molecule", (d) => ops.moveMolecule3d(d, id, at), gesture ? gestureStep(gesture) : undefined);
    },
    moveMolecules3d: (moves: { id: number; at: { x: number; y: number; z?: number } }[], gesture?: string) => {
      doc.edit(
        moves.length > 1 ? "move molecules" : "move molecule",
        (d) => ops.moveMolecules3d(d, moves),
        gesture ? gestureStep(gesture) : undefined,
      );
    },
    removeMolecule3d: (id: number) => {
      doc.edit("delete molecule", (d) => ops.removeMolecule3d(d, id));
    },
    removeParts3d: (id: number, gone: { atoms: readonly number[]; bonds?: readonly number[] }) => {
      const st = get();
      const m = st.molecules3d.find((x) => x.id === id);
      if (!m || !(gone.atoms.length || gone.bonds?.length)) return;
      const [turn, frame, style] = [st.turns3d[id], st.frames3d[id] ?? 0, style3dOf(st)];
      const ribbons = (look: "primary" | "secondary") => style[look].biopolymers === "ribbons";
      const label = gone.atoms.length ? "delete atoms" : "delete bond";
      if (!isResult(m)) {
        doc.edit(label, (d) => {
          const was = d.molecules3d?.find((x) => x.id === id);
          const left = was && withoutParts(was, gone, ribbons, turn);
          return left ? ops.changeMolecule3d(d, id, () => ({ ...left, id })) : ops.removeMolecule3d(d, id);
        });
        return;
      }
      const left = withoutParts(m, gone, ribbons, turn, frame);
      if (left) copyBeside(m, left, label);
      else doc.edit("delete molecule", (d) => ops.removeMolecule3d(d, id));
      set((prev) => (prev.chosen3d?.id === id ? { ...prev, chosen3d: null } : prev));
    },
    setLook3d: (ids: number[], look: Look3D) => {
      // (a result set they no longer fit in that look laid out again, its frame widened: the same step to undo)
      const style = style3dOf(get());
      const { turns3d } = get();
      doc.edit(look === "secondary" ? "use secondary style" : "use primary style", (d) =>
        // (on a page looked at, the frames given stay as wide as they are)
        lookedAt(doc) ? ops.setLook3d(d, ids, look) : fitResultSets(ops.setLook3d(d, ids, look), (m, turn) => reachOverFrames({ ...m, id: 0 }, style, turn), (id) => turns3d[id], new Set(ids)),
      );
    },
    setMagnified: (atoms: number[], molecules: number[], k: number, gesture?: string) => {
      const style = style3dOf(get());
      const { turns3d } = get();
      doc.edit(
        "change magnification",
        (d) => {
          const both = ops.setMagnified3d(ops.setMagnified2d(d, atoms, k), molecules, k);
          return molecules.length ? fitResultSets(both, (m, turn) => reachOverFrames({ ...m, id: 0 }, style, turn), (id) => turns3d[id], new Set(molecules)) : both;
        },
        gesture ? { coalesceKey: `magnify:${gesture}` } : undefined,
      );
    },
    setChipHidden3d: (ids: readonly number[], hidden: boolean) => {
      doc.edit(hidden ? "hide chip" : "show chip", (d) => ops.setChipHidden3d(d, ids, hidden));
    },
    setMagnified3d: (ids: number[], k: number, gesture?: string) => {
      // (a result set they no longer fit as large laid out again, its frame widened: the same step to undo)
      const style = style3dOf(get());
      const { turns3d } = get();
      doc.edit(
        "change magnification",
        (d) => fitResultSets(ops.setMagnified3d(d, ids, k), (m, turn) => reachOverFrames({ ...m, id: 0 }, style, turn), (id) => turns3d[id], new Set(ids)),
        gesture ? { coalesceKey: `magnify:${gesture}` } : undefined,
      );
    },
    setChainsDrawn: (ids: number[], change: ChainsChange, gesture?: string) => {
      // (a result set they no longer fit laid out again, its frame widened: the same step to undo)
      const style = style3dOf(get());
      const { turns3d } = get();
      // (a chain's colour changes nothing of the room taken)
      if ("colour" in change) {
        doc.edit("colour ribbon", (d) => ops.setChainsDrawn(d, ids, change, (look) => style[look].biopolymers === "ribbons"), gesture ? gestureStep(`ribbon:${gesture}`) : undefined);
        return;
      }
      const on = "ribbon" in change ? change.ribbon : change.atoms !== false && change.atoms !== "hidden";
      const what = "ribbon" in change ? "ribbon" : change.atoms === "near" ? "atoms near what is bound" : "atoms";
      doc.edit(`${on ? "show" : "hide"} ${what}`, (d) =>
        fitResultSets(
          ops.setChainsDrawn(d, ids, change, (look) => style[look].biopolymers === "ribbons"),
          (m, turn) => reachOverFrames({ ...m, id: 0 }, style, turn),
          (id) => turns3d[id],
          new Set(ids),
        ),
      );
    },
    learnMolecule3d: (id: number, change: (m: Molecule3D) => Molecule3D) => {
      doc.amend((d) => ops.changeMolecule3d(d, id, change), { learnt: true });
    },
    changeMolecule3d: (label: string, id: number, change: (m: Molecule3D) => Molecule3D) => {
      doc.edit(label, (d) => ops.changeMolecule3d(d, id, change));
    },
    setFramesConformers: (id: number, on: boolean) => {
      const before = doc.getState();
      const shownBefore = get().frames3d[id];
      doc.edit(on ? "treat frames as conformers" : "treat frames as separate", (d) =>
        ops.changeMolecule3d(d, id, (m) => {
          if (on) return { ...m, conformerSet: true, ...ASK_COPIES };
          const { conformerSet: _set, mayHoldCopies: _copies, symmetryNumbers: _symmetry, ...rest } = m;
          return rest;
        }),
      );
      // (a conformer set shows its lowest - where every frame has an energy - until one is picked)
      const m = on ? get().molecules3d.find((x) => x.id === id) : undefined;
      const lowest = m ? lowestFrame(m) : null;
      if (lowest != null) get().setFrame3d(id, lowest);
      // (the frame it showed goes with the mark: undone, it shows that frame again; redone, its lowest - ../frameJournal)
      noteFrames(doc, before, doc.getState(), { [id]: shownBefore }, { [id]: get().frames3d[id] });
    },
    joinAsConformers: async (ids: readonly number[], asker?: Asker) => {
      const all = get().molecules3d.filter((m) => ids.includes(m.id));
      if (!joinable(all)) return null;
      // (judged as *As conformers* judges, its stereoisomers asked first as that step asks them - workflow/meno `asConformers`)
      const why = await notOneCompound(all, asker ?? askerFor());
      if (why) return why;
      // (what was selected may have changed while it was asked: joined only as they still are)
      const ms = get().molecules3d.filter((m) => ids.includes(m.id));
      if (!joinable(ms)) return null;
      const made = joined(ms);
      if ("why" in made) return made.why;
      const before = doc.getState();
      const shownBefore = Object.fromEntries(ms.map((x) => [x.id, get().frames3d[x.id]]));
      doc.edit("join as conformers", (d) => ops.joinMolecules3d(d, ids, () => made.set));
      const m = get().molecules3d.find((x) => x.id === ms[0].id);
      get().selectMolecules3d([ms[0].id]);
      const lowest = m ? lowestFrame(m) : null;
      get().setFrame3d(ms[0].id, lowest ?? 0);
      // (undone, each molecule shows again the frame it showed; redone, the joined one its lowest - ../frameJournal)
      noteFrames(doc, before, doc.getState(), shownBefore, { [ms[0].id]: get().frames3d[ms[0].id] });
      return made.said;
    },
    superpose3d: async (stays: number, ids: readonly number[]) => {
      const asked = get();
      const one = asked.molecules3d.find((m) => m.id === stays);
      const others = asked.molecules3d.filter((m) => m.id !== stays && ids.includes(m.id));
      if (!one || !others.length) return null;
      const all = [one, ...others];
      const as = (m: Molecule3D) => asSuperposed(m, asked.frames3d[m.id]);
      const answers = await superposedOff({ moves: others.map(as), stays: as(one) }).catch(() => null);
      if (!answers) return NOT_WORKED_OUT;
      // (what was asked of may have changed while it was worked out - an atom deleted, another frame shown: then nothing is done)
      const now = get();
      const still = (m: Molecule3D) => {
        const x = now.molecules3d.find((y) => y.id === m.id);
        return x?.atoms === m.atoms && x.bonds === m.bonds && x.frames === m.frames && now.frames3d[m.id] === asked.frames3d[m.id];
      };
      if (!all.every(still)) return null;
      const laid = new Map(answers.flatMap((a, i): [number, Superposition][] => ("none" in a ? [] : [[others[i].id, a]])));
      const left = answers.flatMap((a, i) => ("none" in a ? [{ title: others[i].title, none: a.none }] : []));
      if (laid.size) {
        const before = doc.getState();
        const turnsOf = (st: EditorState) => Object.fromEntries(wholesOf(st.molecules3d, all.map((m) => m.id)).map((id) => [id, st.turns3d[id]]));
        const turnsBefore = turnsOf(now);
        doc.edit("superpose", (d) => ops.superposeMolecules3d(d, stays, laid, now.frames3d, now.turns3d[stays]));
        // (undone, each is turned again as it was: ../turnJournal)
        noteTurns(doc, `superposed-${++kept}`, before, doc.getState(), turnsBefore, turnsOf(get()));
      }
      return notLaidWords(left, others.length);
    },
    separate3d: (id: number) => {
      const st = get();
      const laid = laidWith(st.molecules3d, st.molecules3d.find((m) => m.id === id));
      if (laid.length < 2) return;
      const style = style3dOf(st);
      const reaches = laid.map((m) => reachOf(m, solidOf(m, style), lookOf(m)));
      // (clear of all else on the page, and of each other: in the free place nearest, as a file opened goes)
      const ids = new Set(laid.map((m) => m.id));
      const taken = pageBoxes(offCycles({ ...st, molecules3d: st.molecules3d.filter((m) => !ids.has(m.id)) }, laid[0].at), styleOf(st.docStyle));
      const round = (i: number, at: { x: number; y: number }) => ({ x0: at.x - reaches[i], y0: at.y - reaches[i] - CHIP, x1: at.x + reaches[i], y1: at.y + reaches[i] });
      taken.push(round(0, laid[0].at), ...conversationRooms(st, laid[0].at));
      const places = besideFirst(laid, reaches, NOMINAL_BOND_LENGTH, (i, wanted) => {
        const at = freePlace(taken, round(i, { x: 0, y: 0 }), wanted, NOMINAL_BOND_LENGTH, NOMINAL_BOND_LENGTH / 2);
        taken.push(round(i, at));
        return at;
      });
      const before = doc.getState();
      const turns = Object.fromEntries(laid.map((m) => [m.id, st.turns3d[m.id]]));
      doc.edit("separate", (d) => ops.separateSuperposed(d, laid[0].superposed!.id, places));
      noteTurns(doc, `separated-${++kept}`, before, doc.getState(), turns, turns);
    },
    tellApart3d: (id: number, pale: boolean) => {
      const m = get().molecules3d.find((x) => x.id === id);
      if (m?.superposed && !!m.superposed.pale !== pale) doc.edit(pale ? "tell apart by paleness" : "tell apart by colour", (d) => ops.tellSuperposedApart(d, m.superposed!.id, pale));
    },
    switchTalkLook3d: (id: number) =>
      set((prev) => {
        const kept = doc.getState().molecules3d ?? [];
        const m = kept.find((x) => x.id === id);
        if (!m) return prev;
        const shown = prev.talkLooks[id] ?? lookOf(m);
        const talkLooks = { ...prev.talkLooks };
        const other = shown === "primary" ? "secondary" : "primary";
        if (other === lookOf(m)) delete talkLooks[id];
        else talkLooks[id] = other;
        return { ...prev, talkLooks, molecules3d: withGrowth(withLooks(kept, talkLooks), prev.growing3d) };
      }),
    endTalkLooks: () =>
      set((prev) => (Object.keys(prev.talkLooks).length ? { ...prev, talkLooks: {}, molecules3d: withGrowth(doc.getState().molecules3d ?? [], prev.growing3d) } : prev)),
    startGrowing3d: (id: number, grown: Grown3D, key: string) =>
      set((prev) => {
        const kept = doc.getState().molecules3d ?? [];
        const there = kept.find((m) => m.id === id);
        if (!there) return prev;
        const growing: Record<number, Growing3D> = { ...prev.growing3d, [id]: { grown, key, base: { atoms: there.atoms, frames: there.frames } } };
        // (a search begun afresh: what an earlier one found is not this one's news; it follows the lowest found - where the lowest it
        //  has is the one shown, so that nothing moves till a lower one comes)
        const following3d = (prev.frames3d[id] ?? 0) === 0 ? { ...prev.following3d, [id]: true as const } : without(prev.following3d, id);
        return { ...prev, growing3d: growing, following3d, lowerFound3d: without(prev.lowerFound3d, id), molecules3d: withGrowth(withLooks(kept, prev.talkLooks), growing) };
      }),
    grow3d: (id: number, grown: Grown3D | null) =>
      set((prev) => {
        const kept = doc.getState().molecules3d ?? [];
        const going = prev.growing3d[id];
        // (its search ended - its molecule gone, made again, edited: nothing to grow, never begun again; a change of its frames
        //  alone lets it go as the document changes, store `growingHeld`)
        const there = kept.find((m) => m.id === id);
        if (!going || there?.atoms !== going.base.atoms) return prev;
        const growing: Record<number, Growing3D> = { ...prev.growing3d };
        if (grown) growing[id] = { ...going, grown };
        else delete growing[id];
        // (the conformer shown kept shown: the one nearest it among those it has now - a lower one found puts the rest after it;
        //  where it is no longer among them - a lower one took the energy window past it - the lowest shown)
        const was = prev.molecules3d.find((m) => m.id === id);
        const shown = prev.frames3d[id] ?? 0;
        const near = grown && was ? nearestFrame(grown, placesAt(was, shown)) : null;
        const lowest = grown && was ? (shown === 0 ? near! : nearestFrame(grown, placesAt(was, 0))) : null;
        const lower = !!lowest && !(lowest.same && lowest.frame === 0);
        // (following the lowest - no conformer picked - a lower one found is shown, by the view's eased step between conformers; while
        //  the molecule is in the chemist's hand, at its release: `setInHand3d`)
        const following = !!prev.following3d[id];
        const step = following && lower && !prev.inHand3d.includes(id);
        const now = !near ? shown : step || !near.same ? 0 : near.frame;
        const frames3d = now === shown ? prev.frames3d : { ...prev.frames3d, [id]: now };
        // (a conformer picked: its chip's dot says where a lower one than the lowest it had is found - the lowest it had no longer first -
        //  or that the one shown left the window and the lowest is shown, till a conformer is picked or the dot pressed: docs/WORKSPACE.md,
        //  *As its search goes on*; following, nothing is said - the chemist sees it)
        const found = following ? undefined : near && !near.same ? "window" : lower ? "lower" : prev.lowerFound3d[id];
        const lowerFound3d = !found ? without(prev.lowerFound3d, id) : prev.lowerFound3d[id] === found ? prev.lowerFound3d : { ...prev.lowerFound3d, [id]: found };
        return { ...prev, growing3d: growing, frames3d, lowerFound3d, molecules3d: withGrowth(withLooks(kept, prev.talkLooks), growing) };
      }),
    settleGrown3d: (id: number) => {
      const g = get().growing3d[id];
      // (none going on: ended already - written, or its molecule gone or edited since it began, which lets it go as the document
      //  changes (store `growingHeld`): the edit kept, nothing written over it)
      if (!g) return;
      // (written once, as its search ends: one step with its making where nothing came between, else one of its own)
      // (the step keeps the name it was made with - how many were made at once)
      doc.edit(
        (doc.gestureOnTop() === g.key && doc.history().undoLabel) || "make 3D structure",
        (d) =>
          ops.changeMolecule3d(d, id, (m) => {
            const { frames: _frames, symmetryNumbers: _symmetry, ...rest } = m;
            return { ...rest, ...g.grown };
          }),
        { coalesceKey: g.key, coalesceWithinMs: GROWN_JOINS_MS },
      );
      set((prev) => {
        if (!prev.growing3d[id]) return prev;
        const growing: Record<number, Growing3D> = { ...prev.growing3d };
        delete growing[id];
        return { ...prev, growing3d: growing, molecules3d: withGrowth(withLooks(doc.getState().molecules3d ?? [], prev.talkLooks), growing) };
      });
    },
    switchLook3d: (id: number) => {
      const { molecules3d, sel3d } = get();
      const m = molecules3d.find((x) => x.id === id);
      if (!m) return;
      // (selected with others, they all go over with it: to its other look)
      const ids = sel3d.has(id) ? molecules3d.filter((x) => sel3d.has(x.id)).map((x) => x.id) : [id];
      get().setLook3d(ids, (m.look ?? "primary") === "primary" ? "secondary" : "primary");
    },
    measureChosen3d: () => {
      const { chosen3d: chosen, molecules3d } = get();
      const m = chosen && molecules3d.find((x) => x.id === chosen.id);
      const atoms = m && chosenPath(m, chosen);
      if (!chosen || !atoms) return;
      get().measure3d(chosen.id, atoms);
      set((prev) => ({ ...prev, chosen3d: null }));
    },
    formingChosen3d: () => {
      const { chosen3d: chosen, molecules3d } = get();
      const m = chosen && molecules3d.find((x) => x.id === chosen.id);
      const atoms = m && chosenPath(m, chosen);
      if (!chosen || !m || atoms?.length !== 2) return;
      get().setForming3d(m.id, [atoms[0], atoms[1]], !isForming(m, atoms[0], atoms[1]));
      set((prev) => ({ ...prev, chosen3d: null }));
    },
    setForming3d: (id: number, atoms: readonly [number, number], on: boolean) => {
      doc.edit(on ? "forming bond" : "remove forming bond", (d) => ops.setForming3d(d, id, atoms, on));
    },
    measure3d: (id: number, atoms: readonly number[], ordered = false) => {
      const m = doc.getState().molecules3d?.find((x) => x.id === id);
      if (!m || atoms.length < 2 || atoms.length > 4) return null;
      // (measured already, either way along: that one - put in this order, where asked)
      const same = (xs: readonly number[]) => xs.join() === atoms.join() || xs.join() === [...atoms].reverse().join();
      const had = (m.measures ?? []).find((x) => same(x.atoms));
      if (had && !ordered) return null;
      const label = ["", "", "measure distance", "measure angle", "measure torsion angle"][atoms.length];
      doc.edit(label, (d) => (had ? ops.orderMeasure3d(d, id, had.id, [...atoms]) : ops.addMeasure3d(d, id, [...atoms])));
      return doc.getState().molecules3d?.find((x) => x.id === id)?.measures?.find((x) => same(x.atoms))?.id ?? null;
    },
    editMeasure3d: (x: { id: number; measure: number } | null) =>
      set((prev) => (prev.measureEdit3d?.id === x?.id && prev.measureEdit3d?.measure === x?.measure ? prev : { ...prev, measureEdit3d: x })),
    setMeasure3d: (id: number, measure: number, value: number, gesture?: string): number | null => {
      const st = get();
      const m = st.molecules3d.find((x) => x.id === id);
      const x = m?.measures?.find((k) => k.id === measure);
      if (!m || !x) return null;
      // (in the frame shown, with the bonds that frame has)
      const frame = Math.min(Math.max(0, Math.round(st.frames3d[id] ?? 0)), m.frames?.length ?? 0);
      const bonds = bondsAt(m, frame);
      const moving = movingAtoms({ ...m, bonds }, x.atoms);
      if (!moving) return null;
      const before = placesOf(m, frame);
      const after = withValue(before, x.atoms, value, moving);
      const stereo = stereoAfter({ ...m, bonds }, before, after);
      const kind = kindOf(x.atoms);
      const label = `set ${kind === "torsion" ? "torsion angle" : kind}`;
      const meta = gesture ? gestureStep(gesture) : undefined;
      if (!isResult(m)) {
        doc.edit(label, (d) => ops.setPlaces3d(d, id, frame, after, stereo), meta);
        return id;
      }
      return copyBeside(m, editedCopy(m, frame, after, stereo, { x: 0, y: 0 }), label, meta);
    },
    setChosen3d: () => {
      const { chosen3d: chosen, molecules3d } = get();
      const m = chosen && molecules3d.find((x) => x.id === chosen.id);
      const atoms = m && chosenPath(m, chosen);
      if (!chosen || !m || !atoms) return;
      // (measured already, either way along: that one, put in the order chosen - the side moved is the last atom's)
      const x = get().measure3d(m.id, atoms, true);
      set((prev) => ({ ...prev, chosen3d: null, measureEdit3d: x != null ? { id: m.id, measure: x } : null }));
    },
    removeMeasure3d: (id: number, measure: number) => {
      doc.edit("delete measurement", (d) => ops.removeMeasure3d(d, id, measure));
    },
  };
}

/**
 * What is selected in a molecule in 3D with an atom or a bond (`kind`, by
 * index) clicked too: or let go, if it was; one in another molecule, or one
 * more than `most` of its kind, starts afresh - as any does on a selection
 * larger than clicks make, a residue's or a chain's.
 */
function chosenWith(
  was: EditorState["chosen3d"],
  id: number,
  kind: "atoms" | "bonds",
  index: number,
  most: number,
): EditorState["chosen3d"] {
  const here = was?.id === id ? was : { id, atoms: [], bonds: [] };
  const list = here[kind];
  const next = list.length > most ? null : list.includes(index) ? list.filter((i) => i !== index) : list.length >= most ? null : [...list, index];
  const chosen = next ? { ...here, [kind]: next } : { id, atoms: [], bonds: [], [kind]: [index] };
  return chosen.atoms.length || chosen.bonds.length ? chosen : null;
}

/**
 * How each molecule in 3D the document let go of was turned, and the frame
 * it showed - by the molecule itself, as the document held it: an undo or a
 * redo that brings that very molecule back brings it back as it was seen,
 * not as its file has it. (Changed in any way, a molecule is another; one
 * new is seen as its file has it.)
 */
const seenAsLetGo = new WeakMap<Molecule3D, { turn?: Turn3D; frame?: number; overlay?: true; byShare?: true }>();

/** Whether the atoms and bonds selected in a molecule are still the ones they were, by their places in it: an entry's waters taken off, an undo that brings atoms back, or a redo that takes them, puts others there. */
function chosenStill(c: NonNullable<EditorState["chosen3d"]>, was: Molecule3D | undefined, now: Molecule3D | undefined): boolean {
  if (!now) return false;
  const residue = (m: Molecule3D, i: number) => {
    const r = m.biopolymer?.residues[m.biopolymer.residueOf[i]];
    return r ? `${r.name} ${r.chain} ${r.seq} ${r.iCode} ${m.biopolymer!.names[i]}` : "";
  };
  const atom = (i: number) => i < now.atoms.length && (!was || was.atoms === now.atoms || (was.atoms[i]?.el === now.atoms[i].el && residue(was, i) === residue(now, i)));
  return c.atoms.every(atom) && c.bonds.every((b) => b < now.bonds.length && (!was || was.bonds === now.bonds || (atom(now.bonds[b].a1) && atom(now.bonds[b].a2) && was.bonds[b]?.a1 === now.bonds[b].a1 && was.bonds[b].a2 === now.bonds[b].a2)));
}

/**
 * The view's hold on molecules in 3D, kept to those the document still has:
 * an undo, a deletion or a file opened afresh takes the others away - their
 * turn, their frame, their place in the selection, their atoms and bonds
 * selected and the hover. One brought back as it was let go is turned, and shows the
 * frame, as it did; the view of one a large result set holds (workflow/heldView) keeps its own while the set holds that molecule
 * there; a conformer set new on the page - whatever put it there - shows its lowest (utils/firstTurn `frameUntold`).
 */
export function heldOf(prev: EditorState, molecules: Molecule3D[], sets: EditorState["sets"] = prev.sets): Partial<EditorState> {
  const by = new Map(molecules.map((m) => [m.id, m]));
  const viewStays = (id: number) => {
    const held = heldAt(prev.sets, id);
    return held != null && held === heldAt(sets, id);
  };
  const keep = <T,>(r: Record<number, T>) => {
    const out: Record<number, T> = {};
    let same = true;
    for (const k of Object.keys(r)) {
      if (by.has(Number(k)) || viewStays(Number(k))) out[Number(k)] = r[Number(k)];
      else same = false;
    }
    return same ? r : out;
  };
  let turns3d = keep(prev.turns3d);
  let frames3d = keep(prev.frames3d);
  const lowerFound3d = keep(prev.lowerFound3d);
  const following3d = keep(prev.following3d);
  // (a molecule shown overlaid, undone away, is not: another made next took
  // its id and came up overlaid, unasked - but it is again, redone)
  let overlay3d = keep(prev.overlay3d);
  let overlayByShare3d = keep(prev.overlayByShare3d);
  const had = new Set(prev.molecules3d.map((m) => m.id));
  for (const m of prev.molecules3d) if (!by.has(m.id)) seenAsLetGo.set(inDocument(m), { turn: prev.turns3d[m.id], frame: prev.frames3d[m.id], overlay: prev.overlay3d[m.id], byShare: prev.overlayByShare3d[m.id] });
  for (const m of molecules) {
    const seen = had.has(m.id) ? undefined : seenAsLetGo.get(inDocument(m));
    if (seen?.turn) turns3d = { ...turns3d, [m.id]: seen.turn };
    const frame = had.has(m.id) ? undefined : seen ? seen.frame : frameUntold(m) || undefined;
    if (frame != null) frames3d = { ...frames3d, [m.id]: frame };
    if (seen?.overlay) overlay3d = { ...overlay3d, [m.id]: true };
    if (seen?.byShare) overlayByShare3d = { ...overlayByShare3d, [m.id]: true };
  }
  const sel3d = [...prev.sel3d].every((id) => by.has(id)) ? prev.sel3d : new Set([...prev.sel3d].filter((id) => by.has(id)));
  const c = prev.chosen3d;
  const chosenStays = !c || chosenStill(c, prev.molecules3d.find((m) => m.id === c.id), by.get(c.id));
  const hm = prev.hoveredMeasure3d;
  const measureStays = !hm || (by.get(hm.id)?.measures ?? []).some((x) => x.id === hm.measure);
  const em = prev.measureEdit3d;
  const editStays = !em || (by.get(em.id)?.measures ?? []).some((x) => x.id === em.measure);
  // (a list open for a molecule that has it still, the rows chosen and pointed at among its rows)
  const open = Object.entries(prev.lists3d).filter(([id, l]) => {
    const m = by.get(Number(id));
    const rows = m ? rowsOfList(m, l.list) : 0;
    return rows > 0 && (l.row == null || l.row < rows) && (l.pointed == null || l.pointed < rows);
  });
  const lists3d = open.length === Object.keys(prev.lists3d).length ? prev.lists3d : Object.fromEntries(open);
  // (a stack shows one it still has: utils/stacks)
  const shownStays = (id: number) => !!by.get(id)?.stack;
  const stacksShown = Object.values(prev.stacksShown).every(shownStays)
    ? prev.stacksShown
    : Object.fromEntries(Object.entries(prev.stacksShown).filter(([, id]) => shownStays(id)));
  return {
    stacksShown,
    hoveredMeasure3d: measureStays ? hm : null,
    measureEdit3d: editStays ? em : null,
    lists3d,
    turns3d,
    frames3d,
    lowerFound3d,
    following3d,
    overlay3d,
    overlayByShare3d,
    ...(sel3d === prev.sel3d ? {} : stacksKeptWhole(prev, sel3d)),
    chosen3d: chosenStays ? c : null,
    hovered3d: prev.hovered3d && !by.has(prev.hovered3d.id) ? null : prev.hovered3d,
  };
}
