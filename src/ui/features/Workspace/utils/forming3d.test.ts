/** A forming bond marked on a molecule in 3D (docs/WORKSPACE.md, *A forming bond*): how it is drawn, what it goes with, and all it leaves as it was. The geometry is made up here. */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { bondRadiusOf, STYLE_3D } from "../../../../lib/chem/style3d";
import { formulaOf } from "../../../../lib/io/coordinates";
import { frontPart } from "../components/frontPart";
import { shadedLines } from "../components/shading3d";
import { addMolecule3d, createWorkspaceDocument, setForming3d } from "../document";
import { onItsWay, wayBetween } from "../presenting/moleculesBetween";
import { renderScene } from "../render/renderScene";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Carried3D, Molecule3D } from "../store/types";
import { keptOf } from "../workflow/run";
import { readCarried3D } from "./copyPaste";
import { besideStick, measureMarks, measurePictureMarks } from "./measure3d";
import { bondLines, towardEye, drawnBonds, drawnLines, frameBondsOf, solidOf, withCentres, WORLD_PER_ANGSTROM } from "./molecule3d";
import { withoutParts } from "./partOf3d";
import { withoutAtoms } from "./withoutAtoms";
import { writtenOf } from "./written";

const A = WORLD_PER_ANGSTROM;
/** Butadiene (0 to 3) bent round, and ethene (4, 5) 2 angstroms over its ends: 3-4 and 5-0 may be forming. A hydrogen on each of 0 and 4. */
const meeting = (over: Partial<Molecule3D> = {}): Molecule3D => ({
  id: 1,
  at: { x: 0, y: 0 },
  atoms: [
    [-0.7, 0, 0], [-1.4, 1.2, 0], [1.4, 1.2, 0], [0.7, 0, 0], [0.7, 0, 2], [-0.7, 0, 2],
  ].map(([x, y, z]) => ({ el: "C", x, y, z })).concat([{ el: "H", x: -1.2, y: -0.9, z: -0.2 }, { el: "H", x: 1.2, y: -0.9, z: 2.2 }]),
  bonds: [[0, 1, 2], [1, 2, 1], [2, 3, 2], [4, 5, 2], [0, 6, 1], [4, 7, 1]].map(([a1, a2, order]) => ({ a1, a2, order })),
  ...over,
});
const linesOf = (m: Molecule3D, frame = 0, level?: (mark: string) => number) => {
  const solid = solidOf(m, STYLE_3D);
  const bonds = drawnBonds(m, frameBondsOf(m)?.bonds ?? m.bonds);
  const lines = bondLines({ ...m, bonds }, solid.frames[frame], 0.1 * A, null, false, { balls: (i) => solid.radii.primary[i], level });
  return { bonds, ends: drawnLines(bonds), lines, places: solid.frames[frame], radii: solid.radii.primary };
};
const at = (p: Float32Array, i: number) => new THREE.Vector3(...p.subarray(3 * i, 3 * i + 3));

