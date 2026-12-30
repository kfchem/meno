/**
 * `read` in a form (conversation/written): one structure or molecule in 3D in the frame as a molfile, an SD file, an XYZ file or an
 * SVG picture - Export's own text of it, on Export's own path, and nothing of what lies outside the frame. Known answers measured;
 * the scripted model drives the turns - no real service, nothing sent anywhere.
 */
import "../parts/all";
import { describe, expect, it } from "vitest";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { exportedDrawn } from "../fileActions";
import { seenDrawingSvg, structureFileText } from "../exportMade";
import { style3dOf } from "../style3dOf";
import { partTaken } from "../utils/partTaken";
import { drawnWritten } from "../chem/drawnSmiles";
import { readStructures } from "../../../../lib/io/structures";
import { styleOf } from "../../../../lib/chem/style";
import { addConversation } from "./ops";
import { scriptedModel } from "./scripted";
import { setConnectionMaker } from "./connections";
import { NOT_A_THING } from "./scope";
import { NO_SUCH } from "./tools";
import { answerLine, callSaid, foundRows } from "./said";
import { runTurn, saidToSend, scopeOf, WITHHELD } from "./turn";
import { FORM_MOST, writtenAs } from "./written";
import type { Said } from "./types";

const L = 1.5;
const zig = (k: number) => ({ x: k * L * Math.cos(Math.PI / 6), y: k % 2 ? L / 2 : 0 });
const below = (p: { x: number; y: number }, dy: number) => ({ x: p.x, y: p.y + dy });

const WATER = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0, y: 0.76, z: 0.59 },
    { el: "H", x: 0, y: -0.76, z: 0.59 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
};

/**
 * A page with ethanol (atoms 1-3) and (E)-pent-3-en-2-ol - a wedge at its stereocentre - (atoms 10-15) drawn inside a conversation's
 * frame, a water in 3D inside it too, and benzene (atoms 40-45) far outside it.
 */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const p = (k: number) => below(zig(k), 10);
  doc.edit("draw", (d) => ({
    ...d,
    model: {
      atoms: [
        { id: 1, el: "C", ...zig(0), r: 0.3 },
        { id: 2, el: "C", ...zig(1), r: 0.3 },
        { id: 3, el: "O", ...zig(2), r: 0.3 },
        { id: 10, el: "C", ...p(0), r: 0.3 },
        { id: 11, el: "C", ...p(1), r: 0.3 },
        { id: 12, el: "O", ...below(p(1), L), r: 0.3 },
        { id: 13, el: "C", ...p(2), r: 0.3 },
        { id: 14, el: "C", ...p(3), r: 0.3 },
        { id: 15, el: "C", ...p(4), r: 0.3 },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 40 + k, el: "C", x: 400 + L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3), r: 0.3 })),
      ],
      bonds: [
        { id: 4, a: 1, b: 2, order: 1 as const },
        { id: 5, a: 2, b: 3, order: 1 as const },
        { id: 16, a: 11, b: 10, order: 1 as const, stereo: "up" as const },
        { id: 17, a: 11, b: 12, order: 1 as const },
        { id: 18, a: 11, b: 13, order: 1 as const },
        { id: 19, a: 13, b: 14, order: 2 as const },
        { id: 20, a: 14, b: 15, order: 1 as const },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 50 + k, a: 40 + k, b: 40 + ((k + 1) % 6), order: (k % 2 ? 1 : 2) as 1 | 2 })),
      ],
    },
    nextId: 60,
  }));
  doc.edit("water", (d) => addMolecule3d(d, { ...WATER, at: { x: 20, y: 3 } } as Parameters<typeof addMolecule3d>[1]));
  doc.edit("conversation", (d) => addConversation(d, { x0: -5, y0: -5, x1: 60, y1: 40 }));
  const c = () => doc.getState().conversations![0];
  const water = `molecule:${doc.getState().molecules3d![0].id}`;
  const write = (id: string, as: Parameters<typeof writtenAs>[3]) => writtenAs(store.getState(), scopeOf(c()), id, as);
  return { doc, store, c, water, write };
}

/** What Export writes of the structure the person has selected, to a file of that name: fileActions `exportAs`, for Meno's own writers. */
function exported(store: ReturnType<typeof page>["store"], atoms: number[], bonds: number[], path: string) {
  store.setState({ sel: { atoms: new Set(atoms), bonds: new Set(bonds) } });
  const state = store.getState();
  const text = structureFileText(exportedDrawn(state, partTaken(state)!.part), path, {}, style3dOf(state));
  store.setState({ sel: { atoms: new Set(), bonds: new Set() } });
  return text;
}

