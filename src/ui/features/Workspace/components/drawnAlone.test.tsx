import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { useNotices } from "../../../notices";
import { useEditor } from "../store";
import type { Drawn } from "../store/types";
import DrawnAlone from "./DrawnAlone";
import { mountedOn } from "./pageMounted.fixture";

// The selection or the marks failing as they are drawn (DrawnAlone): the rest of the page goes on, one notice says so, and they are
// drawn again once the drawing or what is selected has changed.

afterEach(() => {
  for (const n of useNotices.getState().notices) useNotices.getState().dismiss(n.id);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ethane = { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }, { id: 2, x: 1.8, y: 0, r: 0.9, el: "C" }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }], arrows: [], pluses: [] } as unknown as Drawn;

describe("a part laid over the drawing that fails", () => {
  it("fails by itself, is said once, and is drawn anew as the drawing or the selection changes", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let fails = true;
    let tried = 0;
    const Shade = () => {
      tried++;
      if (fails) throw new TypeError("no such point");
      return <group name="shade" />;
    };
    const Drawing = () => <group name={`drawing of ${useEditor((s) => s.model).atoms.length}`} />;
    const page = await mountedOn(() => (
      <>
        <Drawing />
        <DrawnAlone part="selection" of="t">
          <Shade />
        </DrawnAlone>
      </>
    ));
    const names = () => page.three.scene.children.flatMap((c) => (c.name ? [c.name] : []));
    const said = () => useNotices.getState().notices.map((n) => [n.title, n.of]);
    expect(names()).toEqual(["drawing of 0"]);
    expect(said()).toEqual([["The selection cannot be shown", "t"]]);
    expect(logged.mock.calls.some(([first]) => first === "Meno: the selection stopped working.")).toBe(true);
    // (nothing has changed: not tried again, frame after frame)
    const once = tried;
    for (let i = 0; i < 3; i++) await page.frame();
    expect(tried).toBe(once);
    // (a structure put down, the shade failing still: drawn itself, and said in the one notice)
    await page.does(() => page.store.getState().pasteModel(ethane));
    expect(tried).toBeGreaterThan(once);
    expect(names()).toEqual(["drawing of 2"]);
    expect(said()).toHaveLength(1);
    // (the structure changed, what is selected as it was: tried again)
    const before = tried;
    await page.does(() => page.store.getState().moveAtoms([{ id: page.store.getState().model.atoms[0].id, x: -1, y: 0 }], "drag"));
    expect(tried).toBeGreaterThan(before);
    // (and what is selected let go: the shade can be drawn, and is)
    fails = false;
    await page.does(() => page.store.getState().clearSel());
    expect(names()).toEqual(["drawing of 2", "shade"]);
    await act(async () => page.unmount());
  });
});
