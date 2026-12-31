/**
 * A page of Meno drawn in a root of its own, as an element in a site's page is (docs/ARCHITECTURE.md, *What is laid over a page*): what is laid over it
 * is put in the layer it is given, inside that root and nowhere on the site's body; and presses, scrolls and the pointer close it as they do in the
 * app's window, though outside that root an event is told as begun on the element.
 */
import { away, BY_THEMSELVES, elementWithRoot, fire, IN_PLACE, mounted, OVER, ready, type Overlay } from "./overlays.fixture";
import { container, type FakeNode } from "../test/fakeDom";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { heardAt, layerIn, Page, PageContext } from "./page";
import { DURATION } from "./theme/motion";
import { quickAddLeaves } from "./features/Workspace/quickAddLeave";

vi.mock("./features/StyleEditor/Preview3D", () => ({ default: () => null }));

beforeEach(ready);
afterEach(away);
const body = () => document.body as unknown as FakeNode;

/** An element with a page in its root, `o` opened on it. */
async function opened(o: Overlay) {
  const site = container();
  const { host, root, inside } = elementWithRoot();
  const layer = layerIn(root as unknown as ShadowRoot) as unknown as FakeNode;
  const page = new Page(layer as unknown as HTMLElement);
  const beside = root.appendChild((document as unknown as { createElement(n: string): FakeNode }).createElement("p"));
  const closed = vi.fn();
  await mounted(<PageContext.Provider value={page}>{o.what(closed)}</PageContext.Provider>, inside);
  await o.open?.(inside);
  const open = async () => {
    await act(async () => void vi.advanceTimersByTime(DURATION.quick * 1000 + 50));
    return closed.mock.calls.length === 0 && o.laid(root) != null;
  };
  return { site, host, root, inside, beside, layer, page, open, laid: o.laid(root)! };
}

describe.each(OVER)("on a page in a root of its own, $name", (o) => {
  it("is put in the page's layer, and nothing on the site's body", async () => {
    const at = await opened(o);
    expect(at.laid).toBeDefined();
    expect(at.laid.parentNode).toBe(at.layer);
    expect(at.layer.parentNode).toBe(at.root);
    expect(body().childNodes).toEqual([at.site, at.host]);
  });
});

const press = async (at: FakeNode) => {
  await fire("pointerdown", at);
  await fire("mousedown", at);
};

describe.each([...OVER.slice(0, 2), ...IN_PLACE, ...BY_THEMSELVES])("on a page in a root of its own, a press, $name open", (o) => {
  it("on it leaves it open; elsewhere on the page closes it", async () => {
    const at = await opened(o);
    await press(at.laid);
    expect(await at.open()).toBe(true);
    await press(at.beside);
    expect(await at.open()).toBe(false);
  });
  it("on the site beside the element closes it", async () => {
    const at = await opened(o);
    await press(at.site);
    expect(await at.open()).toBe(false);
  });
});

describe("on a page in a root of its own", () => {
  it("a pull-down's list closes as the page is scrolled under it, or the site is, not as it is itself", async () => {
    for (const [what, stays] of [["laid", true], ["beside", false], ["site", false]] as const) {
      const at = await opened(OVER[1]);
      await fire("scroll", at[what], { composed: false });
      expect(await at.open(), what).toBe(stays);
    }
  });

  it("an icon's name goes as the pointer goes on to another part of the page, or out of the element", async () => {
    for (const to of ["beside", "site"] as const) {
      const at = await opened(OVER[3]);
      expect(at.laid).toBeDefined();
      await fire("pointerout", at.inside.all("button")[0], { relatedTarget: at[to] });
      // (fading out where it stood, it is said no more)
      expect(OVER[3].laid(at.root)?.getAttribute("aria-hidden"), to).toBe("true");
      await act(async () => void vi.advanceTimersByTime(DURATION.quick * 1000 + 50));
      expect(OVER[3].laid(at.root), to).toBeUndefined();
    }
  });

  it("a press that closes Quick Add is swallowed on the page, and is the site's own beside it", async () => {
    const at = await opened(OVER[0]);
    for (const [where, stopped, closes] of [["laid", false, 0], ["beside", true, 1], ["site", false, 1]] as const) {
      let closed = 0;
      const { outside } = quickAddLeaves((t) => at.laid.contains(t as unknown as FakeNode), () => void closed++, () => false, (e) => at.page.has(e));
      window.addEventListener("pointerdown", outside, true);
      const done = await fire("pointerdown", at[where]);
      window.removeEventListener("pointerdown", outside, true);
      expect([done.stopped, closed], where).toEqual([stopped, closes]);
      await act(async () => void vi.advanceTimersByTime(10_000));
    }
  });
});

