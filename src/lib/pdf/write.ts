/**
 * A PDF file put together object by object (ISO 32000-1, 7.3 and 7.5): the
 * little of the format a file of drawn pages needs - dictionaries given as
 * they are written, streams packed with Deflate, one table of where each
 * object lies. What the pages hold is ./drawnPages.
 */
import { zlibSync } from "fflate";

const latin = (s: string) => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};

/** Bytes packed as a PDF's FlateDecode unpacks them: by the browser, off the page's own thread, where it can; else by the packer Meno saves with. */
export async function packed(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === "undefined") return zlibSync(bytes);
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** A number as a PDF takes it: plain figures, five after the point, never an exponent. */
export function num(v: number): string {
  if (!Number.isFinite(v)) throw new Error("a place that is no number");
  const r = Math.round(v * 1e5) / 1e5;
  return r === 0 ? "0" : r.toFixed(5).replace(/\.?0+$/, "");
}

/** Words as a PDF's own strings hold them: UTF-16, in hexadecimal, its mark before it (7.9.2.2). */
export function textString(words: string): string {
  let hex = "FEFF";
  for (let i = 0; i < words.length; i++) hex += words.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
  return `<${hex}>`;
}

/** A name as a PDF writes it: what is no plain letter, figure, "-", "+" or "_" by its bytes (7.3.5). */
export function nameOf(words: string): string {
  return `/${[...new TextEncoder().encode(words)].map((b) => (/[A-Za-z0-9+_-]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `#${b.toString(16).toUpperCase().padStart(2, "0")}`)).join("")}`;
}

/** How another object names the object `id`. */
export const ref = (id: number) => `${id} 0 R`;

/** A PDF being written: its objects, by their numbers from 1. */
export class PdfWriter {
  private objects: (Uint8Array[] | null)[] = [];

  /** A number for an object written later (`put`). */
  reserve(): number {
    this.objects.push(null);
    return this.objects.length;
  }

  put(id: number, body: string): void {
    this.objects[id - 1] = [latin(body)];
  }

  add(body: string): number {
    const id = this.reserve();
    this.put(id, body);
    return id;
  }

  /** A stream: `entries` its dictionary's own, `bytes` packed here - or as they are, where `entries` name the filter they are already in. */
  async stream(entries: string, bytes: Uint8Array): Promise<number> {
    const id = this.reserve();
    const ready = /\/Filter\b/.test(entries);
    const held = ready ? bytes : await packed(bytes);
    this.objects[id - 1] = [latin(`<< ${entries}${ready ? "" : " /Filter /FlateDecode"} /Length ${held.length} >>\nstream\n`), held, latin("\nendstream")];
    return id;
  }

  /** The whole file, its root the object `root` - and what it says of itself, `info`. */
  file(root: number, info?: number): Uint8Array {
    // (a line of bytes past 127, by which a program sending it on knows it for no plain text: 7.5.2)
    const parts: Uint8Array[] = [latin("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")];
    let at = parts[0].length;
    const push = (p: Uint8Array) => {
      parts.push(p);
      at += p.length;
    };
    const where = this.objects.map((o, i) => {
      if (!o) throw new Error(`object ${i + 1} was never written`);
      const start = at;
      push(latin(`${i + 1} 0 obj\n`));
      o.forEach(push);
      push(latin("\nendobj\n"));
      return start;
    });
    const table = at;
    push(latin(`xref\n0 ${where.length + 1}\n0000000000 65535 f \n${where.map((w) => `${String(w).padStart(10, "0")} 00000 n \n`).join("")}`));
    push(latin(`trailer\n<< /Size ${where.length + 1} /Root ${ref(root)}${info ? ` /Info ${ref(info)}` : ""} >>\nstartxref\n${table}\n%%EOF\n`));
    const out = new Uint8Array(at);
    let to = 0;
    for (const p of parts) {
      out.set(p, to);
      to += p.length;
    }
    return out;
  }
}
