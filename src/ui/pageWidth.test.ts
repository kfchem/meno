/** How wide what a page is shown in is, before anything is drawn on it (./page `Page.width`): the column of texts begins at its share of that. */
import { afterEach, expect, it, vi } from "vitest";
import { Page } from "./page";

afterEach(() => vi.unstubAllGlobals());

it("is the element's for a page in a root of its own, the window's for the app's, and for an element that has no width yet", () => {
  vi.stubGlobal("window", { innerWidth: 1500 });
  const over = (clientWidth: number) => ({ getRootNode: () => ({ host: { clientWidth } }) }) as unknown as HTMLElement;
  expect([new Page(over(340)).width, new Page().width, new Page(over(0)).width]).toEqual([340, 1500, 1500]);
});
