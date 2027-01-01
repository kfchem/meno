/**
 * Two pages of Meno in one window (ui/page), as two elements in a site's page: what one says in its corner, where its corner is, its menu
 * for words, the atoms its card points at and what was refused on it are not the other's, nor the app's window's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOTICE_MS, useNotices } from "../../notices";
import { CORNER_GAP, usePageCorner } from "../../pageCorner";
import { usePresentingWindow } from "../../presenting";
import { Page, PageContext, pageOf, perPage, usePage } from "../../page";
import { useTextMenu, type TextMenuTarget } from "../TextEditor/textMenu";
import { useProtonationMark } from "./chem/protonate";
import { mountedOn } from "./components/pageMounted.fixture";
import { createWorkspaceDocument } from "./document";
import { followPageEdge } from "./followPageEdge";
import { sayNotIn } from "./presenting/notInSaid";
import { connectStoreToDocument, documentOf, EditorProvider, storeOf } from "./store";
import { sayDropRefused, useDropSaid } from "./utils/dropSaid";

/** What each part drawn read last, by who it is. */
let read: Record<string, { corner: number; menu: number | null; mark: number | null; refused: string; said: string[] }>;
function Reads({ who }: { who: string }) {
  read[who] = {
    corner: usePageCorner((s) => s.right),
    menu: useTextMenu((s) => s.at?.x ?? null),
    mark: useProtonationMark((s) => s.marked?.id ?? null),
    refused: useDropSaid().said,
    said: useNotices((s) => s.notices).map((n) => n.title),
  };
  return null;
}
const NOTHING = { corner: CORNER_GAP, menu: null, mark: null, refused: "", said: [] as string[] };

/** Two pages, a workspace on each - both of the same tab's name, as two elements know nothing of each other - beside the window's own. */
async function twoPages() {
  read = {};
  const made = [0, 1].map(() => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    return { page: new Page(), doc, store };
  });
  const mounted = await mountedOn(() => (
    <>
      <Reads who="window" />
      {made.map(({ page, doc }, i) => (
        <PageContext.Provider key={i} value={page}>
          <EditorProvider tabId="t" document={doc}>
            <Reads who={`page ${i + 1}`} />
          </EditorProvider>
        </PageContext.Provider>
      ))}
    </>
  ));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("window", { innerWidth: 1280, addEventListener: () => undefined, removeEventListener: () => undefined });
  return { ...mounted, one: made[0], two: made[1] };
}

