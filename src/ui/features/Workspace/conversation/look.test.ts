import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { drawingLayout } from "../fileActions";
import { seenDrawingSvg } from "../exportMade";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { styleOf } from "../../../../lib/chem/style";
import { registerEmbeddableFace } from "../../../../lib/chem/svgFonts";
import { COLORS } from "../../../theme/colors";
import { addConversation, updateConversation } from "./ops";
import { scriptedModel } from "./scripted";
import { LOOK_AGAIN, runTurn, saidToSend, scopeOf, toolsFor, WITHHELD } from "./turn";
import { callTool, NO_SUCH } from "./tools";
import { inScope, NOT_A_THING } from "./scope";
import { LOOK_SIDE, lookAt, lookDpi, lookSvg } from "./look";
import { answerLine, callSaid, foundRows, pictureSentLine } from "./said";
import { savedSaid } from "./saved";
import type { ModelReply } from "./turn";
import type { Said } from "./types";

/** A PNG's first bytes, as far as its size: what a picture drawn by the page starts with (the page itself is not here to draw one). */
function pngHead(width: number, height: number): Uint8Array {
  const b = new Uint8Array(24);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return b;
}

/** What the page draws an SVG as, here: its size in pixels at the resolution asked, as picture `rasterized` draws it. */
const drawn: Parameters<typeof lookAt>[3] = async (svg, dpi) => {
  const w = Number(/ width="([^"]+)"/.exec(svg)![1]);
  const h = Number(/ height="([^"]+)"/.exec(svg)![1]);
  return { png: pngHead(Math.ceil((w * dpi) / 96), Math.ceil((h * dpi) / 96)) };
};

/**
 * A page with (E)-pent-3-en-2-ol drawn inside a conversation's frame - a
 * wedge at its stereocentre - and benzene far outside it; the conversation
 * may read.
 */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const L = 1.5;
  const zig = (k: number) => ({ x: k * L * Math.cos(Math.PI / 6), y: k % 2 ? L / 2 : 0 });
  doc.edit("draw", (d) => ({
    ...d,
    model: {
      atoms: [
        { id: 1, el: "C", ...zig(0), r: 0.3 },
        { id: 2, el: "C", ...zig(1), r: 0.3 },
        { id: 3, el: "O", x: zig(1).x, y: zig(1).y + L, r: 0.3 },
        { id: 4, el: "C", ...zig(2), r: 0.3 },
        { id: 5, el: "C", ...zig(3), r: 0.3 },
        { id: 6, el: "C", ...zig(4), r: 0.3 },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 10 + k, el: "C", x: 400 + L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3), r: 0.3 })),
      ],
      bonds: [
        { id: 7, a: 2, b: 1, order: 1 as const, stereo: "up" as const },
        { id: 8, a: 2, b: 3, order: 1 as const },
        { id: 9, a: 2, b: 4, order: 1 as const },
        { id: 16, a: 4, b: 5, order: 2 as const },
        { id: 17, a: 5, b: 6, order: 1 as const },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 20 + k, a: 10 + k, b: 10 + ((k + 1) % 6), order: (k % 2 ? 1 : 2) as 1 | 2 })),
      ],
    },
    nextId: 30,
  }));
  doc.edit("conversation", (d) => addConversation(d, { x0: -5, y0: -5, x1: 60, y1: 40 }));
  const c = () => doc.getState().conversations![0];
  return { doc, store, c, scope: () => scopeOf(c()) };
}

