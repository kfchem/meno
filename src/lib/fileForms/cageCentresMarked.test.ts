/**
 * Cages saved in the form before their stereocentres on rings that look flat were marked (docs/FILE-IO.md, *Files saved by earlier
 * builds*), each as an earlier Meno saved it - its places, depths and the configurations it kept - and the marks it is opened with, worked
 * out by hand: seen from the front, three bonds going round to the left with the group on a wedge are of one sense, on hashes of the other.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { cageCentresMarked } from "./cageCentresMarked";
import { inCurrentForm, RECORD, WORKSPACE, type SavedData } from "./index";
import { groupDepths } from "../layout/drawn";
import { sixRingDrawn } from "../chem/perception/projection/recognise";
import { identityOfDrawn } from "../../ui/features/Workspace/chem/identityOf";
import { readingOf } from "../../ui/features/Workspace/configuration/changes";
import { keptFrom, withKept } from "../../ui/features/Workspace/configuration/kept";
import { createWorkspaceDocument } from "../../ui/features/Workspace/document";
import { flatsGivenBack } from "../../ui/features/Workspace/projections/flatAgain";
import { chairsOn } from "../../ui/features/Workspace/projections/onRings";
import { connectStoreToDocument, createEditorStore } from "../../ui/features/Workspace/store";
import type { Model } from "../../ui/features/Workspace/store/types";
import { readRecord } from "../../ui/features/Workspace/utils/copyPaste";
import { ringsOf } from "../../ui/features/Workspace/utils/rings";
import { drawnFromSmiles } from "../../ui/features/Workspace/utils/smilesDrawn";
import { readWorkspace, workspaceText } from "../../ui/features/Workspace/utils/workspace";

/** An atom as listed below: its element, x, y, depth (null: none), and at a stereocentre shown by the drawing the configuration kept. */
type Row = [el: string, x: number, y: number, z: number | null, neighbours?: number[], sense?: 1 | -1];
type SavedAtom = { id: number; x: number; y: number; el: string; z?: number; stereoCentre?: boolean; config?: { set: { neighbours: number[]; sense: number } }; flatKept?: Record<string, unknown>[] };
type SavedBond = { id: number; a: number; b: number; order: number; stereo?: string; narrow?: number; display?: string; flatKept?: Record<string, unknown>[] };
type Saved = { atoms: SavedAtom[]; bonds: SavedBond[] };

/** The atoms, their ids from 1 on, and the bonds, theirs from 101 on, each "a-b" or "a=b". */
function saved(rows: readonly Row[], bonds: string): Saved {
  return {
    atoms: rows.map(([el, x, y, z, neighbours, sense], i) => ({
      id: i + 1,
      x,
      y,
      el,
      ...(z != null ? { z } : {}),
      ...(neighbours ? { ...(z != null ? { stereoCentre: true } : {}), config: { set: { neighbours, sense: sense! } } } : {}),
    })),
    bonds: bonds.split(" ").map((b, i) => {
      const [p, q] = b.split(/[-=]/).map(Number);
      return { id: 101 + i, a: p, b: q, order: b.includes("=") ? 2 : 1 };
    }),
  };
}

/** Tetrodotoxin, its nine centres shown by the drawing. */
const TETRODOTOXIN = saved(
  [
    ["C", -4.944, -0.973, 0.125],
    ["C", -3.215, -1.471, 0.125, [1, 3, 11, 21], 1],
    ["C", -1.476, -1.005, 1.332, [2, 4, 16, -1], -1],
    ["C", 0.263, -1.471, 0.594, [3, 5, 9, -1], 1],
    ["C", 1.991, -0.972, 1.862, [4, 6, 20, -1], 1],
    ["N", 3.347, -2.156, 1.175],
    ["C", 4.601, -0.865, -0.596],
    ["N", 2.947, -0.152, -1.626],
    ["C", 1.163, 0.088, -0.824, [8, 4, 10, 14], 1],
    ["C", -0.576, -0.378, -2.038, [9, 11, 18, -1], -1],
    ["C", -2.315, 0.088, -1.298, [10, 2, 12, -1], -1],
    ["O", -2.315, 1.889, -0.77],
    ["C", -0.574, 2.389, 0.437, [12, 14, 16, 17], 1],
    ["C", 1.163, 1.889, -0.308, [13, 9, 15, -1], 1],
    ["O", 2.896, 2.375, -0.308],
    ["O", -1.476, 0.838, 1.861],
    ["O", -0.574, 4.189, 0.437],
    ["O", 0.328, 1.178, -2.038],
    ["N", 6.366, -0.513, -0.596],
    ["O", 0.995, -2.471, 1.862],
    ["O", -3.215, -3.271, 0.125],
    ["O", -5.378, 0.774, null],
  ],
  "1-2 2-3 3-4 4-5 5-6 6=7 7-8 8-9 4-9 9-10 10-11 2-11 11-12 12-13 13-14 9-14 14-15 13-16 3-16 13-17 10-18 7-19 5-20 2-21 1-22",
);

