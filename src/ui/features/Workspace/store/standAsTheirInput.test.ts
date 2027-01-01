import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { setEntries, setMolecules } from "../workflow/entries";
import { LAID_OVER, laidOver } from "../workflow/run";
import { connectStoreToDocument, createEditorStore } from ".";
import type { Turn3D } from "./types";
import "../parts/all";

/** What a step works out stands as what came in stands on the page: seen, the atoms of the one lie on those of the other, turned and never mirrored. */

type P = [number, number, number];
type Mol = { els: string[]; at: P[]; bonds: [number, number, number][] };
const RADIAN = Math.PI / 180;
/** 1-Chloro-1-fluoroethane, one hand or the other, by usual lengths and tetrahedral angles: its methyl along x, staggered. */
function haloethane(hand: 1 | -1): Mol {
  const out = (along: 1 | -1, r: number, turn: number): P => [(along * r) / 3, r * Math.sqrt(8 / 9) * Math.cos(turn * RADIAN), r * Math.sqrt(8 / 9) * Math.sin(turn * RADIAN)];
  const methyl = [60, 180, 300].map((turn) => out(1, 1.09, turn)).map(([x, y, z]): P => [x + 1.53, y, z]);
  return {
    els: ["C", "C", "F", "Cl", "H", "H", "H", "H"],
    at: [[0, 0, 0], [1.53, 0, 0], out(-1, 1.37, 0), out(-1, 1.78, 120 * hand), out(-1, 1.09, -120 * hand), ...methyl],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [1, 5, 1], [1, 6, 1], [1, 7, 1]],
  };
}
const turned = (at: readonly P[], q: Quaternion): P[] => at.map((p) => new Vector3(...p).applyQuaternion(q).toArray() as P);

/** A page with `m` in a set, as `put` has it besides, wired into a minimisation by Meno, `turn` its turn by hand. */
async function minimised(m: Mol, put: object = {}, turn?: Turn3D) {
  const doc = createWorkspaceDocument();
  doc.edit("put", (d) =>
    addMolecule3d(d, { atoms: m.els.map((el, i) => ({ el, x: m.at[i][0], y: m.at[i][1], z: m.at[i][2] })), bonds: m.bonds.map(([a1, a2, order]) => ({ a1, a2, order })), at: { x: 0, y: 0 }, ...put } as never),
  );
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const from = st().molecules3d[0].id;
  if (turn) st().setTurn3d(from, turn);
  const set = st().addSet({ x0: -4, y0: -4, x1: 4, y1: 4 });
  const step = st().addStep("minimise", "meno", 2000, 0);
  st().connect({ set }, step);
  await st().runStep(step);
  const gave = setMolecules(st(), st().sets.find((x) => x.made?.step === step && x.made.exit === "out")!)[0];
  return { st, from, gave: gave.id };
}
/** A molecule's places as they are seen: its frame shown, turned, about its middle. */
function seen(st: Awaited<ReturnType<typeof minimised>>["st"], id: number): Vector3[] {
  const m = st().molecules3d.find((x) => x.id === id)!;
  const f = st().frames3d[id] ?? 0;
  const at = f === 0 ? m.atoms.map((a) => new Vector3(a.x, a.y, a.z ?? 0)) : m.atoms.map((_, i) => new Vector3(...m.frames![f - 1].slice(3 * i, 3 * i + 3)));
  const mid = at.reduce((s, p) => s.add(p), new Vector3()).divideScalar(at.length);
  const q = new Quaternion(...(st().turns3d[id] ?? [0, 0, 0, 1]));
  return at.map((p) => p.sub(mid).applyQuaternion(q));
}
const off = (a: readonly Vector3[], b: readonly Vector3[]) => Math.sqrt(a.reduce((s, p, i) => s + p.distanceToSquared(b[i]), 0) / a.length);

const places = (at: readonly P[]) => at.map((p) => new Vector3(...p));
const byHand = new Quaternion().setFromAxisAngle(new Vector3(1, 2, -1).normalize(), 2);
const hand = byHand.toArray() as Turn3D;

