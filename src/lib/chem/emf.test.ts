import { describe, expect, it } from "vitest";
import { colorRef, emfComments, emfPlusRecords, emfRecords, layoutEmf, MOST_EMF_BYTES, plainSize } from "./emf";
import { drawingLayout } from "../../ui/features/Workspace/fileActions";
import { ACS_1996, MENO } from "./style";
import { createSVG, SolidsNotDrawn } from "./layout2d";
import { levelParts } from "./levelledPicture";
import { NOMINAL_BOND_LENGTH } from "./acs";
import { MARK_SCALE } from "../../ui/features/Workspace/chem/marks";
import type { Drawn, Model } from "../../ui/features/Workspace/store/types";

const L = NOMINAL_BOND_LENGTH;
// an ethanol: two lines, a wedge, and an OH label
const model: Model = {
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: L * 0.866, y: L / 2, r: 0.9, el: "C" },
    { id: 3, x: L * 1.732, y: 0, r: 0.9, el: "O" },
  ],
  bonds: [
    { id: 4, a: 2, b: 1, order: 1, stereo: "up" },
    { id: 5, a: 2, b: 3, order: 1, stereo: "none" },
  ],
};
const aromatic = { aromaticEnabled: false, aromaticRings: {} };
/** A bitmap of molecules in 3D, `width` by `height`, as the canvas gives one: its PNG and its pixels. */
const drawnAs = (bounds: { min: { x: number; y: number }; max: { x: number; y: number } }, png = new Uint8Array([137, 80, 78, 71]), width = 2, height = 2) => ({
  png,
  rgba: new Uint8Array(width * height * 4),
  width,
  height,
  bounds,
});

describe("layoutEmf", () => {
  const { layout, opts } = drawingLayout(model, aromatic, ACS_1996);
  const carried = new TextEncoder().encode("MENO{}");
  const { emf, widthPt, heightPt } = layoutEmf(layout, opts, carried);
  const records = emfRecords(emf)!;
  const types = records.map((r) => r.type);

  it("is an EMF whose every record is a whole number of words, as the header counts them", () => {
    expect(records).not.toBeNull();
    const v = new DataView(emf.buffer);
    expect(v.getUint32(48, true)).toBe(emf.length);
    expect(v.getUint32(52, true)).toBe(records.length);
    expect(emf.length % 4).toBe(0);
    expect(types[0]).toBe(1);
    expect(types[types.length - 1]).toBe(14);
  });

  it("is the style's own size: a bond of 14.4 pt", () => {
    const bondsAcross = 1.732 + 2 * opts.paddingPx / layout.zoom / L;
    expect(widthPt).toBeGreaterThan(14.4 * 1.732);
    expect(widthPt).toBeLessThan(14.4 * bondsAcross + 20);
    expect(heightPt).toBeGreaterThan(0);
    // the frame, in hundredths of a millimetre, says the same
    const frame = new DataView(emf.buffer).getInt32(32, true);
    expect(frame).toBe(Math.round((widthPt / 72) * 2540));
  });

  it("says its reference device is 96 pixels to the inch, across and down, in millimetres as in micrometres", () => {
    const v = new DataView(emf.buffer);
    const [px, py, mmx, mmy, umx, umy] = [72, 76, 80, 84, 100, 104].map((at) => v.getInt32(at, true));
    expect(px / (mmx / 25.4)).toBe(96);
    expect(py / (mmy / 25.4)).toBe(96);
    expect(px / (umx / 25_400)).toBe(96);
    expect(py / (umy / 25_400)).toBe(96);
  });

  it("carries what it is given in a comment, and draws lines, the wedge and the label", () => {
    expect(emfComments(emf).map((c) => new TextDecoder().decode(c))).toEqual(["MENO{}"]);
    expect(types).toContain(4); // polyline
    expect(types).toContain(3); // polygon: the wedge
    // the label, run by run (the O on its atom, the H after it)
    const s = records
      .filter((r) => r.type === 84)
      .map((text) => {
        const v = new DataView(text.body.buffer, text.body.byteOffset, text.body.byteLength);
        const chars = v.getUint32(36, true);
        const at = v.getUint32(40, true) - 8;
        return String.fromCharCode(...Array.from({ length: chars }, (_, i) => v.getUint16(at + 2 * i, true)));
      })
      .join("");
    expect(s).toBe("OH");
    // the font it is set in is the style's
    const font = records.find((r) => r.type === 82)!;
    const face = String.fromCharCode(...new Uint16Array(font.body.slice(32, 32 + 10).buffer));
    expect(face).toBe("Arial");
  });

  it("draws it all again in EMF+, smooth, for Office: the same shapes in the same places", () => {
    const plus = emfPlusRecords(emf);
    const count = (t: number) => plus.filter((r) => r.type === t).length;
    const gdi = (t: number) => types.filter((x) => x === t).length;
    // EMF+'s header right after the file's, saying there are two drawings; its end last
    const second = new DataView(records[1].body.buffer, records[1].body.byteOffset);
    expect(records[1].type).toBe(70);
    expect(second.getUint32(4, true)).toBe(0x2b464d45); // "EMF+"
    expect(plus[0].type).toBe(0x4001);
    expect(plus[0].flags & 1).toBe(1);
    expect(plus[plus.length - 1].type).toBe(0x4002);
    expect(types[types.length - 2]).toBe(70);
    // smooth lines and letters
    expect(plus.find((r) => r.type === 0x401e)!.flags & 1).toBe(1);
    expect(plus.find((r) => r.type === 0x401f)!.flags).toBe(4);
    // a record for each of GDI's
    expect(count(0x400d)).toBe(gdi(4));
    expect(count(0x400c)).toBe(gdi(3));
    expect(count(0x400e) + count(0x400f)).toBe(gdi(42));
    // where GDI draws a line, in pixels
    const line = records.find((r) => r.type === 4)!;
    const lv = new DataView(line.body.buffer, line.body.byteOffset, line.body.byteLength);
    const drawn = plus.find((r) => r.type === 0x400d)!.data;
    expect(drawn.getUint32(0, true)).toBe(2);
    expect(drawn.getFloat32(4, true)).toBeCloseTo(lv.getInt32(20, true) / 20, 4);
    expect(drawn.getFloat32(8, true)).toBeCloseTo(lv.getInt32(24, true) / 20, 4);
    expect(drawn.getFloat32(12, true)).toBeCloseTo(lv.getInt32(28, true) / 20, 4);
    // the label, letter by letter, in the style's typeface
    const text = plus
      .filter((r) => r.type === 0x4036)
      .map((r) => {
        const n = r.data.getUint32(12, true);
        return String.fromCharCode(...Array.from({ length: n }, (_, i) => r.data.getUint16(16 + 2 * i, true)));
      })
      .join("");
    expect(text).toBe("OH");
    const font = plus.find((r) => r.type === 0x4008 && ((r.flags >> 8) & 0x7f) === 6)!.data;
    const face = Array.from({ length: font.getUint32(20, true) }, (_, i) => font.getUint16(24 + 2 * i, true));
    expect(String.fromCharCode(...face)).toBe("Arial");
  });

  it("draws each line with a pen of its own width, however many widths there are", () => {
    // more widths than EMF+ has slots for pens
    const lines = Array.from({ length: 70 }, (_, i) => ({ x1: 0, y1: i, x2: 10, y2: i, widthPx: 1 + i / 10 }));
    const many = { ...layout, lines, polys: [], texts: [], circles: [], fills: [] };
    const plus = emfPlusRecords(layoutEmf(many, opts).emf);
    const pens = new Map<number, number>();
    const widths: number[] = [];
    for (const r of plus) {
      if (r.type === 0x4008 && ((r.flags >> 8) & 0x7f) === 2) pens.set(r.flags & 0xff, r.data.getFloat32(16, true));
      if (r.type === 0x400d) widths.push(pens.get(r.flags & 0xff)!);
    }
    expect(Math.max(...pens.keys())).toBeLessThan(64);
    expect(widths).toHaveLength(70);
    widths.forEach((width, i) => expect(width).toBeCloseTo(Math.round(lines[i].widthPx * 20) / 20, 4));
  });

  it("asks for the typeface's italic for an italic run: the t of Ot-Bu", () => {
    const ether: Model = {
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 2, x: L, y: 0, r: 0.9, el: "Ot-Bu" },
      ],
      bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }],
    };
    const drawn = drawingLayout(ether, aromatic, ACS_1996);
    const fonts = emfRecords(layoutEmf(drawn.layout, drawn.opts).emf)!.filter((r) => r.type === 82);
    // one font upright, one italic (EXTCREATEFONTINDIRECTW: lfItalic)
    expect(fonts.map((f) => f.body[24]).sort()).toEqual([0, 1]);
  });

  it("reads no records out of what is not an EMF", () => {
    expect(emfRecords(new Uint8Array(100))).toBeNull();
    expect(emfComments(new Uint8Array(4))).toEqual([]);
  });
});