/** One of its stereoisomers, where the groups on atoms 5 and 10 lie, in the drawing's depth, on the other side than a mark there would say. */
const AGAINST = saved(
  [
    ["C", 4.025, 2.514, 2.394],
    ["C", 2.742, 1.251, 2.394, [1, 3, 11, 21], 1],
    ["C", 2.301, -0.111, 0.618, [2, 4, 16, -1], -1],
    ["C", 0.505, -1.606, 1.002, [3, 5, 9, -1], 1],
    ["C", 0.086, -2.55, -0.997, [4, 6, 20, -1], 1],
    ["N", -2.041, -3.268, -1.294],
    ["C", -3.671, -2.98, 0.289],
    ["N", -3.029, -1.878, 2.232],
    ["C", -1.274, -0.518, 1.825, [8, 4, 10, 14], 1],
    ["C", -0.776, 0.812, 3.59, [9, 11, 18, -1], -1],
    ["C", 0.928, 2.35, 3.152, [10, 2, 12, -1], -1],
    ["O", 0.178, 3.706, 1.479],
    ["C", -0.02, 1.72, 0.463, [12, 14, 16, 17], -1],
    ["C", -1.972, 0.945, 0.141],
    ["O", -3.64, 1.622, 0.141],
    ["O", 1.552, 1.283, -1.033],
    ["O", -0.011, -0.08, 0.463],
    ["O", -1.195, 2.562, 3.59],
    ["N", -5.368, -3.58, 0.289],
    ["O", 1.189, -3.972, -0.997],
    ["O", 3.729, -0.254, 2.394],
    ["O", 5.76, 2.034, null],
  ],
  "1-2 2-3 3-4 4-5 5-6 6=7 7-8 8-9 4-9 9-10 10-11 2-11 11-12 12-13 13-14 9-14 14-15 13-16 3-16 13-17 10-18 7-19 5-20 2-21 1-22",
);

/** 4-Methyladamantan-2-ol, its two carbons with a group shown by the drawing: a methyl on atom 2, below, an OH on atom 11, at the right. */
const ADAMANTANE = saved(
  [
    ["C", -1.359, -3.426, 0.681],
    ["C", -1.359, -1.626, 0.681, [1, 3, 7, -1], -1],
    ["C", 0.38, -1.16, 1.425],
    ["C", 2.119, -1.626, 0.217],
    ["C", 1.219, -0.067, -1.208],
    ["C", -0.52, -0.533, -1.952],
    ["C", -2.259, -0.067, -0.743, [6, 2, 8, -1], -1],
    ["C", -2.259, 1.733, -0.217],
    ["C", -0.52, 2.199, 0.527, [8, 10, 11, -1], -1],
    ["C", 0.38, 0.64, 1.952],
    ["C", 1.219, 1.733, -0.681, [9, 5, 12, -1], 1],
    ["O", 2.958, 2.199, -0.681],
  ],
  "1-2 2-3 3-4 4-5 5-6 6-7 2-7 7-8 8-9 9-10 3-10 9-11 5-11 11-12",
);

