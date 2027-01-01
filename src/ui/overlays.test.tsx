/**
 * What Meno lays over the page in its own window (docs/ARCHITECTURE.md, *What is laid over a page*): each kind's node is put straight on the document's
 * body, after all that is there; and a press elsewhere closes what a press elsewhere closes, one on it does not.
 */
import { away, BY_THEMSELVES, does, fire, IN_PLACE, mounted, OVER, ready, TITLE_BAR, type Overlay } from "./overlays.fixture";
import { container, type FakeNode } from "../test/fakeDom";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DURATION } from "./theme/motion";

// (the molecule drawn in space on a style's card asks for a whole browser)
vi.mock("./features/StyleEditor/Preview3D", () => ({ default: () => null }));

beforeEach(ready);
afterEach(away);
const body = () => document.body as unknown as FakeNode;

const styled: Record<string, { className: string; style: Record<string, string> }> = {
  "a card's menu": { className: "fixed z-50 min-w-[12rem] rounded-md border border-gh-line bg-white py-1 shadow-lg text-sm text-gh-black outline-none meno-fade-in", style: { left: "10px", top: "10px" } },
  "a pull-down's list": { className: "fixed z-[120] overflow-y-auto rounded-md border border-gh-line bg-white py-1 shadow-lg text-sm text-gh-black outline-none meno-fade-in", style: { left: "8px", top: "24px" } },
  "what a number field takes": { className: "fixed z-[1000] w-max max-w-[22rem] rounded-md border border-gh-line bg-white px-2 py-1 text-[11px] text-gh-black shadow-sm pointer-events-none", style: {} },
  "an icon's name": { className: "meno-fade-in fixed z-[1000] w-max max-w-[22rem] rounded-md border border-gh-line bg-white px-2 py-1 text-[11px] text-gh-black shadow-sm pointer-events-none", style: {} },
  "a style's card carried": { className: "fixed z-50 pointer-events-none rounded-lg border border-accel-base bg-white shadow-lg overflow-hidden", style: { left: "85px", top: "85px", width: "40px" } },
  "what is opened over a canvas": { className: "fixed select-none pointer-events-none [&>*]:pointer-events-auto", style: { left: "0", top: "0", width: "40px", height: "20px" } },
  "a question": { className: "fixed inset-0 pointer-events-none [&>*]:pointer-events-auto", style: {} },
};

describe.each([...OVER, ...TITLE_BAR])("in the app's window, $name", (o: Overlay) => {
  it("is put straight on the document's body, after what is there, one node", async () => {
    const before = container();
    const at = await mounted(o.what(() => undefined));
    await o.open?.(at);
    const laid = o.laid(body())!;
    expect(laid).toBeDefined();
    expect(laid.parentNode).toBe(body());
    expect(body().childNodes).toEqual([before, at, laid]);
    const as = styled[o.name];
    if (!as) return;
    expect(laid.className).toBe(as.className);
    expect(laid.style).toMatchObject(as.style);
  });
});

/** Opened, with a place beside it that is no part of it; `open`, whether it still is. */
async function opened(o: Overlay) {
  const closed = vi.fn();
  const beside = container();
  const at = await mounted(o.what(closed));
  await o.open?.(at);
  const laid = o.laid(body())!;
  expect(laid).toBeDefined();
  const open = async () => {
    // (one that fades out first)
    await act(async () => void vi.advanceTimersByTime(DURATION.quick * 1000 + 50));
    return closed.mock.calls.length === 0 && o.laid(body()) != null;
  };
  return { beside, laid, open };
}
const press = async (at: FakeNode) => {
  await fire("pointerdown", at);
  await fire("mousedown", at);
};
const CLOSED = [...OVER.slice(0, 2), ...TITLE_BAR, ...IN_PLACE, ...BY_THEMSELVES];

describe.each(CLOSED)("a press, $name open", (o) => {
  it("on it leaves it open; elsewhere closes it", async () => {
    const now = await opened(o);
    await press(now.laid);
    expect(await now.open()).toBe(true);
    await press(now.beside);
    expect(await now.open()).toBe(false);
  });
});

describe("a pull-down's list", () => {
  const select = OVER[1];
  it("closes as what is under it is scrolled, not as it is itself", async () => {
    const now = await opened(select);
    await fire("scroll", now.laid, { composed: false });
    expect(await now.open()).toBe(true);
    await fire("scroll", now.beside, { composed: false });
    expect(await now.open()).toBe(false);
  });
});

describe("an icon's name", () => {
  it("goes as the pointer leaves the icon, and stays while it goes about in it", async () => {
    const at = await mounted(OVER[3].what(() => undefined));
    await OVER[3].open!(at);
    const icon = at.all("button")[0];
    const tip = () => OVER[3].laid(body());
    await fire("pointerout", icon, { relatedTarget: icon });
    expect(tip()).toBeDefined();
    await fire("pointerout", icon, { relatedTarget: at });
    // (fading out where it stood, it is said no more)
    expect(tip()?.getAttribute("aria-hidden")).toBe("true");
    await act(async () => void vi.advanceTimersByTime(DURATION.quick * 1000 + 50));
    expect(tip()).toBeUndefined();
    expect(does(icon)).toBeDefined();
  });
});
