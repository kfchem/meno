/**
 * What is held of an element's page as a visitor finds and leaves it (docs/ARCHITECTURE.md, *A structure looked at in any page*): the frame
 * it keeps while another's page is drawn is of the page come to rest, at the element's size whatever that becomes and within its corners; and
 * one press does one thing, though the pointer came with it. The molecule is all grey: a mark, or a light round it, is the only colour there.
 */
import { WORKSPACE_ELEMENT as NAME } from "../../src/web/workspace/element";
import { LONG_PRESSES } from "../../src/ui/features/Workspace/constants";
import type { Page } from "../figure/still/browser";
import { comesToRest, goesOn, inkIn, otherwise, pictureIn, type Box, type Ink } from "./ink";
import { nothingFor, rest } from "./pace";
import { once, until } from "./served";

/** Ethane, in three frames, its middle bond longer in each: its middle is the middle of what is seen, however it is turned. */
export const ETHANE = [1.5, 1.54, 1.58]
  .map((d) => {
    const end = (x: number, way: number) => [0, 120, 240].map((a) => ["H", x + 0.39 * way, 1.02 * Math.cos(((a + (way > 0 ? 60 : 0)) * Math.PI) / 180), 1.02 * Math.sin(((a + (way > 0 ? 60 : 0)) * Math.PI) / 180)]);
    const atoms = [["C", -d / 2, 0, 0], ["C", d / 2, 0, 0], ...end(-d / 2, -1), ...end(d / 2, 1)] as [string, number, number, number][];
    return `8\nC-C ${d}\n${atoms.map(([el, ...at]) => `${el} ${at.map((v) => v.toFixed(4)).join(" ")}`).join("\n")}\n`;
  })
  .join("");

const EDGE = 6;
const ROUND = 40;
const SITE = "rgb(200, 220, 255)";
/** How much of an element's height, from a little below its top, is the molecule's: what is under it is its frames' chip. */
const ABOVE_CHIP = 0.57;
/** From how much of a molecule's ink seen otherwise it has been turned. */
const TURNED = 0.1;
/** Up to how much of it seen otherwise it is the same picture: a light round it that is still going, however pale, is more. */
const SAME = 0.005;
/** How long a pointer that has dragged a molecule is held still before it is let go: longer than one that turns on by itself then (coastFrom), so that it stands as the drag turned it on any machine. */
const HELD_STILL = 250;

