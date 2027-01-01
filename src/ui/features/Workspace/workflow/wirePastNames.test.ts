import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import { textWidth } from "../render/frameWords";
import { inputBacks, inputRoomsOf, intoNamed } from "./inputNames";
import { cardHighOf, inputsOf, KINDS } from "./kinds";
import { CARD_W, countRoom, INPUT_NAME_OUT, lineCrosses, PORT_STEP, PX, setGives, stepTakes, WORD_TURN, wireRoute } from "./look";
import { frameAt } from "./place";
import { behindNames, wireRibbon, type Ribbon } from "./wireRibbon";

const NAMED = KINDS.map((k) => k.kind).filter((kind) => inputsOf(kind).length > 1);
const lengthOf = (pts: readonly { x: number; y: number }[]) => pts.reduce((sum, pt, i) => (i ? sum + Math.hypot(pt.x - pts[i - 1].x, pt.y - pts[i - 1].y) : 0), 0);

/** The wire from a set 150 by 120 px, its port `dx` px left of input `k` of a card at (40, 0) and `dy` px above it, `wires` into each input. */
function wireInto(kind: (typeof NAMED)[number], k: number, dx: number, dy: number, wires = 1) {
  const s = { id: 1, kind, x: 40, y: 0 };
  const card = frameAt(s.x, s.y, CARD_W, cardHighOf(kind));
  const q = stepTakes(s, k);
  const from = frameAt(q.x - (dx + 150) * PX, q.y + (dy + 60) * PX, 150 * PX, 120 * PX);
  const r = wireRoute(setGives(from), q, { from, to: card, ...intoNamed(s, inputsOf(kind)[k].id, () => wires) }, [from, card]);
  return { pts: r.pts, q, names: inputRoomsOf(s, () => wires), straight: (dx + Math.abs(dy)) * PX };
}

describe("a wire into a card that names its inputs", () => {
  it("runs through none of the names from as near as it has room to turn short of them, nor round the card", () => {
    let seen = 0;
    for (const kind of NAMED)
      for (const wires of [1, 3]) {
        const longest = Math.max(...inputRoomsOf({ id: 1, kind, x: 0, y: 0 }, () => wires).map((f) => -f.x0));
        inputsOf(kind).forEach((p, k) => {
          // (one on the card's right side comes in there: repeatPorts.test)
          if (p.right) return;
          for (const past of [WORD_TURN / PX, 16, 24, 40])
            for (let dy = -200; dy <= 200; dy += 40) {
              const { pts, q, names, straight } = wireInto(kind, k, longest / PX + past, dy, wires);
              const said = `${kind} ${p.name}, ${past} px past the names, ${dy} px up, ${wires} wires`;
              expect(names.filter((f) => lineCrosses(pts, f)), said).toEqual([]);
              expect(lengthOf(pts), said).toBeLessThanOrEqual(straight + 1e-6);
              expect(pts[pts.length - 1]).toEqual(q);
              seen++;
            }
        });
      }
    expect(seen).toBeGreaterThan(2000);
  }, measured(251));

  it("nearer still, turns beside the set it leaves and passes behind a name there, not round the card", () => {
    for (const dx of [WORD_TURN / PX, 20, 40, 55])
      for (const dy of [-160, -80, 80, 160]) {
        const { pts, q, straight } = wireInto("optimise", 0, dx, dy);
        expect(lengthOf(pts), `${dx} px off, ${dy} px up`).toBeLessThanOrEqual(straight + 1e-6);
        // (up or down within its turn's room, then level under the name)
        expect(pts.filter((pt) => pt.x > q.x - (dx - WORD_TURN / PX) * PX + 1e-9).every((pt) => Math.abs(pt.y - q.y) < 1e-9)).toBe(true);
      }
  });

  it("has under each name a piece of the page as long as its letters, clear of its own wire and the one above, which the wires alone leave out", () => {
    const s = { id: 7, kind: "optimise" as const, x: 40, y: 0 };
    const backs = inputBacks([s, { id: 8, kind: "filter" as const, x: 90, y: 0 }], (_, port) => (port === inputsOf("optimise")[0].id ? 3 : 1));
    expect(backs).toHaveLength(2);
    inputsOf("optimise").forEach((p, k) => {
      const at = stepTakes(s, k);
      const ends = at.x - (INPUT_NAME_OUT + countRoom(k ? 1 : 3)) * PX;
      expect(backs[k].x1).toBeGreaterThan(ends);
      expect(backs[k].x0).toBeLessThan(ends - textWidth(p.name, 10) * PX);
      expect(backs[k].y0 - at.y).toBeGreaterThan(2 * PX);
      expect(at.y + PORT_STEP - backs[k].y1).toBeGreaterThan(2 * PX);
    });
    // (nothing is painted there, so that a drawing, a set or words under a name are seen whole: each wire is drawn without it)
    const page = readFileSync(new URL("../components/Workflow2D.tsx", import.meta.url), "utf8");
    expect(page).toContain("const behind = [...inputBacks(steps, wiresAt), ...(talking ? [] : nameBacks(names))];");
    expect(page).not.toMatch(/shapes=\{[^}]*(inputBacks|behind)/);
    const wires = page.match(/<WireLine [^\n]*/g)!;
    expect(wires).toHaveLength(2);
    for (const wire of wires) expect(wire).toContain("behind={behind}");
  });
});

