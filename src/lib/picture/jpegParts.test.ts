import { describe, expect, it } from "vitest";
import { plainJpeg } from "./jpegParts";

const segment = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
const letters = (s: string) => [...s].map((c) => c.charCodeAt(0));
/** A frame `w` by `h` of `n` components, of `bits` bits. */
const frame = (marker = 0xc0, w = 40, h = 30, n = 3, bits = 8) => segment(marker, [bits, h >> 8, h & 255, w >> 8, w & 255, n, ...Array(3 * n).fill(1)]);
// (its bytes hold a 0xff of their own, followed by 0, and a mark to begin again at)
const drawn = [...segment(0xda, [1, 1, 0, 0, 63, 0]), 9, 0xff, 0, 8, 0xff, 0xd3, 7];
const scan = [...drawn, 0xff, 0xd9];
const table = segment(0xdb, [0, 1, 2, 3]);
const jpeg = (...parts: number[][]) => new Uint8Array([0xff, 0xd8, ...parts.flat(), ...scan]);
/** An Exif block that says how the picture is to be turned, its bytes in either order. */
const exif = (turn: number, little = true) => {
  const n = (v: number, bytes: number) => { const b = Array.from({ length: bytes }, (_, i) => (v >> (8 * i)) & 255); return little ? b : b.reverse(); };
  return segment(0xe1, [...letters("Exif\0\0"), ...letters(little ? "II" : "MM"), ...n(42, 2), ...n(8, 4), ...n(1, 2), ...n(0x0112, 2), ...n(3, 2), ...n(1, 4), ...n(turn, 2), 0, 0]);
};
const profile = (space: string) => [...Array(16).fill(0), ...letters(space), 1, 2];
const icc = (part: number, of: number, data: number[]) => segment(0xe2, [...letters("ICC_PROFILE\0"), part, of, ...data]);

describe("a JPEG as a PDF can hold it", () => {
  it("is its size, its components and its own bytes - less what was written beside the picture", () => {
    const got = plainJpeg(jpeg(segment(0xe0, letters("JFIF\0")), exif(1), segment(0xfe, letters("where it was taken")), table, frame()))!;
    expect(got).toMatchObject({ width: 40, height: 30, components: 3 });
    expect([...got.jpeg]).toEqual([0xff, 0xd8, ...table, ...frame(), ...scan]);
    expect(got.profile).toBeUndefined();
    expect(plainJpeg(jpeg(frame(0xc2, 40, 30, 1)))).toMatchObject({ components: 1 });
    // (Adobe's word of how its colours are packed stays: the picture cannot be read without it)
    const adobe = segment(0xee, [...letters("Adobe"), 0, 100, 0, 0, 0, 0, 0]);
    expect([...plainJpeg(jpeg(adobe, frame()))!.jpeg]).toEqual([0xff, 0xd8, ...adobe, ...frame(), ...scan]);
  });

  it("ends where the picture does, its scans all there: not the second picture a telephone puts behind it, nor words between", () => {
    const table2 = segment(0xc4, [0, 0xff, 0xd9, 3]);
    const bytes = new Uint8Array([0xff, 0xd8, ...frame(0xc2), ...drawn, ...table2, ...segment(0xfe, letters("words")), ...scan, 0xff, 0xd8, ...exif(1), ...frame(), ...scan]);
    expect([...plainJpeg(bytes)!.jpeg]).toEqual([0xff, 0xd8, ...frame(0xc2), ...drawn, ...table2, ...scan]);
    // (cut short, its end gone: drawn first, as far as it goes)
    expect(plainJpeg(bytes.slice(0, 2 + frame(0xc2).length + drawn.length))).toBeNull();
  });

  it("has its colour profile whole, put together from its parts in their order", () => {
    const whole = profile("RGB ");
    const got = plainJpeg(jpeg(icc(2, 2, whole.slice(10)), icc(1, 2, whole.slice(0, 10)), frame()))!;
    expect([...got.profile!]).toEqual(whole);
    // (a part gone, or one of other colours than the picture's: drawn first)
    expect(plainJpeg(jpeg(icc(2, 2, whole.slice(10)), frame()))).toBeNull();
    expect(plainJpeg(jpeg(icc(1, 1, profile("CMYK")), frame()))).toBeNull();
  });

  it("is none where it has to be drawn first: turned by its camera, of four inks, of twelve bits, packed without loss - or no JPEG", () => {
    expect(plainJpeg(jpeg(exif(6), frame()))).toBeNull();
    expect(plainJpeg(jpeg(exif(6, false), frame()))).toBeNull();
    expect(plainJpeg(jpeg(exif(1, false), frame()))).not.toBeNull();
    expect(plainJpeg(jpeg(frame(0xc0, 40, 30, 4)))).toBeNull();
    expect(plainJpeg(jpeg(frame(0xc1, 40, 30, 3, 12)))).toBeNull();
    expect(plainJpeg(jpeg(frame(0xc3)))).toBeNull();
    expect(plainJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(plainJpeg(jpeg(frame()).slice(0, 20))).toBeNull();
  });
});
