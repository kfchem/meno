/**
 * What is measured by the drawing's options - here an arrow as long as the bold words over it - measured again as the file of a
 * typeface's own bold is read, through the real DrawnLayoutProvider: nothing else changes at that moment to have it done.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { useWordsAsLaid } from "./drawnArrows";
import { useDrawnLayout } from "./drawnLayoutContext";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useLabelFonts } from "../../../fonts/typefaces";
import { readGlyphs, registerCut } from "../../../../lib/chem/labelFonts";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  return new Proxy(
    {
      render: none,
      getPixelRatio: () => 1,
      domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none },
      xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
    },
    handler,
  );
}

let unmount: (() => Promise<void>) | null = null;
afterEach(async () => {
  await unmount?.();
  unmount = null;
});

describe("bold words over an arrow, their typeface's own bold just read", () => {
  it("are laid over it as wide as they now are", async () => {
    const doc = createWorkspaceDocument();
    const st = () => storeOf(doc).getState();
    const words = "warm water, overnight, then more of it";
    const arrow = st().addArrow(0, 0, 0, 1);
    st().addCaption(words, 0, 1, arrow, undefined, undefined, undefined, { marks: [{ from: 0, to: words.length, bold: true }] });
    let length = 0;
    function Probe() {
      const { opts } = useDrawnLayout();
      const [words] = useWordsAsLaid(opts);
      if (words) length = wordsSet(words, opts, labelSetOf(opts)).halfW;
      return null;
    }
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    await act(async () => {
      await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      root.render(
        <EditorProvider tabId="t" document={doc}>
          <DrawnLayoutProvider>
            <Probe />
          </DrawnLayoutProvider>
        </EditorProvider>,
      );
    });
    unmount = () => act(async () => void root.unmount());
    const upright = length;
    expect(upright).toBeGreaterThan(1);
    const family = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)).fontFamily ?? "Arial";
    await act(async () => {
      const file = readFileSync(new URL("../../../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf", import.meta.url));
      registerCut(family, { bold: true }, readGlyphs(parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))));
      useLabelFonts.setState((s) => ({ version: s.version + 1 }));
    });
    expect(length).toBeGreaterThan(upright * 1.01);
  });
});
