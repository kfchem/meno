/** A visitor's hands on the elements of a site's page, for the checks of them (./filesHere.ts, ./talkHere.ts, ./columnHere.ts, ./heardHere.ts): the pointer and the keys as the browser itself gets them, and what is waited for before each. */
import { WORKSPACE_ELEMENT as NAME } from "../../src/web/workspace/element";
import type { Page } from "../figure/still/browser";
import { rest } from "./pace";
import { came, until } from "./served";

export const CTRL = 2;
/** The key a text's own commands go by, which are the system's: Cmd on a Mac. */
export const OF_TEXT = process.platform === "darwin" ? 4 : CTRL;
export const SHIFT = 8;

export type At = { x: number; y: number };

const CODES: Record<string, number> = { Escape: 27, Enter: 13, ArrowRight: 39, ArrowLeft: 37, Delete: 46, Backspace: 8, Tab: 9 };

type Done = readonly [type: string, at: At, more?: object];
/**
 * What the pointer does, sent as one: its type, its place and what else it has, each. On a slow machine a second command can come long after
 * the first, and a button that goes down with the one and up, or on, with the other has been held meanwhile: another thing than a press or a
 * drag.
 */
export const asOne = (page: Page, done: readonly Done[]) => Promise.all(done.map(([type, { x, y }, more]) => page.send("Input.dispatchMouseEvent", { type, x, y, button: "none", ...more })));
/** A button pressed and let go at `at`, `clicks` times. */
export const clicked = (page: Page, at: At, more: { button?: string; modifiers?: number } = {}, clicks = 1) =>
  asOne(page, Array.from({ length: clicks }, (_, i) => ["mousePressed", "mouseReleased"].map((type): Done => [type, at, { button: "left", clickCount: i + 1, ...more }])).flat());
/** The button pressed at `from` and dragged on at once, by way of `on`; it is still down. */
export const draggedOn = (page: Page, from: At, on: readonly At[], more: object = {}) =>
  asOne(page, [["mousePressed", from, { button: "left", buttons: 1, clickCount: 1, ...more }], ...on.map((at): Done => ["mouseMoved", at, { button: "left", buttons: 1, ...more }])]);

