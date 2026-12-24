import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";
import { asFrames, byName } from "./utils/asConformers";
import { bondedOtherwise, framesAskWords, framesGroups, type ReadFile } from "./utils/framesOfFiles";
import { putAnswered, putSeveral, readOne, type FileRead } from "./utils/readEach";
import { processFileContent } from "./utils/io";
import type { Molecule3D } from "./store/types";

/** Invented water in 3D, its hydrogen at `x`. */
const water = (x: number, comment = "") => `3\n${comment}\nO 0 0 0\nH ${x} 0 0\nH -0.24 0.93 0\n`;
/** Invented hydrogen peroxide's heavy atoms and hydrogens, another set of atoms. */
const other = "4\n\nO 0 0 0\nO 1.45 0 0\nH -0.3 0.9 0\nH 1.75 0.9 0\n";
/** An invented 2D molfile: ethanol's heavy atoms, flat. */
const flat = `ethanol, made up\n  Invented01012612002D\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0\n    0.8660    0.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0\n    1.7320    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0\n  1  2  1  0  0  0  0\n  2  3  1  0  0  0  0\nM  END\n`;

const file = (name: string, text: string, type = "") => new File([text], name, { type });
const read = async (name: string, text: string): Promise<ReadFile & { result: Awaited<ReturnType<typeof processFileContent>> }> => ({ name, result: await processFileContent(name, text) });

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, get: () => store.getState() };
}

describe("several files dropped: each read as Open reads it", () => {
  it("reads a PDF and a molfile each: one PDF, one structure", async () => {
    const reads = await Promise.all([file("a.pdf", "%PDF-1.4\n", "application/pdf"), file("b.mol", flat)].map((f) => readOne(f)));
    expect(reads.map((r) => r.kind)).toEqual(["pdf", "structure"]);
  });

  it("reads a molfile and a broken one: one structure, and why the broken one could not be read, naming it", async () => {
    const { get } = editor();
    const reads = await Promise.all([file("a.mol", flat), file("broken.mol", "nothing a molfile holds\n")].map((f) => readOne(f)));
    expect(reads.map((r) => r.kind)).toEqual(["structure", "failed"]);
    let said: string[] = [];
    await putSeveral(get, reads, { x: 0, y: 0 }, { texts: () => {}, failed: (f) => (said = f), ask: async () => null });
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("broken.mol");
    expect(get().model.atoms).toHaveLength(3);
  });
});

