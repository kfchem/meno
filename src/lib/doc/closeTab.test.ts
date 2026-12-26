import { describe, expect, it, vi } from "vitest";
import { closedByKey, isCloseTabKey } from "./closeTab";
import { tellCloseMenu, watchCloseMenu } from "./editMenu";

const key = (over: object = {}) => ({ key: "w", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, ...over });

describe("the key that closes a tab", () => {
  it("is Ctrl+W alone, and on a Mac none of the page's: its menu has Cmd+W", () => {
    expect([isCloseTabKey(key(), false), isCloseTabKey(key({ key: "W" }), false)]).toEqual([true, true]);
    for (const over of [{ ctrlKey: false }, { shiftKey: true }, { altKey: true }, { metaKey: true }, { key: "q" }]) expect(isCloseTabKey(key(over), false), JSON.stringify(over)).toBe(false);
    for (const over of [{}, { ctrlKey: false, metaKey: true }]) expect(isCloseTabKey(key(over), true)).toBe(false);
  });

  it("closes the tab in front of several, none under a question, and the window where there is one", () => {
    expect([closedByKey(2, false), closedByKey(2, true), closedByKey(1, false), closedByKey(1, true)]).toEqual(["tab", null, "window", "window"]);
  });

  it("is heard from the menu, not its Undo and Redo, till let go of; and the menu told how many tabs there are", async () => {
    let send: (e: { payload: unknown }) => void = () => undefined;
    const stopped = vi.fn();
    const run = vi.fn();
    const stop = watchCloseMenu(run, (async (_name: string, f: typeof send) => ((send = f), stopped)) as never);
    await Promise.resolve();
    for (const payload of ["undo", "redo", "close", null]) send({ payload });
    expect(run).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    stop();
    expect(stopped).toHaveBeenCalledTimes(1);
    const told = vi.fn(async () => undefined);
    tellCloseMenu(3, told as never);
    expect(told).toHaveBeenCalledWith("close_menu_state", { tabs: 3 });
  });
});
