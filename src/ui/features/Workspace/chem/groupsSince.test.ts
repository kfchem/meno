/**
 * Pages and copies saved before a group under a label was turned over with it (lib/fileForms/groupsBoundAsDrawn, chem/groupsSince), opened:
 * what the file tells is put right, and what it does not is marked for the chemist to check, once, until it is settled
 * (docs/EDITOR-2D.md, *A group held under its label*). Each drawing is written here by hand, atom by atom, and what it is, is read from it
 * drawn out; `saved` is what an earlier Meno wrote of it, its groups under labels, turned as that one turned a page: the atoms on it and
 * their wedges, and nothing of a group.
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import type { Atom, Bond, Model } from "../store/types";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { atomAs } from "../utils/atomAs";
import { readRecord, recordText } from "../utils/copyPaste";
import { doubtsOf, LABEL_SAID } from "../utils/labelMarks";
import { layoutNoteLines, layoutNotesKey, layoutNotesOf, structureNoteSays, structureNotesOf } from "../utils/layoutNotes";
import { readMarks } from "../utils/readMarks";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { cleanUp } from "./cleanUp";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";

vi.mock("../../../../lib/roles/worker", () => ({ chemAtHand: async () => false, chemWorker: async () => Promise.reject(new Error("no workers in tests")) }));

/** Across a bond of 1.5 lying at 30 degrees, and up it. */
const X = 1.5 * Math.cos(Math.PI / 6);
const Y = 0.75;

type Drawn = { atoms: [el: string, x: number, y: number][]; bonds: [a: number, b: number, order?: 1 | 2, wedge?: "up" | "down"][] };
/** A label: what it says, and the atoms under it, by their places in the drawing, the first the one it stands at. */
type Under = { label: string; inside: number[] };
type Turn = "as made" | "a quarter round" | "half round" | "left to right" | "top to bottom";
const TURNS: readonly Turn[] = ["as made", "a quarter round", "half round", "left to right", "top to bottom"];

const PUT: Record<Turn, (x: number, y: number) => [number, number]> = {
  "as made": (x, y) => [x, y],
  "a quarter round": (x, y) => [-y, x],
  "half round": (x, y) => [-x, -y],
  "left to right": (x, y) => [-x, y],
  "top to bottom": (x, y) => [x, -y],
};
const isOver = (turn: Turn) => turn === "left to right" || turn === "top to bottom";
const wedge = (w: "up" | "down" | undefined, over: boolean) => (!w ? ("none" as const) : (w === "up") !== over ? ("up" as const) : ("down" as const));

/** The drawing, every atom of it drawn, as a page turned so. */
function whole(d: Drawn, turn: Turn = "as made"): Model {
  const at = d.atoms.map(([, x, y]) => PUT[turn](x, y));
  return {
    atoms: d.atoms.map(([el], i): Atom => ({ id: i + 1, el, x: at[i][0], y: at[i][1], r: 0.9 })),
    bonds: d.bonds.map(([a, b, order = 1, w], i): Bond => ({ id: 100 + i, a: a + 1, b: b + 1, order, stereo: wedge(w, isOver(turn)) })),
  };
}

/** What an earlier Meno saved of the drawing with the groups `under` labels, the page turned so since: its atoms and bonds as JSON holds them. */
function saved(d: Drawn, under: Under[], turn: Turn = "as made"): { atoms: Record<string, unknown>[]; bonds: Record<string, unknown>[] } {
  const holder = new Map(under.flatMap(({ inside }) => inside.map((i): [number, number] => [i, inside[0]])));
  const drawn = new Set(d.atoms.map((_, i) => i));
  const page = whole(d, turn);
  const abbrev = new Map(
    under.map(({ inside }): [number, unknown] => {
      const [, hx, hy] = d.atoms[inside[0]];
      const out = d.bonds.filter(([a, b]) => inside.includes(a) !== inside.includes(b));
      const ends = [...new Set([inside[0], ...out.map(([a, b]) => (inside.includes(a) ? a : b))])].filter((i) => out.some(([a, b]) => a === i || b === i));
      const beyond = inside.includes(out[0][0]) ? out[0][1] : out[0][0];
      // (a bond to an atom under a label made before it: which way it went, that Meno did not keep)
      const toward = drawn.has(beyond) ? { toward: { x: d.atoms[beyond][1] - hx, y: d.atoms[beyond][2] - hy } } : {};
      for (const i of inside.slice(1)) drawn.delete(i);
      const own = d.bonds.filter(([a, b]) => inside.includes(a) && inside.includes(b));
      return [
        inside[0],
        {
          atoms: inside.map((i) => ({ el: d.atoms[i][0], x: d.atoms[i][1] - hx, y: d.atoms[i][2] - hy })),
          bonds: own.map(([a, b, order = 1, w]) => ({ a1: inside.indexOf(a), a2: inside.indexOf(b), order, stereo: wedge(w, false), ...(w ? { narrow: inside.indexOf(a) } : {}) })),
          attach: ends.map((i) => inside.indexOf(i)),
          ...toward,
        },
      ];
    }),
  );
  const said = new Map(under.map(({ label, inside }) => [inside[0], label]));
  return {
    atoms: page.atoms.flatMap((a, i) => (drawn.has(i) ? [{ ...a, ...(said.has(i) ? { el: said.get(i), abbrev: abbrev.get(i) } : {}) }] : [])),
    bonds: page.bonds.flatMap((b, i) => {
      const [p, q] = d.bonds[i].slice(0, 2).map((k) => holder.get(k as number) ?? (k as number));
      return p === q ? [] : [{ ...b, a: p + 1, b: q + 1, ...(d.bonds[i][3] ? { narrow: p + 1 } : {}) }];
    }),
  };
}

