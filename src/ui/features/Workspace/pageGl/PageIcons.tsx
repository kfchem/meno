import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRunningMotion } from "./useRunningMotion";
import * as THREE from "three";
import { colourHex } from "../../../theme/colors";
import { atlasVersion, CELL, cellOf, lettersAt, pageIconDrawing, pageIconNames, pageLetters, type PageIcon } from "./icons";
import { FAMILY } from "./texts";
import { PAGE_GL_ORDER } from "./PageShapes";
import { pagePx } from "./units";

/** What an icon is drawn in, in the atlas: white on clear - a mask, each icon tinted as it is drawn. As "#ffffff": the app's WebKit draws an SVG's stroke of CSS's newer "rgb(r g b)" as none. */
const MASK = colourHex(255, 255, 255);

type Atlas = { texture: THREE.Texture; at: Map<string, { u0: number; v0: number; u1: number; v1: number }> };

let made: { version: number; atlas: Promise<Atlas> } | null = null;

/** The atlas of every icon (`icons`), drawn once - again only as icons are added - white on clear, each as the page's HTML draws it. */
function atlas(): Promise<Atlas> {
  if (made && made.version === atlasVersion) return made.atlas;
  const version = atlasVersion;
  const promise = (async () => {
    const names = pageIconNames();
    const side = cellOf(0, names.length).side;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side * CELL;
    const ctx = canvas.getContext("2d")!;
    // (each icon's SVG as React would draw it, written out rather than drawn: nothing of the page's React touched -
    //  the writer fetched only now, a part of the app of its own)
    const { renderToStaticMarkup } = await import("react-dom/server");
    const here = new Map<string, { u0: number; v0: number; u1: number; v1: number }>();
    for (const [i, name] of names.entries()) {
      // (letters: drawn by the canvas in the app's own face, once it is loaded)
      const letters = pageLetters(name);
      if (letters) {
        const c = cellOf(i, names.length);
        const at = lettersAt(letters, CELL, FAMILY);
        await document.fonts?.load(at.font, letters.text).catch(() => undefined);
        ctx.save();
        ctx.font = at.font;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = MASK;
        if ("letterSpacing" in ctx) (ctx as { letterSpacing: string }).letterSpacing = `${at.spacingPx}px`;
        ctx.fillText(letters.text, Math.round(c.u0 * canvas.width) + at.x, Math.round((1 - c.v1) * canvas.height) + at.y);
        ctx.restore();
        here.set(name, c);
        continue;
      }
      const draw = pageIconDrawing(name);
      if (!draw) continue;
      const svg = renderToStaticMarkup(draw(CELL)).replace(/currentColor/g, MASK);
      // (an image of it needs the SVG namespace said - Heroicons say it, the icons drawn here do not)
      const xml = /^<svg[^>]*\sxmlns=/.test(svg) ? svg : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
      const img = new Image(CELL, CELL);
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      // (decoded where the browser can; else loaded, as WebKit may refuse to decode an SVG it draws all the same)
      const loaded = await img.decode().then(
        () => true,
        () => (img.complete && img.naturalWidth > 0 ? true : new Promise<boolean>((done) => ((img.onload = () => done(true)), (img.onerror = () => done(false))))),
      );
      if (!loaded) {
        console.warn(`page icon not drawn: ${name}`);
        continue;
      }
      const c = cellOf(i, names.length);
      ctx.drawImage(img, Math.round(c.u0 * canvas.width), Math.round((1 - c.v1) * canvas.height), CELL, CELL);
      here.set(name, c);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return { texture, at: here };
  })();
  made = { version, atlas: promise };
  return promise;
}

// language=GLSL
const VERTEX = /* glsl */ `
attribute vec2 aCentre;
attribute float aSize;
attribute float aTurn;
attribute float aSpin;
uniform float uTime;
attribute vec4 aUv;
attribute vec4 aTint;
varying vec2 vUv;
varying vec4 vTint;
void main() {
  vUv = mix(aUv.xy, aUv.zw, position.xy + 0.5);
  vTint = aTint;
  // (turned clockwise as seen, as CSS turns it: the page's y is up)
  // (and turning on its own, aSpin turns a second: a step's running icon, as CSS's animate-spin turns it)
  float a = aTurn + aSpin * uTime * 6.28318530718;
  float c = cos(a);
  float s = sin(a);
  vec2 p = vec2(c * position.x + s * position.y, -s * position.x + c * position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(aCentre + p * aSize, 0.0, 1.0);
}
`;
// language=GLSL
const FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec4 vTint;
void main() {
  float a = texture2D(uAtlas, vUv).a * vTint.a;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vTint.rgb, a);
  #include <colorspace_fragment>
}
`;

const colour = new THREE.Color();

/**
 * The page's icons (`icons`), drawn by WebGL from one atlas as one
 * instanced mesh, tinted each its own colour, over the page's shapes - none
 * until the atlas is drawn, a frame or two after the first is asked for.
 */
export default function PageIcons({ items, order = PAGE_GL_ORDER + 1 }: { items: readonly PageIcon[]; order?: number }) {
  const invalidate = useThree((s) => s.invalidate);
  const [ready, setReady] = useState<Atlas | null>(null);
  useEffect(() => {
    let live = true;
    atlas().then(
      (a) => {
        if (!live) return;
        setReady(a);
        invalidate();
      },
      // (none drawn: said in the log, never silently)
      (e: unknown) => console.warn(`page icons not drawn: ${e instanceof Error ? e.message : String(e)}`),
    );
    return () => {
      live = false;
    };
  }, [invalidate]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uAtlas: { value: null }, uTime: { value: 0 } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  // (a geometry of its own each time what it draws changes - few as they are - the last let go: one drawn first with none
  //  and given its icons after, its attributes replaced, the app's WebKit drew nothing of, 2026-11-06.
  //  Put on the mesh in the effect itself, as the shapes' are filled, not by state that comes a render after:
  //  an icon then moved in the same frame as its card, not one behind it)
  const mesh = useRef<THREE.Mesh>(null);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    if (!ready) return;
    material.uniforms.uAtlas.value = ready.texture;
    const shown = items
      .map((t, i) => [t, i] as const)
      .filter(([t]) => ready.at.has(t.icon))
      .sort((a, b) => (a[0].z ?? 0) - (b[0].z ?? 0) || a[1] - b[1])
      .map(([t]) => t);
    const n = shown.length;
    const m = mesh.current;
    if (!m) return;
    if (!n) {
      m.visible = false;
      invalidate();
      return;
    }
    const centre = new Float32Array(n * 2);
    const size = new Float32Array(n);
    const turn = new Float32Array(n);
    const spin = new Float32Array(n);
    const uv = new Float32Array(n * 4);
    const tint = new Float32Array(n * 4);
    shown.forEach((t, i) => {
      const c = ready.at.get(t.icon)!;
      centre.set([t.x, t.y], i * 2);
      size[i] = pagePx(t.sizePx);
      turn[i] = t.turn ?? 0;
      spin[i] = t.spin ?? 0;
      uv.set([c.u0, c.v0, c.u1, c.v1], i * 4);
      colour.set(t.color);
      tint.set([colour.r, colour.g, colour.b, t.opacity ?? 1], i * 4);
    });
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute("position", quad.getAttribute("position"));
    g.setAttribute("aCentre", new THREE.InstancedBufferAttribute(centre, 2));
    g.setAttribute("aSize", new THREE.InstancedBufferAttribute(size, 1));
    g.setAttribute("aTurn", new THREE.InstancedBufferAttribute(turn, 1));
    g.setAttribute("aSpin", new THREE.InstancedBufferAttribute(spin, 1));
    g.setAttribute("aUv", new THREE.InstancedBufferAttribute(uv, 4));
    g.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 4));
    g.instanceCount = n;
    m.geometry = g;
    m.visible = true;
    invalidate();
    return () => g.dispose();
  }, [items, ready, material, invalidate]);
  // (one turning on its own: how far it has turned told to the shader at each frame drawn, and a frame asked for, thirty a second,
  //  while any turns and the page is seen - none asked unseen, or where the system asks for less motion: runningTick)
  const spinning = items.some((t) => t.spin);
  const tick = useRunningMotion(spinning);
  useFrame(({ invalidate: again }, dt) => {
    if (!spinning) return;
    tick.step(dt);
    material.uniforms.uTime.value = tick.time();
    tick.ask(again);
  });
  return ready ? <mesh ref={mesh} material={material} renderOrder={order} frustumCulled={false} visible={false} /> : null;
}
