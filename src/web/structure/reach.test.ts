// A structure's picture in a page is made with nothing of the app round it reached: no file, no store, nothing of a shell, no React and
// nothing drawn in 3D (./renderStructure; docs/ARCHITECTURE.md, *Meno in a browser page*).
import { expect, it } from "vitest";
import { reached, shellOrStore } from "../../testing/importsReached";
import { measured } from "../../testing/timeouts";

const APART = (module: string) => shellOrStore(module) || /^(react|react-dom|three|@react-three\/[^/]+)(\/|$)/.test(module) || /^lib\/(net|platform)\//.test(module);

it("a structure's picture reaches no file, no store, nothing of a shell, no React and nothing in 3D", () => {
  const { apart, modules, lost } = reached("web/structure/renderStructure.ts", APART);
  expect(apart).toEqual([]);
  expect(lost).toEqual([]);
  // (it is the app's own way that is followed: the one door, and the app's picture)
  expect(modules).toEqual(expect.arrayContaining(["ui/features/Workspace/chem/cleanUp.ts", "ui/features/Workspace/flatLayout.ts", "lib/chem/layout2d.ts"]));
  // (every package it runs on, by name: a new one is a decision)
  expect(modules.filter((m) => !/\.\w+$/.test(m))).toEqual([]);
}, measured(1_500));

/** What lays a structure out: the engine, what it places rings, chains and marks by, and what asks it. */
const LAYS_OUT = (module: string) => /^lib\/(layout\/(engine|assemble|ringSystem|metrics|stereo)|chem\/(abbreviationPlace|contract)|io\/unplaced)\.ts$/.test(module);

it.each(["ui/features/Workspace/flatLayout.ts", "ui/features/Workspace/utils/ctfileDrawn.ts", "lib/chem/shownSvg.ts"])("a structure whose atoms have their places is read and drawn with nothing that lays one out reached: %s", (file) => {
  const { apart, lost } = reached(file, LAYS_OUT);
  // (the first way there: what it reaches past that would only hide it)
  expect(apart.slice(0, 1)).toEqual([]);
  expect(lost).toEqual([]);
}, measured(1_500));

it("is told from a SMILES's picture, and a file's with no places, which are laid out", () => {
  const { apart } = reached("web/structure/renderStructure.ts", LAYS_OUT);
  expect(apart.map((way) => way.split(" > ").pop())).toEqual(expect.arrayContaining(["lib/layout/engine.ts", "lib/io/unplaced.ts"]));
}, measured(1_500));

it("is told from the app's own layout, which draws molecules in 3D", () => {
  expect(reached("ui/features/Workspace/drawingLayout.ts", APART).apart.some((way) => way.endsWith(" > three"))).toBe(true);
}, measured(1_000));
