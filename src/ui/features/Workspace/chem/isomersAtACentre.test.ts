import { describe, expect, it, vi } from "vitest";
import { arrangementKey } from "../../../../lib/chem/arrangement";
import { arrangementOpen, identityText } from "../../../../lib/chem/identity";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { pairsMarked } from "../../../../lib/chem/smilesStereo";
import { MENO } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";
import type { Model } from "../store/types";
import { arrangementSaid } from "../utils/arrangement";
import { readMarks } from "../utils/figures";
import { editorModelOf, processFileContent } from "../utils/io";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { laidOut } from "./cleanUp";
import { structureFromSmiles } from "./fromSmiles";
import { identityInputOf, identityOfDrawn } from "./identityOf";
import { MAIN_GROUP, OCTAHEDRAL, SQUARE, drawnAs, in3d, isomersOf, numbers, smilesOf, type Placed } from "./testdata/arrangedIsomers";

// Two isomers at a metal or at a main-group atom of six bonds are two compounds, whichever way they come in: every isomer of 42
// compounds counted by hand (./testdata/arrangedIsomers), each in twenty orders of its atoms, bonds and places.

// (typed SMILES read and drawn by Meno itself: no plugin at hand)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const COMPOUNDS = [...SQUARE, ...OCTAHEDRAL, ...MAIN_GROUP];
const ORDERS = 20;
const orders = Array.from({ length: ORDERS }, (_, k) => k);
const drawnText = (m: Model) => identityOfDrawn(m).text;
/** The same by which donors are across alone: what three plain lines state, and a hand drawn with wedges besides (fac-RuHCl(CO)(PMe3)3 is two mirror images). */
const acrossText = (m: Model) => {
  const { shaped: _hand, ...across } = identityInputOf(m).input;
  return identityText(across);
};
/** What a SMILES says of its centres' donors across, as these isomers are told apart: the hand its mark states with it, which is another isomer's (./mirrorImageComplexes.test), left out. */
const typedText = (s: string) => {
  const { shaped: _hand, ...across } = smilesUnplaced(s).input;
  return identityText(across);
};
/** What each isomer of each compound is written as by `texts`: one text an isomer, and none another's. */
function apart(texts: (iso: Placed, next: () => number) => string[]): void {
  for (const c of COMPOUNDS) {
    const all = isomersOf(c).map((iso, k) => new Set(texts(iso, numbers(k + 1))));
    expect([c.name, all.map((s) => s.size), new Set(all.flatMap((s) => [...s])).size]).toEqual([c.name, c.isomers.map(() => 1), c.isomers.length]);
  }
}

describe("every isomer at a metal and at a main-group atom of six bonds is a compound of its own", () => {
  it("the table holds more than sixty isomers", () => {
    expect(COMPOUNDS.reduce((n, c) => n + c.isomers.length, 0)).toBeGreaterThan(60);
  });

  it("drawn", { timeout: measured(15000) }, () => apart((iso, next) => orders.map(() => drawnText(drawnAs(iso, next)))));

  it("typed as SMILES with @SP or @OH, and the same compound as the one drawn", { timeout: measured(15000) }, () => {
    apart((iso, next) => [drawnText(drawnAs(iso, next)), ...orders.map(() => typedText(smilesOf(iso, next, pairsMarked)))]);
  });

  it("read from a MOL file, V2000 and V3000, and the same compound as the one drawn", { timeout: measured(30000) }, async () => {
    for (const c of COMPOUNDS)
      for (const [k, iso] of isomersOf(c).entries()) {
        const next = numbers(k + 1);
        const texts = new Set([drawnText(drawnAs(iso, next))]);
        for (const i of orders) texts.add(drawnText(editorModelOf((await processFileContent("a.mol", writeMolfile(drawnAs(iso, next), { version: i % 2 ? "V2000" : "V3000" }))).model)));
        expect([c.name, c.isomers[k], texts.size]).toEqual([c.name, c.isomers[k], 1]);
      }
  });

  it("in 3D", { timeout: measured(15000) }, () => {
    apart((iso, next) =>
      orders.map(() => {
        const m = in3d(iso, next);
        return String(arrangementKey(m.atoms, m.bonds, m.xyz));
      }),
    );
  });
});

