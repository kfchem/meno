/**
 * Two pages of Meno in one window (ui/page), as two elements in a site's page: what one says in its corner, where its corner is, its menu
 * for words, the atoms its card points at and what was refused on it are not the other's, nor the app's window's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CORNER_GAP, usePageCorner } from "../../pageCorner";
import { Page, PageContext, pageOf, perPage, usePage } from "../../page";
import { useTextMenu, type TextMenuTarget } from "../TextEditor/textMenu";
import { useProtonationMark } from "./chem/protonate";
import { mountedOn } from "./components/pageMounted.fixture";
import { createWorkspaceDocument } from "./document";
import { followPageEdge } from "./followPageEdge";
import { documentOf, EditorProvider, storeOf } from "./store";
import { sayDropRefused, useDropSaid } from "./utils/dropSaid";

/** What each part drawn read last, by who it is. */
let read: Record<string, { corner: number; menu: number | null; mark: number | null; refused: string }>;
function Reads({ who }: { who: string }) {
  read[who] = {
    corner: usePageCorner((s) => s.right),
    menu: useTextMenu((s) => s.at?.x ?? null),
    mark: useProtonationMark((s) => s.marked?.id ?? null),
    refused: useDropSaid().said,
  };
  return null;
}
const NOTHING = { corner: CORNER_GAP, menu: null, mark: null, refused: "" };

/** Two pages, a workspace on each - both of the same tab's name, as two elements know nothing of each other - beside the window's own. */
async function twoPages() {
  read = {};
  const made = [0, 1].map(() => {
    const doc = createWorkspaceDocument();
    return { page: new Page(), doc, store: storeOf(doc) };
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

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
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
      useProtonationMark.on(store).getState().mark({ id: 5, atoms: [1] });
      sayDropRefused(store, "Refused.");
    });
    expect(read).toEqual({ window: NOTHING, "page 1": { corner: 292, menu: 7, mark: 5, refused: "Refused." }, "page 2": NOTHING });
    // (and the other's put nothing of the first's away)
    await p.does(() => {
      useTextMenu.on(p.two.doc).getState().open(9, 9, {} as TextMenuTarget);
      sayDropRefused(p.two.store, "Not here.");
      useTextMenu.on(store).getState().close();
    });
    expect(read["page 1"]).toEqual({ corner: 292, menu: null, mark: 5, refused: "Refused." });
    expect(read["page 2"]).toEqual({ ...NOTHING, menu: 9, refused: "Not here." });
    await p.does(() => letGo());
    expect(read["page 1"].corner).toBe(CORNER_GAP);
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
