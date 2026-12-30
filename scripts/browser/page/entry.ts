/**
 * Meno's page as the app loads it (src/main.tsx), and one door for the check
 * (../smoke.ts) besides: what the workspace holds and what it takes the
 * pointer to be on, read from its store; where its one bond lies on the
 * screen; and the SVG of the drawing, written by Export's own writer - whose
 * Save dialog is the desktop shell's, which a browser page does not have;
 * and what a few of Meno's parts look like in the app's page (./parts).
 */
import "../../../src/main";
import { _roots } from "@react-three/fiber";
import { Vector3 } from "three";
import { styleOf } from "../../../src/lib/chem/style";
import { useAppSettings } from "../../../src/lib/settings/appSettings";
import { drawnOf } from "../../../src/ui/features/Workspace/fileActions";
import { seenDrawingSvg } from "../../../src/ui/features/Workspace/exportMade";
import type { EditorState } from "../../../src/ui/features/Workspace/store/types";
import { orderCounts } from "../read";
import { partsIn } from "./parts";

type Store = { getState(): EditorState };
type Fiber = { memoizedProps?: { value?: unknown }; child: Fiber | null; sibling: Fiber | null; stateNode?: { current: Fiber } };

/** The workspace's state: its store is what one of the page's React contexts holds. Null until there is one. */
function editor(): EditorState | null {
  const root = document.getElementById("root") as unknown as Record<string, Fiber>;
  const key = Object.keys(root).find((k) => k.startsWith("__reactContainer$"));
  const stack: (Fiber | null | undefined)[] = [key ? root[key].stateNode?.current : null];
  while (stack.length) {
    const fiber = stack.pop();
    if (!fiber) continue;
    const value = fiber.memoizedProps?.value as Partial<Store> | undefined;
    const state = typeof value?.getState === "function" ? value.getState() : null;
    if (state && "model" in state && "hovered" in state) return state;
    stack.push(fiber.sibling, fiber.child);
  }
  return null;
}

/** The drawing's canvas and its camera. */
function drawingCanvas() {
  for (const canvas of document.querySelectorAll("canvas")) {
    const root = _roots.get(canvas);
    if (root) return { canvas, camera: root.store.getState().camera };
  }
  return null;
}

/** The last keys the page heard, and what each was typed at: a key gone to a field is not the page's. */
const keys: string[] = [];
window.addEventListener(
  "keydown",
  (e) => {
    keys.push(`${e.metaKey ? "Meta+" : e.ctrlKey ? "Ctrl+" : ""}${e.key} at ${(e.target as Element | null)?.tagName ?? "window"}`);
    keys.splice(0, keys.length - 12);
  },
  true,
);

const door = {
  /** What is on the page and what is under way there; null until the workspace and its canvas are up. */
  look() {
    const state = editor();
    if (!state || !drawingCanvas()) return null;
    return {
      atoms: state.model.atoms.length,
      orders: orderCounts(state.model.bonds),
      selected: state.sel.atoms.size + state.sel.bonds.size,
      field: !!state.quickAdd,
      hovered: { atom: state.hovered.atomId, bond: state.hovered.bondId },
    };
  },
  /** The drawing's first bond: its id, and where its middle is in the window. */
  bond() {
    const state = editor();
    const drawing = drawingCanvas();
    const bond = state?.model.bonds[0];
    if (!state || !drawing || !bond) return null;
    const [a, b] = [bond.a, bond.b].map((id) => state.model.atoms.find((atom) => atom.id === id)!);
    const at = new Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, 0).project(drawing.camera);
    const r = drawing.canvas.getBoundingClientRect();
    return { id: bond.id, x: r.left + ((at.x + 1) / 2) * r.width, y: r.top + ((1 - at.y) / 2) * r.height };
  },
  /** What a failure is explained by: the browser, its window, the canvas, and what is at `x`, `y`. */
  report(x: number, y: number) {
    const under = document.elementFromPoint(x, y);
    const r = drawingCanvas()?.canvas.getBoundingClientRect();
    return {
      browser: navigator.userAgent,
      window: { width: window.innerWidth, height: window.innerHeight, scale: window.devicePixelRatio },
      canvas: r && { left: r.left, top: r.top, width: r.width, height: r.height },
      pointer: { x, y },
      elementUnderPointer: under && `${under.tagName.toLowerCase()} ${under.getAttribute("class") ?? ""}`.trim(),
      focused: document.activeElement?.tagName,
      bond: door.bond(),
      page: door.look(),
      keys,
    };
  },
  /** The drawing as Export writes it as SVG, in the style Settings gives a new workspace. */
  async svg(): Promise<string | null> {
    const state = editor();
    if (!state) return null;
    return seenDrawingSvg(drawnOf(state), { aromaticEnabled: false, aromaticRings: {} }, styleOf(useAppSettings.getState().drawingStyle), true);
  },
  /** A few of Meno's parts put into the app's page, and the values of each of their elements (./parts). */
  parts: () => partsIn(document.body.appendChild(document.createElement("div"))),
};
export type Door = typeof door;
Object.assign(window, { menoCheck: door });
