/**
 * A picture of what a label stands for, kept (./AbbreviationPicture): mounted
 * into a stand-in document (src/test/fakeDom), its drawing counted. Kept, it
 * is drawn once - mounted again it is drawn at once and not again, its first
 * render already holding it - in a box that is there, its size given, before
 * it is drawn; it is looked for near the view in the box it scrolls in, not
 * only in the window, and one in view is drawn before one only near it.
 * The page's timer is the test's: a drawing waits its turn (setTimeout) until
 * a test lets it, so what is looked at before the wait is the same on every
 * runner - not drawn yet - whichever of its own timers and React's would
 * have come first there.
 */
import { container, type FakeNode } from "../../test/fakeDom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import AbbreviationPicture from "./AbbreviationPicture";

const drawn = vi.hoisted(() => ({ atoms: [] as number[] }));
vi.mock("../features/Workspace/fileActions", () => ({
  drawingSvg: (model: { atoms: unknown[] }) => {
    drawn.atoms.push(model.atoms.length);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><title>${model.atoms.length}</title></svg>`;
  },
}));

const BOX = "flex h-32 items-center justify-center";
const roots: Root[] = [];
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  // (a drawing a failed test left waiting let through, so that the next test's is not held behind it)
  vi.runAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  drawn.atoms.length = 0;
});

async function mount(at: FakeNode, el: React.ReactNode): Promise<Root> {
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () => root.render(el));
  return root;
}

/** The page's own work let through: the drawing waiting its turn (setTimeout) done, and what it changed rendered. */
const drawingDone = () => act(async () => void vi.advanceTimersByTime(30));

describe("a kept picture", () => {
  it("is drawn once: mounted again, it is shown in its first render and drawn no more", async () => {
    const at = container();
    const first = await mount(at, <AbbreviationPicture smiles="*CC" keep="test:Et" className={BOX} />);
    expect(drawn.atoms).toEqual([]); // (not while the page is put together)
    await drawingDone();
    expect(drawn.atoms).toEqual([3]);
    expect(at.all("div")[0].innerHTML).toContain("<svg");
    await act(async () => first.unmount());
    roots.splice(roots.indexOf(first), 1);

    // the first render of a kept picture holds it, before any effect
    expect(renderToString(<AbbreviationPicture smiles="*CC" keep="test:Et" className={BOX} />)).toContain("<svg");
    const again = container();
    await mount(again, <AbbreviationPicture smiles="*CC" keep="test:Et" className={BOX} />);
    expect(again.all("div")[0].innerHTML).toContain("<svg");
    await drawingDone();
    expect(drawn.atoms).toEqual([3]);
    // put in once, as it was mounted, and not taken out to be put in again
    expect(again.all("div")[0].markupPut).toBe(1);
  });

  it("has its box, of the size given, before it is drawn: the same box holds it after", async () => {
    const at = container();
    await mount(at, <AbbreviationPicture smiles="*CCC" keep="test:Pr" className={BOX} />);
    const [box] = at.all("div");
    expect(box.className).toBe(BOX);
    expect(box.innerHTML).toBe("");
    await drawingDone();
    expect(at.all("div")).toEqual([box]);
    expect(box.className).toBe(BOX);
    expect(box.innerHTML).toContain("<svg");
  });
});

/** An IntersectionObserver that sees only what a test says, and keeps what it was asked for. */
class Seen {
  static made: Seen[] = [];
  watched: FakeNode[] = [];
  constructor(
    readonly call: (entries: unknown[]) => void,
    readonly options: { root?: unknown; rootMargin?: string },
  ) {
    Seen.made.push(this);
  }
  observe(el: FakeNode) {
    this.watched.push(el);
  }
  disconnect() {}
  /** Says the element is seen, `top` px down the box looked in (600 px high, less the margin looked about it). */
  see(top: number) {
    const view = { top: -800, bottom: 1400, left: -800, right: 1800 };
    this.call([{ isIntersecting: true, rootBounds: view, boundingClientRect: { top, bottom: top + 128, left: 0, right: 300 } }]);
  }
}

describe("near the view", () => {
  it("is looked for in the box the picture scrolls in, as far again past it", async () => {
    Seen.made = [];
    vi.stubGlobal("IntersectionObserver", Seen);
    const page = container();
    page.style.overflowY = "auto";
    const list = page.appendChild(page.ownerDocument.createElement("div"));
    await mount(list, <AbbreviationPicture smiles="*C" keep="test:Me" className={BOX} />);
    expect(Seen.made).toHaveLength(1);
    expect(Seen.made[0].options).toEqual({ root: page, rootMargin: "800px" });
    expect(Seen.made[0].watched).toEqual([list.all("div")[0]]);
    // and drawn only when seen
    await drawingDone();
    expect(drawn.atoms).toEqual([]);
    await act(async () => Seen.made[0].see(100));
    await drawingDone();
    expect(drawn.atoms).toEqual([2]);
  });

  it("draws one in view before one seen only near it", async () => {
    Seen.made = [];
    vi.stubGlobal("IntersectionObserver", Seen);
    const page = container();
    page.style.overflowY = "auto";
    await mount(page, <AbbreviationPicture smiles="*CCCC" keep="test:Bu" className={BOX} />);
    await mount(page.appendChild(page.ownerDocument.createElement("div")), <AbbreviationPicture smiles="*CCCCC" keep="test:Pent" className={BOX} />);
    await act(async () => {
      Seen.made[0].see(1000); // below the view, within the margin
      Seen.made[1].see(200); // in it
    });
    await drawingDone();
    expect(drawn.atoms).toEqual([6, 5]);
  });
});
