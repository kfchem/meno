import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { EditorState, Molecule3D, Wire, WorkflowSet, WorkflowStep } from "../store/types";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { groupOf, groupSelection, smartSelection, whollySelected, type Group } from "./smartSelect";

// What a long press takes (docs/EDITOR-2D.md, *A long press*): each kind's group, worked out from a page made for it, and the one rule
// for the selection before it - all of the group selected already, kept; else the group alone.

const B = NOMINAL_BOND_LENGTH;

/** A page: a ring of three with a tail (atoms 0-3 by index), a lone atom far off, and whatever `make` puts down besides. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const ring = [st().addAtom(0, 0, "C"), st().addAtom(B, 0, "C"), st().addAtom(B / 2, B * 0.87, "C")];
  st().addBond(ring[0], ring[1], 1);
  st().addBond(ring[1], ring[2], 1);
  st().addBond(ring[2], ring[0], 1);
  const tail = st().addAtom(2 * B, 0, "O");
  st().addBond(ring[1], tail, 1);
  const lone = st().addAtom(40 * B, 40 * B, "N");
  const structure = [...ring, tail].sort((a, b) => a - b);
  const bonds = st()
    .model.bonds.map((b) => b.id)
    .sort((a, b) => a - b);
  return { st, ring, tail, lone, structure, bonds };
}

/** A group with only the kinds given, the rest empty. */
const only = (g: Partial<Group>): Group => ({
  atoms: [],
  bonds: [],
  molecules: [],
  pictures: [],
  texts: [],
  pdfs: [],
  captions: [],
  arrows: [],
  pluses: [],
  shapes: [],
  inks: [],
  slides: [],
  cycles: [],
  sets: [],
  steps: [],
  wires: [],
  conversations: [],
  pushes: [],
  ...g,
});

/** The selection, kind by kind, as sorted lists: what a test reads off. */
const read = (s: ReturnType<typeof groupSelection>) => ({
  atoms: [...s.sel.atoms].sort((a, b) => a - b),
  bonds: [...s.sel.bonds].sort((a, b) => a - b),
  molecules: [...s.sel3d],
  pictures: [...s.selPictures],
  captions: [...s.selCaptions].sort((a, b) => a - b),
  arrows: [...s.selArrows],
  pluses: [...s.selPluses],
  cycles: [...s.selCycles],
  sets: [...s.selFlow.sets],
  steps: [...s.selFlow.steps],
  wires: [...(s.selFlow.wires ?? [])].sort((a, b) => a - b),
  conversations: [...s.selConversations],
  pushes: [...s.selPushes],
  marks: [...s.selMarks],
  anchor: s.selAnchor,
});