/** Types a label that is refused on an atom of its own in a workspace: said of it (store/slices/uiSlice). */
function refusedLabel(store: ReturnType<typeof storeOf>) {
  const st = store.getState();
  const id = st.addAtom(0, 0, "C");
  st.beginLabelEdit(id, "");
  st.setLabelEditValue("CrO5");
  st.commitLabelEdit("CrO5");
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  usePresentingWindow.setState({ on: false });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("two pages in one window", () => {
  it("each have a corner, a menu for words, atoms pointed at and a refused drop of their own, and the window its own", async () => {
    const p = await twoPages();
    expect(read).toEqual({ window: NOTHING, "page 1": NOTHING, "page 2": NOTHING });
    const { store } = p.one;
    let letGo = () => {};
    await p.does(() => {
      letGo = followPageEdge("t", { getBoundingClientRect: () => ({ left: 0, right: 1000 }) } as Element, store);
      useTextMenu.on(store).getState().open(7, 8, {} as TextMenuTarget);
      useProtonationMark.on(store).getState().mark({ id: 5, atoms: [1], on: store });
      sayDropRefused(store, "Refused.");
    });
    expect(read).toEqual({ window: NOTHING, "page 1": { corner: 292, menu: 7, mark: 5, refused: "Refused.", said: [] }, "page 2": NOTHING });
    // (and the other's put nothing of the first's away)
    await p.does(() => {
      useTextMenu.on(p.two.doc).getState().open(9, 9, {} as TextMenuTarget);
      sayDropRefused(p.two.store, "Not here.");
      useTextMenu.on(store).getState().close();
    });
    expect(read["page 1"]).toEqual({ corner: 292, menu: null, mark: 5, refused: "Refused.", said: [] });
    expect(read["page 2"]).toEqual({ ...NOTHING, menu: 9, refused: "Not here." });
    await p.does(() => letGo());
    expect(read["page 1"].corner).toBe(CORNER_GAP);
    await p.unmount();
  });

  it("each say what is said of their own workspace, for its own while", async () => {
    const p = await twoPages();
    const said = () => [read.window.said, read["page 1"].said, read["page 2"].said];
    await p.does(() => refusedLabel(p.one.store));
    expect(said()).toEqual([[], ["Not read"], []]);
    // (the same said on the other a while later: neither in the first's place, nor its while the first's)
    await p.does(() => vi.advanceTimersByTime(NOTICE_MS / 2));
    await p.does(() => refusedLabel(p.two.store));
    expect(said()).toEqual([[], ["Not read"], ["Not read"]]);
    await p.does(() => vi.advanceTimersByTime(NOTICE_MS / 2));
    expect(said()).toEqual([[], [], ["Not read"]]);
    await p.does(() => vi.advanceTimersByTime(NOTICE_MS / 2));
    expect(said()).toEqual([[], [], []]);
    await p.unmount();
  });

  it("each look after what stays till it is mended, though both say it by one name", async () => {
    const p = await twoPages();
    const said = () => [read["page 1"].said, read["page 2"].said];
    await p.does(() => {
      for (const { store } of [p.one, p.two]) {
        store.getState().addAtom(0, 0, "N");
        sayNotIn("Not in the print", "An atom.", { stays: true, on: store, while: { store, there: (st) => st.model.atoms.length > 0 } });
      }
    });
    expect(said()).toEqual([["Not in the print"], ["Not in the print"]]);
    // (mended on the first alone, then on the other)
    await p.does(() => p.one.doc.undo());
    expect(said()).toEqual([[], ["Not in the print"]]);
    await p.does(() => p.two.doc.undo());
    expect(said()).toEqual([[], []]);
    await p.unmount();
  });

  it("each hold what they would say while a talk has the window, and say their own once it ends", async () => {
    const p = await twoPages();
    const said = () => [read.window.said, read["page 1"].said, read["page 2"].said];
    await p.does(() => {
      usePresentingWindow.setState({ on: true });
      refusedLabel(p.one.store);
      sayNotIn("Not in the SVG", "A text on the page.", { on: p.two.store });
    });
    expect(said()).toEqual([[], [], []]);
    await p.does(() => usePresentingWindow.setState({ on: false }));
    expect(said()).toEqual([[], ["Not read"], ["Not in the SVG"]]);
    await p.unmount();
  });

  it("are known by a workspace's document and by its store; one put on no page stands on the app's window", async () => {
    const p = await twoPages();
    for (const { page, doc, store } of [p.one, p.two]) for (const of of [page, doc, store, documentOf(store)]) expect(pageOf(of)).toBe(page);
    const window = pageOf(undefined);
    expect(pageOf(createWorkspaceDocument())).toBe(window);
    // (the workspace the two are mounted in, on no page of its own)
    expect(pageOf(p.store)).toBe(window);
    await p.unmount();
  });
});

describe("a store each page has its own of", () => {
  it("is made once for a page, as it is first asked for, and is the window's where no page is named", async () => {
    const make = vi.fn(() => ({ n: 0 }));
    const useCount = perPage<{ n: number }>(make);
    expect(make).not.toHaveBeenCalled();
    const page = new Page();
    useCount.on(page).setState({ n: 2 });
    useCount.setState({ n: 1 });
    expect([useCount.on(page).getState().n, useCount.getState().n, useCount.on(undefined).getState().n, useCount.on(new Page()).getState().n]).toEqual([2, 1, 1, 0]);
    expect(make).toHaveBeenCalledTimes(3);
    const heard = vi.fn();
    const off = useCount.subscribe(heard);
    useCount.on(page).setState({ n: 3 });
    expect(heard).not.toHaveBeenCalled();
    useCount.setState({ n: 4 });
    off();
    useCount.setState({ n: 5 });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("is the nearest page's, for one inside another", async () => {
    const [outer, inner] = [new Page(), new Page()];
    const seen: Page[] = [];
    const Seen = () => {
      seen.push(usePage());
      return null;
    };
    const p = await mountedOn(() => (
      <PageContext.Provider value={outer}>
        <Seen />
        <PageContext.Provider value={inner}>
          <Seen />
        </PageContext.Provider>
      </PageContext.Provider>
    ));
    expect(seen[0]).toBe(outer);
    expect(seen[1]).toBe(inner);
    await p.unmount();
  });
});
