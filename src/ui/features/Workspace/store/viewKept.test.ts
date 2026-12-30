/**
 * A step's results seen as what they came from (docs/WORKFLOWS.md, *Results*; workflow/run `viewKept`): a water a Filter passes through,
 * its atoms where they were, is turned as the water it came from - face-on in the Input, face-on in the Filter's set - and one the step
 * moved or made is seen as it is first seen.
 */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { setMolecules } from "../workflow/entries";
import type { Turn3D } from "./types";
import { style3dOf } from "../style3dOf";
import { reachOverFrames } from "../utils/molecule3d";
import { asItStood, firstSeen, seenAs, viewKept, viewKeptOrFirst } from "../workflow/run";
import type { SetEntry } from "../workflow/entries";
import { readWorkflow } from "../workflow/saved";
import { readWorkspace, workspaceText } from "../utils/workspace";
import "../../../../testing/runsThere";

/** Two waters in a set, wired into a Filter that keeps both; the first turned to be seen face-on. */
function page() {
  const doc = createWorkspaceDocument();
  for (const x of [0, 4])
    doc.edit("water", (d) =>
      addMolecule3d(d, {
        atoms: [
          { el: "O", x, y: 0, z: 0 },
          { el: "H", x, y: 0.76, z: 0.59 },
          { el: "H", x, y: -0.76, z: 0.59 },
        ],
        bonds: [
          { a1: 0, a2: 1, order: 1 },
          { a1: 0, a2: 2, order: 1 },
        ],
        at: { x: x - 1, y: 0 },
      }),
    );
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const input = st().addSet({ x0: -3, y0: -3, x1: 7, y1: 3 });
  const f = st().addStep("filter", "meno", 400, 0);
  st().updateStep(f, { options: { conditions: "number ≥ 1", match: "all" } });
  st().connect({ set: input }, f);
  return { st, f, doc };
}

describe("a step's results, seen as what they came from", () => {
  it("turns a water a Filter passed through as the water it came from; one never turned stays as it is first seen (found in the GUI check)", async () => {
    const { st, f } = page();
    const [first] = st().molecules3d.map((m) => m.id);
    const faceOn: Turn3D = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    st().setTurn3d(first, faceOn);
    await st().runStep(f);
    const out = setMolecules(st(), st().sets.find((b) => b.made?.step === f && b.made.exit === "out")!);
    expect(out).toHaveLength(2);
    expect(out.map((m) => st().turns3d[m.id])).toEqual([faceOn, undefined]);
  });

  it("keeps one turned by hand through every run again, and an opened file, until its source is turned: then it follows that", async () => {
    const { st, f, doc } = page();
    const [first, second] = st().molecules3d.map((m) => m.id);
    const [faceOn, mine, other]: Turn3D[] = [[Math.SQRT1_2, 0, 0, Math.SQRT1_2], [0, 0, Math.SQRT1_2, Math.SQRT1_2], [0, Math.SQRT1_2, 0, Math.SQRT1_2]];
    const setOf = () => st().sets.find((b) => b.made?.step === f && b.made.exit === "out")!;
    const turned = () => setMolecules(st(), setOf()).map((m) => st().turns3d[m.id]);
    st().setTurn3d(first, faceOn);
    await st().runStep(f);
    setMolecules(st(), setOf()).forEach((m) => st().setTurn3d(m.id, mine));
    const again = async (conditions: string) => {
      st().updateStep(f, { options: { conditions, match: "all" } });
      await st().runStep(f);
    };
    await again("number ≥ 0");
    expect(turned()).toEqual([mine, mine]);
    // (and again: what is remembered is what the source said, not the turn by hand)
    await again("number ≥ 1");
    expect(turned()).toEqual([mine, mine]);
    expect(Object.values(setOf().turnSaid!)).toEqual([faceOn, [0, 0, 0, 1]]);
    // (in the file by its molecules' places, and by their ids once opened)
    const opened = readWorkspace(workspaceText(st()))!.workflow!.sets.find((b) => b.id === setOf().id)!;
    expect(opened.turnSaid).toEqual(Object.fromEntries(opened.members!.map((m, i) => ["molecule" in m && m.molecule, [faceOn, [0, 0, 0, 1]][i]])));
    // (one that does not read is none)
    expect(readWorkflow({ sets: [{ ...setOf(), turnSaid: { 0: faceOn, 1: "no turn" } }], steps: st().steps, wires: [] })!.sets[0].turnSaid).toEqual({ 0: faceOn });
    // (one source turned: its own result follows it, the other stays)
    st().setTurn3d(second, other);
    await again("number ≥ 0");
    expect(turned()).toEqual([mine, other]);
    expect(Object.values(setOf().turnSaid!)).toEqual([faceOn]);
    st().setTurn3d(first, other);
    await again("number ≥ 1");
    expect(turned()).toEqual([other, other]);
    expect(setOf().turnSaid).toBeUndefined();
    // (undone, the run alone goes: what stood there stands as it was turned, and what the person turned is as they left it)
    doc.undo();
    expect(turned()).toEqual([mine, other]);
    expect([st().turns3d[first], st().turns3d[second]]).toEqual([other, other]);
  });
});

