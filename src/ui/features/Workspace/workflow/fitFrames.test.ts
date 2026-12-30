import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { gestureStep } from "../../../../lib/doc/document";
import type { DocumentStore } from "../../../../lib/doc";
import { addMolecule3d, addPicture, createWorkspaceDocument, moveMolecule3d, removeMolecule3d, type WorkspaceDocument } from "../document";
import type { Model, Molecule3D } from "../store/types";
import { drawnBox } from "../../../../utils/importers";
import { setMembers, type Frame } from "./entries";
import { easedOut, frameAround, framesFitted, framesSettled, holdsToFit, memberBoxes, pushedOut, setSized, sizedByHand, structureBox } from "./fitFrames";
import { BETWEEN, CARD_H, CARD_W, CHIP, PX, SET_PAD, SET_TOP } from "./look";
import { addSet, markMade, moveSet } from "./model";
import { LEAST_W, type RunWith } from "./run";
import { NUMBER_ROOM, roomOf } from "./setsLaid";

/** Each molecule reaching R about its middle, as a look draws it: 2.4 across, less than a name's room (LEAST_W). */
const R = 1.2;
const reach: RunWith["extentOf"] = () => ({ x0: -R, x1: R, y0: -R, y1: R });

/** A molecule in 3D at (x, y): a water, alone - or of three frames, which say so in a chip below it. */
function mol(x: number, y: number, frames = false): Omit<Molecule3D, "id"> {
  return {
    at: { x, y },
    atoms: [
      { el: "O", x: 0, y: 0, z: 0 },
      { el: "H", x: 0.96, y: 0, z: 0 },
      { el: "H", x: -0.24, y: 0.93, z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
    ...(frames ? { frames: [[0, 0, 0, 0.97, 0, 0, -0.24, 0.94, 0.2], [0, 0, 0, 0.98, 0, 0, -0.24, 0.95, 0.4]] } : {}),
  };
}

/** A workspace whose molecules reach R. */
const workspace = () => createWorkspaceDocument(undefined, undefined, undefined, () => reach);
const frameOf = (d: WorkspaceDocument, id = 1): Frame => {
  const { x0, y0, x1, y1 } = d.sets!.find((b) => b.id === id)!;
  return { x0, y0, x1, y1 };
};
const at = (d: WorkspaceDocument, id: number) => d.molecules3d!.find((m) => m.id === id)!.at;
/** The frame round a lone molecule reaching R at the middle (0, 0): its padding about it, a name's room above, never narrower than a name needs. */
const AROUND_A: Frame = { x0: -(LEAST_W + 2 * SET_PAD) / 2, x1: (LEAST_W + 2 * SET_PAD) / 2, y0: -R - SET_PAD, y1: R + SET_TOP };
const close = (a: Frame, b: Frame) => {
  expect(a.x0).toBeCloseTo(b.x0, 9);
  expect(a.x1).toBeCloseTo(b.x1, 9);
  expect(a.y0).toBeCloseTo(b.y0, 9);
  expect(a.y1).toBeCloseTo(b.y1, 9);
};

/** Molecule 1 at (0, 0) in set 1, its frame fitted to it; the rest `others` as molecules 2, 3, ... where they are given. */
function fitted(...others: { x: number; y: number }[]): DocumentStore<WorkspaceDocument> {
  const doc = workspace();
  doc.edit("place", (d) => addMolecule3d(d, mol(0, 0)));
  doc.edit("set", (d) => addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }));
  for (const o of others) doc.edit("place", (d) => addMolecule3d(d, mol(o.x, o.y)));
  doc.edit("fit", (d) => framesSettled(d, d, reach));
  return doc;
}

/** A gesture that drags molecule `id` to `to`, and its release: the document before it was pressed, as it comes up. */
function dragged(doc: DocumentStore<WorkspaceDocument>, id: number, to: { x: number; y: number }, key = "drag") {
  const down = doc.getState();
  doc.edit("move", (d) => moveMolecule3d(d, id, to), gestureStep(key));
  const during = doc.getState();
  doc.edit("fit frames", (d) => framesSettled(d, down, reach), { joinTop: true });
  return { down, during };
}

/** Whether two boxes overlap by more than a rounding. */
const overlaps = (p: { x0: number; x1: number; y0: number; y1: number }, q: { x0: number; x1: number; y0: number; y1: number }) =>
  p.x0 < q.x1 - 1e-9 && q.x0 < p.x1 - 1e-9 && p.y0 < q.y1 - 1e-9 && q.y0 < p.y1 - 1e-9;