export async function asItIsLeft(page: Page, held: (what: string, holds: boolean) => void): Promise<void> {
  const has = (id: string, code: string) => page.evaluate<boolean>(`((el, root) => ${code})(document.getElementById("${id}"), document.getElementById("${id}").shadowRoot)`);
  const mouse = (type: string, at: { x: number; y: number }, more: object = {}) => page.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "none", ...more });
  const away = () => mouse("mouseMoved", { x: 2, y: 2 });
  /** What the element's page has to be seen in: within its edge. */
  const boxOf = (id: string) => page.evaluate<Box>(`(({ x, y, width, height }) => ({ x: x + ${EDGE}, y: y + ${EDGE}, width: width - ${2 * EDGE}, height: height - ${2 * EDGE} }))(document.getElementById("${id}").getBoundingClientRect())`);
  /** The molecule's own part of it: over its frames' chip, off the corners. */
  const partOf = async (id: string): Promise<Box> => {
    const b = await boxOf(id);
    return { x: b.x + 30, y: b.y + 20, width: b.width - 60, height: b.height * ABOVE_CHIP };
  };
  const ofMolecule = async (id: string) => inkIn(page, await partOf(id));
  const picture = (id: string) => async () => pictureIn(page, await partOf(id));
  const middle = async (id: string, dy = 0) => {
    const b = await boxOf(id);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 + dy };
  };
  /** The pointer on nothing of its page. */
  const aside = async (id: string) => {
    const b = await boxOf(id);
    await mouse("mouseMoved", { x: b.x + 60, y: b.y + 8 });
  };
  const reach = async (id: string) => {
    await aside(id);
    await until(`the page of "${id}"`, () => has(id, `!!root.querySelector(".page.shown:not([inert])")`));
    await rest(500);
  };

  await away();
  await page.evaluate(`(async () => {
    document.activeElement.blur();
    const more = document.getElementById("more");
    more.replaceChildren();
    more.style.cssText = "background: ${SITE}; width: 720px; display: flex; flex-wrap: wrap";
    scrollTo(0, 0);
    for (const [id, edit] of [["looked", "off"], ["edited", "on"], ["last", "off"]]) {
      const el = Object.assign(document.createElement("${NAME}"), { id });
      el.setAttribute("src", "/files/ethane.xyz");
      el.setAttribute("edit", edit);
      el.style.cssText = "display: block; box-sizing: border-box; width: 340px; height: 200px; margin: 4px; border: ${EDGE}px solid rgb(0, 0, 200); border-radius: ${ROUND}px";
      more.append(el);
    }
  })()`);
  for (const id of ["looked", "edited", "last"]) await until(`"${id}" to be shown in its turn`, () => has(id, `!!root.querySelector(".page.shown")`));
  let bare: Ink | undefined;
  for (const id of ["looked", "edited"]) {
    // (a frame kept while something was still coming is another when that has come: the one that stays is looked at)
    await comesToRest(page, picture(id));
    const kept = await ofMolecule(id);
    await reach(id);
    await comesToRest(page, picture(id));
    const live = await ofMolecule(id);
    const apart = await otherwise(page, live, kept);
    bare = live;
    held(`"${id}": the frame kept is of the page come to rest, as it is once reached into, nothing on it lit or marked (coloured ${kept.coloured} ${kept.first}, then ${live.coloured}; ink ${kept.sum.toFixed(0)}, then ${live.sum.toFixed(0)}, ${apart.toFixed(3)} of it otherwise)`, kept.sum > 1000 && !kept.coloured && !live.coloured && apart <= SAME);
  }

  // Selected by a press held on it, let go by one on nothing
  for (const nothing of [false, true]) {
    const on = await middle("edited");
    // (beside it, clear of what stands round a selection)
    if (nothing) on.x -= 130;
    await mouse("mouseMoved", on);
    await mouse("mousePressed", on, { button: "left", clickCount: 1 });
    await nothingFor(nothing ? 50 : 900);
    await mouse("mouseReleased", on, { button: "left", clickCount: 1 });
    const { coloured } = await once(() => ofMolecule("edited"), ({ coloured }) => (nothing ? !coloured : coloured > 1500));
    held(nothing ? `a press on nothing lets it go (coloured ${coloured})` : `held under the pointer it is selected (coloured ${coloured})`, nothing ? !coloured : coloured > 1500);
  }

  // Straight from the molecule to another's page: its light goes with the pointer
  await mouse("mouseMoved", await middle("edited"));
  await comesToRest(page, picture("edited"));
  const lit = await ofMolecule("edited");
  await page.evaluate("document.activeElement.blur()");
  const b = await boxOf("last");
  await mouse("mouseMoved", { x: b.x + 60, y: b.y + 8 });
  await until(`the page of "last"`, () => has("last", `!!root.querySelector(".page.shown:not([inert])")`));
  await comesToRest(page, picture("edited"));
  const left = await ofMolecule("edited");
  const [withLight, without] = [await otherwise(page, bare!, lit), await otherwise(page, bare!, left)];
  held(`left for another in one move, the light the molecule had under the pointer is gone from the frame kept (coloured ${lit.coloured}, then ${left.coloured}; ${withLight.toFixed(3)}, then ${without.toFixed(3)} of its ink otherwise)`, lit.coloured > 0 && withLight > SAME && !left.coloured && without <= SAME);

  // Within the corners
  const corner = await page.evaluate<Box>(`(({ x, y }) => ({ x, y, width: 60, height: 60 }))(document.getElementById("looked").getBoundingClientRect())`);
  const at = async (from: number) => (await inkIn(page, { x: corner.x + from, y: corner.y + from, width: 1, height: 1 })).first;
  held(`the page keeps within the rounding given: beyond the corner the site, then its edge, then the page (${[await at(8), await at(14), await at(17)].join(" | ")})`, (await at(8)) === "200,220,255" && (await at(14)) === "0,0,200" && (await at(17)) === "");

  // Another size, while the page is another's
  const was = { ink: await ofMolecule("looked"), box: await boxOf("looked") };
  await page.evaluate(`Object.assign(document.getElementById("looked").style, { width: "640px", height: "300px" })`);
  const seen: Ink[] = [];
  for (const ms of [0, 60, 700]) {
    await nothingFor(ms);
    const b = await boxOf("looked");
    // (as large a part of it, about its middle)
    seen.push(await inkIn(page, { x: b.x + (b.width - was.box.width) / 2 + 30, y: b.y + (b.height - was.box.height) / 2 + 20, width: was.box.width - 60, height: was.box.height * ABOVE_CHIP }));
  }
  const off = (a: Ink) => Math.max(...(["x0", "y0", "x1", "y1"] as const).map((k) => Math.abs(a[k] - was.ink[k])));
  held(`an element made larger while it shows its last frame shows it as large as it was, about the middle, at once and after (off by ${seen.map((a) => off(a).toFixed(1)).join(", ")} px)`, seen.every((a) => off(a) <= 1));
  await page.evaluate(`Object.assign(document.getElementById("looked").style, { width: "340px", height: "200px" })`);
  await rest(500);

  // One press, one thing: come with the pointer, and dragged at once
  // (what is pressed and dragged at once can come to the page of a slow machine as a press held first, a long press, which does another
  //  thing: the page says how long it was, by the events' own times, and such a press is no answer, but made again)
  await page.evaluate(`(() => {
    window.pressHeard = [];
    for (const type of ["pointerdown", "pointermove"]) addEventListener(type, (e) => e.buttons && pressHeard.push([type, e.timeStamp]), true);
  })()`);
  const heldFor = () => page.evaluate<number>(`((down, move) => (down && move ? move[1] - down[1] : 0))(pressHeard.find(([type]) => type === "pointerdown"), pressHeard.find(([type]) => type === "pointermove"))`);
  const pressed = async (id: string, press: (from: { x: number; y: number }, by: number) => Promise<unknown>, dy?: number) => {
    let before = await ofMolecule(id);
    for (let tries = 1; ; tries++) {
      await page.evaluate("pressHeard.length = 0");
      await press(await middle(id, dy), 60);
      const ms = await heldFor();
      if (ms < LONG_PRESSES.normal - 40) break;
      if (tries === 5) throw new Error(`five presses on "${id}" came to the page held, the last for ${ms.toFixed(0)} ms: none was dragged at once`);
      await rest(1500);
      before = await ofMolecule(id);
    }
    // (seen with the pointer where it was, no light of its own on the molecule)
    await aside(id);
    await comesToRest(page, picture(id));
    const last = await ofMolecule(id);
    const apart = await otherwise(page, before, last);
    // (nor any mark on it: one that did not turn, held, is selected, and is seen otherwise for that)
    return { apart, turned: apart > TURNED && !last.coloured, moved: Math.abs(last.x - before.x) };
  };
  const STEPS = [0.25, 0.5, 0.75, 1];
  const byMouse = async (from: { x: number; y: number }, by: number) => {
    await Promise.all([mouse("mousePressed", from, { button: "left", clickCount: 1 }), ...STEPS.map((k) => mouse("mouseMoved", { x: from.x + k * by, y: from.y }, { button: "left", buttons: 1 }))]);
    await nothingFor(HELD_STILL);
    await mouse("mouseReleased", { x: from.x + by, y: from.y }, { button: "left", clickCount: 1 });
  };
  const byFinger = async (from: { x: number; y: number }, by: number) => {
    const touch = (type: string, x?: number) => page.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y: from.y }] });
    await Promise.all([touch("touchStart", from.x), ...STEPS.map((k) => touch("touchMove", from.x + k * by))]);
    await nothingFor(HELD_STILL);
    await touch("touchEnd");
  };
  await page.evaluate("document.activeElement.blur()");
  await reach("looked");
  // (under the chip first, and the view taken back from there: it hangs as low as the molecule reaches, so once that is turned no one knows where;
  //  not on it, which opens at a press, over the molecule)
  const byChip = await pressed("looked", byMouse, 60);
  held(`pressed just under its frames' chip as the pointer comes onto it and dragged at once, the view moves, as by one on nothing, and nothing turns (moved ${byChip.moved.toFixed(1)} px, ${byChip.apart.toFixed(3)} of its ink otherwise)`, byChip.apart <= SAME && Math.abs(byChip.moved - 60) < 4);
  await pressed("looked", (from) => byMouse({ x: from.x + 60, y: from.y }, -60), 60);
  const turned = await pressed("looked", byMouse);
  held(`the same on the molecule turns it, and the view stays (moved ${turned.moved.toFixed(1)} px, ${turned.apart.toFixed(3)} of its ink otherwise)`, turned.turned && turned.moved < 4);
  const after = await ofMolecule("looked");
  await mouse("mouseMoved", await middle("looked", -40));
  await mouse("mouseMoved", await middle("looked", -60));
  await nothingFor(300);
  await aside("looked");
  await comesToRest(page, picture("looked"));
  const free = await ofMolecule("looked");
  held(`let go, it follows the pointer no more, and nothing is lit (ink ${after.sum.toFixed(0)}, then ${free.sum.toFixed(0)}, coloured ${free.coloured})`, Math.abs(after.sum - free.sum) < 0.03 * after.sum && !free.coloured);
  await page.evaluate(`document.getElementById("looked").shadowRoot.activeElement?.blur()`);
  await reach("last");
  const tap = await middle("last", -70);
  for (const type of ["touchStart", "touchEnd"]) await page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [tap] });
  await until("the keys of the one tapped", () => has("last", "!!root.activeElement"));
  await rest(500);
  const touched = await pressed("last", byFinger);
  held(`a finger's drag that begins on a molecule turns it, and the view stays (moved ${touched.moved.toFixed(1)} px, ${touched.apart.toFixed(3)} of its ink otherwise)`, touched.turned && touched.moved < 4);

  // Turning by itself, where its author asks
  await away();
  await page.evaluate(`(() => {
    document.activeElement.blur();
    const ask = window.requestAnimationFrame;
    window.asked = 0;
    window.requestAnimationFrame = (f) => (window.asked++, ask(f));
    for (const el of document.querySelectorAll("#more > *")) el.setAttribute("turning", "on");
  })()`);
  /** Whether it is seen to turn, and whether to stand: each waited for, so that a machine slow to draw is not taken for one or the other. */
  const turns = (id: string) => goesOn(picture(id));
  const stands = (id: string) => comesToRest(page, picture(id));
  await reach("last");
  held("with turning, one touched before stays as it is", await stands("last"));
  await page.evaluate(`(() => { const el = document.getElementById("last"); el.replaceWith(el.cloneNode()); })()`);
  await away();
  await until("the one put in anew", () => has("last", `!!root.querySelector(".page.shown")`));
  await rest(500);
  held("one not touched turns by itself, the others as they were left", (await turns("last")) && (await stands("edited")) && (await stands("looked")));
  await reach("looked");
  held("and goes on turning beside one that is reached into", await turns("last"));
  await away();
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  held("not where the visitor asks for less motion", await stands("last"));
  await page.send("Emulation.setEmulatedMedia", { features: [] });
  held("and on again where they do not", await turns("last"));
  await page.evaluate("scrollTo(0, 3000)");
  // (the browser tells it that it is out of sight a while after: what goes on turning asks in each of these)
  const asked = await once(() => page.evaluate<number>(`(async () => { const from = window.asked; await new Promise((go) => setTimeout(go, 700)); return window.asked - from; })()`), (asked) => asked === 0);
  await page.evaluate("scrollTo(0, 0)");
  await rest(300);
  held(`out of sight it asks nothing of the browser (${asked} frames in 0.7 s), and seen again it goes on`, asked === 0 && (await turns("last")));
  await reach("last");
  held("pointed at, it turns still", await turns("last"));
  const on = await boxOf("last");
  for (const type of ["mousePressed", "mouseReleased"]) await mouse(type, { x: on.x + 60, y: on.y + 8 }, { button: "left", clickCount: 1 });
  await rest(300);
  const stopped = await stands("last");
  await page.evaluate("document.activeElement.blur()");
  await reach("looked");
  await reach("last");
  held("a press in it stops it, for good: left and come back to, it stands", stopped && (await stands("last")));
  await away();
  await page.evaluate(`(() => { document.activeElement.blur(); scrollTo(0, 0); document.getElementById("more").style.cssText = ""; })()`);

  // Put by and reached into again in one go, as on a machine that has not drawn the one before the other comes
  await reach("looked");
  await page.evaluate(`((el) => { el.setAttribute("edit", "on"); el.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" })); })(document.getElementById("looked"))`);
  await until("the page of one switched to editing with the pointer on it", () => has("looked", `!!root.querySelector(".page.shown:not([inert])")`));
  held("switched to editing with the pointer on it, its page is there to be worked on", true);
  await page.evaluate(`document.getElementById("looked").removeAttribute("edit")`);
  await away();

  // Cut short as its page was coming: those after it are shown all the same, and so is it where it is still there
  await away();
  const cutShort = (how: string) =>
    page.evaluate<boolean>(`(async () => {
      const made = (id) => Object.assign(document.getElementById("looked").cloneNode(), { id });
      const [one, next] = [made("one"), made("next")];
      // (the moment its canvas is there, told before anything else is done: looked for now and then, a slow machine may have shown it since)
      const canvas = new Promise((go) => {
        const seen = new MutationObserver(() => {
          if (!one.shadowRoot.querySelector(".page canvas")) return;
          seen.disconnect();
          const coming = !one.shadowRoot.querySelector(".page.shown");
          ${how};
          go(coming);
        });
        seen.observe(one.shadowRoot, { childList: true, subtree: true });
      });
      document.getElementById("more").replaceChildren(document.getElementById("looked"), one, next);
      return canvas;
    })()`);
  const shown = (id: string) => until(`"${id}" to be shown after one was cut short`, () => has(id, `!!root.querySelector(".page.shown")`));
  held("one taken away as its page comes keeps none after it waiting", (await cutShort("one.remove()")) && (await shown("next"), true));
  held("one left for another as its page comes is shown in its turn", (await cutShort(`document.getElementById("looked").dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }))`)) && (await shown("next"), await shown("one"), true));
}
