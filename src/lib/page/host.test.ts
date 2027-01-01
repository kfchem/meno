import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { elementHost, giveHost, hostOf, windowHost, type Host } from "./host";
import { typesInto } from "./typesInto";

// The door a page hears its keys through: the window's own listeners in the app, and for an element in a site's page only what comes
// to it while the focus is inside. The site's page is stood in for by a tree of nodes, an event going down it and up again.

type Heard = (e: Event) => void;
class Node_ {
  parent: Node_ | null = null;
  on: { type: string; f: Heard; capture: boolean; options?: boolean | AddEventListenerOptions }[] = [];
  root: { activeElement: Node_ | null };
  constructor(parent: Node_ | null, root = parent?.root) {
    this.parent = parent;
    this.root = root ?? { activeElement: null };
  }
  addEventListener(type: string, f: Heard, options?: boolean | AddEventListenerOptions) {
    this.on.push({ type, f, capture: typeof options === "object" ? !!options.capture : !!options, options });
  }
  removeEventListener(type: string, f: Heard, options?: boolean | EventListenerOptions) {
    const capture = typeof options === "object" ? !!options.capture : !!options;
    this.on = this.on.filter((l) => l.type !== type || l.f !== f || l.capture !== capture);
  }
  contains(n: Node_ | null): boolean {
    return !!n && (n === this || this.contains(n.parent));
  }
  getRootNode() {
    return this.root;
  }
  /** This node and those it is in, the outermost first. */
  way(): Node_[] {
    return [...(this.parent?.way() ?? []), this];
  }
  /** An event at this node: down from the outermost, then up again, till one stops it. */
  send(type: string, more: object = {}) {
    let stopped = false;
    const e = Object.assign(new Event(type, { cancelable: true }), more, { stopPropagation: () => void (stopped = true) });
    Object.defineProperty(e, "target", { value: this });
    const way = this.way();
    for (const [nodes, capture] of [[way, true], [[...way].reverse(), false]] as const)
      for (const n of nodes) {
        if (stopped) return e;
        for (const l of n.on.filter((x) => x.type === type && x.capture === capture)) {
          if (typeof l.options === "object" && l.options.once) n.removeEventListener(type, l.f, l.options);
          l.f(e);
        }
      }
    return e;
  }
  /** The focus to this node, from where it was (or out of the page, `to` null), as a browser says it. */
  static focus(root: { activeElement: Node_ | null }, to: Node_ | null) {
    const from = root.activeElement;
    root.activeElement = to;
    from?.send("focusout", { relatedTarget: to });
    to?.send("focusin", { relatedTarget: from });
  }
}

/** A site's page: a field of its own, and an element of Meno's with its page and a canvas and a field in it. */
function site() {
  const body = new Node_(null);
  const el = new Node_(body);
  const inner = new Node_(el);
  const at = { body, theirs: new Node_(body), el, inner, canvas: new Node_(inner), field: new Node_(inner) };
  return { ...at, root: body.root, host: elementHost(el as never, inner as never) };
}

describe("a page's host in the app", () => {
  const was = { window: globalThis.window, document: globalThis.document };
  let calls: unknown[][];
  beforeEach(() => {
    calls = [];
    const notes = (where: string) => ({
      addEventListener: (...a: unknown[]) => void calls.push([where, "on", ...a]),
      removeEventListener: (...a: unknown[]) => void calls.push([where, "off", ...a]),
      activeElement: "the field",
    });
    Object.assign(globalThis, { window: notes("window"), document: notes("document") });
  });
  afterEach(() => void Object.assign(globalThis, was));

  it("is the window: the listener itself put on it, with the flags as given and none where none are", () => {
    const f = () => {};
    windowHost.addEventListener("keydown", f, true);
    windowHost.addEventListener("wheel", f, { passive: false });
    windowHost.addEventListener("blur", f);
    windowHost.removeEventListener("keydown", f, true);
    windowHost.inner.addEventListener("keydown", f);
    windowHost.inner.removeEventListener("keydown", f);
    expect(calls).toEqual([
      ["window", "on", "keydown", f, true],
      ["window", "on", "wheel", f, { passive: false }],
      ["window", "on", "blur", f],
      ["window", "off", "keydown", f, true],
      ["document", "on", "keydown", f],
      ["document", "off", "keydown", f],
    ]);
    expect(calls[0][3]).toBe(f);
    expect(windowHost.active()).toBe("the field");
  });

  it("is what a store has until it is given another, each store its own", () => {
    const [a, b] = [{}, {}];
    const { host } = site();
    giveHost(a, host);
    expect(hostOf(a)).toBe(host);
    expect(hostOf(b)).toBe(windowHost);
  });
});

