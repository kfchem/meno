import { describe, expect, it } from "vitest";
import { cssSizeOf, textOf, withDpi, withText } from "./binary/png";
import { pictureHtml, pictureInHtml } from "./pictureHtml";

/** One white dot. */
const DOT = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

describe("a picture as HTML (lib/pictureHtml)", () => {
  it("gives the same file back, to the byte, with what it carries, out of what a browser wraps round it", () => {
    const png = withText(withDpi(DOT, 300), "meno-structure", '{"said":"\u00e9<>"}');
    const html = `<meta charset='utf-8'><p>x</p>${pictureHtml(png, 'C<"&>C')}`;
    expect(html).toContain('alt="C&lt;&quot;&amp;>C"');
    expect(pictureInHtml(html)).toEqual(png);
    expect(textOf(pictureInHtml(html)!, "meno-structure")).toBe('{"said":"\u00e9<>"}');
  });

  it("finds none where there is none", () => {
    expect(pictureInHtml('<img src="https://example.org/a.png">')).toBeNull();
    expect(pictureInHtml('<img src="data:image/png;base64,A">')).toBeNull();
  });

  it("is as large as its resolution says: 96 dots to the inch are CSS px", () => {
    expect(cssSizeOf(DOT)).toEqual({ width: 1, height: 1 });
    expect(cssSizeOf(withDpi(DOT, 96)).width).toBeCloseTo(1, 3);
    expect(cssSizeOf(withDpi(DOT, 192)).width).toBeCloseTo(0.5, 3);
  });
});
