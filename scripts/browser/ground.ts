/**
 * An element on a transparent ground, in a browser without a window (README.md): the same element on white and on nothing, laid on white, a
 * dark, a middling and a patterned ground. On white the two are alike. On the others nothing is lighter than the ground and the colours the
 * drawing has on white; and while its page comes over its picture, and goes, no pixel leaves what it is before and after.
 *
 *   npm run browser-ground            # the check
 *   npm run browser-ground -- <dir>   # and three pictures of what is seen, written there
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import { builtModules } from "../web/built";
import { errorsHeard, served, until } from "./served";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const SIZE = { width: 360, height: 260 };
const GROUNDS = { white: "#ffffff", dark: "#14213d", middling: "#c26a3d", patterned: "repeating-linear-gradient(45deg, #2a6f6f 0 9px, #e0b050 9px 18px)" };

/** Two bonds that cross, a label with a bond through it, a coloured atom; an arrow with words; a molecule in 3D. */
const CROSSED = "made\n  made\n\n  6  3  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n    3.0000    1.5000    0.0000 O   0  0\n    0.0000    1.5000    0.0000 C   0  0\n    3.0000    0.0000    0.0000 N   0  0\n    0.7500    3.0000    0.0000 Cl  0  0\n    0.7500   -1.5000    0.0000 C   0  0\n  1  2  1  0\n  3  4  1  0\n  5  6  1  0\nM  END\n";
const PEROXIDE = "4\n\nH 0 0.96 0\nO 0 0 0\nO 1.45 0 0\nH 1.45 0 0.96\n";
const KINDS = {
  ring: { inside: "", attributes: 'smiles="c1ccccc1C(=O)NCC(O)Cl" edit="on"' },
  crossed: { inside: CROSSED, attributes: 'edit="on"' },
  molecule: { inside: PEROXIDE, attributes: "" },
};
type Kind = keyof typeof KINDS;

const pageOf = (kind: Kind, ground: string, turning = false) => `<!doctype html><meta charset="utf-8"><title>made up</title><link rel="icon" href="data:,">
<style>body { margin: 0; background: ${ground}; height: 100vh } meno-workspace { position: absolute; left: 40px; top: 40px; width: ${SIZE.width}px; height: ${SIZE.height}px; outline: none !important }</style>
<script type="module" src="/meno/meno-workspace.js"></script>
<meno-workspace zoom="1.6" GROUND ${turning ? 'turning="on"' : ""} ${KINDS[kind].attributes}>${KINDS[kind].inside ? `<script type="text/plain">\n${KINDS[kind].inside}</script>` : ""}</meno-workspace>`;

type Shot = { width: number; data: Uint8ClampedArray };
const CLIP = { x: 40, y: 40, ...SIZE };

async function shot(page: Page): Promise<string> {
  return ((await page.send("Page.captureScreenshot", { format: "png", clip: { ...CLIP, scale: 1 } })) as { data: string }).data;
}

/** What is seen once it stands still: the same three times in a row, 200 ms apart. */
async function still(page: Page): Promise<string> {
  let [last, same] = [await shot(page), 0];
  for (let k = 0; k < 40 && same < 2; k++) {
    await pause(200);
    const now = await shot(page);
    [last, same] = [now, now === last ? same + 1 : 0];
  }
  return last;
}

/** The pixels of a picture taken. */
async function read(page: Page, png: string): Promise<Shot> {
  const { width, text } = await page.evaluate<{ width: number; text: string }>(`(async () => {
    const img = Object.assign(new Image(), { src: "data:image/png;base64,${png}" });
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d");
    c.drawImage(img, 0, 0);
    let text = "";
    const { data } = c.getImageData(0, 0, img.width, img.height);
    for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192));
    return { width: img.width, text: btoa(text) };
  })()`);
  return { width, data: new Uint8ClampedArray(Buffer.from(text, "base64")) };
}

/** The furthest any part of a colour of `a` is from that of `b`, and where. */
function furthest(a: Shot, b: Shot): { by: number; at: string } {
  let [by, k] = [0, 0];
  a.data.forEach((v, i) => { if (Math.abs(v - b.data[i]) > by) [by, k] = [Math.abs(v - b.data[i]), i >> 2]; });
  return { by, at: `${k % a.width},${Math.floor(k / a.width)}` };
}

