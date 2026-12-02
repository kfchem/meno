import { describe, expect, it } from "vitest";
import { PAGE_PX } from "../utils/pageScale";
import { controlLine, controlOnPage, controlSize, devicePx, pagePx, thinLine, THIN_LINE_GLSL, type Control } from "./units";
import * as THREE from "three";
import { CONTROL_SIZE_GLSL, fillShapesGeometry, inDrawOrder, packShapes, PER, SHAPE_ATTRIBUTES, type Shape } from "./shapes";
import { cursorChange, hitAt, type Hit, type Region } from "./hits";
import { fitted, placed, textWidth, wrapText } from "./texts";
import { cellOf } from "./icons";

describe("the page's own lengths", () => {
  it("draw a line's width in the zoom's ratio; thinner than a device pixel, a device pixel wide and as much fainter", () => {
    // (a line of 2 page px at 3 and at 1.5 times, on a screen of two: 6 and 3 screen px, both over a device pixel - in the zoom's ratio, full ink)
    const at = (scale: number) => thinLine(pagePx(2), devicePx(scale / PAGE_PX, 2));
    expect(at(3)).toEqual({ width: pagePx(2), ink: 1 });
    expect(at(1.5)).toEqual({ width: pagePx(2), ink: 1 });
    expect((at(3).width * 3) / PAGE_PX / ((at(1.5).width * 1.5) / PAGE_PX)).toBeCloseTo(2, 12);
    // (at a tenth: 0.2 screen px, 0.4 of a device pixel - drawn a device pixel wide, at 0.4 of its ink; at a fortieth, 0.1 of it)
    const tenth = 0.1 / PAGE_PX;
    const far = thinLine(pagePx(2), devicePx(tenth, 2));
    expect(far.width).toBeCloseTo(1 / (tenth * 2), 12);
    expect(far.ink).toBeCloseTo(0.4, 12);
    expect(thinLine(pagePx(2), devicePx(0.025 / PAGE_PX, 2)).ink).toBeCloseTo(0.1, 12);
    // (what it gives the screen - its width times its ink - is its true width at every zoom: no least, no jump at a device pixel)
    for (const scale of [0.01, 0.1, 0.24, 0.25, 0.26, 1, 4]) {
      const d = devicePx(scale / PAGE_PX, 2);
      const l = thinLine(pagePx(2), d);
      expect(l.width * l.ink, `${scale}`).toBeCloseTo(pagePx(2), 12);
      expect(l.width, `${scale}`).toBeGreaterThanOrEqual(Math.min(d, pagePx(2)) - 1e-12);
    }
    // (none at none)
    expect(thinLine(0, 1)).toEqual({ width: 0, ink: 1 });
    // (the shader's own, the same rule)
    expect(THIN_LINE_GLSL).toContain("w > 0.0 && w < d ? vec2(d, w / d) : vec2(w, 1.0)");
  });

  it("grow a control with the page: its page pixels, no more than its share of what it belongs to, in the zoom's ratio on the screen", () => {
    const port: Control = { leastScreenPx: 0, onPagePx: 11, leastOfPx: { of: 120, share: 1 / 6 } };
    expect(controlOnPage(port)).toBeCloseTo(pagePx(11), 12);
    expect(controlOnPage({ ...port, leastOfPx: { of: 60, share: 1 / 6 } })).toBeCloseTo(pagePx(10), 12);
    // (zoomed in and far out: as the page has it, the same on the page)
    const near = 4 / PAGE_PX;
    const far = 0.1 / PAGE_PX;
    expect(controlSize(port, near)).toBeCloseTo(pagePx(11), 12);
    expect(controlSize(port, far)).toBeCloseTo(pagePx(11), 12);
    // (its line: a page pixel, a fifth of it where it is tiny - a page length, the same at every zoom)
    expect(controlLine(controlSize(port, near))).toBeCloseTo(pagePx(1), 12);
    expect(controlLine(pagePx(3))).toBeCloseTo(pagePx(3) / 5, 12);
  });
});

