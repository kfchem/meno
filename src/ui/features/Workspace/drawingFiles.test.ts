/**
 * A file whose reader, a plugin's, gives a drawing, from the file to the page: a made-up plugin, its kind of file and its drawings
 * written here by hand.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, createEditorStore } from "./store";
import { currentForm, RECORD } from "../../../lib/fileForms";
import { kindOfFile, outputKindIn } from "../../../lib/calc/probe";
import { DRAWING_LIMITS } from "../../../lib/io/drawingGiven";
import { registerKinds } from "../../../lib/io/kinds";
import { MANIFESTS } from "../../../lib/plugins/known";
import { setInstalled } from "../../../lib/plugins/inPlace";
import { bondPtOf, labelPtOf } from "./restyle";
import { useNotices } from "../../notices";
import { openGiven, putOpened, putSeveral, readOne } from "./utils/readEach";
import { putPointed } from "./utils/arrivalView";
import { processFileContent } from "./utils/io";
import { atomAs } from "./utils/atomAs";
import { notAsInFile } from "./utils/drawingFiles";
import { H_CHOSEN_SAID } from "./utils/fileDrawn";
import type { Drawn } from "./store/types";
import { buildTextLabels, labelSetOf, placeLabel } from "../../../lib/chem/layout2d";
import { wordSpace, wordsLabelSet, wordsSet, wordsFontPx } from "../../../lib/chem/captions";
import { ACS_1996, styleOf } from "../../../lib/chem/style";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "./layoutOptions";
import { writeMolfile } from "../../../lib/chem/molWriter";
import { drawingSvg } from "./drawingLayout";
import { recordText, readRecord } from "./utils/copyPaste";
import { structureNoteSays, structureNotesOf } from "./utils/layoutNotes";
import { nearlyOff } from "../../../lib/doc/nearly";
import { arrowNow, captionNow, inkNow, nearlyKey, nearlyOfThing, nearlySaid, relationNow, shapeNow } from "./utils/nearlyRead";
import { partTaken } from "./utils/partTaken";
import { readWorkspace, workspaceText } from "./utils/workspace";
import { REPEATS_WHY } from "../../../lib/chem/repeatCount";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../utils/importers";
import { drawnSmiles } from "./chem/drawnSmiles";
import { identityOfDrawn, identityOfStructure, labelsDrawnOut } from "./chem/identityOf";
import { formulaOfDrawn, formulaWritten } from "./chem/nameLookup";
import { repeatsWhy, unitsDrawn } from "./chem/repeatUnits";
import { drawnFromSmiles } from "./utils/smilesDrawn";

import { drawnFoot } from "./utils/freePlace";
import { partLines, pngBytes } from "../../../test/pictureBytes";
import type { PartLine, PicturesComing } from "../../../lib/io/picturesGiven";
import { pictureBytes } from "../../../lib/picture/held";

/** The lines of pictures the reader writes before its answer. */
let parts: PartLine[] = [];
const asked: { kind: string; name: string; text: string }[] = [];
let answer: unknown;
let added = ["meno", "doodle"];
vi.mock("../../../lib/calc/workers", async (actual) => ({
  ...(await actual<object>()),
  addedReaders: async () => new Set(added),
  readerClient: async (p: { id: string }) => {
    if (p.id !== "doodle") throw new Error("no other reader here");
    return { version: "1", read: async (kind: string, name: string, text: string, coming?: PicturesComing) => (parts.forEach((p) => coming!.part(p)), asked.push({ kind, name, text }), JSON.parse(JSON.stringify(answer))) };
  },
}));

const manifest = (more: object = {}) => ({
  id: "doodle",
  name: "Doodle files",
  version: "0.1.0",
  contract: 2,
  licence: "MIT",
  environment: "uv",
  kinds: [{ id: "doodle-page", name: "Doodle page", extensions: [".doodle"], marks: [{ text: "DOODLE PAGE" }], gives: "drawing" }],
  reads: ["doodle-page"],
  ...more,
});
const install = (m: object) => setInstalled([{ id: "doodle", version: "0.1.0", dir: "/data/plugins/doodle/0.1.0", manifest: JSON.stringify(m), grammars: {} }]);

/** Three atoms in a row and an O apart, bonds 1.8 long, a wedge, words, an arrow and a shape. */
const drawing = (more: object = {}) => ({
  format: "meno-structure",
  version: currentForm(RECORD),
  bondPt: 28.8,
  labelPt: 20,
  atoms: [
    { id: 1, x: 0, y: 0, el: "C" },
    { id: 2, x: 1.8, y: 0, el: "C" },
    { id: 3, x: 2.7, y: 1.56, el: "OTBS", labelSide: "left" },
    { id: 4, x: 2.7, y: -1.56, el: "Cl" },
    { id: 5, x: 3.6, y: 0, el: "Zz9" },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1, stereo: "up", narrow: 2 },
    { id: 3, a: 2, b: 4, order: 1 },
    { id: 4, a: 2, b: 5, order: 1 },
  ],
  captions: [{ id: 1, x: 8, y: 2, text: "made up", size: 10 }, { id: 2, x: 8, y: 4, text: "plain" }],
  arrows: [{ id: 1, x: 8, y: 0, angle: 0, length: 6, color: "#ff0000" }],
  shapes: [{ id: 1, kind: "rect", x0: -1, y0: -3, x1: 5, y1: 3 }],
  relations: [{ id: 1, kind: "electrons", ends: [{ bond: 3 }, { atom: 4 }] }],
  ...more,
});
const TEXT = "DOODLE PAGE\nmade up\n";
const file = (name = "one.doodle", text = TEXT) => new File([text], name);
function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}
const notices = () => useNotices.getState().notices.map(({ title, text }) => ({ title, text }));
const recordOf = async (f = file()): Promise<Drawn> => {
  const read = await readOne(f);
  if (read.kind !== "record") throw new Error(read.kind === "failed" ? String(read.error) : read.kind);
  return read.drawn;
};
const whyNot = async () => {
  const read = await readOne(file());
  return read.kind === "failed" ? (read.error as Error).message : read.kind;
};

beforeEach(() => {
  asked.length = 0;
  added = ["meno", "doodle"];
  answer = { drawing: drawing() };
  parts = [];
  install(manifest());
  registerKinds(MANIFESTS);
  for (const n of useNotices.getState().notices) useNotices.getState().dismiss(n.id);
});
afterEach(() => registerKinds([]));

