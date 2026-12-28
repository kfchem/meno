/**
 * A few of Meno's parts (./SomeParts), put into the app's page and into a
 * site's page, and every value the browser works out for each of their
 * elements: what tells whether Meno's look holds in a root of its own as it
 * does in the app's page (../smoke.ts).
 */
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import SomeParts from "./SomeParts";

/** One element's values, by property - a variable's own apart: what is drawn by it is among them - and which element it is. */
export type Values = { of: string; values: Record<string, string> };

/** The parts put into `holder`, what moves in them ended, and every value of each element there and of what is drawn before and after it. */
export async function partsIn(holder: HTMLElement): Promise<Values[]> {
  flushSync(() => createRoot(holder).render(createElement(SomeParts)));
  // (each face that comes as its words are first laid out)
  holder.getBoundingClientRect();
  await document.fonts.ready;
  // (the menu wholly come: it is moved in script, not by an animation of the browser's; one that never is, the values say)
  const menu = getComputedStyle(holder.querySelector('[role="menu"]')!);
  for (let tries = 0; tries < 500 && !(menu.opacity === "1" && menu.transform === "none"); tries++) await new Promise((done) => setTimeout(done, 20));
  // (an icon the app shows through a picture of itself, where the window draws paths coarsely - src/ui/iconPictures - read as it is without: that is the window's, and no sheet's)
  for (const svg of holder.querySelectorAll("svg"))
    if (svg.style.maskImage) for (const shown of ["background-color", "mask-image", "mask-size", "mask-repeat"]) svg.style.removeProperty(shown);
  const all = [...holder.querySelectorAll("*")];
  for (const el of all) for (const moving of el.getAnimations()) moving.finish();
  return all.flatMap((el) =>
    [null, "::before", "::after"].flatMap((beside) => {
      const style = getComputedStyle(el, beside);
      if (beside && style.content === "none") return [];
      return [{ of: `${el.tagName.toLowerCase()} ${el.getAttribute("class") ?? ""}${beside ?? ""}`, values: Object.fromEntries([...style].filter((name) => !name.startsWith("--")).map((name) => [name, style.getPropertyValue(name)])) }];
    }),
  );
}