describe("look: the picture the person sees", () => {
  it("is the picture Export makes of what lies in the frame, selected - its letters as shapes, as a copied picture's are - and never of what lies outside it", async () => {
    const { store, scope } = page();
    const looked = await lookSvg(store.getState(), scope(), { names: false });
    if ("why" in looked) throw new Error(looked.why);
    expect(looked.shows).toEqual(["structure:1"]);
    // (the person selects the structure in the frame, and exports it as an SVG: Export's own path - fileActions `exportAs`)
    store.setState({ sel: { atoms: new Set([1, 2, 3, 4, 5, 6]), bonds: new Set([7, 8, 9, 16, 17]) } });
    const state = store.getState();
    const exported = await seenDrawingSvg(partTaken(state)!.part, state, styleOf(state.docStyle), "drawn");
    expect(looked.svg).toBe(exported);
    // (the benzene outside the frame: not in it - the page's whole drawing is another picture)
    store.setState({ sel: { atoms: new Set([1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15]), bonds: new Set([7, 8, 9, 16, 17, 20, 21, 22, 23, 24, 25]) } });
    const both = store.getState();
    expect(looked.svg).not.toBe(await seenDrawingSvg(partTaken(both)!.part, both, styleOf(both.docStyle), "drawn"));
  });

  it("stands on white, all of it: read on a black ground too", async () => {
    const { store, scope } = page();
    let drawn = "";
    await lookAt(store.getState(), scope(), { names: false }, async (svg) => ((drawn = svg), null));
    const [x, y, w, h] = /viewBox="([^"]+)"/.exec(drawn)![1].split(" ");
    expect(drawn).toMatch(new RegExp(`^[^<]*(<\\?[^>]*>\\s*)?<svg[^>]*><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>`));
  });

  it("carries no typeface: it is made a bitmap, whose first drawing would not wait for one", async () => {
    registerEmbeddableFace("IBM Plex Sans", {}, new Uint8Array(readFileSync(new URL("../../../../../src-tauri/resources/fonts/IBMPlexSans-Regular.ttf", import.meta.url))));
    const { store, scope } = page();
    store.getState().setDocumentStyle({ preset: "meno", changes: {} });
    const looked = await lookSvg(store.getState(), scope(), { names: false });
    if ("why" in looked) throw new Error(looked.why);
    const state = store.getState();
    expect(await seenDrawingSvg({ ...state.model }, state, styleOf(state.docStyle), true)).toContain("@font-face");
    expect(looked.svg).not.toContain("@font-face");
  });

  it("draws nothing that lies outside the frame, which Export of the same selection takes along: a \"+\" just past its edge, words of a structure's own far off", async () => {
    const { store, doc, scope } = page();
    doc.edit("at the edge", (d) => ({ ...d, model: { atoms: [...d.model.atoms, { id: 50, el: "C", x: -4.6, y: 20, r: 0.3 }, { id: 51, el: "N", x: -3.1, y: 20, r: 0.3 }], bonds: [...d.model.bonds, { id: 52, a: 50, b: 51, order: 3 as const }] }, nextId: 60 }));
    const plus = store.getState().addPlus(-5.3, 20.2);
    store.getState().addCaption("seen elsewhere", 300, 3, undefined, undefined, undefined, undefined, { of: { atom: 2 } });
    expect(inScope(store.getState(), scope()).plus).not.toContain(plus);
    const looked = await lookSvg(store.getState(), scope(), { names: false });
    if ("why" in looked) throw new Error(looked.why);
    expect(looked.shows).toEqual(["structure:50", "structure:1"]);
    // (the person selects what lies in the frame and exports it: the "+" and the words go along)
    store.setState({ sel: { atoms: new Set([1, 2, 3, 4, 5, 6, 50, 51]), bonds: new Set([7, 8, 9, 16, 17, 52]) } });
    const state = store.getState();
    const exported = await seenDrawingSvg(partTaken(state)!.part, state, styleOf(state.docStyle), true);
    const paths = (svg: string) => svg.split("<path").length - 1;
    expect(textsOf(exported)).toContain("seen elsewhere");
    expect(textsOf(looked.svg)).not.toContain("seen elsewhere");
    expect(paths(exported) - paths(looked.svg)).toBe(1);
  });

  it("draws each atom's name beside it as the number read gives it, near its own atom, in Meno's colour - and no name without being asked", async () => {
    const { store, doc, scope } = page();
    const read = callTool(doc.getState(), scope(), { tool: "read", args: { id: "structure:1" } });
    if (!read.ok) throw new Error(read.why);
    const refs = (read.value as { atoms: { ref: string }[] }).atoms.map((a) => a.ref);
    expect(refs).toEqual(["atom:1", "atom:2", "atom:3", "atom:4", "atom:5", "atom:6"]);
    const named = await lookSvg(store.getState(), scope(), { names: true });
    const plain = await lookSvg(store.getState(), scope(), { names: false });
    if ("why" in named || "why" in plain) throw new Error("no picture");
    // (each name a text of its own, in Meno's colour: exactly read's atoms, by their numbers)
    const names = [...named.svg.matchAll(new RegExp(`<text[^>]*fill="${COLORS.base}"[^>]*>([^<]*)</text>`, "g"))].map((m) => m[1]);
    expect(names.sort()).toEqual(refs.map((r) => r.slice("atom:".length)).sort());
    expect(plain.svg).not.toContain(COLORS.base);
    // (each beside its own atom: nearer it than a bond's length, as the layout sets it)
    const state = store.getState();
    const part = partTaken({ ...state, sel: { atoms: new Set([1, 2, 3, 4, 5, 6]), bonds: new Set([7, 8, 9, 16, 17]) } })!.part;
    const { layout } = drawingLayout(part, { ...state, names: true }, styleOf(state.docStyle));
    // (the layout's places are the drawing's own: its atoms where they are drawn)
    const at = new Map(part.atoms.map((a) => [String(a.id), a]));
    const bond = 1.5;
    const items = layout.texts.filter((t) => t.color === COLORS.base);
    expect(items).toHaveLength(6);
    for (const t of items) {
      const a = at.get(t.text)!;
      expect(Math.hypot(t.x - a.x, t.y - a.y)).toBeLessThan(bond);
    }
  });

  it("says what it shows and what in the frame it does not draw, and gives the picture at the picture setting's resolution, no side past its most", async () => {
    const { store, doc, scope } = page();
    doc.edit("a text", (d) => ({ ...d, texts: [...(d.texts ?? []), { id: 40, text: "A note", at: { x: 20, y: 20 } }] as never }));
    const seen = await lookAt(store.getState(), scope(), { names: true }, drawn);
    if (!seen.ok) throw new Error(seen.why);
    expect(seen.things).toEqual(["structure:1"]);
    expect(seen.answer.shows).toEqual(["structure:1"]);
    expect(seen.answer.notShown).toEqual({ ids: ["text:40"], why: "Lies in the frame, not drawn in a picture: read it" });
    expect(seen.answer.picture).toBe(`A picture of the frame, ${seen.picture.width} by ${seen.picture.height} pixels, as Export draws it`);
    expect(seen.answer.names).toMatch(/12 is atom:12/);
    expect(seen.picture.type).toBe("image/png");
    expect(Uint8Array.from(atob(seen.picture.data), (ch) => ch.charCodeAt(0))).toEqual(pngHead(seen.picture.width, seen.picture.height));
    // (the resolution: the setting's, lowered where a side would pass LOOK_SIDE)
    expect(lookDpi(200, 100, 600)).toBe(600);
    expect(lookDpi(1000, 100, 600)).toBe(Math.floor((LOOK_SIDE * 96) / 1000));
    // (a frame with nothing a picture draws: no picture, and why)
    doc.edit("empty the frame", (d) => ({ ...d, model: { atoms: d.model.atoms.filter((a) => a.id >= 10), bonds: d.model.bonds.filter((b) => b.id >= 20) } }));
    expect(await lookAt(store.getState(), scope(), { names: false }, drawn)).toEqual({ ok: false, why: "Nothing in the frame is drawn in a picture: read what lies there" });
  });
});

