/** What the presenter is shown of a talk's slides (docs/PRESENTING.md, *The presenter's view*; ./talkPictures): what the audience sees with the talk where it is, and what the next click brings. */
import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { addFallbackGlyphs, readGlyphs, registerGlyphs, type ReadFont } from "../../../../lib/chem/labelFonts";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn, EditorState, SlideStep, Thing } from "../store/types";
import { talkWithPage, type PageOf } from "./talkPictures.fixture";
import type { PageDeps } from "./printPage";
import { drawnAlike, nextOf, pageWithout, sceneAt, scenePicture, stepsDone } from "./talkPictures";
import "../../../../testing/slidesThere";

beforeAll(() => {
  const font = (name: string) => readGlyphs(parse(new Uint8Array(readFileSync(new URL(`../../../../assets/fonts/${name}`, import.meta.url))).buffer, { lowMemory: true }) as unknown as ReadFont);
  registerGlyphs("IBM Plex Sans", font("IBMPlexSans-Regular.ttf"));
  addFallbackGlyphs(font("IBMPlexSansJP-Regular.ttf"));
});

const words = (id: number): Thing => ({ thing: "caption", id });

/** The page of the talks here, `steps` those of each of its slides. */
function talk(...steps: Partial<SlideStep>[][]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("page", (d) => ({ ...d, ...(talkWithPage(steps) as PageOf<typeof d>) }));
  return { doc, s: () => store.getState() };
}

/** What a picture is made with here: the drawing as Export draws it, what it is given kept in `parts`. */
const deps = (st: EditorState, parts: Drawn[] = []): PageDeps => ({
  drawing: async (part) => (parts.push(part), [{ level: 0, svg: drawingSvg({ ...part, molecules3d: undefined }, st, styleOf(st.docStyle)) }]),
  allowed: async () => "full",
  pdfPage: async () => new Uint8Array(1),
  picture: async (p) => ({ bytes: new Uint8Array([p.id]), media: p.media }),
  hold: (bytes) => `held:${bytes[0]}`,
});

/** The words on a picture of the slide with the talk at `p`, in their order on the page. */
async function said(st: EditorState, p: NonNullable<EditorState["presenting"]>): Promise<string[]> {
  const parts: Drawn[] = [];
  await scenePicture(st, sceneAt(st, p)!, styleOf(st.docStyle), deps(st, parts));
  return parts.flatMap((x) => (x.captions ?? []).map((c) => c.text)).sort();
}

describe("the picture of a slide with the talk there", () => {
  it("holds what the steps done have brought, not what is to come, and not what was taken away", async () => {
    const e = talk([{ things: [words(1)] }, { things: [words(2)] }, { things: [words(1)], motion: "out" }]);
    // (three on the slide: "always" in no step)
    expect(await said(e.s(), { at: 0 })).toEqual(["always"]);
    expect(await said(e.s(), { at: 0, done: { 1: 1 } })).toEqual(["always", "one"]);
    expect(await said(e.s(), { at: 0, done: { 1: 2 } })).toEqual(["always", "one", "two"]);
    expect(await said(e.s(), { at: 0, done: { 1: 3 } })).toEqual(["always", "two"]);
  });

  it("leaves out a structure whole, with its bonds and the arrows on its atoms, and every other kind of thing a step names", () => {
    const e = talk([{ things: [{ structure: 1 }] }]);
    const st = e.s();
    const bare = pageWithout(st, ["structure:1", "plus:1", "arrow:1", "picture:1"]);
    expect(bare.model.atoms.map((a) => a.id)).toEqual([3, 4]);
    expect(bare.model.bonds.map((b) => [b.a, b.b])).toEqual([[3, 4]]);
    expect(st.relations).toHaveLength(1);
    expect([bare.relations, bare.pluses, bare.arrows, bare.pictures]).toEqual([[], [], [], []]);
    expect(bare.captions).toHaveLength(st.captions.length);
    // (the page itself as it was)
    expect(st.model.atoms).toHaveLength(4);
    expect(pageWithout(st, [])).toBe(st);
  });

  it("is as large as there is room for, its images by the names they are held under", async () => {
    const e = talk([]);
    const st = e.s();
    const { svg, lacks } = await scenePicture(st, sceneAt(st, { at: 0 })!, styleOf(st.docStyle), deps(st));
    expect(svg).toMatch(/^<svg xmlns="[^"]*" class="meno-paper" width="100%" height="100%" viewBox="-16 -9 32 18"/);
    expect(svg).toContain('href="held:1"');
    expect(lacks).toEqual([]);
  });

  it("says what lies on the slide that it does not show", async () => {
    const e = talk([]);
    e.doc.edit("text", (d) => ({ ...d, texts: [{ id: 1, name: "a.txt", text: "words\n", at: { x: 0, y: 0 } }] as never }));
    const st = e.s();
    expect((await scenePicture(st, sceneAt(st, { at: 0 })!, styleOf(st.docStyle), deps(st))).lacks).toEqual(["a text"]);
  });
});

