/**
 * The groups labels hold, brought from the form before: which atom each bond out leaves by, and whether the group was turned over with its
 * label, as the lengths of the bonds out tell them. The data is written here by hand, as JSON holds it, with the answer worked out from it.
 */
import { describe, expect, it } from "vitest";
import { groupsAsFiled, groupsBoundAsDrawn as converted, type GroupSince } from "./groupsBoundAsDrawn";
import type { SavedData } from "./index";

/** The converter, but for how the file had a group it reads otherwise (`since.filed`), which has a test of its own below. */
function groupsBoundAsDrawn(data: SavedData): SavedData {
  const out = converted(data);
  const without = (a: { abbrev?: { since?: GroupSince } }) => {
    if (!a?.abbrev?.since?.filed) return a;
    const { since: { filed: _had, ...since }, ...abbrev } = a.abbrev as { since: GroupSince };
    return { ...a, abbrev: { ...abbrev, ...(Object.keys(since).length ? { since } : {}) } };
  };
  return Array.isArray(out.atoms) ? { ...out, atoms: out.atoms.map(without) } : out;
}

/** An amino acid's N, CH and C=O under a label at the N: a zigzag of bonds 1.5 long, its O below the last. */
const HELD = {
  atoms: [
    { el: "N", x: 0, y: 0 },
    { el: "C", x: 1.2, y: 0.9 },
    { el: "C", x: 2.4, y: 0 },
    { el: "O", x: 2.4, y: -1.5 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1, stereo: "none" },
    { a1: 1, a2: 2, order: 1, stereo: "none" },
    { a1: 2, a2: 3, order: 2, stereo: "none" },
  ],
  attach: [0, 2],
};
/** The atoms it was bonded to: a C beside its N, and an N beside its C=O. */
const [LEFT, RIGHT] = [
  { x: -1.2, y: 0.9 },
  { x: 3.6, y: 0.9 },
];
type P = { x: number; y: number };

/** The label at 10, 20 with its two bonds out, the one to `first` listed first, `toward` the way that one went; and `turned`, where the page has been turned since. */
function file(toward: P | undefined, ends: [P, P] = [RIGHT, LEFT], turned: (p: P) => P = (p) => p, abbrev: object = HELD) {
  const atoms = ends.map((p, i) => ({ id: i + 2, el: "C", x: 10 + turned(p).x, y: 20 + turned(p).y }));
  return {
    atoms: [{ id: 1, el: "Xaa", x: 10, y: 20, abbrev: { ...abbrev, ...(toward ? { toward } : {}) } }, ...atoms],
    bonds: atoms.map((a, i) => ({ id: 10 + i, a: 1, b: a.id, order: 1 })),
  };
}
type Read = { attach: number[]; toward?: P; lends?: unknown; since?: GroupSince };
const read = (data: ReturnType<typeof file>): Read => ((groupsBoundAsDrawn(data).atoms as unknown[])[0] as { abbrev: Read }).abbrev;
const over = (p: P) => ({ x: -p.x, y: p.y });
const round = (p: P) => ({ x: -p.y, y: p.x });

describe("a group read otherwise than the file has it", () => {
  const since = (data: SavedData) => ((converted(data).atoms as { abbrev: Read }[])[0].abbrev.since);

  it("keeps how the file had it, for what was worked out of it then - and only where it is another way", () => {
    // (as made, and turned a quarter: as the file has it)
    for (const turned of [undefined, round]) expect(since(file(LEFT, [LEFT, RIGHT], turned))).toBeUndefined();
    // (turned over; its bonds the other way about)
    expect(since(file(LEFT, [LEFT, RIGHT], over))!.filed).toEqual({ attach: [0, 2], toward: LEFT });
    expect(since(file(RIGHT, [RIGHT, LEFT]))!.filed).toEqual({ attach: [0, 2], toward: RIGHT });
  });

  it("is put back as the file had it, with nothing left to settle", () => {
    for (const data of [file(LEFT, [LEFT, RIGHT], over), file(RIGHT, [RIGHT, LEFT]), file(LEFT, [LEFT, RIGHT])]) expect(groupsAsFiled(converted(data).atoms as unknown[])).toEqual(data.atoms);
  });
});

