import { describe, expect, it } from "vitest";
import { figureOfSvg } from "./drawnFigure";

/** What the drawings the figure reader is tested on are made with: all that is drawn is in the figure, or it is said. */
describe("a drawing's SVG as a page's figure", () => {
  const svg = (inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><title>t</title><g>${inside}</g></svg>`;

  it("keeps a circle: as large, at its place, filled as it was", () => {
    const [dot] = figureOfSvg(svg('<circle cx="40" cy="30" r="5" fill="#000000"/>')).paths;
    const [line] = figureOfSvg(svg('<line x1="35" y1="30" x2="45" y2="30" stroke="#000000" stroke-width="1"/>')).paths;
    const xs = dot.d.flatMap((s) => (s.length > 1 ? [s[s.length - 2] as number] : []));
    const ends = line.d.flatMap((s) => (s.length > 1 ? [s[s.length - 2] as number] : []));
    expect(dot.fill).toBe("#000000ff");
    expect(Math.min(...xs)).toBeCloseTo(Math.min(...ends), 6);
    expect(Math.max(...xs)).toBeCloseTo(Math.max(...ends), 6);
  });

  it("leaves out no shape in silence", () => {
    expect(() => figureOfSvg(svg('<ellipse cx="40" cy="30" rx="5" ry="3"/>'))).toThrow("ellipse");
  });
});