describe("a set's frame", () => {
  it("is its members' room: their padding about them, a name's room above, never narrower than a name needs", () => {
    const doc = fitted();
    close(frameOf(doc.getState()), AROUND_A);
    // (the least width is the name's: a molecule wider than it takes more)
    const wide = framesFitted(doc.getState(), undefined, () => ({ x0: -4, x1: 4, y0: -R, y1: R }));
    expect(frameOf(wide).x1).toBeCloseTo(4 + SET_PAD, 9);
    expect(frameOf(wide).x0).toBeCloseTo(-4 - SET_PAD, 9);
  });

  it("reaches as far below a molecule as its frames chip does: the chip's height more", () => {
    const plain = fitted();
    const doc = workspace();
    doc.edit("place", (d) => addMolecule3d(d, mol(0, 0, true)));
    doc.edit("set", (d) => addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    expect(frameOf(doc.getState()).y0).toBeCloseTo(frameOf(plain.getState()).y0 - CHIP, 9);
    expect(frameOf(doc.getState()).y1).toBeCloseTo(frameOf(plain.getState()).y1, 9);
  });

  it("reaches as far below a stack's molecule, or a stack's drawing, as the stack's chip does - none where it is laid out as a grid, or is one alone", () => {
    const plain = frameOf(fitted().getState()).y0;
    const lowOf = (stack: object, count = 2) => {
      const doc = workspace();
      for (let k = 0; k < count; k++) doc.edit("place", (d) => addMolecule3d(d, { ...mol(0, 0), stack: stack as never }));
      doc.edit("set", (d) => addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }));
      doc.edit("fit", (d) => framesSettled(d, d, reach));
      return frameOf(doc.getState()).y0;
    };
    expect(lowOf({ id: 1 })).toBeCloseTo(plain - CHIP, 9);
    expect(lowOf({ id: 1, spread: true })).toBeCloseTo(plain, 9);
    expect(lowOf({ id: 1 }, 1)).toBeCloseTo(plain, 9);
    // (drawn flat: two records of a file, standing in one place)
    const drawnLow = (stack?: object) => {
      const doc = workspace();
      const record = (n: number) => (stack ? { stack: { id: 1, record: n, ...stack } } : {});
      const atoms = [0, 1].flatMap((n) => [{ id: 2 * n + 1, x: -0.65, y: 0, r: 0.9, el: "C", ...record(n) }, { id: 2 * n + 2, x: 0.65, y: 0, r: 0.9, el: "C", ...record(n) }]);
      doc.edit("place", (d) => ({ ...d, model: { atoms, bonds: [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 3, b: 4, order: 1 }] }, nextId: 9 }) as never);
      doc.edit("set", (d) => addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }));
      doc.edit("fit", (d) => framesSettled(d, d, reach));
      return frameOf(doc.getState()).y0;
    };
    expect(drawnLow({})).toBeCloseTo(drawnLow() - CHIP, 9);
    expect(drawnLow({ spread: true })).toBeCloseTo(drawnLow(), 9);
  });

  it("keeps room for each of a number of members, pictures and structures among them", () => {
    let d = workspace().getState();
    d = addMolecule3d(d, mol(0, 0));
    d = addPicture(d, { name: "p", sha256: "00", media: "image/png" as never, px: [10, 10], x: 6, y: -1, w: 2, h: 1 });
    d = { ...d, model: { atoms: [{ id: 1, x: 10, y: 3, r: 0.9, el: "C" }, { id: 2, x: 11.3, y: 3, r: 0.9, el: "C" }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] }, nextId: 3 };
    d = addSet(d, { x0: -3, y0: -3, x1: 13, y1: 5 });
    const boxes = memberBoxes(d, d.sets![0], reach)!;
    expect(boxes).toHaveLength(3);
    const frame = framesFitted(d, undefined, reach).sets![0];
    // (the structure's, its labels as drawn; the picture's corners; the molecule's reach)
    const m = d.model;
    close(frame, frameAround([structureBox(m, new Map(m.atoms.map((a) => [a.id, a])), [1, 2]), { x0: 5, x1: 7, y0: -1.5, y1: -0.5 }, { x0: -R, x1: R, y0: -R, y1: R }]));
    expect(frame.x1).toBeGreaterThan(11.3 + SET_PAD - 1e-9);
  });

  it("stands off a structure read from a figure on the right, for its mark, in a chemist's set; a step's results as its run framed them", () => {
    const at = (seen: boolean, made: boolean) => {
      let d = workspace().getState();
      const atom = (id: number, x: number) => ({ id, x, y: 0, r: 0.9, el: "C", ...(seen ? { seen: { sha256: "00", page: 0, x, y: 0, bond: 14 } } : {}) });
      d = { ...d, model: { atoms: Array.from({ length: 12 }, (_, i) => atom(i + 1, 1.3 * i)), bonds: Array.from({ length: 11 }, (_, i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 as const })) }, nextId: 13 };
      d = addSet(d, { x0: -3, y0: -3, x1: 18, y1: 5 });
      if (made) d = { ...d, sets: d.sets!.map((b) => ({ ...b, made: { step: 9, exit: "out" }, members: [{ structure: d.model.atoms.map((a) => a.id) }] })) };
      expect(setMembers(d, d.sets![0]).structures).toHaveLength(1);
      return frameAround(memberBoxes(d, d.sets![0], reach)!);
    };
    const plain = at(false, false);
    // (known answer: the mark 6 out and 15 wide, 12 more to the frame, against the 24 any ink has)
    expect(at(true, false).x1 - plain.x1).toBeCloseTo(9 * PX, 9);
    expect({ ...at(true, false), x1: 0 }).toEqual({ ...plain, x1: 0 });
    close(at(true, true), plain);
  });

  it("is left as it is where it holds nothing a frame fits: no member, a table, a number, a large set's own molecules", () => {
    const empty = { id: 1, x0: 0, y0: 0, x1: 3, y1: 3, members: [] };
    expect(holdsToFit(empty)).toBe(false);
    expect(holdsToFit({ ...empty, members: [{ molecule: 1 }], table: { rows: [] } as never })).toBe(false);
    expect(holdsToFit({ ...empty, members: [{ molecule: 1 }], number: 3 as never })).toBe(false);
    expect(holdsToFit({ ...empty, members: [{ molecule: 1 }], collection: [{}] as never })).toBe(false);
    expect(holdsToFit({ ...empty, members: [{ molecule: 1 }], chart: {} as never })).toBe(false);
    expect(holdsToFit({ ...empty, members: [{ molecule: 1 }], drawnCollection: [{}] as never })).toBe(false);
    expect(holdsToFit({ ...empty, members: [{ molecule: 1 }], unread: 2 })).toBe(false);
    expect(holdsToFit({ ...empty, members: [{ molecule: 1 }] })).toBe(true);
    // (and one without members known)
    expect(holdsToFit({ id: 1, x0: 0, y0: 0, x1: 3, y1: 3 })).toBe(false);
  });

  it("is the same as a workspace opens as after an edit: a hand-sized frame is fitted, as the edit that moved a member would leave it", () => {
    const doc = workspace();
    doc.edit("place", (d) => addMolecule3d(addMolecule3d(d, mol(0, 0)), mol(4, 0)));
    doc.edit("set", (d) => addSet(d, { x0: -10, y0: -10, x1: 20, y1: 10 }));
    const opened = framesFitted(doc.getState(), undefined, reach);
    // (an edit that changes a molecule's look, nothing moved: the frame follows at once)
    doc.edit("look", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => ({ ...m })) }));
    close(frameOf(doc.getState()), frameOf(opened));
    // (and as the pointer is let go after a drag)
    const after = dragged(doc, 2, { x: 5, y: 1 });
    void after;
    close(frameOf(doc.getState()), frameOf(framesFitted(doc.getState(), undefined, reach)));
    expect(frameOf(doc.getState()).x1).toBeCloseTo(5 + R + SET_PAD, 9);
  });
});

