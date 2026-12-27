import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import { COLORS } from "../../../theme/colors";
import { textWidth } from "../render/frameWords";
import { inputBacks, inputRoomsOf, intoNamed } from "./inputNames";
import { cardHighOf, inputsOf, KINDS } from "./kinds";
import { CARD_W, countRoom, INPUT_NAME_OUT, lineCrosses, PORT_STEP, PX, setGives, stepTakes, WORD_TURN, wireRoute } from "./look";
import { frameAt } from "./place";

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

  it("has under each name a piece of the page as long as its letters, clear of its own wire and the one above, drawn over the wires alone", () => {
    const s = { id: 7, kind: "optimise" as const, x: 40, y: 0 };
    const backs = inputBacks([s, { id: 8, kind: "filter" as const, x: 90, y: 0 }], (_, port) => (port === inputsOf("optimise")[0].id ? 3 : 1));
    expect(backs.map((b) => [b.key, b.fill, b.fillAlpha])).toEqual([0, 1].map((k) => [`input-back:7:${k}`, COLORS.background, 1]));
    inputsOf("optimise").forEach((p, k) => {
      const at = stepTakes(s, k);
      const ends = at.x - (INPUT_NAME_OUT + countRoom(k ? 1 : 3)) * PX;
      expect(backs[k].x1).toBeGreaterThan(ends);
      expect(backs[k].x0).toBeLessThan(ends - textWidth(p.name, 10) * PX);
      expect(backs[k].y0 - at.y).toBeGreaterThan(2 * PX);
      expect(at.y + PORT_STEP - backs[k].y1).toBeGreaterThan(2 * PX);
    });
    const page = readFileSync(new URL("../components/Workflow2D.tsx", import.meta.url), "utf8");
    expect(page).toMatch(/<PageLayer shapes=\{inputBacks\(steps, wiresAt\)\} texts=\{\[\]\} order=\{NAMES_ORDER\} \/>/);
    expect(page).toMatch(/const NAMES_ORDER = WIRES_ORDER \+ 0\.5;/);
  });
});