describe("shapes packed for the shader", () => {
  const box = (key: string, z?: number): Shape => ({ kind: "box", key, x0: 0, y0: 0, x1: 2, y1: 1, radiusPx: 12, fill: "#ffffff", line: { widthPx: 1, color: "#d0d7de" }, ...(z != null ? { z } : {}) });

  it("are drawn by z, then as given", () => {
    expect(inDrawOrder([box("a", 1), box("b"), box("c", 1), box("d", -1)]).map((s) => s.key)).toEqual(["d", "b", "a", "c"]);
  });

  it("carry a box's middle, half its size and its corners and line in world units, its colours made linear", () => {
    const p = packShapes([box("a")]);
    expect(p.count).toBe(1);
    expect([...p.centre.slice(0, 2)]).toEqual([1, 0.5]);
    expect([...p.half.slice(0, 2)]).toEqual([1, 0.5]);
    expect(p.radiusLine[0]).toBeCloseTo(pagePx(12), 6);
    expect(p.radiusLine[1]).toBeCloseTo(pagePx(1), 6);
    // (#ffffff linear is 1; #d0d7de's red, 0.816 in sRGB, is about 0.63 linear)
    expect(p.fill[0]).toBeCloseTo(1, 6);
    expect(p.stroke[0]).toBeCloseTo(0.63, 2);
    expect(p.kindOpacity[0]).toBe(0);
  });

  it("size a control in the shader as controlSize does: the larger of its least on the screen and its size on the page", () => {
    expect(CONTROL_SIZE_GLSL).toBe("max(aControl.x * uScreen, aControl.y)");
  });

  it("carry a control's screen pixels and most for the shader to size it by the zoom, and none for a ring of fixed size", () => {
    const port: Control = { leastScreenPx: 5, onPagePx: 11 };
    const p = packShapes([
      { kind: "ring", key: "port", x: 3, y: 4, diameterPx: 9, size: port, fill: "#ffffff", line: { widthPx: 1, color: "#6e7781" } },
      { kind: "ring", key: "dot", x: 0, y: 0, diameterPx: 6, fill: "#000000" },
    ]);
    expect([...p.control.slice(0, 3)]).toEqual([5, controlOnPage(port), 1].map((v) => Math.fround(v)));
    expect([...p.control.slice(PER.control, 2 * PER.control)]).toEqual([0, 0, 0]);
    expect(p.half[PER.half]).toBeCloseTo(pagePx(3), 6);
    expect(p.kindOpacity[0]).toBe(1);
    // (a ring with no line: none)
    expect(p.radiusLine[PER.radiusLine + 1]).toBe(0);
  });

  it("are packed again into the same arrays while they have room", () => {
    const first = packShapes([box("a"), box("b")]);
    const again = packShapes([box("c")], first);
    expect(again.centre).toBe(first.centre);
    expect(again.count).toBe(1);
    expect(again.keys).toEqual(["c"]);
  });

  it("are all drawn as they grow past what the geometry was first drawn with", () => {
    // (three.js's renderer, as WebGLGeometries and WebGLRenderer have it: the instances it may draw kept from the first
    //  instanced attribute it bound, forgotten only when the geometry is disposed - its own listener, added as it is first drawn)
    const g = new THREE.InstancedBufferGeometry();
    type Cached = { _maxInstanceCount?: number };
    let disposed = 0;
    const draw = () => {
      if (!g.hasEventListener("dispose", forget)) g.addEventListener("dispose", forget);
      const first = g.getAttribute("aCentre") as THREE.InstancedBufferAttribute;
      const c = g as unknown as Cached;
      if (c._maxInstanceCount === undefined) c._maxInstanceCount = first.meshPerAttribute * first.count;
      return Math.min(g.instanceCount, c._maxInstanceCount);
    };
    function forget() {
      disposed++;
      g.removeEventListener("dispose", forget);
      delete (g as unknown as Cached)._maxInstanceCount;
    }
    const many = (n: number) => Array.from({ length: n }, (_, i) => box(`s${i}`));
    let packed = packShapes(many(20));
    fillShapesGeometry(g, packed);
    expect(draw()).toBe(20);
    // (fewer, and as many again: in the arrays it has, uploaded again, nothing disposed)
    const version = (g.getAttribute("aFill") as THREE.InstancedBufferAttribute).version;
    packed = packShapes(many(12), packed);
    fillShapesGeometry(g, packed);
    expect([draw(), disposed, (g.getAttribute("aFill") as THREE.InstancedBufferAttribute).version]).toEqual([12, 0, version + 1]);
    packed = packShapes(many(20), packed);
    fillShapesGeometry(g, packed);
    expect(draw()).toBe(20);
    // (more than its arrays hold: new ones, the geometry disposed first, so that every one is drawn)
    packed = packShapes(many(45), packed);
    fillShapesGeometry(g, packed);
    expect([draw(), disposed]).toEqual([45, 1]);
    for (const [k, name] of SHAPE_ATTRIBUTES) expect([g.getAttribute(name).array, (g.getAttribute(name) as THREE.InstancedBufferAttribute).itemSize]).toEqual([packed[k], PER[k]]);
  });
});