/** A bridged tricycle drawn by hand, the edge nearest the viewer bold, no depth saved: atom 8 with a methyl, atom 12 with an OH. */
const BY_HAND: Saved = (() => {
  const s = saved(
    [
      ["C", 1.223, 3.197, null],
      ["C", 1.694, 1.459, null],
      ["C", 1.694, -0.342, null, [2, 4, 11, -1], -1],
      ["C", 2.594, -1.9, null],
      ["C", 0.855, -1.435, null, [4, 6, 12, -1], -1],
      ["C", 0.855, 0.365, null],
      ["C", -0.046, 1.922, null, [6, 1, 8, -1], -1],
      ["C", -1.783, 1.458, null, [7, 9, 10, -1], 1],
      ["C", -3.492, 2.026, null],
      ["C", -1.783, -0.342, null, [8, 11, 12, -1], -1],
      ["C", -0.045, -0.807, null],
      ["C", -0.883, -1.9, null, [10, 5, 13, -1], 1],
      ["O", -0.883, -3.7, null],
    ],
    "1-2 2-3 3-4 4-5 5-6 6-7 1-7 7-8 8-9 8-10 10-11 3-11 10-12 5-12 12-13",
  );
  return { ...s, bonds: s.bonds.map((b) => (b.a === 5 && b.b === 6 ? { ...b, display: "bold" } : b)) };
})();

const quarter = (a: SavedAtom): SavedAtom => ({ ...a, x: -a.y, y: a.x });
const workspace = (s: Saved) => ({ ...s, format: WORKSPACE, version: 5 });
const converted = (s: Saved): Saved => cageCentresMarked(s as unknown as SavedData) as unknown as Saved;
/** The marks of a drawing, each "centre>end up" or "centre>end down", and the centres still said to be shown by the drawing. */
const marksOf = (s: Saved) => s.bonds.flatMap((b) => (b.stereo ? [`${b.narrow}>${b.a === b.narrow ? b.b : b.a} ${b.stereo}`] : []));
const shownOf = (s: Saved) => s.atoms.flatMap((a) => (a.stereoCentre ? [a.id] : []));
/** The compound a drawing keeps: its identity, the configurations it keeps read. */
const kept = (s: Saved) => identityOfDrawn({ atoms: s.atoms.map(({ flatKept: _f, ...a }) => a), bonds: s.bonds } as unknown as Model).text;
/** The compound it states by itself, nothing it keeps read. */
const stated = (s: Saved) =>
  identityOfDrawn({ atoms: s.atoms.map(({ config: _c, flatKept: _f, ...a }) => a), bonds: s.bonds.map(({ flatKept: _f, ...b }) => b) } as unknown as Model).text;
function openedOf(s: Saved): Model {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(JSON.stringify(workspace(s)))!, true);
  return store.getState().model;
}

