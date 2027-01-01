/**
 * A file whose kind is bytes, from the file to its reader's question: a made-up plugin and kinds, the bytes written here by hand,
 * the reader's own client asked, its lines heard as its worker would hear them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentForm, RECORD } from "../../../lib/fileForms";
import type { ReaderClient } from "../../../lib/calc/client";
import { kindOfFile } from "../../../lib/calc/probe";
import { base64Of } from "../../../lib/io/base64";
import { kindById, kindOf, MARK_REACH, registerKinds } from "../../../lib/io/kinds";
import { MANIFESTS } from "../../../lib/plugins/known";
import { setInstalled } from "../../../lib/plugins/inPlace";
import { drawingOfFile } from "./utils/drawingFiles";
import { picturesComing } from "../../../lib/io/picturesGiven";
import { readOne } from "./utils/readEach";

/** The lines the worker is sent, as they are. */
const lines: string[] = [];
let yes = true;
const drawing = { format: "meno-structure", version: currentForm(RECORD), bondPt: 28.8, atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.8, y: 0, el: "O" }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] };
vi.mock("../../../lib/calc/workers", async (actual) => {
  const { ReaderClient } = await import("../../../lib/calc/client");
  let hear: (line: string) => void = () => undefined;
  const client: ReaderClient = new ReaderClient("Knots", {
    send: (line) => {
      lines.push(line);
      const { id, op } = JSON.parse(line) as { id: number; op: string };
      queueMicrotask(() => hear(JSON.stringify({ id, ok: true, result: op === "probe" ? { yes } : { drawing } })));
    },
    listen: (on) => ((hear = on), () => undefined),
  });
  return { ...(await actual<object>()), addedReaders: async () => new Set(["meno", "knots"]), readerClient: async () => client };
});

const kinds = [
  { id: "knot-file", name: "Knot file", extensions: [".knot"], marks: [{ text: "KNOT FILE" }], gives: "drawing", bytes: true },
  { id: "knot-asked", name: "Knot asked", extensions: [".knq"], probe: true, gives: "drawing", bytes: true },
  { id: "knot-text", name: "Knot text", extensions: [".knt"], marks: [{ text: "KNOT TEXT" }], gives: "drawing" },
  { id: "knot-text-asked", name: "Knot text asked", extensions: [".kta"], probe: true, gives: "drawing" },
];
const manifest = { id: "knots", name: "Knots", version: "0.1.0", contract: 2, licence: "MIT", environment: "uv", kinds, reads: kinds.map((k) => k.id) };

/** Each of the 256 values a byte has, in order. */
const EVERY = Uint8Array.from({ length: 256 }, (_, i) => i);
const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const joined = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));
const file = (name: string, bytes: Uint8Array) => new File([bytes as BlobPart], name);
const sent = () => lines.map((l) => JSON.parse(l) as Record<string, unknown>);
/** What every reader that gives a drawing is told Meno takes of pictures, as its question has it. */
const TAKES = JSON.stringify(picturesComing().takes);
const bytesIn = (l: Record<string, unknown>) => Uint8Array.from(atob(l.bytes as string), (c) => c.charCodeAt(0));

beforeEach(() => {
  lines.length = 0;
  yes = true;
  setInstalled([{ id: "knots", version: "0.1.0", dir: "/data/plugins/knots/0.1.0", manifest: JSON.stringify(manifest), grammars: {} }]);
  registerKinds(MANIFESTS);
});
afterEach(() => registerKinds([]));

describe("a kind that is bytes", () => {
  it("has its file's bytes sent as they are, every value of a byte, and no text", async () => {
    // (0x80 and 0xFF follow no lead byte: not UTF-8)
    const held = joined(ascii("KNOT FILE"), EVERY);
    const read = await readOne(file("one.knot", held));
    expect(read).toMatchObject({ kind: "record", name: "one.knot", given: true });
    const [line] = sent();
    expect(Object.keys(line).sort()).toEqual(["bytes", "id", "kind", "name", "op", "takes"]);
    expect(line).toMatchObject({ op: "read", kind: "knot-file", name: "one.knot" });
    expect([...bytesIn(line)]).toEqual([...held]);
  });

  it("is told by its mark in the file's first 64 KiB, bytes no text holds before it, and not past them", async () => {
    const mark = ascii("KNOT FILE");
    // (0xE9 is no UTF-8 before what follows it: each byte counts as one letter)
    const before = (n: number) => new Uint8Array(n).fill(0xe9);
    const last = joined(before(MARK_REACH - mark.length), mark);
    const past = joined(before(MARK_REACH - mark.length + 1), mark);
    expect(MARK_REACH).toBe(65_536);
    expect((await kindOfFile("a", "", last))?.id).toBe("knot-file");
    expect(await kindOfFile("a", "", past)).toBeNull();
    expect(kindOf("a", "", undefined, last)?.id).toBe("knot-file");
  });

  it("asked about, is asked with the first 64 KiB of the file, to the byte, and no text", async () => {
    const held = Uint8Array.from({ length: MARK_REACH + 5 }, (_, i) => (i * 7) % 256);
    expect((await kindOfFile("one.knq", "", held))?.id).toBe("knot-asked");
    const [line] = sent();
    expect(Object.keys(line).sort()).toEqual(["bytes", "id", "kind", "name", "op"]);
    expect(line).toMatchObject({ op: "probe", kind: "knot-asked", name: "one.knq" });
    expect([...bytesIn(line)]).toEqual([...held.subarray(0, 65_536)]);
  });

  it("is never what a text pasted is, and is not read from one", async () => {
    expect(await kindOfFile("", "KNOT FILE")).toBeNull();
    expect(await kindOfFile("one.knq", "a text")).toBeNull();
    expect(lines).toEqual([]);
    await expect(drawingOfFile("one.knot", "KNOT FILE", kindById("knot-file")!)).rejects.toThrow("one.knot (Knot file) is read from a file, not from a text.");
    expect(lines).toEqual([]);
  });
});

describe("a kind that is not bytes", () => {
  it("has the questions it had, to the letter", async () => {
    await readOne(file("one.knt", new TextEncoder().encode("KNOT TEXT\n\u00e5 \"b\"\n")));
    expect((await kindOfFile("one.kta", "a  text\r\n", ascii("a  text\r\n")))?.id).toBe("knot-text-asked");
    const ids = sent().map((l) => l.id);
    expect(lines).toEqual([
      `{"id":${ids[0]},"op":"read","kind":"knot-text","name":"one.knt","takes":${TAKES},"text":"KNOT TEXT\\n\u00e5 \\"b\\"\\n"}`,
      `{"id":${ids[1]},"op":"probe","kind":"knot-text-asked","name":"one.kta","head":"a text\\n"}`,
    ]);
  });
});

describe("bytes in base64", () => {
  it("known answers, padded and not", async () => {
    expect(await base64Of(new Uint8Array())).toBe("");
    expect(await base64Of(ascii("f"))).toBe("Zg==");
    expect(await base64Of(ascii("fo"))).toBe("Zm8=");
    expect(await base64Of(ascii("foo"))).toBe("Zm9v");
    expect(await base64Of(Uint8Array.of(0xff, 0x00, 0x80))).toBe("/wCA");
  });

  it("made in parts, the page let go on between them, is what it is made whole", async () => {
    const held = joined(EVERY, EVERY, ascii("ab"));
    let turns = 0;
    const count = setInterval(() => turns++, 0);
    const got = await base64Of(held, 30);
    clearInterval(count);
    expect(got).toBe(btoa(String.fromCharCode(...held)));
    expect(turns).toBeGreaterThan(5);
  });
});