describe("what is under the pointer on the page", () => {
  const zoom = 1 / PAGE_PX;
  const frame = { x0: 0, y0: 0, x1: 10, y1: 6 };

  it("is the topmost region: by z, then the layer laid later, then the region given later", () => {
    const under: Region[] = [{ key: "set:1", part: "tab", rect: frame }];
    const over: Region[] = [{ key: "set:2", part: "tab", rect: frame }];
    expect(hitAt([under, over], 5, 3, zoom)?.key).toBe("set:2");
    expect(hitAt([under, over.map((r) => ({ ...r, z: -1 }))], 5, 3, zoom)?.key).toBe("set:1");
    expect(hitAt([under], 11, 3, zoom)).toBeNull();
  });

  it("takes a frame's edge within its band of screen pixels, however far the zoom is, and its corner over the sides it joins", () => {
    const bands: Region[] = (["n", "e", "ne"] as const).map((side) => ({ key: "conv:3", part: side, band: { ...frame, widthPx: 8, side } }));
    // (4 screen pixels inside the top: the top)
    expect(hitAt([bands], 5, 6 - 4 / zoom, zoom)?.part).toBe("n");
    // (zoomed out four times, 8 screen pixels are 32 page pixels: 20 page pixels in, still the top - not at the zoom it was)
    expect(hitAt([bands], 5, 6 - pagePx(20), zoom / 4)?.part).toBe("n");
    expect(hitAt([bands], 5, 6 - pagePx(20), zoom)).toBeNull();
    // (at the corner: the corner, though both sides reach it)
    expect(hitAt([bands], 10, 6, zoom)?.part).toBe("ne");
  });

  it("takes a port within its grab size on the screen, the nearest of two that reach the pointer, and only what a drop accepts", () => {
    const ports: Region[] = [
      { key: "port:a", part: "take", circle: { x: 0, y: 0, diameterPx: 12 } },
      { key: "port:b", part: "take", circle: { x: 8 / zoom, y: 0, diameterPx: 12 } },
    ];
    // (5 screen pixels from a, 3 from b: b)
    expect(hitAt([ports], 5 / zoom, 0, zoom)?.key).toBe("port:b");
    expect(hitAt([ports], 3 / zoom, 0, zoom)?.key).toBe("port:a");
    // (beyond its 6 screen pixels: none)
    expect(hitAt([ports], -7 / zoom, 0, zoom)).toBeNull();
    expect(hitAt([ports], 5 / zoom, 0, zoom, (key) => key !== "port:b")?.key).toBe("port:a");
  });
});

