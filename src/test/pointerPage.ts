/**
 * A window and the elements in it, in tests that have no browser document:
 * as much of them as a pointer needs. An event sent to an element goes as a
 * browser sends it - heard first on the window in the capture phase, then
 * down through what the element is within, then by the element itself, and
 * back up to the window if it bubbles - and stops where a listener stops it.
 * A pointer captured by an element has its events sent there, and loses its
 * capture as its button comes up. The window's timers and frames wait to be
 * run (`runTimers`, `runFrames`), as time passing would run them; events are
 * stamped by the page's own clock, which goes on as they come (`wait`).
 */

type Listener = { f: (e: never) => void; capture: boolean };
const captureOf = (opt?: boolean | AddEventListenerOptions) => opt === true || (typeof opt === "object" && !!opt?.capture);

/** An event as the page hears it: its kind, where it is going, and what its listeners did to it. */
export type PageEvent = {
  type: string;
  bubbles: boolean;
  target: unknown;
  currentTarget: unknown;
  defaultPrevented: boolean;
  isTrusted: false;
  timeStamp: number;
  stopPropagation(): void;
  stopImmediatePropagation(): void;
  preventDefault(): void;
  [field: string]: unknown;
};

/** Something listened on: the window, or an element. */
export class Heard {
  readonly listeners = new Map<string, Listener[]>();
  addEventListener(type: string, f: (e: never) => void, opt?: boolean | AddEventListenerOptions) {
    const capture = captureOf(opt);
    const list = this.listeners.get(type) ?? [];
    if (!list.some((l) => l.f === f && l.capture === capture)) this.listeners.set(type, [...list, { f, capture }]);
  }
  removeEventListener(type: string, f: (e: never) => void, opt?: boolean | AddEventListenerOptions) {
    const capture = captureOf(opt);
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((l) => !(l.f === f && l.capture === capture)));
  }
}