describe("a label with no group under it", () => {
  const els = ["OMe", "CO2Na", "Ph", "Ts", "C", "Cl", "Na", "H"];
  const atoms = els.map((el, i) => ({ id: i + 1, el, x: 2 * i, y: 0 }));

  it("says that it comes from there, as no element does, on the page and in what a workflow keeps off it", () => {
    const said = (d: unknown) => (d as { atoms: { el: string; labelSince?: true }[] }).atoms.flatMap((a) => (a.labelSince ? [a.el] : []));
    const out = converted({ atoms, bonds: [], sets: [{ drawnCollection: [{ atoms, bonds: [] }] }] });
    expect(said(out)).toEqual(["OMe", "CO2Na", "Ph", "Ts"]);
    expect(said((out.sets as { drawnCollection: unknown[] }[])[0].drawnCollection[0])).toEqual(["OMe", "CO2Na", "Ph", "Ts"]);
    // (beside a group under a label too)
    const data = file(LEFT, [LEFT, RIGHT]);
    expect(said(converted({ ...data, atoms: [...data.atoms, { id: 9, el: "OMe", x: 0, y: 0 }] }))).toEqual(["OMe"]);
  });

  it("is not looked for where there is none: the data as it was", () => {
    const plain = { atoms: atoms.filter((a) => ["C", "Cl", "Na", "H"].includes(a.el)), bonds: [] };
    expect(converted(plain).atoms).toBe(plain.atoms);
  });
});

describe("a group with two ways out", () => {
  it("as made and turned a quarter round: nothing to say", () => {
    for (const turned of [undefined, round]) expect(read(file(LEFT, [LEFT, RIGHT], turned))).toEqual({ ...HELD, toward: LEFT });
  });

  it("turned over: said to be, for only so are both its bonds as long as they were", () => {
    expect(read(file(LEFT, [LEFT, RIGHT], over))).toEqual({ ...HELD, toward: LEFT, since: { over: "turned" } });
  });

  it("its bonds listed the other way about: each at the atom it was drawn at - and over or not it cannot say, for about that line both are as long", () => {
    for (const turned of [undefined, round, over]) expect(read(file(RIGHT, [RIGHT, LEFT], turned))).toEqual({ ...HELD, attach: [2, 0], toward: RIGHT, since: { over: "unknown" } });
  });

  it("which way its other bond went is what the file says: which way its first did, worked out from it", () => {
    const { toward, ...rest } = read(file(LEFT));
    expect(rest).toEqual({ ...HELD, attach: [2, 0] });
    expect(toward!.x).toBeCloseTo(RIGHT.x, 9);
    expect(toward!.y).toBeCloseTo(RIGHT.y, 9);
  });

  it("the electrons its atoms lend go with the bonds they are lent to", () => {
    expect(read(file(RIGHT, [RIGHT, LEFT], undefined, { ...HELD, lends: [1, 0] }))).toMatchObject({ attach: [2, 0], lends: [0, 1] });
  });

  it("no length fits - the page laid out anew: as the file has it, with each other way it may be read", () => {
    const far = (p: P) => ({ x: p.x * 1.4, y: p.y * 1.4 });
    const { since, ...rest } = read(file(RIGHT, [RIGHT, LEFT], far));
    expect(rest).toEqual({ ...HELD, toward: RIGHT });
    expect(since).toEqual({ ways: [{ attach: [2, 0] }] });
  });

  it("every bond as long from the label itself - laid out anew as one atom: so too, though the lengths fit some way it may lie, and that said", () => {
    // (the N beside its C=O put 1.5 from the label, where the CH under it would be: 1.5 from the C=O's C too)
    const { since, ...rest } = read(file(LEFT, [LEFT, { x: 1.2, y: 0.9 }]));
    expect(rest).toEqual({ ...HELD, toward: LEFT });
    expect(since).toEqual({ ways: [{ attach: [2, 0] }], laid: true });
  });
});

