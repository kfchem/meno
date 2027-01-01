import { createContext, useContext } from "react";

/**
 * Where a page hears its keys, the wheel, and the focus coming and going:
 * its host (docs/ARCHITECTURE.md, *Where a page hears its keys*). In the app
 * that is the window. For an element in a site's page it is the element, and
 * only while the focus is inside it: the site's keys stay the site's.
 *
 * The host puts the listener itself where it is heard: nothing is sent on
 * from one listener to another, so a key or a turn of the wheel reaches what
 * asked for it as soon as it did on the window, in the same order, with the
 * same flags.
 *
 * Not the pointer: the moves and the release of a press are heard on the
 * window whatever the host, as a drag that leaves the element must end.
 */

/** What is heard through a host. `blur` and `focus` are the host's own: the window left and come back to, or the element. */
export type HeardByHost = { keydown: KeyboardEvent; keyup: KeyboardEvent; wheel: WheelEvent; blur: Event; focus: Event };

/** Listeners put on and taken off as on the window. */
export type Hears = {
  addEventListener<K extends keyof HeardByHost>(type: K, heard: (e: HeardByHost[K]) => void, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof HeardByHost>(type: K, heard: (e: HeardByHost[K]) => void, options?: boolean | EventListenerOptions): void;
};

/** The same, for what takes any of them as an event: a host, one step further in, or a plain target. */
export type HearsEvents = {
  addEventListener(type: keyof HeardByHost, heard: (e: Event) => void, options?: boolean | AddEventListenerOptions): void;
  removeEventListener(type: keyof HeardByHost, heard: (e: Event) => void, options?: boolean | EventListenerOptions): void;
};

export type Host = Hears & {
  /** One step further in - the document, under the window: a key on its way down comes here after all that hear it on the host, and on its way up before them. */
  inner: Hears;
  /** What has the keys on the page, or null. */
  active(): Element | null;
  /** Whether the page has the keys, and with them the wheel and the fingers over it: the app's always; an element's only while the focus is inside it. */
  hears(): boolean;
  /** Where the page's fingers are heard before anything under it hears them. */
  fingers: Pick<Window, "addEventListener" | "removeEventListener">;
  /** Tells what listens here of a key Meno makes itself (columnEscape `sendEscape`), whatever has the focus: it goes no further than the page. */
  dispatchEvent(e: Event): boolean;
};

/** The app's: the window, and the document under it. Asked for as a listener is put on, not as this is read. */
export const windowHost: Host = {
  addEventListener: (...on: [string, never, never?]) => window.addEventListener(...on),
  removeEventListener: (...off: [string, never, never?]) => window.removeEventListener(...off),
  inner: {
    addEventListener: (...on: [string, never, never?]) => document.addEventListener(...on),
    removeEventListener: (...off: [string, never, never?]) => document.removeEventListener(...off),
  },
  active: () => (typeof document === "undefined" ? null : document.activeElement),
  hears: () => true,
  fingers: {
    addEventListener: (...on: [string, never, never?]) => window.addEventListener(...on),
    removeEventListener: (...off: [string, never, never?]) => window.removeEventListener(...off),
  },
  dispatchEvent: (e) => window.dispatchEvent(e),
};

/** Whether `el` has the keys, in the root it is in: seen from outside an element's own root, what has them is the element. */
export function hasKeys(el: Element): boolean {
  const root = el.getRootNode?.() as Partial<DocumentOrShadowRoot> | undefined;
  return (root && "activeElement" in root ? root.activeElement : document.activeElement) === el;
}

/** What lies topmost at a point of the window, in the root `el` is in: seen from outside an element's own root, all in it is the element. */
export function topmostAt(el: Element, x: number, y: number): Element | null {
  const root = el.getRootNode?.() as Partial<DocumentOrShadowRoot> | undefined;
  return root?.elementFromPoint ? root.elementFromPoint(x, y) : document.elementFromPoint(x, y);
}

/** `el`, as much of it as a host needs. */
type Place = Pick<HTMLElement, "addEventListener" | "removeEventListener" | "dispatchEvent" | "contains" | "getRootNode">;

/**
 * An element's host: `el`, and `inner`, the one element in it that holds the
 * page. Where the page is in a root of its own, `el` is the outermost element
 * inside that root, so that what has the keys, and what a key went to, are
 * seen as they are and not as the root's own element.
 *
 * `blur` is the focus gone out of the element - to elsewhere on the site's
 * page, or with the window - and `focus` the focus come into it; the focus
 * going from one thing to another inside is neither, nor is what had it
 * taken away under it - a menu shut, a field done with - which leaves the
 * keys where they are (the window hears on too, and so does the element once
 * it is given them back): `blur` is told once the script under way is done.
 */
export function elementHost(el: Place, inner: Place): Host {
  const active = () => {
    const at = (el.getRootNode() as Partial<DocumentOrShadowRoot>).activeElement ?? null;
    return at && el.contains(at) ? at : null;
  };
  let sending: Event | null = null;
  const hears = (at: Place): Hears => {
    /** The listeners put on, by what they were put on as: what was asked for, and what hears for it. */
    const put: { type: string; heard: unknown; capture: boolean; by: (e: Event) => void }[] = [];
    const captures = (o?: boolean | EventListenerOptions) => (typeof o === "object" ? !!o.capture : !!o);
    const FOCUS: Record<string, string> = { blur: "focusout", focus: "focusin" };
    const find = (type: string, heard: unknown, capture: boolean) => put.findIndex((p) => p.type === type && p.heard === heard && p.capture === capture);
    const on: Hears = {
      addEventListener(type, heard, options) {
        const capture = captures(options);
        // (put on twice it is heard once, as on the window)
        if (find(type, heard, capture) >= 0) return;
        const once = typeof options === "object" && !!options.once;
        const tell = heard as (e: Event) => void;
        const by = (e: Event) => {
          if (type in FOCUS) {
            // (from one thing inside to another: the element has it still)
            const other = (e as FocusEvent).relatedTarget as Node | null;
            if (other && el.contains(other)) return;
            if (type === "blur") {
              const left = e.target as Partial<Node> | null;
              return queueMicrotask(() => {
                if (active() || left?.isConnected === false || find(type, heard, capture) < 0) return;
                if (once) on.removeEventListener(type, heard, options);
                tell(new Event(type));
              });
            }
          } else if (!active() && e !== sending) return;
          if (once) on.removeEventListener(type, heard, options);
          tell(type in FOCUS ? new Event(type) : e);
        };
        put.push({ type, heard, capture, by });
        at.addEventListener(FOCUS[type] ?? type, by, typeof options === "object" ? { ...options, once: false } : options);
      },
      removeEventListener(type, heard, options) {
        const k = find(type, heard, captures(options));
        if (k < 0) return;
        const [{ by, capture }] = put.splice(k, 1);
        at.removeEventListener(FOCUS[type] ?? type, by, capture);
      },
    };
    return on;
  };
  return {
    ...hears(el),
    inner: hears(inner),
    active,
    hears: () => active() !== null,
    fingers: el as Host["fingers"],
    dispatchEvent(e) {
      sending = e;
      try {
        return el.dispatchEvent(e);
      } finally {
        sending = null;
      }
    },
  };
}

const HostOfPage = createContext<Host>(windowHost);

/** Gives the parts of a page drawn under it their host. */
export const HostGiven = HostOfPage.Provider;

/** The host of the page a part is drawn on: the window, unless it was given another. */
export function useHost(): Host {
  return useContext(HostOfPage);
}

const hosts = new WeakMap<object, Host>();

/** Gives a page's store its host, before the page is drawn, for what goes by the store and not by where it is drawn: a drag, a guide, the view's pan and zoom, a talk. */
export function giveHost(store: object, host: Host): void {
  hosts.set(store, host);
}

/** The host of the page whose store this is: the window, unless it was given another. */
export function hostOf(store: object): Host {
  return hosts.get(store) ?? windowHost;
}
