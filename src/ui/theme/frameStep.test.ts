import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { DURATION, follow, frameStep, TAU } from "./motion";

/** How many times as long as its own time an ease takes where every frame comes `dt` seconds after the last. */
const longer = (dt: number) => dt / frameStep(dt);

describe("frameStep: the step an ease takes in a frame", () => {
  it("counts a frame that came in time, up to 1/20 s after the last, as long as it was", () => {
    for (const dt of [0, 1 / 240, 1 / 120, 1 / 60, 1 / 30, 1 / 20]) expect(frameStep(dt)).toBe(dt);
    expect(frameStep(-0.01)).toBe(0);
  });
  it("counts the first frame after a page that stood still as one frame's worth", () => {
    for (const dt of [0.15, 0.4, 3, 3600]) expect(frameStep(dt)).toBeCloseTo(1 / 60, 12);
    // (a highlight's first frame: 28 % of its way, not 63 %; what fades in evenly over 120 ms: 14 %, not 42 %)
    expect(follow(0, 1, frameStep(2), TAU.quick)).toBeCloseTo(0.283, 3);
    expect(frameStep(2) / DURATION.quick).toBeCloseTo(0.139, 3);
  });
  it("counts the frame a way begins in as one frame's worth at most, however soon after the last", () => {
    for (const dt of [1 / 60, 1 / 30, 1 / 20, 0.1, 3]) expect(frameStep(dt, true)).toBe(1 / 60);
    for (const dt of [0, 1 / 240, 1 / 120]) expect(frameStep(dt, true)).toBe(dt);
  });
  it("counts the less of a wait the longer it was, with no jump where the rule turns", () => {
    let was = frameStep(0.05);
    for (let dt = 0.051; dt < 0.3; dt += 0.001) {
      const now = frameStep(dt);
      expect(now).toBeLessThanOrEqual(was);
      expect(was - now).toBeLessThan(0.0011);
      was = now;
    }
  });
  it("lets an ease last its own time down to 20 frames a second, and under twice that at 15", () => {
    expect([60, 30, 20].map((fps) => longer(1 / fps))).toEqual([1, 1, 1]);
    expect(longer(1 / 15)).toBeCloseTo(1.78, 2);
    expect(longer(1 / 10)).toBeCloseTo(4, 9);
  });
  it("keeps two that ease to one place together, one drawing all along and one that stood still", () => {
    // (the view and what follows it, a talk's two windows, a shadow and what casts it: never more than a frame's worth apart)
    let [a, b] = [0, 0];
    for (let i = 0; i < 30; i++) {
      a = follow(a, 1, frameStep(1 / 60), TAU.move);
      b = follow(b, 1, frameStep(i ? 1 / 60 : 5), TAU.move);
      expect(b).toBeCloseTo(a, 9);
    }
  });
});

const UI = resolve(__dirname, "..");
const slash = (p: string) => p.split(sep).join("/");
const TIME = String.raw`(?:\b(?:dt|dtRaw)|\b(?:now|t|time) - [\w.]+)\b`;
const MOST = String.raw`(?:0?\.\d+|\d+ ?/ ?\d+|[A-Z][A-Z_]{3,})`;
/** A frame's time cut short where it stands: the least of a step (`dt`, or a time less the last frame's) and a most, either first. */
const CUT = new RegExp(String.raw`Math\.min\((?:[^;\n]*${TIME}[^;\n]*,\s*${MOST}\s*\)|${MOST},[^;\n]*${TIME})`, "g");

/** The places that cut a frame's time by themselves, how often, and why the page's one rule is not theirs. */
const THEIR_OWN: Record<string, [times: number, why: string]> = {
  "theme/motion.ts": [0, "the rule itself"],
  "features/StyleEditor/idleClock.ts": [1, "a sample turning at 30 frames a second on purpose: no ease"],
  "features/Workspace/utils/angleSpring.ts": [1, "a drag's spring answers the hand: no ease"],
  "features/Workspace/utils/turnedByItself.ts": [1, "a molecule turning at one speed: no ease"],
  "features/Workspace/pageGl/runningTick.ts": [2, "a running mark at one speed, its first frame none: no ease"],
  "features/Workspace/components/PanZoom2D.tsx": [2, "the page gliding on at the hand's speed, from a page already drawing"],
  "features/Workspace/components/fingerScroll.ts": [1, "a text gliding on under a finger, at its speed"],
  "features/Workspace/components/drawnLayoutContext.ts": [1, "the page's moves: their first frame is known to be the first, and a drawing slow to lay out goes in few frames"],
  "features/Workspace/components/hoverBand.ts": [1, "a band's own clock starts at nought from rest, so that its first frame loses nothing"],
  "features/Workspace/utils/surfaceShape.ts": [1, "a surface's shapes, worked out ahead a frame apart"],
};

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.(test|fixture)\./.test(e.name) ? [join(dir, e.name)] : []));

describe("no ease cuts a frame's time by itself", () => {
  it(
    "finds none but the places named, each as often as it says",
    () => {
      const found: Record<string, number> = {};
      for (const f of files(UI)) {
        const n = [...readFileSync(f, "utf8").matchAll(CUT)].length;
        if (n) found[slash(relative(UI, f))] = n;
      }
      const named = Object.fromEntries(Object.entries(THEIR_OWN).flatMap(([f, [n]]) => (n ? [[f, n]] : [])));
      expect(found).toEqual(named);
    },
    measured(400),
  );
  it("knows a cut however it is written", () => {
    for (const line of [
      "const d = Math.min(dt, 1 / 20);",
      "follow(a, b, Math.min(dtRaw, 0.05), TAU.quick)",
      "const s = Math.min(Math.max(dt || 0.016, 0.001), 0.05);",
      "Math.min(t - last, 1000 / 30) / TONE_MS",
      "Math.min((now - was) / 1000, 1 / 20)",
      "Math.min(now - last.current, MOST_FRAME_MS)",
      "Math.min(0.05, Math.max(0, (t - glide.t) / 1000))",
    ])
      expect(line.match(CUT), line).not.toBeNull();
    for (const line of ["this.t = Math.min(1, this.t + dt / TURN_S);", "const d = frameStep(dt);", "Math.min(1, was + d / DURATION.quick)"]) expect(line.match(CUT), line).toBeNull();
  });
});
