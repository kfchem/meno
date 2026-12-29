import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Layout, LayoutOptions, TextItem } from "../../../../lib/chem/layout2d";

/* What a picture's words are set in is read before it is drawn, and it is laid out again only where one had not been. */
const fonts = vi.hoisted(() => ({ asked: [] as string[], unread: new Set<string>(), missing: new Set<string>(), version: 0, state: {} as Record<string, string> }));
vi.mock("../../../fonts/typefaceFiles", async (actual) => {
  const read = async (name: string) => {
    fonts.asked.push(name);
    if (fonts.unread.delete(name)) fonts.version++;
    fonts.state[name] = fonts.missing.has(name) ? "missing" : "ready";
  };
  const cutName = (family: string, as: { bold?: boolean; italic?: boolean }) => `${family}|${as.bold ? "bold" : ""}${as.italic ? "italic" : ""}`;
  return {
    FALLBACK_TYPEFACE: "Fallback",
    needsFallback: (texts: string[]) => texts.some((t) => /[^\x20-\x7e]/.test(t)),
    typefaceRead: read,
    cutRead: (family: string, as: object) => read(cutName(family, as)),
    cutsIn: (await actual<typeof import("../../../fonts/typefaceFiles")>()).cutsIn,
    labelFonts: { getState: () => ({ version: fonts.version, state: fonts.state }) },
  };
});
const { withLetters } = await import("./withLetters");

const text = (of: Partial<TextItem>) => ({ text: "", ...of }) as TextItem;
const page = (over: Partial<Layout>, opts: Partial<LayoutOptions> = {}) => {
  let laid = 0;
  const lay = () => ({ laid: ++laid, layout: { texts: [], ...over } as unknown as Layout, opts: { fontFamily: "Own", ownCuts: true, ...opts } as LayoutOptions });
  return withLetters(lay);
};
beforeEach(() => Object.assign(fonts, { asked: [], unread: new Set(), missing: new Set(), version: 0, state: {} }));

describe("a picture's letters, read before it is drawn", () => {
  it("lays it out once where every typeface has been read, and once more where one had not", async () => {
    const texts = [text({ text: "NH2" })];
    expect((await page({ texts })).laid).toBe(1);
    fonts.unread.add("Own");
    expect((await page({ texts })).laid).toBe(2);
  });

  it("asks for the labels' typeface, the words' own, a run's, and their bold and italic; the Japanese one where a letter may need it", async () => {
    await page({
      texts: [text({ text: "NH2" }), text({ text: "ab", family: "Words", runs: [{ text: "a", bold: true }, { text: "b", family: "Run" }] }), text({ text: "c", runs: [{ text: "c", italic: true }] })],
    });
    expect([...new Set(fonts.asked)].sort()).toEqual(["Own", "Own|italic", "Run", "Words", "Words|bold"]);
    fonts.asked = [];
    await page({ solidsTexts: [text({ text: "\u6C34" })] } as Partial<Layout>);
    expect([...new Set(fonts.asked)].sort()).toEqual(["Fallback", "Own"]);
  });

  it("asks for the default typeface where one cannot be had, and for none where there is nothing written", async () => {
    fonts.missing.add("Own");
    await page({ texts: [text({ text: "N" })] });
    expect(fonts.asked).toEqual(["Own", "IBM Plex Sans"]);
    fonts.asked = [];
    await page({});
    expect(fonts.asked).toEqual([]);
  });
});
