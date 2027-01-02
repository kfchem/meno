/**
 * The canvas's drawing mounted whole, in tests that have no browser: every component Workspace.tsx puts within the drawing's layout that
 * draws from it, over a renderer that draws nothing. Each is held by itself, so that what throws is named, with what it threw.
 */
import { vi } from "vitest";
import * as THREE from "three";
import { act, Component, Suspense, type ReactNode } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import type { Model } from "../store/types";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutProvider } from "./DrawnLayout";
import AromaticCircles2D from "./AromaticCircles2D";
import Arrows2D from "./Arrows2D";
import AskCard2D from "./AskCard2D";
import { Atoms2D } from "./Atoms2D";
import AtomsHoverRings2D from "./AtomsHoverRings2D";
import { Bonds2D } from "./Bonds2D";
import BondsPick2D from "./BondsPick2D";
import BracketWord2D from "./BracketWord2D";
import Captions2D from "./Captions2D";
import CaptionTyping2D from "./CaptionTyping2D";
import ChainGuide2D from "./ChainGuide2D";
import ClickBondPreview2D from "./ClickBondPreview2D";
import ConversationGone2D from "./ConversationGone2D";
import ConversationLit2D from "./ConversationLit2D";
import Cycles2D from "./Cycles2D";
import DrawingMarks2D from "./DrawingMarks2D";
import ExtendPreview2D from "./ExtendPreview2D";
import FigureNotes2D from "./FigureNotes2D";
import Fills2D from "./Fills2D";
import Guides2D from "./Guides2D";
import HeldGroup2D from "./HeldGroup2D";
import HoldProgress2D from "./HoldProgress2D";
import HoverOverlay2D from "./HoverOverlay2D";
import Inks2D from "./Inks2D";
import JoinCaps2D from "./JoinCaps2D";
import Labels2D from "./Labels2D";
import LabelTyping2D from "./LabelTyping2D";
import LinkedHover2D from "./LinkedHover2D";
import Lobes2D from "./Lobes2D";
import MagnifiedMarks2D from "./MagnifiedMarks2D";
import { ChargeHolds2D } from "./MarkHold2D";
import MovePreview2D from "./MovePreview2D";
import OpenStereo2D from "./OpenStereo2D";
import Pluses2D from "./Pluses2D";
import PushArrows2D from "./PushArrows2D";
import PushDraw2D from "./PushDraw2D";
import SchemeNotes2D from "./SchemeNotes2D";
import NearlyNotes2D from "./NearlyNotes2D";
import Selection2D from "./Selection2D";
import Shapes2D from "./Shapes2D";
import SnapArc2D from "./SnapArc2D";
import PropertyChips2D from "./PropertyChips2D";
import StackChips2D from "./StackChips2D";
import StackSwap2D from "./StackSwap2D";
import StrokeStart2D from "./StrokeStart2D";
import ThingWays2D from "./ThingWays2D";
import UnitBrackets2D from "./UnitBrackets2D";
import Wedges2D from "./Wedges2D";
import SelectionPort2D from "./SelectionPort2D";
import Workflow2D from "./Workflow2D";

/** An event as a browser makes one, by its kind and what it is given. */
class Made {
  constructor(
    readonly type: string,
    init: object,
  ) {
    Object.assign(this, init);
  }
}