describe("a file of a kind whose reader gives a drawing", () => {
  it("is told as one, and is no calculation's output", async () => {
    const kind = await kindOfFile("one.doodle", TEXT);
    expect(kind).toMatchObject({ id: "doodle-page", drawing: true });
    expect(kind).not.toHaveProperty("output");
    expect(outputKindIn(TEXT)).toBeNull();
    await expect(processFileContent("one.doodle", TEXT, kind)).rejects.toThrow("one.doodle is a Doodle page: it is opened as a drawing");
  });

  it("is read as a record is, and nothing is said where all of it came", async () => {
    const drawn = await recordOf();
    expect(asked).toEqual([{ kind: "doodle-page", name: "one.doodle", text: TEXT }]);
    expect(drawn.atoms.map((a) => a.el)).toEqual(["C", "C", "OTBS", "Cl", "Zz9"]);
    expect(notices()).toEqual([]);
  });

  it("with a group's label set over its atom, NMOM above its N, is drawn so; set where a bond leaves, or on a label that has no line there, OMe, as its bonds give it", async () => {
    // (each N on bonds at 216 and 324 degrees, 1.8 long; the second with a third, straight up)
    const [x, y] = [1.8 * Math.cos(Math.PI / 5), -1.8 * Math.sin(Math.PI / 5)];
    const given = (el: string, up: boolean) => drawing({
      captions: [], arrows: [], shapes: [], relations: [],
      atoms: [{ id: 1, x: 0, y: 0, el, labelSide: "above" }, { id: 2, x: -x, y, el: "C" }, ...(el === "OMe" ? [] : [{ id: 3, x, y, el: "C" }]), ...(up ? [{ id: 4, x: 0, y: 1.8, el: "C" }] : [])],
      bonds: [{ id: 1, a: 1, b: 2, order: 1 }, ...(el === "OMe" ? [] : [{ id: 2, a: 1, b: 3, order: 1 }]), ...(up ? [{ id: 3, a: 1, b: 4, order: 1 }] : [])],
    });
    const drawnSide = async (el: string, up: boolean) => {
      const { store, st } = editor();
      answer = { drawing: given(el, up) };
      putOpened(store, await recordOf(), { x: 0, y: 0 }, true);
      return st().model.atoms.find((a) => a.el === el)!.labelSide;
    };
    expect(await drawnSide("NMOM", false)).toBe("above");
    expect(await drawnSide("NMOM", true)).toBeUndefined();
    expect(await drawnSide("OMe", false)).toBeUndefined();
  });

  it("with an R atom behind a label, R2N over an N with R(2), is drawn with that number raised, the N at its bond, and stays so typed again, copied, saved and drawn out", async () => {
    const behind = { atoms: [{ x: 0, y: 0, el: "N" }, { x: 1.8, y: 0, el: "R#", rgroups: [2] }], bonds: [{ a1: 0, a2: 1, order: 1 }], attach: [0] };
    const given = (abbrev?: object, el = "R2N") => drawing({
      captions: [], arrows: [], shapes: [], relations: [],
      atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.8, y: 0, el, ...(abbrev ? { abbrev } : {}) }],
      bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
    });
    const runs = (d: Pick<Drawn, "atoms" | "bonds">, el = "R2N") => {
      const index = new Map(d.atoms.map((a, i) => [a.id, i]));
      const t = buildTextLabels(d.atoms.map((a) => layoutAtomOf(a)), editorLayoutOptions(ACS_1996), layoutBonds(d.bonds, index)).find((x) => d.atoms[x.atom!].el === el)!;
      return t.runs!.map((r) => (r.sub ? "_" : r.sup ? "^" : "") + r.text).join("");
    };
    const opened = async (abbrev?: object, el = "R2N") => {
      const { store, st } = editor();
      answer = { drawing: given(abbrev, el) };
      putOpened(store, await recordOf(), { x: 0, y: 0 }, true);
      return { st, id: st().model.atoms.find((a) => a.el === el)!.id };
    };
    const { st, id } = await opened(behind);
    expect(notices()).toEqual([]);
    expect(runs(st().model)).toBe("NR^2");
    // (its letters alone: an N with two R's)
    expect(runs((await opened()).st().model)).toBe("NR_2");
    // (and given with the number raised in its letters, nothing behind it: the one R atom's)
    const said = (await opened(undefined, "R^2N")).st;
    expect(runs(said().model, "R^2N")).toBe("NR^2");
    said().selectAll();
    expect(runs(readRecord(recordText(partTaken(said())!.part))!, "R^2N")).toBe("NR^2");
    expect(runs(readWorkspace(workspaceText(said()))!.drawn, "R^2N")).toBe("NR^2");
    const model = st().model;
    // (opened to be edited, it says what a person types; closed as it was, or typed again, nothing is written)
    for (const how of ["closed", "typed"] as const) {
      st().beginLabelEdit(id, how === "typed" ? "R" : undefined, how === "closed" ? { select: true } : undefined);
      if (how === "closed") expect(st().labelEdit.value).toBe("R2N");
      else st().setLabelEditValue("R2N");
      st().commitLabelEdit("R2N");
      expect(st().model, how).toBe(model);
    }
    // (as it is copied, and as it is saved)
    st().selectAll();
    expect(runs(readRecord(recordText(partTaken(st())!.part))!)).toBe("NR^2");
    expect(runs(readWorkspace(workspaceText(st()))!.drawn)).toBe("NR^2");
    // (drawn out: the N and the R atom, its number raised as ever)
    st().expandAbbreviation(id);
    expect(st().model.atoms.map((a) => a.el)).toEqual(["C", "N", "R#"]);
    expect(runs(st().model, "R#")).toBe("R^2");
  });

  it("opened or dropped, goes on the page as one step, as it was drawn, in the workspace's style", async () => {
    for (const how of ["opened", "dropped", "among several"] as const) {
      const { doc, store, st } = editor();
      const depth = doc.history().undoDepth;
      const drawn = await recordOf();
      const fits = st().fitNonce;
      if (how === "opened") putOpened(store, drawn, { x: 0, y: 0 }, true);
      else if (how === "dropped") putPointed(store, drawn, { x: 0, y: 0 }, "add structure");
      else await putSeveral(st, [{ kind: "record", name: "one.doodle", drawn }], { x: 0, y: 0 }, { texts: () => {}, failed: () => {}, ask: async () => null });
      const { model, captions, arrows, shapes, relations } = st();
      expect([model.atoms.length, model.bonds.length, captions.length, arrows.length, shapes.length, relations.length], how).toEqual([5, 4, 2, 1, 1, 1]);
      // (as it lies in the file: no Clean-up - each atom from the first, its bonds as long and pointing as they did)
      const [a0] = model.atoms;
      const places = drawing().atoms;
      model.atoms.forEach((a, i) => {
        expect(a.x - a0.x).toBeCloseTo(places[i].x, 6);
        expect(a.y - a0.y).toBeCloseTo(places[i].y, 6);
      });
      // (the wedge narrow where the file has it, the label's side and its letters as given)
      expect(model.bonds[1]).toMatchObject({ stereo: "up", narrow: model.atoms[1].id });
      // (the electron arrow from the bond the file has it on, whose number an atom has too)
      expect(relations[0].ends).toEqual([{ bond: model.bonds[2].id }, { atom: model.atoms[3].id }]);
      expect(model.atoms[2]).toMatchObject({ el: "OTBS", labelSide: "left" });
      expect(model.atoms[4].el).toBe("Zz9");
      // (words by the file's bond over this workspace's: 10 pt beside bonds of 28.8 pt; those given no size, by the file's labels)
      const ratio = bondPtOf(st().docStyle) / 28.8;
      expect(captions[0].size).toBeCloseTo(10 * ratio, 1);
      expect(captions[1].size ?? labelPtOf(st().docStyle)).toBeCloseTo(20 * ratio, 1);
      expect(st().sel.atoms.size).toBe(5);
      if (how === "opened") expect(st().fitNonce).toBe(fits + 1);
      expect(doc.history().undoDepth).toBe(depth + 1);
      doc.undo();
      expect([st().model.atoms.length, st().captions.length, st().arrows.length, st().shapes.length, st().relations.length]).toEqual([0, 0, 0, 0, 0]);
      doc.redo();
      expect(st().model.atoms.length).toBe(5);
    }
  });

  it("has the pictures its reader hands over where the file has them, opened, dropped, or what a canvas starts with", async () => {
    const png = pngBytes(3);
    const picture = { id: 1, x: 12, y: -4, w: 3, h: 2, media: "image/png", bytes: png.length };
    for (const how of ["opened", "dropped", "a canvas starts with it"] as const) {
      const { doc, store, st } = editor();
      answer = { drawing: drawing({ pictures: [picture, { ...picture, id: 2, turn: 0.25 }] }) };
      parts = [...partLines(1, png), ...partLines(2, png)];
      const drawn = await recordOf();
      expect(notices(), how).toEqual([]);
      if (how === "opened") putOpened(store, drawn, { x: 0, y: 0 }, true);
      else if (how === "dropped") putPointed(store, drawn, { x: 0, y: 0 }, "add structure");
      else openGiven(store, drawn);
      const { model, pictures } = st();
      expect(pictures.map((p) => [p.name, p.media, p.px, p.turn ?? 0]), how).toEqual([["one.doodle 1", "image/png", [1, 1], 0], ["one.doodle 2", "image/png", [1, 1], 0.25]]);
      expect(pictureBytes(pictures[0].sha256)).toEqual(png);
      // (as it lies to the first atom in the file, and as large)
      expect([pictures[0].x - model.atoms[0].x, pictures[0].y - model.atoms[0].y, pictures[0].w, pictures[0].h].map((n) => Math.round(n * 1e6) / 1e6)).toEqual([12, -4, 3, 2]);
      if (how === "a canvas starts with it") continue;
      doc.undo();
      expect(st().pictures).toEqual([]);
    }
  });

  it("opens a file that holds pictures alone, and keeps room for a picture as for the rest", async () => {
    const png = pngBytes(4);
    answer = { drawing: drawing({ atoms: [], bonds: [], captions: [], arrows: [], shapes: [], relations: [], pictures: [{ id: 1, x: 0, y: 0, w: 6, h: 4, media: "image/png", bytes: png.length }] }) };
    parts = partLines(1, png);
    const drawn = await recordOf();
    expect(drawnFoot(drawn, { x: 0, y: 0 }, ACS_1996)).toEqual({ x0: -3, y0: -2, x1: 3, y1: 2 });
    const { store, st } = editor();
    putOpened(store, drawn, { x: 0, y: 0 }, true);
    putOpened(store, drawn, { x: 0, y: 0 }, true);
    const [a, b] = st().pictures;
    expect(Math.abs(a.x - b.x) >= a.w || Math.abs(a.y - b.y) >= a.h).toBe(true);
  });

  it("says how many pictures did not come as they were said, with what else is damaged, the rest opened", async () => {
    const png = pngBytes(5);
    const picture = { id: 1, x: 0, y: 0, w: 1, h: 1, media: "image/png", bytes: png.length };
    answer = { drawing: drawing({ pictures: [picture, { ...picture, id: 2 }] }) };
    parts = partLines(1, png);
    expect((await recordOf()).pictures).toHaveLength(1);
    expect(notices()).toEqual([{ title: "Part of the file left out", text: "Damaged in the file, and left out: 1 picture. The rest of one.doodle opened." }]);
    parts = [];
    const drawn = await recordOf();
    expect([drawn.atoms.length, drawn.pictures]).toEqual([5, undefined]);
    expect(notices().map((n) => n.text)).toContain("Damaged in the file, and left out: 2 pictures. The rest of one.doodle opened.");
  });

  it("opened onto a page with something on it, goes beside it, the view not fitted anew", async () => {
    const { store, st } = editor();
    // (a record of Meno's own, opened: the view left as it is, as before)
    const before = st().fitNonce;
    putOpened(store, await recordOf(), { x: 0, y: 0 });
    expect(st().fitNonce).toBe(before);
    const fits = st().fitNonce;
    putOpened(store, await recordOf(), { x: 0, y: 0 }, true);
    const [first, second] = [st().model.atoms.slice(0, 5), st().model.atoms.slice(5)];
    const span = (l: typeof first) => [Math.min(...l.map((a) => a.x)), Math.max(...l.map((a) => a.x)), Math.min(...l.map((a) => a.y)), Math.max(...l.map((a) => a.y))];
    const [a, b] = [span(first), span(second)];
    expect(a[1] < b[0] || b[1] < a[0] || a[3] < b[2] || b[3] < a[2]).toBe(true);
    expect(st().fitNonce).toBe(fits);
  });

  it("parts far apart are put as one block, clear of what lies there: a ring and a circle, never either side of a molecule", async () => {
    /** A six-ring about (x, 0), its atoms from `from`. */
    const ring = (x: number, from: number) => ({
      atoms: Array.from({ length: 6 }, (_, i) => ({ id: from + i, x: x + 1.8 * Math.sin((i * Math.PI) / 3), y: 1.8 * Math.cos((i * Math.PI) / 3), el: "C" })),
      bonds: Array.from({ length: 6 }, (_, i) => ({ id: from + i, a: from + i, b: from + ((i + 1) % 6), order: 1 })),
    });
    const bare = { captions: [], arrows: [], shapes: [], relations: [] };
    answer = { drawing: drawing({ ...bare, ...ring(0, 1) }) };
    const there = await recordOf();
    // (a drawing whose bonds are of another printed length too: its block measured as the page has it)
    for (const bondPt of [28.8, 14.4]) {
      answer = { drawing: drawing({ ...bare, bondPt, ...ring(0, 1), shapes: [{ id: 1, kind: "ellipse", x0: 7.8, y0: -1.2, x1: 10.2, y1: 1.2 }] }) };
      const drawn = await recordOf();
      for (const how of ["opened", "among several"] as const) {
        const { store, st } = editor();
        putOpened(store, there, { x: 0, y: 0 });
        const theirs = st().model.atoms;
        if (how === "opened") putOpened(store, drawn, { x: 0, y: 0 }, true);
        else await putSeveral(st, [{ kind: "record", name: "one.doodle", drawn, given: true }], { x: 0, y: 0 }, { texts: () => {}, failed: () => {}, ask: async () => null });
        const mine = st().model.atoms.slice(6);
        const [circle] = st().shapes;
        const xs = [...mine.map((a) => a.x), circle.x0, circle.x1];
        const ys = [...mine.map((a) => a.y), circle.y0, circle.y1];
        const apart = theirs.every((a) => a.x < Math.min(...xs) || a.x > Math.max(...xs)) || theirs.every((a) => a.y < Math.min(...ys) || a.y > Math.max(...ys));
        expect(apart, `${how}, ${bondPt}`).toBe(true);
        // (and the two stand as they did to each other: the circle's middle 9 from the ring's, five bonds of the ring's own)
        const bond = Math.hypot(mine[1].x - mine[0].x, mine[1].y - mine[0].y);
        const middle = mine.reduce((s, a) => s + a.x / 6, 0);
        expect(((circle.x0 + circle.x1) / 2 - middle) / bond, `${how}, ${bondPt}`).toBeCloseTo(5, 6);
      }
    }
  });

  it("a drawing of an earlier form is brought to this Meno's by the record's own converters", async () => {
    // (a phosphine's pair lent to a metal, kept as a plain bond by form 3: a coordination bond since)
    const lent = {
      atoms: [{ id: 1, x: 0, y: 0, el: "Pd" }, { id: 2, x: 1.8, y: 0, el: "P" }, { id: 3, x: 3.6, y: 0, el: "C" }, { id: 4, x: 1.8, y: 1.8, el: "C" }, { id: 5, x: 1.8, y: -1.8, el: "C" }],
      bonds: [{ id: 11, a: 1, b: 2, order: 1 }, { id: 12, a: 2, b: 3, order: 1 }, { id: 13, a: 2, b: 4, order: 1 }, { id: 14, a: 2, b: 5, order: 1 }],
      captions: [],
      arrows: [],
      shapes: [],
      relations: [],
    };
    const coordinated = async (version: number) => {
      answer = { drawing: { ...drawing(lent), version } };
      return (await recordOf()).bonds.map((x) => x.coordination === true);
    };
    expect(await coordinated(3)).toEqual([true, false, false, false]);
    expect(await coordinated(currentForm(RECORD))).toEqual([false, false, false, false]);
  });

  it("a calculation's geometry beside the drawing is not looked at", async () => {
    answer = { drawing: drawing(), atoms: ["O"], frames: [[0, 0, 0]] };
    const drawn = await recordOf();
    expect(drawn.molecules3d).toBeUndefined();
    expect(drawn.atoms).toHaveLength(5);
  });
});

