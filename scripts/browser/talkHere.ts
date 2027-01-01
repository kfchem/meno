/**
 * What is held of a talk given in an element (docs/ARCHITECTURE.md, *A talk in any page*): it takes the screen for the element alone, whatever
 * screens there are, and opens nothing of the site's; it is over with Escape and with the browser's own way out of full screen, and the page is
 * then as it was; and where the browser gives no full screen, it is given in the element's own box, and is over once the keys are gone elsewhere.
 */
import type { Page } from "../figure/still/browser";
import { CTRL, differs, handsOn, SHIFT } from "./hands";
import { nothingFor, rest } from "./pace";
import { came, once, until } from "./served";

export async function talkHere(page: Page, read: (bytes: Uint8Array) => Record<string, unknown>, asked: readonly string[], held: (what: string, holds: boolean) => void): Promise<void> {
  const { has, press, key, corner, enter, pressOn, put, catchFiles, saved } = handsOn(page);
  const given = read(await page.evaluate<string>(`fetch("/files/whole.meno").then((r) => r.arrayBuffer()).then((b) => btoa([...new Uint8Array(b)].map((x) => String.fromCharCode(x)).join("")))`).then((b) => Buffer.from(b, "base64")));
  await catchFiles();
  // (as with a second screen beside this one)
  await page.evaluate(`(() => { window.opened = []; window.open = (...of) => (window.opened.push(of.join(" ")), null); Object.defineProperty(screen, "isExtended", { value: true, configurable: true }); })()`);
  await put({ talk: { src: "/files/whole.meno" }, other: { src: "/files/whole.meno", edit: "on" } }, "width: 340px; height: 240px; border: 6px solid rgb(0, 0, 200); border-radius: 40px", "width: 720px; padding: 900px 0 60px");
  // (as far down the site's page as it goes, which is the shorter without the element)
  await page.evaluate(`(() => { document.body.style.height = "auto"; scrollTo(0, document.documentElement.scrollHeight); })()`);
  for (const id of ["talk", "other"]) await until(`"${id}" to be shown`, () => has(id, `!!root.querySelector(".page.shown")`));
  const talking = (id: string) => has(id, `!!root.querySelector("[data-presenting]")`);
  const slide = (id: string, n: string) => came(() => has(id, `[...root.querySelectorAll("[aria-live=polite]")].some((e) => e.textContent === "${n}")`), 5000);
  type Lies = { x: number; y: number; width: number; height: number; scrolled: number; canvas: number };
  const lies = (id: string) =>
    page.evaluate<Lies>(`((el) => { const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, width, height, scrolled: scrollY, canvas: Math.round(el.shadowRoot.querySelector("canvas").getBoundingClientRect().width) }; })(document.getElementById("${id}"))`);
  const screen = await page.evaluate<{ width: number; height: number }>("({ width: innerWidth, height: innerHeight })");
  const full = (id: string) => page.evaluate<boolean>(`document.fullscreenElement === document.getElementById("${id}")`);
  const over = async (id: string) => (await came(async () => !(await talking(id)) && !(await full(id)), 5000)) && (await rest(900), true);
  const asItWas = (a: Lies, b: Lies) => JSON.stringify(a) === JSON.stringify(b);

  for (const id of ["talk", "other"]) {
    await enter(id);
    await rest(300);
    const before = await lies(id);
    await key("Enter", CTRL | SHIFT);
    await until(`the talk in "${id}" on the whole screen`, async () => (await talking(id)) && (await full(id)));
    const at = await once(() => lies(id), (at) => at.width === screen.width && at.height === screen.height && at.canvas === at.width);
    held(
      `"${id}": a talk has the screen for the element alone, to its edges, its author's border and corners gone (${JSON.stringify(at)} of ${JSON.stringify(screen)})`,
      at.width === (await page.evaluate<number>("innerWidth")) && at.height === (await page.evaluate<number>("innerHeight")) && at.canvas === at.width && (await has(id, `getComputedStyle(el).borderTopWidth === "0px" && getComputedStyle(root.querySelector(".page > *")).borderTopLeftRadius === "0px"`)),
    );
    held(`"${id}": no second window, and nothing asked of the site's root`, (await page.evaluate<boolean>("window.opened.length === 0")) && !asked.some((path) => path.includes("presenter")));
    const first = await slide(id, "1 / 2");
    await key("ArrowRight");
    held(`"${id}": it goes from its first slide to the next by its keys`, first && (await slide(id, "2 / 2")));
    if (id === "talk") await key("Escape");
    // (the browser's own way out: an Escape no page hears)
    else await page.evaluate("document.exitFullscreen()");
    held(`"${id}": it is over by ${id === "talk" ? "Escape" : "the browser's own way out of full screen"}`, await over(id));
    const after = await once(() => lies(id), (after) => asItWas(before, after));
    held(`"${id}": the site's page is as it was, and as far down (${JSON.stringify(before)}, then ${JSON.stringify(after)})`, asItWas(before, after));
    held(`"${id}": it has the keys still, and its author's border`, await has(id, `!!root.activeElement && getComputedStyle(el).borderTopWidth === "6px"`));
  }
  const kept = await saved("other", read);
  held(`what was given is as it was (differs: ${differs(given, kept.holds)})`, JSON.stringify(kept.holds) === JSON.stringify(given));

  // ---- where the browser gives no full screen
  await page.evaluate(`(() => { Element.prototype.requestFullscreen = () => Promise.reject(new TypeError("refused")); })()`);
  await enter("talk");
  await rest(300);
  const box = await lies("talk");
  await key("Enter", CTRL | SHIFT);
  await until("the talk in the element's box", () => talking("talk"));
  // (its box stays the one it was)
  await nothingFor(1500);
  held("refused the screen, the talk is given in the element's own box", (await slide("talk", "1 / 2")) && asItWas(box, await lies("talk")) && !(await page.evaluate<boolean>("!!document.fullscreenElement")));
  await key("ArrowRight");
  held("and goes on there", await slide("talk", "2 / 2"));
  await key("Escape");
  held("and is over by Escape", (await over("talk")) && (await has("talk", "!!root.activeElement")));
  await key("Enter", CTRL | SHIFT);
  await until("the talk in the element's box again", () => talking("talk"));
  await rest(500);
  const beside = await corner("talk");
  await press({ x: beside.x + 100, y: beside.y - 60 });
  held("and by a press elsewhere on the site's page, which a visitor with no keys has", await over("talk"));

  // ---- begun from its menu, and the element taken away meanwhile
  await enter("other");
  // (clear of its round corner, and of the column its text is in)
  const nothing = await corner("other");
  await press({ x: nothing.x + 24, y: nothing.y + 50 }, "right");
  await pressOn("other", "Present", `[...root.querySelectorAll("button, [role=menuitem]")].find((b) => /^Present(?! from)/.test(b.textContent.trim()))`);
  await until("the talk begun from the menu", () => talking("other"));
  await page.evaluate(`document.getElementById("other").remove()`);
  await rest(500);
  await enter("talk");
  held("an element taken away takes its talk with it, and the next one is looked at as before", !(await talking("talk")) && (await has("talk", `!!root.querySelector(".page.shown:not([inert])")`)));
  await page.evaluate(`(() => { delete screen.isExtended; document.body.style.height = ""; })()`);
}
