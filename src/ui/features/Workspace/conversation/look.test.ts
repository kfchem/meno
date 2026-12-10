import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { drawingLayout, seenDrawingSvg } from "../fileActions";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { styleOf } from "../../../../lib/chem/style";
import { COLORS } from "../../../theme/colors";
import { addConversation, updateConversation } from "./ops";
import { scriptedModel } from "./scripted";
import { LOOK_AGAIN, runTurn, saidToSend, scopeOf, toolsFor, WITHHELD } from "./turn";
import { callTool } from "./tools";
import { LOOK_SIDE, lookAt, lookDpi, lookSvg, NOT_DRAWN } from "./look";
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
        { id: 7, a: 2, b: 1, order: 1 as const, stereo: "wedge" as const },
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
  it("is the picture Export makes of what lies in the frame, selected - the same SVG - and never of what lies outside it", async () => {
    const { store, scope } = page();
    const looked = await lookSvg(store.getState(), scope(), false);
    if ("why" in looked) throw new Error(looked.why);
    expect(looked.shows).toEqual(["structure:1"]);
    // (the person selects the structure in the frame, and exports it as an SVG: Export's own path - fileActions `exportAs`)
    store.setState({ sel: { atoms: new Set([1, 2, 3, 4, 5, 6]), bonds: new Set([7, 8, 9, 16, 17]) } });
    const state = store.getState();
    const exported = await seenDrawingSvg(partTaken(state)!.part, state, styleOf(state.docStyle), true);
    expect(looked.svg).toBe(exported);
    // (the benzene outside the frame: not in it - the page's whole drawing is another picture)
    store.setState({ sel: { atoms: new Set([1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15]), bonds: new Set([7, 8, 9, 16, 17, 20, 21, 22, 23, 24, 25]) } });
    const both = store.getState();
    expect(looked.svg).not.toBe(await seenDrawingSvg(partTaken(both)!.part, both, styleOf(both.docStyle), true));
  });

  it("draws each atom's name beside it as the number read gives it, near its own atom, in Meno's colour - and no name without being asked", async () => {
    const { store, doc, scope } = page();
    const read = callTool(doc.getState(), scope(), { tool: "read", args: { id: "structure:1" } });
    if (!read.ok) throw new Error(read.why);
    const refs = (read.value as { atoms: { ref: string }[] }).atoms.map((a) => a.ref);
    expect(refs).toEqual(["atom:1", "atom:2", "atom:3", "atom:4", "atom:5", "atom:6"]);
    const named = await lookSvg(store.getState(), scope(), true);
    const plain = await lookSvg(store.getState(), scope(), false);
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
    const seen = await lookAt(store.getState(), scope(), true, drawn);
    if (!seen.ok) throw new Error(seen.why);
    expect(seen.things).toEqual(["structure:1"]);
    expect(seen.answer.shows).toEqual(["structure:1"]);
    expect(seen.answer.notShown).toEqual({ ids: ["text:40"], why: NOT_DRAWN });
    expect(seen.answer.picture).toBe(`A picture of the frame, ${seen.picture.width} by ${seen.picture.height} pixels, as Export draws it`);
    expect(seen.answer.names).toMatch(/12 is atom:12/);
    expect(seen.picture.type).toBe("image/png");
    expect(Uint8Array.from(atob(seen.picture.data), (ch) => ch.charCodeAt(0))).toEqual(pngHead(seen.picture.width, seen.picture.height));
    // (the resolution: the setting's, lowered where a side would pass LOOK_SIDE)
    expect(lookDpi(200, 100, 600)).toBe(600);
    expect(lookDpi(1000, 100, 600)).toBe(Math.floor((LOOK_SIDE * 96) / 1000));
    // (a frame with nothing a picture draws: no picture, and why)
    doc.edit("empty the frame", (d) => ({ ...d, model: { atoms: d.model.atoms.filter((a) => a.id >= 10), bonds: d.model.bonds.filter((b) => b.id >= 20) } }));
    expect(await lookAt(store.getState(), scope(), false, drawn)).toEqual({ ok: false, why: "Nothing in the frame is drawn in a picture: read what lies there" });
  });
});

describe("look in a turn", () => {
  const replies: ModelReply[] = [{ text: "", calls: [{ tool: "look", args: { names: true } }] }, { text: "A secondary alcohol." }];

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
    const turn = await runTurn({ doc, calls: store.getState(), id: 1, words: "What does it look like?", connection: model, turn: "t1", now: () => t++, look: (scope, names) => lookAt(store.getState(), scope, names, drawn) });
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
    expect(c().said.filter((x) => x.by === "tool").at(-1)).toMatchObject({ ok: false, answer: "This conversation may not read the page" });
    expect(looked).toBe(0);
  });

  it("withholds the picture once what it shows leaves the frame, sends none to a model not given pictures, and is never saved with the file", async () => {
    const { doc, store, c } = page();
    const model = scriptedModel(replies, "scripted-test-model", true);
    await runTurn({ doc, calls: store.getState(), id: 1, words: "Look", connection: model, turn: "t1", look: (scope, names) => lookAt(store.getState(), scope, names, drawn) });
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