/** A workspace's text opened on a page, as a .meno is. */
function opened(text: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(text)!, true);
  return { store, doc, model: () => store.getState().model, text: () => workspaceText({ ...store.getState(), molecules3d: [] } as never) };
}
const page = (d: ReturnType<typeof saved>, version = 5) => opened(JSON.stringify({ format: "meno-workspace", version, ...d }));

/** What a page's one structure is, its groups drawn out. */
const what = (m: Model) => {
  const { text, complete } = identityOfDrawn(labelsDrawnOut(m));
  return `${text} ${complete}`;
};
/** What the marks standing on it ask to be checked. */
const asks = (m: Model) => {
  const standing = readMarks(m).atoms;
  return m.atoms.flatMap((a) => (standing.has(a.id) ? doubtsOf(a) : []));
};

/** (E)-Acetaldehyde O-methyl oxime, its double bond slanted; and with it level. */
const OXIME: Drawn = {
  atoms: [
    ["C", -2 * X, 0],
    ["C", -X, Y],
    ["N", 0, 0],
    ["O", X, Y],
    ["C", 2 * X, 0],
  ],
  bonds: [[0, 1], [1, 2, 2], [2, 3], [3, 4]],
};
const Z_OXIME: Drawn = { ...OXIME, atoms: [["C", -X, Y + 1.5], ...OXIME.atoms.slice(1)] };
const [c, s] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
const LEVEL: Drawn = { ...OXIME, atoms: OXIME.atoms.map(([el, x, y]) => [el, x * c - y * s, x * s + y * c]) };
const NOME: Under[] = [{ label: "NOMe", inside: [2, 3, 4] }];

/** 1-Bromo-1-fluoroethane, one enantiomer: its wedge within CHFMe, or on the bond to the bromine. */
const CENTRE: Drawn = {
  atoms: [
    ["Br", -X, Y],
    ["C", 0, 0],
    ["F", X, Y],
    ["C", 0, -1.5],
  ],
  bonds: [[1, 0], [1, 2, 1, "up"], [1, 3]],
};
const AT_BROMINE: Drawn = { ...CENTRE, bonds: [[1, 0, 1, "up"], [1, 2], [1, 3]] };
const CHFME: Under[] = [{ label: "CHFMe", inside: [1, 2, 3] }];

/** N-Acetylalanine N-methylamide, the bond to the methylamide's N listed first: alanine is left by its N and by its C=O. */
const RESIDUE: Drawn = {
  atoms: [
    ["C", -2 * X, 0],
    ["C", -X, Y],
    ["O", -X, Y + 1.5],
    ["N", 0, 0],
    ["C", X, Y],
    ["C", X, Y + 1.5],
    ["C", 2 * X, 0],
    ["O", 2 * X, -1.5],
    ["N", 3 * X, Y],
    ["C", 4 * X, 0],
  ],
  bonds: [[6, 8], [0, 1], [1, 2, 2], [1, 3], [3, 4], [4, 5, 1, "up"], [4, 6], [6, 7, 2], [8, 9]],
};
const ALA: Under[] = [{ label: "Ala", inside: [3, 4, 5, 6, 7] }];

/** The same with glycine after the alanine, each under a label of its own, bonded to each other. */
const TWO: Drawn = {
  atoms: [...RESIDUE.atoms, ["C", 5 * X, Y], ["O", 5 * X, Y + 1.5], ["N", 6 * X, 0], ["C", 7 * X, Y]],
  bonds: [...RESIDUE.bonds, [9, 10], [10, 11, 2], [10, 12], [12, 13]],
};
const ALA_GLY: Under[] = [...ALA, { label: "Gly", inside: [8, 9, 10, 11] }];

/** (E)-1-Methoxybut-2-ene, the second CH and the CH2 under one label. */
const BUTENE: Drawn = {
  atoms: [["C", -2 * X, 0], ["C", -X, Y], ["C", 0, 0], ["C", X, Y], ["O", 2 * X, 0], ["C", 3 * X, Y]],
  bonds: [[0, 1], [1, 2, 2], [2, 3], [3, 4], [4, 5]],
};
const CHCH2: Under[] = [{ label: "CHCH2", inside: [2, 3] }];
/** An oxime ether at the other end of it: MeO-CH2-CH=CH-CH=NOMe, both double bonds E. */
const BOTH: Drawn = {
  atoms: [...BUTENE.atoms, ["N", -3 * X, Y], ["O", -4 * X, 0], ["C", -5 * X, Y]],
  bonds: [...BUTENE.bonds, [0, 6, 2], [6, 7], [7, 8]],
};

