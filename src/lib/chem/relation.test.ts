/**
 * A relation (docs/REFERENCES.md): an electron-pushing arrow's ends as its kind takes them, how its ends stand through an edit and a
 * copy, and a relation as a file holds it read - with the references it holds read from their data - on a small drawing worked out by hand.
 */
import { describe, expect, it } from "vitest";
import { refOfData, refText, type Ref, type RefPage } from "./reference";
import { electronArrows, endsTaken, relationAtoms, relationRead, relationsCopied, relationsSettled, type Relation } from "./relation";

const SHA = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";

// HO- and bromomethane: O 1, C 2, Br 3, the C-Br bond 10
const PAGE: RefPage = {
  atoms: [
    { id: 1, el: "O" },
    { id: 2, el: "C" },
    { id: 3, el: "Br" },
  ],
  bonds: [{ id: 10, a: 2, b: 3 }],
  structures: [[2, 3], [1]],
};
const arrow = (id: number, from: Ref, to: Ref): Relation => ({ id, kind: "electrons", ends: [from, to] });
const SN2 = [arrow(1, { atom: 1 }, { atom: 2 }), arrow(2, { bond: 10 }, { atom: 3 })];

describe("a reference as a file holds it", () => {
  it("reads as the reference it is, of every kind", () => {
    const refs: Ref[] = [
      { atom: 4 },
      { atom: 4, h: true },
      { bond: 10 },
      { gap: [3, 1] },
      { ring: [1, 2, 3] },
      { face: [1, 2, 3] },
      { group: [2, 5] },
      { structure: 2 },
      { thing: "caption", id: 3 },
      { pdf: SHA, page: 0, box: [0.1, 0.2, 0.3, 0.4] },
    ];
    for (const r of refs) expect(refOfData(JSON.parse(JSON.stringify(r))), refText(r)).toEqual(r);
  });

  it("is none where it says no kind, or two, or what it holds does not read", () => {
    for (const v of [null, 7, "a4", [], {}, { atom: 1, bond: 2 }, { atom: 0 }, { atom: 1.5 }, { atom: "1" }, { atom: 1, h: false }, { gap: [1] }, { gap: [1, 2, 3] }, { ring: "1-2-3" }, { pdf: SHA, page: 0, box: [0, 0, 1] }, { thing: "caption" }]) {
      expect(refOfData(v), JSON.stringify(v)).toBeNull();
    }
  });
});

describe("an electron-pushing arrow's ends", () => {
  it("are two, each an atom, a bond or a gap - and not the same", () => {
    expect(endsTaken("electrons", [{ atom: 1 }, { gap: [1, 2] }])).toBe(true);
    expect(endsTaken("electrons", [{ bond: 10 }, { atom: 3 }])).toBe(true);
    expect(endsTaken("electrons", [{ atom: 1 }])).toBe(false);
    expect(endsTaken("electrons", [{ atom: 1 }, { atom: 2 }, { atom: 3 }])).toBe(false);
    expect(endsTaken("electrons", [{ atom: 1, h: true }, { atom: 2 }])).toBe(false);
    expect(endsTaken("electrons", [{ ring: [1, 2, 3] }, { atom: 2 }])).toBe(false);
    expect(endsTaken("electrons", [{ atom: 2 }, { atom: 2 }])).toBe(false);
    // (a gap the same either way round)
    expect(endsTaken("electrons", [{ gap: [1, 2] }, { gap: [2, 1] }])).toBe(false);
  });

  it("stand on their atoms, in order - or on none where an end names nothing on the page", () => {
    expect(relationAtoms(SN2[0], PAGE)).toEqual([1, 2]);
    expect(relationAtoms(SN2[1], PAGE)).toEqual([2, 3, 3]);
    expect(relationAtoms(arrow(3, { atom: 1 }, { atom: 9 }), PAGE)).toBeNull();
  });
});

describe("relations through an edit", () => {
  it("are the same list where nothing changed", () => {
    expect(relationsSettled(SN2, PAGE, { ...PAGE, atoms: [...PAGE.atoms] })).toBe(SN2);
  });

  it("go with an end that goes: the bromine deleted, the arrow to it with it", () => {
    const after: RefPage = { atoms: PAGE.atoms.slice(0, 2), bonds: [], structures: [[2], [1]] };
    expect(relationsSettled(SN2, PAGE, after)).toEqual([SN2[0]]);
  });

  it("go where an atom dropped onto another makes both ends one: the oxygen dropped onto the carbon", () => {
    const after: RefPage = { atoms: PAGE.atoms.slice(1), bonds: PAGE.bonds, structures: [[2, 3]] };
    const settled = relationsSettled(SN2, PAGE, after, new Map([[1, 2]]));
    expect(settled).toEqual([SN2[1]]);
    expect(settled[0]).toBe(SN2[1]);
  });
});

describe("relations carried onto a copy", () => {
  it("are those whose every end is copied, on the copy's ids, numbered from the first id given", () => {
    expect(relationsCopied(SN2, new Map([[1, 11], [2, 12]]), 5)).toEqual([arrow(5, { atom: 11 }, { atom: 12 })]);
    expect(relationsCopied(SN2, new Map([[1, 11], [2, 12], [3, 13], [10, 20]]), 5)).toEqual([arrow(5, { atom: 11 }, { atom: 12 }), arrow(6, { bond: 20 }, { atom: 13 })]);
  });
});

describe("a relation as a file holds it", () => {
  it("reads with what the chemist chose of it and its colour", () => {
    const held = { id: 4, kind: "electrons", ends: [{ bond: 10 }, { gap: [1, 2] }], shape: { half: true, bend: { along: 0.5, out: -0.6 }, noPair: true, fromPair: true }, color: "#CC0000" };
    expect(relationRead(JSON.parse(JSON.stringify(held)))).toEqual(held);
  });

  it("does not read without an id, of a kind Meno does not know, or with ends its kind does not take", () => {
    for (const v of [
      null,
      { kind: "electrons", ends: [{ atom: 1 }, { atom: 2 }] },
      { id: 1, kind: "noe", ends: [{ atom: 1 }, { atom: 2 }] },
      { id: 1, kind: "electrons", ends: [{ atom: 1 }] },
      { id: 1, kind: "electrons", ends: [{ atom: 1 }, { ring: [1, 2, 3] }] },
      { id: 1, kind: "electrons", ends: [{ atom: 1 }, null] },
      { id: 1, kind: "electrons", ends: "a1 a2" },
    ]) {
      expect(relationRead(v), JSON.stringify(v)).toBeNull();
    }
  });

  it("reads without what of its shape and colour does not read as such", () => {
    const held = { id: 1, kind: "electrons", ends: [{ atom: 1 }, { atom: 2 }], shape: { half: 1, bend: { along: 0.5, out: 12 }, noPair: "yes" }, color: "red" };
    expect(relationRead(held)).toEqual(arrow(1, { atom: 1 }, { atom: 2 }));
  });
});

describe("a page's electron-pushing arrows", () => {
  it("are its relations, the same list each time", () => {
    expect(electronArrows(SN2)).toBe(SN2);
    expect(electronArrows([])).toEqual([]);
  });
});
