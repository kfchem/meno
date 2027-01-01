// A ring bound face-on whose substituent holds on to another metal, or to the other ring: pasted as SMILES, then cleaned up, one drawing.
import { describe, expect, it, vi } from "vitest";
import { labelSetOf, layoutMolecule, markCircle, placeLabel } from "../../../../lib/chem/layout2d";
import { chemistry } from "../../../../lib/chem/molecule";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { arrangementMarked } from "../utils/arrangement";
import { cleanUp } from "./cleanUp";
import { layoutJob } from "./engineLayout";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { apart, same } from "./testdata/oneDrawing";
import { measured } from "../../../../testing/timeouts";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;

/** `m` on a page of its own after the Clean-up key, pressed `times` times: the drawing after each. */
async function keyed(m: Model, times: number): Promise<Model[]> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const out: Model[] = [];
  for (let i = 0; i < times; i++) {
    await cleanUp(store);
    out.push(store.getState().model);
  }
  return out;
}

/** Each metal's rings bound face-on, by their centres seen from it: how far each is, and the angle between two, in degrees. */
function sandwiches(m: Model): { far: number[]; angle: number }[] {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const of = new Map<number, { x: number; y: number }[]>();
  for (const b of m.bonds) {
    if ((b.endpoints?.length ?? 0) < 5) continue;
    const [metal, star] = at.get(b.a)!.el === "*" ? [b.b, b.a] : [b.a, b.b];
    of.set(metal, [...(of.get(metal) ?? []), { x: at.get(star)!.x - at.get(metal)!.x, y: at.get(star)!.y - at.get(metal)!.y }]);
  }
  return [...of.values()].flatMap((v) => {
    if (v.length !== 2) return [];
    const far = v.map((p) => Math.hypot(p.x, p.y));
    const cos = (v[0].x * v[1].x + v[0].y * v[1].y) / (far[0] * far[1]);
    return [{ far, angle: (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI }];
  });
}

// (each ring's double bonds written one way round or the other, as a SMILES may)
const PH = "c%20ccccc%20";
const dichloride = (metal: string) =>
  `[Cl][${metal}]1([Cl])P(${PH})(${PH})[C]23[CH]4=[CH]5[Fe]426789%10([CH]2[CH]6=[CH]7[CH]8=[C]29P1(${PH})${PH})[CH]5=[CH]%103`;
const CASES: [string, string, number | null][] = [
  ["PdCl2(dppf)", dichloride("Pd"), 180],
  ["(dppf)NiCl2", dichloride("Ni"), 180],
  ["ferrocene", "[Fe]%12%13%14%15%16%18%19%20%21%22.[CH]%11%12=[CH]%13[CH]%14=[CH]%15[CH]%11%16.[CH]%17%18[CH]%19=[CH]%20[CH]%21=[CH]%17%22", 180],
  ["(CH2CH2)(Cp)2ZrCl2", "[Zr]%13%14%15%16%17%19%20%21%22%23(Cl)Cl.[C]%12%13(CC%11)[CH]%14[CH]%15[CH]%16[CH]%12%17.[C]%11%18%19[CH]%20[CH]%21[CH]%22[CH]%18%23", 140],
  ["[3]ferrocenophane", "[Fe]%13%14%15%16%17%19%20%21%22%23.[C]%12%13(CCC%11)[CH]%14[CH]%15[CH]%16[CH]%12%17.[C]%11%18%19[CH]%20[CH]%21[CH]%22[CH]%18%23", 180],
  ["[(p-cymene)RuCl(en)]+", "[Ru+]%13%14%15%16%17%18%11(Cl)[NH2]CC[NH2]%11.[C]%12%13(C(C)C)[CH]%14[CH]%15[C]%16(C)[CH]%17[CH]%12%18", null],
];

/** How near each charge's circle comes to the drawing's other ink - a bond's line, a ring's near edge - as a share of the circle's own radius: under 1 where they meet. */
function chargesClear(m: Model): number[] {
  const opts = editorLayoutOptions(style, { minLinePx: 0, ownCuts: false });
  const atoms = m.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, el: a.el, ...chemistry(a), ...(a.z != null ? { z: a.z } : {}) }));
  const drawing = layoutMolecule(atoms, layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i]))), opts, 40);
  return drawing.texts.flatMap((t) =>
    placeLabel(t, opts.fontPx, labelSetOf(opts)).flatMap((run) => {
      if (run.mark !== "charge") return [];
      const { c, r } = markCircle(run);
      const off = (p: { x: number; y: number }, q: { x: number; y: number }) => {
        const [dx, dy] = [q.x - p.x, q.y - p.y];
        const u = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(c.x - p.x - u * dx, c.y - p.y - u * dy);
      };
      // (its own circle and sign, which lie within it, are not the other ink)
      const own = (points: { x: number; y: number }[]) => points.every((p) => Math.hypot(p.x - c.x, p.y - c.y) < r * 1.2);
      const lines = drawing.lines.flatMap((l) => {
        const [p, q] = [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }];
        return own([p, q]) ? [] : [off(p, q)];
      });
      const edges = drawing.polys.flatMap((p) => (own(p.points) ? [] : p.points.map((q, k) => off(q, p.points[(k + 1) % p.points.length]))));
      return [Math.min(...lines, ...edges) / r];
    }),
  );
}