describe("a page saved with a group under a label, one bond out of it", () => {
  it.each(TURNS.slice(0, 3))("%s: E or Z as it was drawn", (turn) => {
    expect(what(page(saved(OXIME, NOME, turn)).model())).toBe(what(whole(OXIME)));
  });

  it("a slanted double bond: no mark where it goes as it went, one where it has turned", () => {
    expect(TURNS.map((turn) => asks(page(saved(OXIME, NOME, turn)).model()))).toEqual([[], ["ez"], ["ez"], ["ez"], ["ez"]]);
  });

  it("turned over by an earlier Meno: reads as only turned, as the file says", () => {
    for (const turn of ["left to right", "top to bottom"] as const) {
      const now = what(page(saved(OXIME, NOME, turn)).model());
      expect(now).toBe(what(whole(Z_OXIME)));
      expect(now).not.toBe(what(whole(OXIME)));
    }
  });

  it("a level double bond never turned: marked, for the file cannot tell it from one turned over", () => {
    const m = page(saved(LEVEL, NOME)).model();
    expect(what(m)).toBe(what(whole(OXIME)));
    expect(asks(m)).toEqual(["ez"]);
  });

  it.each(TURNS)("the C=N of a label to be checked, %s: asked of that label alone, not of one beside its other end, which turns about its own bond", (turn) => {
    // (isobutyraldehyde O-methyl oxime)
    const d: Drawn = {
      atoms: [...LEVEL.atoms, ["C", LEVEL.atoms[0][1] - 1.5, LEVEL.atoms[0][2]], ["C", LEVEL.atoms[0][1], LEVEL.atoms[0][2] - 1.5]],
      bonds: [...OXIME.bonds, [0, 5], [0, 6]],
    };
    const m = page(saved(d, [{ label: "CHMe2", inside: [0, 5, 6] }, ...NOME], turn)).model();
    expect(["CHMe2", "NOMe"].map((el) => doubtsOf(m.atoms.find((a) => a.el === el)!))).toEqual([[], ["ez"]]);
  });

  it.each(TURNS)("a centre stated within the group, %s: right, and no mark", (turn) => {
    const m = page(saved(CENTRE, CHFME, turn)).model();
    expect(what(m)).toBe(what(whole(CENTRE)));
    expect(asks(m)).toEqual([]);
  });

  it("a centre stated by the wedge on the label's own bond: marked once that bond has turned", () => {
    expect(TURNS.map((turn) => asks(page(saved(AT_BROMINE, CHFME, turn)).model()))).toEqual([[], ["rs"], ["rs"], ["rs"], ["rs"]]);
  });
});

