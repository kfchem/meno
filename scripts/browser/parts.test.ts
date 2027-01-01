// The sizes of the elements' parts held under their ceilings (scripts/web/sizes.ts): what is told of them.
import { expect, it } from "vitest";
import { fetchedFor, filesApart, overCeilings, PAGES, partOf } from "../web/parts";

it("tells a part by its file's name, the entry with the element", () => {
  expect(["meno-workspace.js", "parts/element-TvQPvKtU.js", "parts\\layout-Dtp6vi2-.js", "parts/picture-jv7r-UxY.js"].map(partOf)).toEqual(["element", "element", "layout", "picture"]);
});

it("reckons a page by the parts it asks for and all they import, each file once", () => {
  const built = [
    { fileName: "meno-workspace.js", imports: ["parts/element-TvQPvKtU.js"] },
    { fileName: "parts/element-TvQPvKtU.js", imports: [] },
    { fileName: "parts/picture-jv7r-UxY.js", imports: ["parts/element-TvQPvKtU.js"] },
    { fileName: "parts/engine-Dtp6vi2-.js", imports: ["parts/picture-jv7r-UxY.js"] },
    { fileName: "parts/layoutWorker-aaaaaaaa.js", imports: ["parts/engine-Dtp6vi2-.js"] },
  ];
  expect(fetchedFor(["element"], built)).toEqual(["meno-workspace.js", "parts/element-TvQPvKtU.js"]);
  expect(fetchedFor(["layoutWorker"], built)).toEqual(["parts/element-TvQPvKtU.js", "parts/engine-Dtp6vi2-.js", "parts/layoutWorker-aaaaaaaa.js", "parts/picture-jv7r-UxY.js"]);
});

it("weighs a part of the app's page with a door by itself, and the page by what it loads with, no such part among it", () => {
  const built = [
    { fileName: "editing/editor-C2ia4cD_.js", imports: ["editing/chem-aaaaaaaa.js"] },
    { fileName: "editing/chem-aaaaaaaa.js", imports: [] },
    { fileName: "editing/conversations-0DwI8WB4.js", imports: ["editing/chem-aaaaaaaa.js"] },
    { fileName: "editing/layoutWorker-aaaaaaaa.js", imports: [] },
    // (a module of a part's own that a worker imports as well; a worker built whole beside one of the same name)
    { fileName: "editing/structuresRead-aaaaaaaa.js", imports: ["editing/chem-aaaaaaaa.js"] },
    { fileName: "editing/layoutWorkerWhole-aaaaaaaa.js", imports: [] },
  ];
  expect(built.map((b) => partOf(b.fileName))).toEqual(["editor", "editor", "conversations", "editorWorkers", "pictureReading", "editorWorkers"]);
  expect(fetchedFor(PAGES["the app's page by itself, no part fetched"], built)).toEqual(["editing/chem-aaaaaaaa.js", "editing/editor-C2ia4cD_.js"]);
});

it("tells the files of a part built apart by its folder, its workers a part of their own; a page asks for them by name", () => {
  const built = [
    { fileName: "editing/editor-aaaaaaaa.js", imports: ["editing/atoms-bbbbbbbb.js"] },
    { fileName: "editing/atoms-bbbbbbbb.js", imports: [] },
    { fileName: "editing/server.browser-cccccccc.js", imports: [] },
    { fileName: "editing/layoutWorker-dddddddd.js", imports: ["editing/atoms-bbbbbbbb.js"] },
    { fileName: "copying/copying-eeeeeeee.js", imports: [] },
    { fileName: "parts/layoutWorker-ffffffff.js", imports: [] },
  ];
  expect(built.map((b) => partOf(b.fileName))).toEqual(["editor", "editor", "editor", "editorWorkers", "copying", "layoutWorker"]);
  expect(fetchedFor(["editing/editor"], built)).toEqual(["editing/atoms-bbbbbbbb.js", "editing/editor-aaaaaaaa.js"]);
  expect(fetchedFor(["layoutWorker", "editing/layoutWorker"], built)).toEqual(["editing/atoms-bbbbbbbb.js", "editing/layoutWorker-dddddddd.js", "parts/layoutWorker-ffffffff.js"]);
  expect(filesApart(built)).toEqual({ editing: 4, copying: 1 });
});

it("refuses a part over its ceiling, one with none, and a ceiling of no part", () => {
  expect(overCeilings({ element: 10, picture: 20 }, { element: 10, picture: 20 })).toEqual([]);
  expect(overCeilings({ element: 11, other: 1 }, { element: 10, picture: 20 })).toHaveLength(3);
  expect(overCeilings({ editing: 3 }, { editing: 2 }, "files")).toEqual(["editing is 3 files, over its ceiling of 2."]);
});

it("counts a file the page shares as the page's, though the module it is named for is called worker", () => {
  expect(["editing/worker-AbCd_-12.js", "editing/workers-AbCd_-12.js", "editing/stereoWorker-AbCd_-12.js", "editing/layoutWorkerWhole-AbCd_-12.js"].map(partOf)).toEqual(["editor", "editor", "editorWorkers", "editorWorkers"]);
});