describe("look in a turn", () => {
  const replies: ModelReply[] = [{ text: "", calls: [{ tool: "look", args: { names: true } }] }, { text: "A secondary alcohol." }];

  it("speaks of the page to a conversation of the whole page, never of a frame", async () => {
    const { store, doc } = page();
    const whole = { page: true } as const;
    expect(await lookAt(store.getState(), whole, { names: false }, drawn)).toMatchObject({ ok: true, answer: { picture: expect.stringMatching(/^A picture of the page, \d+ by \d+ pixels, as Export draws it$/) } });
    // (a text beside the drawing: not drawn, and said to lie on the page)
    store.getState().addTexts([{ name: "notes", text: "x" }], { x: 0, y: 0 });
    expect(await lookAt(store.getState(), whole, { names: false }, drawn)).toMatchObject({ ok: true, answer: { notShown: { why: "Lies on the page, not drawn in a picture: read it" } } });
    doc.undo();
    // (nothing but words on it, then nothing at all)
    doc.edit("clear", (d) => ({ ...d, model: { atoms: [], bonds: [] }, captions: [] }));
    expect(await lookAt(store.getState(), whole, { names: false }, drawn)).toEqual({ ok: false, why: "Nothing lies on the page" });
    store.getState().addTexts([{ name: "notes", text: "x" }], { x: 0, y: 0 });
    expect(await lookAt(store.getState(), whole, { names: false }, drawn)).toEqual({ ok: false, why: "Nothing on the page is drawn in a picture: read what lies there" });
  });

  it("is offered only where the conversation may read and its model is given pictures", () => {
    const names = (c: Parameters<typeof toolsFor>[0], looks: boolean) => toolsFor(c, looks).map((t) => t.name);
    expect(names({ rights: { read: true, propose: false } }, true)).toContain("look");
    expect(names({ rights: { read: true, propose: false } }, false)).not.toContain("look");
    expect(names({ rights: { read: false, propose: true } }, true)).not.toContain("look");
  });

  it("sends the picture with its answer to the next go, and the send log says the picture on a line of its own", async () => {
    const { doc, store, c } = page();
    const model = scriptedModel(replies, "scripted-test-model", true);
    let t = 1000;
    const turn = await runTurn({ doc, calls: store.getState(), id: 1, words: "What does it look like?", connection: model, turn: "t1", now: () => t++, look: (scope, asked) => lookAt(store.getState(), scope, asked, drawn) });
    expect(turn).toEqual({ sent: true });
    expect(model.asked[0].tools.map((x) => x.name)).toContain("look");
    const row = c().said.find((x) => x.by === "tool") as Extract<Said, { by: "tool" }>;
    expect(row).toMatchObject({ tool: "look", ok: true, things: ["structure:1"] });
    expect(row.picture?.type).toBe("image/png");
    // (the second go carries it, as a picture with the answer)
    expect(model.asked[1].said.find((x) => x.by === "tool")).toMatchObject({ tool: "look", picture: row.picture });
    // (the send log: the picture by its size and what it shows - its bytes not counted among the characters)
    const sent = c().sent;
    expect(sent.map((s) => s.pictures ?? [])).toEqual([[], [{ width: row.picture!.width, height: row.picture!.height, bytes: 24, of: ["structure:1"] }]]);
    const unpictured = model.asked[1].said.map((x) => (x.by === "tool" ? { ...x, picture: undefined } : x));
    expect(sent[1].chars).toBe(JSON.stringify(unpictured).length + model.asked[1].told.length);
    expect(pictureSentLine(sent[1].pictures![0])).toBe(`and a picture, ${row.picture!.width} by ${row.picture!.height} pixels (24 bytes) · structure:1`);
    // (as the exchange says it)
    expect(callSaid({ tool: "look", args: { names: true } })).toBe("Looked at the frame, each atom named");
    expect(answerLine(row)).toBe(`A picture, ${row.picture!.width} by ${row.picture!.height} pixels`);
    expect(foundRows(row)).toEqual(["Shows one structure", "Each atom's name drawn beside it as its number"]);
  });

  it("held back - May read switched off, or what it shows moved out, before its request goes - leaves no picture in the send log; moved back, it is logged as it goes", async () => {
    for (const off of [true, false]) {
      const { doc, store, c } = page();
      const inner = scriptedModel(replies, "scripted-test-model", true);
      const move = (by: number) => doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id < 10 ? { ...a, x: a.x + by } : a)) } }));
      let n = 0;
      // (its second request held up as it waits to go: then it is made)
      const model = {
        ...inner,
        send: async (ask: Parameters<typeof inner.send>[0]) => {
          if (n++ === 1) {
            if (off) doc.amend((d) => updateConversation(d, 1, { rights: { read: false } }));
            else move(900);
          }
          return inner.send(ask);
        },
      };
      const turn = (words: string, t: string) => runTurn({ doc, calls: store.getState(), id: 1, words, connection: model, turn: t, look: (scope, asked) => lookAt(store.getState(), scope, asked, drawn) });
      await turn("What does it look like?", "t1");
      const row = () => c().said.find((x) => x.by === "tool") as Extract<Said, { by: "tool" }>;
      expect(JSON.stringify(inner.asked[1].said)).not.toContain('"picture"');
      expect(c().sent.map((s) => s.pictures ?? [])).toEqual([[], []]);
      expect([row().ok, !!row().picture, !!row().sent]).toEqual(off ? [false, false, true] : [true, true, false]);
      if (!off) move(-900);
      await turn("And now?", "t2");
      expect(c().sent.map((s) => s.pictures?.map((p) => p.of) ?? [])).toEqual([[], [], off ? [] : [["structure:1"]]]);
      expect(JSON.stringify(inner.asked[2].said).includes('"picture"')).toBe(!off);
    }
  });

  it("is no tool through a connection whose model is not given pictures, and is refused without the right to read", async () => {
    const { doc, store, c } = page();
    let looked = 0;
    const look = async () => {
      looked++;
      return { ok: false as const, why: "never" };
    };
    const model = scriptedModel(replies);
    await runTurn({ doc, calls: store.getState(), id: 1, words: "Look", connection: model, turn: "t1", look });
    expect(model.asked[0].tools.map((x) => x.name)).not.toContain("look");
    expect(c().said.find((x) => x.by === "tool")).toMatchObject({ ok: false, answer: 'There is no tool called "look"' });
    doc.edit("may not read", (d) => updateConversation(d, 1, { rights: { read: false, propose: true } }));
    const seeing = scriptedModel(replies, "scripted-test-model", true);
    await runTurn({ doc, calls: store.getState(), id: 1, words: "Look", connection: seeing, turn: "t2", look });
    expect(c().said.filter((x) => x.by === "tool").pop()).toMatchObject({ ok: false, answer: "This conversation may not read the page" });
    expect(looked).toBe(0);
  });

  it("withholds the picture once what it shows leaves the frame, sends none to a model not given pictures, and is never saved with the file", async () => {
    const { doc, store, c } = page();
    const model = scriptedModel(replies, "scripted-test-model", true);
    await runTurn({ doc, calls: store.getState(), id: 1, words: "Look", connection: model, turn: "t1", look: (scope, asked) => lookAt(store.getState(), scope, asked, drawn) });
    const sent = (pictures: boolean) => saidToSend(doc.getState(), c(), pictures).find((x) => x.by === "tool") as Extract<Said, { by: "tool" }>;
    expect(sent(true).picture).toBeDefined();
    expect(sent(false).picture).toBeUndefined();
    // (saved: the picture left out, the rest kept - and a look read back from the file is said to be looked at again)
    const data = (c().said.find((x) => x.by === "tool") as Extract<Said, { by: "tool" }>).picture!.data;
    const text = workspaceText(store.getState());
    expect(text).not.toContain(data);
    const ws = readWorkspace(text)!;
    const reopened = { ...c(), said: c().said.map(savedSaid) };
    expect((saidToSend(doc.getState(), reopened, true).find((x) => x.by === "tool") as { answer: unknown }).answer).toBe(LOOK_AGAIN);
    expect(ws.conversations?.[0].sent.map((s) => s.pictures?.length ?? 0)).toEqual([0, 1]);
    // (moved out of the frame: withheld, its picture with it)
    doc.edit("move it out", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id < 10 ? { ...a, x: a.x + 900 } : a)) } }));
    expect(sent(true)).toMatchObject({ answer: WITHHELD });
    expect(sent(true).picture).toBeUndefined();
  });
});

