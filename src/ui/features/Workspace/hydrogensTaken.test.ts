import { describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, storeOf } from "./store";
import type { Atom, Bond, Model } from "./store/types";
import { createWorkspaceDocument } from "./document";
import { abbreviationFromSelection } from "./chem/abbreviationFromSelection";
import { cipAnswersOf, cipJobsOf, cipMarksFrom } from "./chem/cipMarks";
import { cleanUp } from "./chem/cleanUp";
import { drawnSmiles } from "./chem/drawnSmiles";
import { structureFromSmiles } from "./chem/fromSmiles";
import { withoutStereoOpen } from "./chem/openSaid";
import { dragsSelection } from "./store/slices/selectionSlice";
import { selectionMover } from "./utils/dragSelection";
import { partTaken } from "./utils/partTaken";
import { atomsTaken } from "./utils/selection";
import { readingOf } from "./configuration/changes";
import { chair, haworth } from "../../../lib/layout/testdata/projections";
import { placedAbbreviation } from "../../../lib/chem/abbreviationPlace";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../lib/chem/cleanUpOptions";
import { NOMINAL_BOND_LENGTH as L } from "../../../lib/chem/acs";
import { styleOf } from "../../../lib/chem/style";
import bench from "../../../../scripts/layout/molecules.json";
import heldout from "../../../../scripts/layout/heldout.json";
import { measured } from "../../../testing/timeouts";

// An H drawn at a stereocentre goes where the centre goes, selected or not: in a copy, a cut, a drag, a turn, a delete - whatever its bond
// and whichever side it is on - and a plain H on a wedge goes with any atom (docs/EDITOR-2D.md, *Selecting*). Known answers: the
// stereocentres a copy states against those the page states, and the atoms taken, picked by hand.

vi.mock("../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

type Drawn = Pick<Model, "atoms" | "bonds">;

function page(model?: Drawn) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  if (model) doc.edit("draw", (d) => ({ ...d, model: { atoms: [...model.atoms], bonds: [...model.bonds] }, nextId: 1000 }));
  const st = store.getState;
  return {
    doc,
    store,
    st,
    model: () => st().model,
    /** Selected as Ctrl and clicks select: these atoms, these bonds, and nothing that goes with them. */
    pick: (atoms: Iterable<number>, bonds: Iterable<number> = []) => st().setSel({ atoms: new Set(atoms), bonds: new Set(bonds) }),
    clean: (options: Partial<CleanUpOptions> = {}) => cleanUp(store, [...atomsTaken(st().model, st().sel)], { ...CLEAN_UP_DEFAULTS, ...options }, { part: st().sel }),
  };
}
type Page = ReturnType<typeof page>;

const smilesOf = (name: string) => bench.molecules.concat(heldout.molecules).find((m) => m.name === name)!.smiles!;
const all = (m: Drawn): [number[], number[]] => [m.atoms.map((a) => a.id), m.bonds.map((b) => b.id)];
const among = (m: Drawn, ids: ReadonlySet<number>) => m.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)).map((b) => b.id);

/** A structure of the bench on a page, cleaned up with no H's drawn: its centres told by wedges in its skeleton. */
async function drawn(name: string): Promise<Page> {
  const p = page();
  p.st().pasteModel(withoutStereoOpen(await structureFromSmiles(smilesOf(name), styleOf(p.doc.getState().style))));
  p.pick(...all(p.model()));
  await p.clean({ hydrogens: "none" });
  return p;
}

/** The R's and S's a drawing states, by the atom. */
function centres(m: Drawn): Map<number, string> {
  const jobs = cipJobsOf(m as Model, { atoms: m.atoms.map((a) => a.id), bonds: [] });
  return new Map([...cipMarksFrom(jobs, jobs.map(cipAnswersOf)).centres].map(([id, letter]) => [id, String(letter)]));
}
/** How many centres the SMILES of a drawing states. */
const stated = (m: Drawn) => (drawnSmiles(m as never) ?? "").match(/\[[^\]]*@[^\]]*\]/g)?.length ?? 0;
const ids = (things: readonly { id: number }[] | undefined) => (things ?? []).map((x) => x.id).sort((x, y) => x - y);
const sorted = (xs: Iterable<number>) => [...xs].sort((x, y) => x - y);

