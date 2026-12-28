/**
 * A bond of several lines between two metals ends at their symbols' letters, whichever way it lies: lying, its lines ran over the o of the
 * left Mo in dimolybdenum tetraacetate, the bond being about as long as the two symbols reach along it.
 */
import { describe, expect, it } from "vitest";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";
import { labelHulls, labelSetOf, layoutMolecule, LINES_SEEN_LEAST, type Atom, type Bond, type Vec2 } from "./layout2d";

const ZOOM = 40;
const QUAD: Partial<Bond> = { order: 3, quadruple: true };

/** Two metals `long` bond lengths apart, the bond turned by `deg`: the least gap from its lines' ink to a letter (below 0: over it), the least share of it seen, and whether the first symbol is centred. */
function drawn(els: [string, string], bond: Partial<Bond>, long: number, deg: number, more: Partial<Atom> = {}) {
  const t = (deg * Math.PI) / 180;
  const atoms: Atom[] = [{ id: 0, x: 0, y: 0, el: els[0], ...more }, { id: 1, x: L * long * Math.cos(t), y: L * long * Math.sin(t), el: els[1] }];
  const bonds = [{ a1: 0, a2: 1, order: 1, ...bond }] as Bond[];
  const opts = acsWorldOptions(atoms, bonds, { units: "world", minLinePx: 0, joinStyle: "round" });
  const { lines, texts } = layoutMolecule(atoms, bonds, opts, ZOOM);
  const letters = texts.flatMap((x) => labelHulls(x, opts.fontPx, labelSetOf(opts)).map((h) => h.map((p) => ({ x: p.x + x.x, y: p.y + x.y }))));
  let gap = Infinity;
  for (const l of lines) for (let k = 0; k <= 60; k++) {
    const p = { x: l.x1 + ((l.x2 - l.x1) * k) / 60, y: l.y1 + ((l.y2 - l.y1) * k) / 60 };
    for (const h of letters) gap = Math.min(gap, outside(h, p) - l.widthPx / ZOOM / 2);
  }
  const shares = lines.map((l) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1) / (L * long));
  return { count: lines.length, gap, seen: Math.min(...shares), longest: Math.max(...shares), centred: !!texts.find((x) => x.atom === 0)?.centreSymbol };
}

/** How far `p` is outside a convex outline: below 0 within it. */
function outside(h: readonly Vec2[], p: Vec2): number {
  const area = h.reduce((s, a, i) => s + a.x * h[(i + 1) % h.length].y - h[(i + 1) % h.length].x * a.y, 0);
  let least = Infinity, in_ = true;
  h.forEach((a, i) => {
    const b = h[(i + 1) % h.length];
    const d = { x: b.x - a.x, y: b.y - a.y };
    const len2 = d.x * d.x + d.y * d.y || 1e-12;
    if ((d.x * (p.y - a.y) - d.y * (p.x - a.x)) * Math.sign(area) < 0) in_ = false;
    const u = Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / len2));
    least = Math.min(least, Math.hypot(p.x - a.x - u * d.x, p.y - a.y - u * d.y));
  });
  return in_ ? -least : least;
}

describe("the lines between two metals", () => {
  it.each([["Mo", 4], ["Re", 4], ["Cr", 4], ["W", 3], ["Mo", 2]] as const)("%s to itself by %i lines: none over a letter, at any turn", (el, n) => {
    for (const long of [1, 1.08, 1.4]) for (let deg = 0; deg < 360; deg += 15) {
      const d = drawn([el, el], n === 4 ? QUAD : { order: n }, long, deg);
      expect(d.count).toBe(n);
      expect(d.gap, `${long} at ${deg}`).toBeGreaterThan(0);
      expect(d.seen, `${long} at ${deg}`).toBeGreaterThanOrEqual(LINES_SEEN_LEAST - 1e-9);
    }
  });

  it("centres the symbol whose second letter the lines leave toward, and leaves the first letter on the atom else", () => {
    const quad = QUAD;
    expect([0, 90, 180, 270].map((deg) => drawn(["Mo", "Mo"], quad, 1, deg).centred)).toEqual([true, false, false, false]);
    expect(drawn(["Mo", "Mo"], { order: 1 }, 1, 0).centred).toBe(false);
    // (a charge at a symbol's end stays where it was, beside the lines: neither symbol nor lines are moved for it)
    for (const deg of [0, 45]) {
      const charged = drawn(["Re", "Re"], quad, 1, deg, { charge: -1 });
      expect(charged.centred).toBe(false);
      expect(charged.longest, `${deg}`).toBeGreaterThanOrEqual(1 / 3 - 1e-9);
    }
    expect(drawn(["Mo", "Se"], { order: 2 }, 1, 0).centred).toBe(false);
  });
});
