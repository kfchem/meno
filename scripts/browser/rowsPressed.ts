/** Rows of the page's own menus, pressed as a person presses them, in an element whose shadow root is `root`, an expression: for the checks of parts fetched as they are needed (pictureRead.ts, stylesOpened.ts, textsFetched.ts). */
import type { Page } from "../figure/still/browser";
import { came, until } from "./served";

type At = { x: number; y: number };

export function rowsPressed(page: Page, root: string) {
  const click = async (at: At, button = "left") => {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at, button: "none" });
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...at, button, clickCount: 1 });
  };
  const rowOf = (name: string) =>
    page.evaluate<At | null>(`((b) => b && b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null)([...${root}.querySelectorAll("[role=menu] button, [role=menuitem]")].find((b) => (b.ariaLabel || b.textContent).trim() === "${name}")?.getBoundingClientRect())`);
  return {
    click,
    /** The menu opened at `on`, which offers `name`, and come to rest: its row there has lain in one place for a third of a second, the view easing along no more. */
    menu: async (on: At, name: string): Promise<void> => {
      let was: At | null = null;
      let since = 0;
      await until(`"${name}" in the menu`, async () => {
        if (!(await rowOf(name))) await click(on, "right");
        return came(async () => {
          const now = await rowOf(name);
          if (!now || !was || was.x !== now.x || was.y !== now.y) since = Date.now();
          was = now;
          return !!now && Date.now() - since > 333;
        }, 3_000);
      });
    },
    /** The row `name` of the open menu pressed, and the menu gone. */
    press: async (name: string): Promise<void> => {
      await click((await rowOf(name))!);
      await until("the menu shut", async () => !(await rowOf(name)));
    },
  };
}

/** Each request for one of the parts `names` held back, waiting for what the check does with it: those so far. `end` lets all through from then on. */
export async function heldBack(page: Page, ...names: string[]): Promise<{ asked: string[]; end: () => Promise<void> }> {
  const asked: string[] = [];
  await page.send("Network.setCacheDisabled", { cacheDisabled: true });
  page.on("Fetch.requestPaused", (p) => {
    const { requestId, request } = p as { requestId: string; request: { url: string } };
    if (names.some((name) => request.url.includes(`/editing/${name}-`))) asked.push(requestId);
  });
  await page.send("Fetch.enable", { patterns: names.map((name) => ({ urlPattern: `*/editing/${name}-*` })) });
  return {
    asked,
    end: async () => {
      await page.send("Fetch.disable");
      await page.send("Network.setCacheDisabled", { cacheDisabled: false });
    },
  };
}