/**
 * The page, crowded: beside the pentenol a "+" and an arrow with its words over it, methanol in a set of its own, and a step's card -
 * all inside the frame; the set reaching past it, to a nitrile below it.
 */
function crowded() {
  const p = page();
  // (and a nitrile the set holds too, below the frame: its set reaches past it)
  p.doc.edit("methanol", (d) => ({
    ...d,
    model: {
      atoms: [...d.model.atoms, { id: 30, el: "C", x: 20, y: 0, r: 0.3 }, { id: 31, el: "O", x: 21.5, y: 0, r: 0.3 }, { id: 33, el: "C", x: 20, y: 46, r: 0.3 }, { id: 34, el: "N", x: 21.5, y: 46, r: 0.3 }],
      bonds: [...d.model.bonds, { id: 32, a: 30, b: 31, order: 1 as const }, { id: 35, a: 33, b: 34, order: 3 as const }],
    },
    nextId: 40,
  }));
  const s = p.store.getState();
  const plus = s.addPlus(5.6, 0.4);
  const arrow = s.addArrow(9, 0, 0, 3);
  const words = s.addCaption("NaH", 9, -0.8, arrow);
  const set = s.addSet({ x0: 18, y0: -3, x1: 24, y1: 50 });
  const step = s.addStep("energy-window", "meno", 2, 25);
  return { ...p, plus, arrow, words, set, step };
}

