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

/** A page: it keeps its stores, each made the first time it is asked for, and they go with it. */
export class Page {
  readonly stores = new Map<object, unknown>();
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
