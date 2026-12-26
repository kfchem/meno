import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { unzlibSync } from "fflate";
import { parse } from "opentype.js/dist/opentype.mjs";
import { addFallbackGlyphs, readGlyphs, registerGlyphs, type ReadFont } from "../../../../lib/chem/labelFonts";
import type { Layout } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import type { PagesDeps } from "../../../../lib/pdf/drawnPages";
import { readTable } from "../../../../lib/table";
import { createWorkspaceDocument } from "../document";
import { drawingSvg, seenDrawingSvg } from "../fileActions";
import { pointOfStyle } from "../restyle";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { PictureItem } from "../store/types";
import { addTableSet } from "../workflow/model";
import { frameOfPaper } from "./printFrames";
import type { PageDeps } from "./printPage";
import { notDrawnOn } from "./notDrawn";
import { leftOutSaid, pageDpi, pageSize, slideDrawing, slidesPdf, suggestedPdfPath } from "./slidesPdf";

/** Two slides' sizes, in the page's units: 16 to 9, and 4 to 3. */
const WIDE = { w: 32, h: 18 };
const STANDARD = { w: 24, h: 18 };

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, state: () => store.getState() };
}

const fileOf = (name: string) => {
  const b = readFileSync(new URL(`../../../../assets/fonts/${name}`, import.meta.url));
  return { bytes: new Uint8Array(b), read: async () => parse(new Uint8Array(b).buffer, { lowMemory: true }) as unknown as ReadFont };
};
const PLEX = fileOf("IBMPlexSans-Regular.ttf");
beforeAll(async () => {
  registerGlyphs("IBM Plex Sans", readGlyphs(await PLEX.read()));
  addFallbackGlyphs(readGlyphs(await fileOf("IBMPlexSansJP-Regular.ttf").read()));
});

/** What the PDF is made with here: the drawing as Export draws it, the letters Meno's own, a picture one red pixel. */
function deps(st: () => ReturnType<ReturnType<typeof editor>["state"]>, seen: string[] = []): PageDeps & PagesDeps {
  return {
    drawing: async (part, dpi) => (seen.push(`drawn at ${dpi}`), [{ level: 0, svg: drawingSvg({ ...part, molecules3d: undefined }, st(), styleOf(st().docStyle)) }]),
    allowed: async (sha) => (sha.startsWith("n") ? "no" : "full"),
    pdfPage: async () => new Uint8Array(1),
    picture: async (p) => ({ bytes: new Uint8Array([p.id]), media: p.media }),
    hold: (bytes) => `held:${bytes[0]}`,
    font: async (family) => (family === "IBM Plex Sans" ? PLEX : null),
    image: async (href) => (seen.push(href), { width: 1, height: 1, rgba: new Uint8Array([255, 0, 0, 255]) }),
    bold: 0.035,
    slant: 0.2,
  };
}

/** Each page's size in points, and what it draws; and the words found on all of them, page by page. */
function read(bytes: Uint8Array) {
  const s = new TextDecoder("latin1").decode(bytes);
  const at = (id: number) => s.indexOf(`\n${id} 0 obj\n`) + 1;
  const stream = (id: number) => {
    const m = /\/Length (\d+) >>\nstream\n/.exec(s.slice(at(id)))!;
    const from = at(id) + m.index + m[0].length;
    return new TextDecoder().decode(unzlibSync(bytes.slice(from, from + Number(m[1]))));
  };
  const bodyOf = (id: number) => s.slice(at(id), s.indexOf("\n", s.indexOf(" obj\n", at(id)) + 5));
  const kids = [.../\/Kids \[([^\]]*)\]/.exec(s)![1].matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1]));
  return kids.map((id) => {
    const body = bodyOf(id);
    const ops = stream(Number(/\/Contents (\d+)/.exec(body)![1]));
    const maps = new Map([...body.matchAll(/\/(F\d+) (\d+) 0 R/g)].map(([, name, font]) => {
      const back = stream(Number(/\/ToUnicode (\d+)/.exec(bodyOf(Number(font)))![1]));
      return [name, new Map([...back.slice(back.indexOf("beginbfchar")).matchAll(/^<(\w+)> <(\w+)>$/gm)].map((m) => [m[1], String.fromCharCode(parseInt(m[2], 16))] as const))] as const;
    }));
    let font = "";
    let words = "";
    for (const line of ops.split("\n")) {
      font = /^\/(F\d+) /.exec(line)?.[1] ?? font;
      if (line.endsWith(" TJ")) for (const [, c] of line.matchAll(/<(\w+)>/g)) words += maps.get(font)!.get(c);
    }
    return { size: /MediaBox \[0 0 (\S+) (\S+)\]/.exec(body)!.slice(1).map(Number), ops, words };
  });
}

