// The sizes of the elements' parts held under their ceilings (scripts/web/sizes.ts): what is told of them.
import { expect, it } from "vitest";
import { overCeilings, partOf } from "../web/parts";

it("tells a part by its file's name, the entry with the element", () => {
  expect(["meno-structure.js", "parts/element-TvQPvKtU.js", "parts\\layout-Dtp6vi2-.js", "parts/picture-jv7r-UxY.js"].map(partOf)).toEqual(["element", "element", "layout", "picture"]);
});

it("refuses a part over its ceiling, one with none, and a ceiling of no part", () => {
  expect(overCeilings({ element: 10, picture: 20 }, { element: 10, picture: 20 })).toEqual([]);
  expect(overCeilings({ element: 11, other: 1 }, { element: 10, picture: 20 })).toHaveLength(3);
});
