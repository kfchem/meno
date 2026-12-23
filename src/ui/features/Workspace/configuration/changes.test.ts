import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Model } from "../store/types";
import { changeWords, configurationChanges, partsTouched, stereoTurned, touchedAtoms, turnedByHand, unitName } from "./changes";
import { notesOf } from "./watch";

/** (E)-but-2-ene drawn as a zigzag: C1 (id 1), C2 (2) = C3 (3), C4 (4); its C4 put on C1's side with `cis`. */
function butene(cis = false): Model {
  const h = L * Math.sin(Math.PI / 3);
  const w = L / 2;
  const at = (id: number, x: number, y: number) => ({ id, x, y, r: 0.9, el: "C" });
  return {
    // (C1 below the double bond; C4 above it, trans - or below, cis)
    atoms: [at(1, 0, 0), at(2, w, h), at(3, w + L, h), at(4, 2 * w + L, cis ? 0 : 2 * h)],
    bonds: [
      { id: 10, a: 1, b: 2, order: 1 },
      { id: 11, a: 2, b: 3, order: 2 },
      { id: 12, a: 3, b: 4, order: 1 },
    ],
  };
}

describe("what an edit did to a drawing's configurations (part 15, phase 2)", () => {
  it("finds the atoms an edit touched - moved, changed, gone, new, or at a bond that changed - and the structures holding them", () => {
    const was = butene();
    const now: Model = { ...was, bonds: was.bonds.map((b) => (b.id === 12 ? { ...b, order: 2 } : b)) };
    expect([...touchedAtoms(was, now)].sort()).toEqual([3, 4]);
    expect(touchedAtoms(was, was).size).toBe(0);
    const apart: Model = { atoms: [...was.atoms, { id: 9, x: 20, y: 0, r: 0.9, el: "O" }], bonds: was.bonds };
    // (a haptic bond's ring atoms, where it changed: touched too)
    const bound: Model = { ...was, bonds: [...was.bonds, { id: 20, a: 1, b: 4, order: 1, endpoints: [2, 3] }] };
    expect([...touchedAtoms(was, bound)].sort()).toEqual([1, 2, 3, 4]);
    // (an atom put down apart: its own structure only)
    expect(partsTouched(was, apart)!.now.atoms.map((a) => a.id)).toEqual([9]);
  });

  it("says a double bond turned by its descriptors: C2=C3: E, now Z", async () => {
    const changes = configurationChanges(butene(), butene(true));
    expect(changes).toEqual([{ unit: { kind: "double", at: [2, 3] }, how: "inverted" }]);
    expect(unitName(butene(), changes[0].unit)).toBe("C2=C3");
    const notes = await notesOf(butene(), butene(true), changes, undefined);
    expect(notes.map((n) => n.text)).toEqual(["C2=C3: E, now Z"]);
    // (with the unit's two atoms: what ties the note to its structure, whose mark says it)
    expect(notes[0].atoms).toEqual([2, 3]);
    // (and nothing of a unit not all of whose atoms are in the drawing after: no structure to say it by)
    const gone: Model = { atoms: butene(true).atoms.filter((a) => a.id !== 3), bonds: butene(true).bonds.filter((b) => b.a !== 3 && b.b !== 3) };
    expect(await notesOf(butene(), gone, changes, undefined)).toEqual([]);
  });

  it("says a double bond drawn 'either' is now marked unknown, and says nothing of one whose group was deleted", () => {
    const either: Model = { ...butene(), bonds: butene().bonds.map((b) => (b.id === 11 ? { ...b, stereo: "either" as const } : b)) };
    expect(configurationChanges(butene(), either)).toEqual([{ unit: { kind: "double", at: [2, 3] }, how: "unknown" }]);
    const gone: Model = { atoms: butene().atoms.filter((a) => a.id !== 4), bonds: butene().bonds.filter((b) => b.id !== 12) };
    expect(configurationChanges(butene(), gone)).toEqual([]);
  });

  it("puts a change in words, a move of Meno's first where one made it", () => {
    const m = butene();
    const unit = { kind: "centre" as const, at: 2 };
    expect(changeWords(m, { unit, how: "inverted" }, { was: "R", now: "S" })).toBe("C2: R, now S");
    expect(changeWords(m, { unit, how: "inverted" })).toBe("C2: inverted");
    expect(changeWords(m, { unit, how: "opened" }, { was: "S" })).toBe("C2: S, now unspecified");
    expect(changeWords(m, { unit, how: "opened" })).toBe("C2: now unspecified");
    expect(changeWords(m, { unit, how: "unknown" }, { was: "R" })).toBe("C2: R, now marked unknown");
    expect(changeWords(m, { unit, how: "unknown" })).toBe("C2: now marked unknown");
    const why = "two of its bonds in line or on top of each other";
    expect(changeWords(m, { unit, how: "unread", why }, { was: "S" })).toBe(`C2: S, now unclear: ${why}`);
    expect(changeWords(m, { unit, how: "unread", why })).toBe(`C2: now unclear: ${why}`);
    expect(changeWords(m, { unit, how: "read" }, { now: "S" })).toBe("C2: now S");
    expect(changeWords(m, { unit, how: "read" })).toBe("C2: stated again");
    expect(changeWords(m, { unit: { kind: "double", at: [2, 3] }, how: "opened" }, { was: "E" })).toBe("C2=C3: E, now unspecified");
    expect(changeWords(m, { unit, how: "mirror" })).toBe("Every stereocentre inverted: the mirror image");
    expect(changeWords(m, { unit, how: "inverted" }, { was: "R", now: "S" }, "Clean-up")).toBe("changed by Clean-up: C2: R, now S");
    expect(unitName(m, { kind: "axis", at: [1, 2] })).toBe("the axis C1-C2");
  });
  it("tells the chemist's own turn of a stereo bond at a unit from any other edit there", () => {
    const w = { id: 12, a: 1, b: 4, order: 1 as const, stereo: "up" as const, narrow: 1 };
    // (kind or narrow end turned, a plain bond's look with it: a turn; its order, its ends or nothing changed: none)
    expect(stereoTurned(w, { ...w, stereo: "down" })).toBe(true);
    expect(stereoTurned(w, { ...w, narrow: 4 })).toBe(true);
    expect(stereoTurned({ ...w, stereo: undefined, display: "bold" }, { ...w, display: undefined })).toBe(true);
    expect(stereoTurned(w, { ...w, stereo: "none", order: 2 })).toBe(false);
    expect(stereoTurned(w, { ...w, b: 5, stereo: "down" })).toBe(false);
    expect(stereoTurned(w, { ...w, color: "#f00" })).toBe(false);
    // (the double bond of (E)-but-2-ene drawn "either": its own bond turned, nothing else - by hand; with C4 moved too - not only that)
    const either: Model = { ...butene(), bonds: butene().bonds.map((b) => (b.id === 11 ? { ...b, stereo: "either" as const } : b)) };
    const unit = { kind: "double" as const, at: [2, 3] as [number, number] };
    expect(turnedByHand(butene(), either, unit)).toBe(true);
    expect(configurationChanges(butene(), either, { byHand: true })).toEqual([]);
    const moved: Model = { ...either, atoms: either.atoms.map((a) => (a.id === 4 ? { ...a, y: 0 } : a)) };
    expect(turnedByHand(butene(), moved, unit)).toBe(false);
    // (what is kept on an atom, rewritten in the same step, is no other edit)
    const kept: Model = { ...either, atoms: either.atoms.map((a) => (a.id === 2 ? { ...a, config: "open" as const } : a)) };
    expect(turnedByHand(butene(), kept, unit)).toBe(true);
    // (nor is a label set bold: a look alone)
    const bold: Model = { ...either, atoms: either.atoms.map((a) => (a.id === 2 ? { ...a, weight: "bold" as const } : a)) };
    expect(turnedByHand(butene(), bold, unit)).toBe(true);
  });
});