describe("why none of a file is taken, in words", () => {
  it("no drawing, one that does not read, one of a newer form, one too large", async () => {
    answer = { atoms: ["O"], frames: [[0, 0, 0]] };
    expect(await whyNot()).toBe("Doodle files found no drawing in one.doodle.");
    const unread = "one.doodle: Doodle files gave a drawing this Meno does not read.";
    for (const more of [{ version: currentForm(RECORD) + 1 }, { bondPt: 0 }, { bonds: [{ id: 1, a: 1, b: 9, order: 1 }] }, { format: "a page" }]) {
      answer = { drawing: drawing(more) };
      expect(await whyNot()).toBe(unread);
    }
    answer = { drawing: drawing({ pluses: new Array(10_001).fill(0) }) };
    expect(await whyNot()).toBe("one.doodle: Doodle files gave a drawing too large for Meno: more than 10,000 things of a kind.");
    expect(notices()).toEqual([]);
  });

  it("its plugin not added: which would read it, to add", async () => {
    added = ["meno"];
    registerKinds([], MANIFESTS);
    const read = await readOne(file());
    expect(read).toMatchObject({ kind: "failed", error: { message: "one.doodle (Doodle page): Doodle files would read it.", suggest: ["doodle"] } });
    expect(asked).toEqual([]);
  });

  it("a plugin of the first contract gives no drawing: what it says of one is not taken, its file read as an output as before", async () => {
    install(manifest({ contract: 1 }));
    registerKinds(MANIFESTS);
    const kind = await kindOfFile("one.doodle", TEXT);
    expect(kind).toMatchObject({ id: "doodle-page", output: {} });
    expect(kind).not.toHaveProperty("drawing");
    expect(await whyNot()).toContain("holds no geometry for its molecule");
    answer = { drawing: drawing(), atoms: ["O", "H"], frames: [[0, 0, 0, 0.96, 0, 0]] };
    const read = await readOne(file());
    expect(read).toMatchObject({ kind: "structure", result: { model: { atoms: [] }, molecules3d: [{ atoms: [{ el: "O" }, { el: "H" }] }] } });
  });
});

