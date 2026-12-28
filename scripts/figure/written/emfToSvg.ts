/**
 * An EMF of Meno's own, played as SVG, so that it can be laid over the page:
 * only the records lib/chem/emf writes. Two players, as there are two
 * drawings in it - EMF+'s (what an office program shows) and GDI's (what a
 * program without EMF+ shows). Coordinates are the EMF's own pixels.
 */
import { emfPlusRecords, emfRecords } from "../../../src/lib/chem/emf";
import { lineAscent } from "../../../src/lib/chem/readerFaces";

export type Frame = { w: number; h: number };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const rgba = (argb: number) => `rgba(${(argb >>> 16) & 255},${(argb >>> 8) & 255},${argb & 255},${((argb >>> 24) & 255) / 255})`;
const bgr = (c: number) => `rgb(${c & 255},${(c >>> 8) & 255},${(c >>> 16) & 255})`;
const bytesUrl = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(s)}`;
};
const floats = (d: DataView, at: number, n: number) => Array.from({ length: n }, (_, i) => d.getFloat32(at + 4 * i, true));
const pts = (d: DataView, at: number, n: number) => Array.from({ length: n }, (_, i) => `${d.getFloat32(at + 8 * i, true)},${d.getFloat32(at + 8 * i + 4, true)}`);
const bezier = (p: string[]) => {
  let out = `M${p[0]}`;
  for (let i = 1; i + 2 < p.length; i += 3) out += `C${p[i]} ${p[i + 1]} ${p[i + 2]}`;
  return out;
};

type Pen = { width: number; color: string; round: boolean };
type Font = { size: number; style: number; face: string };

export function plusToSvg(emf: Uint8Array): string {
  const objects = new Map<number, unknown>();
  let parts: Uint8Array[] = [];
  let out = "";
  for (const r of emfPlusRecords(emf)) {
    const d = r.data;
    const id = r.flags & 0xff;
    if (r.type === 0x4008) {
      const type = (r.flags >> 8) & 0x7f;
      let body = d;
      if (r.flags & 0x8000) {
        parts.push(new Uint8Array(d.buffer, d.byteOffset + 4, d.byteLength - 4).slice());
        const whole = d.getUint32(0, true);
        const had = parts.reduce((n, p) => n + p.length, 0);
        if (had < whole) continue;
        const all = new Uint8Array(had);
        parts.reduce((at, p) => (all.set(p, at), at + p.length), 0);
        parts = [];
        body = new DataView(all.buffer);
      }
      if (type === 2) {
        const round = (body.getUint32(8, true) & 0x6) !== 0;
        const at = round ? 28 : 20;
        objects.set(id, { width: body.getFloat32(16, true), color: rgba(body.getUint32(at + 8, true)), round } as Pen);
      } else if (type === 6) {
        const n = body.getUint32(20, true);
        const face = Array.from({ length: n }, (_, i) => String.fromCharCode(body.getUint16(24 + 2 * i, true))).join("");
        objects.set(id, { size: body.getFloat32(4, true), style: body.getUint32(12, true), face } as Font);
      } else if (type === 5) objects.set(id, new Uint8Array(body.buffer, body.byteOffset + 28, body.byteLength - 28));
      continue;
    }
    const stroke = () => {
      const p = objects.get(id) as Pen;
      return `fill="none" stroke="${p.color}" stroke-width="${p.width}" stroke-miterlimit="10" stroke-linecap="${p.round ? "round" : "butt"}" stroke-linejoin="${p.round ? "round" : "miter"}"`;
    };
    if (r.type === 0x400d) out += `<polyline points="${pts(d, 4, d.getUint32(0, true)).join(" ")}" ${stroke()}/>`;
    else if (r.type === 0x4019) out += `<path d="${bezier(pts(d, 4, d.getUint32(0, true)))}" ${stroke()}/>`;
    else if (r.type === 0x400c) out += `<polygon points="${pts(d, 8, d.getUint32(4, true)).join(" ")}" fill="${rgba(d.getUint32(0, true))}" fill-rule="nonzero"/>`;
    else if (r.type === 0x400e || r.type === 0x400f) {
      const [x, y, w, h] = floats(d, r.type === 0x400e ? 4 : 0, 4);
      out += `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" ${r.type === 0x400e ? `fill="${rgba(d.getUint32(0, true))}"` : stroke()}/>`;
    } else if (r.type === 0x4036) {
      const f = objects.get(id) as Font;
      const n = d.getUint32(12, true);
      for (let i = 0; i < n; i++) {
        const ch = String.fromCharCode(d.getUint16(16 + 2 * i, true));
        const [x, y] = floats(d, 16 + 2 * n + 8 * i, 2);
        out += `<text x="${x}" y="${y}" font-family="${esc(f.face)}" font-size="${f.size}" font-weight="${f.style & 1 ? 700 : 400}" font-style="${f.style & 2 ? "italic" : "normal"}" fill="${rgba(d.getUint32(0, true))}">${esc(ch)}</text>`;
      }
    } else if (r.type === 0x401c) {
      // (a string, by its rectangle's top: the line's, over its baseline as the typeface has it)
      const f = objects.get(id) as Font;
      const text = Array.from({ length: d.getUint32(8, true) }, (_, i) => String.fromCharCode(d.getUint16(28 + 2 * i, true))).join("");
      const [x, y] = floats(d, 12, 2);
      out += `<text x="${x}" y="${y + lineAscent(f.face) * f.size}" font-family="${esc(f.face)}" font-size="${f.size}" font-weight="${f.style & 1 ? 700 : 400}" font-style="${f.style & 2 ? "italic" : "normal"}" fill="${rgba(d.getUint32(0, true))}">${esc(text)}</text>`;
    } else if (r.type === 0x401a) {
      const [x, y, w, h] = floats(d, 24, 4);
      out += `<image href="${bytesUrl(objects.get(id) as Uint8Array)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/>`;
    }
  }
  return out;
}