describe("a page saved with a group with two ways out under a label", () => {
  it.each(TURNS)("%s: each bond at its own atom, the centre as it was drawn, and no mark, whichever bond is listed first", (turn) => {
    for (const d of [RESIDUE, { ...RESIDUE, bonds: [...RESIDUE.bonds].reverse() }]) {
      const m = page(saved(d, ALA, turn)).model();
      expect(what(m)).toBe(what(whole(RESIDUE)));
      expect(asks(m)).toEqual([]);
    }
  });

  it.each(TURNS)("two of them bonded to each other, %s: the same", (turn) => {
    const file = saved(TWO, ALA_GLY, turn);
    // (the second's bond goes to an atom the first holds: the file does not say which way it went)
    expect(file.atoms.flatMap((a) => (a.abbrev ? ["toward" in (a.abbrev as object)] : []))).toEqual([true, false]);
    const m = page(file).model();
    expect(what(m)).toBe(what(whole(TWO)));
    expect(asks(m)).toEqual([]);
  });

  it.each(TURNS)("a double bond out of it, %s: E as it was drawn, and no mark, for its other bond tells how it lies", (turn) => {
    const m = page(saved(BUTENE, CHCH2, turn)).model();
    expect(what(m)).toBe(what(whole(BUTENE)));
    expect(asks(m)).toEqual([]);
  });

  it.each(TURNS)("%s, of a file that lists its bonds out in another order than its bonds: right, or marked", (turn) => {
    // (serinamide's CH and CH2: three bonds out, two of them at the CH, which its wedge is at)
    const SERINE: Drawn = {
      atoms: [["N", -X, -Y], ["C", 0, 0], ["C", 0, 1.5], ["O", X, 2.25], ["C", X, -Y], ["O", X, -Y - 1.5], ["N", 2 * X, 0]],
      bonds: [[1, 4], [0, 1], [1, 2, 1, "up"], [2, 3], [4, 5, 2], [4, 6]],
    };
    for (const [d, inside] of [[BUTENE, [2, 3]], [SERINE, [1, 2]]] as [Drawn, number[]][]) {
      const file = saved(d, [{ label: "CHCH2", inside }], turn);
      const m = page({ ...file, bonds: [...file.bonds.slice(1), file.bonds[0]] }).model();
      expect(what(m) === what(whole(d)) || asks(m).length > 0).toBe(true);
      // (never turned, a bond goes just as the file says one went: right)
      if (turn === "as made") expect(what(m)).toBe(what(whole(d)));
    }
  });

  it("turned over with another of its structure that cannot tell: that one turned over too, and marked", () => {
    for (const turn of ["left to right", "top to bottom"] as const) {
      const m = page(saved(BOTH, [...CHCH2, { label: "NOMe", inside: [6, 7, 8] }], turn)).model();
      expect(what(m)).toBe(what(whole(BOTH)));
      expect(asks(m)).toEqual(["ez"]);
    }
  });

  it("laid out with other bond lengths since: read as the file has it, and marked", () => {
    const file = saved(RESIDUE, ALA);
    const far = file.atoms.map((a) => ({ ...a, x: (a.x as number) * 1.3, y: (a.y as number) * 1.3 }));
    const m = page({ ...file, atoms: far }).model();
    expect(asks(m)).toContain("ways");
    expect(layoutNoteLines(layoutNotesOf(m)[0])).toContain(LABEL_SAID.ways);
  });

  type P = { x: number; y: number };
  describe("laid out anew since with each label standing for one atom, its bonds as long from the label", () => {
    /** The page with its one label at 0, 0 and its two bonds out 1.5 from it, going so. */
    const laid = (d: Drawn, under: Under[], ...deg: number[]) => {
      const file = saved(d, under);
      const [label] = file.atoms.filter((a) => a.abbrev);
      const ends = file.bonds.flatMap((b) => (b.a === label.id ? [b.b] : b.b === label.id ? [b.a] : []));
      const at = new Map(ends.map((id, k) => [id, { x: 1.5 * Math.cos((deg[k] * Math.PI) / 180), y: 1.5 * Math.sin((deg[k] * Math.PI) / 180) }]));
      return page({ ...file, atoms: file.atoms.map((a) => ({ ...a, x: 0, y: 0, ...(at.get(a.id as number) ?? {}) })) }).model();
    };

    it("which atom each bond is at is to be checked, though some way the group may lie they are as long from two of its atoms too", () => {
      // (ethyl 3-aminopropanoate, its OCH2 and its C(=O)CH2 without the O each under a label; and the page as Clean-up left it, where the
      //  lengths fit with the first one's bonds each at the other atom)
      const d: Drawn = {
        atoms: [["C", 3 * X, 0], ["C", 2 * X, Y], ["O", X, 0], ["C", 0, Y], ["O", 0, Y + 1.5], ["C", -X, 0], ["C", -2 * X, Y], ["N", -3 * X, 0]],
        bonds: [[0, 1], [1, 2], [2, 3], [3, 4, 2], [3, 5], [5, 6], [6, 7]],
      };
      const now = new Map<unknown, P>([[1, { x: -X, y: -Y }], [2, { x: 0, y: 0 }], [4, { x: 0, y: 1.5 }], [5, { x: -X, y: 1.5 + Y }], [7, { x: X, y: 1.5 + Y }], [8, { x: 2 * X, y: 1.5 }]]);
      const file = saved(d, [{ label: "CCH2", inside: [3, 5] }, { label: "CH2O", inside: [1, 2] }]);
      const m = page({ ...file, atoms: file.atoms.map((a) => ({ ...a, ...now.get(a.id) })) }).model();
      expect(asks(m)).toEqual(["ways", "ways"]);
    });

    it("and so is a configuration the group states where its bonds leave it, but not in its ring", () => {
      const ene: Drawn = { atoms: [["C", -X, Y], ["C", 0, 0], ["C", 0, -1.5], ["C", X, -1.5 - Y]], bonds: [[0, 1], [1, 2, 2], [2, 3]] };
      expect(asks(laid(ene, [{ label: "CHCH", inside: [1, 2] }], 150, -30))).toEqual(["ez"]);
      const centre: Drawn = { atoms: [["C", -X, Y], ["C", 0, 0], ["C", 0, -1.5], ["C", X, -1.5 - Y], ["F", X, Y]], bonds: [[0, 1], [1, 2], [2, 3], [1, 4, 1, "up"]] };
      expect(asks(laid(centre, [{ label: "CHFCH2", inside: [1, 2, 4] }], 150, -30))).toContain("rs");
      const ring: Drawn["atoms"] = [0, 1, 2, 3, 4, 5].map((k) => ["C", 1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3)]);
      const arene: Drawn = { atoms: [...ring, ["O", 3, 0], ["F", -3, 0]], bonds: [[0, 1, 2], [1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 0], [3, 7], [0, 6]] };
      expect(asks(laid(arene, [{ label: "C6H4", inside: [0, 1, 2, 3, 4, 5] }], 150, -30))).toEqual([]);
    });
  });

  it("the two ways alike - a 1,4-phenylene's: no mark, whichever bond is at which", () => {
    const ring: Drawn["atoms"] = [0, 1, 2, 3, 4, 5].map((k) => ["C", 1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3)]);
    const d: Drawn = { atoms: [...ring, ["O", 3, 0], ["F", -3, 0]], bonds: [[0, 1, 2], [1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 0], [3, 7], [0, 6]] };
    const file = saved(d, [{ label: "C6H4", inside: [0, 1, 2, 3, 4, 5] }]);
    for (const by of [1, 1.3]) {
      const m = page({ ...file, atoms: file.atoms.map((a) => ({ ...a, x: (a.x as number) * by, y: (a.y as number) * by })) }).model();
      expect(what(m)).toBe(what(whole(d)));
      expect(asks(m)).toEqual([]);
    }
  });
});

