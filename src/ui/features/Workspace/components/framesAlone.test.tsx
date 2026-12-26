import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { useFrame } from "@react-three/fiber";
import { logText } from "../../../../lib/log";
import FramesAlone, { STEP_FAILED } from "./FramesAlone";
import { mountedOn } from "./pageMounted.fixture";

// A part's own step of a frame failing (FramesAlone): the other steps go on, the page is drawn, and it is said once in the log.

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let failing: ReadonlySet<string> = new Set();
let ran: string[] = [];
const Step = ({ name }: { name: string }) => {
  useFrame(() => {
    if (failing.has(name)) throw new TypeError("no such point");
    ran.push(name);
  });
  return <group name={name} />;
};

/** `names`, each a part with a step of its own, on a canvas; `guarded`, with FramesAlone before them. */
async function stepping(names: string[], guarded = true) {
  failing = new Set();
  const threw: unknown[] = [];
  const page = await mountedOn(() => (
    <>
      {guarded && <FramesAlone />}
      {names.map((n) => <Step key={n} name={n} />)}
    </>
  ), (e) => threw.push(e));
  const drawn = vi.spyOn(page.three.gl, "render");
  const frame = async () => {
    ran = [];
    drawn.mockClear();
    await page.frame();
    return { ran, drawn: drawn.mock.calls.length };
  };
  return { ...page, threw, frame };
}

describe("a part whose own step of a frame fails", () => {
  it("fails alone: the steps before and after it run and the page is drawn, at that frame and the next; it is said once, and runs again once it can", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = await stepping(["bonds", "shade", "labels"]);
    expect(await page.frame()).toEqual({ ran: ["bonds", "shade", "labels"], drawn: 1 });
    failing = new Set(["shade"]);
    for (let i = 0; i < 3; i++) expect(await page.frame()).toEqual({ ran: ["bonds", "labels"], drawn: 1 });
    expect(page.threw).toEqual([]);
    expect(logged.mock.calls.map(([said, e]) => [said, String(e)])).toEqual([[STEP_FAILED, "TypeError: no such point"]]);
    failing = new Set();
    expect(await page.frame()).toEqual({ ran: ["bonds", "shade", "labels"], drawn: 1 });
    await act(async () => page.unmount());
  });

  it("is said once where many of one kind fail in one place; a part taken off the page has no step any more", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const names = Array.from({ length: 40 }, (_, i) => `label ${i}`);
    const page = await stepping(names);
    failing = new Set(names.slice(1));
    expect(await page.frame()).toEqual({ ran: ["label 0"], drawn: 1 });
    expect(logged).toHaveBeenCalledTimes(1);
    expect(page.three.internal.subscribers).toHaveLength(40);
    await act(async () => page.unmount());
    expect(page.three.internal.subscribers).toHaveLength(0);
  });

  it("without it ends the frame before the page is drawn", async () => {
    const page = await stepping(["bonds", "shade", "labels"], false);
    failing = new Set(["shade"]);
    expect(await page.frame()).toEqual({ ran: ["bonds"], drawn: 0 });
    expect(page.threw).toHaveLength(1);
    await act(async () => page.unmount());
  });

  it("is kept so on a workspace's canvas: before every part there, and its line kept in the log", () => {
    const code = readFileSync(new URL("../Workspace.tsx", import.meta.url), "utf8");
    const canvas = code.slice(code.indexOf("onCreated={onCreated}"));
    expect([...canvas.matchAll(/^\s*<([A-Z]\w*)/gm)][0][1]).toBe("FramesAlone");
    expect(logText([STEP_FAILED])).toBe(STEP_FAILED);
  });
});