describe("a member being dragged", () => {
  it("keeps its frame where it is until the pointer is let go: a member dragged outward never drags its frame with it, and so can leave", () => {
    const doc = fitted({ x: 1, y: 0 });
    doc.edit("set", (d) => ({ ...d, sets: d.sets!.map((b) => ({ ...b, members: [{ molecule: 1 }, { molecule: 2 }] })) }));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    const was = frameOf(doc.getState());
    const { during } = dragged(doc, 2, { x: 30, y: 0 });
    // (its middle out of the frame: it left, the frame as it was)
    expect(during.sets![0].members).toEqual([{ molecule: 1 }]);
    close(frameOf(during), was);
    // (let go: the frame is what is left to it - the one molecule's room)
    close(frameOf(doc.getState()), AROUND_A);
    expect(at(doc.getState(), 2)).toEqual({ x: 30, y: 0 });
  });

  it("is a member by its middle: 1 px inside the frame's edge joins - and the frame grows round it whole; 1 px outside, it does not", () => {
    const edge = AROUND_A.x1;
    const inn = fitted({ x: 20, y: 0 });
    const { during } = dragged(inn, 2, { x: edge - PX, y: 0 });
    expect(during.sets![0].members).toEqual([{ molecule: 1 }, { molecule: 2 }]);
    close(frameOf(during), AROUND_A);
    // (let go: whole inside, its padding beyond)
    const now = inn.getState();
    expect(frameOf(now).x1).toBeCloseTo(edge - PX + R + SET_PAD, 9);
    const out = fitted({ x: 20, y: 0 });
    expect(dragged(out, 2, { x: edge + PX, y: 0 }).during.sets![0].members).toEqual([{ molecule: 1 }]);
  });

  it("is one step to undo with its gesture: the frame and what was eased out come back with it, and go again with a redo", () => {
    const doc = fitted({ x: 20, y: 0 });
    const depth = doc.history().undoDepth;
    const before = doc.getState();
    dragged(doc, 2, { x: AROUND_A.x1 - PX, y: 0 });
    expect(doc.history().undoDepth).toBe(depth + 1);
    const after = doc.getState();
    expect(frameOf(after).x1).toBeGreaterThan(AROUND_A.x1);
    doc.undo();
    expect(doc.getState()).toBe(before);
    doc.redo();
    expect(doc.getState()).toBe(after);
  });
});

describe("what is let go over a frame", () => {
  const edge = AROUND_A.x1;

  it("with its middle 1 px outside is eased out, its edge exactly the padding from the frame's - to the nearer side, in the gesture's step", () => {
    const doc = fitted({ x: 20, y: 0 });
    const depth = doc.history().undoDepth;
    dragged(doc, 2, { x: edge + PX, y: 0 });
    // (right: its left edge the padding beyond the frame's right)
    expect(at(doc.getState(), 2).x - R).toBeCloseTo(edge + SET_PAD, 9);
    expect(at(doc.getState(), 2).y).toBe(0);
    expect(doc.history().undoDepth).toBe(depth + 1);
    close(frameOf(doc.getState()), AROUND_A);
  });

  it.each([
    ["left", { x: AROUND_A.x0 - PX, y: 0 }, { x: AROUND_A.x0 - SET_PAD - R, y: 0 }],
    ["above", { x: 0, y: AROUND_A.y1 + PX }, { x: 0, y: AROUND_A.y1 + SET_PAD + R }],
    ["below", { x: 0.1, y: AROUND_A.y0 - PX }, { x: 0.1, y: AROUND_A.y0 - SET_PAD - R }],
  ])("is eased out %s where that is nearest", (_side, from, to) => {
    const doc = fitted({ x: 20, y: 20 });
    dragged(doc, 2, from);
    expect(at(doc.getState(), 2).x).toBeCloseTo(to.x, 9);
    expect(at(doc.getState(), 2).y).toBeCloseTo(to.y, 9);
  });

  it("lying over it by more than a rounding is eased out; touching it, or by less, stays", () => {
    const over = (by: number) => {
      const doc = fitted({ x: 20, y: 20 });
      // (its left edge `by` over the frame's right edge)
      dragged(doc, 2, { x: edge + R - by, y: 0 });
      return at(doc.getState(), 2).x;
    };
    expect(over(0)).toBeCloseTo(edge + R, 12);
    expect(over(5e-7)).toBeCloseTo(edge + R - 5e-7, 12);
    expect(over(2e-6)).toBeCloseTo(edge + SET_PAD + R, 9);
  });

  it("is eased out where it lies over no frame - never into the next one - and moves nothing it would have lain over", () => {
    // (a second set to its right, whose frame lies over where the smallest move would ease it to)
    const doc = workspace();
    doc.edit("place", (d) => addMolecule3d(addMolecule3d(addMolecule3d(d, mol(0, 0)), mol(8.3, 0)), mol(40, 40)));
    doc.edit("sets", (d) => addSet(addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }), { x0: 5, y0: -3, x1: 12, y1: 3 }));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    const second = frameOf(doc.getState(), 2);
    expect(second.x0).toBeCloseTo(8.3 - (LEAST_W + 2 * SET_PAD) / 2, 9);
    dragged(doc, 3, { x: edge + PX, y: 0 });
    // (not to the right, over the second: up or down, out of both - and neither frame nor the molecule inside the second moved)
    const p = at(doc.getState(), 3);
    const box = { x0: p.x - R, x1: p.x + R, y0: p.y - R, y1: p.y + R };
    for (const id of [1, 2]) expect(overlaps(box, frameOf(doc.getState(), id)), `over set ${id}`).toBe(false);
    expect(p.x).toBeCloseTo(edge + PX, 9);
    close(frameOf(doc.getState(), 2), second);
    expect(at(doc.getState(), 2)).toEqual({ x: 8.3, y: 0 });
  });

  it("moves with all its atoms, the marks put by hand on them as they are: a structure eased out keeps its shape", () => {
    const doc = fitted();
    doc.edit("draw", (d) => ({
      ...d,
      model: { atoms: [{ id: 1, x: 8, y: 0, r: 0.9, el: "O", charge: -1, chargeAt: { x: 0.8, y: 0.6 } }, { id: 2, x: 9.3, y: 0, r: 0.9, el: "C" }], bonds: [{ id: 1, a: 1, b: 2, order: 1 as const, stereoAt: { x: 0, y: 0.9 } }] },
      nextId: 3,
    }));
    const down = doc.getState();
    // (dragged half over the frame: its middle past the frame's right edge)
    doc.edit("drag", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x - 4.5 })) } }), gestureStep("g"));
    const dragged = doc.getState();
    doc.edit("fit frames", (d) => framesSettled(d, down, reach), { joinTop: true });
    const now = doc.getState();
    const dx = now.model.atoms[0].x - dragged.model.atoms[0].x;
    expect(dx).toBeGreaterThan(0);
    // (every atom by the same amount; its charge's mark, kept from the atom, as far from it as it was put)
    expect(now.model.atoms[1].x - dragged.model.atoms[1].x).toBeCloseTo(dx, 12);
    expect(now.model.atoms[0].chargeAt).toEqual({ x: 0.8, y: 0.6 });
    expect(now.model.atoms[0].y).toBe(0);
    // (and the mark put by hand on its bond)
    expect(now.model.bonds[0].stereoAt).toEqual({ x: 0, y: 0.9 });
    // (its box now clear of the frame by the padding)
    const m = now.model;
    const box = structureBox(m, new Map(m.atoms.map((a) => [a.id, a])), [1, 2]);
    expect(box.x0).toBeCloseTo(AROUND_A.x1 + SET_PAD, 9);
  });

  it("is eased out of a step's result set too, even with its middle inside: a result set takes nothing in", () => {
    const doc = fitted({ x: 20, y: 0 });
    doc.edit("made", (d) => markMade(d, 1, { step: 7, exit: "out", holds: "molecules" }));
    const { during } = dragged(doc, 2, { x: 2, y: 0 });
    expect(during.sets![0].members).toEqual([{ molecule: 1 }]);
    expect(at(doc.getState(), 2).x - R).toBeCloseTo(AROUND_A.x1 + SET_PAD, 9);
  });

  it("is a thing no set holds that is eased: what another set holds is left where it is", () => {
    const doc = workspace();
    doc.edit("place", (d) => addMolecule3d(addMolecule3d(d, mol(0, 0)), mol(30, 0)));
    doc.edit("sets", (d) => addSet(addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }), { x0: 27, y0: -3, x1: 33, y1: 3 }));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    // (the other's member, moved over the first's frame: a member of the second, it is not eased out of the first)
    const down = doc.getState();
    doc.edit("move", (d) => ({ ...d, sets: d.sets!.map((b) => (b.id === 2 ? { ...b, members: [{ molecule: 2 }] } : b)), molecules3d: d.molecules3d!.map((m) => (m.id === 2 ? { ...m, at: { x: 2, y: 0 } } : m)) }), gestureStep("g"));
    const moved = at(doc.getState(), 2);
    doc.edit("fit frames", (d) => framesSettled(d, down, reach), { joinTop: true });
    expect(at(doc.getState(), 2)).toEqual(moved);
  });

  it("lying over a frame as it was, untouched by the gesture, stays: only what the gesture changed, or a frame that grew over it, is eased", () => {
    const doc = fitted({ x: 3, y: 0 });
    // (molecule 2 lies half over the frame, and no gesture put it there)
    const there = at(doc.getState(), 2);
    doc.edit("fit frames", (d) => framesSettled(d, d, reach), { joinTop: true });
    expect(at(doc.getState(), 2)).toEqual(there);
    // (nor does a release with no `down` ease anything)
    expect(at(framesSettled(doc.getState(), undefined, reach), 2)).toEqual(there);
  });

  it("is eased out by a frame growing into it, once: a frame that takes a member in pushes a molecule beside it aside", () => {
    // (molecule 2 clear of the frame by less than the padding; molecule 3 dropped in grows the frame over it)
    const doc = fitted({ x: 5, y: 0 }, { x: 30, y: 0 });
    expect(at(doc.getState(), 2)).toEqual({ x: 5, y: 0 });
    const { during } = dragged(doc, 3, { x: 2.5, y: 0 });
    expect(during.sets![0].members).toEqual([{ molecule: 1 }, { molecule: 3 }]);
    const grown = frameOf(doc.getState());
    expect(grown.x1).toBeCloseTo(2.5 + R + SET_PAD, 9);
    expect(at(doc.getState(), 2).x - R).toBeCloseTo(grown.x1 + SET_PAD, 9);
  });
});