describe("a cage saved with every stereocentre shown by the drawing", () => {
  it("tetrodotoxin: a wedge on the OH beside its flat six-ring and one on the OH of the ring fused on its cage, neither flat nor a chair; the other seven centres as they were", () => {
    const now = converted(TETRODOTOXIN);
    expect(marksOf(TETRODOTOXIN)).toEqual([]);
    expect(marksOf(now)).toEqual(["14>15 up", "5>20 up"]);
    expect(shownOf(now)).toEqual([2, 3, 4, 9, 10, 11, 13]);
    expect(stated(now)).toBe(kept(TETRODOTOXIN));
  });

  it("4-methyladamantan-2-ol: a wedge to the OH, on two rings, one flat and one a chair standing up; none to the methyl, on a chair lying", () => {
    const now = converted(ADAMANTANE);
    expect(marksOf(now)).toEqual(["11>12 up"]);
    expect(shownOf(now)).toEqual([2, 7, 9]);
    expect(stated(now)).toBe(kept(ADAMANTANE));
    // (no atom moved, nothing else of it changed)
    expect(now.atoms.map(({ stereoCentre: _s, ...a }) => a)).toEqual(ADAMANTANE.atoms.map(({ stereoCentre: _s, ...a }) => a));
    expect(now.bonds.map(({ stereo: _s, narrow: _n, ...b }) => b)).toEqual(ADAMANTANE.bonds);
  });

  it("the mark is on the group, not on an H drawn beside it", () => {
    const s: Saved = {
      atoms: [...ADAMANTANE.atoms.map((a) => (a.id === 11 ? { ...a, config: { set: { neighbours: [13, 9, 5, 12], sense: -1 } } } : a)), { id: 13, x: 1.4, y: 3.5, el: "H" }],
      bonds: [{ id: 100, a: 11, b: 13, order: 1 }, ...ADAMANTANE.bonds],
    };
    const now = converted(s);
    expect(marksOf(now)).toEqual(["11>12 up"]);
    expect(stated(now)).toBe(kept(s));
    expect(stated(now)).toBe(kept(ADAMANTANE));
  });

  it("opened from a file and pasted from a copy: the same marks, the same compound", () => {
    for (const s of [TETRODOTOXIN, ADAMANTANE, AGAINST, BY_HAND]) {
      const page = openedOf(s) as unknown as Saved;
      expect(marksOf(page)).toEqual(marksOf(converted(s)));
      expect(shownOf(page)).toEqual(shownOf(converted(s)));
      expect(stated(page)).toBe(kept(s));
      const copy = readRecord(JSON.stringify({ format: RECORD, version: 3, ...s }))!;
      expect(marksOf(copy as unknown as Saved)).toEqual(marksOf(converted(s)));
      expect(stated(copy as unknown as Saved)).toBe(kept(s));
    }
  });

  it("is converted once, on a copy: the data given is left as it was", () => {
    const before = structuredClone(ADAMANTANE);
    const r = inCurrentForm(workspace(ADAMANTANE), WORKSPACE);
    if ("problem" in r) throw new Error(r.problem);
    expect(ADAMANTANE).toEqual(before);
    expect(inCurrentForm(r.data, WORKSPACE)).toEqual({ data: r.data });
    expect(converted(r.data as unknown as Saved)).toBe(r.data);
  });
});

describe("a cage as it lies on its page", () => {
  it("turned by 90 degrees before it was saved: its chairs change places - hashes to the methyl, none to the OH", () => {
    const turned = { ...ADAMANTANE, atoms: ADAMANTANE.atoms.map(quarter) };
    const now = converted(turned);
    expect(marksOf(now)).toEqual(["2>1 down"]);
    expect(shownOf(now)).toEqual([7, 9, 11]);
    expect(stated(now)).toBe(kept(ADAMANTANE));
  });
});

