/**
 * A label made bold, and regular again, by a batch's own drawing of it: its strokes grow by as much in every frame, no letter of it gone or
 * fainter on the way, and at the end of it is its new letters as they are drawn at rest.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Text } from "troika-three-text";
import { TextBatch, weighedAt, weightAlone, type BatchRun } from "./textBatch";
import { forgetLetters } from "./setLetters";
import { boldLabel, type TextItem } from "../../../../lib/chem/layout2d";
import { THICKENED } from "../../../../lib/chem/labelFonts";

const WIDE = { "a.woff": 0.5, "a-bold.woff": 0.6 } as Record<string, number>;
const sheet = { image: Object.assign(new EventTarget(), { width: 1, height: 1 }) } as unknown as THREE.Texture;
let pending: (() => void)[] = [];
const setAll = () => pending.splice(0).forEach((f) => f());
beforeEach(() => {
  pending = [];
  vi.spyOn(Text.prototype, "sync").mockImplementation(function (this: Text, callback?: () => void) {
    if (!this._needsSync) return;
    this._needsSync = false;
    this._isSyncing = true;
    const wide = WIDE[this.font!] * this.fontSize;
    const letters = [...this.text];
    pending.push(() => {
      this._isSyncing = false;
      const set = { sdfTexture: sheet, glyphBounds: Float32Array.from(letters.flatMap((_, i) => [i * wide, 0, (i + 1) * wide, 1])), glyphAtlasIndices: Float32Array.from(letters.map((c) => c.charCodeAt(0))), blockBounds: [0, 0, letters.length * wide, 1] } as unknown as NonNullable<Text["textRenderInfo"]>;
      this._textRenderInfo = set;
      this.geometry.updateGlyphs(set.glyphBounds, set.glyphAtlasIndices, set.blockBounds, null, null);
      this.dispatchEvent({ type: "synccomplete" } as never);
      callback?.();
    });
  });
});
afterEach(() => {
  forgetLetters();
  vi.restoreAllMocks();
});

const regular: TextItem = { x: 1, y: 2, text: "OMe", runs: [{ text: "O" }, { text: "Me" }], fontPx: 1 };
const bold = boldLabel(regular);
const runs = (t: TextItem, dx = 0): BatchRun[] => {
  const heavy = !!t.runs![0].bold;
  const font = heavy ? { font: "a-bold.woff" } : {};
  return ["O", "Me"].map((text, i) => ({ text, x: 1 + dx + i * (heavy ? 0.6 : 0.5), y: 2, size: 1, color: "#141414", italic: false, bold: false, ...font }));
};
/** How each letter drawn of `b` is: its file, how strong, how far its ink stands out, where it starts and how wide it is drawn. */
const drawn = (b: TextBatch) =>
  [...b.members()].map((t) => {
    const outline = !!t.outlineWidth;
    return { text: t.text, bold: t.font === "a-bold.woff", strength: outline ? t.outlineOpacity! : t.fillOpacity!, both: outline && t.fillOpacity! > 0, out: Number(t.outlineWidth || 0), x: t.position.x, wide: t.scale.x * (t.textRenderInfo ? t.textRenderInfo.blockBounds[2] : 0) };
  });
const made = (): TextBatch => {
  const b = new TextBatch("a.woff", 30);
  b.set("atom-1", regular, runs(regular), 1);
  setAll();
  return b;
};