const PIC = { name: "p", sha256: "00", media: "image/png" as never, px: [10, 10] as [number, number], w: 2, h: 1 };

describe("what the gesture did not touch", () => {
  /** The frame of set 1 round molecule 1; then, lying over its right edge with their middles outside it and no set's: a molecule 2, a structure (atoms 1, 2), a picture. */
  function lying() {
    const doc = fitted();
    const before = doc.getState();
    doc.edit("molecule", (d) => addMolecule3d(d, mol(3.6, 0)));
    doc.edit("structure", (d) => ({ ...d, model: { atoms: [{ id: 1, x: 2.6, y: 1, r: 0.9, el: "C" }, { id: 2, x: 4.1, y: 1, r: 0.9, el: "C" }], bonds: [{ id: 1, a: 1, b: 2, order: 1 as const }] }, nextId: 3 }));
    doc.edit("picture", (d) => addPicture(d, { ...PIC, x: 3.9, y: -1.5 }));
    return { doc, before };
  }
  const where = (d: WorkspaceDocument) => ({ molecule: d.molecules3d!.find((m) => m.id === 2)!.at, atom: d.model.atoms[0].x, picture: d.pictures![0].x });

  it("stays where it lies - a structure, a molecule, a picture - when the pointer is let go on something else: only what the gesture changed, or a frame that grew over it, is eased", () => {
    const { doc, before } = lying();
    const state = doc.getState();
    // (none of them members: each lies with its middle outside the frame, over its edge)
    expect(state.sets![0].members).toEqual([{ molecule: 1 }]);
    const from = where(state);
    expect(from.molecule.x - R).toBeLessThan(AROUND_A.x1);
    // (a release with nothing changed since the press: nothing is eased)
    const same = framesSettled(state, state, reach);
    expect(where(same)).toEqual(from);
    expect(same.model).toBe(state.model);
    expect(same.molecules3d).toBe(state.molecules3d);
    expect(same.pictures).toBe(state.pictures);
    // (and the same, as controls: pressed before they came, each is changed, and each is eased out)
    const eased = framesSettled(state, before, reach);
    expect(where(eased).molecule.x - R).toBeCloseTo(AROUND_A.x1 + SET_PAD, 9);
    expect(where(eased).atom).toBeGreaterThan(from.atom);
    expect(where(eased).picture).toBeGreaterThan(from.picture);
  });

  it("is eased one kind at a time: a structure changed alone is eased, the molecule and the picture beside it, untouched, stay", () => {
    const { doc } = lying();
    const state = doc.getState();
    const touched = (kind: "molecule" | "structure" | "picture"): WorkspaceDocument => ({
      ...state,
      ...(kind === "molecule" ? { molecules3d: state.molecules3d!.map((m) => (m.id === 2 ? { ...m } : m)) } : {}),
      ...(kind === "structure" ? { model: { ...state.model, atoms: state.model.atoms.map((a) => ({ ...a })) } } : {}),
      ...(kind === "picture" ? { pictures: state.pictures!.map((p) => ({ ...p })) } : {}),
    });
    const from = where(state);
    // (the press was on a copy of the page in which one kind is another object: it is the one changed)
    const m = where(framesSettled(state, touched("molecule"), reach));
    expect([m.molecule.x === from.molecule.x, m.atom === from.atom, m.picture === from.picture]).toEqual([false, true, true]);
    const s = where(framesSettled(state, touched("structure"), reach));
    expect([s.molecule.x === from.molecule.x, s.atom === from.atom, s.picture === from.picture]).toEqual([true, false, true]);
    const p = where(framesSettled(state, touched("picture"), reach));
    expect([p.molecule.x === from.molecule.x, p.atom === from.atom, p.picture === from.picture]).toEqual([true, true, false]);
  });

  it("is eased out of the frames it lies over to where it lies over none: over two side by side, up or down, clear of both", () => {
    const build = (x: number) => {
      const doc = workspace();
      doc.edit("place", (d) => addMolecule3d(addMolecule3d(addMolecule3d(d, mol(0, 0)), mol(6.5, 0)), mol(40, 40)));
      doc.edit("sets", (d) => addSet(addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }), { x0: 4, y0: -3, x1: 9, y1: 3 }));
      doc.edit("fit", (d) => framesSettled(d, d, reach));
      // (set 1's frame reaches 3.15; set 2's begins at 3.35)
      expect(frameOf(doc.getState(), 1).x1).toBeCloseTo(3.15, 9);
      expect(frameOf(doc.getState(), 2).x0).toBeCloseTo(3.35, 9);
      dragged(doc, 3, { x, y: 0 });
      return doc.getState();
    };
    // (its box 2.0 to 4.4, over both: right or left would leave it over the other - it goes up or down, its padding from the frame, over neither)
    for (const x of [3.2, 3.3]) {
      const d = build(x);
      const p = at(d, 3);
      const box = { x0: p.x - R, x1: p.x + R, y0: p.y - R, y1: p.y + R };
      expect(p.x, `at ${x}`).toBeCloseTo(x, 9);
      expect(Math.min(Math.abs(box.y0 - frameOf(d, 1).y1), Math.abs(frameOf(d, 1).y0 - box.y1)), `at ${x}`).toBeCloseTo(SET_PAD, 9);
      for (const id of [1, 2]) expect(overlaps(box, frameOf(d, id)), `at ${x}, over set ${id}`).toBe(false);
    }
  });

  it("does not ease what a set holds: a picture one set holds, lying over another set's frame, stays - though the gesture changed it", () => {
    const doc = workspace();
    doc.edit("place", (d) => addPicture(addMolecule3d(d, mol(5, 0)), { ...PIC, x: 0, y: 0, w: 6, h: 1 }));
    doc.edit("sets", (d) => addSet(addSet(d, { x0: -4, y0: -3, x1: 4, y1: 3 }, undefined, "pictures"), { x0: 2, y0: -3, x1: 8, y1: 3 }));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    const state = doc.getState();
    expect(state.sets![0].members).toEqual([{ picture: 1 }]);
    // (the second frame lies over the picture's right end)
    expect(frameOf(state, 2).x0).toBeLessThan(3);
    const touched = { ...state, pictures: state.pictures!.map((p) => ({ ...p })) };
    const out = framesSettled(touched, state, reach);
    expect(out.pictures![0].x).toBe(0);
  });

  it("is no obstacle where its set is held off the page: a frame drawn nowhere eases nothing out", () => {
    const doc = fitted({ x: 20, y: 0 });
    const down = doc.getState();
    // (a result set of molecule 2's place, wired on and not opened: held, on no page)
    const held = { ...down, sets: [...down.sets!, { id: 9, x0: 18, y0: -3, x1: 23, y1: 3, members: [], made: { step: 5, exit: "out", holds: "molecules" as const } }], wires: [{ id: 1, from: { set: 9 }, to: { step: 5, port: "in" } }] };
    const touched = { ...held, molecules3d: held.molecules3d!.map((m) => (m.id === 2 ? { ...m } : m)) };
    expect(at(pushedOut(touched, held, reach), 2)).toEqual({ x: 20, y: 0 });
    // (the same frame, wired to nothing: it is in the way)
    const shown = { ...touched, wires: [] };
    expect(at(pushedOut(shown, held, reach), 2)).not.toEqual({ x: 20, y: 0 });
  });

  it("keeps a frame while a picture it holds is dragged, as for a structure and a molecule: let go, it is fitted", () => {
    const doc = workspace();
    doc.edit("place", (d) => addPicture(d, { ...PIC, x: 0, y: 0 }));
    doc.edit("set", (d) => addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    const was = frameOf(doc.getState());
    const down = doc.getState();
    doc.edit("move", (d) => ({ ...d, pictures: d.pictures!.map((p) => ({ ...p, x: 1.5 })) }), gestureStep("drag"));
    expect(frameOf(doc.getState())).toEqual(was);
    doc.edit("fit frames", (d) => framesSettled(d, down, reach), { joinTop: true });
    expect(frameOf(doc.getState()).x1).toBeGreaterThan(was.x1);
  });

});