describe("a page saved with a group whose configuration hangs on another across a ring", () => {
  // (a cyclobutane on its corner, 1.5 to a side: at its left a double bond to the group, level; at its right what the group's side hangs on)
  const D = 1.5 * Math.SQRT1_2;
  const ring: Drawn["atoms"] = [["C", 0, 0], ["C", D, D], ["C", 2 * D, 0], ["C", D, -D]];
  const round: Drawn["bonds"] = [[0, 1], [1, 2], [2, 3], [3, 0]];
  const left: Drawn["atoms"] = [["N", -1.5, 0], ["O", -2.25, 1.5 * Math.sin(Math.PI / 3)], ["C", -3.75, 1.5 * Math.sin(Math.PI / 3)]];
  // (3-fluorocyclobutanone O-methyl oxime, and 3-ethylidenecyclobutanone O-methyl oxime)
  const AT_CENTRE: Drawn = { atoms: [...ring, ...left, ["F", 2 * D + 1.5, 0]], bonds: [...round, [0, 4, 2], [4, 5], [5, 6], [2, 7, 1, "up"]] };
  const AT_DOUBLE: Drawn = { atoms: [...ring, ...left, ["C", 2 * D + 1.5, 0], ["C", 2 * D + 2.25, 1.5 * Math.sin(Math.PI / 3)]], bonds: [...round, [0, 4, 2], [4, 5], [5, 6], [2, 7, 2], [7, 8]] };
  const OXIME_OF_RING: Under[] = [{ label: "NOMe", inside: [4, 5, 6] }];

  it.each(TURNS)("%s: right, or marked to check E or Z", (turn) => {
    for (const d of [AT_CENTRE, AT_DOUBLE]) {
      const m = page(saved(d, OXIME_OF_RING, turn)).model();
      expect(what(m) === what(whole(d))).toBe(!isOver(turn));
      expect(asks(m)).toEqual(["ez"]);
    }
  });

  it("beside another label that says so by itself: both marked", () => {
    // (the ethylidene's methyl now the CH of a second oxime ether, CH=N-OMe)
    const [x, y] = [2 * D + 2.25, 1.5 * Math.sin(Math.PI / 3)];
    const both: Drawn = { atoms: [...AT_DOUBLE.atoms, ["N", x + 1.5, y], ["O", x + 2.25, 2 * y], ["C", x + 3.75, 2 * y]], bonds: [...AT_DOUBLE.bonds, [8, 9, 2], [9, 10], [10, 11]] };
    for (const turn of ["left to right", "top to bottom"] as const) {
      expect(asks(page(saved(both, [...OXIME_OF_RING, { label: "NOMe", inside: [9, 10, 11] }], turn)).model())).toEqual(["ez", "ez"]);
    }
  });

  it("nothing for it to hang on: no mark", () => {
    const d: Drawn = { atoms: AT_CENTRE.atoms.slice(0, 7), bonds: AT_CENTRE.bonds.slice(0, 7) };
    for (const turn of TURNS) expect(asks(page(saved(d, OXIME_OF_RING, turn)).model())).toEqual([]);
  });
});

describe("a page saved with two labels side by side, the first one's bond to an atom the second took in", () => {
  // (1-(fluoromethylidene)-4-methylcyclohexane: its CHMe under one label, then the C=CHF with the two ring atoms on to the CHMe under another)
  const RING: Drawn = {
    atoms: [["C", 0, 1.5], ["C", X, Y], ["C", X, -Y], ["C", 0, -1.5], ["C", -X, -Y], ["C", -X, Y], ["C", 0, 3], ["F", X, 3 + Y], ["C", 0, -3]],
    bonds: [[4, 3], [3, 2], [2, 1], [1, 0], [0, 5], [5, 4], [0, 6, 2], [6, 7], [3, 8, 1, "up"]],
  };
  const BESIDE: Under[] = [{ label: "CHMe", inside: [3, 8] }, { label: "C5", inside: [0, 6, 7, 5, 4] }];

  it.each(TURNS)("%s: the configuration it was drawn in", (turn) => {
    const file = saved(RING, BESIDE, turn);
    // (the bond the file says of the first went to an atom that is on the page no more)
    expect(file.atoms.map((a) => a.id)).toEqual([1, 2, 3, 4]);
    expect(what(page(file).model())).toBe(what(whole(RING)));
  });
});

