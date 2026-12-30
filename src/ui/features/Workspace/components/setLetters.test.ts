import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Text } from "troika-three-text";
import { TextBatch, type BatchRun } from "./textBatch";
import { RunText, askLetters, forgetLetters, isAtHand, lettersAtHand } from "./setLetters";

const run = (text: string, x: number, more: Partial<BatchRun> = {}): BatchRun => ({ text, x, y: 0, size: 0.5, color: "#141414", italic: false, bold: false, ...more });
const sheet = { image: Object.assign(new EventTarget(), { width: 1, height: 1 }) } as unknown as THREE.Texture;

/** Letters asked for and not set yet, in the order asked: each set as the test says. */
let pending: (() => void)[] = [];
const setAll = () => pending.splice(0).forEach((f) => f());
beforeEach(() => {
  pending = [];
  vi.spyOn(Text.prototype, "sync").mockImplementation(function (this: Text, callback?: () => void) {
    const t = this as Text;
    if (!t._needsSync) return;
    t._needsSync = false;
    t._isSyncing = true;
    const { text, fontSize } = t;
    pending.push(() => {
      t._isSyncing = false;
      const set = { sdfTexture: sheet, glyphBounds: Float32Array.from([...text].flatMap((_, i) => [i * fontSize, 0, (i + 1) * fontSize, fontSize])), glyphAtlasIndices: Float32Array.from([...text].map((c) => c.charCodeAt(0))), blockBounds: [0, 0, fontSize * text.length, fontSize] };
      t._textRenderInfo = set;
      t.geometry.updateGlyphs(set.glyphBounds, set.glyphAtlasIndices, set.blockBounds, null, null);
      t.dispatchEvent({ type: "synccomplete" } as never);
      callback?.();
    });
  });
});
afterEach(() => {
  forgetLetters();
  vi.restoreAllMocks();
});

type Chunk = THREE.Mesh<THREE.BufferGeometry> & { _members: Map<Text, { index: number }>; pack(of: ReadonlySet<Text>): void };
/** What a frame of `b` draws, begun as the renderer begins one: each letter, where its run stands and how wide it is. */
const frame = (b: TextBatch) => {
  b.root.updateMatrixWorld();
  return (b.root.children as unknown as Chunk[]).flatMap((c) => {
    const by = new Map([...c._members].map(([t, p]) => [p.index, t]));
    const [of, letters, boxes] = ["aTroikaTextBatchMemberIndex", "aTroikaGlyphIndex", "aTroikaGlyphBounds"].map((n) => (c.geometry.getAttribute(n)?.array ?? []) as Float32Array);
    return [...of].map((m, i) => `${String.fromCharCode(letters[i])}@${by.get(m)!.position.x}/${(boxes[4 * i + 2] - boxes[4 * i]).toFixed(2)}`);
  });
};

describe("letters set once", () => {
  it("are taken at once from then on, at any size, each text with its own copy of them", () => {
    const first = new RunText();
    Object.assign(first, { font: "a.woff", text: "NH", fontSize: 0.5 }).sync();
    expect(isAtHand("a.woff", "NH")).toBe(false);
    setAll();
    const next = new RunText();
    Object.assign(next, { font: "a.woff", text: "NH", fontSize: 1.5 }).sync();
    expect(pending).toHaveLength(0);
    expect([...next.textRenderInfo!.glyphBounds]).toEqual([0, 0, 1.5, 1.5, 1.5, 0, 3, 1.5]);
    expect(next.textRenderInfo!.blockBounds).toEqual([0, 0, 3, 1.5]);
    // (troika writes a text's next letters over the lists it was given: the ones kept are not those)
    Object.assign(first, { text: "OH" }).sync();
    setAll();
    Object.assign(next, { text: "OH" }).sync();
    expect([...lettersAtHand("a.woff", "NH", 0.5)!.glyphAtlasIndices]).toEqual([78, 72]);
    // (of another file, or other letters: not at hand)
    expect([isAtHand("b.woff", "NH"), isAtHand("a.woff", "N")]).toEqual([false, false]);
  });

  it("are told of once all asked for are set, those at hand not asked for again", () => {
    const done = vi.fn();
    const ask = [{ font: "a.woff", text: "S", size: 1 }, { font: "a.woff", text: "e", size: 1 }];
    askLetters(ask, done);
    pending.shift()!();
    expect(done).not.toHaveBeenCalled();
    setAll();
    expect(done).toHaveBeenCalledTimes(1);
    askLetters(ask, done);
    expect([pending.length, done.mock.calls.length]).toEqual([0, 2]);
  });
});

