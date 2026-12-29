import { describe, expect, it } from "vitest";
import { heardTwice, PAGE_ITSELF, pageHasKeys, TWICE_MS, type Heard, type Twice } from "./spaceTwice";
import { pageFree } from "../hooks/useSpaceTwice";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";

const down = (at: number, more: Partial<Extract<Heard, { kind: "down" }>> = {}): Heard => ({ kind: "down", key: " ", repeat: false, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, at, ...more });
const up = (key = " "): Heard => ({ kind: "up", key });

/** Whether `heard`, one after another, end on a pair. */
function pair(...heard: Heard[]): boolean {
  let was: Twice = null;
  let twice = false;
  for (const h of heard) ({ twice, next: was } = heardTwice(was, h));
  return twice;
}

describe("Space pressed twice", () => {
  it("is two presses, its key up between them, the second within the interval of the first", () => {
    expect(pair(down(0), up(), down(TWICE_MS - 1))).toBe(true);
    expect(pair(down(0), up(), down(TWICE_MS))).toBe(true);
    // (too slow: the second is a first again)
    expect(pair(down(0), up(), down(TWICE_MS + 1))).toBe(false);
    expect(pair(down(0), up(), down(TWICE_MS + 1), up(), down(TWICE_MS + 100))).toBe(true);
    // (one press alone)
    expect(pair(down(0))).toBe(false);
  });

  it("is never a held key's repeats: no key up between, the repeats no presses", () => {
    expect(pair(down(0), down(30, { repeat: true }), down(60, { repeat: true }))).toBe(false);
    // (and without the repeat flag, still no key up between: no pair)
    expect(pair(down(0), down(100))).toBe(false);
    // (a repeat changes nothing of a pair begun)
    expect(pair(down(0), up(), down(100, { repeat: true }), down(200))).toBe(true);
  });

  it("starts over on another key or a press of the pointer between them", () => {
    expect(pair(down(0), up(), down(50, { key: "a" }), up("a"), down(100))).toBe(false);
    expect(pair(down(0), up(), { kind: "pointer" }, down(100))).toBe(false);
  });

  it("is no pair with a modifier held", () => {
    for (const held of ["ctrlKey", "metaKey", "altKey", "shiftKey"] as const) {
      expect(pair(down(0, { [held]: true }), up(), down(100, { [held]: true })), held).toBe(false);
      expect(pair(down(0), up(), down(100, { [held]: true })), held).toBe(false);
    }
  });

  it("a third press after a pair begins a new pair: it opens nothing on its own", () => {
    let was: Twice = null;
    const seen: boolean[] = [];
    for (const h of [down(0), up(), down(100), up(), down(200)]) {
      const r = heardTwice(was, h);
      was = r.next;
      if (h.kind === "down") seen.push(r.twice);
    }
    expect(seen).toEqual([false, true, false]);
  });
});

describe("the page having the keys", () => {
  /** An element as the window gives it: what `closest` finds of the selector (each part tried as a tag or an attribute). */
  const element = (tag: string, attrs: Record<string, string> = {}) => ({
    closest: (selector: string) =>
      selector.split(",").some((part) => {
        const s = part.trim();
        const attr = /^\[([a-z-]+)(?:=([a-z]+))?\]$/.exec(s);
        if (attr) return attr[1] in attrs && (attr[2] == null || attrs[attr[1]] === attr[2]);
        return s === tag || (s.startsWith(`${tag}[`) && s.slice(tag.length + 1, -1) in attrs);
      })
        ? { hasAttribute: (name: string) => name in attrs }
        : null,
  });

  it("is the window, its body or the canvas", () => {
    expect(pageHasKeys(null)).toBe(true);
    expect(pageHasKeys(element("body"))).toBe(true);
    expect(pageHasKeys(element("canvas"))).toBe(true);
    // (an element of a site's page, itself with the focus and marked as the page)
    expect(pageHasKeys(element("div", { tabindex: "-1", [PAGE_ITSELF]: "" }))).toBe(true);
  });

  it("is never a field with the caret, words typed on the page, a button, a reader or a card's choice", () => {
    expect(pageHasKeys(element("input"))).toBe(false);
    expect(pageHasKeys(element("textarea"))).toBe(false);
    expect(pageHasKeys(element("div", { "data-text-field": "" }))).toBe(false);
    expect(pageHasKeys(element("div", { contenteditable: "true" }))).toBe(false);
    expect(pageHasKeys(element("button"))).toBe(false);
    expect(pageHasKeys(element("div", { tabindex: "0" }))).toBe(false);
    expect(pageHasKeys(element("div", { role: "radio" }))).toBe(false);
  });

  it("is free only with nothing open over it and nothing typed on it", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    expect(pageFree(store.getState())).toBe(true);
    store.getState().setQuickAdd({ at: { x: 0, y: 0 }, x: 10, y: 10, within: { width: 800, height: 600 }, typed: true });
    expect(pageFree(store.getState())).toBe(false);
    store.getState().setQuickAdd(null);
    store.getState().setCaptionEdit({ id: null, at: { x: 0, y: 0 } });
    expect(pageFree(store.getState())).toBe(false);
  });
});
