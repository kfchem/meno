/** Pictures' bytes made here, for tests: nothing read from a file, nothing any program wrote. */
import { deflateSync } from "node:zlib";

const crcOf = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
};
const four = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function chunk(type: string, data: Uint8Array | number[]): number[] {
  const body = [...[...type].map((c) => c.charCodeAt(0)), ...data];
  return [...four(data.length), ...body, ...four(crcOf(Uint8Array.from(body)))];
}

/** A PNG of one pixel of `grey` - or one whose header says it is `width` by `height`. */
export const pngBytes = (grey = 0, width = 1, height = 1): Uint8Array =>
  Uint8Array.from([
    ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    ...chunk("IHDR", [...four(width), ...four(height), 8, 0, 0, 0, 0]),
    ...chunk("IDAT", deflateSync(Uint8Array.from([0, grey]))),
    ...chunk("IEND", []),
  ]);

/** The start of a JPEG, as far as its size: `width` by `height`. */
export const jpegBytes = (width = 3, height = 2): Uint8Array =>
  Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0, 0xff, 0xd9]);

/** `bytes` in base64. */
export const base64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

/** `bytes` as the lines a worker sends them on, `each` bytes a line: picture `picture` of question `of`. */
export const partLines = (picture: number, bytes: Uint8Array, each = 30, of = 1) =>
  Array.from({ length: Math.ceil(bytes.length / each) }, (_, at) => ({ event: "part", of, picture, at, bytes: base64(bytes.subarray(at * each, (at + 1) * each)) }));
