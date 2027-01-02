/** The PDF Meno is started with, held before it is asked for (./reader `holdFirstAhead`). */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { platform, setPlatform } from "../platform";
import { holdFirstAhead, holdPdfPath } from "./reader";

const was = platform();
const asked: string[] = [];
const hold = async (path: unknown) => {
  asked.push(String(path));
  if (String(path).includes("gone")) throw new Error("made up: no such file");
  return { sha256: String(asked.length).repeat(64), size: 9, pages: [[595, 842]] };
};
setPlatform({ ...was, pdf: { ...was.pdf, hold } as never });
afterAll(() => setPlatform(was));
beforeEach(() => void (asked.length = 0));

describe("the files Meno is started with", () => {
  it("have their first PDF read at once, and once: asked for, it is that reading; asked for again, it is read as it is then", async () => {
    holdFirstAhead(["/w/a.meno", "/w/one.pdf", "/w/two.PDF"]);
    expect(asked).toEqual(["/w/one.pdf"]);
    expect((await holdPdfPath("/w/one.pdf")).sha256).toBe("1".repeat(64));
    expect(asked).toHaveLength(1);
    expect((await holdPdfPath("/w/two.PDF")).sha256).toBe("2".repeat(64));
    expect((await holdPdfPath("/w/one.pdf")).sha256).toBe("3".repeat(64));
  });

  it("with one that cannot be read, say so where it is asked for; with no PDF, nothing is read", async () => {
    holdFirstAhead(["/w/gone.pdf"]);
    await new Promise((done) => setTimeout(done, 0));
    await expect(holdPdfPath("/w/gone.pdf")).rejects.toThrow("no such file");
    holdFirstAhead(["/w/notes.md"]);
    holdFirstAhead([]);
    expect(asked).toEqual(["/w/gone.pdf"]);
  });
});
