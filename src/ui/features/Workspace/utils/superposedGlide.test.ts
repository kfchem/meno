// How superposed structures are drawn on their way (docs/WORKSPACE.md, *Superposition*).
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import { SuperposedGlide } from "./superposedGlide";
import { magnifiedOf, WORLD_PER_ANGSTROM } from "./molecule3d";
import { molecule, moved } from "../../../../lib/chem/superpose.fixtures";
import type { EditorState, Molecule3D, Turn3D } from "../store/types";

const bent = molecule(
  [["O", [1.4, 0.2, -0.4]], ["C", [0, 0, 0]], ["C", [-0.5, 0.3, 1.42]], ["N", [-0.1, -0.8, 2.3]], ["C", [-0.7, 1.0, -0.95]]],
  [[0, 1, 1], [1, 2, 1], [2, 3, 1], [1, 4, 1]],
);
const FRAME = 1 / 60;
const byHand = () => true;
const letGo = () => false;

function page() {
  const doc = createWorkspaceDocument();
  // (three of them with an atom less, so that their middles lie apart once they are laid on each other)
  const less = { ...moved(bent), atoms: moved(bent).atoms.slice(0, 4), bonds: bent.bonds.slice(0, 3) };
  doc.edit("add", (d) => addMolecules3d(d, [bent, less, moved(moved(bent))].map((s, i) => ({ atoms: s.atoms, bonds: s.bonds, at: { x: 8 * i, y: i, z: 3 } }) as Omit<Molecule3D, "id">)));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const glide = new SuperposedGlide();
  const state = () => store.getState();
  const alone = () => state().molecules3d.forEach((m) => glide.saw(m.id, new THREE.Vector3(m.at.x, m.at.y, m.at.z ?? 0), new THREE.Quaternion(...(state().turns3d[m.id] ?? [0, 0, 0, 1]))));
  /** One frame of the page, each drawn where it is said to be. */
  const frame = (atOnce = letGo, dt = FRAME) => {
    const moving = glide.step(state(), atOnce, dt);
    for (const m of state().molecules3d) {
      const at = glide.at(m.id);
      if (at) glide.saw(m.id, at.p, at.q);
    }
    return moving;
  };
  const rest = () => {
    let n = 0;
    while (frame() && n < 600) n++;
    return n;
  };
  return { doc, state, glide, alone, frame, rest };
}

/** The first carbon of a structure as it is drawn. */
function drawnAtom(st: EditorState, glide: SuperposedGlide, id: number, atom = 1): THREE.Vector3 {
  const m = st.molecules3d.find((x) => x.id === id)!;
  const at = glide.at(id)!;
  const c = m.atoms.reduce((s, a) => s.add(new THREE.Vector3(a.x, a.y, a.z)), new THREE.Vector3()).divideScalar(m.atoms.length);
  const a = m.atoms[atom];
  return new THREE.Vector3(a.x, a.y, a.z).sub(c).multiplyScalar(WORLD_PER_ANGSTROM * magnifiedOf(m)).applyQuaternion(at.q).add(at.p);
}
const skew: Turn3D = [0.5, -0.5, 0.5, 0.5];

