// What makes copied pictures and exported files asked before it has come (./exporting): a picture of Office's read as it comes, a PNG at once
// without it, and a refusal in the part's words where it cannot be fetched. (Not there at first here: `./all` is not begun with, as in an
// element. A copy made meanwhile: scripts/browser/exportingFetched.ts.)
import { expect, it } from "vitest";
import { withText } from "../../../../lib/binary/png";
import { PNG_KEY } from "../copiedPng";
import { structureInPicture } from "../structureInPicture";
import { notFetched } from "./asked";
import { giveLater, part } from "./registry";

/** A PNG of one pixel. */
const PIXEL = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
const RECORD = JSON.stringify({ format: "meno-structure", version: 1, atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "O" }], bonds: [] });

it("a PNG's structure is read by the page itself; what Office gives, by the part, fetched then", async () => {
  giveLater("exporting", () => Promise.reject(new Error("offline")));
  const read = await structureInPicture({ flavor: "png", bytes: withText(PIXEL, PNG_KEY, RECORD) });
  expect(read?.atoms.map((a) => a.el)).toEqual(["O"]);
  expect(part("exporting")).toBeNull();

  const office = { flavor: "object" as const, bytes: new Uint8Array(8) };
  await expect(structureInPicture(office)).rejects.toThrow(notFetched("exporting"));
  let fetched = 0;
  giveLater("exporting", () => (fetched++, import("./exporting").then((m) => m.exporting)));
  // (bytes that are no object of Meno's: read, and nothing in them)
  expect(await structureInPicture(office)).toBeNull();
  expect(fetched).toBe(1);
  expect(part("exporting")).not.toBeNull();
});