describe("a group whose two bonds out leave by one atom", () => {
  // (three bonds at 120 degrees about that atom: its bonds out up and down to the left, its own down to the right)
  const way = (deg: number): P => ({ x: 1.5 * Math.cos((deg * Math.PI) / 180), y: 1.5 * Math.sin((deg * Math.PI) / 180) });
  const [UP, DOWN] = [way(90), way(210)];
  const FORK = { atoms: [{ el: "C", x: 0, y: 0 }, { el: "N", ...way(-30) }], bonds: [{ a1: 0, a2: 1, order: 2, stereo: "none" }], attach: [0] };
  const near = (p: P | undefined, q: P) => {
    expect(p!.x).toBeCloseTo(q.x, 9);
    expect(p!.y).toBeCloseTo(q.y, 9);
  };

  it("one of them goes as the file says one went, and is not its first - that one drawn again since: it lies as it was put", () => {
    for (const [said, first] of [[DOWN, UP], [UP, DOWN]]) {
      const { toward, ...rest } = read(file(said, [first, said], undefined, FORK));
      expect(rest).toEqual(FORK);
      near(toward, first);
    }
  });

  it("its first bond goes as the file says: what else it may be is by that bond, not by one that a turn by quarters would have brought elsewhere", () => {
    // (a cross: its own bond to the right, its bonds out to the left and up; about the first of them, level, one of the two turns over leaves all as it was)
    const [HERE, ABOVE] = [way(180), way(90)];
    const cross = { ...FORK, atoms: [FORK.atoms[0], { el: "N", ...way(0) }] };
    expect(read(file(HERE, [HERE, ABOVE], undefined, cross))).toEqual({ ...cross, toward: HERE, since: { ways: [{ attach: [0], over: true }] } });
  });

  it("the page turned over: said to be, for its own bond would lie on the other bond out; and it may be a turn that brought the other there", () => {
    const { toward, since, ...rest } = read(file(DOWN, [DOWN, UP], over, FORK));
    expect(rest).toEqual(FORK);
    expect(toward).toEqual(DOWN);
    expect(since!.over).toBe("turned");
    expect(since!.ways).toHaveLength(1);
    // (turned back by 120 degrees: its first bond, down to the right now, was the one up)
    expect(since!.ways![0]).not.toHaveProperty("over");
    near(since!.ways![0].toward, way(90));
  });

  it("the page turned over, and the other bond now where the first one was: as it was put, and what else it may be is said", () => {
    // (its own bond up; its bonds out down to the right and down to the left, which left to right changes about)
    const [LOW, RIGHT] = [way(210), way(-30)];
    const { toward, since, ...rest } = read(file(LOW, [LOW, RIGHT], over, { ...FORK, atoms: [FORK.atoms[0], { el: "N", ...way(90) }] }));
    expect(rest.attach).toEqual([0]);
    near(toward, RIGHT);
    expect(since).toEqual({ ways: [{ attach: [0], toward: LOW, over: true }] });
  });
});

describe("two labels side by side, the first one's bond to an atom the second took in", () => {
  // (a zigzag of atoms 1.5 apart, HELD's four at 0,0: its N bonded to an atom at LEFT, that one's own next atom at -2.4, 0 where the second label is)
  const FAR = { x: LEFT.x - 1.2, y: LEFT.y - 0.9 };
  const second = { atoms: [{ el: "C", x: 0, y: 0 }, { el: "C", x: LEFT.x - FAR.x, y: LEFT.y - FAR.y }], bonds: [{ a1: 0, a2: 1, order: 1, stereo: "none" }], attach: [0, 1] };
  const ONE = { ...HELD, attach: [0], toward: LEFT };
  const lies = (turned: (p: P) => P) => {
    const at = (p: P) => ({ x: 10 + turned(p).x, y: 20 + turned(p).y });
    const data = { atoms: [{ id: 1, el: "Xaa", ...at({ x: 0, y: 0 }), abbrev: ONE }, { id: 2, el: "Xab", ...at(FAR), abbrev: second }], bonds: [{ id: 10, a: 1, b: 2 }] };
    return (groupsBoundAsDrawn(data).atoms as { abbrev: Read }[])[0].abbrev;
  };

  it("is measured to that atom, where the second label's group has it: which way the bond to the label went is said, and nothing has turned but as the page has", () => {
    for (const turned of [(p: P) => p, round]) {
      const { toward, since, ...rest } = lies(turned);
      expect(rest).toEqual({ ...HELD, attach: [0] });
      expect(toward!.x).toBeCloseTo(FAR.x, 9);
      expect(toward!.y).toBeCloseTo(FAR.y, 9);
      // (level: it may have been turned over)
      expect(since).toEqual({ over: "unknown" });
    }
  });
});