describe("a page saved with two labels side by side, the bond between them listed first and the file saying which way another went", () => {
  // (tartaric acid, each half under a label but for its C=O's O: an atom the other half holds is, by accident, as far as that label stands)
  const TARTARIC: Drawn = {
    atoms: [["C", 0, 0], ["C", -X, -Y], ["O", -X, -2.25], ["O", 0, 1.5], ["O", -2 * X, 0], ["C", 2 * X, 0], ["C", X, -Y], ["O", X, -2.25], ["O", 3 * X, -Y], ["O", 2 * X, 1.5]],
    bonds: [[5, 9, 2], [1, 4, 2], [0, 1], [1, 2], [0, 3, 1, "down"], [0, 6], [5, 6], [6, 7, 1, "down"], [5, 8]],
  };
  const HALVES: Under[] = [{ label: "CHOHCOOH", inside: [0, 1, 2, 3] }, { label: "COHCHOH", inside: [5, 6, 7, 8] }];

  it.each(TURNS)("%s: a bond as long as the file's is taken for that one first, and it is the compound it was drawn as", (turn) => {
    const file = saved(TARTARIC, HALVES, turn);
    const between = file.bonds.filter((b) => file.atoms.every((a) => ![b.a, b.b].includes(a.id) || a.abbrev));
    expect(between).toHaveLength(1);
    expect(what(page({ ...file, bonds: [...between, ...file.bonds.filter((b) => b !== between[0])] }).model())).toBe(what(whole(TARTARIC)));
  });
});

describe("a page saved with a group both of whose bonds out leave by one atom", () => {
  // (acetohydroximoyl fluoride O-methyl ether, its C=NOMe under the label: 120 degrees about the C)
  const FORK: Drawn = {
    atoms: [["C", 0, 1.5], ["F", -X, -Y], ["C", 0, 0], ["N", X, -Y], ["O", 2 * X, 0], ["C", 3 * X, -Y]],
    bonds: [[2, 1], [2, 0], [2, 3, 2], [3, 4], [4, 5]],
  };
  const CNOME: Under[] = [{ label: "CNOMe", inside: [2, 3, 4, 5] }];
  const listed = (turn: Turn, again: boolean) => {
    const file = saved(FORK, CNOME, turn);
    return page(again ? { ...file, bonds: [...file.bonds].reverse() } : file).model();
  };

  it("its first bond taken away and drawn again: the configuration that version read, and no mark", () => {
    const m = listed("as made", true);
    expect(what(m)).toBe(what(whole(FORK)));
    expect(asks(m)).toEqual([]);
  });

  it.each(TURNS)("%s, whichever is listed first: right, or marked", (turn) => {
    for (const again of [false, true]) {
      const m = listed(turn, again);
      expect(what(m) === what(whole(FORK)) || asks(m).length > 0).toBe(true);
    }
  });
});

describe("two whole reagents under labels, a bond drawn from one to the other", () => {
  // (triethylamine and acetic acid, each group saying no way out)
  const amine = { atoms: [["N", 0, 0], ["C", X, Y], ["C", 2 * X, 0], ["C", -X, Y], ["C", -2 * X, 0], ["C", 0, -1.5], ["C", X, -2.25]], bonds: [[0, 1], [1, 2], [0, 3], [3, 4], [0, 5], [5, 6]] } as const;
  const acid = { atoms: [["C", 0, 0], ["C", X, Y], ["O", X, Y + 1.5], ["O", 2 * X, 0]], bonds: [[0, 1], [1, 2, 2], [1, 3]] } as const;
  const under = (g: typeof amine | typeof acid) => ({
    atoms: g.atoms.map(([el, x, y]) => ({ el, x, y })),
    bonds: g.bonds.map(([a1, a2, order = 1]: readonly number[]) => ({ a1, a2, order, stereo: "none" })),
    attach: [],
  });
  const file = {
    atoms: [{ id: 1, el: "Et3N", x: 0, y: 0, r: 0.9, abbrev: under(amine) }, { id: 2, el: "AcOH", x: 1.5, y: 0, r: 0.9, abbrev: under(acid) }],
    bonds: [{ id: 100, a: 1, b: 2, order: 1, stereo: "none" }],
  };

  it("opens, from a page and from a copy, each label as it was and ringed", () => {
    const m = page(file).model();
    expect(m.atoms.map((a) => a.abbrev)).toEqual(file.atoms.map((a) => a.abbrev));
    expect(asks(m)).toEqual(["ways", "ways"]);
    const copy = readRecord(JSON.stringify({ format: "meno-structure", version: 3, ...file }));
    expect(asks({ atoms: copy!.atoms, bonds: copy!.bonds })).toEqual(["ways", "ways"]);
  });
});