describe("colorRef", () => {
  it("turns a CSS colour into Windows' blue-green-red", () => {
    expect(colorRef("black")).toBe(0);
    expect(colorRef("#336699")).toBe(0x996633);
    expect(colorRef("#f00")).toBe(0x0000ff);
    expect(colorRef("rgb(1, 2, 3)")).toBe(0x030201);
    expect(colorRef(undefined)).toBe(0);
  });
});

describe("molecules in 3D in an EMF", () => {
  const water3d = {
    atoms: [
      { el: "O", x: 0, y: 0, z: 0 },
      { el: "H", x: 0.76, y: 0.59, z: 0 },
      { el: "H", x: -0.76, y: 0.59, z: 0.3 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
    at: { x: 6, y: 0 },
  };
  const { layout, opts } = drawingLayout({ ...model, molecules3d: [water3d] }, aromatic, ACS_1996);
  // (the drawing alone: an EMF with no picture in it)
  const flat = drawingLayout(model, aromatic, ACS_1996);
  const emf = layoutEmf(flat.layout, flat.opts).emf;

  it("takes in the molecule, beside the drawing", () => {
    expect(layout.solids!.filter((m) => m.kind === "ball")).toHaveLength(3);
    expect(layout.solids!.filter((m) => m.kind === "stick")).toHaveLength(2);
    expect(layout.bounds.max.x).toBeGreaterThan(6);
  });

  it("is refused without the bitmap the molecules were drawn as - none given, or its pixels not the size it says - and no EMF made of them", () => {
    const bounds = { min: { x: 4, y: -2 }, max: { x: 8, y: 2 } };
    expect(() => layoutEmf(layout, opts, new TextEncoder().encode("MENO{}"))).toThrow(SolidsNotDrawn);
    expect(() => layoutEmf(layout, opts, undefined, { ...drawnAs(bounds), rgba: new Uint8Array(3) })).toThrow(SolidsNotDrawn);
    // (the drawing alone needs none)
    expect(emfComments(emf)).toEqual([]);
    expect(emf.length % 4).toBe(0);
  });

  it("draws the molecules from the bitmap they were drawn as, EMF+ its PNG - whole, or in parts when large - and GDI its pixels, nothing else for them", () => {
    const bounds = { min: { x: 4, y: -2 }, max: { x: 8, y: 2 } };
    for (const size of [200, 200000]) {
      const png = new Uint8Array(size).map((_, i) => i % 251);
      const withPicture = layoutEmf(layout, opts, undefined, drawnAs(bounds, png, 300, 300)).emf;
      const p = emfPlusRecords(withPicture);
      // no ellipse for either - the picture for EMF+, its pixels blended in for GDI
      expect(p.filter((r) => r.type === 0x400e)).toHaveLength(0);
      expect(emfRecords(withPicture)!.filter((r) => r.type === 42)).toHaveLength(0);
      expect(emfRecords(withPicture)!.filter((r) => r.type === 114)).toHaveLength(1);
      const images = p.filter((r) => r.type === 0x4008 && ((r.flags >> 8) & 0x7f) === 5);
      const draw = p.filter((r) => r.type === 0x401a);
      expect(draw).toHaveLength(1);
      // the object it draws is the image, its parts together the PNG as given
      expect(draw[0].flags & 0xff).toBe(images[0].flags & 0xff);
      const continued = (images[0].flags & 0x8000) !== 0;
      expect(continued).toBe(size > 0xfff0);
      const bytes = images.flatMap((r) => {
        const at = continued ? 4 : 0;
        return Array.from(new Uint8Array(r.data.buffer, r.data.byteOffset + at, r.data.byteLength - at));
      });
      expect(bytes.slice(28, 28 + size)).toEqual(Array.from(png));
      expect(withPicture.length % 4).toBe(0);
    }
  });

  it("draws a picture smoothed: an EmfPlusSetInterpolationMode record straight before each DrawImage, and none in an EMF with no picture", () => {
    // [MS-EMFPLUS] 2.3.6.4 EmfPlusSetInterpolationMode: Type 0x4021; Flags, its low byte the mode: HighQualityBicubic,
    // 7 (2.1.1.16); Size 12; DataSize 0 - in a comment of its own after "EMF+"
    const smooth = [0x45, 0x4d, 0x46, 0x2b, 0x21, 0x40, 0x07, 0x00, 0x0c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    const plusComments = (e: Uint8Array) =>
      (emfRecords(e) ?? [])
        .filter((r) => r.type === 70)
        .map((r) => Array.from(r.body.subarray(4, 4 + new DataView(r.body.buffer, r.body.byteOffset, 4).getUint32(0, true))))
        .filter((c) => c[0] === 0x45 && c[1] === 0x4d && c[2] === 0x46 && c[3] === 0x2b);
    const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
    // no picture: no such record
    expect(plusComments(emf).some((c) => c[4] === 0x21 && c[5] === 0x40)).toBe(false);
    const bounds = { min: { x: 4, y: -2 }, max: { x: 8, y: 2 } };
    for (const size of [200, 200000]) {
      const png = new Uint8Array(size).map((_, i) => i % 251);
      const c = plusComments(layoutEmf(layout, opts, undefined, drawnAs(bounds, png, 300, 300)).emf);
      const draws = c.map((x, i) => (x[4] === 0x1a && x[5] === 0x40 ? i : -1)).filter((i) => i >= 0);
      expect(draws).toHaveLength(1);
      for (const i of draws) expect(c[i - 1]).toEqual(smooth);
      expect(c.filter((x) => same(x, smooth))).toHaveLength(draws.length);
    }
  });

  it("counts in a picture in parts the padding its parts carry, so that they add up to the total each says ([MS-EMFPLUS] 2.3.5.1)", () => {
    const bounds = { min: { x: 4, y: -2 }, max: { x: 8, y: 2 } };
    // PNGs of every length modulo 4, either side of where one record is too small (the image's 28-byte header with them)
    const lengths = [0xfff0 - 28 - 3, 0xfff0 - 28, 0xfff0 - 28 + 1, 0xfff0 - 28 + 2, 0xfff0 - 28 + 3, 0xfff0 - 28 + 4, 200000, 200001, 200002, 200003];
    for (const size of lengths) {
      const png = new Uint8Array(size).map((_, i) => 1 + (i % 251));
      const p = emfPlusRecords(layoutEmf(layout, opts, undefined, drawnAs(bounds, png, 300, 300)).emf);
      const parts = p.filter((r) => r.type === 0x4008 && ((r.flags >> 8) & 0x7f) === 5);
      const whole = 28 + size;
      const padded = whole + ((4 - (whole % 4)) % 4);
      // every part's data whole words, as DataSize is
      for (const r of parts) expect(r.data.byteLength % 4, `${size}`).toBe(0);
      if (whole <= 0xfff0) {
        // (one record, no total: as it was)
        expect(parts, `${size}`).toHaveLength(1);
        expect(parts[0].flags & 0x8000).toBe(0);
        continue;
      }
      // each part continued but the last; each says the same total, the padded size, and the parts' data add up to it
      expect(parts.map((r) => (r.flags & 0x8000) !== 0)).toEqual(parts.map(() => true));
      const totals = parts.map((r) => r.data.getUint32(0, true));
      expect(new Set(totals), `${size}`).toEqual(new Set([padded]));
      const sum = parts.reduce((n, r) => n + r.data.byteLength - 4, 0);
      expect(sum, `${size}`).toBe(padded);
      // the PNG whole in them, and nothing after it but the padding's zeros
      const bytes = parts.flatMap((r) => Array.from(new Uint8Array(r.data.buffer, r.data.byteOffset + 4, r.data.byteLength - 4)));
      expect(bytes.slice(28, 28 + size)).toEqual(Array.from(png));
      expect(bytes.slice(28 + size).every((b) => b === 0)).toBe(true);
      expect(bytes.length - whole).toBeLessThan(4);
    }
  });

  it("blends the same pixels in for GDI: premultiplied, bottom row first", () => {
    const bounds = { min: { x: 4, y: -2 }, max: { x: 8, y: 2 } };
    // two pixels across, two down: the top row red, half there; the bottom blue
    const rgba = new Uint8Array([255, 0, 0, 128, 255, 0, 0, 128, 0, 0, 255, 255, 0, 0, 255, 255]);
    const emf2 = layoutEmf(layout, opts, undefined, { png: new Uint8Array(8), rgba, width: 2, height: 2, bounds }).emf;
    const gdi = emfRecords(emf2)!;
    expect(gdi.filter((r) => r.type === 42)).toHaveLength(0);
    const blend = gdi.filter((r) => r.type === 114);
    expect(blend).toHaveLength(1);
    const v = new DataView(blend[0].body.buffer, blend[0].body.byteOffset, blend[0].body.byteLength);
    expect(v.getUint32(32, true)).toBe(0x01ff0000);
    expect([v.getInt32(92, true), v.getInt32(96, true)]).toEqual([2, 2]);
    const bits = Array.from(blend[0].body.subarray(140, 156));
    // bottom row (blue) first, as BGRA; then the red, its colour times its alpha
    expect(bits).toEqual([255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 128, 128, 0, 0, 128, 128]);
    expect(emf2.length % 4).toBe(0);
  });

  it("draws for GDI the pixels given it where they are fewer than the PNG's - in the same place - and the PNG whole for EMF+", () => {
    const bounds = { min: { x: 4, y: -2 }, max: { x: 8, y: 2 } };
    const blendOf = (e: Uint8Array) => {
      const { body } = emfRecords(e)!.find((r) => r.type === 114)!;
      return new DataView(body.buffer, body.byteOffset, body.byteLength);
    };
    const imageOf = (e: Uint8Array) => {
      const p = emfPlusRecords(e);
      const image = p.find((r) => r.type === 0x4008 && ((r.flags >> 8) & 0x7f) === 5)!.data;
      const draw = p.find((r) => r.type === 0x401a)!.data;
      // (the image's size, and the part of it drawn: all)
      return [image.getUint32(8, true), image.getUint32(12, true), draw.getFloat32(16, true), draw.getFloat32(20, true)];
    };
    const whole = layoutEmf(layout, opts, undefined, drawnAs(bounds, undefined, 40, 20)).emf;
    const fewer = layoutEmf(layout, opts, undefined, { ...drawnAs(bounds, undefined, 40, 20), rgba: new Uint8Array(10 * 5 * 4), rgbaSize: { width: 10, height: 5 } }).emf;
    expect(imageOf(whole)).toEqual([40, 20, 40, 20]);
    expect(imageOf(fewer)).toEqual([40, 20, 40, 20]);
    const [w, f] = [blendOf(whole), blendOf(fewer)];
    // [MS-EMF] 2.3.1.1: cxSrc, cySrc; and the DIB's own width and height
    expect([w.getInt32(92, true), w.getInt32(96, true), w.getInt32(104, true), w.getInt32(108, true)]).toEqual([40, 20, 40, 20]);
    expect([f.getInt32(92, true), f.getInt32(96, true), f.getInt32(104, true), f.getInt32(108, true)]).toEqual([10, 5, 10, 5]);
    expect(f.getUint32(88, true)).toBe(10 * 5 * 4);
    // (where it goes on the page, and how large: the same)
    const place = (v: DataView) => [16, 20, 24, 28].map((at) => v.getInt32(at, true));
    expect(place(f)).toEqual(place(w));
    // (pixels not the size said for them: refused)
    expect(() => layoutEmf(layout, opts, undefined, { ...drawnAs(bounds, undefined, 40, 20), rgbaSize: { width: 10, height: 5 } })).toThrow(SolidsNotDrawn);
  });

  it("is the image drawn in 3D in the SVG, where the image says - and refused with none", () => {
    const image = { href: "data:image/png;base64,AAAA", bounds: { min: { x: 4, y: -2 }, max: { x: 8, y: 2 } } };
    const svg = createSVG({ ...layout, solidsImage: image }, opts);
    expect(svg).toContain('<image href="data:image/png;base64,AAAA" x="4" y="-2" width="4" height="4"');
    expect(svg).not.toContain("<circle");
    expect(() => createSVG(layout, opts)).toThrow(SolidsNotDrawn);
  });

  it("is only the molecule, where there is no drawing", () => {
    const alone = drawingLayout({ atoms: [], bonds: [], molecules3d: [water3d] }, aromatic, ACS_1996).layout;
    expect(Number.isFinite(alone.bounds.min.x) && Number.isFinite(alone.bounds.max.y)).toBe(true);
    expect(alone.bounds.min.x).toBeGreaterThan(4);
  });
});

describe("measurements in a picture", () => {
  // water, and the distance between its two hydrogens measured on it
  const water3d = {
    atoms: [
      { el: "O", x: 0, y: 0, z: 0 },
      { el: "H", x: 0.76, y: 0.59, z: 0 },
      { el: "H", x: -0.76, y: 0.59, z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
    at: { x: 6, y: 0 },
    measures: [{ id: 1, atoms: [1, 2] }],
  };
  const { layout, opts } = drawingLayout({ ...model, molecules3d: [water3d] }, aromatic, ACS_1996);
  const text = "1.520 Å";
  // the molecules as a picture made with WebGL has them: an image, their
  // measurements' lines and fans drawn into it, in depth among the atoms
  const bounds = { min: { x: 5, y: -1 }, max: { x: 7, y: 1 } };
  const imaged = { ...layout, solidsImage: { href: "data:image/png;base64,AAAA", bounds } };
  const solids = drawnAs(bounds);

  it("are taken in, over the molecules: dashes, the value, and room for it", () => {
    expect(layout.measures).toHaveLength(1);
    const m = layout.measures![0];
    expect(m.text).toBe(text);
    expect(m.lines.length).toBeGreaterThan(3);
    // (written about where the two atoms meet - beside it, where it would cover a hydrogen's ball - the molecule placed at x 6; "1.520 Å" is a little wider than it was)
    expect(Math.abs(m.label.x - 6)).toBeLessThan(1.5);
    expect(layout.bounds.max.x).toBeGreaterThan(m.label.x);
  });

  it("are not drawn without the molecules' image: the SVG and the EMF refused", () => {
    expect(() => createSVG(layout, opts)).toThrow(SolidsNotDrawn);
    expect(() => layoutEmf(layout, opts)).toThrow(SolidsNotDrawn);
    // (nor with the molecules gone and a measurement's lines left: they are of the molecules)
    expect(() => createSVG({ ...layout, solids: [] }, opts)).toThrow(SolidsNotDrawn);
  });

  it("are each a chip, the canvas's, drawn in the molecules' image - in an EMF, nothing of them written over it, in GDI or EMF+", () => {
    expect(layout.measures![0].chip).toBeDefined();
    const { emf } = layoutEmf(layout, opts, undefined, solids);
    const records = emfRecords(emf)!;
    const units = [...text].map((c) => c.charCodeAt(0));
    const written = records.filter((r) => r.type === 84).some((r) => {
      const v = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
      const n = v.getUint32(36, true);
      const at = v.getUint32(40, true) - 8;
      return n === units.length && units.every((u, i) => v.getUint16(at + 2 * i, true) === u);
    });
    expect(written).toBe(false);
    // (the same picture with no measurement: as many filled shapes, GDI's and EMF+'s - no ground for a value)
    const polygons = (emf: Uint8Array) => emfRecords(emf)!.filter((r) => r.type === 3).length;
    const fills = (emf: Uint8Array) => emfPlusRecords(emf).filter((r) => r.type === 0x400c).length;
    const none = layoutEmf({ ...layout, measures: [] }, opts, undefined, solids).emf;
    expect(fills(emf)).toBe(fills(none));
    expect(polygons(emf)).toBe(polygons(none));
    expect(emf.length % 4).toBe(0);
  });

  it("leave their lines and values to the molecules' image, in an SVG: neither drawn nor written over it", () => {
    const svg = createSVG(imaged, opts);
    expect(svg).not.toMatch(/<line [^>]*stroke="#1e90ff"/);
    expect(svg).not.toContain(text);
    expect(svg).not.toContain('fill="white" fill-opacity="0.9"');
  });
});

describe("molecules in 3D on several levels of a picture, whatever number of pens it has beside", () => {
  it("are each drawn from its own image and with the images' attributes, also where every slot is taken", () => {
    const o = (level: number, x: number) => ({ atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x, y: 0 }, level });
    const bounds = { min: { x: 0, y: -1 }, max: { x: 1, y: 1 } };
    const images = [1, 2, 3].map((n) => drawnAs(bounds, new Uint8Array([137, 80, 78, 71, n, n, n, n])));
    for (let pens = 52; pens < 68; pens++) {
      // (so many frames, each in a colour of its own, under all three)
      const shapes = Array.from({ length: pens }, (_, k) => ({ id: k + 1, kind: "rect" as const, x0: k, y0: 0, x1: k + 0.5, y1: 1, fill: "none" as const, stroke: `#0000${(k + 16).toString(16)}` }));
      const { layout, opts } = drawingLayout({ atoms: [], bonds: [], shapes, molecules3d: [o(1, 2), o(2, 4), o(3, 6)] } as unknown as Drawn, aromatic, ACS_1996);
      const held = levelParts(layout).map((p) => p.level);
      expect(held.filter((l) => l > 0)).toEqual([1, 2, 3]);
      const { emf } = layoutEmf(layout, opts, undefined, held.map((l) => images[l - 1]));
      // what lies in each slot as each picture is drawn from it: EmfPlusObject 0x4008, its slot the low byte of its flags and its type the next seven bits
      // (5 an image, 8 its attributes); EmfPlusDrawImage 0x401a, the image's slot in its flags and the attributes' in its first word
      const slots = new Map<number, { type: number; last: number }>();
      const drawnOf: unknown[] = [];
      for (const r of emfPlusRecords(emf)) {
        if (r.type === 0x4008) slots.set(r.flags & 0xff, { type: (r.flags >> 8) & 0x7f, last: r.data.getUint8(r.data.byteLength - 1) });
        if (r.type === 0x401a) drawnOf.push([slots.get(r.flags & 0xff), slots.get(r.data.getUint32(0, true))?.type]);
      }
      expect([pens, drawnOf]).toEqual([pens, [1, 2, 3].map((last) => [{ type: 5, last }, 8])]);
    }
  });
});

describe("an electron-pushing arrow in a picture", () => {
  // HO- and bromomethane, an SN2's two arrows
  const sn2: Model = {
    atoms: [
      { id: 1, x: -2 * L, y: 0, r: 0.9, el: "O", charge: -1 },
      { id: 2, x: 0, y: 0, r: 0.9, el: "C" },
      { id: 3, x: L, y: 0, r: 0.9, el: "Br" },
    ],
    bonds: [{ id: 10, a: 2, b: 3, order: 1 }],
  };
  const drawn: Drawn = {
    ...sn2,
    relations: [
      { id: 1, kind: "electrons", ends: [{ atom: 1 }, { atom: 2 }] },
      { id: 2, kind: "electrons", ends: [{ bond: 10 }, { atom: 3 }] },
    ],
  };
  const { layout, opts } = drawingLayout(drawn, aromatic, ACS_1996);

  it("is its line as a curve - the start, then three points for each segment - and its head filled", () => {
    expect(layout.curves).toHaveLength(2);
    for (const c of layout.curves!) expect((c.points.length - 1) % 3).toBe(0);
  });

  it("is written in an SVG as the curve it is", () => {
    const svg = createSVG(layout, opts);
    expect(svg).toMatch(/<path d="M[^"]*C[^"]*" fill="none"[^>]*stroke-linecap/);
  });

  it("is written in an EMF as Bezier curves, for EMF+ and for GDI alike", () => {
    const { emf } = layoutEmf(layout, opts);
    expect(emfRecords(emf)!.filter((r) => r.type === 2)).toHaveLength(2); // EMR_POLYBEZIER
    expect(emfPlusRecords(emf).filter((r) => r.type === 0x4019)).toHaveLength(2); // EmfPlusDrawBeziers
  });

  /** Of a line ending at `end`, coming from `from`, and a head from its back's middle `back` to its point `tip`: how far the line ends off the back's middle, and how far off the head's axis the line's way is, by sine. */
  const joint = (from: number[], end: number[], back: number[], tip: number[]) => {
    const way = [end[0] - from[0], end[1] - from[1]];
    const axis = [tip[0] - back[0], tip[1] - back[1]];
    return { off: Math.hypot(end[0] - back[0], end[1] - back[1]), sine: (way[0] * axis[1] - way[1] * axis[0]) / (Math.hypot(way[0], way[1]) * Math.hypot(axis[0], axis[1])), along: way[0] * axis[0] + way[1] * axis[1] };
  };

  it("meets its head in an SVG where the canvas has it: on the middle of the head's back, going the way the head points", () => {
    const svg = createSVG(layout, opts);
    const curves = [...svg.matchAll(/<path d="(M[^"]*C[^"]*)" fill="none"/g)].map((x) => x[1].match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number));
    const heads = [...svg.matchAll(/<path d="(M [^"]*Z)" fill="[^"]*" stroke="none"/g)].map((x) => x[1].match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number)).filter((n) => n.length === 8);
    expect(curves).toHaveLength(2);
    for (const c of curves) {
      const end = c.slice(-2);
      const from = c.slice(-4, -2);
      // (a full head: its point, a barb, its back's middle, the other barb)
      const head = heads.find((h) => Math.hypot(h[4] - end[0], h[5] - end[1]) < 1e-9)!;
      expect(head).toBeDefined();
      const j = joint(from, end, head.slice(4, 6), head.slice(0, 2));
      expect(j.off).toBe(0);
      expect(Math.abs(j.sine)).toBeLessThan(1e-9);
      expect(j.along).toBeGreaterThan(0);
    }
  });

  it("meets its head in an EMF there too, as near as the EMF's whole units come", () => {
    const { emf } = layoutEmf(layout, opts);
    const records = emfRecords(emf)!;
    const pointsOf = (body: Uint8Array) => {
      const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
      return Array.from({ length: v.getUint32(16, true) }, (_, i) => [v.getInt32(20 + 8 * i, true), v.getInt32(24 + 8 * i, true)]);
    };
    const curves = records.filter((r) => r.type === 2).map((r) => pointsOf(r.body)); // EMR_POLYBEZIER
    const heads = records.filter((r) => r.type === 3).map((r) => pointsOf(r.body)).filter((p) => p.length === 4); // EMR_POLYGON
    expect(curves).toHaveLength(2);
    for (const c of curves) {
      expect(c).toHaveLength(4);
      const end = c[3];
      const head = heads.find((h) => h[2][0] === end[0] && h[2][1] === end[1])!;
      expect(head).toBeDefined();
      const j = joint(c[2], end, head[2], head[0]);
      expect(j.off).toBe(0);
      // (the line's last control point on the head's axis, as near as a unit)
      expect(Math.abs(j.sine) * Math.hypot(end[0] - c[2][0], end[1] - c[2][1])).toBeLessThanOrEqual(1);
      expect(j.along).toBeGreaterThan(0);
    }
  });
});

describe("a reaction arrow in a picture", () => {
  // an arrow with a head at either end, and an equilibrium with whole heads, in Meno's style: each head's back drawn in
  const drawn: Drawn = {
    atoms: [],
    bonds: [],
    arrows: [
      { id: 1, x: 0, y: 0, angle: 0, length: 3 * L, heads: 2 },
      { id: 2, x: 0, y: -2 * L, angle: 0, length: 3 * L, kind: "equilibrium", full: true },
    ],
  };
  const { layout, opts } = drawingLayout(drawn, aromatic, MENO);
  /** Of four corners, whether they are a line's - a stretch with square ends - rather than a head's. */
  const isLine = (q: number[][]) => Math.abs((q[1][0] - q[0][0]) * (q[3][0] - q[0][0]) + (q[1][1] - q[0][1]) * (q[3][1] - q[0][1])) < 1e-6 * Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) * Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
  /**
   * Each head - its corners: a barb, its point, the other barb, its back's
   * middle - and the end of a line nearest it: how far that end's middle is
   * off the head's back's middle, and how far off the head's axis the line
   * goes there, by sine.
   */
  const joints = (quads: number[][][]) => {
    const lines = quads.filter(isLine);
    const heads = quads.filter((q) => !isLine(q));
    return heads.map((head) => {
      const [tip, back] = [head[1], head[3]];
      const ends = lines.flatMap((q) => [
        { at: [(q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2], way: [q[1][0] - q[0][0], q[1][1] - q[0][1]] },
        { at: [(q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2], way: [q[0][0] - q[1][0], q[0][1] - q[1][1]] },
      ]);
      const end = ends.reduce((a, b) => (Math.hypot(a.at[0] - back[0], a.at[1] - back[1]) <= Math.hypot(b.at[0] - back[0], b.at[1] - back[1]) ? a : b));
      const axis = [tip[0] - back[0], tip[1] - back[1]];
      return {
        off: Math.hypot(end.at[0] - back[0], end.at[1] - back[1]),
        sine: (end.way[0] * axis[1] - end.way[1] * axis[0]) / (Math.hypot(end.way[0], end.way[1]) * Math.hypot(axis[0], axis[1])),
      };
    });
  };

  it("meets each head in an SVG on the middle of its back, going the way it points", () => {
    const svg = createSVG(layout, opts);
    const quads = [...svg.matchAll(/<path d="(M [^"]*Z)" fill="[^"]*" stroke="none"/g)]
      .map((x) => x[1].match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number))
      .filter((n) => n.length === 8)
      .map((n) => [0, 1, 2, 3].map((i) => n.slice(2 * i, 2 * i + 2)));
    const found = joints(quads);
    expect(found).toHaveLength(4);
    for (const j of found) {
      expect(j.off).toBeLessThan(1e-9);
      expect(Math.abs(j.sine)).toBeLessThan(1e-9);
    }
  });

  it("meets each head in an EMF there too, as near as the EMF's whole units come", () => {
    const { emf } = layoutEmf(layout, opts);
    const quads = emfRecords(emf)!
      .filter((r) => r.type === 3) // EMR_POLYGON
      .map((r) => {
        const v = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
        return Array.from({ length: v.getUint32(16, true) }, (_, i) => [v.getInt32(20 + 8 * i, true), v.getInt32(24 + 8 * i, true)]);
      })
      .filter((p) => p.length === 4);
    const found = joints(quads);
    expect(found).toHaveLength(4);
    for (const j of found) {
      expect(j.off).toBeLessThanOrEqual(1);
      expect(Math.abs(j.sine)).toBeLessThan(0.01);
    }
  });
});