describe("superposed structures drawn", () => {
  it("each glides from where it was onto the one that stays, which does not move", async () => {
    const { state, glide, alone, frame, rest } = page();
    alone();
    const [a, b] = state().molecules3d.map((m) => new THREE.Vector3(m.at.x, m.at.y, m.at.z));
    await state().superpose3d(1, [2, 3]);
    frame();
    // (a sixtieth of a second on: hardly set out)
    expect(glide.at(2)!.p.distanceTo(b)).toBeLessThan(0.25 * a.distanceTo(b));
    expect(glide.at(2)!.p.distanceTo(b)).toBeGreaterThan(0);
    expect(Math.hypot(glide.at(1)!.p.x - a.x, glide.at(1)!.p.y - a.y)).toBeLessThan(1e-9);
    const n = rest();
    expect(n).toBeGreaterThan(10);
    expect(n).toBeLessThan(120);
    for (const id of [2, 3]) expect(drawnAtom(state(), glide, id).distanceTo(drawnAtom(state(), glide, 1))).toBeLessThan(1e-3);
  });

  it("turned, however fast, they are on each other at every moment - by a hand, and going over to a turn undone", async () => {
    const { state, glide, alone, frame, rest } = page();
    alone();
    await state().superpose3d(1, [2, 3]);
    rest();
    const together = () => {
      for (const id of [2, 3]) expect(drawnAtom(state(), glide, id).distanceTo(drawnAtom(state(), glide, 1))).toBeLessThan(1e-3);
    };
    for (let i = 1; i <= 8; i++) {
      state().setTurn3d(1, [0, Math.sin(i / 10), 0, Math.cos(i / 10)]);
      expect(frame()).toBe(false);
      together();
    }
    state().setTurn3d(1, skew);
    let n = 0;
    while (frame()) {
      n++;
      together();
    }
    expect(n).toBeGreaterThan(5);
    expect(glide.at(1)!.q.angleTo(new THREE.Quaternion(...skew))).toBeLessThan(1e-6);
  });

  it("dragged, they follow at once; put back by an undo, they go there as one", async () => {
    const { doc, state, glide, alone, frame, rest } = page();
    alone();
    await state().superpose3d(1, [2, 3]);
    rest();
    const was = glide.at(3)!.p.clone();
    const { at } = state().molecules3d[0];
    state().moveMolecules3d([{ id: 1, at: { x: at.x + 5, y: at.y } }]);
    frame(byHand);
    expect(glide.at(3)!.p.x - was.x).toBeCloseTo(5, 9);
    doc.undo();
    frame();
    expect(glide.at(3)!.p.x - was.x).toBeGreaterThan(2);
    expect(drawnAtom(state(), glide, 3).distanceTo(drawnAtom(state(), glide, 1))).toBeLessThan(1e-3);
    rest();
    expect(glide.at(3)!.p.distanceTo(was)).toBeLessThan(1e-3);
  });

  it("the one that stayed deleted: the others do not move", async () => {
    const { state, glide, alone, frame, rest } = page();
    alone();
    await state().superpose3d(1, [2, 3]);
    state().setTurn3d(1, skew);
    rest();
    const were = [2, 3].map((id) => glide.at(id)!.p.clone());
    state().removeMolecule3d(1);
    frame();
    [2, 3].forEach((id, i) => expect(glide.at(id)!.p.distanceTo(were[i])).toBeLessThan(1e-3));
  });

  it("taken apart: none is said to be anywhere but where it stands", async () => {
    const { state, glide, alone, frame, rest } = page();
    alone();
    await state().superpose3d(1, [2]);
    rest();
    state().separate3d(1);
    expect(frame()).toBe(false);
    expect([1, 2, 3].map((id) => glide.at(id))).toEqual([undefined, undefined, undefined]);
  });

  it("have their signs in one row at the corner of all of them, in their order", async () => {
    const { state, glide, frame, alone } = page();
    alone();
    await state().superpose3d(1, [2, 3]);
    frame();
    const { id } = state().molecules3d[0].superposed!;
    glide.corner(id, 1, { x: 4, y: 2, signed: true });
    glide.corner(id, 2, { x: 3, y: 5, signed: false });
    expect(glide.corner(id, 3, { x: 1, y: 1, signed: true })).toEqual({ x: 4, y: 5, before: 1, after: 1 });
    expect(glide.corner(id, 1, { x: 4, y: 2, signed: true })).toEqual({ x: 4, y: 5, before: 0, after: 1 });
    expect(glide.corner(id, 2, { x: 3, y: 5, signed: false })).toEqual({ x: 4, y: 5, before: 1, after: 2 });
    // (one deleted: its corner and its sign go with it)
    glide.keep(new Set([2, 3]));
    expect(glide.corner(id, 3, { x: 1, y: 1, signed: true })).toMatchObject({ x: 3, y: 5, before: 0 });
  });

  it("holds every atom of every structure still as one of them loses an atom, and gains it back", async () => {
    for (const which of [0, 1, 2]) {
      const { doc, state, glide, alone, frame, rest } = page();
      alone();
      await state().superpose3d(1, [2, 3]);
      rest();
      state().setTurn3d(state().molecules3d[0].id, skew);
      rest();
      const ids = state().molecules3d.map((m) => m.id);
      const seen = () => ids.map((id) => drawnAtom(state(), glide, id));
      const were = seen();
      const still = () => {
        for (let k = 0; k < 40; k++) {
          frame();
          seen().forEach((p, i) => expect(Math.hypot(p.x - were[i].x, p.y - were[i].y)).toBeLessThan(1e-4));
        }
      };
      state().removeParts3d(ids[which], { atoms: [3] });
      expect(state().molecules3d.find((m) => m.id === ids[which])!.atoms.length).toBe(which === 1 ? 3 : 4);
      still();
      doc.undo();
      still();
    }
  });
});