describe("the mark", () => {
  const over = () => page(saved(OXIME, NOME, "left to right"));

  it("is said by the structure's one mark, and is on the label's ring", () => {
    const m = over().model();
    expect(LABEL_SAID.ez).toBe("Check E or Z here: an earlier version may have lost it when this label was turned over.");
    expect(structureNoteSays(structureNotesOf(m)[0], "")).toEqual({ warnings: [LABEL_SAID.ez], info: [] });
    expect([...readMarks(m).atoms]).toEqual([[3, LABEL_SAID.ez]]);
  });

  it("of two labels in one structure says how many", () => {
    // (both ends of a chain: MeON=CH-CH=NOMe)
    const d: Drawn = {
      atoms: [["C", -2 * X, 0], ["C", -X, Y], ["N", 0, 0], ["O", X, Y], ["C", 2 * X, 0], ["N", -3 * X, Y], ["O", -4 * X, 0], ["C", -5 * X, Y]],
      bonds: [[0, 1], [1, 2, 2], [2, 3], [3, 4], [0, 5, 2], [5, 6], [6, 7]],
    };
    const m = page(saved(d, [...NOME, { label: "NOMe", inside: [5, 6, 7] }], "left to right")).model();
    expect(layoutNotesOf(m).map(layoutNoteLines)).toEqual([["Check E or Z at 2 labels: an earlier version may have lost it when they were turned over (ringed)."]]);
  });

  it("is on a page 0.1.37 wrote, on one of a version before it, and on a copy of either", () => {
    const file = saved(OXIME, NOME, "left to right");
    for (const version of [5, 4]) expect(asks(page(file, version).model())).toEqual(["ez"]);
    for (const version of [3, 2]) {
      const copy = readRecord(JSON.stringify({ format: "meno-structure", version, ...file }));
      expect(copy).not.toBeNull();
      expect(asks({ atoms: copy!.atoms, bonds: copy!.bonds })).toEqual(["ez"]);
    }
  });

  it("is there once after the page is saved and opened again, and nothing else of the earlier form is", () => {
    const first = over();
    const text = first.text();
    expect(text).not.toContain('"since"');
    const again = opened(text);
    expect(asks(again.model())).toEqual(["ez"]);
    expect(again.model().atoms).toEqual(first.model().atoms);
    expect(again.text()).toBe(text);
  });

  it("goes as the label is said to be checked, one step to undo, and is not back at the next opening", () => {
    const { store, doc, model, text } = over();
    const was = model();
    store.getState().setLabelsChecked(was.atoms.map((a) => a.id));
    expect(asks(model())).toEqual([]);
    expect(layoutNotesOf(model())).toEqual([]);
    expect(what(model())).toBe(what(was));
    expect(asks(opened(text()).model())).toEqual([]);
    doc.undo();
    expect(asks(model())).toEqual(["ez"]);
  });

  it("goes as what is across the double bond is put on its other side, and as the label is drawn out", () => {
    const moved = over();
    const at = new Map(moved.model().atoms.map((a) => [a.id, a]));
    // (the methyl mirrored across the C=N's line, to where it was drawn)
    const [far, n, me] = [at.get(2)!, at.get(3)!, at.get(1)!];
    const [dx, dy] = [n.x - far.x, n.y - far.y];
    const along = (2 * ((me.x - far.x) * dx + (me.y - far.y) * dy)) / (dx * dx + dy * dy);
    moved.store.getState().moveAtoms([{ id: 1, x: 2 * far.x - me.x + along * dx, y: 2 * far.y - me.y + along * dy }], "move");
    expect(what(moved.model())).toBe(what(whole(OXIME)));
    expect(asks(moved.model())).toEqual([]);

    const expanded = over();
    expanded.store.getState().expandAbbreviation(3);
    expect(expanded.model().atoms).toHaveLength(5);
    expect(readMarks(expanded.model()).atoms.size).toBe(0);
  });

  it("stays as the page is turned, and turned over", () => {
    const { store, model } = over();
    const ids = new Set(model().atoms.map((a) => a.id));
    const was = what(model());
    store.getState().moveAtoms(model().atoms.map((a) => ({ id: a.id, x: 0.6 * a.x - 0.8 * a.y, y: 0.8 * a.x + 0.6 * a.y })), "turn");
    expect(asks(model())).toEqual(["ez"]);
    store.getState().turnOver(ids, "vertical");
    expect(asks(model())).toEqual(["ez"]);
    expect(what(model())).toBe(was);
  });

  it("stays through Clean-up with its label kept, which keeps what the drawing says, and on a copy pasted", async () => {
    const { store, model } = over();
    const was = what(model());
    await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, labels: "kept" });
    expect(what(model())).toBe(was);
    expect(asks(model())).toEqual(["ez"]);
    const copy = readRecord(recordText(model()))!;
    expect(asks({ atoms: copy.atoms, bonds: copy.bonds })).toEqual(["ez"]);
  });

  // (2-chloro-2-fluoropropan-1-ol: its centre under one label and its CH2OH under another, a wedge within the label and one on a bond out)
  const at = (deg: number, r = 1.5): [number, number] => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
  const FOUR: Drawn = {
    atoms: [["C", 0, 0], ["F", ...at(240)], ["C", ...at(30)], ["Cl", ...at(300)], ["C", ...at(150)], ["O", -2 * X, 0]],
    bonds: [[0, 2], [0, 1, 1, "up"], [0, 3, 1, "down"], [0, 4], [4, 5]],
  };
  // (both carbons of a double bond at labels' other atoms: (E)-2,3-dimethylpent-2-en-1-ol)
  const APART: Drawn = {
    atoms: [["C", -3 * X, Y], ["C", -2 * X, 0], ["C", -X, Y], ["C", -X, Y + 1.5], ["C", 0, 0], ["C", 0, -1.5], ["C", X, Y], ["O", 2 * X, 0]],
    bonds: [[0, 1], [1, 2], [2, 3], [2, 4, 2], [4, 5], [4, 6], [6, 7]],
  };

  it.each<[string, Drawn, Under[]]>([
    ["a wedge at it taken off, and that said too", FOUR, [{ label: "CH2OH", inside: [4, 5] }, { label: "CF", inside: [0, 1] }]],
    ["its double bond at another atom of it than the label stands at", APART, [{ label: "CH2CMe", inside: [1, 2, 3] }, { label: "CCH2", inside: [4, 6] }]],
  ])("stays through Clean-up with its label kept: %s", async (_, drawn, under) => {
    for (const turn of ["half round", "left to right", "top to bottom"] as const) {
      const { store, model, text } = page(saved(drawn, under, turn));
      const [before, was] = [asks(model()), what(model())];
      expect(before).not.toEqual([]);
      // (a label moved a little keeps it too)
      const label = model().atoms.find((a) => a.unsure)!;
      store.getState().moveAtoms([{ id: label.id, x: label.x + 0.2, y: label.y + 0.15 }], "move");
      expect(asks(model())).toEqual(before);
      await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, labels: "kept" });
      expect(asks(model())).toEqual(before);
      expect(asks(opened(text()).model())).toEqual(before);
      // (what the layout says of it is said beside, and nothing of what it asks is lost to that)
      if (drawn !== FOUR) expect(what(model())).toBe(was);
      else {
        expect(layoutNoteLines(layoutNotesOf(model())[0])).toHaveLength(2);
        const key = layoutNotesKey(model());
        store.getState().setBondStereo(model().bonds.find((b) => b.b === 4)!.id, "down");
        expect(layoutNotesKey(model())).not.toBe(key);
        expect(layoutNoteLines(layoutNotesOf(model())[0])).toEqual([LABEL_SAID.rs]);
      }
    }
  });

  it("is said with what else was said of the label and still stands", () => {
    const file = saved(OXIME, NOME, "left to right");
    const other = { said: ["Read from a figure: unsure."], as: atomAs({ ...file.atoms[2], id: 3 } as unknown as Atom, file.bonds as unknown as Bond[]) };
    const m = page({ ...file, atoms: file.atoms.map((a) => (a.id === 3 ? { ...a, unsure: other } : a)) }).model();
    expect(m.atoms.find((a) => a.id === 3)!.unsure!.said).toEqual([LABEL_SAID.ez, "Read from a figure: unsure."]);
    expect(asks(m)).toEqual(["ez"]);
  });
});

