// A page in an element has a root of its own, and what listens on the window or the document is told of a press in it as one on the element:
// what was pressed is asked by `heardAt` (lib/page/heardAt), what has the keys by the page's host, what lies at a point by `topmostAt`
// (lib/page/host). Read from the source of all an element's page runs on, so that no new one asks the plain way unseen; and the watches put
// on the window are told of a press as the browser tells them. (docs/ARCHITECTURE.md, *Where a page hears its keys*.)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { gestureStep } from "../../lib/doc/document";
import { topmostAt } from "../../lib/page/host";
import { createWorkspaceDocument } from "../../ui/features/Workspace/document";
import { PAGE_TOUCH } from "../../ui/features/Workspace/components/pageTouches";
import { watchReleases } from "../../ui/features/Workspace/store/gesture";
import { watchPressSteps } from "../../ui/features/Workspace/store/pressStep";
import { tellCtrlPresses } from "../../ui/features/Workspace/utils/ctrlPress";
import { askedOutside } from "../../testing/heardOutside";
import { reached, SRC } from "../../testing/importsReached";
import { measured } from "../../testing/timeouts";

/** The few listeners on the window or the document that may ask an event for its target, each with its reason. */
const MAY_ASK: Record<string, string> = {
  "lib/drop.ts: !e.relatedTarget": "whether a drag has left the window: nothing is gone to then, in the page or out of it",
  "ui/features/Workspace/components/EmptyPageLine.tsx: !e.relatedTarget": "whether the pointer has left the window, likewise",
  "ui/features/Workspace/components/pageTouches.ts: onPage(e.target)": "put on the window by the app alone (touchesFirst), which it must import nothing for; an element's are put on its page itself, in its root (editor.tsx)",
};
/** The listeners there that the reader cannot follow, each with what it does with its event. */
const NOT_READ: Record<string, string> = {
  'lib/drop.ts: document.addEventListener("dragstart", own.started, true)': "asks its event nothing",
  'lib/drop.ts: document.addEventListener("dragstart", own.settled)': "asks whether the drag was prevented",
  'lib/drop.ts: document.addEventListener("dragend", own.ended, true)': "asks its event nothing",
  'ui/features/Workspace/QuickAdd.tsx: window.addEventListener("pointerdown", outside, true)': "`quickAddLeaves`, which asks by `heardAt`",
  'ui/features/Workspace/pageGl/runningTick.ts: document.addEventListener("visibilitychange", changed)': "asks its event nothing",
  "ui/features/TextEditor/typingField.ts: target.addEventListener(type, f as EventListener)": "put on the field typed in, never on the window",
};
/** The places that ask the document itself for what has the keys, or for what lies at a point. */
const OF_THE_DOCUMENT: Record<string, string> = {
  "lib/page/host.ts": "the app's own host, and the way of asking in any root",
  "lib/drop.ts": "a drag the desktop's own window took, of which a site's page is told nothing",
  "ui/features/Workspace/presenting/Presenter.tsx": "asked where the page is the app's window",
  "web/workspace/element.ts": "whether anything on the site's page has the keys",
  "web/workspace/editor.tsx": "whether anything on the site's page has the keys",
};

const page = () => reached("web/workspace/meno-workspace.ts", () => false).modules.filter((m) => /\.tsx?$/.test(m));