describe("a page's host in an element of a site's page", () => {
  const told = (host: Host) => {
    const seen: string[] = [];
    for (const type of ["keydown", "keyup", "wheel", "blur", "focus"] as const) host.addEventListener(type, (e: Event) => void seen.push(e.type));
    return seen;
  };

  it("hears keys only while the focus is inside: none typed in the site's own field", () => {
    const { theirs, canvas, root, host } = site();
    const seen = told(host);
    Node_.focus(root, theirs);
    theirs.send("keydown");
    theirs.send("keyup");
    expect(seen).toEqual([]);
    Node_.focus(root, canvas);
    canvas.send("keydown");
    canvas.send("keyup");
    expect(seen).toEqual(["focus", "keydown", "keyup"]);
  });

  it("leaves the wheel over it to the site while the focus is elsewhere", () => {
    const { theirs, canvas, root, host } = site();
    const seen = told(host);
    canvas.send("wheel");
    Node_.focus(root, theirs);
    canvas.send("wheel");
    expect(seen).toEqual([]);
    Node_.focus(root, canvas);
    canvas.send("wheel");
    expect(seen).toEqual(["focus", "wheel"]);
  });

  it("is left as the focus goes out of it, or the window's does, and not as it goes from one thing inside to another", async () => {
    const { theirs, canvas, field, root, host } = site();
    const seen = told(host);
    Node_.focus(root, canvas);
    Node_.focus(root, field);
    expect(seen).toEqual(["focus"]);
    Node_.focus(root, theirs);
    await 0;
    expect(seen).toEqual(["focus", "blur"]);
    Node_.focus(root, field);
    Node_.focus(root, null);
    await 0;
    expect(seen).toEqual(["focus", "blur", "focus", "blur"]);
  });

  it("hears a key in the window's order: first on the host, then further in, and back out again, till one stops it", () => {
    const { canvas, root, host } = site();
    Node_.focus(root, canvas);
    const seen: string[] = [];
    host.addEventListener("keydown", () => void seen.push("host, last"));
    host.inner.addEventListener("keydown", () => void seen.push("inner, last"));
    host.inner.addEventListener("keydown", () => void seen.push("inner, first"), true);
    host.addEventListener("keydown", () => void seen.push("host, first"), true);
    host.addEventListener("keydown", () => void seen.push("host, second"), { capture: true });
    canvas.send("keydown");
    expect(seen).toEqual(["host, first", "host, second", "inner, first", "inner, last", "host, last"]);
    seen.length = 0;
    host.inner.addEventListener("keydown", (e) => e.stopPropagation());
    canvas.send("keydown");
    expect(seen).not.toContain("host, last");
  });

  it("gives the key's own event, keeps the flags, hears a listener put on twice once, and lets it go by its own capture", () => {
    const { canvas, el, root, host } = site();
    Node_.focus(root, canvas);
    const got: Event[] = [];
    const f = (e: Event) => void got.push(e);
    host.addEventListener("wheel", f, { passive: false, capture: true });
    expect(el.on[0].options).toMatchObject({ passive: false, capture: true });
    host.addEventListener("wheel", f, true);
    const sent = canvas.send("wheel");
    expect(got).toEqual([sent]);
    host.removeEventListener("wheel", f);
    expect(el.on.length).toBe(1);
    host.removeEventListener("wheel", f, true);
    expect(el.on.length).toBe(0);
  });

  it("hears a listener asked for once when it is told, not when a key was the site's", () => {
    const { theirs, canvas, el, root, host } = site();
    let n = 0;
    Node_.focus(root, theirs);
    host.addEventListener("wheel", () => void n++, { once: true });
    canvas.send("wheel");
    expect(n).toBe(0);
    Node_.focus(root, canvas);
    canvas.send("wheel");
    canvas.send("wheel");
    expect(n).toBe(1);
    expect(el.on.length).toBe(0);
  });

  it("is not left as what had the focus in it is taken away under it, a menu shut", async () => {
    const { host, root, field, canvas } = site();
    const seen: string[] = [];
    host.addEventListener("blur", () => seen.push("blur"));
    Node_.focus(root, field);
    // (gone from the page by the time the script that took it away is done)
    Object.assign(field, { isConnected: false });
    Node_.focus(root, null);
    await 0;
    expect(seen).toEqual([]);
    // (nor where the focus is back in it by then)
    Node_.focus(root, canvas);
    Node_.focus(root, null);
    Node_.focus(root, canvas);
    await 0;
    expect(seen).toEqual([]);
  });

  it("hears an Escape Meno sends itself whatever has the focus, and a site's own key never", () => {
    const { host, root, theirs, el, canvas } = site();
    Object.assign(el, { dispatchEvent: (e: Event) => (el.on.filter((l) => l.type === e.type).forEach((l) => l.f(e)), true) });
    const seen: string[] = [];
    host.addEventListener("keydown", (e) => seen.push((e as unknown as { by: string }).by), true);
    const key = (by: string) => Object.assign(new Event("keydown"), { by }) as unknown as KeyboardEvent;
    Node_.focus(root, theirs);
    canvas.send("keydown", { by: "the site" });
    host.dispatchEvent(key("Meno"));
    canvas.send("keydown", { by: "the site" });
    expect(seen).toEqual(["Meno"]);
    expect(host.hears()).toBe(false);
    Node_.focus(root, canvas);
    expect(host.hears()).toBe(true);
  });

  it("says what has the keys, inside it and nowhere else; two elements keep to themselves", () => {
    const a = site();
    const other = new Node_(a.body);
    const inOther = new Node_(other);
    const b = elementHost(other as never, inOther as never);
    const [seenA, seenB] = [told(a.host), told(b)];
    Node_.focus(a.root, a.field);
    expect(a.host.active()).toBe(a.field);
    expect(b.active()).toBeNull();
    a.field.send("keydown");
    expect([seenA, seenB]).toEqual([["focus", "keydown"], []]);
    Node_.focus(a.root, a.theirs);
    expect(a.host.active()).toBeNull();
  });
});

describe("typed into", () => {
  it("is a field, a text area or words edited in place", () => {
    const say = (t: unknown) => typesInto(t);
    expect([{ tagName: "INPUT" }, { tagName: "TEXTAREA" }, { tagName: "DIV", isContentEditable: true }].map(say)).toEqual([true, true, true]);
    expect([{ tagName: "SELECT" }, { tagName: "CANVAS", isContentEditable: false }, {}, null, undefined].map(say)).toEqual([false, false, false, false, false]);
  });
});
