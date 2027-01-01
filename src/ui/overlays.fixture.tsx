/**
 * Tests: what Meno lays over the page, each kind opened as a person opens it, and presses on the page, heard as a browser has them
 * heard - on the window; and, for a page in a root of its own (an element's), re-aimed at that element for whoever listens outside it.
 * As much of the browser as that asks for: ../test/fakeDom, and here its events.
 */
import { container, FakeNode } from "../test/fakeDom";
import { createRef, type ReactElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import { vi } from "vitest";
import { DEFAULT_STYLE_3D_CHOICE, styles3d } from "../lib/chem/style3d";
import Select from "./controls/Select";
import Takes from "./controls/Takes";
import CardMenu from "./features/StyleEditor/CardMenu";
import StylePicker3D from "./features/StyleEditor/StylePicker3D";
import TypefacePicker from "./features/StyleEditor/TypefacePicker";
import AskCard from "./features/Workspace/AskCard";
import CornersCard from "./features/Workspace/CornersCard";
import IconTips, { ICON_TIP_REST_MS } from "./features/Workspace/components/IconTips";
import MagnifiedMark from "./features/Workspace/components/MagnifiedMark";
import OverCanvas from "./layouts/OverCanvas";
import QuestionLayer from "./layouts/QuestionLayer";
import SaveButton from "./layouts/SaveButton";
import UndoButton from "./layouts/UndoButton";
import type { UndoDoc } from "./layouts/undoHistory";

MotionGlobalConfig.skipAnimations = true;

type Heard = (e: unknown) => void;
type Listens = { addEventListener: (type: string, f: Heard) => void; removeEventListener: (type: string, f: Heard) => void };
/** Who listens, on what, in the order put on. */
let ears: { on: unknown; type: string; f: Heard }[] = [];
const listens = (on: object) =>
  Object.assign(on, {
    addEventListener: (type: string, f: Heard) => void (ears.some((x) => x.on === on && x.type === type && x.f === f) || ears.push({ on, type, f })),
    removeEventListener: (type: string, f: Heard) => void (ears = ears.filter((x) => !(x.on === on && x.type === type && x.f === f))),
  } satisfies Listens);

/** A root of an element's own, open: its nodes' parents end at it, and `host` is the element it is in. */
type FakeRoot = FakeNode & { host: FakeNode };
/** An element on the site's page, with a root of its own. */
export function elementWithRoot(): { host: FakeNode; root: FakeRoot; inside: FakeNode } {
  const doc = document as unknown as { createElement(name: string): FakeNode };
  const host = container();
  const root = listens(Object.assign(new FakeNode(document as never, "#document-fragment", 11), { host })) as FakeRoot;
  const inside = root.appendChild(doc.createElement("div"));
  return { host, root, inside };
}

const top = (n: FakeNode): FakeNode => (n.parentNode ? top(n.parentNode) : n);
const outOf = (n: FakeNode): FakeNode | undefined => (n as Partial<FakeRoot>).host;
/** `of` as whoever stands in `root` sees it: itself, or the element whose root holds it. */
const seenFrom = (root: FakeNode, of: FakeNode): FakeNode => {
  const its = top(of);
  const host = outOf(its);
  return its === root || !host ? of : seenFrom(root, host);
};

type More = { relatedTarget?: FakeNode; composed?: boolean } & Record<string, unknown>;
/**
 * An event on `at`: heard in its own root first, then - where it leaves that root (`composed`: a press and a turn of the wheel do, a
 * scroll does not; nor does the pointer going from one node of a root to another of it) - on the document and the window, its target there
 * the element. What a listener did with it.
 */
export async function fire(type: string, at: FakeNode, more: More = {}): Promise<{ stopped: boolean }> {
  const { relatedTarget = null, composed = true, ...rest } = more;
  const path: unknown[] = [];
  for (let n: FakeNode | null | undefined = at; n; n = n.parentNode ?? (composed ? outOf(n) : undefined)) path.push(n);
  const outside = (document as unknown as { documentElement: FakeNode }).documentElement;
  const [own, done] = [top(at), { stopped: false }];
  const hear = (ons: unknown[], root: FakeNode) => {
    const target = seenFrom(root, at);
    const related = relatedTarget && seenFrom(root, relatedTarget);
    if (related && related === target && target !== at) return;
    const stop = () => (done.stopped = true);
    const e = { type, target, relatedTarget: related, composedPath: () => path, button: 0, clientX: 0, clientY: 0, pointerType: "mouse", preventDefault: () => undefined, stopPropagation: stop, stopImmediatePropagation: stop, ...rest };
    for (const x of [...ears]) if (ons.includes(x.on) && x.type === type && ears.includes(x)) x.f(e);
  };
  await act(async () => {
    if (own !== outside) hear([own], own);
    if (own === outside || composed) hear([window, document], outside);
  });
  return done;
}

type Props = Record<string, (e: unknown) => void>;
/** What React gave an element to do. */
export const does = (el: FakeNode): Props => (Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))?.[1] ?? {}) as Props;
const asks = { preventDefault: () => undefined, stopPropagation: () => undefined };