describe("a page saved with a wedge that says nothing on the bond out of a label", () => {
  it("no R or S is asked of it, two of its groups alike, where another of its structure is to be checked", () => {
    // (isobutyraldehyde O-methyl oxime, a wedge at its CH)
    const d: Drawn = {
      atoms: [["C", -2 * X, 0], ["C", -X, Y], ["N", 0, 0], ["O", X, Y], ["C", 2 * X, 0], ["C", -3 * X, Y], ["C", -2 * X, -1.5]],
      bonds: [[0, 1, 1, "up"], [1, 2, 2], [2, 3], [3, 4], [0, 5], [0, 6]],
    };
    const m = page(saved(d, [{ label: "CHMe2", inside: [0, 5, 6] }, ...NOME], "left to right")).model();
    expect(doubtsOf(m.atoms.find((a) => a.el === "NOMe")!)).toEqual(["ez"]);
    expect(asks(m)).not.toContain("rs");
  });
});

describe("a page with a damaged group in it", () => {
  const file = saved(BOTH, [...CHCH2, { label: "NOMe", inside: [6, 7, 8] }], "left to right");
  const [good, bad] = [file.atoms.find((a) => a.el === "NOMe")!, file.atoms.find((a) => a.abbrev && a.el !== "NOMe")!];
  const damaged = (abbrev: unknown) => ({ ...file, atoms: file.atoms.map((a) => (a === bad ? { ...a, abbrev } : a)) });

  it.each<[string, object]>([
    ["an atom of it not one", { atoms: [null, { el: "C", x: 1, y: 0 }] }],
    ["its bonds none", { bonds: -1 }],
    ["a bond of it to no atom", { bonds: [{ a1: 0, a2: 9, order: 1 }] }],
    ["the atoms it is left by unsaid", { attach: null }],
  ])("opens, the group as it is and the others settled: %s", (_, harm) => {
    const abbrev = { ...(bad.abbrev as object), ...harm };
    const m = page(damaged(abbrev)).model();
    expect(m.atoms.find((a) => a.id === bad.id)!.abbrev).toEqual(abbrev);
    expect(asks(m)).toEqual(["ez"]);
    expect(doubtsOf(m.atoms.find((a) => a.id === good.id)!)).toEqual(["ez"]);
  });

  it("opens where a structure cannot be settled, that one as it was read, and says so", () => {
    const { version, ...current } = JSON.parse(workspaceText({ ...page(file).store.getState(), molecules3d: [] } as never)) as { version: number; atoms: Record<string, unknown>[] };
    const atoms = current.atoms.map((a) => (a.id === good.id ? { ...a, abbrev: { ...(a.abbrev as object), since: { ways: true } } } : a));
    const read = readWorkspace(JSON.stringify({ ...current, version, atoms }))!;
    expect(read.leftOut).toEqual({ earlier: 1 });
    expect(readWorkspace(JSON.stringify({ ...current, version }))!.leftOut).toBeUndefined();
  });
});