describe("half heads in a picture", () => {
  // equilibria, even and uneven, thin and thick; and a fishhook from a C-Br bond onto its Br
  const drawn: Drawn = {
    atoms: [
      { id: 1, x: 0, y: 3 * L, r: 0.9, el: "C" },
      { id: 2, x: L, y: 3 * L, r: 0.9, el: "Br" },
    ],
    bonds: [{ id: 10, a: 1, b: 2, order: 1 }],
    relations: [{ id: 1, kind: "electrons", ends: [{ bond: 10 }, { atom: 2 }], shape: { half: true } }],
    arrows: [
      { id: 1, x: 0, y: 0, angle: 0, length: 3 * L, kind: "equilibrium" },
      { id: 2, x: 0, y: -2 * L, angle: 0.7, length: 3 * L, kind: "equilibrium", longer: "forward", weight: "thick" },
      { id: 3, x: 0, y: -4 * L, angle: Math.PI, length: 3 * L, kind: "equilibrium", longer: "backward", weight: "thin" },
    ],
  };
  const { layout, opts } = drawingLayout(drawn, aromatic, MENO);
  type Q = number[][];
  /** How far `p` is off the line through `a` and `b`, to its left. */
  const offLine = (p: number[], a: number[], b: number[]) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  /** Of each equilibrium - its two lines, then its two heads - and the fishhook, how far each point is off its line's inner edge, the one away from the barb. */
  const offs = (polys: Q[], curve: Q, width: number) => {
    const arrows = polys.slice(-12);
    const out = [0, 4, 8].flatMap((k) =>
      [0, 1].map((i) => {
        const [line, head] = [arrows[k + i], arrows[k + 2 + i]];
        // (a line's outline: up its right edge, back down its left)
        const edges = [[line[0], line[1]], [line[3], line[2]]];
        const inner = Math.abs(offLine(head[1], edges[0][0], edges[0][1])) > Math.abs(offLine(head[1], edges[1][0], edges[1][1])) ? edges[0] : edges[1];
        return Math.abs(offLine(head[0], inner[0], inner[1]));
      }),
    );
    // (the fishhook's: its line's end, going the way its last control point says, half its width in from there)
    const hook = polys[polys.length - 13];
    const [from, end] = curve.slice(-2);
    return [...out, Math.abs(Math.abs(offLine(hook[0], from, end)) - width / 2), Math.sign(offLine(hook[0], from, end)) === -Math.sign(offLine(hook[1], from, end)) ? 0 : Infinity];
  };

  it("have their points on their lines' inner edges in an SVG", () => {
    const svg = createSVG(layout, opts);
    const numbers = (d: string) => d.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number);
    const pairs = (n: number[]) => Array.from({ length: n.length / 2 }, (_, i) => n.slice(2 * i, 2 * i + 2));
    const polys = [...svg.matchAll(/<path d="(M [^"]*Z)" fill="[^"]*" stroke="none"/g)].map((x) => pairs(numbers(x[1])));
    const [, d, width] = /<path d="(M[^"]*C[^"]*)" fill="none"[^>]*stroke-width="([\d.]+)"/.exec(svg)!;
    const found = offs(polys, pairs(numbers(d)), Number(width));
    expect(found).toHaveLength(8);
    for (const off of found) expect(off).toBeLessThan(1e-6);
  });

  it("have them there in an EMF too, as near as the EMF's whole units come", () => {
    const { emf } = layoutEmf(layout, opts);
    const records = emfRecords(emf)!;
    const pointsOf = (body: Uint8Array) => {
      const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
      return Array.from({ length: v.getUint32(16, true) }, (_, i) => [v.getInt32(20 + 8 * i, true), v.getInt32(24 + 8 * i, true)]);
    };
    const polys = records.filter((r) => r.type === 3).map((r) => pointsOf(r.body)); // EMR_POLYGON
    const curve = pointsOf(records.find((r) => r.type === 2)!.body); // EMR_POLYBEZIER
    // (the line as wide as a bond's, in the EMF's units: as its two edges are in an even equilibrium's line)
    const line = polys[polys.length - 12];
    const found = offs(polys, curve, Math.hypot(line[0][0] - line[3][0], line[0][1] - line[3][1]));
    for (const off of found) expect(off).toBeLessThanOrEqual(3);
  });
});