/** What is drawn, told from one page seen over white and over the dark: how much of each pixel it covers, and its colour there without the ground. */
function drawnOf(white: Shot, dark: Shot, bare: Shot): { much: Float32Array; ink: Float32Array } {
  const n = white.data.length / 4;
  const [much, ink] = [new Float32Array(n), new Float32Array(3 * n)];
  for (let i = 0; i < n; i++) {
    let [seen, of] = [0, 0];
    for (let c = 0; c < 3; c++) [seen, of] = [seen + white.data[4 * i + c] - dark.data[4 * i + c], of + 255 - bare.data[4 * i + c]];
    much[i] = 1 - seen / of;
    for (let c = 0; c < 3; c++) ink[3 * i + c] = much[i] > 0 ? (dark.data[4 * i + c] - (1 - much[i]) * bare.data[4 * i + c]) / much[i] : 0;
  }
  return { much, ink };
}

/** How near, in pixels: half a shade's band. */
const NEAR = 4;

/** The pixels at an edge, partly covered, whose ink is lighter than all that is whole near it (a bond's black end may stand nearer the edge of a shade than any of the shade that is whole) - or, with nothing whole so near, white. */
function fringe({ much, ink }: ReturnType<typeof drawnOf>, width: number, within: (i: number) => boolean): number {
  let n = 0;
  for (let i = 0; i < much.length; i++) {
    if (!within(i)) continue;
    if (much[i] < 0.15 || much[i] > 0.97) continue;
    const near = [0, 0, 0];
    let whole = false;
    for (let y = -NEAR; y <= NEAR; y++) for (let x = -NEAR; x <= NEAR; x++) {
      const j = i + x + y * width;
      if (!(much[j] > 0.97)) continue;
      whole = true;
      for (let c = 0; c < 3; c++) near[c] = Math.max(near[c], ink[3 * j + c]);
    }
    const own = [...ink.subarray(3 * i, 3 * i + 3)];
    if (whole ? own.some((v, c) => v > near[c] + 14) : Math.min(...own) > 235) n++;
  }
  return n;
}

/** Whether a pixel is within what is drawn at rest and its shade: the handles and buttons of what is selected stand outside it, white things of their own. */
function withinDrawn({ much }: ReturnType<typeof drawnOf>, width: number): (i: number) => boolean {
  const box = [1e9, 1e9, -1, -1];
  const places = (i: number) => [i % width, Math.floor(i / width)];
  much.forEach((a, i) => { if (a > 0.5) places(i).forEach((v, k) => ([box[k], box[k + 2]] = [Math.min(box[k], v), Math.max(box[k + 2], v)])); });
  return (i) => places(i).every((v, k) => v >= box[k] - 6 && v <= box[k + 2] + 6);
}

/** The furthest `seen` is from what is drawn laid on `bare`. */
function offGround({ much, ink }: ReturnType<typeof drawnOf>, bare: Shot, seen: Shot): number {
  let most = 0;
  much.forEach((a, i) => { for (let c = 0; c < 3; c++) most = Math.max(most, Math.abs(ink[3 * i + c] * a + (1 - a) * bare.data[4 * i + c] - seen.data[4 * i + c])); });
  return Math.round(most);
}

/** How far `a` is outside what lies between `b` and `c`, at the pixels it is asked `within`. */
function outside(a: Shot, b: Shot, c: Shot, within: (i: number) => boolean = () => true): number {
  let most = 0;
  a.data.forEach((v, i) => { if (within(i >> 2)) most = Math.max(most, Math.min(b.data[i], c.data[i]) - v, v - Math.max(b.data[i], c.data[i])); });
  return most;
}