export function gdiToSvg(emf: Uint8Array): string {
  const made = new Map<number, { brush?: string; pen?: Pen; font?: Font }>();
  let brush: string | undefined;
  let pen: Pen | undefined;
  let font: Font | undefined;
  let textColor = "black";
  let out = "";
  const S = 20;
  for (const r of emfRecords(emf) ?? []) {
    const d = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
    const i32 = (at: number) => d.getInt32(at, true);
    const u32 = (at: number) => d.getUint32(at, true);
    const poly = () => Array.from({ length: u32(16) }, (_, i) => `${i32(20 + 8 * i) / S},${i32(24 + 8 * i) / S}`);
    const fill = () => (brush ? `fill="${brush}"` : `fill="none"`);
    const stroke = () => (pen ? `stroke="${pen.color}" stroke-width="${pen.width}" stroke-miterlimit="10" stroke-linecap="${pen.round ? "round" : "butt"}" stroke-linejoin="${pen.round ? "round" : "miter"}"` : `stroke="none"`);
    if (r.type === 39) made.set(u32(0), { brush: bgr(u32(8)) });
    else if (r.type === 95) made.set(u32(0), { pen: { width: u32(24) / S, color: bgr(u32(32)), round: (u32(20) & 0x300) === 0 } });
    else if (r.type === 82) {
      const face = Array.from({ length: 32 }, (_, i) => d.getUint16(32 + 2 * i, true)).filter(Boolean);
      made.set(u32(0), { font: { size: -i32(4) / S, style: (i32(20) >= 700 ? 1 : 0) | (d.getUint8(24) ? 2 : 0), face: String.fromCharCode(...face) } });
    } else if (r.type === 37) {
      const h = u32(0);
      if (h === 0x80000005) brush = undefined;
      else if (h === 0x80000008) pen = undefined;
      else {
        const o = made.get(h);
        if (o?.brush) brush = o.brush;
        if (o?.pen) pen = o.pen;
        if (o?.font) font = o.font;
      }
    } else if (r.type === 24) textColor = bgr(u32(0));
    else if (r.type === 3) out += `<polygon points="${poly().join(" ")}" ${fill()} ${stroke()}/>`;
    else if (r.type === 4) out += `<polyline points="${poly().join(" ")}" fill="none" ${stroke()}/>`;
    else if (r.type === 2) out += `<path d="${bezier(poly())}" fill="none" ${stroke()}/>`;
    else if (r.type === 42) out += `<ellipse cx="${(i32(0) + i32(8)) / 2 / S}" cy="${(i32(4) + i32(12)) / 2 / S}" rx="${(i32(8) - i32(0)) / 2 / S}" ry="${(i32(12) - i32(4)) / 2 / S}" ${fill()} ${stroke()}/>`;
    else if (r.type === 84 && font) {
      // (offsets in the record count from its start, 8 bytes before its body)
      const n = u32(36);
      const str = u32(40) - 8;
      const dx = u32(64) - 8;
      let x = i32(28);
      const unit = (i: number) => String.fromCharCode(d.getUint16(str + 2 * i, true));
      for (let i = 0; i < n; i++) {
        // (the two halves of a letter of two are one letter)
        const ch = /^[\uD800-\uDBFF]$/.test(unit(i)) && i + 1 < n ? unit(i) + unit(i + 1) : unit(i);
        out += `<text x="${x / S}" y="${i32(32) / S}" font-family="${esc(font.face)}" font-size="${font.size}" font-weight="${font.style & 1 ? 700 : 400}" font-style="${font.style & 2 ? "italic" : "normal"}" fill="${textColor}">${esc(ch)}</text>`;
        x += u32(dx + 4 * i);
        if (ch.length === 2) x += u32(dx + 4 * ++i);
      }
    } else if (r.type === 114) {
      const w = i32(92);
      const h = i32(96);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const image = new ImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const from = 140 + (h - 1 - y) * w * 4 + 4 * x;
          const to = (y * w + x) * 4;
          const a = r.body[from + 3];
          for (let k = 0; k < 3; k++) image.data[to + k] = a ? Math.min(255, (r.body[from + 2 - k] * 255) / a) : 0;
          image.data[to + 3] = a;
        }
      canvas.getContext("2d")!.putImageData(image, 0, 0);
      out += `<image href="${canvas.toDataURL()}" x="${i32(0) / S}" y="${i32(4) / S}" width="${i32(24) / S}" height="${i32(28) / S}" preserveAspectRatio="none"/>`;
    }
  }
  return out;
}
