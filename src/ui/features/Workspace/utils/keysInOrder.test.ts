import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isTextTarget } from "../../../../lib/doc/shortcuts";
import { arrowFrom } from "../components/arrowFrom";
import { typedIntoField } from "../components/pageField";
import { typing } from "../components/pressHeld";
import { shapeFrom } from "../components/shapeFrom";
import { tableFrom } from "../components/tableFrom";
import { followPress } from "../conversation/followPress";
import { createWorkspaceDocument } from "../document";
import { typedIntoQuickAdd } from "../quickAddLeave";
import { connectStoreToDocument, createEditorStore, type EditorStore } from "../store";
import { dragAtom } from "./dragAtom";
import { dragBond } from "./dragBond";
import { dragSelection } from "./dragSelection";
import { holdOrMove } from "./holdPress";
import { typedIn } from "./quickAddList";

// The keys of a gesture on the page: put on the window as the gesture begins, in their turn among the others there and with the same
// flags, and all taken off as it ends; and what counts as typing, place by place, where the places do not all say the same.

type On = { type: string; f: unknown; capture: boolean; passive?: boolean };
const was = (globalThis as { window?: unknown }).window;
let on: On[] = [];
let w: EventTarget;
beforeEach(() => {
  vi.useFakeTimers();
  on = [];
  w = new EventTarget();
  const add = w.addEventListener.bind(w);
  const take = w.removeEventListener.bind(w);
  const opts = (o: unknown) => (typeof o === "object" && o ? (o as AddEventListenerOptions) : { capture: !!o });
  w.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => {
    const { capture = false, passive } = opts(o);
    on.push({ type, f, capture, ...(passive != null ? { passive } : {}) });
    add(type, f, opts(o));
  };
  w.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => {
    const { capture = false } = opts(o);
    on = on.filter((l) => l.type !== type || l.f !== f || l.capture !== capture);
    take(type, f, opts(o));
  };
  Object.assign(w, {
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
    clearTimeout: (t: number) => clearTimeout(t),
    requestAnimationFrame: (f: () => void) => setTimeout(f, 16),
    cancelAnimationFrame: (t: number) => clearTimeout(t),
  });
  (globalThis as { window?: unknown }).window = w;
});
afterEach(() => {
  vi.useRealTimers();
  (globalThis as { window?: unknown }).window = was;
});

const NO_KEYS = { shiftKey: false, altKey: false, metaKey: false, ctrlKey: false };
const event = (type: string, more: object = {}) => Object.assign(new Event(type, { cancelable: true }), NO_KEYS, { pointerId: 1, button: 0, buttons: 1, clientX: 300, clientY: 0 }, more) as unknown as PointerEvent;
const toWorld = (x: number, y: number) => ({ x: x / 100, y: -y / 100 });
const press = { pointerId: 1, clientX: 0, clientY: 0 };