describe("a forming bond's dashed stick", () => {
  it("is four dashes as thick as a bond, on the line between its atoms and from ball to ball, two in each atom's colour", () => {
    const { bonds, ends, lines, places, radii } = linesOf(meeting({ forming: [[3, 4]] }));
    expect(bonds).toHaveLength(7);
    const dashes = lines.flatMap((l, k) => (bonds[ends[k].bond].dashed ? [{ ...l, ...ends[k], from: l.a, to: l.b, at: k }] : []));
    expect(dashes.map((d) => lines[d.at].r / A)).toEqual([0.1, 0.1, 0.1, 0.1].map((x) => expect.closeTo(x, 6)));
    expect(dashes.map((d) => [ends[d.at].a, ends[d.at].b])).toEqual([[3, 3], [3, 3], [4, 4], [4, 4]]);
    // (2 angstroms along z: each end where the stick meets the ball - radius R, the stick's r: sqrt(R^2 - r^2) from its centre)
    const [a, b] = [at(places, 3), at(places, 4)];
    const meets = Math.sqrt(radii[3] ** 2 - (0.1 * A) ** 2);
    const along = dashes.flatMap((d) => [lines[d.at].a, lines[d.at].b]).map((v) => {
      expect(new THREE.Line3(a, b).closestPointToPoint(v, true, new THREE.Vector3()).distanceTo(v)).toBeCloseTo(0, 6);
      return v.distanceTo(a);
    });
    expect(along[0]).toBeCloseTo(meets, 6);
    expect(along[7]).toBeCloseTo(2 * A - meets, 5);
    // (four dashes and three gaps, each gap 0.6 of a dash: one at the middle)
    const dash = (2 * A - 2 * meets) / 5.8;
    expect(along[1] - along[0]).toBeCloseTo(dash, 5);
    expect(along[2] - along[1]).toBeCloseTo(0.6 * dash, 5);
    expect((along[3] + along[4]) / 2).toBeCloseTo(A, 5);
  });

  it("keeps its gaps as long on the screen as face on, at a slant - four dashes, then two, then one, and nothing jumps as it turns", () => {
    const m = meeting({ forming: [[3, 4]] });
    const bonds = drawnBonds(m, m.bonds);
    const { frames, radii } = solidOf(m, STYLE_3D);
    const r = 0.1 * A;
    /** Its dashes with its axis, along z, `deg` from the page: how far along it each begins and ends, and the gaps between them as seen - the round ends reaching in. */
    const seen = (deg: number) => {
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ((90 - deg) * Math.PI) / 180);
      const lines = bondLines({ ...m, bonds }, frames[0], r, null, false, { balls: (i) => radii.primary[i], toward: towardEye(turn) }).slice(-4);
      expect(lines.map((l) => l.r / A)).toEqual(Array(4).fill(expect.closeTo(0.1, 6)));
      const z = lines.flatMap((l) => [l.a.z, l.b.z]);
      const [s, c] = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
      return { z, gaps: [1, 3, 5].map((k) => (z[k + 1] - z[k]) * c - (z[k + 1] - z[k] > 1e-9 ? 2 * r * s : 0)) };
    };
    const face = seen(0);
    // (face on it is as with no way to the eye given, whichever of its ends is nearer)
    expect(face.z).toEqual(linesOf(m).lines.slice(-4).flatMap((l) => [l.a.z, l.b.z]).map((x) => expect.closeTo(x, 6)));
    expect(seen(-30).z).toEqual(seen(30).z.map((x) => expect.closeTo(x, 6)));
    const [open] = face.gaps;
    const kinds = new Set<string>();
    for (let deg = 0; deg <= 90; deg += 0.25) {
      const now = seen(deg);
      // (from ball to ball always)
      expect([now.z[0], now.z[7]]).toEqual([expect.closeTo(face.z[0], 6), expect.closeTo(face.z[7], 6)]);
      const full = now.gaps.map((g) => Math.abs(g - open) < 1e-6);
      if (full.every(Boolean)) kinds.add("four");
      if (full[1] && now.gaps[0] === 0 && now.gaps[2] === 0) kinds.add("two");
      if (now.gaps.every((g) => Math.abs(g) < 1e-9)) kinds.add("one");
      if (deg <= 25) expect(full).toEqual([true, true, true]);
    }
    expect([...kinds]).toEqual(["four", "two", "one"]);
    /** The farthest any end of a dash goes along its axis from one step of the turn to the next. */
    const farthest = (step: number) => {
      const all = Array.from({ length: Math.round(90 / step) + 1 }, (_, i) => seen(i * step).z);
      return Math.max(...all.slice(1).flatMap((z, i) => z.map((x, k) => Math.abs(x - all[i][k]))));
    };
    // (a tenth of the step, about a tenth of the way: a jump would be as far however small the step)
    expect(farthest(0.05) / farthest(0.5)).toBeLessThan(0.15);
  });

  it("takes the place of the lines of a bond there is - its double bond's two no thickness - and gives it back as far as it has gone", () => {
    const m = meeting({ forming: [[0, 1]] });
    const radii = (level?: (mark: string) => number) => {
      const { bonds, ends, lines } = linesOf(m, 0, level);
      const of = (f: (b: (typeof bonds)[number]) => boolean) => lines.flatMap((l, k) => (f(bonds[ends[k].bond]) ? [l.r / A] : []));
      return { own: of((b) => !b.dashed && b.a1 === 0 && b.a2 === 1), dashes: of((b) => !!b.dashed) };
    };
    const plain = linesOf(meeting()).lines[0].r / A;
    expect(radii()).toEqual({ own: [0, 0], dashes: Array(4).fill(expect.closeTo(0.1, 6)) });
    expect(radii(() => 0)).toEqual({ own: Array(2).fill(expect.closeTo(plain, 6)), dashes: [0, 0, 0, 0] });
    expect(radii(() => 0.5)).toEqual({ own: Array(2).fill(expect.closeTo(plain / 2, 6)), dashes: Array(4).fill(expect.closeTo(0.05, 6)) });
  });

  it("leaves a molecule without one drawn as it was, is laid once, and has no dash between balls that meet", () => {
    const m = meeting();
    expect(drawnBonds(m, m.bonds)).toBe(withCentres(m, m.bonds));
    const marked = meeting({ forming: [[3, 4]] });
    const once = drawnBonds(marked, marked.bonds);
    expect(drawnBonds(marked, once)).toBe(once);
    const near = meeting({ forming: [[3, 4]] });
    near.atoms[4] = { ...near.atoms[4], z: 0.3 };
    expect(linesOf(near).lines.slice(-4).map((l) => l.r)).toEqual([0, 0, 0, 0]);
    // (a shade for each line drawn)
    const solid = solidOf(marked, STYLE_3D);
    expect(shadedLines(marked, solid.frames[0], STYLE_3D, solid.radii).primary.length / 7).toBe(linesOf(marked).lines.length);
  });

  it("is on every frame of a path, whether its atoms are near enough there to be bonded or not", () => {
    const flat = (z: number) => meeting().atoms.flatMap((a, i) => [a.x, a.y, [4, 5, 7].includes(i) ? a.z - 2 + z : a.z]);
    const m = meeting({ forming: [[3, 4]], frames: [flat(3), flat(1.55)], bondsFrom: "distance" });
    const fb = frameBondsOf(m)!;
    const k = fb.bonds.findIndex((b) => b.a1 === 3 && b.a2 === 4);
    expect(fb.present.map((p) => p[k])).toEqual([0, 0, 1]);
    for (const [frame, d] of [[0, 2], [1, 3], [2, 1.55]]) {
      const { bonds, ends, lines, places } = linesOf(m, frame);
      const dashes = lines.filter((_, i) => bonds[ends[i].bond].dashed);
      expect(dashes.map((l) => l.r / A)).toEqual(Array(4).fill(expect.closeTo(0.1, 6)));
      expect(lines.filter((_, i) => ends[i].bond === k).map((l) => l.r)).toEqual([0]);
      expect(dashes[0].a.distanceTo(at(places, 3)) + dashes[3].b.distanceTo(at(places, 4)) + dashes[0].a.distanceTo(dashes[3].b)).toBeCloseTo(d * A, 4);
    }
  });

  it("follows its atoms as the molecule goes over to another in a talk", () => {
    const [p, q] = [meeting({ forming: [[3, 4]] }), meeting({ id: 2, forming: [[3, 4]] })];
    q.atoms = q.atoms.map((a, i) => (i === 7 ? { ...a, x: 1.3 } : a));
    const way = onItsWay(wayBetween({ m: p }, { m: q }, STYLE_3D)!, 0, 0.5);
    const { places } = linesOf(p);
    const now = places.map((x, i) => x + (way.places[i] - x) * way.off);
    const lines = bondLines({ ...p, bonds: drawnBonds(p, p.bonds) }, now, 0.1 * A).slice(-4);
    expect(lines[0].a.distanceTo(at(now, 3))).toBeCloseTo(0, 6);
    expect(lines[3].b.distanceTo(at(now, 4))).toBeCloseTo(0, 5);
  });

  it("is in what a render is given: four sticks more, two of each atom's colour - and a bond it takes the place of is not", () => {
    const sticks = (forming?: [number, number][]) => {
      const m = meeting({ forming });
      m.atoms[4] = { ...m.atoms[4], el: "N" };
      const style = { ...STYLE_3D, primary: { ...STYLE_3D.primary, bondColouring: "byAtom" as const } };
      const { gltf } = renderScene([{ m: m as Carried3D }], style, { kind: "picture", width: 200, shape: "fit" } as unknown as Parameters<typeof renderScene>[2]);
      const json = JSON.parse(gltf) as { nodes: { mesh?: number; extras?: { meno?: { bond?: number } } }[]; meshes: { primitives: { material: number }[] }[] };
      return json.nodes.flatMap((n) => (n.extras?.meno?.bond != null ? [{ bond: n.extras.meno.bond, material: json.meshes[n.mesh!].primitives[0].material }] : []));
    };
    const [none, one, over] = [sticks(), sticks([[3, 4]]), sticks([[0, 6]])];
    expect(one.length - none.length).toBe(4);
    const dashes = one.filter((s) => s.bond === 6).map((s) => s.material);
    expect(dashes[0]).toBe(dashes[1]);
    expect(dashes[2]).toBe(dashes[3]);
    expect(dashes[0]).not.toBe(dashes[2]);
    // (a C-H bond's two halves out, four dashes in)
    expect(over.length - none.length).toBe(2);
  });

  it("is met by the pointer as it is drawn: a dash is its nearer atom's - or, where there is a bond, that bond", () => {
    const met = (forming: [number, number][], a: number, b: number, share: number) => {
      const m = meeting({ forming });
      // (turned so that y is up toward the eye: 3 and 4 lie side by side)
      const turn: [number, number, number, number] = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
      const p = solidOf(m, STYLE_3D).frames[0];
      const v = at(p, a).lerp(at(p, b), share).applyQuaternion(new THREE.Quaternion(...turn));
      const part = frontPart(m, STYLE_3D, { turn }, new THREE.Raycaster(new THREE.Vector3(v.x, v.y, 500), new THREE.Vector3(0, 0, -1)));
      return part && [part.atom, part.bond];
    };
    expect(met([[3, 4]], 3, 4, 0.25)).toEqual([3, null]);
    expect(met([[3, 4]], 3, 4, 0.75)).toEqual([4, null]);
    expect(met([], 3, 4, 0.25)).toBeNull();
    expect(met([[1, 2]], 1, 2, 0.2)).toEqual([null, 1]);
  });
});

