/** What *Print…* on a print frame's menu says it was made without: the pictures whose image cannot be had, with the PDFs that may not be printed (./usePrintFrame). */
import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { holdPicture } from "../../../../lib/picture/held";
import { useNotices } from "../../../notices";
import { leftOutOfPrint, usePrintFrame } from "./usePrintFrame";
import type { PictureItem } from "../store/types";

const printed = vi.hoisted(() => ({ svgs: [] as string[] }));
vi.mock("../../../../lib/pdf/print", async (actual) => ({ ...(await actual<typeof import("../../../../lib/pdf/print")>()), showPageToPrinter: async (svg: string) => void printed.svgs.push(svg) }));
vi.mock("../../../fonts/embeddableFaces", () => ({ embeddableFacesReady: async () => {} }));

describe("a print with a picture whose image cannot be had", () => {
  it.each(["held nowhere", "damaged"])("is made without it, and says so as an SVG does: %s", async (how) => {
    // (a PNG 4 pixels by 2, of no pixels: no image is made of it)
    const bytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 2, 8, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0]);
    vi.stubGlobal("createImageBitmap", async () => { throw new Error("no image"); });
    printed.svgs.length = 0;
    useNotices.setState({ notices: [] });
    const sha256 = how === "damaged" ? (await holdPicture(bytes))!.sha256 : "0".repeat(64);
    const doc = createWorkspaceDocument();
    const picture = (id: number, media: PictureItem["media"]): PictureItem => ({ id, name: "p", sha256, media, px: [4, 2], x: 0, y: 0, w: 8, h: 4 });
    doc.edit("pictures", (d) => ({ ...d, pictures: [picture(700, "image/png")] }));
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    store.getState().addSlide({ x: 0, y: 0, w: 32, h: 18, paper: { size: "a4" } });
    const said: string[] = [];
    let print: ((id: number) => Promise<void>) | undefined;
    function Probe() {
      print = usePrintFrame(store, "tab 1", (words) => said.push(words));
      return null;
    }
    renderToString(<Probe />);
    await print!(store.getState().slides[0].id);
    vi.unstubAllGlobals();
    expect(said).toEqual([]);
    expect(useNotices.getState().notices.map((n) => [n.title, n.text, n.stays, n.of])).toEqual([["Not in the print", "A picture could not be read.", true, "tab 1"]]);
    // (a frame of the same number in another workspace says its own beside it)
    expect(useNotices.getState().notices[0].id).toContain("tab 1");
    expect(printed.svgs).toHaveLength(1);
    expect(printed.svgs[0]).not.toContain("<image");
  });

  it("names each kind once, after the PDFs that may not be printed", () => {
    expect(leftOutOfPrint({ refused: [], missing: [] })).toBeNull();
    expect(leftOutOfPrint({ refused: [], missing: ["a picture", "2 films"] })).toBe("A picture and 2 films could not be read.");
    expect(leftOutOfPrint({ refused: ["a.pdf"], missing: ["2 pictures"] })).toBe("a.pdf: its author does not allow printing. 2 pictures could not be read.");
  });
});