describe.each([
  ["Estradiol", 5, 3],
  ["Cholesterol", 8, 4],
  ["Morphine", 5, 3],
  ["Strychnine", 6, 5],
  ["Romidepsin", 4, 2],
] as const)("%s, its %i centres told by wedges, %i of them by an H's: every atom but those H's picked", (name, count, hs) => {
  const cleaned = async () => {
    const p = await drawn(name);
    p.pick(...all(p.model()));
    await p.clean();
    const heavy = new Set(p.model().atoms.filter((a) => a.el !== "H").map((a) => a.id));
    expect([p.model().atoms.length - heavy.size, centres(p.model()).size, stated(p.model())]).toEqual([hs, count, count]);
    return { ...p, heavy };
  };
  const PICKS: [string, (p: Page & { heavy: Set<number> }) => void][] = [
    ["the atoms", (p) => p.pick(p.heavy)],
    ["the bonds", (p) => p.pick([], among(p.model(), p.heavy))],
    ["the atoms and the bonds", (p) => p.pick(p.heavy, among(p.model(), p.heavy))],
  ];

  it.each(PICKS)("%s: a copy has every centre as the page has it, a drag and a turn-over keep them", async (_, pick) => {
    const p = await cleaned();
    const was = p.model();
    pick(p);
    const copy = partTaken(p.st())!.part;
    expect([ids(copy.atoms), ids(copy.bonds)]).toEqual([ids(was.atoms), ids(was.bonds)]);
    expect([centres(copy), stated(copy)]).toEqual([centres(was), count]);

    selectionMover(p.store, "drag").to(3 * L, 2 * L);
    expect(p.model().atoms.map((a) => [a.id, a.x, a.y])).toEqual(was.atoms.map((a) => [a.id, expect.closeTo(a.x + 3 * L, 6), expect.closeTo(a.y + 2 * L, 6)]));
    p.st().turnSelectionOver("vertical");
    expect(centres(p.model())).toEqual(centres(was));
  }, measured(1_300));

  it("Delete and Cut leave none of it, and one undo brings all of it back", async () => {
    const p = await cleaned();
    const was = p.model();
    p.pick(p.heavy);
    expect(partTaken(p.st())!.cut).toBeUndefined();
    p.st().deleteSelection();
    expect([p.model().atoms, p.model().bonds]).toEqual([[], []]);
    p.doc.undo();
    expect(p.model()).toEqual(was);
  }, measured(900));
});

describe("a part of a structure picked, cleaned up and copied", () => {
  const leftHalf = (m: Drawn) => {
    const middle = m.atoms.map((a) => a.x).sort((x, y) => x - y)[Math.floor(m.atoms.length / 2)];
    return m.atoms.filter((a) => a.x <= middle);
  };

  it.each<[string, string, number, number, (m: Drawn) => Atom[]]>([
    ["Reserpine", "its left half", 6, 3, leftHalf],
    ["Cholesterol", "its left half", 8, 4, leftHalf],
    ["Strychnine", "its left half", 6, 1, leftHalf],
  ])("%s, %s: of its %i centres the copy states %i, before the Clean-up and after", async (name, _, whole, count, part) => {
    const p = await drawn(name);
    const held = new Set(part(p.model()).map((a) => a.id));
    p.pick(held, among(p.model(), held));
    const copied = () => stated(partTaken(p.st())!.part);
    expect([stated(p.model()), copied()]).toEqual([whole, count]);
    await p.clean();
    expect([stated(p.model()), copied()]).toEqual([whole, count]);
  }, measured(1_800));

  it.each<[string, number, number]>([["Paclitaxel", 11, 2], ["Bryostatin 1", 11, 5]])("%s cleaned up, then all picked but one end and the H's drawn: the copy states all %i centres, its %i H's with it", async (name, count, hs) => {
    const p = await drawn(name);
    p.pick(...all(p.model()));
    await p.clean();
    const was = p.model();
    const heavy = was.atoms.filter((a) => a.el !== "H");
    const end = heavy.find((a) => was.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!;
    p.pick(heavy.flatMap((a) => (a === end ? [] : a.id)));
    const copy = partTaken(p.st())!.part;
    expect([was.atoms.length - copy.atoms.length, copy.atoms.filter((a) => a.el === "H").length, stated(was), stated(copy)]).toEqual([1, hs, count, count]);
  }, measured(1_800));

  it("Estradiol, every bond picked and no atom, cleaned up: the copy has its 5 centres", async () => {
    const p = await drawn("Estradiol");
    p.pick([], p.model().bonds.map((b) => b.id));
    expect(stated(partTaken(p.st())!.part)).toBe(5);
    await p.clean();
    expect([stated(partTaken(p.st())!.part), stated(p.model())]).toEqual([5, 5]);
  }, measured(900));
});

/** An atom, and a bond drawn from `a`. */
const atom = (id: number, el: string, x: number, y: number, more: Partial<Atom> = {}): Atom => ({ id, el, r: 0.9, x: x * L, y: y * L, ...more });
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more });
/** C1 of a butan-2-ol: its ethyl (2, 3), its methyl (4), its O (5), and an H (6) on a wedge from it, or what `h` and `on` make of it. */
const butanol = (h: Partial<Atom> = {}, on: Partial<Bond> = { stereo: "up" }): Drawn => ({
  atoms: [atom(1, "C", 0, 0), atom(2, "C", 0.87, 0.5), atom(3, "C", 1.73, 0), atom(4, "C", -0.87, 0.5), atom(5, "O", 0, -1), atom(6, "H", 0.7, -0.7, h)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 1, 4), bond(14, 1, 5), bond(15, 1, 6, on)],
});