async function main(): Promise<number> {
  const browser = foundBrowser();
  if (!browser) return console.error(NO_BROWSER), 1;
  const to = process.argv[2];
  const out = mkdtempSync(join(tmpdir(), "meno-ground-"));
  const errors: string[] = [];
  const held = (what: string, is: boolean, said = "") => {
    console.log(`${is ? "ok " : "NOT"} ${what}${said && `: ${said}`}`);
    if (!is) errors.push(`${what}: ${said}`);
  };
  let close = () => {};
  try {
    await builtModules(ROOT, join(out, "meno"));
    writeFileSync(join(out, "index.html"), "<!doctype html>");
    for (const kind of Object.keys(KINDS) as Kind[])
      for (const [name, css] of Object.entries(GROUNDS))
        for (const on of ["white", "transparent"]) writeFileSync(join(out, `${kind}-${name}-${on}.html`), pageOf(kind, css).replace("GROUND", `ground="${on}"`));
    writeFileSync(join(out, "turning.html"), pageOf("molecule", GROUNDS.dark, true).replace("GROUND", 'ground="transparent"'));
    const { server, url } = await served(out);
    close = () => (server.closeAllConnections(), void server.close());
    await withBrowserPage(browser, "about:blank", "true", async (page) => {
      await errorsHeard(page, errors);
      await page.send("Page.enable");
      await page.send("Emulation.setDeviceMetricsOverride", { width: 460, height: 360, deviceScaleFactor: 1, mobile: false });
      await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
      const mouse = (type: string, x: number, y: number, more: object = {}) => page.send("Input.dispatchMouseEvent", { type, x, y, ...more });
      const el = "document.querySelector('meno-workspace')";
      const there = () => page.evaluate<boolean>(`!!${el}.shadowRoot.querySelector('.page.shown')`);
      const open = async (file: string) => {
        await mouse("mouseMoved", 2, 2);
        await page.send("Page.navigate", { url: `${url}${file}.html` });
        await until("the element", () => page.evaluate<boolean>(`document.readyState === "complete" && !!${el}?.ready`));
        await page.evaluate(`${el}.ready.then(() => 1)`);
        await pause(500);
      };
      const reach = async () => {
        await mouse("mouseMoved", 44, 44);
        await until("its page", there);
        await pause(700);
      };
      const all = async () => {
        // (all of it selected, by the key the app has for it)
        await page.evaluate(`${el}.focus()`);
        const mac = await page.evaluate<boolean>("navigator.platform.startsWith('Mac')");
        for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: mac ? 4 : 2 });
        const coming: string[] = [];
        for (let k = 0; k < 25; k++) coming.push(await shot(page));
        return coming;
      };
      const states = async (kind: Kind, name: string, on: string) => {
        await open(`${kind}-${name}-${on}`);
        const picture = await still(page);
        await reach();
        const shown = await still(page);
        const coming = await all();
        return { picture, shown, coming, selected: await still(page) };
      };
      for (const kind of Object.keys(KINDS) as Kind[]) {
        const onPaper = await states(kind, "white", "white");
        const onWhite = await states(kind, "white", "transparent");
        const which = kind === "molecule" ? (["shown", "selected"] as const) : (["picture", "shown", "selected"] as const);
        for (const state of which) {
          const { by, at } = furthest(await read(page, onWhite[state]), await read(page, onPaper[state]));
          held(`${kind}, ${state}: on nothing over white as on white`, by <= 3, `${by} of 255 at most, at ${at}`);
        }
        const drawn = new Map<string, ReturnType<typeof drawnOf>>();
        for (const name of ["dark", "middling", "patterned"] as const) {
          await open(`${kind}-${name}-transparent`);
          await page.evaluate(`${el}.style.opacity = "0"`);
          const bare = await read(page, await shot(page));
          const seen = await states(kind, name, "transparent");
          for (const state of which) {
            const now = await read(page, seen[state]);
            if (name === "dark") {
              const of = drawnOf(await read(page, onWhite[state]), now, bare);
              drawn.set(state, of);
              const within = withinDrawn(drawn.get(which[0])!, now.width);
              const n = fringe(of, now.width, within);
              held(`${kind}, ${state}: no edge lighter than its ink`, n === 0, `${n} pixels`);
              let white = 0;
              of.much.forEach((a, i) => (white += +(within(i) && a > 0.15 && Math.min(...of.ink.subarray(3 * i, 3 * i + 3)) > 250)));
              if (kind === "molecule") console.log(`    (white in it, its hydrogens' light: ${white} pixels)`);
              else held(`${kind}, ${state}: nothing white`, white === 0, `${white} pixels`);
            } else {
              const by = offGround(drawn.get(state)!, bare, now);
              held(`${kind}, ${state}, on the ${name}: the ground everywhere, but for what is drawn`, by <= 4, `${by} of 255 at most`);
            }
          }
          if (name === "dark") {
            const [from, there] = [await read(page, seen.shown), await read(page, seen.selected)];
            let off = 0;
            for (const c of new Set(seen.coming)) off = Math.max(off, outside(await read(page, c), from, there, withinDrawn(drawn.get(which[0])!, from.width)));
            held(`${kind}: its selection comes with no pixel lighter than it is to be`, off <= 3, `${off} of 255, ${new Set(seen.coming).size} frames told apart`);
          }
          if (to && name === "dark") writeFileSync(join(to, `P-G-${kind}.png`), Buffer.from(seen[kind === "ring" ? "selected" : "shown"], "base64"));
        }
        if (kind === "molecule") continue;
        // the page over the picture, and off it: each pixel between what it is before and after
        await open(`${kind}-dark-transparent`);
        const before = await read(page, await shot(page));
        // (held at three moments of the one fading into the other)
        await page.evaluate(`(() => {
          const root = ${el}.shadowRoot;
          const holds = (part) => root.getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = part * a.effect.getComputedTiming().duration; });
          window.holds = holds;
          new MutationObserver(() => root.querySelector(".page.shown") && requestAnimationFrame(() => holds(0.2))).observe(root, { subtree: true, attributes: true, attributeFilter: ["class"] });
        })()`);
        await mouse("mouseMoved", 44, 44);
        await until("its page", there);
        await pause(300);
        const between: string[] = [];
        for (const part of [0.2, 0.5, 0.8]) {
          await page.evaluate(`holds(${part})`);
          await pause(100);
          between.push(await shot(page));
        }
        await page.evaluate(`${el}.shadowRoot.getAnimations({ subtree: true }).forEach((a) => a.finish())`);
        const after = await read(page, await still(page));
        const bare = await (async () => {
          await page.evaluate(`${el}.style.opacity = "0"`);
          const seen = await read(page, await shot(page));
          await page.evaluate(`${el}.style.opacity = ""`);
          return seen;
        })();
        let off = 0;
        for (const b of between) off = Math.max(off, outside(await read(page, b), before, after));
        held(`${kind}: its page comes over its picture with no pixel off either`, off <= 4 && furthest(before, bare).by > 20, `${off} of 255`);
        // the ground changed while the page is there, and back
        await page.evaluate(`${el}.setAttribute("ground", "white")`);
        await pause(700);
        const white = await read(page, await shot(page));
        held(`${kind}: made white while shown`, white.data[0] === 255 && white.data[2] === 255, `${white.data.slice(0, 3)}`);
        await page.evaluate(`${el}.setAttribute("ground", "transparent")`);
        await pause(700);
        const back = furthest(await read(page, await shot(page)), after).by;
        held(`${kind}: and nothing again`, back <= 1, `${back} of 255`);
      }
      await open("turning");
      await reach();
      const turns: string[] = [];
      for (let k = 0; k < 12; k++) turns.push(await shot(page));
      let whitest = 0;
      for (const t of turns) for (const [i, v] of (await read(page, t)).data.entries()) if (i % 4 === 0) whitest = Math.max(whitest, v);
      held("a molecule turning by itself on the dark ground", new Set(turns).size > 1, `${new Set(turns).size} frames told apart, its lightest red ${whitest}`);
    }, browserOptions());
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    close();
    rmSync(out, { recursive: true, force: true });
  }
  if (errors.length) console.error([...new Set(errors)].slice(0, 20).join("\n"));
  console.log(`${errors.length ? "Not passed" : "Passed"}: an element on a transparent ground`);
  return errors.length ? 1 : 0;
}

process.exit(await main());
