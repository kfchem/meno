import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { selectedOf } from "./slices/selectionSlice";
import { createWorkspaceDocument, isBlankDocument } from "../document";
import { centredAt, readRecord, recordText, schemeAmong } from "../utils/copyPaste";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawingLayout, drawingSvg, drawnOf } from "../fileActions";
import { emfRecords, layoutEmf } from "../../../../lib/chem/emf";
import { CAPTION_LINE, wordsSet } from "../../../../lib/chem/captions";
import { editorLayoutOptions } from "../layoutOptions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { ACS_1996 } from "../../../../lib/chem/style";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, state: () => store.getState() };
}

describe("words on the page", () => {
  it("are added, written anew, moved and deleted, each one step", () => {
    const { doc, state } = editor();
    const id = state().addCaption("K2CO3, DMF", 1, 2);
    expect(state().captions).toEqual([{ id, x: 1, y: 2, text: "K2CO3, DMF" }]);
    expect(isBlankDocument(doc.getState())).toBe(false);
    state().updateCaption(id, { text: "K2CO3, DMF, 60 °C" });
    for (const x of [2, 3, 4]) state().updateCaption(id, { x, y: 2 }, "drag");
    expect(state().captions[0]).toMatchObject({ x: 4, text: "K2CO3, DMF, 60 °C" });
    expect(doc.history().undoDepth).toBe(3);
    doc.undo();
    expect(state().captions[0].x).toBe(1);
    state().removeCaption(id);
    expect(state().captions).toEqual([]);
    doc.undo();
    expect(state().captions).toHaveLength(1);
  });

  it("are made wider or narrower, a drag one step - saved, read back and drawn so - and as wide as their words again", () => {
    const { doc, state } = editor();
    const id = state().addCaption("The rotational barrier of the hydroxyl group was found to be small.", 0, 0);
    for (const width of [20, 15, 10]) state().updateCaption(id, { width, x: width / 2 }, "resize");
    expect(state().captions[0]).toMatchObject({ width: 10, x: 5 });
    expect(doc.history().undoDepth).toBe(2);
    expect(doc.history().undoLabel).toBe("resize text");
    const ws = readWorkspace(workspaceText(state()));
    expect(ws?.drawn.captions?.[0]).toMatchObject({ width: 10 });
    // (drawn broken into lines: more than one)
    const svg = drawingSvg(drawnOf(state()), { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    expect((svg.match(/<text/g) ?? []).length).toBeGreaterThan(1);
    // (laid to the left, or spread: one step each; centred again, as none)
    state().updateCaption(id, { align: "justify" });
    expect(doc.history().undoLabel).toBe("align text");
    expect(readWorkspace(workspaceText(state()))?.drawn.captions?.[0]).toMatchObject({ align: "justify" });
    state().updateCaption(id, { align: "center" });
    expect(state().captions[0].align).toBeUndefined();
    state().updateCaption(id, { width: null });
    expect(state().captions[0].width).toBeUndefined();
    // (none, or one not a width: as wide as its words)
    state().updateCaption(id, { width: -3 });
    expect(state().captions[0].width).toBeUndefined();
  });

  it("over an arrow go where it goes as it is drawn out, stay where they stand as a selection moves it without them, and stay where they are when it goes", () => {
    const { state } = editor();
    const arrow = state().addArrow(0, 0);
    const over = state().addCaption("Pd(PPh3)4", 0, 1, arrow);
    const free = state().addCaption("note", 9, 9);
    state().updateArrow(arrow, { x: 2, y: -1 });
    expect(state().captions.find((c) => c.id === over)).toMatchObject({ x: 2, y: 0, arrow });
    expect(state().captions.find((c) => c.id === free)).toMatchObject({ x: 9, y: 9 });
    // (moved with atoms, as a drag of a selection moves an arrow among it, the words not in it: they stay where they stand - over it
    //  still, put within their reach)
    state().moveAtoms([], "drag", { arrows: [{ id: arrow, x: 3, y: -1 }] });
    expect(state().captions.find((c) => c.id === over)).toMatchObject({ x: 2, y: 0, arrow });
    // (put far from them: they still stand where they stood, over none)
    state().moveAtoms([], "far", { arrows: [{ id: arrow, x: 3, y: -20 }] });
    expect(state().captions.find((c) => c.id === over)).toEqual({ id: over, x: 2, y: 0, text: "Pd(PPh3)4" });
    state().updateArrow(arrow, { x: 3, y: -1 });
    // (moved itself as well: where it is put, not twice as far)
    state().moveAtoms([], "drag2", { arrows: [{ id: arrow, x: 4, y: -1 }], captions: [{ id: over, x: 4, y: 0 }] });
    expect(state().captions.find((c) => c.id === over)).toMatchObject({ x: 4, y: 0 });
    // (taken from it by being moved away)
    state().updateCaption(over, { x: 5, y: 5, arrow: null });
    expect(state().captions.find((c) => c.id === over)!.arrow).toBeUndefined();
    state().updateCaption(over, { x: 4, y: 0, arrow });
    state().removeArrow(arrow);
    expect(state().captions.find((c) => c.id === over)).toEqual({ id: over, x: 4, y: 0, text: "Pd(PPh3)4" });
  });

  it("stay where they stand when their arrow is dragged by itself - let go of it as it goes, over it again where it is put near them", () => {
    const { doc, state } = editor();
    const arrow = state().addArrow(0, 0);
    const over = state().addCaption("Pd(PPh3)4", 0, 1, arrow);
    const depth = doc.history().undoDepth;
    // (the drag, a run of moves: its words let go of it as it goes, and stood where they were)
    for (const x of [0.5, 1, 1.5]) state().moveArrowAlone(arrow, { x, y: 0 }, new Map([[over, null]]), "drag");
    expect(state().arrows[0]).toMatchObject({ x: 1.5, y: 0 });
    expect(state().captions.find((c) => c.id === over)).toEqual({ id: over, x: 0, y: 1, text: "Pd(PPh3)4" });
    // (put down near them: over it again, still where they stood - one step for the whole drag)
    state().moveArrowAlone(arrow, { x: 1.5, y: 0 }, new Map([[over, arrow]]), "drag");
    expect(state().captions.find((c) => c.id === over)).toEqual({ id: over, x: 0, y: 1, text: "Pd(PPh3)4", arrow });
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(state().arrows[0]).toMatchObject({ x: 0, y: 0 });
    expect(state().captions.find((c) => c.id === over)).toMatchObject({ x: 0, y: 1, arrow });
    // (put down far from them: theirs no more; the arrow then goes alone wherever it goes, and is drawn no longer for them)
    state().moveArrowAlone(arrow, { x: 20, y: 0 }, new Map([[over, null]]), "far");
    expect(state().captions.find((c) => c.id === over)!.arrow).toBeUndefined();
    state().updateArrow(arrow, { x: 25, y: 0 });
    expect(state().captions.find((c) => c.id === over)).toMatchObject({ x: 0, y: 1 });
  });

  it("go with a selection among them by where they stand - over an arrow among it too, but never for the arrow - and are copied, pasted and saved with it", () => {
    const { state } = editor();
    const a = state().addAtom(0, 0, "C");
    const b = state().addAtom(10, 0, "C");
    const arrow = state().addArrow(5, 0, 0, 4);
    const over = state().addCaption("hv", 5, 0.6, arrow);
    // (words under the same arrow, beyond half a bond of the box round the atoms: not among them, though their arrow is)
    const under = state().addCaption("-78 °C", 5, -1.2, arrow);
    const far = state().addCaption("far away", 30, 30);
    const drawn = drawnOf(state());
    const among = schemeAmong(drawn, new Set([a, b]));
    expect(among.arrows.map((x) => x.id)).toEqual([arrow]);
    expect(among.captions.map((c) => c.id)).toEqual([over]);
    expect(among.captions.map((c) => c.id)).not.toContain(far);
    // (a copy's record keeps them, over their arrow)
    const record = readRecord(recordText({ ...drawn, captions: among.captions, arrows: among.arrows }))!;
    expect(record.captions).toEqual([{ id: over, x: 5, y: 0.6, text: "hv", arrow }]);
    // (pasted, over the arrow pasted with them, as it is numbered there)
    const other = editor();
    other.state().addArrow(50, 50);
    other.state().pasteModel(centredAt({ ...record, atoms: drawn.atoms, bonds: [] }, { x: 0, y: 0 }));
    const pasted = other.state().captions;
    expect(pasted).toHaveLength(1);
    expect(pasted[0].arrow).toBe(other.state().arrows[1].id);
    expect(pasted[0].x).toBeCloseTo(other.state().arrows[1].x);
    // (a workspace keeps them all)
    const ws = readWorkspace(workspaceText({ ...state(), turns3d: {}, frames3d: {}, lists3d: {} }))!;
    expect(ws.drawn.captions?.map((c) => c.text)).toEqual(["hv", "-78 °C", "far away"]);
    // (deleted with the selection: those among it - not those away from it, nor those over its arrow that are not among it, which
    //  stay where they stand, over none)
    state().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    state().deleteSelection();
    expect(state().arrows).toEqual([]);
    expect(state().captions.map((c) => c.id)).toEqual([under, far]);
    expect(state().captions.find((c) => c.id === under)).toEqual({ id: under, x: 5, y: -1.2, text: "-78 °C" });
  });

  it("are selected each as one thing - by Select all too - and deleted and pasted as the selection is", () => {
    const { doc, state } = editor();
    const a = state().addAtom(0, 0, "C");
    const one = state().addCaption("one", 30, 30);
    const two = state().addCaption("two", -30, 30);
    state().selectCaptions([one]);
    expect([...state().selCaptions]).toEqual([one]);
    // (words alone selected are a selection: the keys act on it, a right-click on empty space opens its menu)
    expect(selectedOf(state())).toEqual({ any: true, drawing: false });
    // (Select all takes every word on the page; nothing selected, none)
    state().selectAll();
    expect([...state().selCaptions].sort()).toEqual([one, two]);
    state().clearSel();
    expect(state().selCaptions.size).toBe(0);
    // (words alone pasted: added - numbered on - and selected)
    const other = editor();
    other.state().pasteModel({ atoms: [], bonds: [], captions: [{ id: 7, x: 0, y: 0, text: "pasted" }] });
    expect(other.state().captions.map((c) => c.text)).toEqual(["pasted"]);
    expect([...other.state().selCaptions]).toEqual([other.state().captions[0].id]);
    // (deleted as the selection is, the structure left)
    state().selectCaptions([one]);
    state().deleteSelection();
    expect(state().captions.map((c) => c.id)).toEqual([two]);
    expect(state().model.atoms.map((x) => x.id)).toEqual([a]);
    // (undone: back)
    doc.undo();
    expect(state().captions.map((c) => c.id).sort()).toEqual([one, two]);
    // (deleted on their own: no longer selected)
    state().selectCaptions([two]);
    state().removeCaption(two);
    expect(state().selCaptions.size).toBe(0);
  });

  it("written, are drawn in place of their own until kept or let go, and their own again once those are drawn", () => {
    const { state } = editor();
    const id = state().addCaption("one", 0, 0);
    // (each writing its own number)
    state().setCaptionEdit({ id, at: { x: 0, y: 0 } });
    const n = state().captionEdit!.n!;
    expect(n).toBeGreaterThan(0);
    expect(state().captionEdit!.drawn).toBeFalsy();
    // (what is written drawn: the caption's own no longer)
    state().markCaptionDrawn(n);
    expect(state().captionEdit!.drawn).toBe(true);
    // (another's word on it changes nothing)
    state().markCaptionDrawn(n + 1);
    state().leaveCaptionEdit(n + 1, id);
    expect(state().captionEdit?.n).toBe(n);
    // (kept: drawn as written until the caption's own are)
    state().leaveCaptionEdit(n, id);
    expect(state().captionEdit).toBeNull();
    expect(state().captionLeft).toEqual({ id, n, at: { x: 0, y: 0 } });
    // (another opened meanwhile: both drawn, each as it is)
    state().setCaptionEdit({ id: null, at: { x: 5, y: 5 } });
    expect(state().captionEdit!.n).toBeGreaterThan(n);
    expect(state().captionLeft?.id).toBe(id);
    state().captionShown(id + 1);
    expect(state().captionLeft?.id).toBe(id);
    state().captionShown(id);
    expect(state().captionLeft).toBeNull();
    // (new words let go: nothing to hand back)
    const m = state().captionEdit!.n!;
    state().leaveCaptionEdit(m, null);
    expect(state().captionEdit).toBeNull();
    expect(state().captionLeft).toBeNull();
  });

  it("are read only as words, over an arrow that is there", () => {
    const read = readRecord(
      JSON.stringify({
        format: "meno-structure",
        version: 1,
        atoms: [],
        bonds: [],
        arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 4 }],
        captions: [
          { id: 1, x: 0, y: 1, text: "ok", arrow: 1 },
          { id: 2, x: 0, y: 1, text: "gone arrow", arrow: 9 },
          { id: 3, x: 0, y: 1, text: "   " },
          { id: "4", x: 0, y: 1, text: "bad id" },
        ],
      }),
    )!;
    expect(read.captions).toEqual([
      { id: 1, x: 0, y: 1, text: "ok", arrow: 1 },
      { id: 2, x: 0, y: 1, text: "gone arrow" },
    ]);
  });
});