export function handsOn(page: Page) {
  const has = (id: string, code: string) => page.evaluate<boolean>(`((el, root) => ${code})(document.getElementById("${id}"), document.getElementById("${id}").shadowRoot)`);
  const mouse = (type: string, at: At, more: object = {}) => page.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "none", ...more });
  const press = async (at: At, button = "left", clicks = 1) => {
    await mouse("mouseMoved", at);
    await clicked(page, at, { button }, clicks);
  };
  /** `command`: what the browser itself does for the key in a field, which it does by its window's menu. */
  const key = async (name: string, modifiers = 0, command?: string) => {
    const code = { key: name, modifiers, windowsVirtualKeyCode: CODES[name] ?? name.toUpperCase().charCodeAt(0) };
    await Promise.all(["rawKeyDown", "keyUp"].map((type) => page.send("Input.dispatchKeyEvent", { type, ...code, ...(command && type === "rawKeyDown" ? { commands: [command] } : {}) })));
  };
  /** `text` typed where the keys are, letter by letter. */
  const type = async (text: string) => {
    for (const letter of text) for (const kind of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type: kind, key: letter, ...(kind === "keyDown" ? { text: letter } : {}) });
  };
  const corner = (id: string) => page.evaluate<At>(`(({ x, y }) => ({ x: x + 8, y: y + 8 }))(document.getElementById("${id}").getBoundingClientRect())`);
  /** Pressed on nothing: it has the keys. */
  const enter = async (id: string) => {
    await press(await corner(id));
    await until(`the keys in "${id}"`, () => has(id, `!!root.activeElement && !!root.querySelector(".page.shown:not([inert])")`));
  };
  /** The words on its page, and its mark's. */
  const said = (id: string) => page.evaluate<string>(`[...document.getElementById("${id}").shadowRoot.querySelectorAll(".page, .mark:not([hidden])")].map((e) => e.textContent).join(" | ").replace(/\\s+/g, " ").slice(0, 600)`);
  /** Where what `code` finds in its root - `root` - has its middle, once it is there and at rest; `what` names it. */
  const placed = async (id: string, what: string, code: string): Promise<At> => {
    const found = `((root) => ${code})(document.getElementById("${id}").shadowRoot)`;
    if (!(await came(() => page.evaluate<boolean>(`!!${found}`), 10_000))) throw new Error(`${what} is not there in "${id}": ${await said(id)}`);
    // (a menu in a small element is gone through by its own scroll)
    await page.evaluate(`${found}.scrollIntoView({ block: "nearest" })`);
    // (pressed where it has come to rest - two frames drawn between looks, however slow the machine draws them - and is what is there)
    const at = () => page.evaluate<At | null>(`new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(() => go(((b) => { if (!b) return null; const { x, y, width, height } = b.getBoundingClientRect(); const at = { x: x + width / 2, y: y + height / 2 }; return b.contains(b.getRootNode().elementFromPoint(at.x, at.y)) ? at : null; })(${found})))))`);
    let last = await at();
    await until(`${what} at rest`, async () => {
      await rest(150);
      const [before, now] = [last, await at()];
      last = now;
      return !!now && before?.x === now.x && before.y === now.y;
    });
    return last!;
  };
  /** The same pressed. */
  const pressOn = async (id: string, what: string, code: string, button = "left", clicks = 1) => {
    const found = `((root) => ${code})(document.getElementById("${id}").shadowRoot)`;
    // (what is no button hears the press begin alone, as it may give the pointer to what it lies in; and with it what is laid over it as the pointer comes)
    const heard = button === "right" ? `b, "contextmenu"` : `...(b.matches("button, [role=menuitem]") ? [b, "click"] : [b.parentNode, "pointerdown"])`;
    for (let tries = 1; ; tries++) {
      const last = await placed(id, what, code);
      // (what goes away as it is pressed hears no more; what stays and heard no whole press was moved from under the pointer between the
      //  look and the press, and is pressed where it then is - one that heard it and does nothing is not pressed again)
      await page.evaluate(`void ((b) => { window.pressedHere = { b, heard: false }; ((on, event) => on.addEventListener(event, () => (window.pressedHere.heard = true), { capture: true, once: true }))(${heard}); })(${found})`);
      await press(last, button, clicks);
      // (an icon that is put down from under the pointer goes away without a click of its own, a moment after the press)
      if (await came(() => page.evaluate<boolean>("window.pressedHere.heard || !window.pressedHere.b.isConnected"), 1000)) return;
      if (tries === 3) throw new Error(`${what} in "${id}" was pressed three times and heard none`);
    }
  };
  /** What says `words` on its page or over it - `within` a part of that -, pressed. */
  const pressed = (id: string, words: string, within = "") => pressOn(id, `"${words}"`, `[...root.querySelectorAll("${within} :is(button, [role=menuitem])")].filter((b) => b.textContent.trim() === "${words}").at(-1)`);
  /** Elements put into the page, by id, each with its attributes, of the size and look `css` says. */
  const put = (them: Record<string, Record<string, string>>, css = "width: 340px; height: 240px", room = "width: 720px") =>
    page.evaluate(`(async () => {
      document.activeElement.blur();
      const more = document.getElementById("more");
      more.replaceChildren();
      more.style.cssText = "display: flex; flex-wrap: wrap; ${room}";
      scrollTo(0, 0);
      for (const [id, given] of Object.entries(${JSON.stringify(them)})) {
        const el = Object.assign(document.createElement("${NAME}"), { id });
        for (const [name, value] of Object.entries(given)) el.setAttribute(name, value);
        el.style.cssText = "display: block; margin: 4px; box-sizing: border-box; ${css}";
        more.append(el);
        await el.ready;
      }
    })()`);
  /** Downloads caught as they are made: a browser without a window has nowhere to put them. */
  const catchFiles = () =>
    page.evaluate(`(() => {
      if (window.wrote) return;
      window.wrote = [];
      delete window.showSaveFilePicker;
      window.showSaveFilePicker = undefined;
      const { createObjectURL } = URL;
      const made = new Map();
      URL.createObjectURL = (blob) => { const url = createObjectURL.call(URL, blob); made.set(url, blob); return url; };
      const { click } = HTMLAnchorElement.prototype;
      HTMLAnchorElement.prototype.click = function () { return this.download ? void window.wrote.push({ name: this.download, by: "download", blob: made.get(this.href) }) : click.call(this); };
    })()`);
  /** The files written since this was last asked, by their names, and by which way. */
  const written = () => page.evaluate<{ name: string; by: string; bytes: string }[]>(`Promise.all(window.wrote.splice(0).map(async ({ name, by, blob }) => ({ name, by, bytes: btoa([...new Uint8Array(await blob.arrayBuffer())].map((b) => String.fromCharCode(b)).join("")) })))`);
  /** What its save key writes, read by `read`. */
  const saved = async (id: string, read: (bytes: Uint8Array) => Record<string, unknown>, modifiers = CTRL) => {
    await key(modifiers & SHIFT ? "S" : "s", modifiers);
    if (!(await came(() => page.evaluate<boolean>("window.wrote.length > 0"), 10_000))) throw new Error(`"${id}" was not saved: ${await said(id)}`);
    const [one] = await written();
    return { ...one, holds: read(Buffer.from(one.bytes, "base64")) };
  };
  return { has, mouse, press, key, type, corner, enter, said, placed, pressOn, pressed, put, catchFiles, written, saved };
}

/** Where the two differ, for what is said of a check that does not hold. */
export const differs = (a: Record<string, unknown>, b: Record<string, unknown>) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).join(", ") || "nothing";