describe("what comes next", () => {
  it("is what the next click brings: the next step with all that comes with it, or the next slide as it comes, and nothing at the end", async () => {
    const e = talk([{ things: [words(1)] }, { things: [words(2)], start: "with" }], [{ things: [words(4)], start: "come" }]);
    const st = e.s();
    const first = nextOf(st, { at: 0 })!;
    expect(first.at).toBe(0);
    expect(await said(st, first)).toEqual(["always", "one", "two"]);
    // (the next slide: what comes by itself there with it)
    const second = nextOf(st, first)!;
    expect(second.at).toBe(1);
    expect(await said(st, second)).toEqual(["there"]);
    expect(nextOf(st, second)).toBeNull();
  });

  it("is the same picture by its key for as long as the same things are away, and another where they are not", () => {
    const e = talk([{ things: [words(1)] }], []);
    const st = e.s();
    const [a, b, c] = [{ at: 0 }, { at: 0, done: { 1: 1 } }, { at: 1 }].map((p) => sceneAt(st, p)!.key);
    expect(new Set([a, b, c]).size).toBe(3);
    expect(sceneAt(st, { at: 0, done: { 1: 0 } })!.key).toBe(a);
    // (what comes by itself is taken as come: seen so in a moment)
    const by = talk([{ things: [words(1)], start: "come" }]);
    expect(sceneAt(by.s(), { at: 0 })!.away).toEqual([]);
  });

  it("counts a slide's clicks", () => {
    const e = talk([{ things: [words(1)] }, { things: [words(2)], start: "with" }, { things: [words(1)], motion: "out" }], []);
    expect(stepsDone(e.s(), { at: 0 })).toEqual([0, 2]);
    expect(stepsDone(e.s(), { at: 0, done: { 1: 1 } })).toEqual([1, 2]);
    expect(stepsDone(e.s(), { at: 1 })).toEqual([0, 0]);
    const by = talk([{ things: [words(1)], start: "come" }]);
    expect(stepsDone(by.s(), { at: 0 })).toEqual([0, 0]);
  });
});

describe("pictures made of the page", () => {
  it("are right until something they draw is other than it was: a molecule turned, words moved - not the talk gone on", () => {
    const e = talk([{ things: [words(1)] }]);
    const was = e.s();
    was.present(0);
    was.presentOn();
    expect(drawnAlike(was, e.s())).toBe(true);
    e.s().setTurn3d(1, [0, 0, 1, 0]);
    expect(drawnAlike(was, e.s())).toBe(false);
    const then = e.s();
    e.doc.edit("moved", (d) => ({ ...d, captions: d.captions!.map((c) => ({ ...c, x: c.x + 1 })) }));
    expect(drawnAlike(then, e.s())).toBe(false);
  });
});