describe("a centre left as it was, read as before", () => {
  it("one that keeps no configuration", () => {
    const s = { ...ADAMANTANE, atoms: ADAMANTANE.atoms.map((a) => (a.id === 11 ? (({ config: _c, ...rest }) => rest)(a) : a)) };
    expect(converted(s)).toBe(s);
    expect(stated(openedOf(s) as unknown as Saved)).toBe(kept(ADAMANTANE));
  });

  it("one whose mark would point against the side its group is drawn on", () => {
    const now = converted(AGAINST);
    expect(marksOf(now)).toEqual(["2>1 down", "2>21 up"]);
    expect(shownOf(now)).toEqual([3, 4, 5, 9, 10, 11, 13]);
  });

  it("one whose group leaves the page by less than 10 degrees by its own two ring bonds: its cage may lean it the other way, and does here", () => {
    // (another stereoisomer of tetrodotoxin, its OH at atom 5: hashes there would say what is kept, and the whole cage puts the OH in front)
    const s = saved(
      [
        ["C", -5.0, -1.135, 0.125],
        ["C", -3.27, -1.633, 0.125, [1, 3, 11, 21], 1],
        ["C", -1.531, -1.167, 1.332, [2, 4, 16, -1], -1],
        ["C", 0.207, -1.633, 0.594, [3, 5, 9, -1], 1],
        ["C", 1.936, -1.133, 1.862, [4, 6, 20, -1], -1],
        ["N", 3.291, -2.318, 1.175],
        ["C", 4.545, -1.026, -0.596],
        ["N", 2.892, -0.314, -1.626],
        ["C", 1.107, -0.074, -0.824, [8, 4, 10, 14], 1],
        ["C", -0.631, -0.54, -2.038, [9, 11, 18, -1], -1],
        ["C", -2.37, -0.074, -1.298, [10, 2, 12, -1], -1],
        ["O", -2.37, 1.727, -0.77],
        ["C", -0.63, 2.227, 0.437, [12, 14, 16, 17], 1],
        ["C", 1.107, 1.727, -0.308, [13, 9, 15, -1], 1],
        ["O", 2.84, 2.214, -0.308],
        ["O", -1.531, 0.676, 1.861],
        ["O", -0.63, 4.027, 0.437],
        ["O", 0.273, 1.017, -2.038],
        ["N", 6.311, -0.675, -0.596],
        ["O", 2.155, 0.925, 1.862],
        ["O", -3.27, -3.433, 0.125],
        ["O", -5.433, 0.612, null],
      ],
      "1-2 2-3 3-4 4-5 5-6 6=7 7-8 8-9 4-9 9-10 10-11 2-11 11-12 12-13 13-14 9-14 14-15 13-16 3-16 13-17 10-18 7-19 5-20 2-21 1-22",
    );
    const inCage = s.atoms.map(({ id: _id, z, stereoCentre, ...a }) => ({ ...a, hs: 1, ...(a.x !== s.atoms[19].x ? { z, centre: stereoCentre } : {}) }));
    const oh = groupDepths(inCage, s.bonds.map((b) => ({ a: b.a - 1, b: b.b - 1, order: b.order }))).get(19)!;
    expect(oh).toBeGreaterThan(s.atoms[4].z!);
    const now = converted(s);
    expect(marksOf(now)).toEqual(["14>15 up"]);
    expect(shownOf(now)).toContain(5);
    expect(stated(now)).toBe(kept(s));
  });

  it("one whose group is drawn along one of its ring bonds, where a mark says nothing", () => {
    const s = { ...ADAMANTANE, atoms: ADAMANTANE.atoms.map((a) => (a.id === 12 ? { ...a, x: 1.376, y: -0.06 } : a)) };
    expect(converted(s)).toBe(s);
  });

  it("one with a wavy bond, a bond drawn bold, a dative or a double bond to its group", () => {
    for (const more of [{ stereo: "either", narrow: 11 }, { display: "bold" }, { dative: true }, { order: 2 }]) {
      const s = { ...ADAMANTANE, bonds: ADAMANTANE.bonds.map((b) => (b.b === 12 ? { ...b, ...more } : b)) };
      expect(converted(s)).toBe(s);
    }
  });

  it("one of a ring drawn in depth with a bridge drawn on it flat", () => {
    const s = { ...ADAMANTANE, atoms: ADAMANTANE.atoms.map((a) => (a.id === 10 ? (({ z: _z, ...rest }) => rest)(a) : a)) };
    expect(converted(s)).toBe(s);
  });
});

describe("a ring system with depth that is no cage", () => {
  it("one on boats of the cage itself seen from the side, neither flat nor chairs: 2,5-dimethylquinuclidine", () => {
    const s = saved(
      [
        ["C", 2.416, 0.737, 1.732],
        ["C", 0.618, 0.659, 1.732, [1, 3, 7, -1], -1],
        ["C", -0.282, 2.218, 0.553],
        ["N", -0.282, 0.418, -1.088],
        ["C", 1.457, -0.048, -1.627],
        ["C", 2.357, -1.607, -0.37],
        ["C", 0.618, -1.141, 0.907, [6, 2, 8, -1], -1],
        ["C", -1.121, -1.607, 0.02],
        ["C", -2.021, -0.048, -0.97, [8, 4, 10, -1], 1],
        ["C", -3.759, 0.418, -0.97],
      ],
      "1-2 2-3 3-4 4-5 5-6 6-7 2-7 7-8 8-9 4-9 9-10",
    );
    expect([[2, 3, 4, 5, 6, 7], [2, 3, 4, 9, 8, 7]].map((r) => sixRingDrawn(r.map((id) => s.atoms[id - 1])))).toEqual(["other", "other"]);
    expect(converted(s)).toBe(s);
  });

  it("two rings that share one bond, both drawn flat: left as it was, whichever way its group lies", () => {
    const [w, h] = [0.866 * 1.8, 0.9];
    const rows = (sense: 1 | -1): Row[] => [
      ["C", 0, 2 * h, 0],
      ["C", w, h, 1, [1, 3, 11, -1], sense],
      ["C", w, -h, 0],
      ["C", 0, -2 * h, 1],
      ["C", -w, -h, 0],
      ["C", -w, h, 1],
      ["C", -2 * w, 2 * h, 0],
      ["C", -3 * w, h, 1],
      ["C", -3 * w, -h, 0],
      ["C", -2 * w, -2 * h, 1],
      ["O", 2 * w, 2 * h, 1],
    ];
    for (const sense of [1, -1] as const) {
      const s = saved(rows(sense), "1-2 2-3 3-4 4-5 5-6 1-6 6-7 7-8 8-9 9-10 5-10 2-11");
      expect(converted(s)).toBe(s);
    }
  });
});