describe("a label made bold", () => {
  it("is one made bold alone, or regular again alone", () => {
    expect([weightAlone(regular, bold), weightAlone(bold, regular)]).toEqual([1, 0]);
    expect(weightAlone({ ...regular, runs: undefined }, { ...regular, runs: [{ text: "OMe", bold: true }] })).toBe(1);
    expect([weightAlone(regular, regular), weightAlone(bold, bold), weightAlone(regular, { ...bold, text: "OEt", runs: [{ text: "O", bold: true }, { text: "Et", bold: true }] }), weightAlone(regular, { ...bold, fontPx: 2 })]).toEqual([null, null, null, null]);
  });

  it("is as thick by its regular letters as by its bold ones in every frame, one of them whole all the while", () => {
    for (let k = 0; k <= 20; k++) {
      const [light, heavy] = [weighedAt(false, k / 20), weighedAt(true, k / 20)];
      expect(light.out - heavy.out).toBeCloseTo(THICKENED, 9);
      expect(Math.max(light.strength, heavy.strength)).toBe(1);
      // (drawn fainter than whole, never both: they would be darker together than either)
      expect(weighedAt(false, k / 20, 0.6).strength + weighedAt(true, k / 20, 0.6).strength).toBe(1);
    }
    expect([weighedAt(false, 0), weighedAt(true, 1)]).toEqual([{ out: 0, strength: 1 }, { out: 0, strength: 1 }]);
  });

  it("keeps the letters it had till its new ones are set, and grows evenly into them from there", () => {
    const b = made();
    expect(b.set("atom-1", bold, runs(bold), 1, true)).toBe(true);
    for (let k = 0; k < 3; k++) b.weigh(0.1);
    const waits = drawn(b).filter((l) => !l.bold);
    expect(waits.map((l) => [l.text, l.strength, l.x, l.wide])).toEqual([["O", 1, 1, 0.5], ["Me", 1, 1.5, 1]]);
    expect(waits.every((l) => l.out < 1e-5)).toBe(true);
    setAll();
    const out: number[] = [];
    for (let k = 1; k < 10; k++) {
      expect(b.weigh(0.1)).toBe(true);
      const now = drawn(b);
      const [o, me, O, Me] = [now.find((l) => !l.bold && l.text === "O")!, now.find((l) => !l.bold && l.text === "Me")!, now.find((l) => l.bold && l.text === "O")!, now.find((l) => l.bold && l.text === "Me")!];
      expect(Math.max(o.strength, O.strength)).toBe(1);
      expect(now.some((l) => l.both)).toBe(false);
      // (each where the other is, and as wide, with what stands out past it)
      for (const [p, q] of [[o, O], [me, Me]]) expect(p.x + p.wide / 2).toBeCloseTo(q.x + q.wide / 2, 6);
      expect(o.x + o.wide / 2).toBeCloseTo(1 + (0.5 + 0.01 * k) / 2, 6);
      out.push(o.out);
    }
    out.slice(1).forEach((v, k) => expect(v - out[k]).toBeCloseTo(THICKENED / 10, 9));
    expect(b.weigh(0.11)).toBe(false);
    // (there: its bold letters alone, drawn as any at rest)
    expect(drawn(b)).toEqual([
      { text: "O", bold: true, strength: 1, both: false, out: 0, x: 1, wide: 0.6 },
      { text: "Me", bold: true, strength: 1, both: false, out: 0, x: 1.6, wide: 1.2 },
    ]);
    b.dispose();
  });

  it("turned round on its way goes back from as far as it is, and is carried as it goes", () => {
    const b = made();
    b.set("atom-1", bold, runs(bold), 1, true);
    setAll();
    for (let k = 0; k < 4; k++) b.weigh(0.1);
    const then = drawn(b).sort((p, q) => +p.bold - +q.bold);
    b.set("atom-1", regular, runs(regular), 1, true);
    setAll();
    const now = drawn(b).sort((p, q) => +p.bold - +q.bold);
    now.forEach((l, i) => Object.entries(l).forEach(([k, v]) => (typeof v === "number" ? expect(v).toBeCloseTo(then[i][k as "x"], 6) : expect(v).toBe(then[i][k as "text"]))));
    expect(b.carry("atom-1", { ...regular, x: 4 })).toBe(true);
    const on = drawn(b).sort((p, q) => +p.bold - +q.bold);
    now.forEach((l, i) => expect(on[i].x).toBeCloseTo(l.x + 3, 6));
    for (let k = 0; k < 3; k++) expect(b.weigh(0.1)).toBe(true);
    expect(b.weigh(0.11)).toBe(false);
    expect(drawn(b).map((l) => [l.text, l.bold, l.x, l.wide])).toEqual([["O", false, 4, 0.5], ["Me", false, 4.5, 1]]);
    b.dispose();
  });

  it("that becomes another label on its way, or is not told to go over, is that at once", () => {
    const b = made();
    b.set("atom-1", bold, runs(bold), 1, true);
    setAll();
    b.weigh(0.3);
    const other: TextItem = { ...bold, text: "N", runs: [{ text: "N", bold: true }] };
    expect(b.set("atom-1", other, [{ ...runs(bold)[0], text: "N" }], 1, true)).toBe(false);
    // (its letters still to be set: what stands for them is whole)
    expect(drawn(b).filter((l) => l.text !== "N").map((l) => [l.text, l.strength, l.out])).toEqual([["O", 1, 0], ["Me", 1, 0]]);
    setAll();
    b.root.updateMatrixWorld();
    expect(drawn(b).map((l) => [l.text, l.strength, l.wide, l.out])).toEqual([["N", 1, 0.6, 0]]);
    expect(b.weigh(0.1)).toBe(false);
    const c = made();
    expect(c.set("atom-1", bold, runs(bold), 1)).toBe(false);
    setAll();
    c.root.updateMatrixWorld();
    expect(drawn(c).map((l) => l.bold)).toEqual([true, true]);
    b.dispose();
    c.dispose();
  });
});
