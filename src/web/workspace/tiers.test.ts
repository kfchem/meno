// What a page fetches to show a structure comes in parts, each without the next (docs/ARCHITECTURE.md, *A structure shown in any
// page*): the element, what draws a picture, what reads a file, what lays a structure out. What each loads with it is held here.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { reached, shellOrStore, SRC } from "../../testing/importsReached";
import { measured } from "../../testing/timeouts";

/** The app's page and what it is made of. */
const APP = (module: string) => shellOrStore(module) || /^(react|react-dom|three|motion|@react-three\/[^/]+)(\/|$)/.test(module) || /^ui\/features\/Workspace\/(index|Workspace)\.tsx?$/.test(module) || /^lib\/(net|platform)\//.test(module);
const LAYS_OUT = (module: string) => /^lib\/(layout\/(engine|assemble|ringSystem|metrics|stereo)|chem\/(abbreviationPlace|contract)|io\/unplaced)\.ts$/.test(module);

it("the element by itself holds no chemistry and no drawing: every module it loads, by name", () => {
  const { modules, lost } = reached("web/workspace/meno-workspace.ts", () => false, true);
  expect(lost).toEqual([]);
  expect(modules.sort()).toEqual(["lib/doc/shortcuts.ts", "ui/theme/colors.ts", "ui/theme/motion.ts", "web/workspace/element.ts", "web/workspace/faces.ts", "web/workspace/meno-workspace.ts"]);
});

/** What reads a file of a structure, and the numbering only a layout asks for. */
const READS = (module: string) => /^(lib\/chem\/(ctfile|perception\/locants)|lib\/io\/ctfiles|utils\/(importers|structureParsers))\.ts$/.test(module);

it("what draws a picture loads nothing that lays one out or reads a file, and nothing of the app's page", () => {
  const { apart, lost } = reached("web/workspace/picture.ts", (m) => APP(m) || LAYS_OUT(m) || READS(m));
  expect(apart.slice(0, 1)).toEqual([]);
  expect(lost).toEqual([]);
}, measured(1_500));

it("what lays a structure out loads nothing that reads a file, and what reads one nothing that lays out", () => {
  expect(reached("web/workspace/layout.ts", (m) => READS(m) && !m.endsWith("locants.ts")).apart).toEqual([]);
  expect(reached("web/workspace/reader.ts", (m) => APP(m) || LAYS_OUT(m)).apart).toEqual([]);
  // (nor what writes a drawing as text: that is fetched where its text is asked for)
  expect(reached("web/workspace/layout.ts", (m) => /\/chem\/drawnText\.ts$/.test(m)).apart).toEqual([]);
}, measured(1_500));

/** What copies a structure only looked at, which the element alone asks for, by one import made with the first copy. */
const COPIES = "web/workspace/copying.ts";

it("what copies reaches nothing that edits, no workspace's store or document, nothing that saves, no React, no 3D engine and no worker", () => {
  const worker = (m: string) => /^(lib|ui|utils)\/.*\.tsx?$/.test(m) && /new Worker\(/.test(readFileSync(join(SRC, m), "utf8"));
  const { apart, modules, lost } = reached(COPIES, (m) => m === EDITS || worker(m) || /^ui\/features\/Workspace\/(Workspace|document|fileActions|clipboardActions|picture|render3d|store\/index)\.tsx?$/.test(m) || /^(@tauri-apps|react|react-dom|zustand|three|troika-[^/]+|motion|@react-three\/[^/]+|@lezer\/[^/]+)$|^(@tauri-apps|react|react-dom|three|motion|@react-three)\//.test(m));
  expect(apart).toEqual([]);
  expect(lost).toEqual([]);
  // (every package it runs on, by name: a new one is a decision)
  expect(modules.filter((m) => !/\.(ts|tsx|ttf)(\?url)?$/.test(m)).sort()).toEqual(["fflate", "opentype.js/dist/opentype.mjs", "zustand/vanilla"]);
  // (the app's own ways: the forms, the picture and the page's clipboard)
  expect(modules).toEqual(expect.arrayContaining(["ui/features/Workspace/copyForms.ts", "ui/features/Workspace/copiedPng.ts", "lib/platform/page/clipboard.ts"]));
}, measured(1_500));

it("where what edits is there, it copies too: nothing is fetched a second time", () => {
  expect(readFileSync(new URL("./editor.tsx", import.meta.url), "utf8")).toContain('export { copied } from "./copying"');
  expect(readFileSync(new URL("./element.ts", import.meta.url), "utf8")).toContain('(editing ?? (await import("./copying"))).copied(');
});

/** What edits: the app's page, which the element alone asks for, by one import made when a visitor reaches into it. */
const EDITS = "web/workspace/editor.tsx";

it("nothing it loads to show a structure, whatever is given, is of the app's page: that is reached by one import of the element's, made later, and what copies by another", () => {
  const { apart, modules, lost } = reached("web/workspace/meno-workspace.ts", (m) => m === EDITS || m === COPIES || APP(m));
  // (each way to anything of the app's page goes through what edits, and only the element goes there)
  expect(apart.filter((way) => !way.includes(EDITS) && !way.includes(COPIES))).toEqual([]);
  expect(apart.filter((way) => way.endsWith(EDITS))).toEqual([`web/workspace/meno-workspace.ts > web/workspace/element.ts > ${EDITS}`]);
  expect(apart.filter((way) => way.endsWith(COPIES))).toEqual([`web/workspace/meno-workspace.ts > web/workspace/element.ts > ${COPIES}`]);
  for (const file of ["picture.ts", "reader.ts", "layout.ts", "writer.ts", "faces.ts", "renderStructure.ts"]) expect(reached(`web/workspace/${file}`, (m) => m === EDITS || m === COPIES).apart).toEqual([]);
  expect(readFileSync(new URL("./element.ts", import.meta.url), "utf8").split('import("./editor")')).toHaveLength(2);
  expect(lost).toEqual([]);
  // (every part followed)
  expect(modules).toEqual(expect.arrayContaining(["web/workspace/picture.ts", "web/workspace/reader.ts", "web/workspace/layout.ts", "lib/layout/engine.ts"]));
}, measured(1_500));
