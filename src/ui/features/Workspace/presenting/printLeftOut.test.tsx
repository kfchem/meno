/** What *Print…* on a print frame's menu says it was made without: the pictures whose image cannot be had, with the PDFs that may not be printed (./usePrintFrame). */
import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { leftOutOfPrint, usePrintFrame } from "./usePrintFrame";
import type { PictureItem } from "../store/types";

const printed = vi.hoisted(() => ({ svgs: [] as string[] }));
vi.mock("../../../../lib/pdf/print", async (actual) => ({ ...(await actual<typeof import("../../../../lib/pdf/print")>()), showPageToPrinter: async (svg: string) => void printed.svgs.push(svg) }));
vi.mock("../../../fonts/embeddableFaces", () => ({ embeddableFacesReady: async () => {} }));

describe("a print with a picture whose image cannot be had", () => {
  it("is made, and says so", async () => {
    const doc = createWorkspaceDocument();
    const picture = (id: number, media: PictureItem["media"]): PictureItem => ({ id, name: "p", sha256: "0".repeat(64), media, px: [4, 2], x: 0, y: 0, w: 8, h: 4 });
    doc.edit("pictures", (d) => ({ ...d, pictures: [picture(700, "image/png")] }));
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    store.getState().addSlide({ x: 0, y: 0, w: 32, h: 18, paper: { size: "a4" } });
    const said: string[] = [];
    let print: ((id: number) => Promise<void>) | undefined;
    function Probe() {
      print = usePrintFrame(store, (words) => said.push(words));
      return null;
    }
    renderToString(<Probe />);
    await print!(store.getState().slides[0].id);
    expect(said).toEqual(["A picture was left out of the print: it could not be read."]);
    expect(printed.svgs).toHaveLength(1);
  });

  it("names each kind once, after the PDFs that may not be printed", () => {
    expect(leftOutOfPrint({ refused: [], missing: [] })).toBeNull();
    expect(leftOutOfPrint({ refused: [], missing: ["a picture", "2 films"] })).toBe("A picture and 2 films were left out of the print: they could not be read.");
    expect(leftOutOfPrint({ refused: ["a.pdf"], missing: ["2 pictures"] })).toMatch(/^a\.pdf was left out of the print: .*\. 2 pictures were left out of the print: they could not be read\.$/);
  });
});
