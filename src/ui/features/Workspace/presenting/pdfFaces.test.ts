/**
 * What a PDF's letters are drawn from in the app: the files the page draws
 * them from, a typeface's own bold and italic among them.
 */
import { beforeEach, expect, it, vi } from "vitest";
import { ACS_1996 } from "../../../../lib/chem/style";
import { cutName, useLabelFonts, type TypefaceState } from "../../../fonts/typefaces";
import { seenDrawingSvgs } from "../fileActions";
import type { Drawn } from "../store/types";
import { fontOf } from "./useSlidesPdf";

const asked = vi.hoisted(() => [] as string[]);
vi.mock("../../../fonts/typefaceFiles", async (own) => {
  const real = await own<typeof import("../../../fonts/typefaceFiles")>();
  return {
    ...real,
    typefaceRead: async (family: string) => void asked.push(family),
    cutRead: async (family: string, as: { bold?: boolean; italic?: boolean }) => void asked.push(real.cutName(family, as)),
  };
});

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal("fetch", async (url: string) => ({ arrayBuffer: async () => new TextEncoder().encode(url).buffer }));
  const read: Record<string, TypefaceState> = {
    Arial: "ready",
    [cutName("Arial", { bold: true })]: "ready",
    [cutName("Arial", { italic: true })]: "missing",
    [cutName("Arial", { bold: true, italic: true })]: "unreadable",
    // (one not on this computer: drawn in the default typeface, bold in that one's bold)
    "No Such Sans": "missing",
    [cutName("No Such Sans", { bold: true })]: "ready",
  };
  useLabelFonts.setState({ state: read, urls: Object.fromEntries(Object.keys(read).filter((k) => read[k] === "ready").map((k) => [k, `file:${k}`])) });
});
const fileOf = async (...of: Parameters<typeof fontOf>) => {
  const file = await fontOf(...of);
  return file && new TextDecoder().decode(file.bytes);
};

it("is a typeface's own bold as the page draws it, once that is read; none where the page thickens or leans, or draws another typeface", async () => {
  expect(await fileOf("Arial")).toBe("file:Arial");
  expect(await fileOf("Arial", { bold: true })).toBe(`file:${cutName("Arial", { bold: true })}`);
  expect(asked).toEqual(["Arial", "Arial", cutName("Arial", { bold: true })]);
  expect(await fileOf("Arial", { italic: true })).toBeNull();
  expect(await fileOf("Arial", { bold: true, italic: true })).toBeNull();
  expect(await fileOf("No Such Sans")).toBeNull();
  expect(await fileOf("No Such Sans", { bold: true })).toBeNull();
  // (the default typeface cannot be wanting: there is nothing to set the words in)
  await expect(fontOf("IBM Plex Sans")).rejects.toThrow();
});

it("is read before the words are placed: a page's drawing waits for a bold not on the page yet", async () => {
  const words = { atoms: [], bonds: [], captions: [{ id: 1, x: 0, y: 0, text: "4b", marks: [{ from: 0, to: 2, bold: true }] }] } as unknown as Drawn;
  await seenDrawingSvgs(words, { aromaticEnabled: false, aromaticRings: {} }, { ...ACS_1996, fontFamily: "Arial" }, false, 300);
  expect(asked).toContain(cutName("Arial", { bold: true }));
});
