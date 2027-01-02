import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cutOut } from "./cutOut";
import { bandTaken, isRoundLight, ROUND, ROUND_BAND, ROUND_LINE, ROUNDED_AT, roundLight, textRound } from "./roundLight";
import { CORNER, lightCorner } from "./selectionShade";

const HERE = __dirname;
type Look = { most?: number; share?: number; band?: number; square?: number };

/**
 * Where the shader draws point `i` of `g` on a mesh `w` by `h`: its own GLSL,
 * worked out a coordinate at a time. (Made a function by `new Function`, of
 * nothing but that text, our own: no graphics card runs here, and the rule
 * written out a second time in TypeScript would be tested in place of what is
 * drawn. A change of the GLSL beyond what is put in its place below is an
 * error here, not a pass.)
 */
function drawn(g: THREE.BufferGeometry, i: number, w: number, h: number, { most = CORNER, share = 0.5, band = 0, square = 0 }: Look = {}): [number, number] {
  const body = ROUNDED_AT.slice(ROUNDED_AT.indexOf("{") + 1, ROUNDED_AT.lastIndexOf("}"))
    .replace(/vec2 size = .*;/, "")
    .replace(/size\.x/g, "W")
    .replace(/size\.y/g, "H")
    .replace(/roundTo\.z/g, "inner")
    .replace(/roundTo\.xy/g, "way")
    .replace(/\b(vec2|float) (?=\w+ =)/g, "const ");
  const at = new Function("at", "size", "W", "H", "way", "inner", "roundMost", "roundShare", "roundBand", "roundSquare", "min", "max", "sign", body) as (...v: unknown[]) => number;
  const [p, to] = [g.getAttribute("position"), g.getAttribute("roundTo")];
  const one = (v: number, size: number, way: number) => at(v, size, w, h, way, to.getZ(i), most, share, band, square, Math.min, Math.max, Math.sign) * size;
  return [one(p.getX(i), w, to.getX(i)), one(p.getY(i), h, to.getY(i))];
}
const points = (g: THREE.BufferGeometry, w: number, h: number, look?: Look, inner = false) =>
  Array.from({ length: g.getAttribute("position").count }, (_, i) => i)
    .filter((i) => g.getAttribute("position").getX(i) !== 0 && g.getAttribute("roundTo").getZ(i) === (inner ? 1 : 0))
    .map((i) => drawn(g, i, w, h, look));
/** How far `p` is from the middle of its corner's round, `r` in from both sides of a box `w` by `h`. */
const fromMiddle = ([x, y]: [number, number], w: number, h: number, r: number) => Math.hypot(Math.abs(x) - (w / 2 - r), Math.abs(y) - (h / 2 - r));

describe("the rule of a light's corners", () => {
  it("is as round as the menu a right click opens, and at most half the shorter side", () => {
    expect(CORNER).toBeCloseTo((6 * 1.8) / 48, 9); // (`rounded-md`: 6 of the page's pixels, a bond 48 of them)
    expect(lightCorner(10, 5)).toBe(CORNER);
    expect(lightCorner(10, 0.3)).toBe(0.15);
    expect(lightCorner(0.1, 9)).toBe(0.05);
    expect(lightCorner(0, 3)).toBe(0);
  });

  it("is what is drawn, whatever the size: every point of a corner at the rule's radius from its middle", () => {
    for (const [w, h] of [[10, 5], [3, 0.5], [0.1, 4], [1, 1]]) {
      const r = lightCorner(w, h);
      for (const p of points(ROUND, w, h)) expect(fromMiddle(p, w, h, r)).toBeCloseTo(r, 6);
      // (and it reaches all four sides)
      const xs = points(ROUND, w, h).map((p) => p[0]);
      expect(Math.max(...xs)).toBeCloseTo(w / 2, 6);
      expect(Math.min(...xs)).toBeCloseTo(-w / 2, 6);
    }
    for (const p of points(ROUND_LINE, 10, 5)) expect(fromMiddle(p, 10, 5, CORNER)).toBeCloseTo(CORNER, 6);
  });

  it("keeps a band as wide all along, its inner corner round about the same middle", () => {
    for (const p of points(ROUND_BAND, 10, 5, { band: 0.1 }, true)) expect(fromMiddle(p, 10, 5, CORNER)).toBeCloseTo(CORNER - 0.1, 6);
  });

  it("keeps one round a thing with square corners as wide at a corner as along its sides: square where the thing is, round outside by its width", () => {
    // (a light round a picture, 5 of the page's pixels; a line, 1.5; and one wider than a light's corner is round)
    for (const band of [(5 * 1.8) / 48, (1.5 * 1.8) / 48, 0.6]) {
      const look = { band, square: 1 };
      for (const [x, y] of points(ROUND_BAND, 10, 5, look, true)) {
        expect(Math.abs(x)).toBeCloseTo(5 - band, 6);
        expect(Math.abs(y)).toBeCloseTo(2.5 - band, 6);
      }
      // (round about the thing's own corner, until no light is as round)
      const r = Math.min(band, CORNER);
      for (const p of points(ROUND_BAND, 10, 5, look)) expect(fromMiddle(p, 10, 5, r)).toBeCloseTo(r, 6);
    }
    // (and square outside too where its corners are not round yet: a sheet at rest)
    for (const p of points(ROUND_BAND, 10, 5, { band: 0.1, square: 1, most: 0 })) expect([Math.abs(p[0]), Math.abs(p[1])]).toEqual([5, 2.5]);
  });

  it("rounds running text a little where it starts and where it ends, and nowhere between", () => {
    const look = { most: 1e9, share: 0.2 };
    const square = (p: [number, number]) => Math.abs(Math.abs(p[0]) - 5) < 1e-6 && Math.abs(Math.abs(p[1]) - 0.5) < 1e-6;
    const ends = (g: THREE.BufferGeometry) => [-1, 1].map((s) => points(g, 10, 1, look).filter((p) => Math.sign(p[0]) === s).every(square));
    expect(ends(textRound(true, false))).toEqual([false, true]);
    expect(ends(textRound(false, true))).toEqual([true, false]);
    expect(ends(textRound(false, false))).toEqual([true, true]);
    for (const p of points(textRound(true, true), 10, 1, look)) expect(fromMiddle(p, 10, 1, 0.2)).toBeCloseTo(0.2, 6);
  });

  it("touches no letter of words lit: the corner of their lines lies inside it at every size of type", () => {
    for (let em = 0.05; em < 6; em *= 1.1) {
      // (one line, 1.2 ems high, with the room words are lit in round it: Captions2D `MARGIN`)
      const [w, h] = [2 * em + 0.6 * em, 1.2 * em + 0.6 * em];
      const r = lightCorner(w, h);
      const [x, y] = [Math.max(0, r - 0.3 * em), Math.max(0, r - 0.3 * em)];
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(r);
    }
  });
});

