// Camphor and its kin laid flat because asked (Clean up with options, *Perspective* *Flat*): the CMe2 bridge lies in front of the ring, its two
// methyls both across one ring bond. That bond is seen for one bond behind them: broken once at each methyl, a piece drawn between the two, and
// both its ends reaching their atoms - in every style.
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { buildAllPrimitives, CROSSING_LEAST_GAP } from "../../../../lib/chem/layout2d";
import { STYLE_PRESETS, styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { segmentsCross } from "../../../../lib/layout/geometry";
import { measured } from "../../../../testing/timeouts";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

async function flat(smiles: string): Promise<Model> {
  const model = drawnFromSmiles(smiles);
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 1 + Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id)) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, perspective: "flat" });
  return doc.getState().model;
}

/** The pieces the bond between two atoms, by their places in the drawing, is drawn in: from where to where along it, 0 at the one, 1 at the other; and a line's width, in its length. */
function piecesOf(m: Model, p: number, q: number, style: DrawingStyle) {
  const index = new Map(m.atoms.map((a, i) => [a.id, i]));
  const opts = editorLayoutOptions(style, { minLinePx: 0 });
  const { lines, polys } = buildAllPrimitives(m.atoms, layoutBonds(m.bonds, index), opts, 40);
  const [a, b] = [m.atoms[p], m.atoms[q]];
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const [ux, uy] = [(b.x - a.x) / l, (b.y - a.y) / l];
  const place = (s: { x: number; y: number }) => ({ along: ((s.x - a.x) * ux + (s.y - a.y) * uy) / l, off: Math.abs((s.x - a.x) * uy - (s.y - a.y) * ux) / l });
  const drawn = [...lines.map((s) => [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }]), ...polys.map((s) => s.points)].map((points) => points.map(place));
  // (a join's or a round end's few points, all at an atom, are no piece)
  const on = drawn.filter((s) => s.every((x) => x.off < 0.06 && x.along > -0.06 && x.along < 1.06) && s.some((x) => x.along > 0.05 && x.along < 0.95));
  return { width: opts.lineWidthPx / l, pieces: on.map((s) => [Math.min(...s.map((x) => x.along)), Math.max(...s.map((x) => x.along))]).sort((x, y) => x[0] - y[0]) };
}

describe("a flat cage's ring bond behind both groups on its bridge", () => {
  it.each([
    ["camphor", "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2"],
    ["borneol", "C[C@@]12CC[C@@H](C1(C)C)C[C@@H]2O"],
    ["camphorquinone", "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2=O"],
    ["7,7-dimethylnorbornane", "CC1(C)C2CCC1CC2"],
  ])("%s: in three pieces in every style, a gap at each methyl, its ends at their atoms", async (_, smiles) => {
    const m = await flat(smiles);
    const place = (id: number) => m.atoms.findIndex((a) => a.id === id);
    const bonds = m.bonds.map((b) => [place(b.a), place(b.b)] as const);
    const bridge = m.atoms.findIndex((_a, i) => bonds.filter((b) => b.includes(i)).length === 4 && bonds.filter((b) => b.includes(i) && ends(b)).length === 2);
    function ends([p, q]: readonly [number, number]) {
      return [p, q].some((i) => bonds.filter((b) => b.includes(i)).length === 1);
    }
    const methyls = bonds.filter((b) => b.includes(bridge) && ends(b));
    const over = (b: readonly [number, number]) => bonds.filter((c) => !c.some((i) => b.includes(i)) && segmentsCross(m.atoms[b[0]], m.atoms[b[1]], m.atoms[c[0]], m.atoms[c[1]]));
    // (both methyls over the one ring bond, and over nothing else)
    const behind = methyls.map(over);
    expect(behind.map((x) => x.length)).toEqual([1, 1]);
    expect(behind[0][0]).toEqual(behind[1][0]);
    for (const { id } of STYLE_PRESETS) {
      const { pieces, width } = piecesOf(m, ...behind[0][0], styleOf({ preset: id, changes: {} }));
      expect(pieces, id).toHaveLength(3);
      expect(pieces[0][0], id).toBeLessThan(0.01);
      expect(pieces[2][1], id).toBeGreaterThan(0.99);
      // (each gap a line's width clear either side of the methyl's line, or more: three widths square to it, which is 18 degrees off square to the
      //  ring bond, the cut ends slanted with it, so that between their nearest corners it is a little less; the pieces more than half of the bond)
      const slant = Math.PI / 10;
      for (const k of [0, 1]) expect(pieces[k + 1][0] - pieces[k][1], id).toBeGreaterThan(((1 + 2 * CROSSING_LEAST_GAP) / Math.cos(slant) - Math.tan(slant)) * width - 1e-6);
      expect(pieces.reduce((sum, [lo, hi]) => sum + hi - lo, 0), id).toBeGreaterThan(0.5);
    }
  }, measured(3000));
});
