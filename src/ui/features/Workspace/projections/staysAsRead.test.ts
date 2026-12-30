import { describe, expect, it } from "vitest";
import molecules from "../../../../../scripts/layout/molecules.json";
import { KIN } from "../../../../lib/layout/testdata/kin";
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { NOT_MARKED, NOT_ONE_SHAPE, recogniseChairs } from "../../../../lib/chem/perception/projection/recognise";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import { cageViews } from "../../../../lib/layout/recognised";
import { measured } from "../../../../testing/timeouts";
import { drawingOf } from "../chem/drawing";
import { stereoOf } from "../chem/stereoOf";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairsIn } from "./chair";
import { flipOf } from "./flip";
import { isProjection } from "./projection";

// What must stay as read: each structure drawn by Clean-up, then read with its depth and with the depth taken off, and what the tools say
// of it - recorded as main does it, before Clean-up and the tools change.

const smilesOf = (name: string) => [...(molecules.molecules as { name: string; smiles: string }[]), ...KIN].find((m) => m.name === name)!.smiles;

/** A drawing with every depth taken off. */
const flat = (m: Model): Model => ({ atoms: m.atoms.map(({ z: _z, ...a }) => a), bonds: m.bonds });

/** What main says of a SMILES drawn by Clean-up, with its depth and without. */
function read(name: string) {
  const m = drawnFromSmiles(smilesOf(name));
  const off = flat(m);
  const all = new Set(m.atoms.map((a) => a.id));
  const words = (d: Model) => {
    const { atoms, bonds } = drawingOf(d);
    return [...new Set(recognisedSaid(atoms, bonds, cageViews).values())];
  };
  const differences = compared(stereoOf(m), stereoOf(off));
  return {
    depth: m.atoms.filter((a) => a.z != null).length,
    wedges: m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length,
    centres: stereoOf(m).centres.size,
    saidWithDepth: words(m),
    saidWithout: words(off),
    // (the centres the drawing without its depth leaves unread, and those it reads as the other configuration)
    unreadWithout: differences.filter((d) => d.how === "opened").length,
    otherWithout: differences.filter((d) => d.how === "inverted").length,
    chairs: chairsIn(m, all).length,
    projection: isProjection(m, all),
    flip: flipOf(m, all),
  };
}

describe("what must stay as read, each drawn by Clean-up (what main does)", () => {
  it("reads tropinone and bicyclo[3.3.1]nonane without their depth as rings in perspective whose near and far are not marked", () => {
    expect(read("tropinone")).toEqual({ depth: 10, wedges: 0, centres: 2, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 2, otherWithout: 0, chairs: 1, projection: false, flip: null });
    expect(read("bicyclo[3.3.1]nonane")).toEqual({ depth: 9, wedges: 0, centres: 0, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 0, otherWithout: 0, chairs: 1, projection: false, flip: null });
  }, measured(500));

  it("reads adamantane without its depth as drawn in perspective but not clearly as one shape", () => {
    expect(read("Adamantane")).toEqual({ depth: 10, wedges: 0, centres: 0, saidWithDepth: [], saidWithout: [NOT_ONE_SHAPE], unreadWithout: 0, otherWithout: 0, chairs: 1, projection: false, flip: null });
  });

  it("draws levoglucosan as a cage in perspective with one hashed wedge, which the reader of perspective passes over", () => {
    // (the wedge at its ring atom: read as a wedge always is, the rest unread without the depth)
    expect(read("levoglucosan")).toEqual({ depth: 11, wedges: 1, centres: 5, saidWithDepth: [], saidWithout: [], unreadWithout: 4, otherWithout: 0, chairs: 0, projection: false, flip: null });
  });

  it.each([
    ["Cocaine", { depth: 11, wedges: 0, centres: 4, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 4, otherWithout: 0, chairs: 1, projection: false, flip: null }],
    // (no configuration given: drawn flat, its near bridge over the bond behind)
    ["Camphor", { depth: 9, wedges: 0, centres: 0, saidWithDepth: [], saidWithout: [], unreadWithout: 0, otherWithout: 0, chairs: 0, projection: false, flip: null }],
    ["Norbornane", { depth: 7, wedges: 0, centres: 0, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 0, otherWithout: 0, chairs: 0, projection: false, flip: null }],
    ["DABCO", { depth: 8, wedges: 0, centres: 0, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 0, otherWithout: 0, chairs: 0, projection: false, flip: null }],
    ["Quinine", { depth: 10, wedges: 1, centres: 4, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 3, otherWithout: 0, chairs: 0, projection: false, flip: null }],
    // (morphine's bridge drawn across with a depth, its centres on wedges: the depth taken off, every centre still read)
    ["Morphine", { depth: 18, wedges: 5, centres: 5, saidWithDepth: [], saidWithout: [], unreadWithout: 0, otherWithout: 0, chairs: 0, projection: false, flip: null }],
    ["atropine", { depth: 10, wedges: 0, centres: 3, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 3, otherWithout: 0, chairs: 1, projection: false, flip: null }],
    ["quinuclidine", { depth: 8, wedges: 0, centres: 0, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 0, otherWithout: 0, chairs: 0, projection: false, flip: null }],
    ["1,8-cineole", { depth: 11, wedges: 0, centres: 0, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 0, otherWithout: 0, chairs: 0, projection: false, flip: null }],
    ["borneol", { depth: 11, wedges: 0, centres: 3, saidWithDepth: [], saidWithout: [NOT_MARKED], unreadWithout: 3, otherWithout: 0, chairs: 0, projection: false, flip: null }],
  ])("reads %s as main does today, the tools finding a chair only where a cage's face lies on a chair's picture", (name, today) => {
    expect(read(name)).toEqual(today);
  }, measured(500));
});

describe("what is not read as a chair, or read from wedges only (what main does)", () => {
  it("does not read a flat cyclohexane with one atom pulled 0.3 of a bond out of place as a chair", () => {
    const ring = Array.from({ length: 6 }, (_, k) => ({ x: Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3) }));
    // (a regular hexagon of side 1: its first atom moved 0.3 out from the middle)
    ring[0] = { x: 1.3, y: 0 };
    expect(recogniseChairs(ring, [[0, 1, 2, 3, 4, 5]])).toEqual({ kind: "flat" });
    ring[0] = { x: 0.7, y: 0 };
    expect(recogniseChairs(ring, [[0, 1, 2, 3, 4, 5]])).toEqual({ kind: "flat" });
  });

  it("reads flat methyl beta-D-glucopyranoside from its wedges only: nothing is said of it as a ring in perspective", () => {
    const m = drawnFromSmiles(smilesOf("methyl beta-D-glucopyranoside"));
    expect(m.atoms.filter((a) => a.z != null)).toEqual([]);
    const { atoms, bonds } = drawingOf(m);
    expect(recognisedSaid(atoms, bonds, cageViews).size).toBe(0);
    expect(stereoOf(m).centres.size).toBe(5);
  });
});
