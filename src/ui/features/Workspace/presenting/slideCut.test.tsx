/**
 * A slide cut and pasted by the page's own keys (docs/PRESENTING.md, *Steps*): the hook as the page runs it, mounted in a renderer that
 * draws nothing, and the clipboard Meno holds outside the app - so that what is cut and what the clipboard has are one taking.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { useNotices } from "../../../notices";
import { useClipboardActions } from "../clipboardActions";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, storeOf } from "../store";
import { thingsNamed } from "./slideSteps";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
});

async function mounted(doc = createWorkspaceDocument()) {
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const said: string[] = [];
  const out: { clip?: ReturnType<typeof useClipboardActions> } = {};
  function Probe() {
    out.clip = useClipboardActions(store, (m) => said.push(m));
    return null;
  }
  const canvas = { style: {}, width: 10, height: 10, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const none = () => undefined;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, addEventListener: none, removeEventListener: none }, xr: { enabled: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(<Probe />);
  });
  unmounts.push(() => act(async () => void root.unmount()));
  return { store, said, clip: out.clip! };
}

/** A slide with a structure and an arrow on it and a step on each, and that slide selected. */
async function page() {
  const doc = createWorkspaceDocument();
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: [1, 2, 3].map((id) => ({ id, el: "C", x: 1.5 * id, y: id % 2, r: 0.3 })), bonds: [1, 2].map((a) => ({ id: 3 + a, a, b: a + 1, order: 1 as const })) },
    nextId: 10,
    arrows: [{ id: 1, x: 0, y: 5, angle: 0, length: 3 }],
    nextArrowId: 2,
    slides: [{ id: 1, x: 0, y: 0, w: 32, h: 18, steps: [{ structure: 1 }, { thing: "arrow" as const, id: 1 }].map((t, k) => ({ id: k + 1, motion: "in" as const, things: [t], start: "click" as const, seconds: 0.5 })) }],
    nextSlideId: 2,
  }));
  useNotices.setState({ notices: [] });
  const e = await mounted(doc);
  await act(async () => e.store.getState().selectSlides([1]));
  return { ...e, doc, named: () => e.store.getState().slides.map((s) => (s.steps ?? []).map((x) => thingsNamed(x))), lost: () => useNotices.getState().notices.filter((n) => n.id === "slide-steps-lost").length };
}
const STEPS = [[{ structure: 1 }], [{ thing: "arrow", id: 1 }]];

describe("a slide by itself, by the page's own copy, cut and paste", () => {
  it("cut and pasted, has its steps on what stayed there; pasted again, none", async () => {
    const { clip, doc, named, lost, said } = await page();
    await act(async () => void (await clip.cut()));
    expect(named()).toEqual([]);
    await act(async () => void (await clip.paste({ x: 0, y: 40 })));
    expect(named()).toEqual([STEPS]);
    await act(async () => void (await clip.paste({ x: 0, y: 80 })));
    expect(named()).toEqual([STEPS, []]);
    doc.undo();
    doc.undo();
    doc.undo();
    expect(named()).toEqual([STEPS]);
    expect(lost()).toBe(0);
    expect(said).toEqual([]);
  });

  it("copied and pasted, has none, with nothing said: the slide it is a copy of is there with them", async () => {
    const { clip, named, lost } = await page();
    await act(async () => void (await clip.copy()));
    await act(async () => void (await clip.paste({ x: 0, y: 40 })));
    expect(named()).toEqual([STEPS, []]);
    expect(lost()).toBe(0);
  });
});