/** The lines a drawing's marks say. */
const marks = (m: Model) => [...readMarks(m).atoms.values()].flat();

describe("an arrangement nobody gave", () => {
  it("is none of the isomers, and open - the one compound where there is one isomer", { timeout: measured(15000) }, () => {
    for (const c of COMPOUNDS) {
      const next = numbers(7);
      const open = new Set(orders.map(() => typedText(smilesOf(isomersOf(c)[0], next, null))));
      const isomers = isomersOf(c).map((iso) => drawnText(drawnAs(iso, next)));
      expect([c.name, open.size, isomers.includes([...open][0])]).toEqual([c.name, 1, c.isomers.length === 1]);
      const { input } = smilesUnplaced(smilesOf(isomersOf(c)[0], next, null));
      expect([c.name, input.atoms.filter((_, i) => arrangementOpen(input, i)).map((a) => a.el)]).toEqual([c.name, c.isomers.length === 1 ? [] : [c.centre]]);
    }
  });

  it("is what a drawing says whose hydrogens are counted on the centre and not drawn, wherever its other groups lie", { timeout: measured(15000) }, () => {
    for (const c of COMPOUNDS) {
      const hs = c.groups.filter((g) => g === "H").length;
      const next = numbers(9);
      for (let counted = 1; counted <= hs; counted++) {
        const isomers = isomersOf(c);
        const drawings = Array.from({ length: Math.max(ORDERS, isomers.length * 10) }, (_, k) => drawnAs(isomers[k % isomers.length], next, counted));
        const open = typedText(smilesOf(isomersOf(c)[0], next, null));
        expect([c.name, counted, [...new Set(drawings.map(drawnText))]]).toEqual([c.name, counted, [open]]);
      }
    }
  });

  it("is marked where Meno draws it, and stays marked and open through Clean-up", { timeout: measured(30000) }, async () => {
    for (const c of COMPOUNDS) {
      const typed = smilesOf(isomersOf(c)[0], numbers(3), null);
      const once = await structureFromSmiles(typed, MENO);
      expect([c.name, marks(once), drawnText(once) === typedText(typed)]).toEqual([c.name, c.isomers.length > 1 ? [arrangementSaid(c.centre)] : [], true]);
      const twice = await laidOut(once, MENO);
      expect([c.name, marks(twice), drawnText(twice)]).toEqual([c.name, marks(once), drawnText(once)]);
    }
  });

  it("is marked and stays open where a drawing whose hydrogens are counted on the centre is cleaned up", { timeout: measured(30000) }, async () => {
    for (const c of COMPOUNDS) {
      const hs = c.groups.filter((g) => g === "H").length;
      for (let counted = 1; counted <= hs; counted++) {
        const drawn = drawnAs(isomersOf(c)[0], numbers(counted + 4), counted);
        const cleaned = await laidOut(drawn, MENO);
        expect([c.name, counted, marks(cleaned), drawnText(cleaned) === drawnText(drawn)]).toEqual([c.name, counted, c.isomers.length > 1 ? [arrangementSaid(c.centre)] : [], true]);
      }
    }
  });
});

describe("an arrangement given", () => {
  it("is drawn as given where it is typed, with no mark, and stays the same isomer through Clean-up, drawn or typed", { timeout: measured(60000) }, async () => {
    for (const c of COMPOUNDS)
      for (const [k, iso] of isomersOf(c).entries()) {
        const next = numbers(k + 1);
        const by = drawnAs(iso, next);
        const typed = await structureFromSmiles(smilesOf(iso, next, pairsMarked), MENO);
        const drawings = [typed, await laidOut(typed, MENO), await laidOut(by, MENO)];
        expect([c.name, c.isomers[k], drawings.map((m) => [marks(m), acrossText(m) === acrossText(by)])]).toEqual([c.name, c.isomers[k], drawings.map(() => [[], true])]);
      }
  });
});