describe("aromatic bonds and stated hydrogens, on the page", () => {
  /** A ring of aromatic bonds through atoms of these elements. */
  const ring = (...els: string[]) => ({
    captions: [],
    arrows: [],
    shapes: [],
    relations: [],
    atoms: els.map((el, i) => ({ id: i + 1, x: 1.8 * Math.sin((2 * Math.PI * i) / els.length), y: 1.8 * Math.cos((2 * Math.PI * i) / els.length), el })),
    bonds: els.map((_, i) => ({ id: i + 1, a: i + 1, b: ((i + 1) % els.length) + 1, order: 4 })),
  });
  const put = async (d: object) => {
    answer = { drawing: drawing(d), notCarried: [] };
    const { store, st } = editor();
    putOpened(store, await recordOf(), { x: 0, y: 0 }, true);
    return st().model;
  };

  it("a ring settled says nothing; one no single and double bonds fit is drawn single, and said in the corner", async () => {
    expect((await put(ring("C", "C", "C", "C", "C", "C"))).bonds.filter((b) => b.order === 2)).toHaveLength(3);
    expect(notices()).toEqual([]);
    expect((await put(ring("C", "C", "C", "C", "C"))).bonds.map((b) => b.order)).toEqual([1, 1, 1, 1, 1]);
    expect(notices()).toEqual([{ title: "Part of the file drawn otherwise", text: "Drawn as the nearest there is: 5 aromatic bonds as single bonds. The rest of one.doodle opened." }]);
  });

  it("an imidazole whose H the file does not place: said on the N it is drawn on, with the other, as of a MOL file", async () => {
    const { atoms, bonds } = await put(ring("N", "C", "N", "C", "C"));
    const marked = atoms.filter((a) => a.unsure);
    expect(marked).toHaveLength(1);
    expect(marked[0].unsure).toEqual({ said: [H_CHOSEN_SAID], as: atomAs(marked[0], bonds), or: atoms.filter((a) => a.el === "N" && a !== marked[0]).map((a) => a.id) });
    expect(notices()).toEqual([]);
  });

  it("a carbon of two bonds stated to carry one H keeps it on the page, one stated with two is as any CH2", async () => {
    const chain = (hydrogens: number) => ({ ...ring(), atoms: [0, 1, 2].map((i) => ({ id: i + 1, x: 1.56 * i, y: 0.9 * (i % 2), el: "C", ...(i === 1 ? { hydrogens } : {}) })), bonds: [1, 2].map((i) => ({ id: i, a: i, b: i + 1, order: 1 })) });
    expect((await put(chain(1))).atoms.map((a) => a.valence)).toEqual([undefined, 3, undefined]);
    expect((await put(chain(2))).atoms.map((a) => a.valence)).toEqual([undefined, undefined, undefined]);
    expect(notices()).toEqual([]);
  });
});

describe("words given by where they start, on the page", () => {
  /** Words from (4, 3), put down beside an atom at the origin; and each of their lines as drawn: the first letter's pen, on its baseline, from that atom. */
  const linesOf = async (words: object, bondPt?: number) => {
    answer = { drawing: drawing({ atoms: [{ id: 1, x: 0, y: 0, el: "Cl" }], bonds: [], arrows: [], shapes: [], relations: [], captions: [{ id: 5, start: { x: 4, y: 3 }, ...words }], ...(bondPt ? { bondPt } : {}) }), notCarried: [] };
    const { store, st } = editor();
    putOpened(store, await recordOf(), { x: 20, y: -7 }, true);
    const [c] = st().captions;
    const opts = editorLayoutOptions(styleOf(st().docStyle));
    const set = labelSetOf(opts);
    const lines = new Map<number, { x: number; y: number }>();
    for (const t of wordsSet(c, opts, set).items) {
      const run = placeLabel(t, wordsFontPx(c, opts), wordsLabelSet(c, set))[0];
      if (!lines.has(t.y) || run.x < lines.get(t.y)!.x) lines.set(t.y, { x: run.x - st().model.atoms[0].x, y: run.y - st().model.atoms[0].y });
    }
    return { c, st, lines: [...lines.entries()].sort((a, b) => b[0] - a[0]).map(([, p]) => p) };
  };
  /** (4, 3) of the file as the workspace has it: at its own bond's length. */
  const same = (st: { docStyle: Parameters<typeof bondPtOf>[0] }) => bondPtOf(st.docStyle);
  const near = (p: { x: number; y: number }, x: number, y: number) => {
    expect(p.x).toBeCloseTo(x, 6);
    expect(p.y).toBeCloseTo(y, 6);
  };

  it("one line, two lines, a size of its own, lines to the right or centred: the first begins there", async () => {
    const bondPt = same(editor().st());
    for (const words of [{ text: "Made up" }, { text: "Made up", size: 24 }, { text: "Made up words\nand", align: "left" }, { text: "Made\nup words here", align: "right" }, { text: "Made\nup words here" }, { text: "Made up words here and there", width: 4, align: "left" }, { text: "Made\tup\nof\tcells", grid: {} }]) {
      const { lines } = await linesOf(words, bondPt);
      near(lines[0], 4, 3);
      for (const l of lines.slice(1)) expect(l.y).toBeLessThan(3);
    }
    const right = (await linesOf({ text: "Made\nup words here", align: "right" }, bondPt)).lines;
    expect(right[1].x).toBeLessThan(4 - 1);
    expect(notices()).toEqual([]);
  });

  it("a line that begins with spaces begins as far in, on the page, in a copy and in a saved workspace alike", async () => {
    const bondPt = same(editor().st());
    const text = "e. CrCl2\n    CHI3";
    const { c, st, lines } = await linesOf({ text, align: "left" }, bondPt);
    const opts = editorLayoutOptions(styleOf(st().docStyle));
    const space = wordSpace(wordsFontPx(c, opts), wordsLabelSet(c, labelSetOf(opts)));
    near(lines[0], 4, 3);
    expect(lines[1].x).toBeCloseTo(4 + 4 * space, 6);
    // (the first line itself begun so: its spaces where the file begins them, its letters after them)
    const first = await linesOf({ text: "  CHI3\nTHF", align: "left" }, bondPt);
    near(first.lines[0], 4 + 2 * space, 3);
    expect(first.lines[1].x).toBeCloseTo(4, 6);
    st().selectAll();
    const inks = (d: Pick<Drawn, "captions">) => wordsSet(d.captions![0], opts, labelSetOf(opts)).items.map((t) => t.x - d.captions![0].x);
    const page = inks(st());
    expect(inks(readRecord(recordText(partTaken(st())!.part))!)).toEqual(page.map((x) => expect.closeTo(x, 9)));
    expect(inks(readWorkspace(workspaceText(st()))!.drawn)).toEqual(page.map((x) => expect.closeTo(x, 9)));
  });

  it("from a file whose bond is printed longer: at the same place among its parts, its size by the same ratio", async () => {
    const bondPt = 2 * same(editor().st());
    const { c, lines, st } = await linesOf({ text: "Made up", size: 24 }, bondPt);
    near(lines[0], 4, 3);
    expect(c.size).toBeCloseTo(12, 6);
    expect(st()).not.toHaveProperty("starts");
    expect(c).not.toHaveProperty("start");
  });
});