describe("what is under the pointer, at its edges", () => {
  const zoom = 1 / PAGE_PX;
  const frame = { x0: 0, y0: 0, x1: 10, y1: 6 };

  it("takes a frame's corner over the sides it joins, whichever order they are given in", () => {
    const bands: Region[] = (["ne", "n", "e"] as const).map((side) => ({ key: "f", part: side, band: { ...frame, widthPx: 8, side } }));
    expect(hitAt([bands], 10, 6, zoom)?.part).toBe("ne");
  });

  it("takes a band as far as its screen pixels reach on either side of its edge, and no further", () => {
    const top: Region[] = [{ key: "f", part: "n", band: { ...frame, widthPx: 8, side: "n" } }];
    expect(hitAt([top], 5, 6 + 7 / zoom, zoom)?.part).toBe("n");
    expect(hitAt([top], 5, 6 - 7 / zoom, zoom)?.part).toBe("n");
    expect(hitAt([top], 5, 6 + 9 / zoom, zoom)).toBeNull();
  });

  it("takes of two circles on one centre at one z the one drawn last", () => {
    const two: Region[] = [
      { key: "under", part: "take", circle: { x: 0, y: 0, diameterPx: 12 } },
      { key: "over", part: "take", circle: { x: 0, y: 0, diameterPx: 12 } },
    ];
    expect(hitAt([two], 1 / zoom, 0, zoom)?.key).toBe("over");
  });

  it("takes a control where it is drawn, where that is larger than its grab size", () => {
    const big: Region[] = [{ key: "c", part: "take", circle: { x: 0, y: 0, diameterPx: 12, size: { leastScreenPx: 40, onPagePx: 1 } } }];
    // (15 screen pixels out: past its grab size's 6, within its 20 drawn)
    expect(hitAt([big], 15 / zoom, 0, zoom)?.key).toBe("c");
    expect(hitAt([big], 21 / zoom, 0, zoom)).toBeNull();
  });

  it("takes a rectangle given corner to corner either way round", () => {
    const flipped: Region[] = [{ key: "r", part: "tab", rect: { x0: 10, y0: 6, x1: 0, y1: 0 } }];
    expect(hitAt([flipped], 5, 3, zoom)?.key).toBe("r");
  });
});

describe("words on the page", () => {
  it("are measured by Plex's own advances where there is no canvas, and cut with an ellipsis to fit", () => {
    const w = textWidth("Conformers", 11);
    expect(w).toBeGreaterThan(40);
    expect(w).toBeLessThan(70);
    expect(fitted("Conformers", 11, 400, w + 1)).toBe("Conformers");
    const cut = fitted("Conformers of the lowest", 11, 400, w);
    expect(cut.endsWith("…")).toBe(true);
    expect(textWidth(cut, 11)).toBeLessThanOrEqual(w);
  });

  it("are placed by their anchor: from their start, about their middle, back from their end; and by the capitals' middle where asked", () => {
    const t = { key: "a", x: 10, y: 5, text: "Set", sizePx: 11, color: "#000000" };
    const w = pagePx(textWidth("Set", 11));
    expect(placed({ ...t, anchor: "start" }).x).toBeCloseTo(10, 9);
    expect(placed({ ...t, anchor: "middle" }).x).toBeCloseTo(10 - w / 2, 9);
    expect(placed({ ...t, anchor: "end" }).x).toBeCloseTo(10 - w, 9);
    expect(placed({ ...t, anchor: "start", baseline: "middle" }).y).toBeLessThan(5);
    expect(placed({ ...t, anchor: "start" }).size).toBeCloseTo(pagePx(11), 12);
  });
});

