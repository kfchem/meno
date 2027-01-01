/**
 * The row of what Quick Add's field reads its text as (docs/EDITOR-2D.md, *Quick Add*): the field made as wide as its words, so that
 * "Text over the arrow" is read whole beside two others; no wider than the canvas; and as it was once there is nothing to read.
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QuickAdd from "./QuickAdd";
import { readingsWide, TYPED_KEPT } from "./utils/readingsWide";

const none = () => {};
const text = (n: FakeNode): string => (n.nodeType === 3 ? (n.nodeValue ?? "") : n.childNodes.length ? n.childNodes.map(text).join("") : (n.textContent ?? ""));
const all = (n: FakeNode): FakeNode[] => [n, ...n.childNodes.flatMap(all)];
const PER_LETTER = 8;
let root: Root;
let host: FakeNode;
beforeEach(() => {
  host = container();
  vi.stubGlobal("HTMLElement", class {});
  // (each element as wide as its letters, a chip by its padding more)
  Object.defineProperties(FakeNode.prototype, {
    children: { configurable: true, get(this: FakeNode) { return this.childNodes.filter((n) => n.nodeType === 1); } },
    scrollWidth: { configurable: true, get(this: FakeNode) { return text(this).length * PER_LETTER + (this.nodeName === "BUTTON" ? 16 : 0); } },
    offsetWidth: { configurable: true, get(this: FakeNode) { return text(this).length * PER_LETTER; } },
    dataset: { configurable: true, get(this: FakeNode) { return this.attributes["data-part"] !== undefined ? { part: "" } : {}; } },
    querySelector: { configurable: true, value(this: FakeNode) { return all(this).find((n) => n.attributes?.["data-typed"] !== undefined) ?? null; } },
  });
  root = createRoot(host as unknown as Element);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  for (const k of ["children", "scrollWidth", "offsetWidth", "dataset", "querySelector"]) delete (FakeNode.prototype as unknown as Record<string, unknown>)[k];
});

type Handlers = { onChange: (e: unknown) => void; style: { width: number } };
const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as Handlers;
const the = (name: string) => all(host).find((n) => n.nodeName === name)!;
/** The field over a selected arrow in a canvas so wide, `value` typed in it: how wide it is, and the words of its rows. */
async function typedIn(within: number, value: string) {
  const words = { read: (t: string) => (t ? { reading: { typed: t, as: "words" as const, over: true }, first: true } : null), draw: none };
  await act(async () => root.render(<QuickAdd x={400} y={300} within={{ width: within, height: 600 }} steps={[]} typed onWords={words} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onNamed={async () => {}} onStep={none} onSaid={none} onGoesOn={none} procedures={[]} onProcedure={none} onClose={none} />));
  const width = () => props(the("FORM")).style.width;
  const empty = width();
  await act(async () => props(the("INPUT")).onChange({ target: { value } }));
  const rows = all(host).filter((n) => n.nodeName === "BUTTON" && n.attributes.role === "radio").map(text);
  const wide = width();
  await act(async () => props(the("INPUT")).onChange({ target: { value: "" } }));
  return { empty, wide, rows, after: width() };
}

describe("the rows under Quick Add's field", () => {
  it("make it as wide as their words, and no wider once they are gone", async () => {
    // (carbon monoxide or methanol, or words over the arrow)
    const { empty, wide, rows, after } = await typedIn(2000, "CO");
    expect(rows[0]).toBe("Text over the arrow");
    expect(rows).toHaveLength(3);
    const need = rows.reduce((sum, r) => sum + r.length * PER_LETTER + 19, 0) + 2 * 4;
    expect(need).toBeGreaterThan(empty);
    expect(wide).toBe(need);
    expect(after).toBe(empty);
  });

  it("no wider than the canvas", async () => {
    const { empty, wide } = await typedIn(430, "CO");
    expect(wide).toBeGreaterThan(empty);
    expect(wide).toBeLessThan(430 - 8);
  });
});

describe("readingsWide", () => {
  const chip = (words: string, more: object = {}) => ({ scrollWidth: words.length * PER_LETTER, dataset: {}, querySelector: () => null, children: [], ...more });
  it("counts a long text typed in the look-up's quotes no more than in part, and leaves the residues of one number as they are", () => {
    const span = (w: number) => ({ offsetWidth: w, scrollWidth: w });
    const typed = span(900);
    const lookup = chip("", { children: [span(60), typed, span(100)], querySelector: () => typed });
    const row = (chips: object[]) => ({ children: chips }) as unknown as HTMLElement;
    expect(readingsWide(row([chip("abcde"), lookup]))).toBe(43 + 4 + 60 + TYPED_KEPT + 100 + 18);
    expect(readingsWide(row([chip("Ser 12", { dataset: { part: "" } }), chip("Ala 12", { dataset: { part: "" } })]))).toBe(0);
    expect(readingsWide(row([]))).toBe(0);
  });
});