describe("a page", () => {
  it("in the app's window has the document's body for its layer, the document for its root, the window to hear in, and every event", async () => {
    const page = new Page();
    expect([page.layer, page.root, page.within]).toEqual([document.body, document, window]);
    const { inside } = elementWithRoot();
    expect([page.has({ target: inside } as unknown as Event), page.has({ target: null } as Event)]).toEqual([true, true]);
  });

  it("in a root of its own has the events begun in it, not a page's beside it", () => {
    const [one, two] = [elementWithRoot(), elementWithRoot()];
    const page = new Page(layerIn(one.root as unknown as ShadowRoot));
    expect(page.root).toBe(one.root);
    expect(page.within).toBe(one.root);
    const begun = (on: { host: FakeNode; inside: FakeNode }) => ({ target: on.host, composedPath: () => [on.inside, on.host] }) as unknown as Event;
    expect([page.has(begun(one)), page.has(begun(two))]).toEqual([true, false]);
  });

  it("is given a layer fixed to the window, over the site, that takes no press itself", () => {
    const { root } = elementWithRoot();
    const layer = layerIn(root as unknown as ShadowRoot);
    expect(layer.parentNode).toBe(root);
    expect(layer.style).toMatchObject({ position: "fixed", left: "0", top: "0", width: "0", height: "0", zIndex: "2147483647" });
  });
});

it("an event's node is the one it began on, whoever hears it: the first of its path, else its target", () => {
  const { host, inside } = elementWithRoot();
  expect(heardAt({ target: host, composedPath: () => [inside, host] } as never)).toBe(inside);
  expect(heardAt({ target: host, composedPath: () => [] } as never)).toBe(host);
  expect(heardAt({ target: host } as never)).toBe(host);
});

describe("in the code of the interface", () => {
  const files = (readdirSync("src/ui", { recursive: true, encoding: "utf8" }) as string[])
    .map((f) => f.replace(/\\/g, "/"))
    .filter((f) => /\.tsx?$/.test(f) && !/\.(test|fixture)\.tsx?$/.test(f))
    .map((f) => ({ f, text: readFileSync(join("src/ui", f), "utf8") }));

  it("nothing is put on the document's body but by the title bar, the app's own", () => {
    expect(files.length).toBeGreaterThan(500);
    const put = files.filter(({ text }) => /createPortal\([\s\S]*?\bdocument\.body\b/.test(text) || /document\.body\.(append|prepend|insert|replace)/.test(text));
    expect(put.map((x) => x.f).sort()).toEqual(["layouts/SaveButton.tsx", "layouts/UndoButton.tsx"]);
  });

  it("a press elsewhere is told by the node it began on (`heardAt`), but in the title bar", () => {
    const told = files.filter(({ text }) => /contains\(e\.target/.test(text) && /addEventListener\("(pointerdown|mousedown)"/.test(text));
    expect(told.map((x) => x.f).sort()).toEqual(["layouts/SaveButton.tsx", "layouts/UndoButton.tsx"]);
  });

  it("a press is swallowed only where it is on the page, and a menu open looked for on the page's root alone", () => {
    const swallows = files.flatMap(({ f, text }) => (f.endsWith("utils/press.ts") ? [] : text.split("\n").filter((l) => /\bswallowPress\(/.test(l) && !/^\s*(\*|\/\/)/.test(l))));
    expect(swallows.length).toBe(3);
    for (const line of swallows) expect(line).toMatch(/(\.has|onPage)\(e\)\) swallowPress\(e\)/);
    expect(files.filter(({ text }) => /document\.querySelector\('\[role="menu"\]'\)/.test(text)).map((x) => x.f)).toEqual([]);
  });
});