describe("a molecule its step gives again, turned as it stands (asItStood)", () => {
  const [A, B]: Turn3D[] = [
    [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    [0, 0, Math.SQRT1_2, Math.SQRT1_2],
  ];
  // (an O-H lying up the page, so that it is first seen turned)
  const m = (id: number, y: number) => ({ id, at: { x: 0, y: 0 }, atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0, y, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }] });
  const page = { molecules3d: [m(1, 0.96), m(2, 0.96), m(3, 0.97), m(4, 0.99)], sets: [{ id: 9, made: { step: 5, exit: "out" }, members: [{ molecule: 1 }, { molecule: 2 }, { molecule: 3 }] }, { id: 8, members: [{ molecule: 4 }] }] } as never;
  const turns: Record<number, Turn3D> = { 1: A, 2: B, 4: B };
  const stood = (ys: number[], step = 5) => asItStood(page, step, ys.map((y) => m(0, y)), (id) => turns[id]);

  it("is of the sets of that step, its atoms where they were: copies each its own, one turned to no turn so too; a new geometry is not one", () => {
    expect(stood([0.97, 0.96, 0.96])).toEqual([{ turn: undefined, said: undefined }, { turn: A, said: undefined }, { turn: B, said: undefined }]);
    expect(stood([0.98, 0.99])).toEqual([undefined, undefined]);
    expect(stood([0.96], 6)).toEqual([]);
  });

  it("is only where nothing that came in says how it is turned; new, it is as it is first seen", () => {
    const ms = [m(0, 0.96), m(0, 0.97), m(0, 0.98)];
    const first = firstSeen(ms[2]);
    expect(first).toBeDefined();
    expect(seenAs(ms, undefined, stood([0.96, 0.97, 0.98]))).toEqual([A, undefined, first]);
    expect(seenAs(ms, [B, B, B], stood([0.96, 0.97, 0.98]))).toEqual([B, B, B]);
    const came = [{ atoms: ms[0].atoms, xyz: [0, 0, 0, 0, 0.96, 0] } as unknown as SetEntry];
    expect(viewKeptOrFirst(ms, came, () => B, stood([0.96, 0.97, 0.98]))).toEqual([B, undefined, first]);
  });
});

type Box = { x0: number; x1: number; y0: number; y1: number };
const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** A chain of seven atoms along x, thin (some 11 A long on the page, 1 A tall). */
const chain = (x: number) => ({
  atoms: Array.from({ length: 7 }, (_, i) => ({ el: "C", x: x + 1.5 * i, y: (i % 2) * 0.3, z: 0 })),
  bonds: Array.from({ length: 6 }, (_, i) => ({ a1: i, a2: i + 1, order: 1 })),
});
const water = (at: number) => ({
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0, y: 0.76, z: 0.59 },
    { el: "H", x: 0, y: -0.76, z: 0.59 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  at: { x: at, y: 0 },
});