describe("what of a file is not on the page as the file has it", () => {
  it("is said once, in the corner, by what the reader calls it and what Meno dropped", async () => {
    answer = {
      drawing: drawing({ pluses: [{ id: 1 }], slides: [{}] }),
      notCarried: [{ what: "spectra", count: 2, how: "left-out" }, { what: "<b>half</b> arrows", count: 3, how: "nearly", as: "plain arrows" }, { what: "text", count: 1, how: "damaged" }],
    };
    await recordOf();
    expect(notices()).toEqual([
      {
        title: "Part of the file left out",
        text: "Left out: 2 spectra, 1 plus sign and 1 thing no drawing holds. Drawn as the nearest there is: 3 <b>half</b> arrows as plain arrows. Damaged in the file, and left out: 1 text. The rest of one.doodle opened.",
      },
    ]);
  });

  it("names five, then how many more", () => {
    const list = Array.from({ length: 7 }, (_, i) => ({ what: `kind ${i + 1}`, count: 1, how: "left-out" as const }));
    const none = { things: {}, details: 0, foreign: 0 };
    expect(notAsInFile("a.doodle", none, { list, more: 3 })?.text).toBe("Left out: 1 kind 1, 1 kind 2, 1 kind 3, 1 kind 4, 1 kind 5 and 5 more. The rest of a.doodle opened.");
    expect(notAsInFile("a.doodle", none, { list: [], more: 0 })).toBeNull();
    expect(notAsInFile("a.doodle", none, { list: [{ what: "wavy wedges", count: 1, how: "nearly" }], more: 0 })).toEqual({ title: "Part of the file drawn otherwise", text: "Drawn as the nearest there is: 1 wavy wedges. The rest of a.doodle opened." });
  });
});