/** An element: within another, or at the top of the page. */
export class Part extends Heard {
  readonly nodeType = 1;
  readonly style: Record<string, string> = {};
  readonly dataset: Record<string, string> = {};
  readonly attrs = new Set<string>();
  isConnected = true;
  constructor(
    readonly page: PointerPage,
    readonly parentElement: Part | null = null,
  ) {
    super();
  }
  dispatchEvent(e: PageEvent): boolean {
    this.page.propagate(this, e);
    return !e.defaultPrevented;
  }
  setAttribute(name: string) {
    this.attrs.add(name);
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
  hasAttribute(name: string) {
    return this.attrs.has(name);
  }
  contains(n: unknown): boolean {
    for (let p = n as Part | null; p; p = p.parentElement) if (p === this) return true;
    return false;
  }
  closest(selector: string): Part | null {
    const name = /^\[([\w-]+)\]$/.exec(selector)?.[1];
    if (!name) return null;
    return this.attrs.has(name) ? this : (this.parentElement?.closest(selector) ?? null);
  }
  setPointerCapture(id: number) {
    const was = this.page.captured.get(id);
    if (was === this) return;
    was?.releasePointerCapture(id);
    this.page.captured.set(id, this);
    this.dispatchEvent(pageEvent("gotpointercapture", { pointerId: id, pointerType: this.page.types.get(id) ?? "mouse", timeStamp: this.page.now }));
  }
  releasePointerCapture(id: number) {
    if (this.page.captured.get(id) !== this) return;
    this.page.captured.delete(id);
    this.dispatchEvent(pageEvent("lostpointercapture", { pointerId: id, pointerType: this.page.types.get(id) ?? "mouse", timeStamp: this.page.now }));
  }
  hasPointerCapture(id: number) {
    return this.page.captured.get(id) === this;
  }
  getBoundingClientRect() {
    const { width, height } = this.page;
    return { left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0 };
  }
  get clientWidth() {
    return this.page.width;
  }
  get clientHeight() {
    return this.page.height;
  }
}

/** An event of `type` with `fields`, made as the page makes one; `bubbles` unless told. */
export function pageEvent(type: string, fields: Record<string, unknown> = {}): PageEvent {
  let stopped = false;
  let now = false;
  const e: PageEvent = {
    type,
    bubbles: true,
    target: null,
    currentTarget: null,
    defaultPrevented: false,
    isTrusted: false,
    timeStamp: performance.now(),
    stopPropagation: () => void (stopped = true),
    stopImmediatePropagation: () => void (stopped = now = true),
    preventDefault: () => void (e.defaultPrevented = true),
    ...fields,
  };
  Object.defineProperty(e, "stopped", { get: () => stopped });
  Object.defineProperty(e, "stoppedNow", { get: () => now });
  return e;
}

/** The window, its timers and its frames, and the pointers captured on it. */
export class PointerPage extends Heard {
  readonly captured = new Map<number, Part>();
  /** What each pointer is: a mouse, a pen, a finger. */
  readonly types = new Map<number, string>();
  private timers = new Map<number, () => void>();
  private frames = new Map<number, (t: number) => void>();
  private next = 1;
  /** The page's clock, in ms. */
  now = 10_000;
  constructor(
    readonly width = 800,
    readonly height = 600,
  ) {
    super();
  }
  /** A new element, within `parent` or at the top. */
  part(parent: Part | null = null): Part {
    return new Part(this, parent);
  }
  dispatchEvent(e: PageEvent): boolean {
    this.propagate(null, e);
    return !e.defaultPrevented;
  }
  setTimeout = (f: () => void) => {
    const id = this.next++;
    this.timers.set(id, f);
    return id;
  };
  clearTimeout = (id: number) => void this.timers.delete(id);
  requestAnimationFrame = (f: (t: number) => void) => {
    const id = this.next++;
    this.frames.set(id, f);
    return id;
  };
  cancelAnimationFrame = (id: number) => void this.frames.delete(id);
  /** Every timer waiting now, run (not those they set). */
  runTimers() {
    const due = [...this.timers.values()];
    this.timers.clear();
    for (const f of due) f();
  }
  /** Every frame asked for, run. */
  runFrames() {
    const due = [...this.frames.values()];
    this.frames.clear();
    for (const f of due) f(this.now);
  }
  /** The clock on by `ms`. */
  wait(ms: number) {
    this.now += ms;
  }
  /** `e` sent to `target` (none: the window itself), through the window and what `target` is within. */
  propagate(target: Part | null, e: PageEvent) {
    const within: Heard[] = [];
    for (let p = target?.parentElement ?? null; p; p = p.parentElement) within.push(p);
    const at: Heard = target ?? this;
    e.target = at;
    const stop = e as unknown as { stopped: boolean; stoppedNow: boolean };
    const call = (on: Heard, capture: boolean | null) => {
      if (stop.stopped) return;
      e.currentTarget = on;
      for (const l of [...(on.listeners.get(e.type) ?? [])]) {
        if (capture != null && l.capture !== capture) continue;
        // (a listener taken away by one before it in this dispatch is not called)
        if (!(on.listeners.get(e.type) ?? []).includes(l)) continue;
        (l.f as (e: PageEvent) => void)(e);
        if (stop.stoppedNow) return;
      }
    };
    if (target) {
      call(this, true);
      for (const p of [...within].reverse()) call(p, true);
      call(at, null);
      if (e.bubbles) {
        for (const p of within) call(p, false);
        call(this, false);
      }
    } else call(this, null);
  }
  /**
   * A pointer event of `type` sent to `on` - or, the pointer captured, to
   * what holds it; none, the window - by the mouse unless told: at (x, y),
   * with the main button held, unless told, but by a release. The clock goes
   * on 16 ms first.
   */
  pointer(type: string, on: Part | null, x: number, y: number, fields: Record<string, unknown> = {}): PageEvent {
    const id = (fields.pointerId as number | undefined) ?? 1;
    const to = this.captured.get(id) ?? on;
    this.wait(16);
    const e = pageEvent(type, {
      pointerId: id,
      pointerType: "mouse",
      isPrimary: true,
      button: type === "pointermove" || type === "pointerover" || type === "pointerenter" ? -1 : 0,
      buttons: type === "pointerup" ? 0 : 1,
      clientX: x,
      clientY: y,
      screenX: x,
      screenY: y,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      timeStamp: this.now,
      ...(type === "pointerenter" ? { bubbles: false } : {}),
      ...fields,
    });
    this.types.set(id, e.pointerType as string);
    if (to) to.dispatchEvent(e);
    else this.dispatchEvent(e);
    // (the button up, the pointer's capture goes)
    if (type === "pointerup" || type === "pointercancel") this.captured.get(id)?.releasePointerCapture(id);
    return e;
  }
}
