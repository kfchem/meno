import { container, type FakeNode } from "../../test/fakeDom";
import { DURATION } from "../theme/motion";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import type { TabInstance } from "../../lib/core";
import type { ViewEntry } from "./registry";
import Deck from "./Deck";
import { chosen, layerOf, type Shown } from "./deckLayers";

// Vitest runs in Node: the server's renderer draws the deck as it is first
// shown, before any effect - the chosen tab over the others. (In the app the
// switch was caught in bursts of the window's frames.)

const tab = (id: string, kind: string): TabInstance =>
  ({ meta: { id, label: id }, content: { kind, data: {} } }) as unknown as TabInstance;

/** A view with a see-through body, as Settings' tint is. */
const entry = (kind: string): ViewEntry =>
  ({ kind, Component: () => <div className="w-full h-full bg-gh-base/40">{kind}</div>, create: () => tab(kind, kind) }) as unknown as ViewEntry;

function deck(activeId: string) {
  const tabs = { a: tab("a", "workspace"), b: tab("b", "settings") };
  return renderToString(
    <Deck
      order={["a", "b"]}
      tabs={tabs}
      activeId={activeId}
      resolveView={(kind) => entry(kind)}
      patchData={() => {}}
      getDocument={() => undefined}
      renameTab={() => {}}
    />,
  );
}

/** Each tab's layer, by the class it is given. */
const layers = (html: string) => [...html.matchAll(/class="(absolute inset-0[^"]*)"/g)].map((m) => m[1].split(" "));

describe("Deck", () => {
  it("shows the chosen tab opaque, so that no tab beneath it shows through a view see-through in part (the Settings flicker)", () => {
    for (const id of ["a", "b"]) {
      const shown = layers(deck(id)).filter((c) => !c.includes("hidden"));
      expect(shown).toHaveLength(1);
      expect(shown[0]).toContain("z-10");
      expect(shown[0]).toContain("bg-white");
    }
  });

  it("keeps the tab left beneath the chosen one from the choice on - not hidden for a frame first (the page blank under Settings)", () => {
    const start: Shown = { active: "a", beneath: null };
    expect(chosen(start, "a")).toBe(start);
    const over = chosen(start, "b");
    expect(over).toEqual({ active: "b", beneath: "a" });
    expect([layerOf("a", over), layerOf("b", over)]).toEqual(["beneath", "active"]);
    // (chosen again before the fade is over: the one left then goes beneath, the first hidden)
    const again = chosen(over, "c");
    expect(["a", "b", "c"].map((id) => layerOf(id, again))).toEqual(["hidden", "beneath", "active"]);
    // (and back to the one beneath)
    expect(chosen(over, "a")).toEqual({ active: "a", beneath: "b" });
  });
});

describe("a tab closed", () => {
  const roots: Root[] = [];
  afterEach(async () => {
    for (const r of roots.splice(0)) await act(async () => r.unmount());
    vi.useRealTimers();
  });
  /** The deck mounted with tabs of these kinds, by id, the last of them in front; what is on the page, and the tabs changed. */
  async function mounted(kinds: Record<string, string>, documents: readonly string[]) {
    const at = container();
    // (the stand-in window has no clock of its own: the test's)
    Object.assign(window, { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) });
    const root = createRoot(at as never);
    roots.push(root);
    const tabs: Record<string, TabInstance> = Object.fromEntries(Object.entries(kinds).map(([id, kind]) => [id, tab(id, kind)]));
    const asked: string[] = [];
    const show = (ids: string[], activeId: string) =>
      act(async () =>
        root.render(
          <Deck
            order={ids}
            tabs={Object.fromEntries(ids.map((id) => [id, tabs[id]]))}
            activeId={activeId}
            resolveView={(kind) => ({ ...entry(kind), ...(documents.includes(kind) ? { createDocument: () => ({}) } : {}) }) as unknown as ViewEntry}
            patchData={() => {}}
            getDocument={(t) => void asked.push(t.meta.id)}
            renameTab={() => {}}
          />,
        ),
      );
    /** The views on the page, by what they say, each with how its layer is drawn: beneath, in front, or hidden. */
    const layersNow = () => {
      const deckOf = at.childNodes[0] as FakeNode;
      return (deckOf.childNodes as FakeNode[]).map((n) => {
        const how = String(n.getAttribute("class"));
        return [n.textContent, how.includes("hidden") ? "hidden" : how.includes("z-10") ? "in front" : "beneath"];
      });
    };
    return { show, layersNow, asked };
  }

  it("Settings closed stays beneath the tab coming in till that has faded in, and is gone then", async () => {
    vi.useFakeTimers();
    const d = await mounted({ a: "workspace", b: "settings" }, ["workspace"]);
    await d.show(["a", "b"], "b");
    await d.show(["a"], "a");
    expect(d.layersNow()).toEqual([["workspace", "in front"], ["settings", "beneath"]]);
    // (the one coming in is there after `meno-fade-in`'s time)
    await act(async () => void vi.advanceTimersByTime(DURATION.base * 1000));
    expect(d.layersNow()).toEqual([["workspace", "in front"], ["settings", "beneath"]]);
    await act(async () => void vi.advanceTimersByTime(40));
    expect(d.layersNow()).toEqual([["workspace", "in front"]]);
  });

  it("a view of a document goes with its document, which is not asked for again", async () => {
    vi.useFakeTimers();
    const d = await mounted({ a: "workspace", b: "workspace" }, ["workspace"]);
    await d.show(["a", "b"], "b");
    d.asked.length = 0;
    await d.show(["a"], "a");
    expect(d.layersNow()).toEqual([["workspace", "in front"]]);
    expect(d.asked).not.toContain("b");
  });
});