describe("words in a picture", () => {
  it("are set as on the canvas: their counts low, and the picture as large as they reach", () => {
    const svg = drawingSvg({ atoms: [], bonds: [], captions: [{ id: 1, x: 0, y: 0, text: "K2CO3, DMF" }] }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    const texts = [...svg.matchAll(/<text[^>]*font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => [m[2], Number(m[1])] as const);
    expect(texts.map(([t]) => t)).toEqual(["K", "2", "CO", "3", ", DMF"]);
    // (the counts smaller than the rest)
    expect(texts[1][1]).toBeLessThan(texts[0][1]);
    const width = Number(/width="([\d.]+)/.exec(svg)![1]);
    expect(width).toBeGreaterThan(20);
  });
});

describe("words given a size of their own and letters marked (docs/EDITOR-2D.md, Text)", () => {
  it("keep their size and marks - changed each one step - saved, copied and read back, what does not read left out", () => {
    const { doc, state } = editor();
    const id = state().addCaption("Title", 0, 0, undefined, undefined, undefined, undefined, { size: 28, marks: [{ from: 0, to: 5, bold: true }] });
    expect(state().captions[0]).toMatchObject({ size: 28, marks: [{ from: 0, to: 5, bold: true }] });
    state().colourWords([id], "#317689");
    expect(state().captions[0].marks).toEqual([{ from: 0, to: 5, bold: true, color: "#317689" }]);
    state().styleWords([id], "bold");
    expect(state().captions[0].marks).toEqual([{ from: 0, to: 5, color: "#317689" }]);
    state().updateCaption(id, { size: null });
    expect("size" in state().captions[0]).toBe(false);
    doc.undo();
    expect(state().captions[0].size).toBe(28);
    const text = workspaceText(state());
    const back = readWorkspace(text)!.drawn.captions![0];
    expect(back).toMatchObject({ size: 28, marks: [{ from: 0, to: 5, color: "#317689" }] });
    const record = readRecord(recordText({ atoms: [], bonds: [], captions: state().captions }))!;
    expect(record.captions![0]).toMatchObject({ size: 28 });
    // (a size out of reason, marks past the words or of no colour: left out)
    const odd = readRecord(JSON.stringify({ format: "meno-structure", version: 1, atoms: [], bonds: [], captions: [{ id: 1, x: 0, y: 0, text: "abc", size: 9000, marks: [{ from: 0, to: 9, bold: true }, { from: 0, to: 2, color: "red" }, { from: 1, to: 2, italic: true }] }] }))!;
    expect(odd.captions![0]).toEqual({ id: 1, x: 0, y: 0, text: "abc", marks: [{ from: 1, to: 2, italic: true }] });
  });

  it("are set in pictures at their own size, their letters bold and coloured as marked", () => {
    const captions = [{ id: 1, x: 0, y: 0, text: "Big", size: 28, marks: [{ from: 0, to: 1, bold: true as const, color: "#cd4560" }] }, { id: 2, x: 0, y: -10, text: "small" }];
    const svg = drawingSvg({ atoms: [], bonds: [], captions }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    const texts = [...svg.matchAll(/<text[^>]*font-size="([\d.]+)"([^>]*)>([^<]*)<\/text>/g)].map((m) => ({ size: Number(m[1]), attrs: m[2], text: m[3] }));
    const big = texts.find((t) => t.text === "B")!;
    const small = texts.find((t) => t.text === "small")!;
    expect(big.size / small.size).toBeCloseTo(2.8, 1);
    expect(big.attrs).toMatch(/font-weight="bold"/);
    expect(big.attrs).toMatch(/fill="#cd4560"/);
    expect(texts.find((t) => t.text === "ig")!.attrs).not.toMatch(/bold/);
  });
});

describe("words given a line spacing and a typeface of their own (docs/EDITOR-2D.md, Text)", () => {
  it("keep them - each one step, none again the drawing's - saved, copied and read back, what does not read left out", () => {
    const { doc, state } = editor();
    const id = state().addCaption("One\nTwo", 0, 0);
    state().updateCaption(id, { lines: 1.5 });
    expect(doc.history().undoLabel).toBe("change line spacing");
    state().updateCaption(id, { font: "Georgia" });
    expect(doc.history().undoLabel).toBe("change typeface");
    expect(state().captions[0]).toMatchObject({ lines: 1.5, font: "Georgia" });
    const back = readWorkspace(workspaceText(state()))!.drawn.captions![0];
    expect(back).toMatchObject({ lines: 1.5, font: "Georgia" });
    expect(readRecord(recordText({ atoms: [], bonds: [], captions: state().captions }))!.captions![0]).toMatchObject({ lines: 1.5, font: "Georgia" });
    doc.undo();
    expect("font" in state().captions[0]).toBe(false);
    state().updateCaption(id, { lines: null });
    expect("lines" in state().captions[0]).toBe(false);
    // (single spacing is none of its own)
    state().updateCaption(id, { lines: 1 });
    expect("lines" in state().captions[0]).toBe(false);
    // (a name no typeface has - markup in it - and a spacing out of reason: left out)
    const odd = readRecord(JSON.stringify({ format: "meno-structure", version: 1, atoms: [], bonds: [], captions: [{ id: 1, x: 0, y: 0, text: "abc", font: 'Arial"/><script>', lines: 40 }, { id: 2, x: 0, y: 5, text: "d", font: "Times New Roman", lines: 2 }] }))!;
    expect(odd.captions![0]).toEqual({ id: 1, x: 0, y: 0, text: "abc" });
    expect(odd.captions![1]).toMatchObject({ font: "Times New Roman", lines: 2 });
  });

  it("keep letters set in a typeface of their own - saved, copied and read back, a name no typeface has left out - and write them in it in pictures, only them", () => {
    const { state } = editor();
    const marks = [{ from: 6, to: 12, font: "Georgia" }];
    const id = state().addCaption("Ph3P, reflux, 3 h", 0, 0, undefined, undefined, undefined, undefined, { marks });
    expect(state().captions[0].marks).toEqual(marks);
    expect(readWorkspace(workspaceText(state()))!.drawn.captions![0].marks).toEqual(marks);
    expect(readRecord(recordText({ atoms: [], bonds: [], captions: state().captions }))!.captions![0].marks).toEqual(marks);
    const odd = readRecord(JSON.stringify({ format: "meno-structure", version: 1, atoms: [], bonds: [], captions: [{ id: 1, x: 0, y: 0, text: "abcd", marks: [{ from: 0, to: 2, font: 'Arial"/><script>' }, { from: 2, to: 4, font: "Georgia", bold: true }] }] }))!;
    expect(odd.captions![0].marks).toEqual([{ from: 2, to: 4, bold: true, font: "Georgia" }]);
    // (in pictures: those letters in it, the rest in the words' - here the drawing's, Arial)
    const captions = state().captions.filter((c) => c.id === id);
    const svg = drawingSvg({ atoms: [], bonds: [], captions }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    const texts = [...svg.matchAll(/<text[^>]*font-family="([^"]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({ family: m[1], text: m[2] }));
    expect(texts.map((t) => t.text).join("")).toBe("Ph3P, reflux, 3 h");
    expect(texts.filter((t) => t.family.startsWith("Georgia")).map((t) => t.text)).toEqual(["reflux"]);
    expect(texts.filter((t) => !t.family.startsWith("Georgia")).every((t) => t.family.startsWith("Arial"))).toBe(true);
    // (EMF, the Office copy: those letters' text in a font of their own, by its name - EXTCREATEFONTINDIRECTW's face name - and the rest in Arial)
    const drawn = drawingLayout({ atoms: [], bonds: [], captions }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    const records = emfRecords(layoutEmf(drawn.layout, drawn.opts).emf)!;
    const faceName = (r: { body: Uint8Array }) => {
      const v = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
      let name = "";
      for (let i = 32; i < 96; i += 2) {
        const u = v.getUint16(i, true);
        if (!u) break;
        name += String.fromCharCode(u);
      }
      return name;
    };
    const fonts = records.filter((r) => r.type === 82);
    // (Arial at two sizes: the words' and their count's)
    expect([...new Set(fonts.map(faceName))].sort()).toEqual(["Arial", "Georgia"]);
    // (each run's text after its font is chosen: "reflux" while Georgia's is, the rest while Arial's)
    const handleOf = (r: { body: Uint8Array }) => new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength).getUint32(0, true);
    const georgia = handleOf(fonts.find((r) => faceName(r) === "Georgia")!);
    let chosen = -1;
    const written: { font: number; text: string }[] = [];
    for (const r of records) {
      const v = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
      if (r.type === 37) chosen = v.getUint32(0, true); // EMR_SELECTOBJECT
      if (r.type === 84) {
        // EMR_EXTTEXTOUTW: its EMRTEXT after the bounds, mode and scales - its count, then where its characters are
        const n = v.getUint32(28 + 8, true);
        const at = v.getUint32(28 + 12, true) - 8;
        written.push({ font: chosen, text: String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint16(at + 2 * i, true))) });
      }
    }
    expect(written.filter((w) => w.font === georgia).map((w) => w.text)).toEqual(["reflux"]);
    expect(written.map((w) => w.text).join("")).toBe("Ph3P, reflux, 3 h");
  });

  it("are set with their lines as far apart as their spacing says, a box keeping its top", () => {
    const opts = editorLayoutOptions(ACS_1996);
    const set = labelSetOf(opts);
    const ys = (lines?: number) => wordsSet({ text: "One\nTwo\nThree", x: 0, y: 0, lines }, opts, set).items.map((t) => t.y);
    const single = ys();
    expect(single[0] - single[1]).toBeCloseTo(opts.fontPx * CAPTION_LINE, 6);
    const double = ys(2);
    expect(double[0] - double[1]).toBeCloseTo(2 * opts.fontPx * CAPTION_LINE, 6);
    expect(double[1] - double[2]).toBeCloseTo(2 * opts.fontPx * CAPTION_LINE, 6);
    // (about its middle: the middle line where it was)
    expect(double[1]).toBeCloseTo(single[1], 6);
  });

  it("are written in pictures in their own typeface, the rest in the drawing's", () => {
    const captions = [{ id: 1, x: 0, y: 0, text: "Own", font: "Georgia" }, { id: 2, x: 0, y: -10, text: "Drawing" }];
    const svg = drawingSvg({ atoms: [], bonds: [], captions }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    const family = (text: string) => new RegExp(`<text[^>]*font-family="([^"]+)"[^>]*>${text}</text>`).exec(svg)?.[1] ?? "";
    expect(family("Own")).toMatch(/^Georgia/);
    expect(family("Drawing")).toMatch(/^Arial/);
    // (EMF: a font of its own, by its name - EXTCREATEFONTINDIRECTW's face name)
    const drawn = drawingLayout({ atoms: [], bonds: [], captions }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    const faces = emfRecords(layoutEmf(drawn.layout, drawn.opts).emf)!
      .filter((r) => r.type === 82)
      .map((r) => {
        const v = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
        let name = "";
        for (let i = 32; i < 96; i += 2) {
          const u = v.getUint16(i, true);
          if (!u) break;
          name += String.fromCharCode(u);
        }
        return name;
      });
    expect(faces).toContain("Georgia");
    expect(faces).toContain("Arial");
  });
});
