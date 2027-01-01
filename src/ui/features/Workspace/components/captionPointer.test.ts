import { describe, expect, it } from "vitest";
import { captionPointer } from "./captionPointer";
import { writeCursor } from "../../../theme/cursors";

const bare = { asked: undefined, own: "" };

describe("the pointer over a caption", () => {
  it("is its edge's wherever the edge is under it, over its words too", () => {
    expect(captionPointer({ words: true, edge: true }, { asked: undefined, own: "text" }, true)).toEqual({ asked: "sideways", own: "" });
    // (the edge held a little wider than the words' room: past it, the edge's still)
    expect(captionPointer({ words: false, edge: true }, bare, true)).toEqual({ asked: "sideways", own: "" });
  });

  it("is the system's text pointer over its words alone, and none off it", () => {
    expect(captionPointer({ words: true, edge: false }, { asked: "sideways", own: "" }, true)).toEqual({ asked: undefined, own: "text" });
    expect(captionPointer({ words: false, edge: false }, { asked: undefined, own: "text" }, true)).toEqual(bare);
  });

  it("is the text pointer only where a click writes the words anew - they selected alone - and none over words a click selects", () => {
    expect(captionPointer({ words: true, edge: false }, bare, false)).toEqual(bare);
    // (selected alone no longer, the pointer still on them: the text pointer taken away)
    expect(captionPointer({ words: true, edge: false }, { asked: undefined, own: "text" }, false)).toEqual(bare);
    // (their edge's all the same)
    expect(captionPointer({ words: true, edge: true }, bare, false)).toEqual({ asked: "sideways", own: "" });
  });

  it("leaves the canvas's other pointers as they are: ink's crosshair, a handle's", () => {
    const ink = { asked: undefined, own: "crosshair" };
    // (over the edge and off it again, writing in ink: the crosshair still there)
    const onEdge = captionPointer({ words: false, edge: true }, ink, true);
    expect(onEdge).toEqual({ asked: "sideways", own: "crosshair" });
    expect(captionPointer({ words: false, edge: false }, onEdge, true)).toEqual(ink);
    // (Meno's own crosshair, as ink and a drawing tool write it on the canvas: left as it is too, the edge's pointer coming and going)
    const canvas = { style: { cursor: "" } } as unknown as HTMLElement;
    writeCursor(canvas, "crosshair");
    const drawing = { asked: undefined, own: canvas.style.cursor };
    expect(drawing.own).toContain("data:image/svg+xml");
    const overEdge = captionPointer({ words: false, edge: true }, drawing, true);
    expect(overEdge).toEqual({ asked: "sideways", own: drawing.own });
    expect(captionPointer({ words: false, edge: false }, overEdge, true)).toEqual(drawing);
    // (a shape's handle asked for its pointer: the words going leave it)
    expect(captionPointer({ words: false, edge: false }, { asked: "corner-down", own: "" }, true)).toEqual({ asked: "corner-down", own: "" });
  });
});
