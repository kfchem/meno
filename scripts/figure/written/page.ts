/**
 * Runs in the app's own page on the dev server (compare.mjs imports it
 * there): puts a page of pages.ts on the canvas, sets the camera, and then
 * makes each written form of what is on it with the app's own writers,
 * rasters each onto the screen's own pixels, and measures where it and the
 * page part.
 */
import { seenDrawingSvg, seenDrawingSvgs } from "../../../src/ui/features/Workspace/fileActions";
import { pictureItems, rasterFrame } from "../../../src/ui/features/Workspace/picture";
import { frameContents, paperSvg } from "../../../src/ui/features/Workspace/presenting/printPage";
import { partTaken } from "../../../src/ui/features/Workspace/utils/partTaken";
import { centredAt } from "../../../src/ui/features/Workspace/utils/copyPaste";
import type { EditorStore } from "../../../src/ui/features/Workspace/store";
import type { Drawn } from "../../../src/ui/features/Workspace/store/types";
import { styleOf, STYLE_PRESETS } from "../../../src/lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../src/lib/chem/acs";
import { readKerning } from "../../../src/lib/chem/kerning";
import { readGlyphs, registerCut, registerGlyphs } from "../../../src/lib/chem/labelFonts";
import { embeddableFacesReady } from "../../../src/ui/fonts/embeddableFaces";
import { cutName, cutRead, typefaceRead, useLabelFonts } from "../../../src/ui/fonts/typefaces";
import { gdiToSvg, plusToSvg } from "./emfToSvg";
import { PAGES } from "./pages";


/** How many screen pixels a printed point is made, at most. */
const PX_PER_PT = 8;

/** The store and camera of the canvas, found through React's own tree. */
function canvasParts(): { store: EditorStore; camera: any; canvas: HTMLCanvasElement } {
  const root = document.getElementById("root") as any;
  const top = root[Object.keys(root).find((k) => k.startsWith("__reactContainer"))!];
  let store: EditorStore | null = null;
  let camera: any = null;
  const stack = [top];
  while (stack.length) {
    const f = stack.pop();
    if (!f) continue;
    stack.push(f.child, f.sibling);
    const v = f.memoizedProps?.value;
    if (v?.getState && v.getState().model) store = v;
    let h = f.memoizedState;
    for (let n = 0; h && typeof h === "object" && n < 600; n++, h = h.next) if (h.memoizedState?.current?.isOrthographicCamera) camera = h.memoizedState.current;
  }
  return { store: store!, camera, canvas: document.querySelector("canvas")! };
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The system's typefaces, each with its own bold, italic and bold italic, made ready as the app has them: a browser cannot read them by itself, and the page would draw its default instead. */
export async function useFonts(files: { family: string; bold: boolean; italic: boolean; data: string }[]) {
  const { parse } = await import("opentype.js/dist/opentype.mjs");
  for (const { family, bold, italic, data } of files) {
    const as = bold || italic ? { bold, italic } : null;
    // (looked for and not found first, so that nothing looks again and says so over what is handed in here)
    await (as ? cutRead(family, as) : typefaceRead(family));
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
    const letters = readGlyphs(parse(bytes, { lowMemory: true }), readKerning(bytes));
    if (as) registerCut(family, as, letters);
    else registerGlyphs(family, letters);
    const name = as ? cutName(family, as) : family;
    const url = URL.createObjectURL(new Blob([bytes], { type: "font/ttf" }));
    useLabelFonts.setState((s) => ({ version: s.version + 1, state: { ...s.state, [name]: "ready" }, urls: { ...s.urls, [name]: url } }));
  }
}

export async function load(id: string) {
  const spec = PAGES.find((p) => p.id === id)!;
  const { store } = canvasParts();
  if (spec.style) store.getState().setDocumentStyle({ preset: STYLE_PRESETS.find((p) => p.id === spec.style)!.id, changes: {} });
  const built = await spec.build();
  if (built.atoms.length || Object.keys(built).length > 2) store.getState().pasteModel(centredAt(built as unknown as Drawn, { x: 0, y: 0 }));
  if (spec.circles) store.getState().setAromaticEnabled(true);
  await wait(200);
  await spec.after?.(store);
  await wait(400);
  clear(store);
}

/** Nothing selected, nothing pointed at. */
function clear(store: EditorStore) {
  const none = () => new Set<number>();
  store.setState({
    sel: { atoms: none(), bonds: none() }, sel3d: none(), selCaptions: none(), selArrows: none(), selPluses: none(), selShapes: none(), selInks: none(),
    selCycles: none(), selPushes: none(), selPictures: none(), selSlides: none(), hovered: { atomId: null, bondId: null }, hovered3d: null,
  } as any);
}

/** The whole drawing as Export takes it: all selected, then taken. */
function whole(store: EditorStore): Drawn {
  store.getState().selectAll();
  const part = partTaken(store.getState())!.part;
  clear(store);
  return part;
}

export type View = { left: number; top: number; W: number; H: number; x0: number; y0: number; z: number; ptPx: number };

/** The camera set on the drawing, as large as `PX_PER_PT` or as fits; the screen's own frame in the page's units (y down, as a picture's). */
export async function frame(): Promise<View> {
  const { store, camera, canvas } = canvasParts();
  const style = styleOf(store.getState().docStyle);
  const ptPerUnit = style.bondLengthPt / NOMINAL_BOND_LENGTH;
  const svg = await seenDrawingSvg(whole(store), store.getState(), style, false);
  const [vx, vy, vw, vh] = / viewBox="([^"]+)"/.exec(svg)![1].split(/\s+/).map(Number);
  const rect = canvas.getBoundingClientRect();
  const z = Math.min(PX_PER_PT * ptPerUnit, (rect.width - 80) / vw, (rect.height - 160) / vh);
  camera.position.x = vx + vw / 2;
  camera.position.y = -(vy + vh / 2);
  camera.zoom = z;
  camera.updateProjectionMatrix();
  await wait(100);
  // (the canvas draws on demand: a change of the store, even none, asks it to draw again)
  window.dispatchEvent(new Event("resize"));
  store.setState({ hovered: { atomId: null, bondId: null } } as any);
  await wait(900);
  const W = Math.round(rect.width);
  const H = Math.round(rect.height);
  return { left: rect.left, top: rect.top, W, H, x0: camera.position.x - W / 2 / z, y0: -camera.position.y - H / 2 / z, z: camera.zoom, ptPx: camera.zoom / ptPerUnit };
}

