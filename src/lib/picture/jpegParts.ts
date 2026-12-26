/**
 * A JPEG as a PDF can hold it as it is (ISO 32000-1, 7.4.8), its pixels
 * never unpacked and packed again: read as far as its headers.
 */

/** A JPEG that can stand in a PDF: its size, one component - grey - or three, its colour profile, and its bytes less all that is not its picture. */
export type PlainJpeg = { width: number; height: number; components: 1 | 3; profile?: Uint8Array; jpeg: Uint8Array };

const ascii = (b: Uint8Array, from: number, n: number) => String.fromCharCode(...b.subarray(from, from + n));

/** How an Exif block says the picture is to be turned to be seen: 1, as it is, where it does not say (Exif 2.3, tag 0x0112). */
function turnOf(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 14) return 1;
  const little = ascii(b, 0, 2) === "II";
  const at = v.getUint32(4, little);
  if (at + 2 > b.length) return 1;
  for (let i = 0; i < v.getUint16(at, little); i++) {
    const e = at + 2 + 12 * i;
    if (e + 12 > b.length) break;
    if (v.getUint16(e, little) === 0x0112) return v.getUint16(e + 8, little);
  }
  return 1;
}

/**
 * `bytes` as a PDF holds a JPEG; null where it is none, or has to be drawn
 * first: turned by what its camera said, of four inks, of more than eight
 * bits, or packed in a way a PDF does not know. What a camera wrote beside
 * the picture - where it was taken, when, a small copy of it - is left out:
 * a file of slides is passed on.
 */
export function plainJpeg(bytes: Uint8Array): PlainJpeg | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  const profile: Uint8Array[] = [];
  let parts = 0;
  let frame: Pick<PlainJpeg, "width" | "height" | "components"> | null = null;
  let scans = 0;
  for (let at = 2; at + 2 <= bytes.length; ) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at++;
      continue;
    }
    // (its end: what a camera puts after it - another picture of the same moment, with its own words - goes no further)
    if (marker === 0xd9) {
      if (!frame || !scans) return null;
      kept.push(bytes.subarray(at, at + 2));
      if (parts && (profile.length !== parts || Array.from(profile).some((p) => !p))) return null;
      const icc = parts ? joined(profile) : undefined;
      if (icc && (icc.length < 20 || ascii(icc, 16, 4) !== (frame.components === 1 ? "GRAY" : "RGB "))) return null;
      return { ...frame, ...(icc ? { profile: icc } : {}), jpeg: joined(kept) };
    }
    if (at + 4 > bytes.length) return null;
    const length = v.getUint16(at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    const body = bytes.subarray(at + 4, end);
    // (a scan: its header, and the picture's own bytes up to the next marker - in them a 0xff is followed by 0, or marks a place to begin again)
    if (marker === 0xda) {
      if (!frame) return null;
      let to = end;
      while (to + 1 < bytes.length && !(bytes[to] === 0xff && bytes[to + 1] !== 0 && !(bytes[to + 1] >= 0xd0 && bytes[to + 1] <= 0xd7))) to++;
      kept.push(bytes.subarray(at, to));
      scans++;
      at = to;
      continue;
    }
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      // (baseline, extended or progressive, of eight bits)
      if (marker > 0xc2 || body.length < 6 || body[0] !== 8) return null;
      const components = body[5];
      if (components !== 1 && components !== 3) return null;
      frame = { width: v.getUint16(at + 7), height: v.getUint16(at + 5), components };
      if (!frame.width || !frame.height) return null;
    }
    if (marker === 0xe1 && ascii(body, 0, 6) === "Exif\0\0" && turnOf(body.subarray(6)) !== 1) return null;
    if (marker === 0xe2 && body.length > 14 && ascii(body, 0, 12) === "ICC_PROFILE\0") {
      parts = body[13];
      profile[body[12] - 1] = body.subarray(14);
    }
    // (kept: all but what programs say - APP0 to APP15 and comments - of which the one that says how its colours are packed, Adobe's, stays)
    const said = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (!said || (marker === 0xee && ascii(body, 0, 5) === "Adobe")) kept.push(bytes.subarray(at, end));
    at = end;
  }
  return null;
}

function joined(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
