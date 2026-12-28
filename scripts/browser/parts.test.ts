// The sizes of the elements' parts held under their ceilings (scripts/web/sizes.ts): what is told of them.
import { expect, it } from "vitest";
import { fetchedFor, overCeilings, partOf } from "../web/parts";

it("tells a part by its file's name, the entry with the element", () => {
  expect(["meno-structure.js", "parts/element-TvQPvKtU.js", "parts\\layout-Dtp6vi2-.js", "parts/picture-jv7r-UxY.js"].map(partOf)).toEqual(["element", "element", "layout", "picture"]);
});

it("reckons a page by the parts it asks for and all they import, each file once", () => {
  const built = [
    { fileName: "meno-structure.js", imports: ["parts/element-TvQPvKtU.js"] },
    { fileName: "parts/element-TvQPvKtU.js", imports: [] },
    { fileName: "parts/picture-jv7r-UxY.js", imports: ["parts/element-TvQPvKtU.js"] },
    { fileName: "parts/engine-Dtp6vi2-.js", imports: ["parts/picture-jv7r-UxY.js"] },
    { fileName: "parts/layoutWorker-aaaaaaaa.js", imports: ["parts/engine-Dtp6vi2-.js"] },
  ];
  expect(fetchedFor(["element"], built)).toEqual(["meno-structure.js", "parts/element-TvQPvKtU.js"]);
  expect(fetchedFor(["layoutWorker"], built)).toEqual(["parts/element-TvQPvKtU.js", "parts/engine-Dtp6vi2-.js", "parts/layoutWorker-aaaaaaaa.js", "parts/picture-jv7r-UxY.js"]);
});

it("refuses a part over its ceiling, one with none, and a ceiling of no part", () => {
  expect(overCeilings({ element: 10, picture: 20 }, { element: 10, picture: 20 })).toEqual([]);
  expect(overCeilings({ element: 11, other: 1 }, { element: 10, picture: 20 })).toHaveLength(3);
});