describe("a centre with a mark already", () => {
  const marked = (stereo: "up" | "down"): Saved => ({ ...ADAMANTANE, bonds: ADAMANTANE.bonds.map((b) => (b.b === 12 ? { ...b, stereo, narrow: 11 } : b)) });
  it("that says what it keeps: shown by the mark, no longer by the drawing", () => {
    const now = converted(marked("up"));
    expect(marksOf(now)).toEqual(["11>12 up"]);
    expect(shownOf(now)).toEqual([2, 7, 9]);
  });
  it("that says the other: left as it was", () => {
    const s = marked("down");
    expect(converted(s)).toBe(s);
  });
});

describe("a cage drawn by hand with its near edge bold", () => {
  it("gets the mark its reading was saved with, where its ring looks flat", () => {
    const now = converted(BY_HAND);
    expect(marksOf(now)).toEqual(["8>9 up"]);
    expect(stated(now)).toBe(kept(BY_HAND));
  });
  it("gets one on a ring of six fused on its side where that ring is drawn neither flat nor as a chair; none where it is a chair stood on its end", () => {
    // (fused on the bond 1-2: 1, 2, 14, 15, 16, 17, an OH on 15; the corner 17 as given, turned in as 14 is, or turned out)
    const fused = (corner: Row): Saved => {
      const more: Row[] = [["C", 1.85, 3.08, null], ["C", 3.66, 4.92, null, [14, 16, 18, -1], 1], ["C", 3.19, 6.66, null], corner, ["O", 5.4, 4.6, null]];
      const rows = BY_HAND.atoms.map((a): Row => [a.el, a.x, a.y, null, a.config?.set.neighbours, a.config?.set.sense as 1 | -1 | undefined]);
      const s = saved([...rows, ...more], `${BY_HAND.bonds.map((b) => `${b.a}-${b.b}`).join(" ")} 2-14 14-15 15-16 16-17 1-17 15-18`);
      return { ...s, bonds: s.bonds.map((b) => (b.a === 5 && b.b === 6 ? { ...b, display: "bold" } : b)) };
    };
    const form = (s: Saved) => sixRingDrawn([1, 2, 14, 15, 16, 17].map((id) => s.atoms[id - 1]));
    const upright = fused(["C", 3.04, 5.04, null]);
    expect(form(upright)).toBe("upright chair");
    expect(marksOf(converted(upright))).toEqual(["8>9 up"]);
    const aslant = fused(["C", 1.6, 5, null]);
    expect(form(aslant)).toBe("other");
    expect(marksOf(converted(aslant))).toEqual(["8>9 up", "15>18 down"]);
  });

  it("with no bold edge, nothing was read from its depth: left as it was", () => {
    const s = { ...BY_HAND, bonds: BY_HAND.bonds.map(({ display: _d, ...b }) => b) };
    expect(converted(s)).toBe(s);
  });
  it("with a depth saved, an atom not said to be shown by the drawing states nothing by its plain bond: left as it was", () => {
    const s = { ...BY_HAND, atoms: BY_HAND.atoms.map((a, i) => ({ ...a, z: [0, 1, 0.5, 1, 1.5, 1.5, 0.5, 0, 0, 0, 0.5, 1, 1][i] })) };
    expect(converted(s)).toBe(s);
  });
});