describe("a distance measured along a forming bond", () => {
  const measured = (forming?: [number, number][]) => ({ ...meeting({ forming, measures: [{ id: 1, atoms: [4, 3] }] }), turn: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] }) as unknown as Carried3D;
  it("has no line of its own on the stick, and its value beside it", () => {
    const p = solidOf(meeting(), STYLE_3D).frames[0];
    expect(measureMarks(p, [4, 3]).lines).toHaveLength(2);
    expect(measureMarks(p, [4, 3], [[3, 4]]).lines).toEqual([]);
    expect(measureMarks(p, [4, 3], [[0, 5]]).lines).toHaveLength(2);
    const [[plain], [beside]] = [measurePictureMarks(measured(), STYLE_3D), measurePictureMarks(measured([[3, 4]]), STYLE_3D)];
    expect(plain.text).toBe(beside.text);
    expect(beside.lines).toEqual([]);
    // (the two atoms one over the other on the page: beside is to a side, its chip's edge clear of the stick's)
    const off = Math.abs(beside.label.x - plain.label.x);
    expect(off - beside.chip!.w / 2).toBeGreaterThan(bondRadiusOf(STYLE_3D.primary) * A);
    expect(beside.label.y).toBeCloseTo(plain.label.y, 6);
  });

  it("reckons the room by the other atoms drawn and the middles of the bonds drawn, not by its own two, nor by one left out; none along no forming bond, or where no stick is drawn", () => {
    const m = meeting({ forming: [[3, 4]] });
    const ball = (i: number) => (i === 6 ? null : { x: i, y: 10 * i, r: 2 });
    const bonds = [...m.bonds, { a1: 3, a2: 4, order: 1 }];
    const stick = besideStick(m, [4, 3], 0.5, ball, bonds)!;
    expect(stick.ends).toEqual([ball(4), ball(3)]);
    expect(stick.others).toEqual([...[0, 1, 2, 5, 7].map(ball), ...[[0, 1], [1, 2], [2, 3], [4, 5], [4, 7]].map(([a, b]) => ({ x: (a + b) / 2, y: 5 * (a + b), r: 0.5 }))]);
    expect(besideStick(m, [4, 3], 0, ball, bonds)).toBeNull();
    expect(besideStick(m, [3, 5], 0.5, ball, bonds)).toBeNull();
    expect(besideStick(m, [4, 3, 2], 0.5, ball, bonds)).toBeNull();
    // (space-filling, there is no stick: on its point, as any other)
    const space = { ...STYLE_3D, primary: { ...STYLE_3D.primary, atoms: "space" as const } };
    const [[filled], [plain]] = [measurePictureMarks(measured([[3, 4]]), space), measurePictureMarks(measured(), space)];
    expect(filled.label).toEqual(plain.label);
  });

  it("has its value on the side with more room, clear of the whole stick and of its two atoms' balls, whichever atom was clicked first", () => {
    // (a carbon, an oxygen and a nitrogen in the page, the oxygen above the carbon, the nitrogen lower at the right: the carbon under the
    // stick from oxygen to nitrogen, nothing over it - and turned over in the page, the other way about)
    const acid = (atoms: number[], turned: boolean): Carried3D =>
      ({
        id: 1,
        at: { x: 0, y: 0 },
        atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 0, y: 1.25, z: 0 }, { el: "N", x: 2.5, y: 0.1, z: 0 }, { el: "C", x: 1.3, y: -0.8, z: 0 }],
        bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 3, order: 1 }, { a1: 3, a2: 2, order: 1 }],
        forming: [[1, 2]],
        measures: [{ id: 1, atoms }],
        ...(turned ? { turn: [0, 0, 1, 0] } : {}),
      }) as unknown as Carried3D;
    for (const turned of [false, true])
      for (const atoms of [[1, 2], [2, 1]]) {
        const m = acid(atoms, turned);
        const solid = solidOf(m as Molecule3D, STYLE_3D);
        const [mark] = measurePictureMarks(m, STYLE_3D);
        const s = turned ? -1 : 1;
        const [c, o, n] = [0, 1, 2].map((i) => ({ x: s * solid.frames[0][3 * i], y: s * solid.frames[0][3 * i + 1], r: solid.radii.primary[i] }));
        const side = (q: { x: number; y: number }) => (n.x - o.x) * (q.y - o.y) - (n.y - o.y) * (q.x - o.x);
        expect(Math.sign(side(mark.label))).toBe(-Math.sign(side(c)));
        const { w, h } = mark.chip!;
        const thick = bondRadiusOf(STYLE_3D.primary) * A;
        for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
          const corner = { x: mark.label.x + (i * w) / 2, y: mark.label.y + (j * h) / 2 };
          expect(Math.sign(side(corner))).toBe(-Math.sign(side(c)));
          expect(Math.abs(side(corner)) / Math.hypot(n.x - o.x, n.y - o.y)).toBeGreaterThan(thick);
        }
        for (const b of [o, n]) expect(Math.hypot(Math.max(Math.abs(b.x - mark.label.x) - w / 2, 0), Math.max(Math.abs(b.y - mark.label.y) - h / 2, 0))).toBeGreaterThan(b.r - 1e-6);
      }
  });

  it("takes no account of an atom its look leaves out", () => {
    // (hydrogens on carbon hidden: one stands close under the stick, a carbon drawn further over it)
    const m = (hidesH: boolean) => {
      const style = { ...STYLE_3D, primary: { ...STYLE_3D.primary, hydrogens: hidesH ? "carbonHidden" : "shown" } } as unknown as typeof STYLE_3D;
      const molecule = {
        id: 1,
        at: { x: 0, y: 0 },
        atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "N", x: 2.5, y: 0, z: 0 }, { el: "H", x: 1.25, y: -0.9, z: 0 }, { el: "C", x: 1.25, y: -1.99, z: 0 }, { el: "C", x: 1.25, y: 1.5, z: 0 }],
        bonds: [{ a1: 2, a2: 3, order: 1 }],
        forming: [[0, 1]],
        measures: [{ id: 1, atoms: [0, 1] }],
      } as unknown as Carried3D;
      return measurePictureMarks(molecule, style)[0].label.y;
    };
    expect(m(false)).toBeGreaterThan(0);
    expect(m(true)).toBeLessThan(0);
  });
});