describe("read in a form: a file's text, as Export writes it", () => {
  it("writes ethanol as a molfile - its atom block as measured, titled with its name - the same text Export writes of it", async () => {
    const { store, write } = page();
    const got = await write("structure:2", "molfile");
    if (!got.ok) throw new Error(got.why);
    // (named by any of its atoms: answered by its own name, its lowest atom's)
    expect(got.answer.ref).toBe("structure:1");
    expect(got.things).toEqual(["structure:1"]);
    expect(got.answer.text).toBe(
      [
        "structure:1",
        "  Meno              2D",
        "",
        "  3  2  0  0  0  0  0  0  0  0999 V2000",
        "    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "    1.0825    0.6250    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "    2.1651    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0",
        "  1  2  1  0  0  0  0",
        "  2  3  1  0  0  0  0",
        "M  END",
        "",
      ].join("\n"),
    );
    expect(got.answer.text).toBe(exported(store, [1, 2, 3], [4, 5], "structure:1.mol"));
    // (as an SD file: the same record, ended as one)
    const sdf = await write("structure:1", "sdf");
    if (!sdf.ok) throw new Error(sdf.why);
    expect(sdf.answer.text).toBe(`${got.answer.text}$$$$\n`);
    expect(sdf.answer.text).toBe(exported(store, [1, 2, 3], [4, 5], "structure:1.sdf"));
  });

  it("writes the pentenol as a molfile that Meno's own reader reads back as the same compound, wedge and all", async () => {
    const { store, write } = page();
    const got = await write("structure:10", "molfile");
    if (!got.ok) throw new Error(got.why);
    const back = readStructures("mol", "back.mol", got.answer.text).model;
    const drawn = store.getState().model;
    const pentenol = { atoms: drawn.atoms.filter((a) => a.id >= 10 && a.id < 20), bonds: drawn.bonds.filter((b) => b.id >= 16 && b.id < 21) };
    expect(drawnWritten(pentenol).smiles).toBe("C[C@@H](O)/C=C/C");
    expect(drawnWritten(back).smiles).toBe("C[C@@H](O)/C=C/C");
    // (its wedge where it was drawn: narrow at the stereocentre, wide at the methyl)
    const wedges = back.bonds.filter((b) => b.stereo === "up");
    expect(wedges).toHaveLength(1);
    const el = (id: number) => back.atoms.find((a) => a.id === id)!;
    expect(back.bonds.filter((b) => b.a === wedges[0].a).length + back.bonds.filter((b) => b.b === wedges[0].a).length).toBe(3);
    expect([el(wedges[0].a).el, el(wedges[0].b).el]).toEqual(["C", "C"]);
  });

  it("writes a molecule in 3D as an XYZ file and an SD file, in its own places - as measured", async () => {
    const { doc, water, write } = page();
    const xyz = await write(water, "xyz");
    if (!xyz.ok) throw new Error(xyz.why);
    expect(xyz.answer.text).toBe(["3", water, "O      0.00000000     0.00000000     0.00000000", "H      0.00000000     0.76000000     0.59000000", "H      0.00000000    -0.76000000     0.59000000", ""].join("\n"));
    const sdf = await write(water, "sdf");
    if (!sdf.ok) throw new Error(sdf.why);
    expect(sdf.answer.text).toBe(
      [
        water,
        "  Meno              3D",
        "",
        "  3  2  0  0  0  0  0  0  0  0999 V2000",
        "    0.0000    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0",
        "    0.0000    0.7600    0.5900 H   0  0  0  0  0  0  0  0  0  0  0  0",
        "    0.0000   -0.7600    0.5900 H   0  0  0  0  0  0  0  0  0  0  0  0",
        "  1  2  1  0  0  0  0",
        "  1  3  1  0  0  0  0",
        "M  END",
        "> <Charge>",
        "0",
        "",
        "> <Multiplicity>",
        "1",
        "",
        "$$$$",
        "",
      ].join("\n"),
    );
    // (one with a name of its own, as from the file it was opened from: titled with it, as Export titles it)
    doc.edit("named water", (d) => addMolecule3d(d, { ...WATER, name: "water.xyz", at: { x: 30, y: 3 } } as Parameters<typeof addMolecule3d>[1]));
    const named = await write(`molecule:${doc.getState().molecules3d![1].id}`, "xyz");
    if (!named.ok) throw new Error(named.why);
    expect(named.answer.text.split("\n").slice(0, 2)).toEqual(["3", "water"]);
  });

  it("writes a structure as Export's SVG picture: its labels drawn as text - the same picture Export makes of it", async () => {
    const { store, write } = page();
    const got = await write("structure:1", "svg");
    if (!got.ok) throw new Error(got.why);
    expect(got.answer.text.startsWith("<svg ")).toBe(true);
    // (its OH: an O and an H, each as text)
    expect([...got.answer.text.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1])).toEqual(["O", "H"]);
    store.setState({ sel: { atoms: new Set([1, 2, 3]), bonds: new Set([4, 5]) } });
    const state = store.getState();
    expect(got.answer.text).toBe(await seenDrawingSvg(partTaken(state)!.part, state, styleOf(state.docStyle), true));
  });

  it("refuses a form a kind is not written in, saying the forms it is - and a kind that is no structure", async () => {
    const { store, water, write } = page();
    expect(await write("structure:1", "xyz")).toEqual({ ok: false, why: 'The structure is drawn: it has no places in 3D, which an XYZ file holds. It is written as "molfile", "sdf" or "svg": {"id": "structure:1", "as": "molfile"}' });
    expect(await write(water, "molfile")).toEqual({ ok: false, why: `The molecule is in 3D: Export writes its molfile, in 3D, in an SD file. It is written as "sdf", "xyz" or "svg": {"id": "${water}", "as": "sdf"}` });
    const arrow = store.getState().addArrow(8, 0, 0, 4);
    expect(await write(`arrow:${arrow}`, "svg")).toEqual({ ok: false, why: "Only a structure or a molecule in 3D is written as a file: read it as it is" });
    // (an arrow between atoms: written with its structure, and said so by name)
    const link = store.getState().addLink({ atom: 3 }, { atom: 1 });
    expect(await write(`relation:${link}`, "molfile")).toEqual({ ok: false, why: 'An arrow between atoms is drawn with its structure. Ask for the structure: {"id": "structure:1"}' });
    expect(await write("atom:2", "molfile")).toEqual({ ok: false, why: NOT_A_THING });
  });

  it("never writes what lies outside the frame: a structure outside it is no such object, and words of its own lying outside are not written", async () => {
    const { doc, store, write } = page();
    expect(await write("structure:40", "molfile")).toEqual({ ok: false, why: NO_SUCH });
    expect(await write("structure:44", "svg")).toEqual({ ok: false, why: NO_SUCH });
    // (a molecule in 3D outside it, likewise)
    doc.edit("water far off", (d) => addMolecule3d(d, { ...WATER, at: { x: 500, y: 3 } } as Parameters<typeof addMolecule3d>[1]));
    expect(await write(`molecule:${doc.getState().molecules3d![1].id}`, "xyz")).toEqual({ ok: false, why: NO_SUCH });
    // (words that belong to the ethanol, lying far outside the frame: Export, pointed at it, takes them - the frame does not)
    store.getState().addCaption("seen elsewhere", 300, 3, undefined, undefined, undefined, undefined, { of: { atom: 2 } });
    const sdf = await write("structure:1", "sdf");
    const svg = await write("structure:1", "svg");
    if (!sdf.ok || !svg.ok) throw new Error("not written");
    expect(sdf.answer.text).not.toContain("elsewhere");
    expect(svg.answer.text).not.toContain("elsewhere");
    // (words of its own inside the frame: written as its record's Caption, drawn in its picture, and given)
    const words = store.getState().addCaption("crude", 1, 3, undefined, undefined, undefined, undefined, { of: { atom: 1 } });
    const within = await write("structure:1", "sdf");
    const drawn = await write("structure:1", "svg");
    if (!within.ok || !drawn.ok) throw new Error("not written");
    expect(within.answer.text).toContain("> <Caption>\ncrude\n\n$$$$\n");
    expect(drawn.answer.text).toContain(">crude</text>");
    expect(within.things).toEqual(["structure:1", `caption:${words}`]);
  });

  it(`gives no text past ${FORM_MOST.toLocaleString("en-US")} characters - a file cut short is no file - and says how long it is`, async () => {
    const { doc, write } = page();
    const atoms = Array.from({ length: 5000 }, (_, k) => ({ el: "C", x: k % 100, y: Math.floor(k / 100), z: 0 }));
    doc.edit("a large molecule", (d) => addMolecule3d(d, { atoms, bonds: [], at: { x: 30, y: 20 } } as Parameters<typeof addMolecule3d>[1]));
    const big = `molecule:${doc.getState().molecules3d![1].id}`;
    expect(await write(big, "xyz")).toEqual({ ok: false, why: "The molecule as an XYZ file is 240,016 characters, more than are given (200,000)" });
  });
});

