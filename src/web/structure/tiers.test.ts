// What a page fetches to show a structure comes in parts, each without the next (docs/ARCHITECTURE.md, *A structure shown in any
// page*): the element, what draws a picture, what reads a file, what lays a structure out. What each loads with it is held here.
import { expect, it } from "vitest";
import { reached, shellOrStore } from "../../testing/importsReached";
import { measured } from "../../testing/timeouts";

/** The app's page and what it is made of. */
const APP = (module: string) => shellOrStore(module) || /^(react|react-dom|three|motion|@react-three\/[^/]+)(\/|$)/.test(module) || /^ui\/features\/Workspace\/(index|Workspace)\.tsx?$/.test(module) || /^lib\/(net|platform)\//.test(module);
const LAYS_OUT = (module: string) => /^lib\/(layout\/(engine|assemble|ringSystem|metrics|stereo)|chem\/(abbreviationPlace|contract)|io\/unplaced)\.ts$/.test(module);

it("the element by itself holds no chemistry and no drawing: every module it loads, by name", () => {
  const { modules, lost } = reached("web/structure/meno-structure.ts", () => false, true);
  expect(lost).toEqual([]);
  expect(modules.sort()).toEqual(["ui/theme/colors.ts", "ui/theme/motion.ts", "web/structure/element.ts", "web/structure/faces.ts", "web/structure/meno-structure.ts"]);
});

/** What reads a file of a structure, and the numbering only a layout asks for. */
const READS = (module: string) => /^(lib\/chem\/(ctfile|perception\/locants)|lib\/io\/ctfiles|utils\/(importers|structureParsers))\.ts$/.test(module);

it("what draws a picture loads nothing that lays one out or reads a file, and nothing of the app's page", () => {
  const { apart, lost } = reached("web/structure/picture.ts", (m) => APP(m) || LAYS_OUT(m) || READS(m));
  expect(apart.slice(0, 1)).toEqual([]);
  expect(lost).toEqual([]);
}, measured(1_500));

it("what lays a structure out loads nothing that reads a file, and what reads one nothing that lays out", () => {
  expect(reached("web/structure/layout.ts", (m) => READS(m) && !m.endsWith("locants.ts")).apart).toEqual([]);
  expect(reached("web/structure/reader.ts", (m) => APP(m) || LAYS_OUT(m)).apart).toEqual([]);
}, measured(1_500));

it("nothing it ever loads, whatever is given, is of the app's page", () => {
  const { apart, modules, lost } = reached("web/structure/meno-structure.ts", APP);
  expect(apart).toEqual([]);
  expect(lost).toEqual([]);
  // (every part followed)
  expect(modules).toEqual(expect.arrayContaining(["web/structure/picture.ts", "web/structure/reader.ts", "web/structure/layout.ts", "lib/layout/engine.ts"]));
}, measured(1_500));