describe("what a reader drew nearly, on the thing it is of", () => {
  const near = (what: string, on: object, more: object = {}) => ({ what, count: 1, how: "nearly", as: "a plain one", on, ...more });
  const put = async (...notCarried: object[]) => {
    answer = { drawing: drawing(), notCarried };
    const e = editor();
    putOpened(e.store, await recordOf(), { x: 0, y: 0 }, true);
    const model = () => e.st().model;
    /** What each structure's mark says, by how many atoms it has. */
    const marks = () => structureNotesOf(model()).map((n) => structureNoteSays(n, "").warnings);
    const bond = (between: [number, number]) => model().bonds.find((b) => b.a === model().atoms[between[0]].id && b.b === model().atoms[between[1]].id)!;
    return { ...e, model, marks, bond };
  };
  const WAVY = "From one.doodle: 1 odd bond as a plain one.";

  it("a bond: its structure's mark says it, the corner too - though the bonds were numbered anew, their ids being atoms' as well", async () => {
    const { marks, model, bond } = await put(near("odd bond", { bonds: [3] }));
    expect(marks()).toEqual([[WAVY]]);
    expect(model().bonds.filter((b) => b.nearly)).toEqual([bond([1, 3])]);
    expect(notices()).toEqual([{ title: "Part of the file drawn otherwise", text: "Drawn as the nearest there is: 1 odd bond as a plain one. The rest of one.doodle opened." }]);
  });

  it("goes as that part is edited, and an undo brings it back; an edit elsewhere, a move or a colour leaves it", async () => {
    const { marks, bond, st, doc } = await put(near("odd bond", { bonds: [3] }));
    const key = nearlyKey(st().model);
    st().setBondOrder(bond([0, 1]).id, 2);
    st().colourParts({ atoms: st().model.atoms.map((a) => a.id), bonds: st().model.bonds.map((b) => b.id) }, "color", "#123456");
    doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 3 })) } }));
    expect(marks()).toEqual([[WAVY]]);
    expect(nearlyKey(st().model)).toBe(key);
    st().setBondOrder(bond([1, 3]).id, 2);
    expect(marks()).toEqual([]);
    expect(nearlyKey(st().model)).not.toBe(key);
    doc.undo();
    expect(marks()).toEqual([[WAVY]]);
  });

  it("an entry of several parts goes with any one of them, changed or deleted; another entry stays, and one mark says all", async () => {
    const { marks, bond, model, doc } = await put(near("odd bonds", { bonds: [1, 3] }, { count: 2, as: "plain ones" }), near("odd atom", { atoms: [5] }));
    const [both, atom] = ["From one.doodle: 2 odd bonds as plain ones.", "From one.doodle: 1 odd atom as a plain one."];
    expect(marks()).toHaveLength(1);
    expect(new Set(marks()[0])).toEqual(new Set([both, atom]));
    const { id, b: end } = bond([0, 1]);
    doc.edit("delete", (d) => ({ ...d, model: { atoms: d.model.atoms.filter((a) => a.id !== model().atoms[0].id), bonds: d.model.bonds.filter((x) => x.id !== id) } }));
    expect(end).toBeDefined();
    expect(marks()).toEqual([[atom]]);
    doc.undo();
    expect(new Set(marks()[0])).toEqual(new Set([both, atom]));
  });

  it("words, an arrow and a shape each say it themselves; more than one thing in an entry, no count", async () => {
    const { st, doc, marks } = await put(near("odd things", { captions: [1], arrows: [1], shapes: [1] }, { count: 7, as: undefined }));
    const line = ["From one.doodle: odd things, drawn as the nearest there is."];
    const says = () => {
      const { captions: [c], arrows: [a], shapes: [s] } = st();
      return [nearlyOfThing(c.nearly, () => captionNow(c)), nearlyOfThing(a.nearly, () => arrowNow(a)), nearlyOfThing(s.nearly, () => shapeNow(s))];
    };
    expect(says()).toEqual([line, line, line]);
    expect(marks()).toEqual([]);
    st().setArrowForm([st().arrows[0].id], { color: "#00ff00" });
    expect(says()).toEqual([line, line, line]);
    st().setArrowForm([st().arrows[0].id], { dash: true });
    expect(says()).toEqual([line, [], line]);
    doc.edit("write", (d) => ({ ...d, captions: d.captions!.map((c, i) => (i ? c : { ...c, text: "other words" })) }));
    expect(says()).toEqual([[], [], line]);
    doc.undo();
    doc.undo();
    expect(says()).toEqual([line, line, line]);
  });

  it("said to have been checked, it goes in one step, and an undo brings it back", async () => {
    const { st, doc, marks, model } = await put(near("odd bond", { bonds: [3] }), near("odd words", { captions: [1] }), near("odd arrow", { arrows: [1] }), near("odd shape", { shapes: [1] }));
    const all = [{ atoms: new Set(model().atoms.map((a) => a.id)) }, { kind: "caption", id: st().captions[0].id }, { kind: "arrow", id: st().arrows[0].id }, { kind: "shape", id: st().shapes[0].id }] as const;
    for (const at of all) {
      const depth = doc.history().undoDepth;
      expect(nearlySaid(st(), at)).toBe(true);
      st().setNearlyChecked(at);
      expect([nearlySaid(st(), at), doc.history().undoDepth]).toEqual([false, depth + 1]);
      // (nothing more to say: no step)
      st().setNearlyChecked(at);
      expect(doc.history().undoDepth).toBe(depth + 1);
      doc.undo();
      expect(nearlySaid(st(), at)).toBe(true);
    }
    expect(marks()).toEqual([[WAVY]]);
  });

  it("is saved with the page and opened with it, and goes with a copy", async () => {
    const { st, store } = await put(near("odd bond", { bonds: [3] }), near("odd words", { captions: [1] }), near("odd arrow", { arrows: [1] }), near("odd shape", { shapes: [1] }));
    const kept = (d: Pick<Drawn, "atoms" | "bonds" | "captions" | "arrows" | "shapes">) => [d.bonds, d.captions!, d.arrows!, d.shapes!].map((l) => (l as { nearly?: { what: string }[] }[]).flatMap((x) => x.nearly?.map((n) => n.what) ?? []));
    const each = [["odd bond"], ["odd words"], ["odd arrow"], ["odd shape"]];
    const ws = readWorkspace(workspaceText(st()))!;
    expect(kept(ws.drawn)).toEqual(each);
    expect(structureNotesOf(ws.drawn).map((n) => n.nearly)).toEqual([[WAVY]]);
    st().selectAll();
    const copy = readRecord(recordText(partTaken(st())!.part))!;
    expect(kept(copy)).toEqual(each);
    store.getState().pasteModel(copy);
    expect(structureNotesOf(st().model).map((n) => n.nearly)).toEqual([[WAVY], [WAVY]]);
    // (what does not read as one is let go, the thing kept)
    const odd = JSON.parse(recordText(copy)) as Drawn;
    (odd.bonds[0] as { nearly?: unknown }).nearly = [{ from: 3 }, null, "x"];
    expect(readRecord(JSON.stringify(odd))!.bonds[0]).not.toHaveProperty("nearly");
  });

  describe("an arrow tied for a curved one, and handwriting", () => {
    const CURVED = "From one.doodle: 1 curved arrow as an electron-pushing arrow tied to what lies under its ends.";
    const WRITTEN = "From one.doodle: 1 odd line as a plain one.";
    const open = async () => {
      const inks = [{ id: 1, pen: "pen", width: 0, strokes: [{ points: [4, 4, 0.5, 5, 5, 0.5, 6, 4, 0.5] }] }];
      answer = { drawing: drawing({ inks, relations: [], curvedArrows: [{ id: 1, from: { x: 0.9, y: 0 }, to: { x: 2.7, y: -1.56 }, through: { x: 2.4, y: 0.4 } }] }), notCarried: [near("odd line", { inks: [1] })] };
      const e = editor();
      putOpened(e.store, await recordOf(), { x: 0, y: 0 }, true);
      const says = () => [e.st().relations.map((r) => nearlyOfThing(r.nearly, () => relationNow(r))), e.st().inks.map((k) => nearlyOfThing(k.nearly, () => inkNow(k)))];
      return { ...e, says };
    };

    it("each says it, and the corner both", async () => {
      const { says, st } = await open();
      expect(says()).toEqual([[[CURVED]], [[WRITTEN]]]);
      expect(st().relations[0]).toMatchObject({ kind: "electrons", ends: [{ bond: st().model.bonds[0].id }, { atom: st().model.atoms[3].id }] });
      expect(notices()).toEqual([{ title: "Part of the file drawn otherwise", text: "Drawn as the nearest there is: 1 odd line as a plain one and 1 curved arrow as an electron-pushing arrow tied to what lies under its ends. The rest of one.doodle opened." }]);
    });

    it("goes as the thing is changed, not as it is moved, bent or coloured, and an undo brings it back", async () => {
      const { says, st, doc } = await open();
      const [push, ink] = [st().relations[0].id, st().inks[0].id];
      st().updatePush(push, { bend: { along: 0.5, out: -0.4 } });
      doc.edit("colour", (d) => ({ ...d, relations: d.relations!.map((r) => ({ ...r, color: "#00ff00" })), inks: d.inks!.map((k) => ({ ...k, color: "#00ff00", strokes: k.strokes.map((s) => ({ ...s, points: s.points.map((p) => p / 2) })) })) }));
      expect(says()).toEqual([[[CURVED]], [[WRITTEN]]]);
      // (its head made half; put on another atom, though as much an atom; written on)
      st().updatePush(push, { half: true });
      expect(says()).toEqual([[[]], [[WRITTEN]]]);
      doc.undo();
      st().updatePush(push, { to: { atom: st().model.atoms[4].id } });
      expect(says()).toEqual([[[]], [[WRITTEN]]]);
      doc.undo();
      doc.edit("write", (d) => ({ ...d, inks: d.inks!.map((k) => (k.id === ink ? { ...k, strokes: [...k.strokes, { points: [0, 0, 1] }] } : k)) }));
      expect(says()).toEqual([[[CURVED]], [[]]]);
      doc.undo();
      expect(says()).toEqual([[[CURVED]], [[WRITTEN]]]);
    });

    it("said to have been checked, it goes in one step, and an undo brings it back", async () => {
      const { st, doc } = await open();
      for (const at of [{ kind: "push", id: st().relations[0].id }, { kind: "ink", id: st().inks[0].id }] as const) {
        const depth = doc.history().undoDepth;
        expect(nearlySaid(st(), at)).toBe(true);
        st().setNearlyChecked(at);
        expect([nearlySaid(st(), at), doc.history().undoDepth]).toEqual([false, depth + 1]);
        doc.undo();
        expect(nearlySaid(st(), at)).toBe(true);
      }
    });

    it("is saved with the page and opened with it, and goes with a copy", async () => {
      const { st, store, says } = await open();
      const kept = (d: Pick<Drawn, "relations" | "inks">) => [d.relations!.map((r) => nearlyOfThing(r.nearly, () => relationNow(r))), d.inks!.map((k) => nearlyOfThing(k.nearly, () => inkNow(k)))];
      expect(kept(readWorkspace(workspaceText(st()))!.drawn)).toEqual([[[CURVED]], [[WRITTEN]]]);
      st().selectAll();
      const copy = readRecord(recordText(partTaken(st())!.part))!;
      expect(kept(copy)).toEqual([[[CURVED]], [[WRITTEN]]]);
      store.getState().pasteModel(copy);
      expect(says()).toEqual([[[CURVED], [CURVED]], [[WRITTEN], [WRITTEN]]]);
    });
  });

  it("no picture and no structure file holds anything of it", async () => {
    const { st } = await put(near("odd bond", { bonds: [3] }), near("odd words", { captions: [1] }), near("odd arrow", { arrows: [1] }), near("odd shape", { shapes: [1] }));
    st().selectAll();
    const { part } = partTaken(st())!;
    const without: Drawn = { ...part, atoms: part.atoms.map(nearlyOff), bonds: part.bonds.map(nearlyOff), captions: part.captions!.map(nearlyOff), arrows: part.arrows!.map(nearlyOff), shapes: part.shapes!.map(nearlyOff) };
    expect(recordText(part)).not.toBe(recordText(without));
    const look = { aromaticEnabled: false, aromaticRings: {} };
    expect(drawingSvg(part, look, ACS_1996)).toBe(drawingSvg(without, look, ACS_1996));
    expect(drawingSvg(part, look, ACS_1996)).not.toContain("one.doodle");
    const molfile = (d: Drawn) => writeMolfile(d, { title: "t", version: "V2000" });
    expect(molfile(part).replace(/^.*\n.*\n/, "")).toBe(molfile(without).replace(/^.*\n.*\n/, ""));
  });

  it("naming nothing there, or left out or damaged, marks nothing, and the drawing is as it was", async () => {
    const { marks, st } = await put(near("odd bond", { bonds: [99], atoms: [77], captions: [55], arrows: ["1"], pluses: [1] }), near("odd bond", {}), near("odd bond", { bonds: [3] }, { how: "left-out" }), near("odd bond", { bonds: [3] }, { how: "damaged" }));
    expect(marks()).toEqual([]);
    expect(JSON.stringify([st().model, st().captions, st().arrows, st().shapes])).not.toContain("nearly");
    expect(nearlyKey(st().model)).toBe("");
    expect(st().model.bonds).toHaveLength(4);
  });

  it("bonds Meno drew single itself, of a ring that cannot have its double bonds, are said by the ring's mark", async () => {
    const ids = [1, 2, 3, 4, 5];
    answer = { drawing: drawing({ atoms: ids.map((id) => ({ id, x: 2 * Math.cos(id * 1.2566), y: 2 * Math.sin(id * 1.2566), el: "C" })), bonds: ids.map((id) => ({ id, a: id, b: (id % 5) + 1, order: 4 })), relations: undefined }) };
    const e = editor();
    putOpened(e.store, await recordOf(), { x: 0, y: 0 }, true);
    expect(structureNotesOf(e.st().model).map((n) => n.nearly)).toEqual([["From one.doodle: 5 aromatic bonds as single bonds."]]);
  });
});