describe("what an element's page listens to outside its own root", () => {
  it("asks for what was pressed as it is told right", () => {
    const seen = page().map((m) => askedOutside(m));
    expect([...new Set(seen.flatMap((s) => s.asks))].sort()).toEqual(Object.keys(MAY_ASK).sort());
    expect([...new Set(seen.flatMap((s) => s.unread))].sort()).toEqual(Object.keys(NOT_READ).sort());
  }, measured(3_000));

  it("asks its own root for what has the keys, and for what lies at a point", () => {
    const asks = page().filter((m) => /^(?!\s*(\/\/|\*|\/\*)).*\bdocument\.(activeElement|elements?FromPoint)\b/m.test(readFileSync(join(SRC, m), "utf8")));
    expect(asks.sort()).toEqual(Object.keys(OF_THE_DOCUMENT).sort());
  }, measured(1_500));

  it.each([
    ["written in place", 'window.addEventListener("pointerdown", (e) => shut(e.target))'],
    ["named", 'const onDown = (e: PointerEvent) => { if (e.target === dom) go(); };\nwindow.addEventListener("pointerdown", onDown, true)'],
    ["by another name", 'function onDown(ev: Event) { const e = ev as PointerEvent; if (dom.contains(e.target as Node)) go(); }\ndocument.addEventListener("pointerdown", onDown)'],
    ["handed on", 'const over = (e: { target: EventTarget | null }) => e.target === dom;\nconst onUp = (e: PointerEvent) => { if (over(e)) go(); };\nwindow.addEventListener("pointerup", onUp, true)'],
    ["taken apart", 'const onOut = ({ relatedTarget }: PointerEvent) => go(relatedTarget);\nwindow.addEventListener("pointerout", onOut)'],
    ["one of a list, on what is given as the window", 'function watch(win: EventTarget) { const down = (e: Event) => go(e.target); const on = [["pointerdown", down]] as const; for (const [type, heard] of on) win.addEventListener(type, heard, { capture: true }); }'],
  ])("is found out where it asks the plain way: %s", (_, text) => {
    expect(askedOutside("made.tsx", text).asks).toHaveLength(1);
  });

  it.each([
    ["by `heardAt`", 'window.addEventListener("pointerdown", (e) => { if (heardAt(e) === dom) go(); })'],
    ["on the page's host, which is in its root", 'function keys(host: Host) { host.addEventListener("keydown", (e) => go(e.target)); }'],
    ["on a part of the page", 'const el = ref.current;\nel.addEventListener("pointerdown", (e) => go(e.target))'],
  ])("is let be: %s", (_, text) => {
    expect(askedOutside("made.tsx", text)).toEqual({ asks: [], unread: [] });
  });
});

describe("the watches on the window, told of a press in an element's own root", () => {
  /** What was pressed, a part of the page marked as it is; and the element, which the window is told of. */
  const part = Object.assign(new EventTarget(), { nodeType: 1, isConnected: true, closest: (asked: string) => (asked === `[${PAGE_TOUCH}]` ? part : null) }) as unknown as Element;
  const element = Object.assign(new EventTarget(), { nodeType: 1, isConnected: true, closest: () => null }) as unknown as Element;
  const told = (type: string, more: object = {}) => {
    const e = new Event(type, { cancelable: true });
    const says = { target: element, composedPath: () => [part, element], pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1, ctrlKey: false, clientX: 0, clientY: 0, ...more };
    for (const [key, value] of Object.entries(says)) Object.defineProperty(e, key, { value, configurable: true });
    return e;
  };

  it("take a Mac's press with Ctrl on the page for the right one", () => {
    const win = new EventTarget();
    const off = tellCtrlPresses(win);
    const e = told("pointerdown", { ctrlKey: true }) as PointerEvent;
    win.dispatchEvent(e);
    off();
    expect([e.button, e.buttons, e.ctrlKey]).toEqual([2, 2, false]);
  });

  it("end a press let go where nothing heard it on what it began on", () => {
    const win = new EventTarget();
    const ended: unknown[] = [];
    for (const [name, at] of [["part", part], ["element", element]] as const) at.addEventListener("pointerup", () => ended.push(name));
    const off = watchReleases(win, () => new Event("pointerup"));
    win.dispatchEvent(told("pointerdown"));
    win.dispatchEvent(told("pointermove", { buttons: 0 }));
    off();
    expect(ended).toEqual(["part"]);
  });

  it("know a press on the page for one, which leaves no step where it changed nothing", () => {
    vi.useFakeTimers();
    try {
      const doc = createWorkspaceDocument();
      const win = new EventTarget();
      const watch = watchPressSteps(doc, { win, page: win });
      const step = (x: number) => doc.edit("move", (d) => ({ ...d, nextId: x }), gestureStep("drag"));
      const was = doc.getState().nextId;
      win.dispatchEvent(told("pointerdown"));
      step(was + 1);
      step(was);
      win.dispatchEvent(told("pointerup", { buttons: 0 }));
      vi.runAllTimers();
      watch.off();
      expect(doc.history().undoDepth).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

it("what lies topmost at a point is asked of the root a part is in, and of the document where it says none", () => {
  const [inside, outside] = [{}, {}] as Element[];
  vi.stubGlobal("document", { elementFromPoint: () => outside });
  try {
    expect(topmostAt({ getRootNode: () => ({ elementFromPoint: () => inside }) } as never, 1, 2)).toBe(inside);
    expect(topmostAt({} as Element, 1, 2)).toBe(outside);
  } finally {
    vi.unstubAllGlobals();
  }
});
