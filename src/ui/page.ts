/**
 * One page of Meno: what is said in its corner, where its corner is, its
 * menu for words. The app's window is one page, every tab in it; an element
 * in a site's page is another, and several may stand side by side, each
 * with its own (docs/ARCHITECTURE.md, *One page's own state*).
 *
 * A store of a page's is made by `perPage` and read by its hook as any
 * store is: inside a page (`PageContext`) the hook gives that page's.
 * Outside React it is had by what the code acts for - `useNotices.on(doc)`:
 * a workspace's document or its store, which knows the page it stands on.
 */
import { createContext, useContext } from "react";
import { createStore, useStore, type StateCreator, type StoreApi } from "zustand";

/**
 * A page: it keeps its stores, each made the first time it is asked for, and they go with it. And it says where what is laid over it - a
 * menu, a list, a tip - is put: `over`, given by whoever draws the page in a root of its own (`layerIn`); none given, on the document's body.
 */
export class Page {
  readonly stores = new Map<object, unknown>();
  constructor(private readonly over?: HTMLElement) {}
  /** The node overlays are put in. Asked for as one is drawn: there is a document then. */
  get layer(): HTMLElement {
    return this.over ?? document.body;
  }
  /** What all of the page is found in, its overlays too. */
  get root(): Document | ShadowRoot {
    return this.over ? (this.over.getRootNode() as Document | ShadowRoot) : document;
  }
  /** Where what never leaves the page's root is heard: something scrolled, the pointer going from one part to another. */
  get within(): Window | Document | ShadowRoot {
    return this.over ? this.root : window;
  }
  /** Whether an event began on this page: in the app's window every one does; beside a site's own things, one inside the page's root. */
  has(e: Event): boolean {
    return !this.over || (heardAt(e) as Partial<Node> | null)?.getRootNode?.() === this.root;
  }
}

/**
 * The node an event began on. An event out of a root of an element's own is told, to whoever listens outside that root, as begun on the
 * element; the node itself is first on its path. (An open root: a closed one keeps its nodes from the path.)
 */
export const heardAt = (e: Pick<Event, "target"> & Partial<Pick<Event, "composedPath">>): EventTarget | null => e.composedPath?.()[0] ?? e.target;

/**
 * A layer for the overlays of a page drawn in `root`, a root of an element's own: fixed to the window, so that the element's box cuts
 * nothing off, over what else the site shows, and of no size, so that it takes no press itself. It is `root`'s, to be taken away with it.
 */
export function layerIn(root: ShadowRoot): HTMLElement {
  const layer = root.ownerDocument.createElement("div");
  Object.assign(layer.style, { position: "fixed", left: "0", top: "0", width: "0", height: "0", zIndex: "2147483647" });
  root.appendChild(layer);
  return layer;
}

/** The app's window: the page of all that stands on no other. */
const WINDOW = new Page();

/** The page what is drawn within stands on: none given, the app's window. */
export const PageContext = createContext<Page>(WINDOW);
export const usePage = (): Page => useContext(PageContext);

const pages = new WeakMap<object, Page>();

/** Puts a workspace's document, or its store, on `page` (Workspace store `EditorProvider`). */
export const standsOn = (of: object, page: Page): void => void pages.set(of, page);

/** The page `of` stands on: a page itself, a workspace's document or its store - the app's window, for one put on none. */
export const pageOf = (of: object | undefined): Page => (of instanceof Page ? of : ((of && pages.get(of)) ?? WINDOW));

type PageStore<S> = {
  (): S;
  <T>(pick: (s: S) => T): T;
  /** The store of the page `of` stands on (`pageOf`). */
  on: (of: object | undefined) => StoreApi<S>;
} & StoreApi<S>;

/** A store each page has its own of, and its hook. Asked for with no page - `getState`, `setState`, `subscribe` of the hook itself -, the app's window's: for the window's own parts alone. */
export function perPage<S>(make: StateCreator<S>): PageStore<S> {
  const on = (of: object | undefined): StoreApi<S> => {
    const { stores } = pageOf(of);
    let store = stores.get(make) as StoreApi<S> | undefined;
    if (!store) stores.set(make, (store = createStore<S>(make)));
    return store;
  };
  const use = <T,>(pick?: (s: S) => T) => useStore(on(usePage()), pick as (s: S) => T);
  const window: StoreApi<S> = {
    getState: () => on(WINDOW).getState(),
    getInitialState: () => on(WINDOW).getInitialState(),
    setState: ((...how: Parameters<StoreApi<S>["setState"]>) => on(WINDOW).setState(...how)) as StoreApi<S>["setState"],
    subscribe: (heard) => on(WINDOW).subscribe(heard),
  };
  return Object.assign(use, window, { on }) as PageStore<S>;
}