/** What atom 1 of a drawing states, by the reader the page has: the sense its neighbours turn, by their elements; "?" where its marks cannot be read. */
function said(m: Drawn): string {
  const { said: s, unread } = readingOf(m as Model);
  if (unread.has(1)) return "?";
  const t = s.centres.get(1);
  if (!t) return "none";
  const el = t.neighbours.map((id) => (id < 0 ? "H" : m.atoms.find((a) => a.id === id)!.el));
  const order = [...el.keys()].sort((p, q) => (el[p] < el[q] ? -1 : 1));
  const turns = order.reduce((n, p, i) => n + order.slice(i + 1).filter((q) => q < p).length, 0);
  return `${order.map((i) => el[i]).join()} ${turns % 2 ? -t.volume : t.volume}`;
}

describe("a centre says in a copy what it says on the page, wherever its H is drawn and on whatever bond", () => {
  const MARKS: Partial<Bond>[] = [{}, { stereo: "up" }, { stereo: "down" }, { stereo: "wavy" }, { display: "bold" }, { display: "hashed" }];
  const PLACES = { "three round it and one opposite the first": [90, 330, 210, 270], "a cross": [90, 0, 180, 270], "two up and two down": [120, 60, 330, 210], "two by two": [300, 240, 90, 180] };

  it.each(Object.entries(PLACES))("%s", (_, places) => {
    const els = ["H", "F", "Cl", "Br"];
    let [stated, needed] = [0, 0];
    for (let turn = 0; turn < 4; turn++)
      for (const h of MARKS)
        for (const [k, mark] of [[0, {}] as const, ...[1, 2, 3].flatMap((i) => MARKS.slice(1).map((m) => [i, m] as const))]) {
          const m: Drawn = {
            atoms: [atom(1, "C", 0, 0), ...els.map((el, i) => { const at = (places[(i + turn) % 4] * Math.PI) / 180; return atom(2 + i, el, Math.cos(at), Math.sin(at)); })],
            bonds: els.map((_el, i) => bond(11 + i, 1, 2 + i, i === 0 ? h : i === k ? mark : {})),
          };
          const p = page(m);
          p.pick([1, 3, 4, 5]);
          const copy = partTaken(p.st())!.part;
          expect([said(copy), JSON.stringify([h, k, mark, turn])]).toEqual([said(m), JSON.stringify([h, k, mark, turn])]);
          if (said(m) !== "none") stated++;
          if (said({ atoms: m.atoms.filter((a) => a.el !== "H"), bonds: m.bonds.slice(1) }) !== said(m)) needed++;
        }
    // (the check has something to check: centres that state, and centres that would say something else without their H)
    expect(stated).toBeGreaterThan(200);
    expect(needed).toBeGreaterThan(100);
  }, measured(4_000));
});

