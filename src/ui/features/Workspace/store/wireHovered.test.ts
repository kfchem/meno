import { describe, expect, it } from "vitest";
import { createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { framePointed } from "../pageGl/framePointed";

describe("a wire pointed at", () => {
  const store = () => createEditorStore(createWorkspaceDocument());
  // (as the page does: the wire's band says so on the way in and out - `hover` - and a tab, a card or a port entered puts it out - `noWire`)
  const hover = (s: ReturnType<typeof store>, patch: { hoveredWire: number | null }) => s.getState().setWorkflowView(patch);
  const noWire = (s: ReturnType<typeof store>) => {
    if (s.getState().hoveredWire != null) hover(s, { hoveredWire: null });
  };

  it("stays lit while the pointer rests on it - whether or not it lies in a frame's reach - and is put out by a tab, a card or a port", () => {
    const frames = [{ key: "set:1", box: { x0: 0, y0: 0, x1: 20, y1: 10 }, pad: 1.5 }];
    for (const at of [{ x: 50, y: 5 }, { x: 21, y: 5 }]) {
      const s = store();
      // the frame told or not told, the pointer on the wire's band: the wire's hover is not touched by it
      framePointed(at, frames);
      hover(s, { hoveredWire: 7 });
      framePointed(at, frames);
      expect(s.getState().hoveredWire).toBe(7);
      noWire(s);
      expect(s.getState().hoveredWire).toBeNull();
    }
  });
});