function pageOf(molecules: Parameters<typeof addMolecule3d>[1][], frame: { x0: number; y0: number; x1: number; y1: number }) {
  const doc = createWorkspaceDocument();
  for (const m of molecules) doc.edit("add", (d) => addMolecule3d(d, m));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const input = st().addSet(frame);
  const f = st().addStep("filter", "meno", 500, 0);
  st().updateStep(f, { options: { conditions: "number ≥ 1", match: "all" } });
  st().connect({ set: input }, f);
  return { st, f };
}

describe("a step's results seen as what they came from: room and copies (found in review)", () => {
  it("leaves each molecule room as it is turned: none over another, none out of the set's frame", async () => {
    const { st, f } = pageOf([0, 14, 28].map((x) => ({ ...chain(x), at: { x: x + 4, y: 0 } })), { x0: -3, y0: -6, x1: 40, y1: 6 });
    const ids = st().molecules3d.map((m) => m.id);
    const standing: Turn3D = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
    st().setTurn3d(ids[0], standing);
    st().setTurn3d(ids[1], standing);
    await st().runStep(f);
    const set = st().sets.find((b) => b.made?.step === f && b.made.exit === "out")!;
    const out = setMolecules(st(), set);
    expect(out).toHaveLength(3);
    const seen: Box[] = out.map((m) => {
      const e = reachOverFrames({ ...m, id: 0, at: { x: 0, y: 0 } } as never, style3dOf(st()), st().turns3d[m.id]);
      return { x0: m.at.x + e.x0, x1: m.at.x + e.x1, y0: m.at.y + e.y0, y1: m.at.y + e.y1 };
    });
    const hits: string[] = [];
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) if (overlap(seen[i], seen[j])) hits.push(`${i} x ${j}`);
    expect(hits).toEqual([]);
    const outside = seen.map((b, i) => (b.x0 < set.x0 || b.x1 > set.x1 || b.y0 < set.y0 || b.y1 > set.y1 ? i : -1)).filter((i) => i >= 0);
    expect(outside).toEqual([]);
  });

  it("leaves room as they are turned in the set a step puts aside too: a Filter's rest", async () => {
    const { st, f } = pageOf([0, 14, 28].map((x) => ({ ...chain(x), at: { x: x + 4, y: 0 } })), { x0: -3, y0: -6, x1: 40, y1: 6 });
    st().updateStep(f, { options: { conditions: "number > 99", match: "all" } });
    const ids = st().molecules3d.map((m) => m.id);
    const standing: Turn3D = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
    st().setTurn3d(ids[0], standing);
    st().setTurn3d(ids[1], standing);
    await st().runStep(f);
    const set = st().sets.find((b) => b.made?.step === f && b.made.exit === "rest")!;
    const rest = setMolecules(st(), set);
    expect(rest).toHaveLength(3);
    expect(rest.map((m) => st().turns3d[m.id])).toEqual([standing, standing, undefined]);
    const seen: Box[] = rest.map((m) => {
      const e = reachOverFrames({ ...m, id: 0, at: { x: 0, y: 0 } } as never, style3dOf(st()), st().turns3d[m.id]);
      return { x0: m.at.x + e.x0, x1: m.at.x + e.x1, y0: m.at.y + e.y0, y1: m.at.y + e.y1 };
    });
    const hits: string[] = [];
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) if (overlap(seen[i], seen[j])) hits.push(`${i} x ${j}`);
    expect(hits).toEqual([]);
    expect(seen.map((b, i) => (b.x0 < set.x0 || b.x1 > set.x1 || b.y0 < set.y0 || b.y1 > set.y1 ? i : -1)).filter((i) => i >= 0)).toEqual([]);
  });

  it("turns what Duplicates keeps and what it puts aside as each came, run in turns as it is", async () => {
    const { st } = pageOf([water(0), water(5)], { x0: -3, y0: -3, x1: 8, y1: 3 });
    const d = st().addStep("duplicates", "meno", 500, -400);
    st().connect({ set: st().sets.find((b) => !b.made)!.id }, d);
    const [a, b] = st().molecules3d.map((m) => m.id);
    const A: Turn3D = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    const B: Turn3D = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
    st().setTurn3d(a, A);
    st().setTurn3d(b, B);
    await st().runStep(d);
    const of = (exit: string) => setMolecules(st(), st().sets.find((x) => x.made?.step === d && x.made.exit === exit)!).map((m) => st().turns3d[m.id]);
    expect([...of("out"), ...of("rest")].sort()).toEqual([A, B].sort());
  });

  it("turns each of two identical copies as the copy it came from, not both as the first", async () => {
    const { st, f } = pageOf([water(0), water(5)], { x0: -3, y0: -3, x1: 8, y1: 3 });
    const [a, b] = st().molecules3d.map((m) => m.id);
    const A: Turn3D = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    const B: Turn3D = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
    st().setTurn3d(a, A);
    st().setTurn3d(b, B);
    await st().runStep(f);
    const out = setMolecules(st(), st().sets.find((s) => s.made?.step === f && s.made.exit === "out")!);
    expect(out.map((m) => st().turns3d[m.id])).toEqual([A, B]);
  });
});

