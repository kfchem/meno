/**
 * A relation (docs/REFERENCES.md): an electron-pushing arrow's ends as its kind takes them, how its ends stand through an edit and a
 * copy, and a relation as a file holds it read - with the references it holds read from their data - on a small drawing worked out by hand.
 */
import { describe, expect, it } from "vitest";
import type { WrittenH } from "./labelHydrogen";
import { refOfData, refText, type Ref, type RefPage } from "./reference";
import { electronArrows, endsTaken, linkArrows, linkHeads, relationAtoms, relationRead, relationsCopied, relationsSettled, type Relation } from "./relation";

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

describe("a relation on the H's a label writes, through an edit", () => {
  // methanol, its O 1 and C 2, and water's O 3: an arrow from the H of the methanol's OH to the water's O
  const page = (writes: readonly number[] | Readonly<Record<number, WrittenH>>, atoms: RefPage["atoms"] = [], bonds: RefPage["bonds"] = []): RefPage => ({
    atoms: [{ id: 1, el: "O" }, { id: 2, el: "C" }, { id: 3, el: "O" }, ...atoms],
    bonds: [{ id: 10, a: 1, b: 2 }, ...bonds],
    structures: [],
    writtenH: (id) => (Array.isArray(writes) ? (writes.includes(id) ? { on: "O", bonded: true } : null) : ((writes as Readonly<Record<number, WrittenH>>)[id] ?? null)),
  });
  const onH: Relation = { id: 1, kind: "link", ends: [{ atom: 1, h: true }, { atom: 3 }] };

  it("goes once the label writes none, and stays while it writes one", () => {
    expect(relationsSettled([onH], page([1, 3]), page([3]))).toEqual([]);
    const list = [onH];
    expect(relationsSettled(list, page([1, 3]), page([1]))).toBe(list);
  });

  it("is on the H drawn as an atom, where the edit drew the label's H out", () => {
    const after = page([3], [{ id: 11, el: "H" }], [{ id: 12, a: 11, b: 1 }]);
    expect(relationsSettled([onH], page([1, 3]), after)).toEqual([{ ...onH, ends: [{ atom: 11 }, { atom: 3 }] }]);
    // (an H drawn there before is another H)
    expect(relationsSettled([onH], page([1, 3], [{ id: 11, el: "H" }], [{ id: 12, a: 11, b: 1 }]), after)).toEqual([]);
  });

  it("goes where the label writes an H on another atom, and is on the atom the label's was drawn out on", () => {
    const own = { on: "O", bonded: true };
    const acid = { on: "O", bonded: false };
    // (OH made OCH3; CO2H made CO2CH3, and CONH2 made CO2H)
    expect(relationsSettled([onH], page({ 1: own }), page({ 1: { on: "C", bonded: false } }))).toEqual([]);
    expect(relationsSettled([onH], page({ 1: acid }), page({ 1: { on: "C", bonded: false } }))).toEqual([]);
    expect(relationsSettled([onH], page({ 1: { on: "N", bonded: false } }), page({ 1: acid }))).toEqual([]);
    // (CO2H drawn out: of its two new O's, the one with the H; and a new C with H's is not it)
    const drawn = page({ 21: { on: "C", bonded: true }, 23: own }, [{ id: 21, el: "C" }, { id: 22, el: "O" }, { id: 23, el: "O" }], [{ id: 31, a: 1, b: 21 }, { id: 32, a: 1, b: 22 }, { id: 33, a: 1, b: 23 }]);
    expect(relationsSettled([onH], page({ 1: acid }), drawn)).toEqual([{ ...onH, ends: [{ atom: 23, h: true }, { atom: 3 }] }]);
  });

  it("is let be where the label wrote none before, or the page does not say", () => {
    const list = [onH];
    expect(relationsSettled(list, page([]), page([]))).toBe(list);
    const { writtenH: _w, ...unsaid } = page([1, 3]);
    expect(relationsSettled(list, unsaid, page([3]))).toBe(list);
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

describe("an arrow between atoms", () => {
  it("ties two atoms - or the H written in one's label - never an atom to itself, a bond or a gap", () => {
    expect(endsTaken("link", [{ atom: 1 }, { atom: 3 }])).toBe(true);
    expect(endsTaken("link", [{ atom: 1, h: true }, { atom: 2 }])).toBe(true);
    expect(endsTaken("link", [{ atom: 1, h: true }, { atom: 1 }])).toBe(false);
    expect(endsTaken("link", [{ atom: 1 }, { bond: 10 }])).toBe(false);
    expect(endsTaken("link", [{ atom: 1 }, { gap: [2, 3] }])).toBe(false);
    // (and an electron-pushing arrow never ends on a written H)
    expect(endsTaken("electrons", [{ atom: 1, h: true }, { atom: 2 }])).toBe(false);
  });

  it("reads with its heads, their shape, its line, its side and its colour", () => {
    const held = { id: 2, kind: "link", ends: [{ atom: 1, h: true }, { atom: 3 }], shape: { heads: [false, true], head: "filled", dash: true, side: -1 }, color: "#3355aa" };
    expect(relationRead(JSON.parse(JSON.stringify(held)))).toEqual(held);
    // (what does not read as such left out: as Meno draws one)
    expect(relationRead({ id: 2, kind: "link", ends: [{ atom: 1 }, { atom: 3 }], shape: { heads: "both", head: "round", dash: 1, side: 2 } })).toEqual({ id: 2, kind: "link", ends: [{ atom: 1 }, { atom: 3 }] });
    expect(relationRead({ id: 2, kind: "link", ends: [{ atom: 1 }, { bond: 10 }] })).toBeNull();
  });

  it("goes with an end's atom, and is the page's arrows between atoms, heads at both ends unless set", () => {
    const links: Relation[] = [{ id: 5, kind: "link", ends: [{ atom: 1 }, { atom: 3 }] }, { id: 6, kind: "link", ends: [{ atom: 2 }, { atom: 1 }], shape: { heads: [true, false] } }];
    const after: RefPage = { ...PAGE, atoms: PAGE.atoms.filter((a) => a.id !== 3), bonds: [], structures: [[2], [1]] };
    expect(relationsSettled(links, PAGE, after)).toEqual([links[1]]);
    expect(linkArrows([...SN2, ...links])).toEqual(links);
    expect(electronArrows([...SN2, ...links])).toEqual(SN2);
    expect(linkHeads(links[0])).toEqual([true, true]);
    expect(linkHeads(links[1])).toEqual([true, false]);
  });
});