describe("easedOut", () => {
  const frame: Frame = { x0: 0, y0: 0, x1: 10, y1: 10 };
  it("takes the smallest of the four moves, the box's edge the padding from the frame's", () => {
    expect(easedOut({ x0: 8, x1: 12, y0: 2, y1: 4 }, frame)).toEqual({ dx: 10 + SET_PAD - 8, dy: 0 });
    expect(easedOut({ x0: -2, x1: 2, y0: 2, y1: 4 }, frame)).toEqual({ dx: 0 - SET_PAD - 2, dy: 0 });
    expect(easedOut({ x0: 2, x1: 4, y0: 8, y1: 12 }, frame)).toEqual({ dx: 0, dy: 10 + SET_PAD - 8 });
    expect(easedOut({ x0: 2, x1: 4, y0: -2, y1: 2 }, frame)).toEqual({ dx: 0, dy: 0 - SET_PAD - 2 });
  });
});

describe("a molecule's room", () => {
  it("is as roomOf has it, its chip's height below it", () => {
    const m = { frames: [[], []] as number[][], calc: undefined, energies: undefined, shares: undefined, numbers: undefined, conformerSet: undefined };
    expect(roomOf(m as never, { x0: -R, x1: R, y0: -R, y1: R }).chip).toBe(CHIP);
  });
});