describe("what a minimisation gives stands as what came in", () => {
  const came = haloethane(1);
  const drawn = { conformerSet: true, drawnAs: "a", drawnFrom: [1, 2, 3, 4, null, null, null, null] };
  const cases: [string, object, Turn3D | undefined][] = [
    ["a molecule, as its file has it", {}, undefined],
    ["a molecule turned by hand", {}, hand],
    ["one made in 3D from its drawing, which lies as the drawing does", drawn, undefined],
    ["one made in 3D from its drawing, turned by hand", drawn, hand],
  ];
  for (const [name, put, turn] of cases)
    it(name, async () => {
      const { st, from, gave } = await minimised(came, put, turn);
      // (apart by what the force field moved and no more, 0.02 A here; left as the force field has it, 2 A)
      expect(off(seen(st, from), seen(st, gave))).toBeLessThan(0.05);
    });

  it("only as it is seen: its coordinates are the same however what came in is turned", async () => {
    const atoms = async (turn?: Turn3D) => {
      const { st, gave } = await minimised(came, drawn, turn);
      return st().molecules3d.find((m) => m.id === gave)!.atoms;
    };
    expect(await atoms(hand)).toEqual(await atoms());
  });
});

describe("the turn that lays a result over what it was worked out from", () => {
  const asMolecule = (m: Mol, at = m.at) => ({ atoms: m.els.map((el, i) => ({ el, x: at[i][0], y: at[i][1], z: at[i][2] })), bonds: [] });
  const entries = (...of: Mol[]) => setEntries(of.map((m, id) => ({ id, at: { x: 0, y: 0 }, ...asMolecule(m) })) as never, "molecules");
  const apart = (at: readonly P[], q: Turn3D | undefined, to: readonly P[]) => {
    const middled = (v: Vector3[]) => {
      const mid = v.reduce((s, p) => s.add(p), new Vector3()).divideScalar(v.length);
      return v.map((p) => p.clone().sub(mid));
    };
    return off(middled(places(at)).map((p) => p.applyQuaternion(new Quaternion(...(q ?? [0, 0, 0, 1])))), middled(places(to)));
  };
  const R = haloethane(1);

  it("finds a known turn again, and adds the turn the source has on the page", () => {
    const away = turned(R.at, byHand).map(([x, y, z]): P => [x + 5, y - 3, z + 1]);
    const [back] = laidOver([asMolecule(R, away)], entries(R), () => undefined);
    expect(apart(away, back, R.at)).toBeLessThan(0.01);
    const [with_] = laidOver([asMolecule(R, away)], entries(R), () => hand);
    expect(apart(away, with_, turned(R.at, byHand))).toBeLessThan(0.01);
  });

  it("does not lay a mirror image on by reflection: turned, and still the other hand", () => {
    const S = haloethane(-1);
    const [q] = laidOver([asMolecule(S)], entries(R), () => undefined);
    expect(Math.hypot(...q!)).toBeCloseTo(1, 9);
    expect(apart(S.at, q, R.at)).toBeGreaterThan(0.3);
  });

  it("leaves one whose atoms are others", () => {
    const other = { ...R, els: R.els.map((el) => (el === "F" ? "Br" : el)) };
    expect(laidOver([asMolecule(other)], entries(R), () => hand)).toEqual([undefined]);
  });

  it("lays conformers as one, by the one they are first shown at: the lowest", () => {
    // (the lowest first, its other frame turned another way: one turn for both, that of the lowest)
    const set = { ...asMolecule(R, turned(R.at, byHand)), frames: [turned(R.at, byHand.clone().multiply(byHand)).flat()], energies: [-2, -1], conformerSet: true as const };
    const [q] = laidOver([set], entries(R), () => undefined);
    expect(apart(turned(R.at, byHand), q, R.at)).toBeLessThan(0.01);
  });

  it("lays the results of a saddle-point optimisation over what came in, as those of any other", () => {
    expect(LAID_OVER).toContain("saddle-point");
  });
});
