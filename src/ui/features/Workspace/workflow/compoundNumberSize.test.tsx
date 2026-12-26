import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { lettersTall, pageTextFrom, type PageText } from "../../../../lib/pdf/text";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { regionText } from "../utils/compoundSet";
import { compoundSetAdded, compoundsFilled } from "../utils/compoundSetPage";
import { captionSize } from "../utils/lensPicture";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import CompoundSetTableBody from "./CompoundSetTableBody";
import { findSet } from "./flow";

// How large a number's picture stands in the table of a PDF's compounds: its
// letters as tall as the table's, whatever size the PDF prints them at.

type Letters = [string, number, number, number, number];
const page = (...letters: Letters[]): PageText => pageTextFrom(letters.map((l) => l[0]).join(""), letters.map(([, a, b, c, d]) => [a, b, c, d] as const));

/** Each page's letters: page 1 a "1" of 27 points, page 2 a "2" of 9 points on the first of two lines, page 3 on its way, the rest none to be had. */
const PAGES: Record<number, PageText | null> = {
  0: page(["1", 100, 100, 115, 127]),
  1: page(["2", 100, 100, 105, 109], ["a", 100, 112, 104, 121], ["b", 104, 112, 108, 121], ["X", 300, 300, 330, 340]),
  2: null,
};
vi.mock("../../../../lib/pdf/text", async (real) => ({ ...(await real<typeof import("../../../../lib/pdf/text")>()), textHad: (_sha: string, n: number) => PAGES[n] }));
afterEach(() => vi.unstubAllGlobals());

describe("how large a number of a PDF's compounds is shown", () => {
  it("shows a large print and a small one with letters as tall, a caption of two lines with both of them", () => {
    vi.stubGlobal("window", { devicePixelRatio: 1 });
    const sha = "d".repeat(64);
    const row = (n: number, box: [number, number, number, number]) => ({ key: `${n}`, model: drawnFromSmiles("C".repeat(n + 1)), sources: [{ at: regionText(sha, n, [10, 20, 60, 70]), caption: regionText(sha, n, box), label: `${n + 1}` }] });
    const doc = createWorkspaceDocument();
    const id = doc.getState().nextWorkflowId ?? 1;
    doc.edit("compounds as a set", (d) => compoundsFilled(compoundSetAdded(d, { x: 0, y: 0 }, { name: "schemes.pdf", sha256: sha }), id, [row(0, [100, 100, 115, 127]), row(1, [100, 100, 108, 121]), row(2, [100, 100, 115, 127])]));
    connectStoreToDocument(storeOf(doc), doc);
    const Table = () => CompoundSetTableBody({ set: findSet(doc.getState(), id)! });
    const html = renderToString(
      <EditorProvider tabId="t" document={doc}>
        <Table />
      </EditorProvider>,
    );
    const shown = [...html.matchAll(/Its number in the PDF[^>]*?style="width:(\d+)px;height:(\d+)px"/g)].map((m) => [+m[1], +m[2]]);
    // (27 points of a letter and 9 points of one: both 13 px. The third, whose letters are on their way, has nothing yet)
    expect(shown).toEqual([
      [7, 13],
      [12, 30],
    ]);
  });

  it("measures the letters in the place alone, most of them where they differ, and those set up the page by their width", () => {
    const t = page(["4", 0, 0, 6, 11], ["a", 6, 0, 12, 11], ["2", 12, 6, 15, 12], ["9", 50, 0, 70, 40]);
    expect(lettersTall(t, [0, 0, 16, 12])).toBe(11);
    expect(lettersTall(page(["4", 0, 0, 11, 6], ["a", 0, 6, 11, 12]), [0, 0, 11, 12])).toBe(11);
    expect(lettersTall(t, [200, 200, 210, 210])).toBeNull();
  });

  it("is as printed, up to one and a half times, where the letters are not known, and never past its place in the row", () => {
    expect(captionSize([0, 0, 10, 12], null)).toEqual({ width: 15, height: 18 });
    expect(captionSize([0, 0, 20, 80], null)).toEqual({ width: 10, height: 40 });
    expect(captionSize([0, 0, 176, 13], 13)).toEqual({ width: 88, height: 7 });
  });
});