describe("a structure's box beside another a hydrogen bond joins it to: its labels as the page draws them", () => {
  // (methanol's C 1 and O 2, a water's O 3 to its right held by a hydrogen bond O 2...O 3: as two entries, the water's label is drawn toward
  //  the bond, OH2, its H2 hanging right - not as the water alone would have it)
  const model = {
    atoms: [
      { id: 1, el: "C", x: 0, y: 0 },
      { id: 2, el: "O", x: 1.8, y: 0 },
      { id: 3, el: "O", x: 4.68, y: 0 },
    ],
    bonds: [
      { id: 10, a: 1, b: 2, order: 1 },
      { id: 11, a: 2, b: 3, order: 1, hydrogen: true },
    ],
  } as unknown as Model;
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const whole = drawnBox(model);

  it("reaches as far right as the water's subscript is drawn: the right edge of the pair as a whole", () => {
    const water = structureBox(model, byId, [3]);
    expect(water.x1).toBeCloseTo(whole.maxX, 6);
    // (the water alone would put its H2 on the other side)
    const alone = drawnBox({ atoms: [model.atoms[2]], bonds: [] });
    expect(alone.maxX).toBeLessThan(whole.maxX - 0.1);
  });

  it("puts a frame round both entries that holds all of the pair's ink", () => {
    const boxes = [structureBox(model, byId, [1, 2]), structureBox(model, byId, [3])];
    const frame = frameAround(boxes);
    expect(frame.x1).toBeGreaterThanOrEqual(whole.maxX + SET_PAD - 1e-9);
    expect(frame.x0).toBeLessThanOrEqual(whole.minX - SET_PAD + 1e-9);
  });

  it("holds each entry's own ink only: the water's reaching no further left than its O's own label, the methanol's no further right than its O's", () => {
    const [methanol, water] = [structureBox(model, byId, [1, 2]), structureBox(model, byId, [3])];
    // (the hydrogen bond between them is neither's alone: a gap is left between the two boxes)
    expect(methanol.x1).toBeLessThan(water.x0);
    // (the water's box no wider than its label as drawn: OH2 from its O rightward)
    const alone = drawnBox({ atoms: [model.atoms[2]], bonds: [] });
    expect(water.x1 - water.x0).toBeLessThan(alone.maxX - alone.minX + 0.5);
  });
});

describe("a set emptied keeps no tall frame (backlog 232)", () => {
  it("a step's result set, its last member gone: back to a card wide and half a card high (an exit of no step on the page), its top-left where it was", () => {
    const doc = fitted();
    doc.edit("made", (d) => markMade(d, 1, { step: 7, exit: "out", holds: "molecules" }));
    const was = frameOf(doc.getState());
    doc.edit("delete", (d) => ({ ...d, molecules3d: [] }));
    const now = frameOf(doc.getState());
    close(now, { x0: was.x0, x1: was.x0 + CARD_W, y0: was.y1 - CARD_H / 2, y1: was.y1 });
  });

  it("a chemist's set, its last member gone, keeps its frame: what is drawn into it again where it was joins it", () => {
    const doc = fitted();
    const was = frameOf(doc.getState());
    doc.edit("delete", (d) => ({ ...d, molecules3d: [] }));
    close(frameOf(doc.getState()), was);
    doc.edit("place", (d) => addMolecule3d(d, mol(0, 0)));
    expect(doc.getState().sets![0].members).toHaveLength(1);
  });

  it("a set left empty from the first is as it was made: never shrunk unasked", () => {
    const doc = createWorkspaceDocument(undefined, undefined, undefined, () => reach);
    doc.edit("set", (d) => addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }));
    doc.edit("place", (d) => addMolecule3d(d, mol(20, 20)));
    close(frameOf(doc.getState()), { x0: -3, y0: -3, x1: 3, y1: 3 });
  });
});

describe("a numbered structure's frame holds its number (backlog 232)", () => {
  it("a structure whose record carries a number has its number's room below it in the box its set fits", () => {
    const model: Model = {
      atoms: [
        { id: 1, x: 0, y: 0, el: "C", r: 0.9 },
        { id: 2, x: 1.5, y: 0, el: "O", r: 0.9 },
      ],
      bonds: [{ id: 3, a: 1, b: 2, order: 1 }],
    };
    const base = { ...createWorkspaceDocument(undefined, undefined, undefined, () => reach).getState(), model };
    const set = (record?: object) => ({ id: 9, x0: -3, y0: -3, x1: 3, y1: 3, members: [{ structure: [1, 2], ...(record ? { record } : {}) }] });
    const plain = memberBoxes(base, set() as never, reach)!;
    const numbered = memberBoxes(base, set({ properties: { number: { value: 4 } } }) as never, reach)!;
    expect(numbered[0].y0).toBeCloseTo(plain[0].y0 - NUMBER_ROOM, 9);
    expect(numbered[0].y1).toBeCloseTo(plain[0].y1, 9);
  });
});