describe("a ring drawn in space, its H's on plain bonds", () => {
  type Space = ReturnType<typeof chair>;
  /** A drawing as a chemist leaves it: no depth, no mark - and the H's of `hs` drawn beside its groups, a little shorter. */
  const flat = (d: Space, hs: Space, ring: number): Drawn => {
    const at = (a: { x: number; y: number }) => ({ x: a.x / 1.5, y: a.y / 1.5 });
    const h = hs.bonds.filter((b) => b.a < ring && b.b >= ring);
    const own = d.atoms.length;
    return {
      atoms: [
        ...d.atoms.map((a, i) => atom(i + 1, a.el ?? "C", at(a).x, at(a).y)),
        ...h.map((b, i) => { const [c, to] = [at(hs.atoms[b.a]), at(hs.atoms[b.b])]; return atom(own + 1 + i, "H", c.x + 0.8 * (to.x - c.x), c.y + 0.8 * (to.y - c.y)); }),
      ],
      bonds: [...d.bonds.map((b, i) => bond(100 + i, b.a + 1, b.b + 1)), ...h.map((b, i) => bond(200 + i, b.a + 1, own + 1 + i))],
    };
  };
  const menthol = flat(chair({ 0: { place: "equatorial", el: "O" }, 1: { place: "equatorial", branches: 2 }, 4: "equatorial" }), chair({ 0: "axial", 1: "axial", 4: "axial" }), 6);
  const glucose = flat(haworth([true, false, true, false, true]), haworth([false, true, false, true, false]), 6);

  it.each<[string, Drawn, number, number]>([["menthol's chair", menthol, 3, 3], ["glucose in Haworth's ring", glucose, 5, 5]])("%s: every atom picked but its H's, copied, dragged, turned, deleted", (_, m, count, hs) => {
    const p = page(m);
    expect([centres(p.model()).size, m.atoms.filter((a) => a.el === "H").length]).toEqual([count, hs]);
    const was = p.model();
    p.pick(was.atoms.flatMap((a) => (a.el === "H" ? [] : [a.id])));
    const copy = partTaken(p.st())!.part;
    expect([ids(copy.atoms), centres(copy)]).toEqual([ids(was.atoms), centres(was)]);
    selectionMover(p.store, "drag").to(3 * L, 2 * L);
    expect(centres(p.model())).toEqual(centres(was));
    p.st().turnSelectionOver("vertical");
    expect(centres(p.model())).toEqual(centres(was));
    p.st().deleteSelection();
    expect(p.model().atoms).toEqual([]);
  }, measured(300));
});

describe("a conversation's move and turn take them too", () => {
  const model: Drawn = { atoms: butanol().atoms, bonds: butanol().bonds };
  const at = (p: Page, id: number) => p.model().atoms.find((a) => a.id === id)!;

  it("moved: the H with its centre", () => {
    const p = page(model);
    p.st().moveDrawn(new Set([1, 5]), { x: L, y: 0 });
    expect([at(p, 6).x, at(p, 4).x]).toEqual([expect.closeTo(1.7 * L, 6), expect.closeTo(-0.87 * L, 6)]);
  });

  it("one atom moved: it alone, as a drag of it", () => {
    const p = page(model);
    p.st().moveDrawn(new Set([1]), { x: L, y: 0 });
    expect(at(p, 6).x).toBeCloseTo(0.7 * L, 6);
  });

  it("turned, and turned over: the H with its centre, the same distance from it", () => {
    for (const turn of [(p: Page) => p.st().turnDrawn(new Set([1, 5]), Math.PI / 2), (p: Page) => p.st().turnOver(new Set([1, 5]), "vertical")]) {
      const p = page(model);
      turn(p);
      expect(at(p, 6)).not.toMatchObject({ x: 0.7 * L, y: -0.7 * L });
      expect(Math.hypot(at(p, 6).x - at(p, 1).x, at(p, 6).y - at(p, 1).y)).toBeCloseTo(Math.hypot(0.7, 0.7) * L, 6);
    }
  });
});

