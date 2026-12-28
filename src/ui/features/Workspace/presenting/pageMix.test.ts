/** The page drawn as a mix of its states (docs/PRESENTING.md, *Steps*; ./pageMix), on a renderer that only tells what is asked of it. */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { PageMix } from "./pageMix";
import { atLevel, renderPage } from "../pageGl/levels";
import type { Black } from "./stage";
import type { Kept, Mix, Part } from "./talkMotion";

function page() {
  const said: string[] = [];
  let away = "";
  let size = [100, 50];
  const textures = new Set<THREE.Texture>();
  const page = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const gl = {
    compile: () => undefined,
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(size[0], size[1]),
    render: (scene: THREE.Scene, by: THREE.OrthographicCamera) => {
      if (scene === page) return void said.push(`page without ${away || "nothing"}${by === camera ? "" : ` from ${by.position.x} ${by.position.y} at ${by.zoom}`}`);
      const { page: pages, share, frame, dark } = ((scene.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
      const shares = (share.value as number[]).filter((v) => v > 0);
      const black = shares.map((_, i) => dark.value[i] && `${dark.value[i]} outside ${frame.value[i].toArray().map((v: number) => +v.toFixed(6)).join(" ")}`);
      said.push(`mix ${shares.map((v) => +v.toFixed(3)).join(" ")}${black.some(Boolean) ? `, black ${black.join(", ")}` : ""}`);
      expect(new Set((pages.value as THREE.Texture[]).slice(0, shares.length)).size).toBe(shares.length);
      expect((pages.value as (THREE.Texture | null)[]).every(Boolean)).toBe(true);
    },
    copyFramebufferToTexture: (t: THREE.Texture) => {
      textures.add(t);
      said.push("taken");
    },
  };
  const mix = new PageMix(gl as never);
  const draw = (parts: Mix, still = true, black: Black | null = null) => {
    said.length = 0;
    mix.draw(parts, page, camera, ({ away: a }: Part) => void (away = a.join()), still, black);
    return [...said];
  };
  const keep = (as: Kept, parts: Mix, black: Black | null = null) => {
    said.length = 0;
    mix.keep(as, () => mix.draw(parts, page, camera, ({ away: a }: Part) => void (away = a.join()), false), black);
    return [...said];
  };
  return { mix, draw, keep, textures, resize: (w: number, h: number) => void (size = [w, h]) };
}
const part = (share: number, ...away: string[]) => ({ share, away });

/** What of a page with a box on level 1 and a bond on 0 a talk's page is drawn of, one pass after another. */
function levelled(parts: Mix, still: boolean) {
  const scene = new THREE.Scene();
  const thing = (name: string, level: number) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    mesh.name = name;
    mesh.userData = atLevel(level);
    return mesh;
  };
  scene.add(thing("box", 1), thing("bond", 0));
  const said: string[] = [];
  const gl = {
    compile: () => undefined,
    clear: () => undefined,
    shadowMap: {},
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(100, 50),
    render: (s: THREE.Scene) => void said.push(s === scene ? s.children.filter((o) => o.layers.mask).map((o) => o.name).join() : "mix"),
    copyFramebufferToTexture: () => void said.push("taken"),
  } as unknown as THREE.WebGLRenderer;
  const mix = new PageMix(gl, (s, camera) => renderPage(gl, s, camera, true));
  mix.draw(parts, scene, new THREE.OrthographicCamera(), () => undefined, still);
  return said;
}

describe("the page as a mix of its states", () => {
  it("is drawn a level at a time, whole or as a picture to be mixed: a thing brought to the front over the rest in a talk too", () => {
    expect(levelled([part(1, "plus:1")], false)).toEqual(["bond", "box"]);
    expect(levelled([part(0.75, "plus:1"), part(0.25)], true)).toEqual(["bond", "box", "taken", "bond", "box", "taken", "mix"]);
  });

  it("is drawn once as it is, where it is one of them alone", () => {
    const { draw } = page();
    expect(draw([part(1, "plus:1")], false)).toEqual(["page without plus:1"]);
  });

  it("is each of them drawn and taken once, and added up by their shares while nothing else of it changes", () => {
    const { draw, textures } = page();
    expect(draw([part(0.75, "plus:1"), part(0.25)])).toEqual(["page without plus:1", "taken", "page without nothing", "taken", "mix 0.75 0.25"]);
    expect(draw([part(0.5, "plus:1"), part(0.5)])).toEqual(["mix 0.5 0.5"]);
    // (another state comes in, one of the two has gone: its picture's place taken)
    expect(draw([part(0.9), part(0.1, "plus:2")])).toEqual(["page without plus:2", "taken", "mix 0.9 0.1"]);
    expect(textures.size).toBe(2);
  });

  it("is drawn anew in each of them where the page has changed, or the window is another size", () => {
    const { draw, resize, textures } = page();
    const both: Mix = [part(0.5, "plus:1"), part(0.5)];
    draw(both);
    expect(draw(both, false).filter((s) => s.startsWith("page"))).toHaveLength(2);
    expect(textures.size).toBe(2);
    resize(200, 80);
    expect(draw(both).filter((s) => s.startsWith("page"))).toHaveLength(2);
    // (in pictures of that size)
    expect(textures.size).toBe(4);
    expect([...textures].slice(-1)[0].image).toMatchObject({ width: 200, height: 80 });
  });

  it("is, as a slide comes by a fade, the page there over a picture kept of what was seen before, each black about its own slide", () => {
    const { draw, keep, textures } = page();
    const [first, second]: Kept[] = [{ kept: "page" }, { kept: "page" }];
    // (100 x 50 pixels: a slide with black at its sides, and one with black over and under it)
    const at = (left: number, top: number, width: number, height: number): Black => ({ frame: { left, top, width, height }, width: 100, height: 50, dark: 1 });
    expect(keep(first, [part(1, "plus:1")], at(25, 0, 50, 50))).toEqual(["page without plus:1", "taken"]);
    const mixed = (share: number, of = first): Mix => [{ away: [], share: 1 - share, kept: of }, part(share)];
    expect(draw(mixed(0.25), true, at(0, 10, 100, 30))).toEqual(["page without nothing", "taken", "mix 0.75 0.25, black 1 outside 0.25 0 0.75 1, 1 outside 0 0.2 1 0.8"]);
    // (the page there drawn anew as it changes; the picture kept as it was)
    expect(draw(mixed(0.5), false, at(0, 10, 100, 30))).toEqual(["page without nothing", "taken", "mix 0.5 0.5, black 1 outside 0.25 0 0.75 1, 1 outside 0 0.2 1 0.8"]);
    // (kept in the middle of it, as it is drawn: the black already in it)
    expect(keep(second, mixed(0.5)).slice(-2)).toEqual(["mix 0.5 0.5, black 1 outside 0.25 0 0.75 1, 0", "taken"]);
    expect(draw(mixed(0.5, second)).slice(-1)).toEqual(["mix 0.5 0.5"]);
    // (its last: the page alone, still black about its slide - then as ever)
    expect(draw([part(1)], false, at(0, 10, 100, 30))).toEqual(["page without nothing", "taken", "mix 1, black 1 outside 0 0.2 1 0.8"]);
    expect(draw([part(1)], false)).toEqual(["page without nothing"]);
    expect(textures.size).toBeLessThanOrEqual(3);
  });

  it("is, with something on its way in it, drawn anew at each frame while the rest is kept; and as it was seen from elsewhere, from there, black about the slide seen then", () => {
    const { draw } = page();
    const at = (left: number, width: number): Black => ({ frame: { left, top: 0, width, height: 50 }, width: 100, height: 50, dark: 1 });
    const turned = (at: number) => [{ a: "plus:1", b: "plus:2", way: "mixed" as const, at, side: 0 as const }];
    expect(draw([{ ...part(1, "plus:2"), turned: turned(0.1) }])).toEqual(["page without plus:2"]);
    const mixed = (u: number, held = { x: 7, y: 8, zoom: 3, black: at(25, 50) }): Mix => [{ ...part(1 - u, "plus:2"), held, turned: turned(u) }, part(u, "plus:1")];
    const held = { x: 7, y: 8, zoom: 3, black: at(25, 50) };
    expect(draw(mixed(0.25, held), true, at(0, 100))).toEqual(["page without plus:2 from 7 8 at 3", "taken", "page without plus:1", "taken", "mix 0.75 0.25, black 1 outside 0.25 0 0.75 1, 1 outside 0 0 1 1"]);
    expect(draw(mixed(0.5, held), true, at(0, 100)).slice(0, -1)).toEqual(["page without plus:2 from 7 8 at 3", "taken"]);
  });

  it("leaves out a picture kept that it no longer has", () => {
    const { draw } = page();
    expect(draw([{ away: [], share: 0.9, kept: { kept: "page" } }, part(0.1)])).toEqual(["page without nothing", "taken", "mix 1"]);
  });

  it("is, of more states than eight, the eight with the most of it, adding up to a whole", () => {
    const { draw } = page();
    const many = draw(Array.from({ length: 10 }, (_, i) => part((i + 1) / 55, `plus:${i}`)));
    expect(many.filter((s) => s === "taken")).toHaveLength(8);
    const shares = many[many.length - 1].slice(4).split(" ").map(Number);
    expect(shares).toHaveLength(8);
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
    expect(many).not.toContain("page without plus:0");
  });
});