describe("a forming bond's mark", () => {
  const editor = (m: Molecule3D = meeting()) => {
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(d, m));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return { doc, state: () => store.getState(), of: () => doc.getState().molecules3d![0] };
  };

  it("is put on the two atoms selected, and taken off again, each one step to undo - a bond's two atoms alike", () => {
    const { doc, state, of } = editor();
    const choose = () => [4, 3].forEach((i) => state().chooseAtom3d(1, i));
    choose();
    state().formingChosen3d();
    expect(of().forming).toEqual([[3, 4]]);
    expect(state().chosen3d).toBeNull();
    expect(doc.history().undoLabel).toBe("forming bond");
    choose();
    state().formingChosen3d();
    expect(of()).not.toHaveProperty("forming");
    expect(doc.history().undoLabel).toBe("remove forming bond");
    doc.undo();
    expect(of().forming).toEqual([[3, 4]]);
    doc.undo();
    expect(of()).not.toHaveProperty("forming");
    state().chooseBond3d(1, 0);
    state().formingChosen3d();
    expect(of().forming).toEqual([[0, 1]]);
    // (three atoms are no pair)
    [0, 1, 2].forEach((i) => state().chooseAtom3d(1, i));
    state().formingChosen3d();
    expect(of().forming).toEqual([[0, 1]]);
  });

  it("is of two of its atoms, once: another asked for changes nothing", () => {
    const { doc } = editor();
    const d = setForming3d(doc.getState(), 1, [4, 3], true);
    for (const pair of [[3, 4], [4, 3], [2, 2], [0, 8], [-1, 2]] as const) expect(setForming3d(d, 1, pair, true).molecules3d![0]).toBe(d.molecules3d![0]);
    expect(setForming3d(d, 1, [0, 5], false).molecules3d![0]).toBe(d.molecules3d![0]);
    // (of two at one atom, the one let go alone goes)
    expect(setForming3d(setForming3d(d, 1, [3, 5], true), 1, [4, 3], false).molecules3d![0].forming).toEqual([[3, 5]]);
  });

  it("changes nothing else of the molecule: its atoms, bonds, formula, what is written of it and what a step is given", () => {
    const { doc, of } = editor();
    const was = of();
    doc.edit("mark", (d) => setForming3d(setForming3d(d, 1, [3, 4], true), 1, [0, 1], true));
    const { forming, ...rest } = of();
    expect(forming).toEqual([[3, 4], [0, 1]]);
    expect(rest).toEqual(was);
    expect([rest.atoms, rest.bonds]).toEqual([was.atoms, was.bonds]);
    expect(formulaOf(of().atoms)).toBe(formulaOf(was.atoms));
    expect(writtenOf([of()])).toEqual(writtenOf([was]));
    expect(keptOf(of())).toEqual(keptOf(was));
  });

  it("goes with its atoms: as others go before them, as a part of it is taken away - and goes, where one of the two goes", () => {
    const m = meeting({ forming: [[3, 4], [0, 5]] });
    expect(withoutAtoms(m, new Set([1])).forming).toEqual([[2, 3], [0, 4]]);
    expect(withoutAtoms(m, new Set([0])).forming).toEqual([[2, 3]]);
    expect(withoutAtoms(m, new Set([0, 3]))).not.toHaveProperty("forming");
    expect(withoutParts(m, { atoms: [6, 0] }, () => false)!.forming).toEqual([[2, 3]]);
    expect(withoutParts(m, { atoms: [4, 5, 7] }, () => false)).not.toHaveProperty("forming");
  });

  it("is read back from a file or a copy as it was written - one that does not read left out, the molecule kept", () => {
    const back = (forming: unknown) => readCarried3D(JSON.parse(JSON.stringify({ ...meeting(), forming })))!;
    expect(back([[3, 4], [0, 1]]).forming).toEqual([[3, 4], [0, 1]]);
    expect(back([[4, 3], [3, 4], [2, 2], [0, 99], [1], "3-4", [0, 5]]).forming).toEqual([[3, 4], [0, 5]]);
    expect(back("none").atoms).toHaveLength(8);
    expect(back([])).not.toHaveProperty("forming");
    expect(back(undefined)).not.toHaveProperty("forming");
  });
});
