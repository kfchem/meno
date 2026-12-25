/** The page drawn as a mix of its states (docs/PRESENTING.md, *Steps*; ./pageMix), on a renderer that only tells what is asked of it. */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { PageMix } from "./pageMix";
import type { Mix } from "./talkMotion";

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
    render: (scene: THREE.Scene) => {
      if (scene === page) return void said.push(`page without ${away || "nothing"}`);
      const { page: pages, share } = ((scene.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
      const shares = (share.value as number[]).filter((v) => v > 0);
      said.push(`mix ${shares.map((v) => +v.toFixed(3)).join(" ")}`);
      expect(new Set((pages.value as THREE.Texture[]).slice(0, shares.length)).size).toBe(shares.length);
      expect((pages.value as (THREE.Texture | null)[]).every(Boolean)).toBe(true);
    },
    copyFramebufferToTexture: (t: THREE.Texture) => {
      textures.add(t);
      said.push("taken");
    },
  };
  const mix = new PageMix(gl as never);
  const draw = (parts: Mix, still = true) => {
    said.length = 0;
    mix.draw(parts, page, camera, (a) => void (away = a.join()), still);
    return [...said];
  };
  return { mix, draw, textures, resize: (w: number, h: number) => void (size = [w, h]) };
}
const part = (share: number, ...away: string[]) => ({ share, away });

describe("the page as a mix of its states", () => {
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