const image = async (url: string) => {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
};
const svgUrl = (svg: string) => URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
const sheet = (v: View) => {
  const c = document.createElement("canvas");
  c.width = v.W;
  c.height = v.H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, v.W, v.H);
  return { c, ctx };
};

/** An SVG in the page's units drawn on the screen's frame. */
async function onScreen(svg: string, v: View) {
  const head = /<svg\b[^>]*>/.exec(svg)![0];
  const seen = head.replace(/ width="[^"]+"/, ` width="${v.W}"`).replace(/ height="[^"]+"/, ` height="${v.H}"`).replace(/ viewBox="[^"]+"/, ` viewBox="${v.x0} ${v.y0} ${v.W / v.z} ${v.H / v.z}"`);
  const { c, ctx } = sheet(v);
  const img = await image(svgUrl(svg.replace(head, seen)));
  // (a face it carries for letters the first lacks is looked at once those are met: drawn blank until then)
  await wait(400);
  ctx.drawImage(img, 0, 0, v.W, v.H);
  return c.toDataURL();
}

/** Every written form of the drawing, each on the screen's frame; the print's SVG and paper for the browser to print. */
export async function written(v: View) {
  const { store } = canvasParts();
  const st = store.getState();
  const style = styleOf(st.docStyle);
  const part = whole(store);
  const out: Record<string, string> = {};
  const notes: string[] = [];
  // (the letters an exported SVG and a print carry, handed in as Export does)
  await embeddableFacesReady();
  const svg = await seenDrawingSvg(part, st, style, true, 600);
  out.svg = await onScreen(svg, v);
  const [vx, vy, vw] = / viewBox="([^"]+)"/.exec(svg)![1].split(/\s+/).map(Number);
  const svgWidth = Number(/ width="([^"]+)"/.exec(svg)![1]);
  const zl = svgWidth / vw;
  const items = await pictureItems(part, st, style, new Set(["png", "emf"] as const), 600);
  for (const item of items) {
    const bytes = (item as { bytes?: Uint8Array }).bytes;
    if (item.flavor === "png" && bytes) {
      const img = await image(URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" })));
      const perUnit = (svgWidth / vw) * (rasterFrame(svg, 600).dpi / 96);
      const { c, ctx } = sheet(v);
      ctx.drawImage(img, (vx - v.x0) * v.z, (vy - v.y0) * v.z, (img.width / perUnit) * v.z, (img.height / perUnit) * v.z);
      out.png = c.toDataURL();
    }
    if (item.flavor === "emf" && bytes) {
      for (const [name, play] of [["emf", plusToSvg], ["gdi", gdiToSvg]] as const) {
        const body = play(bytes);
        const k = v.z / zl;
        const full = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}" height="${v.H}"><g transform="translate(${(vx - v.x0) * v.z} ${(vy - v.y0) * v.z}) scale(${k / 1})">${body}</g></svg>`;
        const { c, ctx } = sheet(v);
        ctx.drawImage(await image(svgUrl(full)), 0, 0);
        out[name] = c.toDataURL();
      }
    }
  }
  for (const f of ["png", "emf"]) if (!out[f]) notes.push(`no ${f} made`);
  // the print frame's document: a frame as large as what the screen shows, round all of it
  const f = { x: v.x0 + v.W / v.z / 2, y: -(v.y0 + v.H / v.z / 2), w: v.W / v.z, h: v.H / v.z };
  const contents = frameContents(st, f, style);
  const drawing = contents.part ? await seenDrawingSvgs(contents.part, st, style, true, 300) : [];
  const ptPerUnit = style.bondLengthPt / NOMINAL_BOND_LENGTH;
  const paper = { width: f.w * ptPerUnit, height: f.h * ptPerUnit };
  const print = paperSvg(f, drawing.map((d) => d.svg)).replace(/ width="[^"]+pt"/, ` width="${paper.width}pt"`).replace(/ height="[^"]+pt"/, ` height="${paper.height}pt"`);
  return { out, notes, print, paper, svg };
}

