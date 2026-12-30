import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { Text } from "troika-three-text";
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { BATCH_MOST, ITALIC_SLANT, PACKED_COLOUR, TextBatch, atSize, type BatchRun } from "./textBatch";
import { measured } from "../../../../testing/timeouts";

const run = (text: string, more: Partial<BatchRun> = {}): BatchRun => ({ text, x: 1, y: 2, size: 0.5, color: "#141414", italic: false, bold: false, ...more });

// (troika's own setting of letters, which loads the typeface in a page, left out: here, that it is asked for is what counts)
let sync: MockInstance;
beforeEach(() => {
  sync = vi.spyOn(Text.prototype, "sync").mockImplementation(function (this: Text) {
    return this;
  });
});
afterEach(() => sync.mockRestore());

describe("texts drawn as a batch", () => {
  it("sets a label's letters as it is given them, not only as the batch is drawn, and says so shown or not", () => {
    const b = new TextBatch("font.ttf", 30);
    b.root.visible = false;
    let told = 0;
    const stop = b.onSynced(() => told++);
    b.set("a", {}, [run("1. Aspirin", { size: 2.3 })], 1);
    expect(sync).toHaveBeenCalledTimes(1);
    // (its letters set: those waiting on the batch told, though nothing of it is drawn)
    [...b.members()][0].dispatchEvent({ type: "synccomplete" } as never);
    expect(told).toBe(1);
    stop();
    [...b.members()][0].dispatchEvent({ type: "synccomplete" } as never);
    expect(told).toBe(1);
    b.dispose();
  });

  it("takes a label set the same along to where it is now, none of its letters set again: the places it would be set at", () => {
    const runs = (x: number, y: number) => [run("N", { x, y }), run("t", { x: x + 0.3, y: y - 0.1, italic: true })];
    const item = (x: number, y: number, more: object = {}) => ({ x, y, text: "Nt", fontPx: 10, runs: [{ text: "N" }, { text: "t", italic: true }], atom: 3, ...more });
    const places = (b: TextBatch) => [...b.members()].map((t) => (t.matrixAutoUpdate ? [t.position.x, t.position.y] : [t.matrix.elements[12], t.matrix.elements[13]]));
    const [b, anew] = [new TextBatch("font.ttf", 30), new TextBatch("font.ttf", 30)];
    b.set("a", item(1, 2), runs(1, 2), 1);
    anew.set("a", item(4, -3), runs(4, -3), 1);
    const [there, asked] = [[...b.members()], sync.mock.calls.length];
    const now = item(4, -3, { atom: 5 });
    expect(b.carry("a", now)).toBe(true);
    places(b).forEach((p, i) => p.forEach((v, k) => expect(v).toBeCloseTo(places(anew)[i][k], 12)));
    expect([[...b.members()], sync.mock.calls.length, b.has("a", now)]).toEqual([there, asked, true]);
    // (one set otherwise - other letters, another side, size or colour -, one not there, one drawn smaller than it is set: not taken along)
    const was = places(b);
    for (const other of [{ runs: [{ text: "N" }, { text: "s", italic: true }] }, { anchorRun: 1 }, { stack: "below" }, { fontPx: 11 }, { color: "#ff0000" }]) expect(b.carry("a", item(9, 9, other) as never)).toBe(false);
    expect(b.carry("b", item(9, 9))).toBe(false);
    expect(places(b)).toEqual(was);
    b.set("a", item(1, 2), [run("N", { scale: 0.5 }), run("t", { scale: 0.5, italic: true })], 1);
    expect(b.carry("a", item(9, 9))).toBe(false);
    b.dispose();
    anew.dispose();
  });

  it("holds each label's runs by key, kept while it is the same item, and lets go of those not kept", () => {
    const b = new TextBatch("font.ttf", 30);
    const oh = {};
    const nh2 = {};
    b.set("atom-1", oh, [run("OH")], 1);
    b.set("atom-2", nh2, [run("NH"), run("2", { y: 1.8, size: 0.35 })], 1);
    expect(b.sizes()).toEqual({ labels: 2, members: 3, chunks: 1 });
    expect(b.has("atom-1", oh)).toBe(true);
    expect(b.has("atom-1", {})).toBe(false);
    b.keepOnly(new Set(["atom-2"]));
    expect(b.sizes()).toEqual({ labels: 1, members: 2, chunks: 1 });
    expect([...b.members()].map((t) => t.text)).toEqual(["NH", "2"]);
    b.dispose();
    expect(b.sizes().members).toBe(0);
  });

  it("draws a run from a font file of its own where it has one, the batch's elsewhere - changed in place too", () => {
    const b = new TextBatch("plex.ttf", 30);
    b.set("w", {}, [run("Ph3P, "), run("reflux", { font: "arial.ttf" })], 1);
    expect([...b.members()].map((t) => t.font)).toEqual(["plex.ttf", "arial.ttf"]);
    b.set("w", {}, [run("Ph3P, ", { font: "arial.ttf" }), run("reflux")], 1);
    expect([...b.members()].map((t) => t.font)).toEqual(["arial.ttf", "plex.ttf"]);
    b.dispose();
  });

  it("places each run by its own matrix: where it starts, and an italic one leaning about its baseline", () => {
    const b = new TextBatch("font.ttf", 30);
    b.set("a", {}, [run("t", { x: 3, y: 4, italic: true }), run("Bu", { x: 3.3, y: 4 })], 1);
    const [t, bu] = [...b.members()];
    expect(t.matrixAutoUpdate).toBe(false);
    expect(new THREE.Vector3(0, 1, 0).applyMatrix4(t.matrix).x).toBeGreaterThan(3);
    expect(bu.position.toArray()).toEqual([3.3, 4, 0]);
    expect([t.anchorX, t.anchorY]).toEqual(["left", "top-baseline"]);
  });

  it("draws a run smaller than it is set by its transform alone: its size the same, its letters not set again as it grows", () => {
    const b = new TextBatch("font.ttf", 30);
    b.set("a", {}, [run("H", { x: 1, y: 2, size: atSize(0.05 * 0.5, 0.05), scale: 0.05 }), run("2", { x: 1.1, y: 2, size: 0.4, scale: 0.05, italic: true })], 1);
    const [h, two] = [...b.members()];
    expect(h.fontSize).toBe(0.5);
    expect(h.scale.toArray()).toEqual([0.05, 0.05, 0.05]);
    expect(new THREE.Vector3(1, 0, 0).applyMatrix4(h.matrix).toArray()).toEqual([1.05, 2, 0]);
    // (a leaning one: leaning and as small)
    const tip = new THREE.Vector3(0, 1, 0).applyMatrix4(two.matrix);
    expect(tip.x).toBeCloseTo(1.1 + ITALIC_SLANT * 0.05, 10);
    expect(tip.y).toBeCloseTo(2.05, 10);
    // (its letters set, as troika does once it has set them)
    for (const t of [h, two]) (t as unknown as { _needsSync: boolean })._needsSync = false;
    // (the next frames: laid out larger, set at the same size - nothing to set again, only the transform)
    for (const k of [0.2499654, 0.4197, 0.77226]) {
      b.set("a", {}, [run("H", { x: 1, y: 2, size: atSize(k * 0.5, k), scale: k }), run("2", { x: 1.1, y: 2, size: atSize(k * 0.4, k), scale: k, italic: true })], 1);
      expect(h.fontSize).toBe(0.5);
      expect(two.fontSize).toBe(0.4);
      expect(h.scale.x).toBe(k);
      for (const t of [h, two]) expect((t as unknown as { _needsSync: boolean })._needsSync).toBe(false);
    }
    // (at its size: as it always was)
    b.set("a", {}, [run("H", { x: 1, y: 2, size: 0.5 }), run("2", { x: 1.1, y: 2, size: 0.4, italic: true })], 1);
    expect(h.scale.toArray()).toEqual([1, 1, 1]);
    expect(new THREE.Vector3(0, 1, 0).applyMatrix4(two.matrix).y).toBeCloseTo(3, 10);
    b.dispose();
  });

  it("thickens a bold run with an outline of its own colour, faded with it", () => {
    const b = new TextBatch("font.ttf", 30);
    b.set("a", {}, [run("Bold", { bold: true, color: "#d62728" })], 0.4);
    const [t] = [...b.members()];
    expect([t.color, t.outlineWidth, t.outlineColor, t.outlineOpacity, t.fillOpacity]).toEqual(["#d62728", "3.5%", "#d62728", 0.4, 0.4]);
  });

  it("puts no more than BATCH_MOST runs in one chunk: a page of tens of thousands is a few draw calls", () => {
    const b = new TextBatch("font.ttf", 30);
    for (let i = 0; i < BATCH_MOST + 10; i++) b.set(`k${i}`, {}, [run("N")], 1);
    expect(b.sizes()).toEqual({ labels: BATCH_MOST + 10, members: BATCH_MOST + 10, chunks: 2 });
    expect(b.root.children).toHaveLength(2);
    expect(b.root.children.every((c) => c.renderOrder === 30)).toBe(true);
  });

  it("lets a chunk left empty go: a page set again whole, again and again, keeps as many chunks as it needs", () => {
    const b = new TextBatch("font.ttf", 30);
    const n = BATCH_MOST + 10;
    for (let round = 0; round < 3; round++) {
      // (every label set again, as a change of style or colour sets them: all let go, then all drawn anew)
      b.keepOnly(new Set());
      expect(b.root.children).toHaveLength(0);
      for (let i = 0; i < n; i++) b.set(`k${i}`, {}, [run("N")], 1);
      expect(b.sizes()).toEqual({ labels: n, members: n, chunks: 2 });
      expect(b.root.children).toHaveLength(2);
    }
    // (a label let go and another set fills the room it left)
    b.drop("k0");
    b.set("k-new", {}, [run("O")], 1);
    expect(b.root.children).toHaveLength(2);
    b.dispose();
    expect(b.root.children).toHaveLength(0);
  }, measured(420));

  it("unpacks a member's colour as the page's colours are: the line of troika's shader it replaces is there to be replaced", () => {
    // (./textBatch's PageBatch replaces the line that unpacks a member's colour with Meno's, which reads it as
    // sRGB - were the line to change with troika, Meno's would no longer be put in: this says so first)
    const source = readFileSync(new URL("../../../../../node_modules/troika-three-text/src/BatchedText.js", import.meta.url), "utf8");
    expect(source).toContain(PACKED_COLOUR);
  });

  it("packs a chunk before it is shown: once every member's letters are set, and says it is setting until then", async () => {
    // (troika's setting of letters as it goes: begun as asked, each finished here when the test says)
    const pending: (() => void)[] = [];
    sync.mockImplementation(function (this: Text) {
      const t = this as Text & { _needsSync: boolean; _isSyncing: boolean };
      if (!t._needsSync) return t;
      t._needsSync = false;
      t._isSyncing = true;
      pending.push(() => {
        t._isSyncing = false;
        t.dispatchEvent({ type: "synccomplete" } as never);
      });
      return t;
    });
    const settle = () => new Promise((r) => setTimeout(r, 0));
    const b = new TextBatch("font.ttf", 30);
    b.root.visible = false;
    let told = 0;
    b.onSynced(() => told++);
    b.set("a", {}, [run("OH")], 1);
    b.set("b", {}, [run("NH"), run("2", { y: 1.8, size: 0.35 })], 1);
    const chunk = b.root.children[0] as THREE.Object3D & { pack: () => void };
    const packs = vi.spyOn(chunk, "pack");
    expect(b.setting()).toBe(true);
    // (one member's letters set, two to come: not packed yet)
    pending.shift()!();
    await settle();
    expect(packs).not.toHaveBeenCalled();
    expect(b.setting()).toBe(true);
    // (all set: packed off the page, shown or not - and setting till that is done)
    pending.shift()!();
    pending.shift()!();
    expect(b.setting()).toBe(true);
    await settle();
    expect(packs).toHaveBeenCalledTimes(1);
    expect(b.setting()).toBe(false);
    expect(told).toBeGreaterThan(0);
    // (a label changed in place: set again, then packed again)
    b.set("a", {}, [run("OMe")], 1);
    expect(b.setting()).toBe(true);
    pending.shift()!();
    await settle();
    expect(packs).toHaveBeenCalledTimes(2);
    expect(b.setting()).toBe(false);
    b.dispose();
  });

  it("draws every letter packed where its own label stands until the chunk is packed again without those let go of: none by another's place", async () => {
    // (each label one letter, set at once)
    const sheet = { image: Object.assign(new EventTarget(), { width: 1, height: 1 }) } as unknown as THREE.Texture;
    sync.mockImplementation(function (this: Text) {
      const t = this as unknown as Text & { _needsSync: boolean; _textRenderInfo: object; geometry: { updateGlyphs: (...of: unknown[]) => void } };
      if (!t._needsSync) return t;
      t._needsSync = false;
      const [glyphAtlasIndices, glyphBounds, blockBounds] = [new Float32Array(1), new Float32Array(4), [0, 0, 1, 1]];
      t._textRenderInfo = Object.assign({ glyphAtlasIndices, glyphBounds, blockBounds, sdfTexture: sheet }, { sdfGlyphSize: 64 });
      t.geometry.updateGlyphs(glyphBounds, glyphAtlasIndices, blockBounds);
      t.dispatchEvent({ type: "synccomplete" } as never);
      return t;
    });
    const settle = () => new Promise((r) => setTimeout(r, 0));
    const b = new TextBatch("font.ttf", 30);
    const at = { staysA: 10, goesA: 40, staysB: 20, goesB: 50, goesC: 60, goesD: 70, staysC: 30 };
    for (const [key, x] of Object.entries(at)) b.set(key, {}, [run("O", { x })], 1);
    await settle();
    const chunk = b.root.children[0] as unknown as THREE.Mesh<THREE.BufferGeometry, THREE.Material> & { _prepareForRender: (m: THREE.Material) => void; _dataTextures: { main: THREE.DataTexture } };
    // (a frame: where each letter packed is drawn, as troika's shader reads its member's matrix - the sheet of them read as WebGL reads one, held to its edges)
    const drawnAt = () => {
      chunk._prepareForRender(chunk.material);
      const { data, width, height } = chunk._dataTextures.main.image as unknown as { data: Float32Array; width: number; height: number };
      return [...(chunk.geometry.getAttribute("aTroikaTextBatchMemberIndex").array as Uint16Array)].map((member) => {
        const texel = member * 8 + 3;
        return data[4 * (Math.min(height - 1, Math.floor(texel / width)) * width + (texel % width))];
      });
    };
    expect(drawnAt()).toEqual([10, 40, 20, 50, 60, 70, 30]);
    // (four of seven let go of in the very frame that is drawn, before the chunk is packed again)
    for (const key of Object.keys(at)) if (key.startsWith("goes")) b.fadeKey(key, 0);
    drawnAt();
    b.keepOnly(new Set(["staysA", "staysB", "staysC"]));
    expect(drawnAt()).toEqual([10, 40, 20, 50, 60, 70, 30]);
    await settle();
    expect(drawnAt()).toEqual([10, 20, 30]);
    // (and what the letters' places are kept in is no larger than it need be again)
    expect((chunk._dataTextures.main.image as unknown as { data: Float32Array }).data).toHaveLength(128);
    b.dispose();
  });

  it("says a label is drawn once its chunk is packed with its letters set, and keeps it drawn as it is set again in place", async () => {
    const pending: (() => void)[] = [];
    sync.mockImplementation(function (this: Text) {
      const t = this as Text & { _needsSync: boolean; _isSyncing: boolean };
      if (!t._needsSync) return t;
      t._needsSync = false;
      t._isSyncing = true;
      pending.push(() => {
        t._isSyncing = false;
        t.dispatchEvent({ type: "synccomplete" } as never);
      });
      return t;
    });
    const settle = () => new Promise((r) => setTimeout(r, 0));
    const b = new TextBatch("font.ttf", 30);
    b.root.visible = false;
    b.set("n", {}, [run("H"), run("3", { y: 1.8, size: 0.35 }), run("N")], 1);
    // (a charge beside a carbon drawn without a letter: no letters to wait for)
    b.set("c", {}, [], 1);
    expect([b.shown("n"), b.shown("c"), b.shown("none")]).toEqual([false, true, false]);
    // (two of its three runs set: not packed, not drawn)
    pending.shift()!();
    pending.shift()!();
    await settle();
    expect(b.shown("n")).toBe(false);
    pending.shift()!();
    await settle();
    expect(b.shown("n")).toBe(true);
    // (one made as a pack begun before it ends: not drawn by that pack, its letters still being set)
    b.set("o", {}, [run("O")], 1);
    (b.root.children[0] as THREE.Object3D).dispatchEvent({ type: "synccomplete" } as never);
    expect(b.shown("o")).toBe(false);
    pending.shift()!();
    await settle();
    expect(b.shown("o")).toBe(true);
    // (a structure growing: set again at every frame, what it showed kept till then)
    b.set("n", {}, [run("H", { size: 0.6 }), run("3", { y: 1.8, size: 0.4 }), run("N", { size: 0.6 })], 1);
    expect(b.shown("n")).toBe(true);
    b.keepOnly(new Set(["c"]));
    expect(b.shown("n")).toBe(false);
    b.dispose();
  });
});