describe("read in a form, in a turn", () => {
  const replies = [{ text: "", calls: [{ tool: "read", args: { id: "structure:2", as: "molfile" } }] }, { text: "Here it is." }];

  it("answers with the text, logs the thing it gave, says the file on its line - and withholds it once the thing leaves the frame", async () => {
    const { doc, store, c } = page();
    const model = scriptedModel(replies);
    await runTurn({ doc, calls: store.getState(), id: 1, words: "As a molfile, please.", connection: model, turn: "t1", write: (scope, id, as) => writtenAs(store.getState(), scope, id, as) });
    const row = c().said.find((x) => x.by === "tool") as Extract<Said, { by: "tool" }>;
    expect(row).toMatchObject({ tool: "read", ok: true, things: ["structure:1"], answer: { ref: "structure:1", as: "molfile" } });
    const text = (row.answer as { text: string }).text;
    expect(text.split("\n").slice(3, 7)).toEqual([
      "  3  2  0  0  0  0  0  0  0  0999 V2000",
      "    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
      "    1.0825    0.6250    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
      "    2.1651    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0",
    ]);
    // (the send log: the structure given, by its name and the characters of what was said of it)
    expect(c().sent[1].things).toEqual([{ id: "structure:1", chars: JSON.stringify(row.answer).length }]);
    // (as the exchange says it: the file by its length, its text never cut into rows - copied whole as JSON on asking)
    expect(callSaid({ tool: "read", args: { id: "structure:2", as: "molfile" } })).toBe("Read a structure in the frame as a molfile");
    expect(callSaid({ tool: "read", args: { id: "molecule:4", as: "sdf" } })).toBe("Read a molecule in the frame as an SD file");
    expect(answerLine(row)).toBe("A molfile, 337 characters");
    expect(text.length).toBe(337);
    expect(foundRows(row)).toEqual([]);
    // (moved out of the frame: withheld)
    doc.edit("move it out", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id <= 3 ? { ...a, x: a.x + 900 } : a)) } }));
    expect(saidToSend(doc.getState(), c()).find((x) => x.by === "tool")).toMatchObject({ answer: WITHHELD });
  });

  it("is answered on the page's own path, as the person sends a message", async () => {
    const { store, c } = page();
    setConnectionMaker(() => scriptedModel(replies));
    try {
      await store.getState().sendToConversation(c().id, "As a molfile, please.");
    } finally {
      setConnectionMaker(() => null);
    }
    const row = c().said.find((x) => x.by === "tool") as Extract<Said, { by: "tool" }>;
    expect(row).toMatchObject({ tool: "read", ok: true, answer: { ref: "structure:1", as: "molfile" } });
    expect((row.answer as { text: string }).text.startsWith("structure:1\n  Meno              2D\n")).toBe(true);
  });

  it("is refused in words where nothing writes a file, and without the right to read - nothing written either way", async () => {
    const { doc, store, c } = page();
    await runTurn({ doc, calls: store.getState(), id: 1, words: "As a molfile.", connection: scriptedModel(replies), turn: "t1" });
    expect(c().said.find((x) => x.by === "tool")).toMatchObject({ ok: false, answer: "Nothing is written as a file here: read it as it is" });
    doc.edit("may not read", (d) => ({ ...d, conversations: d.conversations!.map((x) => ({ ...x, rights: { read: false, propose: true } })) }));
    let asked = 0;
    await runTurn({ doc, calls: store.getState(), id: 1, words: "As a molfile.", connection: scriptedModel(replies), turn: "t2", write: async () => (asked++, { ok: false, why: "never" }) });
    expect(c().said.filter((x) => x.by === "tool").pop()).toMatchObject({ ok: false, answer: "This conversation may not read the page" });
    expect(asked).toBe(0);
  });
});