/** The print's document put in place of the app, to be printed by the browser. */
export async function toPrint(svg: string) {
  document.head.querySelectorAll("link[rel=stylesheet], style").forEach((n) => n.remove());
  document.body.innerHTML = svg;
  document.body.style.cssText = "margin:0;padding:0;background:white";
  document.documentElement.style.cssText = "margin:0;padding:0;background:white";
  (document.body.firstElementChild as SVGElement).style.display = "block";
  await document.fonts.ready;
  await wait(500);
}

// ---- measuring ----

/** For each pixel, how far the nearest ink of `mask` is (pixels; two passes, chamfer 3-4). */
function distance(mask: Uint8Array, W: number, H: number) {
  const d = new Int32Array(W * H).map((_, i) => (mask[i] ? 0 : 1e7));
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 1e7 : d[y * W + x]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) d[y * W + x] = Math.min(d[y * W + x], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) d[y * W + x] = Math.min(d[y * W + x], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
  return d;
}

export type Blob_ = { side: "page only" | "written only" | "colour"; far: number; w: number; h: number; x: number; y: number; area: number };

/** Where the page and a written form part: the blobs, largest first, in points, and a picture of the two laid over each other. */
export async function compare(pageUrl: string, writtenUrl: string, v: View) {
  const read = async (url: string) => {
    const { ctx } = sheet(v);
    ctx.drawImage(await image(url), 0, 0);
    return ctx.getImageData(0, 0, v.W, v.H).data;
  };
  const A = await read(pageUrl);
  const B = await read(writtenUrl);
  const { W, H } = v;
  const N = W * H;
  const ink = (D: Uint8ClampedArray) => {
    const m = new Uint8Array(N);
    for (let i = 0; i < N; i++) m[i] = 255 * 3 - D[4 * i] - D[4 * i + 1] - D[4 * i + 2] > 75 && Math.max(255 - D[4 * i], 255 - D[4 * i + 1], 255 - D[4 * i + 2]) > 45 ? 1 : 0;
    // (the page's own chrome, at the window's edges, is no part of the drawing)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 30 || y < 60 || x > W - 30 || y > H - 40) m[y * W + x] = 0;
    return m;
  };
  const a = ink(A);
  const b = ink(B);
  const da = distance(a, W, H);
  const db = distance(b, W, H);
  // (an edge's anti-aliasing is a pixel or two; a quarter of a point is a difference)
  const tol = Math.max(2, 0.22 * v.ptPx) * 3;
  const colourAt = (D: Uint8ClampedArray, i: number) => [D[4 * i], D[4 * i + 1], D[4 * i + 2]];
  const kind = new Uint8Array(N);
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) {
      const i = y * W + x;
      if (a[i] && db[i] > tol) kind[i] = 1;
      else if (b[i] && da[i] > tol) kind[i] = 2;
      // (colour compared inside the ink only: an edge's shade is its anti-aliasing)
      else if (a[i] && b[i] && a[i - 2] && a[i + 2] && a[i - 2 * W] && a[i + 2 * W]) {
        const p = colourAt(A, i);
        let best = 1e9;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const q = colourAt(B, i + dy * W + dx);
          best = Math.min(best, Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]));
        }
        if (best > 90) kind[i] = 3;
      }
    }
  const seen = new Uint8Array(N);
  const blobs: Blob_[] = [];
  for (let i = 0; i < N; i++) {
    if (!kind[i] || seen[i]) continue;
    const k = kind[i];
    const stack = [i];
    seen[i] = 1;
    let x0 = W, x1 = 0, y0 = H, y1 = 0, far = 0, area = 0;
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % W;
      const y = (j / W) | 0;
      area++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      far = Math.max(far, k === 1 ? db[j] / 3 : k === 2 ? da[j] / 3 : 0);
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const n = j + dy * W + dx;
        if (n >= 0 && n < N && !seen[n] && kind[n] === k) { seen[n] = 1; stack.push(n); }
      }
    }
    if (area < 6) continue;
    blobs.push({ side: k === 1 ? "page only" : k === 2 ? "written only" : "colour", far: +(far / v.ptPx).toFixed(2), w: +((x1 - x0 + 1) / v.ptPx).toFixed(2), h: +((y1 - y0 + 1) / v.ptPx).toFixed(2), x: (x0 + x1) >> 1, y: (y0 + y1) >> 1, area: +(area / v.ptPx ** 2).toFixed(2) });
  }
  blobs.sort((p, q) => q.area - p.area);
  const { c, ctx } = sheet(v);
  const over = ctx.getImageData(0, 0, W, H);
  for (let i = 0; i < N; i++) {
    const rgb = kind[i] === 1 ? [230, 30, 30] : kind[i] === 2 ? [30, 80, 230] : kind[i] === 3 ? [240, 150, 0] : a[i] && b[i] ? [90, 90, 90] : a[i] ? [250, 160, 160] : b[i] ? [160, 180, 250] : [255, 255, 255];
    over.data.set([...rgb, 255], 4 * i);
  }
  ctx.putImageData(over, 0, 0);
  // the part of the screen anything is drawn in, to crop the pictures to
  let cx0 = W, cy0 = H, cx1 = 0, cy1 = 0;
  for (let i = 0; i < N; i++) if (a[i] || b[i]) { const x = i % W; const y = (i / W) | 0; cx0 = Math.min(cx0, x); cx1 = Math.max(cx1, x); cy0 = Math.min(cy0, y); cy1 = Math.max(cy1, y); }
  return { blobs, over: c.toDataURL(), box: cx1 >= cx0 ? [Math.max(0, cx0 - 16), Math.max(0, cy0 - 16), Math.min(W, cx1 + 16), Math.min(H, cy1 + 16)] : [0, 0, W, H] };
}

/** `url` cut to `box`. */
export async function crop(url: string, box: number[]) {
  const [x0, y0, x1, y1] = box;
  const c = document.createElement("canvas");
  c.width = x1 - x0;
  c.height = y1 - y0;
  c.getContext("2d")!.drawImage(await image(url), -x0, -y0);
  return c.toDataURL();
}

export const ids = () => PAGES.map((p) => [p.id, p.name]);