const roots: Root[] = [];
/** The browser stood in for, before each test; and put away after it (`away`). */
export function ready(): void {
  vi.useFakeTimers();
  ears = [];
  listens(window);
  listens(document);
  const box = { x: 0, y: 0, left: 0, top: 0, right: 40, bottom: 20, width: 40, height: 20 };
  Object.assign(FakeNode.prototype, {
    getBoundingClientRect: () => box,
    querySelector: () => null,
    querySelectorAll: () => [],
    select: () => undefined,
    offsetWidth: box.width,
    offsetHeight: box.height,
    isConnected: true,
    getRootNode(this: FakeNode) {
      const t = top(this);
      return outOf(t) ? t : document;
    },
    closest(this: FakeNode, selector: string) {
      const name = /^\[([\w-]+)\]$/.exec(selector)?.[1];
      const from = (n: FakeNode | null): FakeNode | null => (!n || !name || n.hasAttribute(name) ? n : from(n.parentElement));
      return name ? from(this) : null;
    },
  });
  Object.assign((document as unknown as { documentElement: FakeNode }).documentElement, { classList: { toggle: () => undefined, remove: () => undefined } });
  Object.assign(window, { innerWidth: 800, innerHeight: 600, setTimeout, clearTimeout, setInterval, clearInterval });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
}
export async function away(): Promise<void> {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  const body = document.body as unknown as FakeNode;
  for (const n of [...body.childNodes]) body.removeChild(n);
  vi.useRealTimers();
  vi.unstubAllGlobals();
}

/** Something mounted in `at`: a place on the document's body, where none is given. */
export async function mounted(what: ReactElement, at: FakeNode = container()): Promise<FakeNode> {
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () => root.render(what));
  return at;
}

const byRole = (at: FakeNode, role: string) => at.all("div").find((d) => d.getAttribute("role") === role);
const steps: UndoDoc = {
  undo: () => undefined,
  redo: () => undefined,
  travel: () => undefined,
  subscribe: () => () => undefined,
  history: () => ({ undoDepth: 1, redoDepth: 0 }),
  steps: () => ({ back: [{ label: "Move" }], forward: [] }),
} as unknown as UndoDoc;
const field = createRef<HTMLElement>();
const canvas = { current: new FakeNode(document as never, "div") as unknown as HTMLElement };
const nothing = () => undefined;

/** A kind of overlay: what is drawn, how it is opened there, and the element that is laid over the page, found from what holds it. */
export type Overlay = { name: string; what: (closed: () => void) => ReactElement; open?: (at: FakeNode) => Promise<unknown>; laid: (over: FakeNode) => FakeNode | undefined };