describe("a label of a batch that changes", () => {
  const nh = () => {
    const b = new TextBatch("a.woff", 30);
    b.set("n", {}, [run("N", 1), run("H", 2)], 1);
    setAll();
    expect(frame(b)).toEqual(["N@1/0.50", "H@2/0.50"]);
    return b;
  };

  it("to letters set before is them in the next frame, whatever the number of its runs, and larger as it is larger", () => {
    const b = nh();
    b.set("n", {}, [run("N", 1)], 1);
    expect(frame(b)).toEqual(["N@1/0.50"]);
    b.set("n", {}, [run("H", 0), run("N", 1)], 1);
    expect(frame(b)).toEqual(["H@0/0.50", "N@1/0.50"]);
    b.set("n", {}, [run("H", -1, { size: 1 }), run("N", 1, { size: 1 })], 1);
    expect(frame(b)).toEqual(["H@-1/1.00", "N@1/1.00"]);
    expect(pending).toHaveLength(0);
    b.dispose();
  });

  it("to letters never set stays as it was, where it was, till every one of them is set", () => {
    for (const runs of [[run("O", 5)], [run("O", 5), run("Me", 6)]]) {
      const b = nh();
      forgetLetters();
      b.set("n", {}, runs, 1);
      expect(frame(b)).toEqual(["N@1/0.50", "H@2/0.50"]);
      if (runs.length > 1) {
        pending.shift()!();
        // (the batch packed again for another label of the letters set: still nothing of this one's)
        b.set("o", {}, [run("O", 8)], 1);
        expect(frame(b)).toEqual(["N@1/0.50", "H@2/0.50", "O@8/0.50"]);
        b.drop("o");
      }
      // (changed once more before they come: still what was last drawn)
      b.set("n", {}, [...runs, run("S", 9)], 1);
      expect(frame(b)).toEqual(["N@1/0.50", "H@2/0.50"]);
      b.fadeKey("n", 0.4);
      expect([...b.members()].map((t) => t.fillOpacity)).toEqual([...b.members()].map(() => 0.4));
      setAll();
      expect(frame(b).map((l) => l[0]).join("")).toBe(runs.map((r) => r.text).join("") + "S");
      expect([...b.members()]).toHaveLength(runs.length + 1);
      forgetLetters();
      b.dispose();
    }
  });

  it("is not there with some of its letters where nothing stood before, nor told of while the page asks for them", () => {
    const b = new TextBatch("a.woff", 30);
    const told = vi.fn();
    b.onSynced(told);
    b.set("n", {}, [run("N", 1), run("H", 2)], 1);
    pending.shift()!();
    expect([frame(b), b.shown("n")]).toEqual([[], false]);
    setAll();
    expect(frame(b)).toHaveLength(2);
    told.mockClear();
    b.set("m", {}, [run("N", 7)], 1);
    expect([told.mock.calls.length, b.shown("m")]).toEqual([0, true]);
    b.dispose();
  });

  it("keeps a run too long to be kept as it is moved: its letters not asked for at each place", () => {
    const long = "a".repeat(80);
    const b = new TextBatch("a.woff", 30);
    b.set("w", {}, [run(long, 1)], 1);
    setAll();
    for (const x of [2, 3, 4]) {
      b.set("w", {}, [run(long, x)], 1);
      expect(pending).toHaveLength(0);
      expect(frame(b)[0]).toBe(`a@${x}/0.50`);
    }
    b.dispose();
  });

  it("is packed with the rest once a frame, however many are set one by one", async () => {
    const b = new TextBatch("a.woff", 30);
    for (let i = 0; i < 300; i++) b.set(String(i), {}, [run(`${i}`, i)], 1);
    const packs = vi.spyOn(b.root.children[0] as unknown as Chunk, "pack");
    for (let i = 0; i < 299; i++) pending.shift()!();
    await Promise.resolve();
    expect(packs).not.toHaveBeenCalled();
    frame(b);
    expect(packs).toHaveBeenCalledTimes(1);
    setAll();
    await Promise.resolve();
    expect([packs.mock.calls.length, b.setting()]).toEqual([2, false]);
    b.dispose();
  });
});