describe("a group that says no way out", () => {
  // (a whole reagent under its label, and a bond drawn to it since)
  const NONE = { ...HELD, attach: [] };
  const pair = (first: object, second: object) => ({
    atoms: [{ id: 1, el: "Xaa", x: 0, y: 0, abbrev: first }, { id: 2, el: "Xab", x: 1.5, y: 0, abbrev: second }, { id: 3, el: "C", x: -1.5, y: 0 }],
    bonds: [{ id: 10, a: 1, b: 2 }, { id: 11, a: 1, b: 3 }],
  });
  const got = (data: ReturnType<typeof pair>) => (groupsBoundAsDrawn(data).atoms as { abbrev?: Read }[]).slice(0, 2).map((a) => a.abbrev);

  it("stays as it is, which atom its bond is at said to be unsaid; and so does the label whose first bond goes to it", () => {
    for (const first of [NONE, { ...HELD, toward: RIGHT }, HELD]) expect(got(pair(first, NONE))).toEqual([{ ...first, since: { unsaid: true } }, { ...NONE, since: { unsaid: true } }]);
  });

  it("bonded to nothing, a whole reagent on its own: nothing to say", () => {
    const { atoms } = pair(NONE, NONE);
    expect(groupsBoundAsDrawn({ atoms, bonds: [] })).toEqual({ atoms, bonds: [] });
  });
});

describe("the structures a workflow keeps off the page", () => {
  it("are read as the page's are: a large set's, a copied one's, and those earlier runs of a step gave", () => {
    const [was, now] = [file(RIGHT), converted(file(RIGHT))];
    expect(now).not.toEqual(was);
    const flow = (d: object) => ({
      sets: [{ id: 1 }, { id: 2, drawnCollection: [d, null] }],
      steps: [{ id: 3 }, { id: 4, runs: [{ kind: "x" }, { results: { molecules: [], drawn: { made: [d], rest: [d] } } }] }],
    });
    expect(converted({ atoms: [], bonds: [], ...flow(was) })).toEqual({ atoms: [], bonds: [], ...flow(now) });
    const { sets } = flow(was);
    expect(converted({ ...was, flow: { sets } })).toEqual({ ...now, flow: { sets: flow(now).sets } });
  });
});

describe("a group with one way out", () => {
  const ONE = { ...HELD, attach: [0] };
  const one = (turned?: (p: P) => P, toward: P | undefined = LEFT) => {
    const { atoms, bonds } = file(toward, [LEFT, RIGHT], turned, ONE);
    return read({ atoms: atoms.slice(0, 2), bonds: bonds.slice(0, 1) });
  };

  it("its bond slanted, as it went: nothing to say", () => {
    expect(one()).toEqual({ ...ONE, toward: LEFT });
  });

  it("its bond turned since: it may have been turned over", () => {
    for (const turned of [round, over]) expect(one(turned)).toEqual({ ...ONE, toward: LEFT, since: { over: "unknown" } });
  });

  it("its bond level or upright, never turned: the same, for one of the two turns over leaves that as it was", () => {
    for (const p of [{ x: -1.5, y: 0 }, { x: 0, y: 1.5 }]) {
      const data = file(p, [p, RIGHT], undefined, ONE);
      expect(read({ atoms: data.atoms.slice(0, 2), bonds: data.bonds.slice(0, 1) })).toEqual({ ...ONE, toward: p, since: { over: "unknown" } });
    }
  });

  it("no bond out, or data that does not read: as it is", () => {
    const alone = { atoms: [file(undefined, undefined, undefined, ONE).atoms[0]], bonds: [] };
    expect(groupsBoundAsDrawn(alone)).toEqual(alone);
    for (const data of [{}, { atoms: 3, bonds: [] }, { atoms: [null, { id: 1, x: 0, y: 0, abbrev: { atoms: "C" } }], bonds: [null, { a: "x" }] }]) expect(groupsBoundAsDrawn(data)).toEqual(data);
  });
});