describe("the icons' atlas", () => {
  it("lays icons in a square of cells, row by row from the top", () => {
    const first = cellOf(0, 9);
    expect(first.side).toBe(3);
    for (const [k, v] of Object.entries({ u0: 0, u1: 1 / 3, v0: 2 / 3, v1: 1 })) expect(first[k as keyof typeof first], k).toBeCloseTo(v, 12);
    const middle = cellOf(4, 9);
    expect(middle.u0).toBeCloseTo(1 / 3, 12);
    expect(middle.v0).toBeCloseTo(1 / 3, 12);
    expect(cellOf(9, 10).side).toBe(4);
  });
});

describe("the page's layers of regions", () => {
  const zoom = 1 / PAGE_PX;
  const frame = { x0: 0, y0: 0, x1: 10, y1: 6 };
  it("find the region under a point and the handlers of the layer it is in: the later layer over the earlier, as each is changed, until it goes", async () => {
    const { PageRegions } = await import("./PageHits");
    const all = new PageRegions();
    const told: string[] = [];
    const a = all.add({ regions: [{ key: "set:1", part: "tab", rect: frame }], on: { down: (k) => told.push(`a ${k}`) } });
    const b = all.add({ regions: [{ key: "set:2", part: "tab", rect: frame }], on: { down: (k) => told.push(`b ${k}`) } });
    const hit = all.at(5, 3, zoom)!;
    hit.on.down?.(hit.key, hit.part, { screen: { x: 0, y: 0 }, page: { x: 5, y: 3 }, zoom: 1, event: {} as MouseEvent });
    expect(told).toEqual(["b set:2"]);
    // (the later layer moved away: the earlier one's)
    all.set(b, { regions: [{ key: "set:2", part: "tab", rect: { x0: 20, y0: 0, x1: 30, y1: 6 } }], on: {} });
    expect(all.at(5, 3, zoom)?.key).toBe("set:1");
    all.remove(a);
    expect(all.at(5, 3, zoom)).toBeNull();
    expect(all.at(25, 3, zoom)?.key).toBe("set:2");
  });
});

describe("a line of runs", () => {
  it("lays its runs one after another by their widths, about its anchor, each its own colour - leaving out empty ones", async () => {
    const { lineOf, widthOfRuns } = await import("./texts");
    const runs = [
      { text: "1 / 5", color: "#6e7781" },
      { text: "", color: "#000000" },
      { text: " · Failed", color: "#cd4560", weight: 500 as const },
    ];
    const start = lineOf("chip", 2, 1, "start", runs, 11);
    expect(start.map((t) => t.key)).toEqual(["chip:0", "chip:1"]);
    expect(start[0].x).toBeCloseTo(2, 9);
    expect(start[1].x).toBeCloseTo(2 + pagePx(textWidth("1 / 5", 11)), 9);
    expect(start[1]).toMatchObject({ color: "#cd4560", weight: 500 });
    const middle = lineOf("chip", 2, 1, "middle", runs, 11);
    expect(middle[0].x).toBeCloseTo(2 - pagePx(widthOfRuns(runs, 11)) / 2, 9);
  });


  it("sets a run in Plex Mono where it says so - wide by Mono's advance, 0.6 of its size, and kept apart from the words beside it where lines break", async () => {
    const { lineOf, widthOfRuns, wrapRuns } = await import("./texts");
    const runs = [{ text: "see ", color: "#000000" }, { text: "abcdefghij", color: "#000000", mono: true as const }];
    // (ten letters of 0.6 x 10 px: 60 px)
    expect(widthOfRuns(runs.slice(1), 10)).toBeCloseTo(60, 9);
    const line = lineOf("code", 0, 0, "start", runs, 10);
    expect(line.map((t) => !!t.mono)).toEqual([false, true]);
    expect(line[1].x).toBeCloseTo(pagePx(textWidth("see ", 10)), 9);
    // (and the run after one in Mono starts where Mono's width ends it: 60 px on)
    const after = lineOf("code", 0, 0, "start", [runs[1], { text: "end", color: "#000000" }], 10);
    expect(after[1].x).toBeCloseTo(pagePx(60), 9);
    expect(lineOf("code", 0, 0, "end", [runs[1]], 10)[0].x).toBeCloseTo(-pagePx(60), 9);
    // (the same colour and weight, but not the same face: two runs in a line that is long enough, one that is mono wide by Mono's own)
    const lines = wrapRuns([...runs, { text: " end", color: "#000000" }], 10, 1000);
    expect(lines).toHaveLength(1);
    expect(lines[0].runs.map((r) => [r.text, !!r.mono])).toEqual([["see ", false], ["abcdefghij", true], [" end", false]]);
    expect(lines[0].width).toBeCloseTo(textWidth("see ", 10) + 60 + textWidth(" end", 10), 9);
    // (a mono word of ten, 60 px, in a line of 35: broken where it runs out, 5 letters each)
    expect(wrapRuns([runs[1]], 10, 35).map((l) => l.runs.map((r) => r.text).join(""))).toEqual(["abcde", "fghij"]);
  });
});