describe("which H goes along with the atom it is on", () => {
  const taken = (p: Page) => {
    const t = partTaken(p.st())!;
    return { copied: ids(t.part.atoms), cut: ids((t.cut ?? t.part).atoms), moved: sorted(atomsTaken(p.model(), p.st().sel)) };
  };

  it.each<[string, Partial<Bond>]>([["up", { stereo: "up" }], ["down", { stereo: "down" }], ["wavy", { stereo: "wavy" }]])("one on a bond drawn %s", (_, on) => {
    const p = page(butanol({}, on));
    p.pick([1, 5]);
    expect(taken(p)).toEqual({ copied: [1, 5, 6], cut: [1, 5, 6], moved: [1, 5, 6] });
    p.pick([1, 2, 3, 4, 5]);
    expect(taken(p)).toEqual({ copied: [1, 2, 3, 4, 5, 6], cut: [1, 2, 3, 4, 5, 6], moved: [1, 2, 3, 4, 5, 6] });
  });

  const KINDS: [string, Partial<Atom>][] = [
    ["an H", {}],
    ["a deuterium", { isotope: 2 }],
    ["a tritium", { isotope: 3 }],
    ["a hydride", { charge: -1 }],
    ["an H with a map number", { map: 6 }],
  ];
  const BONDS: [string, Partial<Bond>][] = [["a wedge", { stereo: "up" }], ["hashes", { stereo: "down" }], ["a wavy bond", { stereo: "wavy" }], ["a bold line", { display: "bold" }], ["a hashed line", { display: "hashed" }], ["a plain bond", {}]];
  /** `m` with a wedge from C1 to its O: a stereocentre whatever the H's bond. */
  const stating = (m: Drawn): Drawn => ({ ...m, bonds: m.bonds.map((b) => (b.id === 14 ? { ...b, stereo: "up", narrow: 1 } : b)) });

  it.each(KINDS.flatMap(([kind, h]) => BONDS.map(([bond, on]) => [kind, bond, h, on] as const)))("%s on %s at a stereocentre", (_, _bond, h, on) => {
    const p = page(stating(butanol(h, on)));
    p.pick([1, 5]);
    expect(taken(p)).toEqual({ copied: [1, 5, 6], cut: [1, 5, 6], moved: [1, 5, 6] });
    p.st().deleteSelection();
    expect(ids(p.model().atoms)).toEqual([2, 3]);
  });

  it("the centre's own word is taken where it keeps one: an atom that keeps a configuration, or that it is unknown, is a stereocentre", () => {
    for (const config of [{ set: { neighbours: [2, 4, 5, 6], sense: 1 } }, "open"] as Atom["config"][]) {
      const plain = butanol({}, {});
      const p = page({ ...plain, atoms: plain.atoms.map((a) => (a.id === 1 ? { ...a, config } : a)) });
      p.pick([1, 5]);
      expect(taken(p).copied).toEqual([1, 5, 6]);
    }
  });

  it("a bond alone changed is read anew, the atoms the same: a wedge put on makes the centre, taken off it is none", () => {
    const plain = butanol({}, {});
    const wedged = { atoms: plain.atoms, bonds: stating(plain).bonds };
    const taken = (m: Drawn) => sorted(atomsTaken(m, { atoms: new Set([1, 5]), bonds: new Set() }));
    expect([plain, wedged, plain].map(taken)).toEqual([[1, 5], [1, 5, 6], [1, 5]]);
  });

  it("a wavy bond to another group leaves the centre unknown, and its H goes with it", () => {
    const p = page({ ...butanol({}, {}), bonds: butanol({}, {}).bonds.map((b) => (b.id === 13 ? { ...b, stereo: "wavy" as const } : b)) });
    p.pick([1, 5]);
    expect(taken(p).copied).toEqual([1, 5, 6]);
    p.pick([4, 5]);
    expect(taken(p).copied).toEqual([4, 5]);
  });

  it.each<[string, Partial<Atom>, Partial<Bond>]>([
    ["a plain bond", {}, {}],
    ["a deuterium on a plain bond", { isotope: 2 }, {}],
    ["a hydrogen bond", {}, { hydrogen: true } as never],
  ])("not one on %s at an atom that is no stereocentre: it is an atom of its own", (_, h, on) => {
    const p = page(butanol(h, on));
    p.pick([1, 5]);
    expect(taken(p)).toEqual({ copied: [1, 5], cut: [1, 5], moved: [1, 5] });
    p.st().deleteSelection();
    expect(ids(p.model().atoms)).toContain(6);
  });

  it("the two H's of a CH2 are never left loose, on wedges and hashes or on two bold lines, which say nothing", () => {
    const methylene = (h: Partial<Atom>, one: Partial<Bond>, other: Partial<Bond>): Drawn => ({
      atoms: [atom(1, "C", 0, 0), atom(2, "O", 0.87, 0.5), atom(3, "O", -0.87, 0.5), atom(4, "H", 0.4, -0.9, h), atom(5, "H", -0.4, -0.9, h)],
      bonds: [bond(11, 1, 2), bond(12, 1, 3), bond(13, 1, 4, one), bond(14, 1, 5, other)],
    });
    const copied = (m: Drawn) => {
      const p = page(m);
      p.pick([1, 2, 3]);
      return taken(p).copied;
    };
    const [wedges, lines] = [[{ stereo: "up" }, { stereo: "down" }], [{ display: "bold" }, { display: "bold" }]] as [Partial<Bond>, Partial<Bond>][];
    expect([copied(methylene({}, ...wedges)), copied(methylene({}, ...lines))]).toEqual([[1, 2, 3, 4, 5], [1, 2, 3, 4, 5]]);
    // (two deuteriums: with their carbon where its marks say how they lie, atoms of their own where they say nothing)
    expect([copied(methylene({ isotope: 2 }, ...wedges)), copied(methylene({ isotope: 2 }, ...lines))]).toEqual([[1, 2, 3, 4, 5], [1, 2, 3]]);
  });

  it("at an atom that is no stereocentre: a plain H on any marked bond goes along, one that says more than an H is an atom of its own, but on a wavy bond", () => {
    // (methanol's O with its H drawn, and propene with one H of its double bond's CH drawn)
    const hydroxyl = (h: Partial<Atom>, on: Partial<Bond>): Drawn => ({ atoms: [atom(1, "O", 0, 0), atom(2, "C", -0.87, 0.5), atom(3, "H", 0.87, 0.5, h)], bonds: [bond(11, 1, 2), bond(12, 1, 3, on)] });
    const propene = (h: Partial<Atom>, on: Partial<Bond>): Drawn => ({
      atoms: [atom(1, "C", 0, 0), atom(2, "C", -0.87, 0.5), atom(3, "H", 0, -0.8, h), atom(4, "C", 0.87, 0.5)],
      bonds: [bond(11, 1, 2, { order: 2 }), bond(12, 1, 3, on), bond(13, 1, 4)],
    });
    for (const [made, whole] of [[hydroxyl, [1, 2, 3]], [propene, [1, 2, 3, 4]]] as const) {
      const copied = (h: Partial<Atom>, on: Partial<Bond>) => {
        const p = page(made(h, on));
        p.pick(whole.filter((id) => id !== 3));
        return taken(p).copied;
      };
      const without = whole.filter((id) => id !== 3);
      for (const [, on] of [...BONDS, ["a wavy bond drawn from the H", { stereo: "wavy", narrow: 3 }] as const]) {
        expect(copied({}, on), JSON.stringify(on)).toEqual(Object.keys(on).length ? whole : without);
        // (a wavy bond from an atom says that how it lies is not known: any H on it goes along)
        const unknown = on.stereo === "wavy" && !on.narrow;
        if (made === hydroxyl) for (const more of [{ isotope: 2 }, { charge: 1 }, { charge: -1 }, { radical: 1 }, { map: 6 }] as Partial<Atom>[]) expect(copied(more, on), JSON.stringify([more, on])).toEqual(unknown ? whole : without);
      }
    }
  });

  it("not an H between two atoms, nor one told off its centre by a hydrogen bond", () => {
    const bridged = stating(butanol({}, { stereo: "up" }));
    const p = page({ atoms: [...bridged.atoms, atom(7, "B", 1.6, -1.2)], bonds: [...bridged.bonds, bond(16, 6, 7)] });
    p.pick([1, 5]);
    expect(taken(p)).toEqual({ copied: [1, 5], cut: [1, 5], moved: [1, 5] });
    p.st().deleteSelection();
    expect(ids(p.model().atoms)).toEqual([2, 3, 6, 7]);
    // (a hydrogen bond from it is no second bond: it is the centre's own still)
    const held = page({ atoms: [...bridged.atoms, atom(7, "O", 1.6, -1.2)], bonds: [...bridged.bonds, bond(16, 6, 7, { hydrogen: true } as never)] });
    held.pick([1, 5]);
    expect(taken(held).copied).toEqual([1, 5, 6]);
    // (nor is an alcohol's H, held to the centre by one, the centre's)
    const holding = page({ atoms: [...bridged.atoms, atom(7, "O", 1.6, -1.2), atom(8, "H", 1.1, -0.8)], bonds: [...bridged.bonds, bond(16, 7, 8), bond(17, 8, 1, { hydrogen: true } as never)] });
    holding.pick([1, 5]);
    expect(taken(holding)).toEqual({ copied: [1, 5, 6], cut: [1, 5, 6], moved: [1, 5, 6] });
  });

  it("the H on a wedge at a group whose label is spelled as a metal's symbol: a propyl typed as Pr is no praseodymium", () => {
    const propyl = placedAbbreviation("Pr", { x: -L, y: 0 }, L)!;
    const with_ = (el: Partial<Atom>) => page({ atoms: [atom(1, "Pr", 0, 0, el), atom(2, "Cl", 1, 0), atom(3, "H", 0, 1)], bonds: [bond(11, 1, 2), bond(12, 1, 3, { stereo: "up" })] });
    const [group, metal] = [with_({ abbrev: propyl }), with_({})];
    for (const p of [group, metal]) p.pick([1, 2]);
    expect([taken(group).copied, taken(metal).copied]).toEqual([[1, 2, 3], [1, 2]]);
  });

  it("not the H of a metal, nor the other H of H2", () => {
    const metal = page({ atoms: [atom(1, "Rh", 0, 0), atom(2, "Cl", 1, 0), atom(3, "H", 0, 1)], bonds: [bond(11, 1, 2), bond(12, 1, 3, { stereo: "up" })] });
    metal.pick([1, 2]);
    expect(taken(metal)).toEqual({ copied: [1, 2], cut: [1, 2], moved: [1, 2] });
    const h2 = page({ atoms: [atom(1, "H", 0, 0), atom(2, "H", 1, 0), atom(3, "O", 5, 0)], bonds: [bond(11, 1, 2, { stereo: "up" })] });
    h2.pick([1, 3]);
    expect(taken(h2)).toEqual({ copied: [1, 3], cut: [1, 3], moved: [1, 3] });
  });

  it("an H picked alone is taken alone, and deleted alone", () => {
    const p = page(butanol());
    p.pick([6]);
    expect(taken(p)).toEqual({ copied: [6], cut: [6], moved: [6] });
    p.st().deleteSelection();
    expect(ids(p.model().atoms)).toEqual([1, 2, 3, 4, 5]);
  });

  it("one atom picked: copied, cut and deleted with its H; dragged, it moves by itself in its structure", () => {
    const p = page(butanol());
    p.pick([1]);
    expect(taken(p)).toEqual({ copied: [1, 6], cut: [1, 6], moved: [1] });
    expect(dragsSelection(p.st(), 1)).toBe(false);
    p.st().deleteSelection();
    // (its methyl, left with no bond, with it: a bare carbon is only the meeting of its bonds)
    expect(ids(p.model().atoms)).toEqual([2, 3, 5]);
  });

  it("an atom deleted under the pointer: its H goes with it", () => {
    const p = page(butanol());
    p.st().deleteAtom(1);
    expect(ids(p.model().atoms)).toEqual([2, 3, 5]);
    p.doc.undo();
    p.st().deleteAtom(5);
    expect(ids(p.model().atoms)).toEqual([1, 2, 3, 4, 6]);
  });

  it("a bond picked alone: copied with its two atoms and their H's, moved with them - and cut and deleted alone", () => {
    const p = page(butanol());
    p.pick([], [14]);
    const t = partTaken(p.st())!;
    expect([ids(t.part.atoms), ids(t.part.bonds), ids(t.cut!.atoms), ids(t.cut!.bonds)]).toEqual([[1, 5, 6], [14, 15], [], [14]]);
    expect(sorted(atomsTaken(p.model(), p.st().sel))).toEqual([1, 5, 6]);
    p.st().deleteSelection();
    expect([ids(p.model().atoms), ids(p.model().bonds)]).toEqual([[1, 2, 3, 4, 5, 6], [11, 12, 13, 15]]);
  });

  it("what is selected stays as it was picked: the H is taken along, not selected", () => {
    const p = page(butanol());
    p.pick([1, 5], [14]);
    partTaken(p.st());
    selectionMover(p.store, "drag").to(L, 0);
    expect([sorted(p.st().sel.atoms), sorted(p.st().sel.bonds)]).toEqual([[1, 5], [14]]);
    expect(p.model().atoms.find((a) => a.id === 6)!.x).toBeCloseTo(1.7 * L, 6);
  });

  it("a group picked without the H at its centre is saved as an abbreviation, by its one bond to the rest", () => {
    const p = page(butanol());
    p.pick([1, 2, 3, 4]);
    const made = abbreviationFromSelection(p.model(), atomsTaken(p.model(), p.st().sel));
    // (an abbreviation keeps no wedge, and says so)
    expect(made).toEqual({ smiles: "*C(CC)(C)[H]", notKept: expect.any(String) });
  });
});
