import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";
import { escapeLeftForColumn, escapeLeftForPanel, sendEscape, shutColumnOnceHeard, shutPanelOnceHeard } from "./columnEscape";

const A4: [number, number] = [595, 842];
const nobodyAsks = () => false;

/** A workspace with a PDF read in the column. */
function reading() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().addPdfs([{ name: "paper.pdf", sha256: "b".repeat(64), pages: [A4, A4] }], { x: 0, y: 0 });
  store.getState().readPdf(1);
  return store;
}

/** An Escape as the window hands it on, once everything has heard it. */
const escape = (over: Partial<{ target: unknown; defaultPrevented: boolean; key: string }> = {}) => ({
  key: "Escape",
  target: {},
  defaultPrevented: false,
  ...over,
});

/** Runs what is asked for later at once. */
const now = (go: () => void) => go();

describe("Escape and the column", () => {
  it("shuts the column reading a PDF, as its Hide does - the PDF kept, going back to the page", () => {
    const store = reading();
    expect(store.getState().textsOpen).toBe(true);
    shutColumnOnceHeard(escape(), store, now, nobodyAsks);
    expect(store.getState().textsOpen).toBe(false);
    expect(store.getState().pdfs).toHaveLength(1);
  });

  it("is asked only once the key has gone round the window: a card that took it in between keeps the column open", () => {
    const store = reading();
    const e = escape();
    let later: (() => void) | null = null;
    shutColumnOnceHeard(e, store, (go) => (later = go), nobodyAsks);
    // (heard first by the workspace: nothing shut yet)
    expect(store.getState().textsOpen).toBe(true);
    // (a card over the page, hearing it after, takes it)
    e.defaultPrevented = true;
    later!();
    expect(store.getState().textsOpen).toBe(true);
  });

  it("leaves the column open for what is smaller: a text field's Escape, a gesture under way, the search, the column filling the workspace, a question", () => {
    const store = reading();
    const s = () => store.getState();
    expect(escapeLeftForColumn(escape({ target: { tagName: "INPUT", type: "text" } }), s(), nobodyAsks)).toBe(false);
    expect(escapeLeftForColumn(escape({ target: { tagName: "TEXTAREA" } }), s(), nobodyAsks)).toBe(false);
    expect(escapeLeftForColumn(escape({ defaultPrevented: true }), s(), nobodyAsks)).toBe(false);
    expect(escapeLeftForColumn(escape({ key: "Enter" }), s(), nobodyAsks)).toBe(false);
    expect(escapeLeftForColumn(escape(), s(), () => true)).toBe(false);
    store.setState({ columnFilled: true });
    expect(escapeLeftForColumn(escape(), s(), nobodyAsks)).toBe(false);
    store.setState({ columnFilled: false, moveDrag: { ...s().moveDrag, active: true } });
    expect(escapeLeftForColumn(escape(), s(), nobodyAsks)).toBe(false);
    store.setState({ moveDrag: { ...s().moveDrag, active: false } });
    expect(escapeLeftForColumn(escape(), s(), nobodyAsks)).toBe(true);
  });

  it("never shuts the column on an Escape Meno sent itself - a gesture let go by an undo, the window left, a pinch - only the chemist's own key", () => {
    const store = reading();
    // (a page's window, and its keys, as made here: no page under the tests)
    const page = new EventTarget();
    const key = () => Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" });
    const heard: Event[] = [];
    page.addEventListener("keydown", (e) => heard.push(e));
    sendEscape(page, key);
    expect(heard).toHaveLength(1);
    shutColumnOnceHeard(heard[0] as unknown as Parameters<typeof shutColumnOnceHeard>[0], store, now, nobodyAsks);
    expect(store.getState().textsOpen).toBe(true);
    // (the same key made by anything else - a test's, untrusted as Meno's are - is the chemist's)
    shutColumnOnceHeard(key(), store, now, nobodyAsks);
    expect(store.getState().textsOpen).toBe(false);
  });

  it("never shuts the column on an Escape pressed while a gesture is under way, even one the gesture's end has cleared by the time it is asked", () => {
    const store = reading();
    // (ink being drawn as the key is pressed - no Escape of its own: the gesture ends, as Escape and a lost gesture end it, before the column is asked)
    store.setState({ inkDraft: { points: [] } as never });
    let later: (() => void) | null = null;
    shutColumnOnceHeard(escape(), store, (go) => (later = go), nobodyAsks);
    store.setState({ inkDraft: null });
    expect(later).toBeNull();
    expect(store.getState().textsOpen).toBe(true);
  });

  it("does nothing with the column shut", () => {
    const store = reading();
    store.getState().closeTexts();
    expect(escapeLeftForColumn(escape(), store.getState(), nobodyAsks)).toBe(false);
  });
});

describe("Escape and the Styles panel beside the canvas", () => {
  const plain = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return store;
  };

  it("shuts the panel, as its close button does, once the key has gone round the window", () => {
    const store = plain();
    let shut = 0;
    let later: (() => void) | null = null;
    shutPanelOnceHeard(escape(), store, () => shut++, (go) => (later = go), nobodyAsks);
    expect(shut).toBe(0);
    later!();
    expect(shut).toBe(1);
  });

  it("leaves it open for what is smaller: a text field's Escape, a card that took the key, a question, a gesture, words being typed", () => {
    const store = plain();
    const s = () => store.getState();
    expect(escapeLeftForPanel(escape({ target: { tagName: "INPUT", type: "text" } }), s(), false, nobodyAsks)).toBe(false);
    expect(escapeLeftForPanel(escape({ defaultPrevented: true }), s(), false, nobodyAsks)).toBe(false);
    expect(escapeLeftForPanel(escape({ key: "Enter" }), s(), false, nobodyAsks)).toBe(false);
    expect(escapeLeftForPanel(escape(), s(), false, () => true)).toBe(false);
    store.setState({ moveDrag: { ...s().moveDrag, active: true } });
    expect(escapeLeftForPanel(escape(), s(), false, nobodyAsks)).toBe(false);
    store.setState({ moveDrag: { ...s().moveDrag, active: false } });
    expect(escapeLeftForPanel(escape(), s(), false, nobodyAsks)).toBe(true);
  });

  it("lets a selection go first, and leaves the column its turn where both are open", () => {
    const store = plain();
    let shut = 0;
    store.getState().selectAll();
    store.setState({ chosen3d: { id: 1, atoms: [], bonds: [] } });
    shutPanelOnceHeard(escape(), store, () => shut++, now, nobodyAsks);
    expect(shut).toBe(0);
    store.setState({ chosen3d: null });
    store.setState({ textsOpen: true });
    expect(escapeLeftForPanel(escape(), store.getState(), false, nobodyAsks)).toBe(false);
  });

  it("never shuts on an Escape Meno sent itself", () => {
    const store = plain();
    let shut = 0;
    const page = new EventTarget();
    const heard: Event[] = [];
    page.addEventListener("keydown", (e) => heard.push(e));
    sendEscape(page, () => Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" }));
    shutPanelOnceHeard(heard[0] as unknown as Parameters<typeof shutPanelOnceHeard>[0], store, () => shut++, now, nobodyAsks);
    expect(shut).toBe(0);
  });
});
