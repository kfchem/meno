/** What the question's card hands to be drawn: its rows' structures, and its answers on their rows' own drawings, to be no larger than those. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import * as THREE from "three";
import { createRoot, extend } from "@react-three/fiber";
import { createWorkspaceDocument } from "../document";
import { EditorProvider } from "../store";
import type { AskedQuestion, Model } from "../store/types";
import { smilesMadeDrawn } from "../chem/fromSmiles";
import PageHits from "../pageGl/PageHits";
import type { Waiting } from "../workflow/asked";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { DrawnLayoutContext } from "./drawnLayoutContext";
import QuestionCard2D from "./QuestionCard2D";

const opts = editorLayoutOptions(styleOf(createWorkspaceDocument().getState().style), { minLinePx: 0 });

const handed: { part: Model; like?: Model }[] = [];
vi.mock("./CardDrawing2D", () => ({ default: (p: { part: Model; like?: Model }) => (handed.push(p), null) }));
vi.mock("../pageGl/PageLayer", () => ({ default: () => null }));

function nothingDrawn(heard: Map<string, (e: unknown) => void>): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      return key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const dom = { style: {}, dataset: {}, addEventListener: (type: string, f: (e: unknown) => void) => void heard.set(type, f), removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: none, getPixelRatio: () => 1, capabilities: { isWebGL2: false }, domElement: dom, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const off of mounted.splice(0)) await off();
});

/** The card with `smiles`, turned a quarter, asked about, its first choice proposed: what it hands to be drawn once all has come. */
async function drawnOn(smiles: string, q: Pick<AskedQuestion, "kind" | "atoms" | "choices">) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  extend(THREE as never);
  const m = await smilesMadeDrawn(smiles);
  const held: Model = { atoms: m.atoms.map((a) => ({ ...a, x: 50 - a.y, y: a.x })), bonds: m.bonds };
  const waiting: Waiting[] = [{ question: { key: smiles, row: "r", said: "", bonds: [], every: 2, ...q }, place: 0, held }];
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(new Map()) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="answers-alike" document={createWorkspaceDocument()}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts, layout: layoutByStructure([], [], opts, 20, structureLayouts()), laidAt: 20 }}>
          <PageHits>
            <QuestionCard2D step={1} x={0} y={0} waiting={waiting} of={1} order={106} onAnswer={() => {}} proposed={{ [smiles]: { choice: q.choices[0], by: 1, at: 1 } }} />
          </PageHits>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  await vi.waitFor(async () => {
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    expect(handed.some((h) => h.like)).toBe(true);
  }, 10_000);
  return { held, answer: handed.filter((h) => h.like).reverse()[0], row: handed.filter((h) => !h.like).reverse()[0] };
}
const places = (m: Model) => m.atoms.map((a) => [a.el, a.x.toFixed(6), a.y.toFixed(6)].join(" ")).sort();

describe("an answer drawn on the question's card", () => {
  it.each([
    ["a stereoisomer", "CC(O)CO", { kind: "stereo", atoms: [1], choices: ["C[C@H](O)CO", "C[C@@H](O)CO"] }],
    ["a form with its hydrogens", "CC(=O)O", { kind: "hydrogens", atoms: [], choices: ["CC(=O)[O-]", "CC(=O)O"] }],
  ] as const)("%s lies as its row's structure does, and is no larger", async (_what, smiles, q) => {
    handed.length = 0;
    const { held, answer, row } = await drawnOn(smiles, { ...q, atoms: [...q.atoms], choices: [...q.choices] });
    expect(places(answer.part)).toEqual(places(held));
    expect(places(row.part)).toEqual(places(held));
    expect(answer.like).toBe(held);
  });
});