/** Ethane on a page, its first atom and bond, and nothing listening yet. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const a = store.getState().addAtom(0, 0, "C");
  store.getState().addAtomBonded(a, 1.5, 0);
  store.getState().clearSel();
  on = [];
  return { store, atom: a, bond: store.getState().model.bonds[0].id };
}

const KEYS = /^(key|wheel|blur|focus)/;
const heard = () => on.filter((l) => KEYS.test(l.type)).map((l) => `${l.type}${l.capture ? " first" : ""}${l.passive != null ? ` passive=${l.passive}` : ""}`);

type Way = { name: string; keys: string[]; begin: (p: ReturnType<typeof page>) => void; busy: (store: EditorStore) => boolean };
const WAYS: Way[] = [
  { name: "an atom dragged", keys: ["keydown first", "keyup first"], begin: ({ store, atom }) => dragAtom(store, toWorld, atom, { x: 0, y: 0 }, event("pointermove"), () => {}), busy: (s) => s.getState().moveDrag.active },
  { name: "a bond dragged", keys: ["keydown first", "keyup first"], begin: ({ store, bond }) => dragBond(store, toWorld, bond, { x: 75, y: 0 }, event("pointermove"), () => {}), busy: (s) => s.getState().moveDrag.active },
  { name: "an arrow drawn", keys: ["keydown first"], begin: ({ store }) => (arrowFrom(store, press, { x: 0, y: 0 }, toWorld), void w.dispatchEvent(event("pointermove"))), busy: (s) => !!s.getState().arrowDraft },
  { name: "a shape drawn", keys: ["keydown first", "keyup first"], begin: ({ store }) => (shapeFrom(store, press, { x: 0, y: 0 }, "rect", toWorld), void w.dispatchEvent(event("pointermove"))), busy: (s) => !!s.getState().shapeDraft },
  { name: "a table put down", keys: ["keydown first", "keyup first"], begin: ({ store }) => (tableFrom(store, press, toWorld), void w.dispatchEvent(event("pointermove"))), busy: (s) => !!s.getState().tableDraft },
];

describe("the keys of a gesture", () => {
  for (const { name, keys, begin, busy } of WAYS) {
    it(`${name}: heard first, in its turn - after what was there, before what comes later - and taken off by Escape`, () => {
      const p = page();
      const seen: string[] = [];
      w.addEventListener("keydown", () => void seen.push(`there before: ${busy(p.store) ? "under way" : "over"}`), true);
      const mine = on.length;
      begin(p);
      expect(on.slice(mine).filter((l) => KEYS.test(l.type)).map((l) => `${l.type}${l.capture ? " first" : ""}`)).toEqual(keys);
      w.addEventListener("keydown", () => void seen.push(`come later: ${busy(p.store) ? "under way" : "over"}`), true);
      w.dispatchEvent(event("keydown", { key: "Escape" }));
      expect(seen).toEqual(["there before: under way", "come later: over"]);
      w.dispatchEvent(event("pointerup"));
      expect(heard()).toEqual(["keydown first", "keydown first"]);
    });
  }

  it("what is selected dragged: the guides' Escape before the drag's own, both gone after", () => {
    const { store, atom } = page();
    store.getState().selectStructure(atom);
    dragSelection(store, toWorld, { x: 0, y: 0 }, () => {});
    expect(heard()).toEqual(["keydown first", "keydown first", "keyup first"]);
    w.dispatchEvent(event("keydown", { key: "Escape" }));
    w.dispatchEvent(event("pointerup"));
    expect(on).toEqual([]);
  });

  it("a press held or followed hears the window left, after all, and nothing once it is over", () => {
    const { store, atom } = page();
    const end = holdOrMove(store, toWorld, { ...press, pointerType: "mouse", buttons: 1 } as never, { kind: "atom", id: atom } as never, { moved: () => {}, click: () => {} });
    expect(heard()).toEqual(["blur"]);
    end();
    expect(heard()).toEqual([]);
    followPress({ x: 0, y: 0 }, (e) => ({ x: e.clientX, y: e.clientY }), { move: () => {}, end: () => {} });
    expect(heard()).toEqual(["blur"]);
    w.dispatchEvent(new Event("blur"));
    expect(on).toEqual([]);
  });
});

describe("whether a key is typed into something", () => {
  // (a field, a text box, a list, words edited in place, words on the page typed through an element, a tag in small letters, a button, nothing)
  const AT = [{ tagName: "INPUT" }, { tagName: "TEXTAREA" }, { tagName: "SELECT" }, { tagName: "DIV", isContentEditable: true }, { tagName: "DIV", dataset: { textField: "" } }, { tagName: "input" }, { tagName: "BUTTON" }, null] as const;
  const says = (f: (t: never) => boolean) => AT.map((t) => (f(t as never) ? 1 : 0)).join("");
  it("is said by each place as it says it: they differ over a list, words on the page and small letters", () => {
    expect({
      typing: says(typing),
      typedIn: says(typedIn),
      typedIntoQuickAdd: says((t) => typedIntoQuickAdd({ key: "c", ctrlKey: false, metaKey: false, altKey: false, repeat: false, isComposing: false, keyCode: 67, target: t }, false) === null),
      typedIntoField: says(typedIntoField),
      isTextTarget: says(isTextTarget),
    }).toEqual({ typing: "11010000", typedIn: "11010000", typedIntoQuickAdd: "11010000", typedIntoField: "11111000", isTextTarget: "11111100" });
  });
});