/** Those put in the layer over the page. */
export const OVER: Overlay[] = [
  { name: "a card's menu", what: (closed) => <CardMenu at={{ x: 10, y: 10, byKey: false }} label="Style" items={[{ name: "Rename", run: nothing }]} onClose={closed} />, laid: (o) => byRole(o, "menu") },
  {
    name: "a pull-down's list",
    what: () => <Select label="Size" value="a" options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} onChange={nothing} />,
    open: (at) => act(async () => does(at.all("button")[0]).onClick({})),
    laid: (o) => byRole(o, "listbox"),
  },
  { name: "what a number field takes", what: () => <Takes field={field} refused said="From 1 to 9" />, laid: (o) => byRole(o, "status") },
  {
    name: "an icon's name",
    what: () => (
      <>
        <button data-tip="Benzene" />
        <IconTips />
      </>
    ),
    open: async (at) => {
      await fire("pointerover", at.all("button")[0]);
      await act(async () => void vi.advanceTimersByTime(ICON_TIP_REST_MS));
    },
    laid: (o) => byRole(o, "tooltip"),
  },
  {
    name: "a style's card carried",
    what: () => <StylePicker3D choice={DEFAULT_STYLE_3D_CHOICE} style={{} as never} editing="" onEdit={nothing} onChange={nothing} />,
    open: async (at) => {
      const other = styles3d(DEFAULT_STYLE_3D_CHOICE).find((s) => s.id !== DEFAULT_STYLE_3D_CHOICE.primary && s.id !== DEFAULT_STYLE_3D_CHOICE.secondary)!;
      const card = at.all("div").find((d) => d.getAttribute("role") === "listitem" && d.getAttribute("aria-label") === other.name)!;
      await act(async () => does(card).onPointerDown({ ...asks, button: 0, clientX: 5, clientY: 5, currentTarget: card }));
      await fire("pointermove", card, { clientX: 90, clientY: 90 });
    },
    laid: (o) => o.all("div").find((d) => /^fixed z-50 pointer-events-none/.test(d.className)),
  },
  { name: "what is opened over a canvas", what: () => <OverCanvas over={canvas} shown><b /></OverCanvas>, laid: (o) => o.all("b")[0]?.parentNode ?? undefined },
  { name: "a question", what: () => <QuestionLayer><b /></QuestionLayer>, laid: (o) => o.all("b")[0]?.parentNode ?? undefined },
];

/** The title bar's own: the app's window's, whatever page is in it. */
export const TITLE_BAR: Overlay[] = [
  { name: "Undo's history", what: () => <UndoButton doc={steps} />, open: (at) => act(async () => does(at.all("button")[0]).onContextMenu(asks)), laid: (o) => byRole(o, "menu") },
  { name: "Save's menu", what: () => <SaveButton open={nothing} />, open: (at) => act(async () => does(at.all("button")[0]).onContextMenu(asks)), laid: (o) => byRole(o, "menu") },
];

/** Those drawn where they are asked for, inside the page, that a press elsewhere closes. */
export const IN_PLACE: Overlay[] = [
  { name: "a rectangle's corners", what: (closed) => <CornersCard now={0} most={9} rounded={4} onCorners={nothing} x={0} y={0} within={{ width: 800, height: 600 }} onClose={closed} />, laid: (o) => o.all("input")[0] },
  { name: "a question over the canvas", what: (closed) => <AskCard id="ask" title="Which?" plain={{ label: "No", on: nothing }} main={{ label: "Yes", on: nothing }} onLetGo={closed}>Words</AskCard>, laid: (o) => o.all("button")[0] },
];

/** Those that close by themselves, with nobody told: open while `laid` finds it. */
export const BY_THEMSELVES: Overlay[] = [
  {
    name: "a molecule's magnifications",
    what: () => <MagnifiedMark k={1} onSet={nothing} />,
    open: async (at) => {
      const mark = at.all("button")[0];
      const e = { ...asks, button: 0, pointerId: 1, clientX: 0, clientY: 0, currentTarget: Object.assign(mark, { setPointerCapture: nothing, releasePointerCapture: nothing }), target: mark };
      await act(async () => does(mark).onPointerDown(e));
      await act(async () => does(mark).onPointerUp(e));
    },
    laid: (o) => o.all("button")[1],
  },
  {
    name: "the typefaces",
    what: () => <TypefacePicker value="Arimo" suggested={["Arimo"]} label="Typeface" onChange={nothing} />,
    open: (at) => act(async () => does(at.all("button")[0]).onClick({ ...asks, currentTarget: at.all("button")[0] })),
    laid: (o) => o.all("input")[0],
  },
];