describe("which files can be one molecule's frames", () => {
  it("groups three files of the same three atoms in the same order", async () => {
    const files = await Promise.all([read("a.xyz", water(0.96)), read("b.xyz", water(0.97)), read("c.xyz", water(0.95))]);
    expect(framesGroups(files)).toEqual({ groups: [[0, 1, 2]], alone: [] });
  });

  it("groups two the same, and leaves one of other atoms alone", async () => {
    const files = await Promise.all([read("a.xyz", water(0.96)), read("b.xyz", water(0.97)), read("c.xyz", other)]);
    expect(framesGroups(files)).toEqual({ groups: [[0, 1]], alone: [2] });
  });

  it("finds two groups of two, and says how many molecules they make", async () => {
    const files = await Promise.all([read("a.xyz", water(0.96)), read("p.xyz", other), read("b.xyz", water(0.97)), read("q.xyz", other)]);
    const { groups } = framesGroups(files);
    expect(groups).toEqual([
      [0, 2],
      [1, 3],
    ]);
    expect(framesAskWords(groups).frames).toBe("As frames of 2 molecules");
    expect(framesAskWords([[0, 1, 2]]).frames).toBe("As frames of one molecule");
  });

  it("says which files are bonded otherwise than the first by name - a hydrogen listed in another's place, a bond broken - and what frames then are", async () => {
    // (hydrogen peroxide, made up: its hydrogens on the oxygen each is listed with, and the two exchanged)
    const crossed = "4\n\nO 0 0 0\nO 1.45 0 0\nH 1.75 0.9 0\nH -0.3 0.9 0\n";
    const files = await Promise.all([read("p10.xyz", crossed), read("p2.xyz", other), read("w1.xyz", water(0.96)), read("w2.xyz", water(0.97))]);
    const { groups } = framesGroups(files);
    expect(groups).toEqual([[0, 1], [2, 3]]);
    expect(bondedOtherwise(files, groups)).toEqual(["p10.xyz"]);
    expect(bondedOtherwise(files, [[2, 3]])).toEqual([]);
    const said = "The atoms are bonded otherwise in p10.xyz: a reaction's path, or atoms listed in another order. As frames, each atom is the one at its place in the list.";
    expect(framesAskWords([[0, 1]], ["p10.xyz"]).said).toBe(`These 2 files hold the same elements in the same order. ${said} Read each on its own, or as the frames of one molecule, in the files' name order?`);
    expect(framesAskWords(groups, ["p10.xyz"]).said).toContain(said);
    expect(framesAskWords([[0, 1]]).said).not.toContain("bonded otherwise");
    expect(framesAskWords([[0, 1, 2]], ["a", "b"]).said).toContain("in a and b:");
    expect(framesAskWords([[0, 1, 2, 3, 4]], ["a", "b", "c", "d"]).said).toContain("in 4 of them:");
  });

  it("asks nothing of one file, nor of structures drawn flat", async () => {
    expect(framesGroups([await read("a.xyz", water(0.96))]).groups).toEqual([]);
    expect(framesGroups([await read("a.mol", flat), await read("b.mol", flat)])).toEqual({ groups: [], alone: [0, 1] });
  });

  it("orders files by name, numbers counted as numbers", () => {
    expect(["a10.xyz", "a2.xyz", "a1.xyz"].sort(byName)).toEqual(["a1.xyz", "a2.xyz", "a10.xyz"]);
  });
});

describe("several files that land without a question: one step to undo", () => {
  const flatAt = (dx: number) => flat.replace(/^( +)(\d+\.\d{4})/gm, (_, sp: string, x: string) => `${sp}${(Number(x) + dx).toFixed(4)}`);
  const land = async (get: () => ReturnType<ReturnType<typeof editor>["get"]>, files: File[]) => {
    const reads = await Promise.all(files.map((f) => readOne(f)));
    return putSeveral(get, reads, { x: 0, y: 0 }, { texts: (t) => get().addTexts(t.map((x) => ({ name: x.file.name, text: x.text })), { x: 0, y: 0 }), failed: () => {}, ask: async () => "each" });
  };

  it("puts three structures from three files down; one undo empties the page, one redo puts all three back", async () => {
    const { doc, get } = editor();
    const depth = doc.history().undoDepth;
    expect(await land(get, [file("a.mol", flat), file("b.mol", flatAt(5)), file("c.mol", flatAt(10))])).toBe(true);
    expect(get().model.atoms).toHaveLength(9);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(get().model.atoms).toHaveLength(0);
    doc.redo();
    expect(get().model.atoms).toHaveLength(9);
  });

  it("puts a mix - a drawing, a molecule in 3D, a text - down as one step, taken away and put back whole", async () => {
    const { doc, get } = editor();
    const depth = doc.history().undoDepth;
    await land(get, [file("a.mol", flat), file("w.xyz", water(0.96)), file("notes.txt", "a note\n")]);
    const had = { atoms: get().model.atoms.length, molecules: get().molecules3d.length, texts: get().texts.length };
    expect(had).toEqual({ atoms: 3, molecules: 1, texts: 1 });
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect({ atoms: get().model.atoms.length, molecules: get().molecules3d.length, texts: get().texts.length }).toEqual({ atoms: 0, molecules: 0, texts: 0 });
    doc.redo();
    expect({ atoms: get().model.atoms.length, molecules: get().molecules3d.length, texts: get().texts.length }).toEqual(had);
  });

  it("asked and answered, the files of the question are a step of their own, the rest of the drop one step", async () => {
    const { doc, get } = editor();
    const depth = doc.history().undoDepth;
    await land(get, [file("w1.xyz", water(0.96)), file("w2.xyz", water(0.97)), file("a.mol", flat), file("b.mol", flatAt(5))]);
    expect(get().molecules3d).toHaveLength(2);
    expect(doc.history().undoDepth).toBe(depth + 2);
    doc.undo();
    expect(get().molecules3d).toHaveLength(0);
    expect(get().model.atoms).toHaveLength(6);
    doc.undo();
    expect(get().model.atoms).toHaveLength(0);
  });
});