describe("a complex written with its charges", () => {
  it("PdCl2(dppf), its P+ and its Pd2-: no charge runs into a ring or a bond, pasted or cleaned up", async () => {
    const charged = dichloride("Pd-2").replace(/\)P\(/, ")[P+](").replace(/P1\(/, "[P+]1(");
    const P = await placed(charged);
    const [once] = await keyed(P, 1);
    for (const m of [P, once]) {
      const near = chargesClear(m);
      // (the two P+: the Pd's 2- is written plainly)
      expect(near).toHaveLength(2);
      expect(Math.min(...near)).toBeGreaterThan(1);
    }
  }, measured(5_050));
});

describe("a ring bound face-on and bridged, pasted as SMILES and cleaned up", () => {
  for (const [name, smiles, angle] of CASES)
    it(`is one drawing three times, its rings one above the other: ${name}`, async () => {
      const P = await placed(smiles);
      const [once, twice] = await keyed(P, 2);
      expect(apart(P, once).move).toBeLessThan(1e-6);
      expect([same(apart(P, once)), same(apart(once, twice))]).toEqual([true, true]);
      for (const m of [P, once, twice]) {
        const s = sandwiches(m);
        expect(s).toHaveLength(angle == null ? 0 : 1);
        for (const { far, angle: seen } of s) {
          expect(Math.abs(far[0] - far[1])).toBeLessThan(1e-6);
          expect(Math.round(seen)).toBe(angle);
        }
      }
    }, 60_000);

  it("is one ligand's two donors at the metal it closes on, its ferrocene turned with them: two Cl drawn the other way round", async () => {
    // (the two Cl changed over by hand: the engine's drawing then has each P across from the other Cl than the page has, and one of the
    //  two is put right - the Cl's, never one P with its ring and not the iron)
    const P = await placed(dichloride("Pd"));
    const [p, q] = P.atoms.filter((a) => a.el === "Cl");
    const over: Model = { ...P, atoms: P.atoms.map((a) => (a.id === p.id ? { ...a, x: q.x, y: q.y } : a.id === q.id ? { ...a, x: p.x, y: p.y } : a)) };
    const [once, twice] = await keyed(over, 2);
    // (each Cl at the length its own label asks: a sixth of a bond, and nothing else moved)
    expect(apart(over, once).move).toBeLessThan(0.2);
    expect(same(apart(once, twice))).toBe(true);
    const [{ far, angle }] = sandwiches(once);
    expect([Math.abs(far[0] - far[1]) < 1e-6, Math.round(angle)]).toEqual([true, 180]);
    // (and none is marked as an arrangement nobody gave: a chelate's two donors are side by side)
    expect([P, once].map((m) => m.atoms.filter((a) => arrangementMarked(a, m.atoms, m.bonds)).map((a) => a.el))).toEqual([[], []]);
  }, 60_000);

  it("has the same hydrogens to the engine bound atom by atom and by one bond to its centre", async () => {
    const P = await placed(CASES[2][1]);
    const rings = P.bonds.flatMap((b) => b.endpoints ?? []);
    const job = layoutJob(P);
    expect(rings.map((id) => job.input.atoms[job.ids.indexOf(id)].hs)).toEqual(rings.map(() => 1));
  });
});
