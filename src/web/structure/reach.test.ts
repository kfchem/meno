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

it("is told from the app's own layout, which draws molecules in 3D", () => {
  expect(reached("ui/features/Workspace/drawingLayout.ts", APART).apart.some((way) => way.endsWith(" > three"))).toBe(true);
}, measured(1_000));