describe("a flat drawing remembered under a chair", () => {
  // two 4-methyladamantan-2-yls on a cyclohexane-1,4-diol's two O: drawn as a chair, the ring takes one cage along with it, so that the
  // flat drawing remembers where that cage was
  const HUNG = "C[C@@H]1C2CC3C[C@@H]1C[C@@H](C2)[C@@H]3O[C@H]4CC[C@@H](CC4)O[C@@H]5C6CC7C[C@H]5C[C@H](C6)[C@@H]7C";
  /** The page with the ring drawn as a chair, as this Meno saves it. */
  const drawn = (quarterTurn = false) => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const typed = drawnFromSmiles(HUNG);
    store.getState().pasteModel(withKept(typed, new Set(typed.atoms.map((a) => a.id)), keptFrom(typed, readingOf(typed))));
    const m = store.getState().model;
    const flat = ringsOf(m).filter((r) => r.ids.length === 6 && r.ids.every((id) => m.atoms.find((a) => a.id === id)!.z == null));
    const made = chairsOn(m, flat.map((r) => r.ids));
    if (!made || "refused" in made) throw new Error("no chair");
    expect(store.getState().drawAsChair(made)).toBeNull();
    if (quarterTurn) {
      const g = store.getState();
      g.moveAtoms(g.model.atoms.map(({ id, x, y }) => ({ id, x: -y, y: x })), "turn");
    }
    return { saved: JSON.parse(workspaceText(store.getState())) as Saved, rings: flat.map((r) => r.ids) };
  };
  /** The same as an earlier Meno saved it: each centre of a cage marked, on the page or in the drawing remembered, shown by the drawing instead. */
  const before = (now: Saved): Saved => {
    const s = structuredClone(now);
    const at = new Map(s.atoms.map((a) => [a.id, a]));
    const wasOf = (id: number) => at.get(id)!.flatKept?.[0].was as { z?: number; stereoCentre?: boolean } | undefined;
    const holder = s.atoms.flatMap((a) => a.flatKept ?? []).find((e) => e.chair) as { chair: { bonds: number } };
    for (const b of s.bonds) {
      const own = b.flatKept?.[0];
      const onPage = b.stereo && at.get(b.narrow!)!.z != null ? b.narrow! : null;
      const then = own ? (own.stereo ? (own.narrow === "a" ? b.a : b.b) : null) : onPage;
      if (then != null && wasOf(then)?.z != null) wasOf(then)!.stereoCentre = true;
      if (own && (then != null ? wasOf(then)?.z != null : onPage != null)) {
        delete b.flatKept;
        holder.chair.bonds--;
      }
      if (onPage == null) continue;
      at.get(onPage)!.stereoCentre = true;
      delete b.stereo;
      delete b.narrow;
    }
    return s;
  };

  it("has its cage's centres marked as it lay, those on the page as they lie: what this Meno saves of the same drawing", () => {
    const { saved: now } = drawn();
    const old = before(now);
    expect([marksOf(old), marksOf(now)]).toEqual([[], ["11>12 up", "20>19 down"]]);
    expect(converted(old)).toEqual(now);
  });

  it("is given back whole, marked as it lay - the page turned a quarter round since, its own marks as its cages lie now", () => {
    for (const turnedSince of [false, true]) {
      const { saved: now, rings } = drawn(turnedSince);
      const page = openedOf(before(now));
      expect(marksOf(page as unknown as Saved)).toEqual(["11>12 up", turnedSince ? "29>30 down" : "20>19 down"]);
      const back = flatsGivenBack(page, rings).made!;
      const flat = { atoms: page.atoms.map((a) => back.atoms.find((b) => b.id === a.id) ?? a), bonds: page.bonds.map((b) => back.bonds.find((c) => c.id === b.id) ?? b) } as unknown as Saved;
      expect(marksOf(flat)).toEqual(["11>12 up", "13>12 up", "16>19 down", "20>19 down"]);
      expect(stated(flat)).toBe(kept(now));
      expect(kept(page as unknown as Saved)).toBe(kept(now));
    }
  });
});