describe("what a long press takes", () => {
  it("an atom: its whole structure, and nothing of another", () => {
    const { st, ring, structure, bonds } = page();
    expect(groupOf(st(), { kind: "atom", id: ring[2] })).toEqual(only({ atoms: structure, bonds }));
  });

  it("a bond: its whole structure", () => {
    const { st, structure, bonds } = page();
    expect(groupOf(st(), { kind: "bond", id: bonds[3] })).toEqual(only({ atoms: structure, bonds }));
  });

  it("a reaction arrow: it and the words over and under it - three things - never words of another arrow, nor free words", () => {
    const { st } = page();
    const arrow = st().addArrow(10 * B, 0);
    const other = st().addArrow(10 * B, 10 * B);
    const over = st().addCaption("over", 10 * B, B, arrow);
    const under = st().addCaption("under", 10 * B, -B, arrow);
    st().addCaption("theirs", 10 * B, 11 * B, other);
    st().addCaption("free", 20 * B, 0);
    expect(groupOf(st(), { kind: "arrow", id: arrow })).toEqual(only({ arrows: [arrow], captions: [over, under] }));
  });

  it("words over an arrow: the same three, from either of its words", () => {
    const { st } = page();
    const arrow = st().addArrow(10 * B, 0);
    const over = st().addCaption("over", 10 * B, B, arrow);
    const under = st().addCaption("under", 10 * B, -B, arrow);
    const three = only({ arrows: [arrow], captions: [over, under] });
    expect(groupOf(st(), { kind: "caption", id: over })).toEqual(three);
    expect(groupOf(st(), { kind: "caption", id: under })).toEqual(three);
  });

  it("a compound number: it and its structure; words of a molecule in 3D: they and the molecule", () => {
    const { st, tail, structure, bonds } = page();
    const number = st().addCaption("1", B, -2 * B, undefined, undefined, undefined, undefined, { of: { atom: tail } });
    expect(groupOf(st(), { kind: "caption", id: number })).toEqual(only({ atoms: structure, bonds, captions: [number] }));
    const solid = { id: 7, atoms: [], bonds: [], at: { x: 0, y: 0 } } as unknown as Molecule3D;
    const named = { id: 99, x: 0, y: -5 * B, text: "named", of: { molecule: 7 } };
    expect(groupOf({ ...st(), molecules3d: [solid], captions: [...st().captions, named] }, { kind: "caption", id: 99 })).toEqual(only({ molecules: [7], captions: [99] }));
  });

  it("free words and a plus: themselves alone", () => {
    const { st } = page();
    const free = st().addCaption("free", 20 * B, 0);
    const plus = st().addPlus(5 * B, 0);
    expect(groupOf(st(), { kind: "caption", id: free })).toEqual(only({ captions: [free] }));
    expect(groupOf(st(), { kind: "plus", id: plus })).toEqual(only({ pluses: [plus] }));
  });

  it("a catalytic cycle, or the words of its arrows: the cycle, the structure on its line and the words at its arrow's end", () => {
    const { st, lone } = page();
    const r = 4 * B;
    const cycle = st().addCycle({ x: 100 * B, y: 0, r, branches: [{ at: Math.PI / 2, way: "out" }] })!;
    // (a structure of two on its line, to the right; the ring and the lone atom far off it)
    const a = st().addAtom(100 * B + r, -B / 2, "C");
    const b = st().addAtom(100 * B + r, B / 2, "C");
    const ab = st().addBond(a, b, 1);
    const words = st().addCaption("CO", 100 * B, r + 2 * B, undefined, undefined, undefined, undefined, { branch: { cycle, at: Math.PI / 2, way: "out" } });
    const group = only({ cycles: [cycle], atoms: [a, b], bonds: [ab], captions: [words] });
    expect(groupOf(st(), { kind: "cycle", id: cycle })).toEqual(group);
    expect(groupOf(st(), { kind: "caption", id: words })).toEqual(group);
    expect(groupOf(st(), { kind: "cycle", id: cycle })!.atoms).not.toContain(lone);
  });

  it("a set: it and what lies in its frame - not what lies outside", () => {
    const { st, lone, structure, bonds } = page();
    const set = st().addSet({ x0: -2 * B, y0: -2 * B, x1: 4 * B, y1: 3 * B });
    const g = groupOf(st(), { kind: "set", id: set })!;
    expect(g).toEqual(only({ sets: [set], atoms: structure, bonds }));
    expect(g.atoms).not.toContain(lone);
  });

  it("a step: it and every step wired to it, however far along, with the wires between them - a set the chemist drew joining none", () => {
    const { st } = page();
    const step = (id: number) => ({ id, kind: "conformers", x: id * 20, y: 0 }) as WorkflowStep;
    const set = (id: number, made?: number) => ({ id, x0: id, y0: 0, x1: id + 1, y1: 1, ...(made != null ? { made: { step: made, exit: "out" } } : {}) }) as unknown as WorkflowSet;
    const wire = (id: number, from: number, to: number) => ({ id, from: { set: from }, to: { step: to, port: "in" } }) as Wire;
    // (drawn 10 feeds 1 and 4; 1's exit 11 feeds 2; 2's exit 12 feeds 3; 5 stands alone)
    const flow: Partial<EditorState> = {
      steps: [1, 2, 3, 4, 5].map(step),
      sets: [set(10), set(11, 1), set(12, 2), set(13, 4)],
      wires: [wire(1, 10, 1), wire(2, 11, 2), wire(3, 12, 3), wire(4, 10, 4)],
    };
    const on = { ...st(), ...flow };
    for (const id of [1, 2, 3]) expect(groupOf(on, { kind: "step", id })!.steps).toEqual([1, 2, 3]);
    // (the wires 11 -> 2 and 12 -> 3 join the chain; 10 -> 1 and 10 -> 4 come out of the set the chemist drew, which is not taken)
    for (const id of [1, 2, 3]) expect(groupOf(on, { kind: "step", id })!.wires).toEqual([2, 3]);
    expect(groupOf(on, { kind: "step", id: 4 })!).toMatchObject({ steps: [4], wires: [] });
    expect(groupOf(on, { kind: "step", id: 5 })!).toMatchObject({ steps: [5], wires: [] });
  });

  it("an electron-pushing arrow and a wire: themselves alone - they belong to what they join, not the other way round", () => {
    const { st, ring, tail } = page();
    const push = st().addPush({ atom: tail }, { atom: ring[0] }, false);
    const set = st().addSet({ x0: -60 * B, y0: -60 * B, x1: -40 * B, y1: -40 * B });
    const step = st().addStep("conformers", "sketchkit", -100 * B, 0);
    st().connect({ set }, step);
    const wire = st().wires[0].id;
    expect(groupOf(st(), { kind: "push", id: push })).toEqual(only({ pushes: [push] }));
    expect(groupOf(st(), { kind: "wire", id: wire })).toEqual(only({ wires: [wire] }));
    expect(groupOf(st(), { kind: "push", id: 999 })).toBeNull();
    expect(groupOf(st(), { kind: "wire", id: 999 })).toBeNull();
  });

  it("a conversation: it and what lies inside its frame, an arrow there with its words; not what lies outside, nor on its card", () => {
    const { st, lone } = page();
    // (a frame on empty canvas, far from the rest; then a structure, an arrow with its words, and words put inside it, left of its card)
    const conversation = st().addConversation({ x0: 200 * B, y0: 0, x1: 260 * B, y1: 30 * B })!;
    const f = st().conversations.find((c) => c.id === conversation)!;
    const at = (dx: number, dy: number) => ({ x: f.x0 + dx * B, y: f.y0 + dy * B });
    const a = st().addAtom(at(3, 5).x, at(3, 5).y, "C");
    const b = st().addAtom(at(4, 5).x, at(4, 5).y, "C");
    const ab = st().addBond(a, b, 1);
    const arrow = st().addArrow(at(10, 5).x, at(10, 5).y);
    const over = st().addCaption("over", at(10, 6).x, at(10, 6).y, arrow);
    const free = st().addCaption("inside", at(5, 12).x, at(5, 12).y);
    const outside = st().addCaption("outside", f.x0 - 10 * B, f.y0 + 5 * B);
    const orbital = st().putOrbital("p", { at: at(14, 12) })!;
    st().putOrbital("p", { at: { x: f.x0 - 10 * B, y: f.y0 + 9 * B } });
    const g = groupOf(st(), { kind: "conversation", id: conversation })!;
    expect(g).toEqual(only({ conversations: [conversation], atoms: [a, b], bonds: [ab], arrows: [arrow], captions: [over, free], pushes: [orbital] }));
    expect(g.captions).not.toContain(outside);
    expect(g.atoms).not.toContain(lone);
  });

  it("nothing, where the thing is not on the page", () => {
    const { st } = page();
    expect(groupOf(st(), { kind: "atom", id: 999 })).toBeNull();
    expect(groupOf(st(), { kind: "arrow", id: 999 })).toBeNull();
    expect(groupOf(st(), { kind: "step", id: 999 })).toBeNull();
    expect(smartSelection(st(), { kind: "caption", id: 999 })).toBeNull();
  });
});