/** The components mounted, by name, `m` the structure put down: those told what to draw are told all of it. */
export const DRAWN_PARTS: Record<string, (m: Model) => ReactNode> = {
  Shapes2D: () => <Shapes2D />,
  UnitBrackets2D: () => <UnitBrackets2D />,
  BracketWord2D: () => <BracketWord2D />,
  Lobes2D: () => <Lobes2D />,
  Inks2D: () => <Inks2D />,
  Fills2D: () => <Fills2D />,
  Bonds2D: () => <Bonds2D />,
  Atoms2D: () => <Atoms2D />,
  BondsPick2D: () => <BondsPick2D />,
  JoinCaps2D: () => <JoinCaps2D />,
  AromaticCircles2D: () => <AromaticCircles2D />,
  Wedges2D: () => <Wedges2D />,
  PushArrows2D: () => <PushArrows2D />,
  PushDraw2D: () => <PushDraw2D />,
  AtomsHoverRings2D: () => <AtomsHoverRings2D />,
  StrokeStart2D: () => <StrokeStart2D />,
  Selection2D: () => <Selection2D make3d={{ label: "Make 3D", busy: false, run: () => undefined } as never} asking={false} />,
  HoldProgress2D: () => <HoldProgress2D />,
  HeldGroup2D: () => <HeldGroup2D />,
  ChainGuide2D: () => <ChainGuide2D />,
  Labels2D: () => <Labels2D />,
  DrawingMarks2D: () => <DrawingMarks2D active />,
  ChargeHolds2D: () => <ChargeHolds2D />,
  AskCard2D: () => <AskCard2D />,
  LinkedHover2D: () => <LinkedHover2D />,
  ConversationLit2D: () => <ConversationLit2D />,
  ConversationGone2D: () => <ConversationGone2D />,
  OpenStereo2D: (m) => <OpenStereo2D atoms={m.atoms.map((a) => a.id)} bonds={m.bonds.map((b) => b.id)} />,
  LabelTyping2D: () => <LabelTyping2D />,
  CaptionTyping2D: () => <CaptionTyping2D />,
  ExtendPreview2D: () => <ExtendPreview2D />,
  ClickBondPreview2D: () => <ClickBondPreview2D />,
  SnapArc2D: () => <SnapArc2D />,
  MovePreview2D: () => <MovePreview2D />,
  HoverOverlay2D: () => <HoverOverlay2D />,
  Arrows2D: () => <Arrows2D />,
  Cycles2D: () => <Cycles2D />,
  Pluses2D: () => <Pluses2D />,
  Captions2D: () => <Captions2D />,
  ThingWays2D: () => <ThingWays2D />,
  Workflow2D: () => <Workflow2D />,
  SelectionPort2D: () => <SelectionPort2D />,
  Guides2D: () => <Guides2D />,
  StackSwap2D: () => <StackSwap2D />,
  StackChips2D: () => <StackChips2D />,
  PropertyChips2D: () => <PropertyChips2D />,
  MagnifiedMarks2D: () => <MagnifiedMarks2D />,
  FigureNotes2D: () => <FigureNotes2D />,
  SchemeNotes2D: () => <SchemeNotes2D />,
  NearlyNotes2D: () => <NearlyNotes2D />,
};

/** Holds what one component throws, as it is drawn or as it is put on the page. */
class Held extends Component<{ name: string; told: (name: string, e: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    this.props.told(this.props.name, e);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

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
  const own = {
    render: none,
    getPixelRatio: () => 1,
    domElement: { style: {}, dataset: {}, clientWidth: 800, clientHeight: 600, addEventListener: none, removeEventListener: none, dispatchEvent: () => true, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

/** An empty workspace with `content` on its canvas; `told` what a frame throws. */
export async function mountedOn(content: (model: Model) => ReactNode, told: (error: unknown) => void = () => undefined) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  extend(THREE as never);
  const listens = { addEventListener: () => undefined, removeEventListener: () => undefined };
  vi.stubGlobal("window", { ...listens, setTimeout, clearTimeout, devicePixelRatio: 2 });
  // (a move Meno makes itself, to find again what is under the pointer)
  vi.stubGlobal("PointerEvent", Made);
  vi.stubGlobal("MouseEvent", Made);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("document", { ...listens, body: { style: {} }, documentElement: { ...listens, style: {} } });
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const canvas = { style: {}, width: 800, height: 600, ...listens } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const draw = () =>
    root.render(
      <EditorProvider tabId="t" document={doc}>
        {content(store.getState().model)}
      </EditorProvider>,
    );
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } });
    draw();
  });
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let t = 0;
  return {
    doc,
    store,
    three,
    /** The next frame, `dt` seconds on. */
    frame: async (dt = 1 / 60) => {
      t += dt;
      await act(async () => {
        try {
          three.advance(t, true);
        } catch (e) {
          told(e);
        }
      });
    },
    /** Something done to the store, as a press or a key does it. */
    does: (f: () => void) => act(async () => f()),
    /** The content drawn anew. */
    again: () => act(async () => draw()),
    unmount: () => act(async () => void root.unmount()),
  };
}

/** An empty workspace with every part of the drawing mounted on it. */
export async function pageMounted() {
  const threw: string[] = [];
  const told = (part: string, error: unknown) => void threw.push(`${part}: ${String(error)}`);
  // (counted up, each part is made anew: one that had failed among them)
  let round = 0;
  const page = await mountedOn(
    (model) => (
      <DrawnLayoutProvider>
        {Object.entries(DRAWN_PARTS).map(([name, part]) => (
          <Held key={`${name} ${round}`} name={name} told={told}>
            <Suspense fallback={null}>{part(model)}</Suspense>
          </Held>
        ))}
      </DrawnLayoutProvider>
    ),
    (e) => told("a frame", e),
  );
  return {
    ...page,
    /** What was thrown since last asked, each with the part that threw it. */
    threw: () => threw.splice(0),
    /** Every part made anew, those told what to draw told the structure there now. */
    anew: () => (round++, page.again()),
  };
}