describe("what a file's brackets say, on the page", () => {
  /** A chain of `els`, drawn in a zigzag, with `groups` in brackets, its atoms numbered from 1; and one pair of brackets, 9. */
  const chain = (els: readonly string[], groups: readonly object[], more: { atoms?: object[]; bonds?: object[] } = {}) =>
    drawing({
      atoms: [...els.map((el, i) => ({ id: i + 1, x: i * 1.56, y: (i % 2) * 0.9, el })), ...(more.atoms ?? [])],
      bonds: [...els.slice(1).map((_, i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 })), ...(more.bonds ?? [])],
      captions: [], arrows: [], relations: [],
      shapes: [{ id: 9, kind: "brackets", x0: 0.5, y0: -1, x1: 4, y1: 2 }],
      groups,
    });
  const put = async (d: object) => {
    answer = { drawing: d };
    const e = editor();
    putOpened(e.store, await recordOf(), { x: 0, y: 0 }, true);
    return e.st();
  };
  const modelOf = async (els: readonly string[], groups: readonly object[], more?: { atoms?: object[]; bonds?: object[] }) => (await put(chain(els, groups, more))).model;
  const formula = (m: Parameters<typeof formulaOfDrawn>[0]) => {
    const f = formulaOfDrawn(m);
    return f && formulaWritten(f);
  };
  /** What a compound is, by its SMILES drawn out whole. */
  const whole = (smiles: string) => identityOfDrawn(labelsDrawnOut(drawnFromSmiles(smiles))).text;
  /** The standard atomic weights the masses below are worked out with by hand. */
  const WEIGHT: Record<string, number> = { H: 1.008, C: 12.011, O: 15.999 };
  const mass = (m: Parameters<typeof formulaOfDrawn>[0]) => [...formulaOfDrawn(m)!.counts].reduce((sum, [el, n]) => sum + n * WEIGHT[el], 0);

  it("a unit of two carbons there three times: the compound of the six", async () => {
    // (HO-[CH2-CH2]3-OH, hexane-1,6-diol. C 3 x 2 = 6; H 3 x 4 + 2 = 14; O 2.
    //  6 x 12.011 + 14 x 1.008 + 2 x 15.999 = 72.066 + 14.112 + 31.998 = 118.176)
    for (const kind of ["unit", "times"]) {
      const st = await put(chain(["O", "C", "C", "O"], [{ id: 1, atoms: [2, 3], kind, count: "3", shapes: [9] }]));
      expect(formula(st.model)).toBe("C6H14O2");
      expect(mass(st.model)).toBeCloseTo(118.176, 3);
      expect(drawnSmiles(st.model)).toBe("OCCCCCCO");
      expect(st.shapes).toEqual([]);
    }
    expect(notices()).toEqual([]);
  });

  it("with n, a fraction, a nought, a range or no count: the state in which no formula is stated", async () => {
    for (const count of ["n", "1.5", "0", "2-5", undefined]) {
      const m = await modelOf(["O", "C", "C", "O"], [{ id: 1, atoms: [2, 3], kind: "unit", ...(count ? { count } : {}) }]);
      expect([formula(m), repeatsWhy(m), unitsDrawn(m)[0].count], count).toEqual([null, REPEATS_WHY.count, count ?? ""]);
    }
    for (const kind of ["monomer", "mer", "copolymer", "alternating", "random", "block", "crosslink", "graft", "modification", "anyPolymer"])
      expect(formula(await modelOf(["O", "C", "C", "O"], [{ id: 1, atoms: [2, 3], kind }])), kind).toBeNull();
  });

  it("head to tail, head to head, or not said which", async () => {
    // (CH3-[CH2-CHCl]2-CH3, the Cl on the third atom: C 2 + 2 x 2 = 6, H 2 x 3 + 2 x 3 = 12, Cl 2. Head to tail the two CHCl are apart, head to head they are joined)
    const pair = (joined?: string) => modelOf(["C", "C", "C", "C"], [{ id: 1, atoms: [2, 3, 5], kind: "unit", count: "2", ...(joined ? { joined } : {}) }], { atoms: [{ id: 5, x: 3.12, y: -1.8, el: "Cl" }], bonds: [{ id: 4, a: 3, b: 5, order: 1 }] });
    const [tail, head, either] = [await pair(), await pair("head-to-head"), await pair("either")];
    // (its formula is the same whichever way it is joined)
    expect([tail, head, either].map(formula)).toEqual(["C6H12Cl2", "C6H12Cl2", "C6H12Cl2"]);
    expect(identityOfStructure(tail).text).toBe(whole("CCC(Cl)CC(Cl)C"));
    expect(identityOfStructure(head).text).toBe(whole("CCC(Cl)C(Cl)CC"));
    expect(repeatsWhy(either)).toBe(REPEATS_WHY.ends);
  });

  it("a unit in a unit, its atoms listed in the outer one or not", async () => {
    // (CH3-[O-[CH2]3]2-OH: C 1 + 2 x 3 = 7; H 3 + 2 x 3 x 2 + 1 = 16; O 2 + 1 = 3)
    for (const outer of [[2, 3], [2]]) {
      const m = await modelOf(["C", "O", "C", "O"], [{ id: 1, atoms: [3], kind: "unit", count: "3", in: 2 }, { id: 2, atoms: outer, kind: "unit", count: "2" }]);
      expect(formula(m)).toBe("C7H16O3");
      expect(identityOfStructure(m).text).toBe(whole("COCCCOCCCO"));
    }
  });

  it("a component with its place, in its mixture: what is drawn is what there is", async () => {
    // (CH3-CH2-OH and H2O, each once: C2H8O2)
    const m = await modelOf(["C", "C", "O"], [{ id: 1, atoms: [1, 2, 3], kind: "component", order: 1, in: 3 }, { id: 2, atoms: [5], kind: "component", order: 2, in: 3 }, { id: 3, atoms: [1, 2, 3, 5], kind: "mixture" }], { atoms: [{ id: 5, x: 9, y: 0, el: "O" }] });
    expect(formula(m)).toBe("C2H8O2");
    const water = m.atoms[3].sgroups!;
    expect(water.map((g) => [g.type, g.componentNumber])).toEqual([["COM", 2], ["MIX", undefined]]);
    expect(water[0].parent).toBe(water[1].id);
  });

  it("all of a structure, and a label with all it stands for", async () => {
    // (three waters; two of CH3-O-Si(CH3)2-C(CH3)3: C 2 x 7 = 14, H 2 x 18 = 36, O 2, Si 2)
    expect(drawnSmiles(await modelOf(["O"], [{ id: 1, atoms: [1], kind: "times", count: "3" }]))).toBe("O.O.O");
    const labelled = await modelOf(["C", "OTBS"], [{ id: 1, atoms: [1, 2], kind: "times", count: "2" }]);
    expect(formula(labelsDrawnOut(labelled))).toBe("C14H36O2Si2");
  });

  it("what cannot be repeated as it is drawn is said in Meno's own words, and given no formula", async () => {
    // (a carbon three bonds leave; two units with an atom in common; one bond out alone)
    const three = await modelOf(["C", "C", "C"], [{ id: 1, atoms: [2], kind: "times", count: "2" }], { atoms: [{ id: 4, x: 1.56, y: 2.7, el: "C" }], bonds: [{ id: 3, a: 2, b: 4, order: 1 }] });
    const shared = await modelOf(["C", "C", "C", "C", "C"], [{ id: 1, atoms: [2, 3], kind: "unit", count: "2" }, { id: 2, atoms: [3, 4], kind: "unit", count: "3" }]);
    const end = await modelOf(["C", "C", "C"], [{ id: 1, atoms: [3], kind: "unit", count: "2" }]);
    for (const m of [three, shared, end]) expect([repeatsWhy(m), formula(m)]).toEqual([REPEATS_WHY.joined, null]);
  });

  it("a group that does not read is said in the corner, its brackets left as they are drawn", async () => {
    const st = await put(chain(["O", "C", "C", "O"], [{ id: 1, atoms: [2, 99], kind: "unit", count: "3", shapes: [9] }]));
    expect(st.shapes).toHaveLength(1);
    expect(st.model.atoms.some((a) => a.sgroups)).toBe(false);
    expect(notices().map((n) => n.text)).toEqual(["Left out: 1 group that brackets stand for. The rest of one.doodle opened."]);
    expect(notAsInFile("a", { things: { groups: 2 }, details: 0, foreign: 0 }, { list: [], more: 0 })?.text).toContain("2 groups that brackets stand for");
  });

  it("what a reader says of the brackets is said by the mark of the structure they are round", async () => {
    answer = { drawing: chain(["O", "C", "C", "O"], [{ id: 1, atoms: [2, 3], kind: "times", shapes: [9] }]), notCarried: [{ what: "count the file does not give", count: 1, how: "nearly", as: "a count not stated", on: { shapes: [9] } }] };
    const e = editor();
    putOpened(e.store, await recordOf(), { x: 0, y: 0 }, true);
    expect(structureNotesOf(e.st().model).map((n) => n.nearly)).toEqual([["From one.doodle: 1 count the file does not give as a count not stated."]]);
  });

  it("written to a MOL or an SD file and read back, holds the same groups; so does the page's own file", async () => {
    const st = await put(
      chain(["C", "O", "C", "C", "C", "O"], [
        { id: 1, atoms: [3, 4], kind: "unit", count: "n", joined: "head-to-head", round: true, in: 2, shapes: [9] },
        { id: 2, atoms: [2, 3, 4, 5], kind: "alternating", in: 3 },
        { id: 3, atoms: [1, 2, 3, 4, 5, 6], kind: "component", order: 2, in: 4 },
        { id: 4, atoms: [1, 2, 3, 4, 5, 6, 7, 8], kind: "formulation" },
        { id: 5, atoms: [7], kind: "times", count: "1.5", joined: "either" },
        { id: 6, atoms: [7, 8], kind: "generic" },
      ], { atoms: [{ id: 7, x: 12, y: 0, el: "O" }, { id: 8, x: 13.8, y: 0, el: "C" }], bonds: [{ id: 6, a: 7, b: 8, order: 1 }] }),
    );
    /** The groups of a drawing, each by its atoms' places, its parent by the parent's. */
    const groupsOf = (atoms: Drawn["atoms"]) => {
      const places = (id: number | undefined) => atoms.flatMap((a, i) => (a.sgroups?.some((g) => g.id === id) ? [i] : []));
      const each = new Map(atoms.flatMap((a) => (a.sgroups ?? []).map((g) => [g.id, g] as const)));
      return [...each.values()].map(({ id, parent, ...g }) => JSON.stringify({ ...Object.fromEntries(Object.entries(g).sort()), atoms: places(id), in: parent == null ? null : [each.get(parent)!.type, places(parent)] })).sort();
    };
    const here = groupsOf(st.model.atoms);
    expect(here).toHaveLength(6);
    for (const version of ["V2000", "V3000"] as const) {
      const mol = writeMolfile(st.model, { title: "t", version });
      expect(groupsOf(moleculesToEditorModel(readMoleculesFromText(mol, "mol")).model.atoms as Drawn["atoms"]), version).toEqual(here);
      expect(groupsOf(moleculesToEditorModel(readMoleculesFromText(`${mol}\n$$$$\n`, "sdf")).model.atoms as Drawn["atoms"]), version).toEqual(here);
    }
    st.selectAll();
    expect(groupsOf(readRecord(recordText(partTaken(st)!.part))!.atoms)).toEqual(here);
  });
});