/** The lengths of a ribbon's drawn stretches along its wire, those that touch as one, in their order. */
function stretches(r: Ribbon): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < r.index.length; k += 6) {
    const [from, to] = [r.along[r.index[k]], r.along[r.index[k + 2]]];
    const last = out[out.length - 1];
    if (last && Math.abs(last[1] - from) < 1e-9) last[1] = to;
    else out.push([from, to]);
  }
  return out;
}

describe("a wire's ribbon", () => {
  it("is whole where it only grazes the room about a name, and left out where it runs through its letters", () => {
    const name = { x0: 0, x1: 40 * PX, y0: 0, y1: 12 * PX };
    const level = (y: number) => [{ x: -50 * PX, y: y * PX }, { x: 90 * PX, y: y * PX }];
    expect([-1, 1, 2, 3, 6, 9, 10, 11, 13].map((y) => behindNames(level(y), [name]).length)).toEqual([0, 0, 0, 1, 1, 1, 0, 0, 0]);
  });

  const bent = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }];

  it("is whole where it passes behind nothing: two points to each of the wire's, a pair of triangles between", () => {
    const r = wireRibbon(bent, [{ x0: 1, x1: 3, y0: 0.5, y1: 3 }]);
    expect(r).toEqual(wireRibbon(bent));
    expect(behindNames(bent, [{ x0: 1, x1: 3, y0: 0.5, y1: 3 }, { x0: 3, x1: 5, y0: 1, y1: 2 }])).toEqual([{ x0: 3, x1: 5, y0: 1, y1: 2 }]);
    expect(r.along).toEqual([0, 0, 4, 4, 8, 8]);
    expect(r.index).toEqual([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
    expect(stretches(r)).toEqual([[0, 8]]);
  });

  it("leaves out what lies behind a name, to its edge, on level and up, and goes on past it", () => {
    expect(stretches(wireRibbon(bent, [{ x0: 1, x1: 2.5, y0: -1, y1: 1 }]))).toEqual([[0, 1], [2.5, 8]]);
    expect(stretches(wireRibbon(bent, [{ x0: 3, x1: 5, y0: 1, y1: 2 }]))).toEqual([[0, 5], [6, 8]]);
    // (two names; one over the turn; all of it behind one)
    expect(stretches(wireRibbon(bent, [{ x0: 3, x1: 5, y0: 3, y1: 3.5 }, { x0: 1, x1: 2, y0: -1, y1: 1 }]))).toEqual([[0, 1], [2, 7], [7.5, 8]]);
    expect(stretches(wireRibbon(bent, [{ x0: 3, x1: 5, y0: -1, y1: 1 }]))).toEqual([[0, 3], [5, 8]]);
    expect(wireRibbon(bent, [{ x0: -1, x1: 5, y0: -1, y1: 5 }]).index).toEqual([]);
  });

  it("is cut across its line where that turns: as wide there, and as far along, as it is uncut", () => {
    const r = wireRibbon(bent, [{ x0: 3, x1: 5, y0: 1, y1: 2 }]);
    const [a, b] = [r.along.indexOf(5), r.along.indexOf(6)];
    expect([a, b]).toEqual([6, 8]);
    expect(r.positions.slice(3 * a, 3 * a + 6)).toEqual([4, 1, 0, 4, 1, 0]);
    // (a quarter of the way from the turn's normal, halfway round, to the end's)
    const h = Math.SQRT1_2;
    [-h + (-1 + h) / 4, (h * 3) / 4].forEach((n, k) => expect(r.normals[2 * a + k]).toBeCloseTo(n, 12));
    expect([r.normals[2 * a + 2], r.normals[2 * a + 3]]).toEqual([-r.normals[2 * a], -r.normals[2 * a + 1]]);
  });

  it("is seen in none of the names of the card it goes into, from as near as it passes behind one, and all along else", () => {
    let cut = 0;
    for (const dx of [WORD_TURN / PX, 20, 40, 55])
      for (const dy of [-160, -80, 0, 80, 160]) {
        const { pts, names } = wireInto("optimise", 0, dx, dy);
        const behind = behindNames(pts, names);
        // (those whose letters it runs through: short of the 2 px kept clear about them)
        expect(behind).toEqual(names.filter((f) => lineCrosses(pts, { x0: f.x0 + 2 * PX, x1: f.x1 - 2 * PX, y0: f.y0 + 2 * PX, y1: f.y1 - 2 * PX })));
        const seen = stretches(wireRibbon(pts, behind));
        const length = seen.reduce((sum, [from, to]) => sum + to - from, 0);
        if (behind.length) {
          cut++;
          expect(length).toBeLessThan(lengthOf(pts) - 1e-6);
        } else expect(length).toBeCloseTo(lengthOf(pts), 9);
        // (each stretch's own points, and its ends: in none of them)
        const at = (d: number) => {
          let run = 0;
          for (let i = 1; i < pts.length; i++) {
            const [a, b] = [pts[i - 1], pts[i]];
            const len = Math.hypot(b.x - a.x, b.y - a.y);
            if (d <= run + len) return { x: a.x + ((b.x - a.x) * (d - run)) / (len || 1), y: a.y + ((b.y - a.y) * (d - run)) / (len || 1) };
            run += len;
          }
          return pts[pts.length - 1];
        };
        for (const [from, to] of seen)
          for (let k = 0; k <= 20; k++) {
            const pt = at(from + ((to - from) * k) / 20);
            expect(names.some((f) => pt.x > f.x0 + 1e-6 && pt.x < f.x1 - 1e-6 && pt.y > f.y0 + 1e-6 && pt.y < f.y1 - 1e-6), `${dx}, ${dy}`).toBe(false);
          }
      }
    expect(cut).toBeGreaterThan(3);
  });
});