describe("the selection a long press leaves", () => {
  it("nothing selected: the group alone; a Shift+click's path then starts from the atom held", () => {
    const { st, ring, structure, bonds } = page();
    expect(read(smartSelection(st(), { kind: "atom", id: ring[1] })!)).toEqual({ ...read(groupSelection(only({}), null)), atoms: structure, bonds, anchor: ring[1] });
  });

  it("the group and more selected: kept as it is - a molecule selected with a picture", () => {
    const { st, ring, structure, bonds } = page();
    const was = { ...st(), sel: { atoms: new Set(structure), bonds: new Set(bonds) }, selPictures: new Set([5]) };
    expect(smartSelection(was, { kind: "atom", id: ring[0] })).toBeNull();
  });

  it("only part of the group selected: the group alone, what else was selected let go", () => {
    const { st, ring, structure, bonds } = page();
    const was = { ...st(), sel: { atoms: new Set([ring[0]]), bonds: new Set<number>() }, selPictures: new Set([5]) };
    expect(read(smartSelection(was, { kind: "atom", id: ring[0] })!)).toEqual({ ...read(groupSelection(only({}), null)), atoms: structure, bonds, anchor: ring[0] });
  });

  it("an arrow selected alone: held, its words join it; with them already, kept", () => {
    const { st } = page();
    const arrow = st().addArrow(10 * B, 0);
    const over = st().addCaption("over", 10 * B, B, arrow);
    const under = st().addCaption("under", 10 * B, -B, arrow);
    const alone = { ...st(), selArrows: new Set([arrow]) };
    expect(read(smartSelection(alone, { kind: "arrow", id: arrow })!)).toMatchObject({ arrows: [arrow], captions: [over, under], atoms: [] });
    const both = { ...alone, selCaptions: new Set([over, under]) };
    expect(smartSelection(both, { kind: "arrow", id: arrow })).toBeNull();
  });

  it("an electron-pushing arrow, a mark and a wire selected are let go of by a hold on anything else, as the rest is", () => {
    const { st, ring, tail, structure, bonds } = page();
    const push = st().addPush({ atom: tail }, { atom: ring[0] }, false);
    const was = { ...st(), selPushes: new Set([push]), selMarks: new Set(["charge:1"]), selFlow: { sets: new Set<number>(), steps: new Set<number>(), wires: new Set([7]) } };
    expect(read(smartSelection(was, { kind: "atom", id: ring[0] })!)).toEqual({ ...read(groupSelection(only({}), null)), atoms: structure, bonds, anchor: ring[0] });
  });

  it("an electron-pushing arrow or a wire held: selected alone; selected already with more, kept", () => {
    const { st, ring, tail } = page();
    const push = st().addPush({ atom: tail }, { atom: ring[0] }, false);
    const set = st().addSet({ x0: -60 * B, y0: -60 * B, x1: -40 * B, y1: -40 * B });
    const step = st().addStep("conformers", "sketchkit", -100 * B, 0);
    st().connect({ set }, step);
    const wire = st().wires[0].id;
    const withAtom = { ...st(), sel: { atoms: new Set([ring[0]]), bonds: new Set<number>() } };
    expect(read(smartSelection(withAtom, { kind: "push", id: push })!)).toEqual({ ...read(groupSelection(only({}), null)), pushes: [push] });
    expect(read(smartSelection(withAtom, { kind: "wire", id: wire })!)).toEqual({ ...read(groupSelection(only({}), null)), wires: [wire] });
    expect(smartSelection({ ...withAtom, selPushes: new Set([push]) }, { kind: "push", id: push })).toBeNull();
    expect(smartSelection({ ...withAtom, selFlow: { sets: new Set<number>(), steps: new Set<number>(), wires: new Set([wire]) } }, { kind: "wire", id: wire })).toBeNull();
  });

  it("a chain of steps selected without its wires: held, the wires join it; with them, kept", () => {
    const { st } = page();
    const first = st().addStep("conformers", "sketchkit", 0, 0);
    const second = st().addStep("conformers", "sketchkit", 40 * B, 0);
    const made = st().sets.find((b) => b.made?.step === first)!.id;
    st().connect({ set: made }, second);
    const wire = st().wires.find((w) => w.to.step === second)!.id;
    const steps = { ...st(), selFlow: { sets: new Set<number>(), steps: new Set([first, second]), wires: new Set<number>() } };
    const g = read(smartSelection(steps, { kind: "step", id: first })!);
    expect(g).toMatchObject({ steps: [first, second].sort((a, b) => a - b), wires: [wire] });
    const all = { ...steps, selFlow: { sets: new Set(g.sets), steps: new Set(g.steps), wires: new Set([wire]) } };
    expect(smartSelection(all, { kind: "step", id: second })).toBeNull();
  });

  it("a structure carried by a move is not selected: its compound number held takes it in", () => {
    const { st, tail, structure, bonds } = page();
    const number = st().addCaption("1", B, -2 * B, undefined, undefined, undefined, undefined, { of: { atom: tail } });
    const words = { ...st(), selCaptions: new Set([number]) };
    expect(read(smartSelection(words, { kind: "caption", id: number })!)).toMatchObject({ atoms: structure, bonds, captions: [number], anchor: tail });
  });

  it("wholly selected means every member selected itself", () => {
    const { st, structure, bonds } = page();
    const g = only({ atoms: structure, bonds });
    expect(whollySelected({ ...st(), sel: { atoms: new Set(structure), bonds: new Set(bonds) } }, g)).toBe(true);
    // (its atoms without its bonds: a bond selects only itself, and its atoms only themselves)
    expect(whollySelected({ ...st(), sel: { atoms: new Set(structure), bonds: new Set<number>() } }, g)).toBe(false);
    expect(whollySelected({ ...st(), sel: { atoms: new Set<number>(), bonds: new Set(bonds) } }, g)).toBe(false);
  });
});
