/**
 * What each structure on a page says is read for each by itself, whatever the others keep (docs/EDITOR-2D.md, *The configuration kept*).
 * A page is opened with structures that keep no configuration - an older file's, another program's - and one of them is changed, which
 * then keeps its own: every other says what it said, in every way the page says it. Known answers: the compounds' SMILES, one after the
 * other, read with no drawing between (`compound`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { setCustomAbbreviations } from "../../../../lib/chem/abbreviations";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { identity } from "../../../../lib/chem/identity";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { cipMarksOf } from "../chem/cipMarks";
import { cleanUp } from "../chem/cleanUp";
import { forFlatReaders } from "../chem/drawing";
import { smilesToCopy } from "../chem/drawnSmiles";
import { drawingOf } from "../chem/fromSmiles";
import { identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import { blocksOf } from "../chem/make3d";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { changesAgainstKept, readingOf } from "./changes";
import { keepsAny, keptFrom, marksOnly, withKept } from "./kept";
import { ownNames } from "./names";
import { watchConfiguration } from "./watch";

const compound = (smiles: string) => identity(smilesInput(smiles)).text;
const read = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
/** How many centres and double bonds a compound's identity states. */
const stated = (text: string) => (text.match(/@-?1|:[ct]\b/g) ?? []).length;

/** `m` on the page as its `k`-th structure: its ids and its place its own, and no configuration kept. */
function put(m: Model, k: number): Model {
  const id = (n: number) => n + 1000 * k;
  const { atoms, bonds } = marksOnly(m);
  return {
    atoms: atoms.map((a) => ({ ...a, id: id(a.id), x: a.x + 30 * L * k, stereoShown: true as const })),
    bonds: bonds.map((b) => ({ ...b, id: id(b.id), a: id(b.a), b: id(b.b), ...(b.narrow != null ? { narrow: id(b.narrow) } : {}), ...(b.order === 2 ? { stereoShown: true as const } : {}) })),
  };
}