describe("a frame that grows pushes the sets it would lie over (backlog 257)", () => {
  /** Set 1 holding molecule 1 at (0, 0); set 2 below it holding molecule 2 at (0, -6); each frame fitted. */
  const two = () => {
    const doc = workspace();
    doc.edit("place", (d) => addMolecule3d(d, mol(0, 0)));
    doc.edit("set", (d) => addSet(d, { x0: -3, y0: -3, x1: 3, y1: 3 }));
    doc.edit("place", (d) => addMolecule3d(d, mol(0, -6)));
    doc.edit("set", (d) => addSet(d, { x0: -3, y0: -9, x1: 3, y1: -3.5 }));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    return doc;
  };
  const overlap = (p: Frame, q: Frame) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1;

  it("set 1 grown down over set 2, as the pointer is let go: set 2 pushed down just under it, with what it holds", () => {
    const doc = two();
    const down = doc.getState();
    const before2 = frameOf(down, 2);
    const mol2 = at(down, 2);
    // (a molecule dragged into set 1 below its molecule, its frame growing down over set 2's)
    doc.edit("place", (d) => addMolecule3d(d, mol(0, -1.5)));
    doc.edit("fit", (d) => framesSettled(d, down, reach));
    const s = doc.getState();
    const f1 = frameOf(s, 1);
    const f2 = frameOf(s, 2);
    expect(overlap(f1, f2)).toBe(false);
    expect(f2.y1).toBeCloseTo(f1.y0 - BETWEEN, 9);
    const dy = f2.y1 - before2.y1;
    expect(dy).toBeLessThan(0);
    expect(at(s, 2).y).toBeCloseTo(mol2.y + dy, 9);
    expect(at(s, 2).x).toBeCloseTo(mol2.x, 9);
  });

  it("no frame grown: nothing pushed", () => {
    const doc = two();
    const down = doc.getState();
    doc.edit("fit", (d) => framesSettled(d, down, reach));
    close(frameOf(doc.getState(), 2), frameOf(down, 2));
  });

  /** Sets as given, each its frame and the molecules it holds, then the loose molecules: all fitted. */
  const page = (sets: { frame: Frame; mols: [number, number][] }[], loose: [number, number][] = []) => {
    const doc = workspace();
    for (const s of sets) {
      for (const [x, y] of s.mols) doc.edit("place", (d) => addMolecule3d(d, mol(x, y)));
      doc.edit("set", (d) => addSet(d, s.frame));
    }
    for (const [x, y] of loose) doc.edit("place", (d) => addMolecule3d(d, mol(x, y)));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    return doc;
  };
  /** A molecule placed in a set, and the gesture let go. */
  const grown = (doc: DocumentStore<WorkspaceDocument>, x: number, y: number) => {
    const down = doc.getState();
    doc.edit("place", (d) => addMolecule3d(d, mol(x, y)));
    doc.edit("fit", (d) => framesSettled(d, down, reach));
    return { down, now: doc.getState() };
  };
  const held = (d: WorkspaceDocument, id: number) => setMembers(d, d.sets!.find((b) => b.id === id)!).molecules.slice().sort((p, q) => p - q);
  const overlaps = (d: WorkspaceDocument) => {
    const f = (d.sets ?? []).map((b) => frameOf(d, b.id));
    return f.flatMap((p, i) => f.slice(i + 1).filter((q) => overlap(p, q))).length;
  };

  it("set 1 grown up over the set above it: that set pushed up just over it, never down across it", () => {
    const doc = page([{ frame: { x0: -3, y0: -3, x1: 3, y1: 3 }, mols: [[0, 0]] }, { frame: { x0: -3, y0: 3.5, x1: 3, y1: 9 }, mols: [[0, 6]] }]);
    const { down, now } = grown(doc, 0, 2.5);
    const f1 = frameOf(now, 1);
    const f2 = frameOf(now, 2);
    expect(f1.y1).toBeGreaterThan(frameOf(down, 1).y1);
    expect(f2.y0).toBeCloseTo(f1.y1 + BETWEEN, 9);
    expect(at(now, 2).y - at(down, 2).y).toBeCloseTo(f2.y0 - frameOf(down, 2).y0, 9);
    expect(overlaps(now)).toBe(0);
  });

  it("a loose molecule where a pushed set comes to lie: eased out to where no frame is, taken into no set", () => {
    const sets = [{ frame: { x0: -3, y0: -3, x1: 3, y1: 3 }, mols: [[0, 0]] as [number, number][] }, { frame: { x0: -3, y0: -9, x1: 3, y1: -3.5 }, mols: [[0, -6]] as [number, number][] }];
    // (where set 2 comes to lie, pushed: its foot as it goes, which a loose molecule just under it now lies in)
    const probe = page(sets);
    const landed = frameOf(grown(probe, 0, -1.5).now, 2);
    const doc = page(sets, [[0, (landed.y0 + frameOf(probe.getState(), 2).y0) / 2 - 0.6]]);
    expect([held(doc.getState(), 1), held(doc.getState(), 2)]).toEqual([[1], [2]]);
    const { now } = grown(doc, 0, -1.5);
    expect([held(now, 1), held(now, 2)]).toEqual([[1, 4], [2]]);
    const m3 = now.molecules3d!.find((m) => m.id === 3)!;
    const box = { x0: m3.at.x - R, x1: m3.at.x + R, y0: m3.at.y - R, y1: m3.at.y + R };
    for (const id of [1, 2]) expect(overlap(box, frameOf(now, id)), `over set ${id}`).toBe(false);
  });

  it("two sets side by side under a frame grown over both: each pushed just under it, neither over the other", () => {
    const side = page([
      { frame: { x0: -9, y0: -3, x1: 9, y1: 3 }, mols: [[-6, 0], [6, 0]] },
      { frame: { x0: -9, y0: -9, x1: -3, y1: -3.5 }, mols: [[-6, -6]] },
      { frame: { x0: 3, y0: -9, x1: 9, y1: -3.5 }, mols: [[6, -6]] },
    ]);
    const s = grown(side, -6, -1.5).now;
    expect(frameOf(s, 2).y1).toBeCloseTo(frameOf(s, 1).y0 - BETWEEN, 9);
    expect(frameOf(s, 3).y1).toBeCloseTo(frameOf(s, 1).y0 - BETWEEN, 9);
    expect(overlaps(s)).toBe(0);
  });

  it("a set level with a frame that grows sideways over it: pushed down, as a step's sets flow down the page", () => {
    const doc = page([{ frame: { x0: -3, y0: -3, x1: 3, y1: 3 }, mols: [[0, 0]] }, { frame: { x0: 3.4, y0: -3, x1: 9.4, y1: 3 }, mols: [[6.4, 0]] }]);
    const { down, now } = grown(doc, 2.4, 0);
    expect(frameOf(now, 1).x1).toBeGreaterThan(frameOf(down, 1).x1);
    expect(frameOf(now, 2).y1).toBeCloseTo(frameOf(now, 1).y0 - BETWEEN, 9);
    expect(overlaps(now)).toBe(0);
  });

  it("a long chain, each set nearer the next than BETWEEN: each pushed on in turn, one under another, never two in one place, however many", () => {
    for (const n of [6, 12, 16]) {
      const doc = page(Array.from({ length: n }, (_, k) => ({ frame: { x0: -3, y0: -3 - 5 * k, x1: 3, y1: 3 - 5 * k }, mols: [[0, -5 * k]] as [number, number][] })));
      const s = grown(doc, 0, -1.5).now;
      expect(overlaps(s), `${n} sets`).toBe(0);
      for (let k = 2; k <= n; k++) expect(frameOf(s, k - 1).y0 - frameOf(s, k).y1, `${n} sets, gap ${k}`).toBeCloseTo(BETWEEN, 9);
    }
  });
});

