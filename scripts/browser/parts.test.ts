// The sizes of the elements' parts held under their ceilings (scripts/web/sizes.ts): what is told of them.
import { expect, it } from "vitest";
import { fetchedFor, overCeilings, PAGES, partOf } from "../web/parts";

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
  ];
  expect(built.map((b) => partOf(b.fileName))).toEqual(["editor", "editor", "conversations", "editorWorkers"]);
  expect(fetchedFor(PAGES["the app's page by itself, no part fetched"], built)).toEqual(["editing/chem-aaaaaaaa.js", "editing/editor-C2ia4cD_.js"]);
});

it("refuses a part over its ceiling, one with none, and a ceiling of no part", () => {
  expect(overCeilings({ element: 10, picture: 20 }, { element: 10, picture: 20 })).toEqual([]);
  expect(overCeilings({ element: 11, other: 1 }, { element: 10, picture: 20 })).toHaveLength(3);
});