const stops: (() => void)[] = [];
/** A page opened with these structures, watched as the page is. */
function opened(structures: readonly Model[]) {
  const doc = createWorkspaceDocument();
  const parts = structures.map(put);
  doc.reset({ ...doc.getState(), model: { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) }, nextId: 100_000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  stops.push(watchConfiguration(store, doc));
  const model = () => store.getState().model;
  const among = (k: number) => new Set(model().atoms.filter((a) => (a.id < 100_000 ? Math.floor(a.id / 1000) : changed) === k).map((a) => a.id));
  let changed = -1;
  /** A methyl on the last atom of the `k`-th. */
  const lengthen = (k: number) => {
    changed = k;
    const end = parts[k].atoms[parts[k].atoms.length - 1];
    store.getState().addAtomBonded(end.id, end.x + 0.8 * L, end.y + 0.6 * L, "C", 1);
  };
  const part = (k: number): Model => ({ atoms: model().atoms.filter((a) => among(k).has(a.id)), bonds: model().bonds.filter((b) => among(k).has(b.a) && among(k).has(b.b)) });
  return { store, model, lengthen, part };
}

beforeEach(() => {
  vi.useFakeTimers();
  setCustomAbbreviations([{ label: "Xx", smiles: "*[C@H](O)CC", name: "own" }]);
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.useRealTimers();
  setCustomAbbreviations([]);
});

/** Structures by what each states and how it is drawn, each with its compound's SMILES and how many units that states. */
const STRUCTURES: [string, () => Model, string, number][] = [
  ["a centre by its wedge", () => drawnFromSmiles("C[C@H](Cl)CC"), "C[C@H](Cl)CC", 1],
  ["a double bond", () => drawnFromSmiles("C/C=C/CCl"), "C/C=C/CCl", 1],
  ["a centre in a ring, and one beside it", () => drawnFromSmiles("C[C@@H]1CCCC[C@H]1O"), "C[C@@H]1CCCC[C@H]1O", 2],
  ["a cage in perspective, no wedge", () => drawnFromSmiles("CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2"), "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2", 2],
  ["a sugar's chair", () => drawnFromSmiles("CO[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", "chairs"), "CO[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", 5],
  [
    "a label whose group has a centre, beside a centre of the drawing's",
    () => {
      const m = drawnFromSmiles("F[C@H](C)CC");
      return { ...m, atoms: m.atoms.map((a, i) => (i === 4 ? { ...a, el: "Xx" } : a)) };
    },
    "F[C@H](C)C[C@H](O)CC",
    2,
  ],
];
/** The structure changed: its own centre, and what a methyl on its last atom makes it. */
const CHANGED = { drawn: () => drawnFromSmiles("C[C@H](F)CC"), was: "C[C@H](F)CC", is: "C[C@H](F)CCC" };

/** A page in every way it is written whole: its identity, copied as SMILES, a MOL file. */
async function whole(m: Model) {
  return { identity: read(m), copied: compound(smilesToCopy(m).smiles), "MOL file": read(await drawingOf(writeMolfile(forFlatReaders(m)))) };
}
const all = (text: string) => ({ identity: text, copied: text, "MOL file": text });

describe("each structure on a page says its own configuration, whatever the others keep", () => {
  it("two, either of them changed: the page's identity, copied as SMILES, and its MOL file", { timeout: measured(2_500) }, async () => {
    for (const [what, drawn, smiles, units] of STRUCTURES) {
      expect(stated(compound(smiles)), what).toBe(units);
      for (const first of [true, false]) {
        const page = opened(first ? [CHANGED.drawn(), drawn()] : [drawn(), CHANGED.drawn()]);
        expect(keepsAny(page.model()), what).toBe(false);
        expect(await whole(page.model()), `${what}, opened`).toEqual(all(compound(`${CHANGED.was}.${smiles}`)));
        page.lengthen(first ? 0 : 1);
        expect([0, 1].map((k) => keepsAny(page.part(k))), what).toEqual([first, !first]);
        expect(await whole(page.model()), `${what}, the other changed`).toEqual(all(compound(`${CHANGED.is}.${smiles}`)));
      }
    }
  });

  it("an allene's axis too, by the page's identity and its MOL file: the copied SMILES writes no axis, beside another or alone", async () => {
    const page = opened([CHANGED.drawn(), drawnFromSmiles("CC=[C@]=CCCl")]);
    page.lengthen(0);
    const wanted = compound(`${CHANGED.is}.CC=[C@]=CCCl`);
    expect(wanted).not.toBe(compound(`${CHANGED.is}.CC=[C@@]=CCCl`));
    expect(await whole(page.model())).toMatchObject({ identity: wanted, "MOL file": wanted });
    expect(smilesToCopy(page.model()).left.length).toBeGreaterThan(0);
  });

  it("three, the middle one changed, and then the last: the first says what it said throughout", { timeout: measured(2_500) }, async () => {
    for (const [what, drawn, smiles] of STRUCTURES) {
      const page = opened([drawn(), CHANGED.drawn(), drawnFromSmiles("CC[C@@H](Br)CC(C)C")]);
      page.lengthen(1);
      expect(await whole(page.model()), what).toEqual(all(compound(`${smiles}.${CHANGED.is}.CC[C@@H](Br)CC(C)C`)));
      page.store.getState().addAtomBonded(2000 + 1, page.model().atoms.find((a) => a.id === 2001)!.x - L, -2 * L, "C", 1);
      expect([0, 1, 2].map((k) => keepsAny({ atoms: page.model().atoms.filter((a) => Math.floor(a.id / 1000) === k), bonds: [] })), what).toEqual([false, true, true]);
      expect(await whole(page.model()), what).toEqual(all(compound(`${smiles}.${CHANGED.is}.CCC[C@@H](Br)CC(C)C`)));
    }
  });

  it("R and S, E and Z, and the names of its atoms are those it had, and 3D is made of the compound it is", { timeout: measured(2_500) }, async () => {
    for (const [what, drawn, smiles] of STRUCTURES) {
      const page = opened([CHANGED.drawn(), drawn(), drawn()]);
      const labels = () => {
        const { centres, doubleBonds } = cipMarksOf(page.model());
        return [...centres, ...doubleBonds].filter(([id]) => id >= 1000 && id < 100_000).sort(([p], [q]) => p - q);
      };
      const names = () => [...ownNames(page.model(), [...page.part(1).atoms, ...page.part(2).atoms].map((a) => a.id))];
      const was = [labels(), names()];
      expect(was[0].length, what).toBeGreaterThan(0);
      page.lengthen(0);
      expect([labels(), names()], what).toEqual(was);
      const made = await Promise.all(blocksOf(page.model(), page.model().atoms.map((a) => a.id)).map(async (b) => read(await drawingOf(b.molblock))));
      expect(made.sort(), what).toEqual([CHANGED.is, smiles, smiles].map(compound).sort());
    }
  });

  it("Clean-up of the whole page leaves each the compound it is", { timeout: measured(4_000) }, async () => {
    for (const [what, drawn, smiles] of STRUCTURES) {
      const page = opened([CHANGED.drawn(), drawn()]);
      page.lengthen(0);
      vi.useRealTimers();
      await cleanUp(page.store, null, CLEAN_UP_DEFAULTS);
      vi.useFakeTimers();
      expect(read(page.model()), what).toBe(compound(`${CHANGED.is}.${smiles}`));
    }
  });

  it("one that keeps a double bond's alone is read from that, not from its marks, and one beside it from its own", () => {
    const [e, z, beside] = [drawnFromSmiles("C/C=C/CCl"), drawnFromSmiles("C/C=C\\CCl"), put(drawnFromSmiles("C[C@H](Cl)CC"), 1)];
    const eKeepingZ = withKept(e, new Set(e.atoms.map((a) => a.id)), keptFrom(z, readingOf(z)));
    expect(eKeepingZ.atoms.some((a) => a.config)).toBe(false);
    expect(read({ atoms: [...eKeepingZ.atoms, ...beside.atoms], bonds: [...eKeepingZ.bonds, ...beside.bonds] })).toBe(compound("C/C=C\\CCl.C[C@H](Cl)CC"));
  });

  it("a change that touches both is said against what each stated: one that keeps none inverted is said inverted", () => {
    const page = opened([drawnFromSmiles("C[C@H](F)C[C@H](Br)CC"), drawnFromSmiles("C[C@H](Cl)C[C@H](Br)CC")]);
    page.lengthen(0);
    const before = page.model();
    // (the wedge at the second atom of each the other way: one centre of its two)
    const other = { up: "down", down: "up" } as const;
    const turned: Model = { ...before, bonds: before.bonds.map((b) => ((b.stereo === "up" || b.stereo === "down") && b.narrow! % 1000 === 2 ? { ...b, stereo: other[b.stereo] } : b)) };
    expect(changesAgainstKept(before, turned)!.changes.map((c) => [c.how, c.unit.at])).toEqual([["inverted", 2], ["inverted", 1002]]);
  });

  it("Turn over of a part of one keeps its centre, as where it is alone on the page", { timeout: measured(1_500) }, () => {
    // (any of its atoms, turned either way: read from the marks it is left with - the same as alone, and the compound it is wherever a
    //  wedge can say it: with its methyl and its ethyl across the centre from where they were, none can)
    const wanted = compound("C[C@H](Cl)CC");
    let kept = 0;
    for (let set = 1; set < 31; set++) {
      for (const axis of ["vertical", "horizontal"] as const) {
        const [alone, beside] = [opened([drawnFromSmiles("C[C@H](Cl)CC")]), opened([drawnFromSmiles("C[C@H](Cl)CC"), CHANGED.drawn()])];
        beside.lengthen(1);
        const [was, is] = [alone, beside].map((page) => {
          page.store.getState().turnOver(new Set([1, 2, 3, 4, 5].filter((_, k) => (set >> k) & 1)), axis);
          return read(marksOnly(page.part(0)));
        });
        expect(is, `${set}, ${axis}`).toBe(was);
        if (is === wanted) kept++;
      }
    }
    expect(kept).toBe(59);
  });
});