// (the molecules in 3D drawn as the canvas draws them - a test has no WebGL: an image of them where they are)
vi.mock("../render3d", async (real) => {
  const { solidsBounds } = await import("../../../../lib/chem/layout2d");
  return {
    ...(await real<typeof import("../render3d")>()),
    solidsDrawnInSteps: async (_ms: unknown, layout: Layout) => ({ canvas: null, bounds: solidsBounds(layout.solids ?? []), pxPerWorld: 1 }),
    solidsImageOn: async (drawn: { bounds: NonNullable<Layout["solidsImage"]>["bounds"] }, layout: Layout) => void (layout.solidsImage = { href: "data:image/png;base64,AAAA", bounds: drawn.bounds }),
  };
});

describe("the slides as a PDF", () => {
  it("are a page each, in the talk's order, all 960 points wide and in each one's own proportions - print frames none - with the words on each found on its page alone", async () => {
    const { state, doc } = editor();
    const point = pointOfStyle(undefined);
    const a = state().addSlide({ x: 0, y: 0, ...WIDE })!;
    const b = state().addSlide({ x: 100, y: 0, ...STANDARD })!;
    const c = state().addSlide({ x: 200, y: 0, ...WIDE })!;
    doc.edit("frame", (d) => ({ ...d, slides: [...d.slides!, { ...frameOfPaper({ size: "a4" }, { x: 300, y: 0 }, point), id: 99 }] }));
    doc.edit("words", (d) => ({ ...d, captions: [["first", 0], ["second", 100], ["third", 200]].map(([text, x], i) => ({ id: 900 + i, text: text as string, x: x as number, y: 0 })) }));
    state().orderSlide(c, 0);
    expect(state().slides.filter((s) => !s.paper).map((s) => s.id)).toEqual([c, a, b]);
    const { bytes, said } = await slidesPdf(state(), styleOf(state().docStyle), deps(state), "/talks/My talk.pdf");
    const pages = read(bytes);
    expect(pages.map((p) => p.words)).toEqual(["third", "first", "second"]);
    expect(pages.map((p) => p.size)).toEqual([[960, 540], [960, 540], [960, 720]]);
    expect(said).toBeNull();
    // (named as its file is)
    expect(new TextDecoder("latin1").decode(bytes)).toContain("/Title <FEFF004D0079002000740061006C006B>");
  });

  it("hold all that lies on a slide whatever its steps do, nothing of the steps, and nothing of the slide's own edge or number", async () => {
    const { state, doc } = editor();
    state().addBondedPair({ x: -4, y: 0 }, { x: -2, y: 0 });
    state().addBondedPair({ x: 2, y: 0 }, { x: 4, y: 0 });
    state().addSlide({ x: 0, y: 0, ...WIDE });
    const plain = (await slidesPdf(state(), styleOf(state().docStyle), deps(state), "a.pdf")).bytes;
    const [one, two] = state().model.bonds.map((x) => ({ structure: x.a }));
    doc.edit("steps", (d) => ({ ...d, slides: d.slides!.map((s) => ({ ...s, steps: [{ id: 1, motion: "in" as const, things: [one], start: "click" as const, seconds: 1 }, { id: 2, motion: "out" as const, things: [two], start: "click" as const, seconds: 1 }] })) }));
    expect((await slidesPdf(state(), styleOf(state().docStyle), deps(state), "a.pdf")).bytes).toEqual(plain);
    // (nor of its notes)
    state().noteSlide(state().slides[0].id, "Said, not shown");
    expect((await slidesPdf(state(), styleOf(state().docStyle), deps(state), "a.pdf")).bytes).toEqual(plain);
    const [page] = read(plain);
    expect(page.ops.match(/ l\nS$/gm)).toHaveLength(2);
    expect(page.words).toBe("");
  });

  it("are the same page however large the slide lies on the page: all of it, as large as the page takes it, neither squeezed nor cut", async () => {
    // (its page's size, and how the slide lies on it: its scale across and down, and where its middle is)
    const pageOf = async (w: number, h: number) => {
      const { state } = editor();
      state().addSlide({ x: 0, y: 0, w, h });
      state().addBondedPair({ x: -w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 });
      const [page] = read((await slidesPdf(state(), styleOf(state().docStyle), deps(state), "a.pdf")).bytes);
      return [page.size, page.ops.match(/^\S+ 0 0 \S+ 480 \S+ cm$/m)![0].split(" ").slice(0, 6).map(Number)];
    };
    expect(await pageOf(32, 40)).toEqual([[960, 1200], [30, 0, 0, 30, 480, 600]]);
    expect(await pageOf(96, 120)).toEqual([[960, 1200], [10, 0, 0, 10, 480, 600]]);
    expect(await pageOf(8, 2)).toEqual([[960, 240], [120, 0, 0, 120, 480, 120]]);
  });

  it("have molecules in 3D drawn at a print frame's 300 dots an inch of the PDF's page: 4000 pixels across it, however large the slide", async () => {
    const { state } = editor();
    const seen: string[] = [];
    const point = pointOfStyle(state().docStyle);
    // (a slide 47 mm wide, round one molecule; and one a metre wide)
    const [small, large] = [133.2 * point, 2834.6 * point];
    state().addSlide({ x: 0, y: 0, w: small, h: (small * 9) / 16 });
    state().addSlide({ x: large, y: 0, w: large, h: (large * 9) / 16 });
    for (const x of [-4, large]) state().addBondedPair({ x, y: 0 }, { x: x + 2, y: 0 });
    await slidesPdf(state(), styleOf(state().docStyle), deps(state, seen), "a.pdf");
    const [a, b] = seen.map((s) => Number(s.slice("drawn at ".length)));
    for (const [dpi, wide] of [[a, 133.2], [b, 2834.6]]) {
      expect((dpi * wide) / 72).toBeGreaterThanOrEqual(4000);
      expect((dpi * wide) / 72).toBeLessThan(4040);
    }
    expect([240, 480, 960, 1920].map(pageDpi)).toEqual([1200, 600, 300, 150]);
  });

  it("have a picture on two slides in the file once", async () => {
    const { state } = editor();
    const seen: string[] = [];
    state().addSlide({ x: 0, y: 0, ...WIDE });
    state().addSlide({ x: 100, y: 0, ...WIDE });
    state().addBondedPair({ x: -4, y: 0 }, { x: -2, y: 0 });
    const picture = (id: number, x: number): PictureItem => ({ id, name: "p", sha256: "a".repeat(64), media: "image/png", px: [1, 1], x, y: 0, w: 4, h: 4 });
    const st = { ...state(), pictures: [picture(7, 0), picture(7, 100)] };
    const { bytes } = await slidesPdf(st, styleOf(state().docStyle), deps(() => st, seen), "a.pdf");
    expect(seen.filter((s) => s.startsWith("held"))).toEqual(["held:7"]);
    expect(new TextDecoder("latin1").decode(bytes).match(/\/Subtype \/Image/g)).toHaveLength(1);
  });

  it("say nothing of a molecule's own file over it, as a picture Export makes does", async () => {
    const { state } = editor();
    // (formaldehyde's heavy atoms, as an X-ray entry would give them)
    const bare = { atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.2, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 }, bondOrders: "unknown" as const };
    const part = { atoms: [], bonds: [], molecules3d: [bare] };
    const style = styleOf(state().docStyle);
    const exported = await seenDrawingSvg(part, state(), style);
    expect(exported).toContain(">Bond orders unknown</text>");
    const drawn = (await slideDrawing(state(), style)(part, 300)).map((d) => d.svg).join();
    expect(drawn).toContain("<image ");
    expect(drawn).not.toContain("<text");
  });

  it("say what lies on them that is not drawn, by its slide, and what may not be printed or carried", () => {
    const { state, doc } = editor();
    state().addSlide({ x: 0, y: 0, ...WIDE });
    state().addSlide({ x: 100, y: 0, ...WIDE });
    doc.edit("text", (d) => ({ ...d, texts: [{ id: 5, name: "a.md", text: "words", at: { x: 95, y: 5 } }] as never }));
    expect(state().slides.map((s) => notDrawnOn(state(), s))).toEqual([[], ["a text"]]);
    expect(leftOutSaid({ notDrawn: [[], ["a text", "a conversation"], ["a text"]], refused: [], notCarried: [] })).toBe("Left out of the PDF: a text on slide 2, a conversation on slide 2, a text on slide 3.");
    expect(leftOutSaid({ notDrawn: [[]], refused: ["paper.pdf"], notCarried: ["Kept Sans"] })).toBe("Left out of the PDF, as its author does not allow printing: paper.pdf. Kept Sans may not be put in a file: the words are in IBM Plex Sans.");
    expect(leftOutSaid({ notDrawn: [[], []], refused: [], notCarried: [] })).toBeNull();
  });

  it("say a table on one of them, or a picture that cannot be had, that is not on its page", async () => {
    const { state, doc } = editor();
    state().addSlide({ x: 0, y: 0, ...WIDE });
    state().addSlide({ x: 100, y: 0, ...WIDE });
    doc.edit("table", (d) => addTableSet(d, { x: 95, y: 5 }, readTable("name,shift\na,7.26\nb,2.05\n")));
    const made = async (more: Partial<PageDeps> = {}) => (await slidesPdf(state(), styleOf(state().docStyle), { ...deps(state), ...more }, "a.pdf")).said;
    expect(await made()).toBe("Left out of the PDF: a table on slide 2.");
    doc.edit("film", (d) => ({ ...d, pictures: [{ id: 7, name: "f", sha256: "a".repeat(64), media: "video/mp4", px: [1, 1], x: 0, y: 0, w: 4, h: 4 }] }) as never);
    expect(await made({ picture: async () => null })).toBe("Left out of the PDF: a film on slide 1, a table on slide 2.");
  });

  it("are suggested beside the workspace under its name, never over a PDF it was opened from", () => {
    const { state } = editor();
    const at = (o: object, taken?: (p: string) => boolean) => suggestedPdfPath({ ...state(), ...o }, taken);
    expect(at({})).toBe("slides.pdf");
    expect(at({ savedPath: "/a/talk.meno" })).toBe("/a/talk.pdf");
    expect(at({ openedName: "/a/scheme.cdxml" })).toBe("/a/scheme.pdf");
    expect(at({ openedName: "/a/paper.pdf" }, (p) => p === "/a/paper-2.pdf")).toBe("/a/paper-3.pdf");
  });

  it("make pages alike of slides alike, however far a drag left them apart in the last figures", () => {
    const point = pointOfStyle(undefined);
    expect(pageSize({ w: 32.0000001, h: 18 }, point)).toEqual(pageSize(WIDE, point));
  });
});