describe("the answer, put down as one step", () => {
  const three = () => Promise.all([read("w10.xyz", water(0.95)), read("w2.xyz", water(0.97)), read("w1.xyz", water(0.96))]);

  it("each on its own: three molecules in 3D side by side, taken away by one undo", async () => {
    const { doc, get } = editor();
    putAnswered(get(), [await three()], "each", { x: 0, y: 0 });
    const ms = get().molecules3d;
    expect(ms).toHaveLength(3);
    // (side by side, not stacked: each its own place, apart by more than a water's width)
    const xs = ms.map((m) => m.at.x).sort((a, b) => a - b);
    expect(ms.every((m) => m.stack == null)).toBe(true);
    expect(xs[1] - xs[0]).toBeGreaterThan(2);
    expect(xs[2] - xs[1]).toBeGreaterThan(2);
    doc.undo();
    expect(get().molecules3d).toHaveLength(0);
  });

  it("as frames of one molecule: one molecule, its frames in the files' name order, each file's coordinates, not conformers; one undo", async () => {
    const { doc, get } = editor();
    putAnswered(get(), [await three()], "frames", { x: 0, y: 0 });
    const [m] = get().molecules3d;
    expect(get().molecules3d).toHaveLength(1);
    expect(m.frames).toHaveLength(2);
    expect(m.frameNames).toEqual(["w1.xyz", "w2.xyz", "w10.xyz"]);
    expect(m.conformerSet).toBeUndefined();
    // (each frame where its file had it: the second hydrogen's x, about the first atom)
    const hx = (f: number) => (f === 0 ? m.atoms[1].x - m.atoms[0].x : m.frames![f - 1][3] - m.frames![f - 1][0]);
    expect(hx(0)).toBeCloseTo(0.96, 6);
    expect(hx(1)).toBeCloseTo(0.97, 6);
    expect(hx(2)).toBeCloseTo(0.95, 6);
    doc.undo();
    expect(get().molecules3d).toHaveLength(0);
  });

  it("asFrames takes molecules given out of name order in name order, and judges no compound", async () => {
    const ms = (await three()).map((f) => ({ name: f.name, molecule: { ...(f.result.molecules3d![0] as Omit<Molecule3D, "id" | "at">), id: 0, at: { x: 0, y: 0 } } as Molecule3D }));
    const one = asFrames(ms);
    expect(one.frameNames).toEqual(["w1.xyz", "w2.xyz", "w10.xyz"]);
    expect(one.conformerSet).toBeUndefined();
  });

  it("the question let go: none of the group's files on the page, the other files of the drop there", async () => {
    const { get } = editor();
    const reads: FileRead[] = await Promise.all([file("w1.xyz", water(0.96)), file("w2.xyz", water(0.97)), file("e.mol", flat)].map((f) => readOne(f)));
    let asked: number[][] = [];
    const put = await putSeveral(get, reads, { x: 0, y: 0 }, {
      texts: () => {},
      failed: () => {},
      ask: async (groups) => {
        asked = groups;
        return null;
      },
    });
    expect(asked).toEqual([[0, 1]]);
    expect(put).toBe(true);
    expect(get().molecules3d).toHaveLength(0);
    expect(get().model.atoms).toHaveLength(3);
  });
});