describe("layoutEmf with R and S on a molecule in 3D", () => {
  // (a stereocentre, its R shown)
  const centre = {
    atoms: [
      { el: "C", x: 0, y: 0, z: 0 },
      { el: "F", x: -1.2, y: -0.8, z: 0 },
      { el: "Cl", x: 1.2, y: -0.8, z: 0 },
      { el: "Br", x: 0, y: -0.6, z: 1.3 },
      { el: "H", x: 0, y: -0.4, z: -1 },
    ],
    bonds: [1, 2, 3, 4].map((i) => ({ a1: 0, a2: i, order: 1 })),
    at: { x: 6 * L, y: 0 },
    stereo: { atoms: { 0: "R" }, bonds: {}, chosen: { atoms: [0], bonds: [] } },
  };
  const { layout, opts } = drawingLayout({ ...model, molecules3d: [centre] } as unknown as Model, aromatic, ACS_1996);
  const records = emfRecords(layoutEmf(layout, opts, undefined, drawnAs({ min: { x: 5 * L, y: -L }, max: { x: 7 * L, y: L } })).emf)!;

  it("writes it over the molecule - after the drawing's own label - in the canvas's blue", () => {
    const texts = records.filter((r) => r.type === 84).map((text) => {
      const v = new DataView(text.body.buffer, text.body.byteOffset, text.body.byteLength);
      const at = v.getUint32(40, true) - 8;
      return String.fromCharCode(...Array.from({ length: v.getUint32(36, true) }, (_, i) => v.getUint16(at + 2 * i, true)));
    });
    // (in parentheses, as the style writes R and S)
    expect(texts.join("")).toBe("OH(R)");
    // (the colour set for its letters, last before them)
    const last = (rs: typeof records, type: number) => rs.length - 1 - [...rs].reverse().findIndex((r) => r.type === type);
    const at = last(records, 84);
    const colour = records[last(records.slice(0, at), 24)];
    expect(new DataView(colour.body.buffer, colour.body.byteOffset).getUint32(0, true)).toBe(colorRef("#1d4ed8"));
    // (in an italic font MARK_SCALE the size of the drawing's own label's: its em, in the EMF's units, within one of them)
    const fonts = records.filter((r) => r.type === 82).map((r) => {
      const v = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
      return { em: -v.getInt32(4, true), italic: v.getUint8(24) === 1 };
    });
    const own = fonts.find((f) => !f.italic)!;
    const italic = fonts.filter((f) => f.italic);
    expect(italic).toHaveLength(1);
    expect(Math.abs(italic[0].em - own.em * MARK_SCALE)).toBeLessThanOrEqual(1);
  });
});