describe("where the page's WebGL is drawn", () => {
  it("after the molecules in 3D and their joints, as the page's HTML lay over them all", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { PAGE_GL_ORDER } = await import("./PageShapes");
    const view = readFileSync(join(__dirname, "../components/Molecule3DView.tsx"), "utf8");
    const over = Number(/export const OVER_PAGE = (\d+);/.exec(view)![1]);
    const most = Math.max(...[...view.matchAll(/renderOrder=\{OVER_PAGE \+ (\d+)\}/g)].map((m) => over + Number(m[1])), over);
    expect(PAGE_GL_ORDER).toBeGreaterThan(most);
  });
});

describe("the canvas's cursor as the pointer moves over what the page's WebGL draws", () => {
  const hit = (key: string, part: string, cursor?: string): Hit => ({ key, part, region: { key, part, rect: { x0: 0, y0: 0, x1: 1, y1: 1 }, z: 0, ...(cursor ? { cursor } : {}) } });
  it("is left alone over none of the page's regions, so the rest of the canvas keeps its own - a 3D molecule's turn and move, the drawing's crosshair, a slide's move", () => {
    // (each set once - as the pointer comes over a molecule, as drawing begins - and never again while it moves)
    expect(cursorChange(null, null)).toBeNull();
  });
  it("is left alone while it stays on the same region", () => {
    expect(cursorChange(hit("set:1", "tab", "default"), hit("set:1", "tab", "default"))).toBeNull();
  });
  it("is set coming onto a region with a cursor of its own, and cleared only leaving one that set it", () => {
    expect(cursorChange(null, hit("set:1", "tab", "default"))).toEqual({ clear: false, set: "default" });
    expect(cursorChange(hit("set:1", "tab", "default"), null)).toEqual({ clear: true, set: null });
    expect(cursorChange(hit("step:2", "card"), null)).toEqual({ clear: false, set: null });
    expect(cursorChange(hit("set:1", "edge:n", "updown"), hit("set:1", "tab", "default"))).toEqual({ clear: true, set: "default" });
    // (from an edge to a corner of the same frame, and from a port to the next: Meno's own, each in its turn)
    expect(cursorChange(hit("set:1", "edge:n", "updown"), hit("set:1", "edge:ne", "corner-up"))).toEqual({ clear: true, set: "corner-up" });
    expect(cursorChange(hit("port:give:3", "port", "crosshair"), hit("port:take:4:in", "port", "crosshair"))).toEqual({ clear: true, set: "crosshair" });
  });
});

describe("words broken after a hyphen", () => {
  it("never before a figure: a pH-7 stays whole, broken at the space before it", () => {
    const w = (textWidth("a pH-", 11) + textWidth("a pH-7", 11)) / 2;
    expect(wrapText("a pH-7", 11, w).map((l) => l.text)).toEqual(["a", "pH-7"]);
    // (before a letter: broken after it)
    expect(wrapText("a pH-x", 11, w).map((l) => l.text)).toEqual(["a pH-", "x"]);
  });
});