describe("a set's frame sized by hand (the maintainer, 2026-11-27)", () => {
  /** Molecules 1 at (0, 0) and 2 at (4, 0) in set 1, fitted to them; molecule 3, held by no set, at `loose` where it is given. */
  function two(loose?: { x: number; y: number }): DocumentStore<WorkspaceDocument> {
    const doc = workspace();
    doc.edit("place", (d) => addMolecule3d(addMolecule3d(d, mol(0, 0)), mol(4, 0)));
    doc.edit("set", (d) => addSet(d, { x0: -3, y0: -3, x1: 7, y1: 3 }));
    if (loose) doc.edit("place", (d) => addMolecule3d(d, mol(loose.x, loose.y)));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    return doc;
  }
  const room = (d: WorkspaceDocument) => frameAround(memberBoxes(d, d.sets![0], reach)!);
  /** Its right side dragged to x. */
  const right = (doc: DocumentStore<WorkspaceDocument>, x: number) => doc.edit("size", (d) => setSized(d, 1, "e", { ...frameOf(d), x1: x }, reach));

  it("is sized by its sides where its frame is its members' room, and a chemist's set holding nothing too; one holding a table is not", () => {
    const doc = two();
    expect(sizedByHand(doc.getState().sets![0])).toBe(true);
    expect(sizedByHand({ id: 9, x0: 0, y0: 0, x1: 1, y1: 1 })).toBe(true);
    expect(sizedByHand({ id: 9, x0: 0, y0: 0, x1: 1, y1: 1, made: { step: 2, exit: "out" } })).toBe(false);
    expect(sizedByHand({ id: 9, x0: 0, y0: 0, x1: 1, y1: 1, table: { columns: [], rows: [] } as never })).toBe(false);
  });

  it("keeps a side dragged out where it was put, the others its members' room", () => {
    const doc = two();
    const r = room(doc.getState());
    right(doc, r.x1 + 5);
    close(frameOf(doc.getState()), { ...r, x1: r.x1 + 5 });
    expect(doc.getState().sets![0].sized).toEqual({ x1: 0 });
  });

  it("never goes inside its members' room: a side dragged in stops there, held no more", () => {
    const doc = two();
    const r = room(doc.getState());
    right(doc, r.x1 + 5);
    right(doc, r.x1 - 3);
    close(frameOf(doc.getState()), r);
    expect(doc.getState().sets![0].sized).toBeUndefined();
    // (the left side and a corner the same: the bottom-left corner dragged up and right, into the members)
    doc.edit("size", (d) => setSized(d, 1, "sw", { ...frameOf(d), x0: r.x0 + 2, y0: r.y0 + 2 }, reach));
    close(frameOf(doc.getState()), r);
  });

  it("keeps the side given when a member is deleted, and as the document settles and the pointer is let go", () => {
    const doc = two();
    const r = room(doc.getState());
    right(doc, r.x1 + 5);
    doc.edit("delete", (d) => removeMolecule3d(d, 2));
    const after = room(doc.getState());
    expect(after.x1).toBeLessThan(r.x1);
    close(frameOf(doc.getState()), { ...after, x1: r.x1 + 5 });
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    close(frameOf(doc.getState()), { ...after, x1: r.x1 + 5 });
    // (and as a workspace opens: fitted with no edit before it)
    close(frameOf(framesFitted(doc.getState(), undefined, reach)), { ...after, x1: r.x1 + 5 });
  });

  it("grows round a member that comes to need more, and goes back to the side given as it needs less again", () => {
    const doc = two();
    const r = room(doc.getState());
    right(doc, r.x1 + 2);
    const down = doc.getState();
    doc.edit("drag", (d) => moveMolecule3d(d, 2, { x: 7.5, y: 0 }));
    doc.edit("let go", (d) => framesSettled(d, down, reach));
    const grown = room(doc.getState());
    expect(grown.x1).toBeGreaterThan(r.x1 + 2);
    close(frameOf(doc.getState()), grown);
    const back = doc.getState();
    doc.edit("drag", (d) => moveMolecule3d(d, 2, { x: 4, y: 0 }));
    doc.edit("let go", (d) => framesSettled(d, back, reach));
    close(frameOf(doc.getState()), { ...r, x1: r.x1 + 2 });
  });

  it("takes the size given along as the set is dragged by its tab", () => {
    const doc = two();
    const r = room(doc.getState());
    right(doc, r.x1 + 5);
    doc.edit("move", (d) => moveSet(d, 1, 3, -7));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    close(frameOf(doc.getState()), { x0: r.x0 + 3, x1: r.x1 + 8, y0: r.y0 - 7, y1: r.y1 - 7 });
  });

  it("sized out over a thing no set holds takes it not in: it is eased out as the pointer is let go, as a growing frame eases it", () => {
    const doc = two({ x: 12, y: 0 });
    const r = room(doc.getState());
    expect(r.x1).toBeLessThan(12 - R);
    const down = doc.getState();
    right(doc, 14);
    doc.edit("let go", (d) => framesSettled(d, down, reach));
    const d = doc.getState();
    expect(d.sets![0].members).toHaveLength(2);
    expect(frameOf(d).x1).toBeCloseTo(14, 9);
    // (just outside it, the padding from its edge, on the nearer side)
    expect(at(d, 3).x - R).toBeCloseTo(14 + SET_PAD, 9);
  });

  it("pushes another set's frame away as a growing frame does", () => {
    const doc = two();
    doc.edit("place", (d) => addMolecule3d(d, mol(2, -12)));
    doc.edit("set", (d) => addSet(d, { x0: -2, y0: -15, x1: 6, y1: -9 }));
    doc.edit("fit", (d) => framesSettled(d, d, reach));
    const below = frameOf(doc.getState(), 2);
    const down = doc.getState();
    doc.edit("size", (d) => setSized(d, 1, "s", { ...frameOf(d), y0: below.y1 - 2 }, reach));
    doc.edit("let go", (d) => framesSettled(d, down, reach));
    const d = doc.getState();
    expect(frameOf(d).y0).toBeCloseTo(below.y1 - 2, 9);
    expect(frameOf(d, 2).y1).toBeCloseTo(below.y1 - 2 - BETWEEN, 9);
  });
});