describe("which entry a result is seen as (viewKept)", () => {
  const turn: Turn3D = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
  const entry = (els: string[], xyz: number[]): SetEntry => ({ atoms: els.map((el) => ({ el })), xyz, from: 7 }) as unknown as SetEntry;
  const molecule = (els: string[], xyz: number[], frames?: number[][]) => ({ atoms: els.map((el, i) => ({ el, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })), ...(frames ? { frames } : {}) }) as never;
  const turnOf = () => turn;

  it("takes none that a step moved, nor one of other elements or another count of atoms", () => {
    const e = entry(["O", "H"], [0, 0, 0, 0, 0.96, 0]);
    expect(viewKept([molecule(["O", "H"], [0, 0, 0, 0, 0.96, 0])], [e], turnOf)).toEqual([turn]);
    expect(viewKept([molecule(["O", "H"], [0, 0, 0, 0, 0.97, 0])], [e], turnOf)).toEqual([undefined]);
    expect(viewKept([molecule(["S", "H"], [0, 0, 0, 0, 0.96, 0])], [e], turnOf)).toEqual([undefined]);
    expect(viewKept([molecule(["O"], [0, 0, 0])], [e], turnOf)).toEqual([undefined]);
    // (a step that added an atom - an H on the end - its first atoms where they were: none)
    expect(viewKept([molecule(["O", "H", "H"], [0, 0, 0, 0, 0.96, 0, 0.9, -0.3, 0])], [e], turnOf)).toEqual([undefined]);
  });

  it("takes one whose atoms a step only listed in another order, each where it was", () => {
    const e = entry(["O", "H", "H"], [0, 0, 0, 0, 0.96, 0, 0.9, -0.3, 0]);
    expect(viewKept([molecule(["H", "O", "H"], [0.9, -0.3, 0, 0, 0, 0, 0, 0.96, 0])], [e], turnOf)).toEqual([turn]);
    // (the middle of them where it was, two atoms' places exchanged: moved)
    expect(viewKept([molecule(["H", "H", "O"], [0.9, -0.3, 0, 0, 0, 0, 0, 0.96, 0])], [e], turnOf)).toEqual([undefined]);
  });

  it("asks a molecule of several frames by its last", () => {
    const e = entry(["O", "H"], [0, 0, 0, 0, 0.96, 0]);
    expect(viewKept([molecule(["O", "H"], [9, 9, 9, 9, 9, 9], [[9, 9, 9, 9, 9, 9], [0, 0, 0, 0, 0.96, 0]])], [e], turnOf)).toEqual([turn]);
  });
});