describe("a group that does not say which way its bond went", () => {
  it("lies as the other groups of its structure do, that one's bonds telling it", () => {
    // (the label at 10, 20, its C=O bonded to the N of a second one, at 13.6, 20.9, whose own C=O is bonded to an atom on)
    const second = { ...HELD, atoms: HELD.atoms.map((a) => ({ ...a, y: -a.y })) };
    const at = (p: P, turned: (p: P) => P) => ({ x: 10 + turned(p).x, y: 20 + turned(p).y });
    for (const [turned, says] of [[(p: P) => p, undefined], [round, undefined], [over, { over: "turned" }]] as const) {
      const data = {
        atoms: [
          { id: 1, el: "Xaa", ...at({ x: 0, y: 0 }, turned), abbrev: { ...HELD, toward: LEFT } },
          { id: 2, el: "C", ...at(LEFT, turned) },
          { id: 3, el: "Xab", ...at(RIGHT, turned), abbrev: second },
          { id: 4, el: "C", ...at({ x: RIGHT.x + 3.6, y: 0 }, turned) },
        ],
        bonds: [{ id: 10, a: 1, b: 2 }, { id: 11, a: 1, b: 3 }, { id: 12, a: 3, b: 4 }],
      };
      const got = (groupsBoundAsDrawn(data).atoms as { abbrev?: Read }[])[2].abbrev!;
      expect(got.attach).toEqual([0, 2]);
      expect(got.since).toEqual(says);
      // (its N's bond went to the first one's label, 3.6 back and 0.9 down)
      expect(got.toward!.x).toBeCloseTo(-3.6, 9);
      expect(got.toward!.y).toBeCloseTo(-0.9, 9);
    }
  });

  it("with one way out too, whatever a third that cannot tell may be", () => {
    // (the N at the end of the first one's C=O and a C on it under a label; and the C beside its N one with a C of its own)
    const at = (p: P) => ({ x: 10 - p.x, y: 20 + p.y });
    const pair = (x: number, y: number) => ({ atoms: [{ el: "N", x: 0, y: 0 }, { el: "C", x, y }], bonds: [{ a1: 0, a2: 1, order: 1, stereo: "none" }], attach: [0] });
    const data = {
      atoms: [
        { id: 1, el: "Xaa", ...at({ x: 0, y: 0 }), abbrev: { ...HELD, toward: LEFT } },
        { id: 2, el: "Yy", ...at(LEFT), abbrev: { ...pair(-1.2, 0.9), toward: { x: 1.2, y: -0.9 } } },
        { id: 3, el: "Zz", ...at(RIGHT), abbrev: pair(1.2, -0.9) },
      ],
      bonds: [{ id: 10, a: 1, b: 2 }, { id: 11, a: 1, b: 3 }],
    };
    const [, second, third] = (groupsBoundAsDrawn(data).atoms as { abbrev: Read }[]).map((a) => a.abbrev);
    expect(second.since).toEqual({ over: "with" });
    expect(third.since).toEqual({ over: "turned" });
    expect(third.toward!.x).toBeCloseTo(-3.6, 9);
    expect(third.toward!.y).toBeCloseTo(-0.9, 9);
  });
});