describe("a drawing as large, or as odd, as is taken", () => {
  const put = async (d: object) => {
    answer = { drawing: d };
    const { store, st } = editor();
    putOpened(store, await recordOf(), { x: 0, y: 0 });
    return st();
  };
  /** `n` atoms, in zigzag chains of 20. */
  const chains = (n: number) => ({
    atoms: Array.from({ length: n }, (_, i) => ({ id: i + 1, x: (i % 20) * 1.56 + 40 * (Math.floor(i / 20) % 40), y: (i % 2) * 0.9 + 6 * Math.floor(i / 800), el: "C" })),
    bonds: Array.from({ length: n }, (_, i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 })).filter((b) => b.a % 20 !== 0),
    captions: [],
    arrows: [],
    shapes: [],
    relations: [],
  });

  it("goes on the page with as many atoms as are taken", async () => {
    // (no time is asked for, which a busy computer would fail: what never ends fails the test)
    const got = await put(drawing(chains(DRAWING_LIMITS.atoms)));
    expect(got.model.atoms).toHaveLength(DRAWING_LIMITS.atoms);
  }, 60_000);

  it("goes on the page with as many groups in brackets as are taken", async () => {
    const groups = Array.from({ length: DRAWING_LIMITS.groups }, (_, i) => ({ id: i + 1, atoms: [20 * i + 3, 20 * i + 4], kind: "unit", count: "12345678901234567890" }));
    const got = await put(drawing({ ...chains(DRAWING_LIMITS.atoms), groups }));
    expect(unitsDrawn(got.model)).toHaveLength(DRAWING_LIMITS.groups);
  }, 60_000);

  it("goes on the page whatever its labels say and however its atoms are joined", async () => {
    const odd = ["(".repeat(200), "C".repeat(200), "(CH2)".repeat(40), "Me".repeat(100), "1".repeat(200), "((((C)))".repeat(25), "N+-".repeat(66), "\u202E".repeat(200)];
    const n = 400;
    const atoms = Array.from({ length: n }, (_, i) => ({ id: i + 1, x: (i % 20) * 1.8, y: Math.floor(i / 20) * 1.8, el: i % 3 ? "C" : odd[(i / 3) % odd.length] }));
    // (a sheet of squares, some of its rows' bonds left out: as many rings as are taken)
    const bonds = atoms.flatMap(({ id }) => [...(id % 20 ? [[id, id + 1]] : []), ...(id + 20 <= n && id % 20 < 14 ? [[id, id + 20]] : [])]).map(([a, b], i) => ({ id: i + 1, a, b, order: 1 }));
    const got = await put(drawing({ ...chains(0), atoms, bonds }));
    expect(got.model.atoms).toHaveLength(n);
  }, 60_000);
});
