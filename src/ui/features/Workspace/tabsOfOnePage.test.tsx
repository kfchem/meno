/**
 * The app's window: one page of Meno, its tabs in it. What is said in its corner, where its corner is, its menu for words, the atoms a
 * card points at and what a drag let go was refused are one each for all its tabs, and stay as another tab comes to the front.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOTICE_MS, noticesWith, useNotices } from "../../notices";
import { CORNER_GAP, usePageCorner } from "../../pageCorner";
import { usePresentingWindow } from "../../presenting";
import { useTextMenu, type TextMenuTarget } from "../TextEditor/textMenu";
import { useMarkedHere, useProtonationMark } from "./chem/protonate";
import { mountedOn } from "./components/pageMounted.fixture";
import { createWorkspaceDocument } from "./document";
import { followPageEdge } from "./followPageEdge";
import { sayNotIn } from "./presenting/notInSaid";
import { connectStoreToDocument, EditorProvider, storeOf, useEditorStore } from "./store";
import { sayDropRefused, useDropSaid } from "./utils/dropSaid";

/** A tab's workspace. */
const tab = () => {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
};

/** Types `label`, which is refused, on an atom of its own in a workspace: said of it (store/slices/uiSlice). */
function refusedLabel({ store }: ReturnType<typeof tab>, label = "CrO5") {
  const st = store.getState();
  const id = st.addAtom(0, 0, "C");
  st.beginLabelEdit(id, "");
  st.setLabelEditValue(label);
  st.commitLabelEdit(label);
}

const front = (id: string | null) => useNotices.setState({ front: id });
const all = () => useNotices.getState().notices.map((n) => [n.of, n.title]);
const seen = () => noticesWith(useNotices.getState().notices, useNotices.getState().front).map((n) => n.title);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  usePresentingWindow.setState({ on: false });
  for (const n of useNotices.getState().notices) useNotices.getState().dismiss(n.id);
  front(null);
  useProtonationMark.getState().mark(null);
  useTextMenu.getState().close();
  usePageCorner.setState({ right: CORNER_GAP, of: null, under: null });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a notice of one tab's workspace", () => {
  it("is of the tab in front as it is said, unseen with another in front, there again with its own, and gone as it is closed", () => {
    const one = tab();
    front("tab 1");
    refusedLabel(one);
    sayNotIn("Not in the SVG", "A text on the page.", { stays: true });
    expect(all()).toEqual([["tab 1", "Not read"], ["tab 1", "Not in the SVG"]]);
    front("tab 2");
    expect(seen()).toEqual([]);
    expect(all()).toHaveLength(2);
    front("tab 1");
    expect(seen()).toEqual(["Not read", "Not in the SVG"]);
    useNotices.getState().closed("tab 1");
    expect(all()).toEqual([]);
  });

  it("has its while out with another tab in front; one that stays, stays", () => {
    front("tab 1");
    refusedLabel(tab());
    sayNotIn("Not in the SVG", "A text on the page.", { stays: true });
    front("tab 2");
    vi.advanceTimersByTime(NOTICE_MS - 1);
    expect(all()).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(all()).toEqual([["tab 1", "Not in the SVG"]]);
  });

  it("waits while a talk is given in the window, whichever tab gives it, and has its whole while once it ends", () => {
    front("tab 1");
    usePresentingWindow.setState({ on: true });
    refusedLabel(tab());
    front("tab 2");
    refusedLabel(tab());
    vi.advanceTimersByTime(NOTICE_MS * 2);
    expect(all()).toEqual([]);
    usePresentingWindow.setState({ on: false });
    expect(all()).toEqual([["tab 1", "Not read"], ["tab 2", "Not read"]]);
    vi.advanceTimersByTime(NOTICE_MS - 1);
    expect(all()).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(all()).toEqual([]);
    // (a second talk: held again)
    usePresentingWindow.setState({ on: true });
    refusedLabel(tab());
    expect(all()).toEqual([]);
    usePresentingWindow.setState({ on: false });
    expect(all()).toEqual([["tab 2", "Not read"]]);
  });
});

describe("what the tabs of a window share", () => {
  it("is one for the window's own parts and for every tab's workspace mounted in it", async () => {
    const [one, two] = [tab(), tab()];
    const heard: Record<string, unknown[]> = {};
    const Reads = ({ who }: { who: string }) => {
      const notices = useNotices((s) => s.notices).map((n) => n.title);
      const right = usePageCorner((s) => s.right);
      const menu = useTextMenu((s) => s.at?.x ?? null);
      const mark = useProtonationMark((s) => s.marked?.id ?? null);
      const drop = useDropSaid();
      heard[who] = [notices, right, menu, mark, drop.said, drop.on === one.store];
      return null;
    };
    const Tab = () => <Reads who={useEditorStore() === one.store ? "one" : "two"} />;
    const page = await mountedOn(() => (
      <>
        <Reads who="window" />
        <EditorProvider tabId="tab 1" document={one.doc}><Tab /></EditorProvider>
        <EditorProvider tabId="tab 2" document={two.doc}><Tab /></EditorProvider>
      </>
    ));
    const stop = vi.fn();
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect = stop; });
    vi.stubGlobal("window", { innerWidth: 1280, addEventListener: () => undefined, removeEventListener: () => undefined });
    const asked = useDropSaid.getState().asked;
    let letGo = () => {};
    await page.does(() => {
      front("tab 1");
      refusedLabel(one);
      letGo = followPageEdge("tab 1", { getBoundingClientRect: () => ({ left: 0, right: 1000 }) } as Element, one.store);
      useTextMenu.getState().open(7, 8, {} as TextMenuTarget);
      useProtonationMark.getState().mark({ id: 5, atoms: [1], on: one.store });
      sayDropRefused(one.store, "Refused.");
    });
    const same = [["Not read"], 292, 7, 5, "Refused.", true];
    expect(heard).toEqual({ window: same, one: same, two: same });
    expect(useDropSaid.getState().asked).toBe(asked + 1);
    // (another tab in front: the corner let go of, the rest as it was)
    await page.does(() => {
      front("tab 2");
      letGo();
    });
    const after = [["Not read"], CORNER_GAP, 7, 5, "Refused.", true];
    expect(heard).toEqual({ window: after, one: after, two: after });
    expect(stop).toHaveBeenCalledTimes(1);
    await page.unmount();
  });

  it("the atoms a card points at are lit in its own tab alone: a molecule of the same number in another is another molecule", async () => {
    const [one, two] = [tab(), tab()];
    const lit: Record<string, unknown> = {};
    const Tab = ({ who }: { who: string }) => {
      lit[who] = useMarkedHere(useEditorStore())?.atoms ?? null;
      return null;
    };
    const page = await mountedOn(() => (
      <>
        <EditorProvider tabId="tab 1" document={one.doc}><Tab who="one" /></EditorProvider>
        <EditorProvider tabId="tab 2" document={two.doc}><Tab who="two" /></EditorProvider>
      </>
    ));
    await page.does(() => useProtonationMark.getState().mark({ id: 1, atoms: [0, 2], on: one.store }));
    expect(lit).toEqual({ one: [0, 2], two: null });
    await page.does(() => useProtonationMark.getState().mark({ id: 1, atoms: [3], on: two.store }));
    expect(lit).toEqual({ one: null, two: [3] });
    await page.unmount();
  });
});