/** What Export draws of what the person points at, nothing selected: the structure under the pointer, with the words that belong to it. */
async function pointedAt(store: ReturnType<typeof page>["store"], atom: number, names = false) {
  const state = { ...store.getState(), hovered: { atomId: atom, bondId: null } };
  return seenDrawingSvg(partTaken(state)!.part, names ? { ...state, names: true } : state, styleOf(state.docStyle), "drawn");
}

const textsOf = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

describe("look at one thing", () => {
  it("draws one structure alone, as Export draws it pointed at - none of its neighbours, though they lie beside it", async () => {
    const { store, scope, plus, arrow, set } = crowded();
    const whole = await lookSvg(store.getState(), scope(), { names: false });
    if ("why" in whole) throw new Error(whole.why);
    expect(whole.shows).toEqual(["structure:1", "structure:30", `arrow:${arrow}`, `plus:${plus}`]);
    const one = await lookSvg(store.getState(), scope(), { names: false, id: "structure:3" });
    if ("why" in one) throw new Error(one.why);
    expect(one.shows).toEqual(["structure:1"]);
    expect(one.svg).toBe(await pointedAt(store, 1));
    expect(one.svg).not.toBe(whole.svg);
    expect(textsOf(one.svg)).toEqual(["O", "H"]);
    expect(textsOf(whole.svg)).toContain("NaH");
    // (the set it is not in, not drawn either)
    expect(one.shows).not.toContain(`set:${set}`);
  });

  it("never draws what lies outside the frame: words of its own lying outside it are left out, which Export pointed at would draw", async () => {
    const { store, scope } = crowded();
    store.getState().addCaption("seen elsewhere", 300, 3, undefined, undefined, undefined, undefined, { of: { atom: 2 } });
    const near = store.getState().addCaption("crude", 2, 3.5, undefined, undefined, undefined, undefined, { of: { atom: 2 } });
    expect(textsOf(await pointedAt(store, 1))).toContain("seen elsewhere");
    const one = await lookSvg(store.getState(), scope(), { names: false, id: "structure:1" });
    if ("why" in one) throw new Error(one.why);
    expect(textsOf(one.svg)).not.toContain("seen elsewhere");
    expect(textsOf(one.svg)).toContain("crude");
    expect(one.shows).toEqual(["structure:1", `caption:${near}`]);
    // (a structure outside the frame: no such object - and a name that is an atom's is no thing)
    expect(await lookSvg(store.getState(), scope(), { names: false, id: "structure:10" })).toEqual({ why: NO_SUCH });
    expect(await lookSvg(store.getState(), scope(), { names: false, id: "atom:2" })).toEqual({ why: NOT_A_THING });
  });

  it("draws an arrow with its words, a set's rows in the frame; a step it does not draw, and an arrow between atoms it draws with its structure", async () => {
    const { store, scope, arrow, set, step } = crowded();
    const drawnArrow = await lookSvg(store.getState(), scope(), { names: false, id: `arrow:${arrow}` });
    if ("why" in drawnArrow) throw new Error(drawnArrow.why);
    expect(drawnArrow.shows).toEqual([`arrow:${arrow}`]);
    expect(textsOf(drawnArrow.svg)).toEqual(["NaH"]);
    const rows = await lookSvg(store.getState(), scope(), { names: false, id: `set:${set}` });
    if ("why" in rows) throw new Error(rows.why);
    // (its rows in the frame alone: never the nitrile it holds below it)
    expect(inScope(store.getState(), scope())).toMatchObject({ set: [set], step: [step] });
    expect(rows.shows).toEqual([`set:${set}`, "structure:30"]);
    expect(rows.svg).toBe(await pointedAt(store, 30));
    expect(await lookSvg(store.getState(), scope(), { names: false, id: `step:${step}` })).toEqual({ why: "A step is not drawn in a picture: read it" });
    const link = store.getState().addLink({ atom: 3 }, { atom: 6 });
    expect(await lookSvg(store.getState(), scope(), { names: false, id: `relation:${link}` })).toEqual({ why: 'An arrow between atoms is drawn with its structure. Ask for the structure: {"id": "structure:1"}' });
    const [on] = store.getState().addOrbitals("p", [{ atom: 3 }]);
    expect(await lookSvg(store.getState(), scope(), { names: false, id: `relation:${on}` })).toEqual({ why: 'An orbital on an atom or a bond is drawn with its structure. Ask for the structure: {"id": "structure:1"}' });
  });

  it("draws an orbital on no atom or bond: with what lies in the frame, alone in it, and by its name - one outside the frame never", async () => {
    const { doc, store, scope } = crowded();
    const near = store.getState().putOrbital("p", { at: { x: 30, y: 20 } })!;
    const far = store.getState().putOrbital("p", { at: { x: 300, y: 20 } })!;
    // (a selection of the person's own is no part of it: neither drawn nor said)
    store.getState().selectPushes([far]);
    const whole = await lookSvg(store.getState(), scope(), { names: false });
    if ("why" in whole) throw new Error(whole.why);
    expect(whole.shows).toContain(`relation:${near}`);
    expect(whole.shows).not.toContain(`relation:${far}`);
    const one = await lookSvg(store.getState(), scope(), { names: false, id: `relation:${near}` });
    if ("why" in one) throw new Error(one.why);
    expect(one.shows).toEqual([`relation:${near}`]);
    store.getState().selectPushes([near]);
    expect(one.svg).toBe(await seenDrawingSvg(partTaken({ ...store.getState(), hovered: { atomId: null, bondId: null } })!.part, store.getState(), styleOf(store.getState().docStyle), true));
    expect(await lookSvg(store.getState(), scope(), { names: false, id: `relation:${far}` })).toEqual({ why: NO_SUCH });
    // (the frame holding nothing else)
    doc.edit("the rest away", (d) => ({ ...d, model: { atoms: [], bonds: [] }, arrows: [], pluses: [], captions: [], sets: [], steps: [], relations: d.relations!.filter((r) => r.id === near) }));
    const alone = await lookSvg(store.getState(), scope(), { names: false });
    if ("why" in alone) throw new Error(alone.why);
    expect(alone.shows).toEqual([`relation:${near}`]);
    expect(alone.svg).toBe(one.svg);
  });

  it("names the atoms of the one thing alone, and says what it is a picture of", async () => {
    const { store, scope } = crowded();
    const named = await lookSvg(store.getState(), scope(), { names: true, id: "structure:31" });
    if ("why" in named) throw new Error(named.why);
    expect(named.svg).toBe(await pointedAt(store, 30, true));
    expect([...named.svg.matchAll(new RegExp(`<text[^>]*fill="${COLORS.base}"[^>]*>([^<]*)</text>`, "g"))].map((m) => m[1]).sort()).toEqual(["30", "31"]);
    const seen = await lookAt(store.getState(), scope(), { names: true, id: "structure:31" }, drawn);
    if (!seen.ok) throw new Error(seen.why);
    expect(seen.answer.picture).toBe(`A picture of structure:30, ${seen.picture.width} by ${seen.picture.height} pixels, as Export draws it`);
    expect(seen.things).toEqual(["structure:30"]);
    expect(callSaid({ tool: "look", args: { id: "structure:31", names: true } })).toBe("Looked at a structure in the frame, each atom named");
    expect(callSaid({ tool: "look", args: { id: "arrow:2" } })).toBe("Looked at an arrow in the frame");
  });

  it("is asked for in a turn by its name, and its picture withheld once that thing leaves the frame; words it shows counted as sets of words", async () => {
    const { doc, store, c } = crowded();
    const near = store.getState().addCaption("crude", 2, 3.5, undefined, undefined, undefined, undefined, { of: { atom: 2 } });
    const model = scriptedModel([{ text: "", calls: [{ tool: "look", args: { id: "structure:1" } }] }, { text: "A secondary alcohol." }], "scripted-test-model", true);
    await runTurn({ doc, calls: store.getState(), id: 1, words: "Look at the alcohol", connection: model, turn: "t1", look: (scope, asked) => lookAt(store.getState(), scope, asked, drawn) });
    const row = c().said.find((x) => x.by === "tool") as Extract<Said, { by: "tool" }>;
    expect(row).toMatchObject({ tool: "look", ok: true, things: ["structure:1", `caption:${near}`] });
    expect(foundRows(row)).toEqual(["Shows one structure, one set of words"]);
    expect(saidToSend(doc.getState(), c(), true).find((x) => x.by === "tool")).toMatchObject({ picture: row.picture });
    // (the other structure moved out: this picture still sent - it did not show it)
    doc.edit("methanol out", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id >= 30 ? { ...a, x: a.x + 900 } : a)) } }));
    expect(saidToSend(doc.getState(), c(), true).find((x) => x.by === "tool")).toMatchObject({ picture: row.picture });
    doc.edit("pentenol out", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id < 10 ? { ...a, x: a.x + 900 } : a)) } }));
    expect(saidToSend(doc.getState(), c(), true).find((x) => x.by === "tool")).toMatchObject({ answer: WITHHELD });
  });
});