describe("the GDI bitmap's size in an EMF", () => {
  // (four bytes a pixel, beside what else the EMF holds, 35 million bytes in all)
  it("is the picture's own as long as the EMF comes to no more than Windows' clipboard takes, one pixel past it smaller", () => {
    // 5000 by 1750: 8.75 million pixels, 35 million bytes - the last that fits with nothing beside it
    expect(plainSize(5000, 1750, 0)).toEqual({ width: 5000, height: 1750 });
    const past = plainSize(5000, 1750, 4);
    expect(past.width * past.height).toBeLessThan(5000 * 1750);
    expect(past.width).toBeGreaterThan(4990);
    // (a small molecule's, as pasted every day: every pixel of it)
    expect(plainSize(866, 641, 200_000)).toEqual({ width: 866, height: 641 });
  });

  it("is smaller, its shape kept, for a large protein's picture: the whole EMF within the limit", () => {
    // (8149 by 5776 pixels with a PNG of 9.5 million bytes and a record of half a million: 188 million bytes otherwise)
    const held = 9_524_499 + 520_876;
    const { width, height } = plainSize(8149, 5776, held);
    const bytes = held + 4 * width * height;
    expect(bytes).toBeLessThanOrEqual(MOST_EMF_BYTES);
    // (no smaller than it need be: a pixel more each way would be past it)
    expect(held + 4 * (width + 1) * (height + 1)).toBeGreaterThan(MOST_EMF_BYTES);
    expect(width / height).toBeCloseTo(8149 / 5776, 2);
  });

  it("is a million pixels all the same where the PNG alone comes to the limit, and never none", () => {
    const { width, height } = plainSize(8000, 6000, 60_000_000);
    expect(width * height).toBeLessThanOrEqual(1_000_000);
    expect(width * height).toBeGreaterThan(990_000);
    // (a picture of less than that is not made larger)
    expect(plainSize(300, 200, 60_000_000)).toEqual({ width: 300, height: 200 });
    // (a line a pixel high, longer than fits: still a line)
    expect(plainSize(2_000_000, 1, 60_000_000).height).toBe(1);
  });
});
