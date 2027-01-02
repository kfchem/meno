import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cutOut } from "./cutOut";
import { ROUND, ROUNDED_AT, roundLight } from "./roundLight";
import { CORNER, lightCorner } from "./selectionShade";

const HERE = __dirname;

/**
 * Where the shader draws point `i` of `ROUND` on a mesh `w` by `h`: its own
 * GLSL, worked out a coordinate at a time. (Made a function by `new
 * Function`, of nothing but that text, our own: no graphics card runs here,
 * and the rule written out a second time in TypeScript would be tested in
 * place of what is drawn.)
 */
function drawn(i: number, w: number, h: number, most = CORNER): [number, number] {
  const body = ROUNDED_AT.slice(ROUNDED_AT.indexOf("{") + 1, ROUNDED_AT.lastIndexOf("}"))
    .replace(/vec2 size = .*;/, "")
    .replace(/size\.x/g, "W")
    .replace(/size\.y/g, "H")
    .replace(/\bfloat (?=\w+ =)/g, "const ");
  const at = new Function("at", "size", "W", "H", "roundTo", "roundMost", "min", "sign", body) as (...v: unknown[]) => number;
  const [p, to] = [ROUND.getAttribute("position"), ROUND.getAttribute("roundTo")];
  const one = (v: number, size: number, way: number) => at(v, size, w, h, way, most, Math.min, Math.sign) * size;
  return [one(p.getX(i), w, to.getX(i)), one(p.getY(i), h, to.getY(i))];
}
const points = (w: number, h: number, most?: number) =>
  Array.from({ length: ROUND.getAttribute("position").count }, (_, i) => i)
    .filter((i) => ROUND.getAttribute("position").getX(i) !== 0)
    .map((i) => drawn(i, w, h, most));
/** How far `p` is from the middle of its corner's round, `r` in from both sides of a box `w` by `h`. */
const fromMiddle = ([x, y]: [number, number], w: number, h: number, r: number) => Math.hypot(Math.abs(x) - (w / 2 - r), Math.abs(y) - (h / 2 - r));

describe("the corners of a light over words", () => {
  it("are as round as the menu a right click opens, and at most half the shorter side", () => {
    expect(CORNER).toBeCloseTo((6 * 1.8) / 48, 9); // (`rounded-md`: 6 of the page's pixels, a bond 48 of them)
    expect(lightCorner(10, 5)).toBe(CORNER);
    expect(lightCorner(10, 0.3)).toBe(0.15);
    expect(lightCorner(0.1, 9)).toBe(0.05);
    expect(lightCorner(0, 3)).toBe(0);
  });

  it("are what is drawn, whatever the size: every point of a corner at the rule's radius from its middle", () => {
    for (const [w, h] of [[10, 5], [3, 0.5], [0.1, 4], [1, 1]]) {
      const r = lightCorner(w, h);
      for (const p of points(w, h)) expect(fromMiddle(p, w, h, r)).toBeCloseTo(r, 6);
      // (and it reaches all four sides)
      const xs = points(w, h).map((p) => p[0]);
      expect(Math.max(...xs)).toBeCloseTo(w / 2, 6);
      expect(Math.min(...xs)).toBeCloseTo(-w / 2, 6);
    }
  });

  it("are square where they are to be round by nothing: over what is square itself", () => {
    for (const [x, y] of points(10, 5, 0)) expect([Math.abs(x), Math.abs(y)]).toEqual([5, 2.5]);
  });

  it("touch no letter: the corner of their lines lies inside it at every size of type", () => {
    for (let em = 0.05; em < 6; em *= 1.1) {
      // (one line, 1.2 ems high, with the room words are lit in round it: Captions2D `MARGIN`)
      const r = lightCorner(2 * em + 0.6 * em, 1.2 * em + 0.6 * em);
      const in_ = Math.max(0, r - 0.3 * em);
      expect(Math.hypot(in_, in_)).toBeLessThanOrEqual(r);
    }
  });

  it("are none to a press: it is taken as the square it was", () => {
    const mesh = new THREE.Mesh(ROUND, new THREE.MeshBasicMaterial());
    mesh.scale.set(10, 5, 1);
    mesh.updateMatrixWorld();
    const hits = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1)).intersectObject(mesh).length > 0;
    expect([hits(4.99, 2.49), hits(5.01, 0)]).toEqual([true, false]);
  });

  it("are drawn together with what else is put into a material", () => {
    const plain = new THREE.MeshBasicMaterial();
    const cut = roundLight(cutOut(new THREE.MeshBasicMaterial(), new THREE.Color("#c7ddfb")));
    const shader = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>", fragmentShader: "#include <common>\n#include <premultiplied_alpha_fragment>" };
    cut.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain("roundedAt( transformed.xy, modelMatrix )");
    expect(shader.fragmentShader).toContain("uniform float cut;");
    expect(Object.keys(shader.uniforms).sort()).toEqual(["cut", "own", "roundMost"]);
    expect(cut.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
  });

  it("are known by nothing that writes a file, a copy or a slide: what leaves the page holds no selection", () => {
    const all = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.includes(".test.") ? [join(dir, e.name)] : []));
    const root = join(HERE, "..");
    const knows = [...all(root), ...all(join(root, "../../../lib"))].filter((f) => /\/(roundLight|RoundMaterial|selectionShade)"/.test(readFileSync(f, "utf8"))).map((f) => f.slice(root.length + 1).replace(/\\/g, "/").split("/")[0]);
    expect([...new Set(knows)].sort()).toEqual(["components", "pageGl"]);
  });
});