describe("a round light to a press", () => {
  const hits = (mesh: THREE.Mesh, x: number, y: number) => {
    mesh.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
    return ray.intersectObject(mesh).length > 0;
  };
  it("is the square it was", () => {
    const mesh = new THREE.Mesh(ROUND, new THREE.MeshBasicMaterial());
    mesh.scale.set(10, 5, 1);
    expect(hits(mesh, 4.99, 2.49)).toBe(true);
    expect(hits(mesh, 5.01, 0)).toBe(false);
  });
  it("is as wide as a band is, and nothing inside it", () => {
    const mesh = new THREE.Mesh(ROUND_BAND, new THREE.MeshBasicMaterial());
    mesh.scale.set(10, 5, 1);
    mesh.raycast = bandTaken(0.2);
    expect([hits(mesh, 4.9, 0), hits(mesh, 0, -2.4), hits(mesh, 4.99, 2.49)]).toEqual([true, true, true]);
    expect([hits(mesh, 4.7, 0), hits(mesh, 0, 0), hits(mesh, 5.1, 0)]).toEqual([false, false, false]);
  });
});

describe("who draws by it", () => {
  const source = (f: string) => readFileSync(join(HERE, f), "utf8");
  /** Every file here that lights an area, or a line by its box. */
  const USERS = [
    "Captions2D", "CaptionTyping2D", "ColumnText", "HeldGroup2D", "HeldLight", "HoldProgress2D", "MarkdownText", "MarkHold2D", "NumbersLit2D", "Pdfs2D",
    "pdfPictures", "Pictures2D", "Selection2D", "Slides2D", "TableEdges2D", "TextSheets2D", "writing",
  ];
  it.each(USERS)("%s draws its light round", (f) => {
    expect(source(`${f}.tsx`)).toMatch(/\b(ROUND|ROUND_BAND|ROUND_LINE|textRound|ROUNDED_AT)\b[^;]*[\s\S]*(roundLight\(|<RoundMaterial|roundUniforms\()/);
  });
  it("no light is a plain square", () => {
    const LIGHT = /COLORS\.highlight|SELECTION_SHADE|POINTED_SHADE/;
    const plain = readdirSync(HERE)
      .filter((f) => f.endsWith(".tsx") && !f.includes(".test."))
      .flatMap((f) => (source(f).match(/<mesh\b(?:(?!<mesh\b)[\s\S])*?<\/mesh>/g) ?? []).filter((m) => LIGHT.test(m) && /planeGeometry|PLANE\b|\bplane\b|SQUARE/.test(m) && !/lit \? \(/.test(m)).map(() => f));
    expect(plain).toEqual([]);
  });
  it("a material's corners are round together with what else is put into it", () => {
    const plain = new THREE.MeshBasicMaterial();
    expect(isRoundLight(plain)).toBe(false);
    expect(isRoundLight(roundLight(plain))).toBe(true);
    const cut = roundLight(cutOut(new THREE.MeshBasicMaterial(), new THREE.Color("#c7ddfb")));
    const shader = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>", fragmentShader: "#include <common>\n#include <premultiplied_alpha_fragment>" };
    cut.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain("roundedAt( transformed.xy, modelMatrix * instanceMatrix )");
    expect(shader.fragmentShader).toContain("uniform float cut;");
    expect(Object.keys(shader.uniforms).sort()).toEqual(["cut", "own", "roundBand", "roundMost", "roundShare", "roundSquare"]);
    expect(cut.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
  });
  it("nothing that writes a file, a copy or a slide knows of it: what leaves the page holds no selection", () => {
    const all = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.includes(".test.") ? [join(dir, e.name)] : []));
    const root = join(HERE, "..");
    const knows = [...all(root), ...all(join(root, "../../../lib"))].filter((f) => /\/(roundLight|RoundMaterial|selectionShade)"/.test(readFileSync(f, "utf8"))).map((f) => f.slice(root.length + 1).replace(/\\/g, "/").split("/")[0]);
    expect([...new Set(knows)].sort()).toEqual(["components", "pageGl"]);
  });
});
