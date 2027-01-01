import { container, FakeNode } from "../../../test/fakeDom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { WRITERS } from "../../../lib/io/writers";
import { DEFAULT_STYLE_CHOICE, styleOf, type StyleChoice } from "../../../lib/chem/style";
import AbbreviationSettings from "../SettingsPanel/AbbreviationSettings";
import ColourSettings from "../SettingsPanel/ColourSettings";
import { useAppSettings } from "../../../lib/settings/appSettings";
import StyleEditor from "../StyleEditor";
import ExportCard from "./ExportCard";
import { RowEasing } from "./MenuChoice";

// A row, a form or a button that comes or goes makes its room eased, and what is drawn of another choice goes over what was drawn
// (docs/LOOK.md, *Motion*). Mounted into a stand-in document (src/test/fakeDom); what is easing stays till it is said to be over.

// (motion's own elements: each as it stands, told how it goes, and kept by the presence it is in till `over` is called)
const { over, ends, pages, drawn } = vi.hoisted(() => ({ over: new Set<() => void>(), ends: new Set<() => void>(), pages: [] as string[], drawn: [] as string[] }));
vi.mock("motion/react", async (importOriginal) => {
  const real = await importOriginal<typeof import("motion/react")>();
  const { createElement, useEffect } = await import("react");
  type Eased = { exit?: unknown; animate?: unknown; initial?: unknown; transition?: unknown; onAnimationStart?: () => void; onAnimationComplete?: () => void; layout?: unknown };
  const kinds = new Map<string, (p: Eased) => unknown>();
  const eased = (tag: string) => {
    if (!kinds.has(tag))
      kinds.set(tag, function Eased({ exit, animate: _a, initial: _i, transition, onAnimationStart, onAnimationComplete, layout: _l, ...rest }) {
        const [here, gone] = real.usePresence();
        useEffect(() => void (here || over.add(gone!)), [here, gone]);
        useEffect(() => (onAnimationStart?.(), void ends.add(() => onAnimationComplete?.())), []); // eslint-disable-line react-hooks/exhaustive-deps -- (as it comes)
        return createElement(tag, { ...rest, "data-exit": JSON.stringify(exit), "data-way": JSON.stringify(transition) });
      });
    return kinds.get(tag);
  };
  return { ...real, motion: new Proxy({}, { get: (_, tag: string) => eased(tag) }) };
});
// (the pages as they are asked for: how one goes over the other is controls/pageOver.test's)
vi.mock("../../controls/PageOver", () => ({ default: ({ page, children }: { page: string; children: ReactNode }) => (pages.push(page), children) }));
// (the Dictionary's entries, each told as it is made)
vi.mock("../../abbreviations/AbbreviationPicture", () => ({ default: ({ keep }: { keep: string }) => (drawn.push(keep), null) }));

const roots: Root[] = [];
class Watch { observe() {} disconnect() {} }
beforeEach(() => {
  over.clear();
  ends.clear();
  pages.length = 0;
  vi.stubGlobal("ResizeObserver", Watch);
  Object.assign(FakeNode.prototype, { getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) });
});
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  vi.unstubAllGlobals();
});
async function mounted(what: ReactElement) {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  const show = (w: ReactElement) => act(async () => root.render(w));
  await show(what);
  return { at, show };
}
type Handlers = { onClick: (e: unknown) => void; onChange: (e: unknown) => void; type?: string; disabled?: boolean };
const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as Handlers;
const button = (at: FakeNode, name: string) => at.all("button").find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
/** The part of motion's an element is in. */
const eased = (el: FakeNode | undefined) => {
  for (let x = el ?? null; x; x = x.parentNode) if (x.hasAttribute?.("data-exit")) return x;
  return null;
};

describe("a row that comes and goes", () => {
  it("shut, stays while its room shuts, taking no click and no key, and is then gone", async () => {
    const row = (open: boolean) => <RowEasing open={open}><button>Press</button></RowEasing>;
    const { at, show } = await mounted(row(true));
    expect(button(at, "Press")!.parentNode!.hasAttribute("inert")).toBe(false);
    await show(row(false));
    expect(button(at, "Press")!.parentNode!.hasAttribute("inert")).toBe(true);
    expect(JSON.parse(eased(button(at, "Press"))!.getAttribute("data-exit")!)).toEqual({ height: 0, opacity: 0 });
    await act(async () => over.forEach((f) => f()));
    expect(button(at, "Press")).toBeUndefined();
  });
});

describe("the settings of a drawing style", () => {
  /** The settings of `first`, each choice they give taken. */
  async function settings(first: StyleChoice) {
    let choice = first;
    const made = await mounted(<div />);
    const show = (now?: StyleChoice) => made.show(<StyleEditor choice={choice} now={now} onChange={(next) => (choice = next)} />);
    await show();
    return { ...made, show, choice: () => choice };
  }
  const CHANGED: StyleChoice = { ...DEFAULT_STYLE_CHOICE, changes: { bondLengthPt: 20 } };

  it("Reset all, pressed, gives its room and its gap up evenly, no button any more", async () => {
    const { at, show } = await settings(CHANGED);
    expect(eased(button(at, "Reset all (1)"))!.hasAttribute("inert")).toBe(false);
    await act(async () => props(button(at, "Reset all (1)")!).onClick({}));
    await show();
    const going = eased(button(at, "Reset all (1)"))!;
    expect(going.hasAttribute("inert")).toBe(true);
    expect(JSON.parse(going.getAttribute("data-exit")!)).toMatchObject({ width: 0, marginLeft: -8, opacity: 0 });
    expect(JSON.parse(going.getAttribute("data-way")!)).toEqual({ duration: 0.16, ease: [0.4, 0, 0.6, 1] });
  });

  it("Reset all is cut off at its room's edge only while that opens: there, the ring of its focus is whole", async () => {
    const { at } = await settings(CHANGED);
    const cut = () => eased(button(at, "Reset all (1)"))!.style.overflow;
    expect(cut()).toBe("clip");
    ends.forEach((f) => f());
    expect(cut()).toBe("");
  });

  it("the preview follows a setting under the hand, and goes over to a style gone back to", async () => {
    const { at, show, choice } = await settings(DEFAULT_STYLE_CHOICE);
    const seen = () => pages[pages.length - 1];
    const first = seen();
    const slider = at.all("input").find((x) => props(x).type === "range")!;
    await act(async () => props(slider).onChange({ target: { value: "20" } }));
    await show();
    expect(Object.keys(choice().changes)).toHaveLength(1);
    expect(seen()).toBe(first);
    const reset = at.all("button").find((b) => b.getAttribute("aria-label")?.startsWith("Reset ") && !props(b).disabled)!;
    await act(async () => props(reset).onClick({}));
    await show();
    expect(seen()).not.toBe(first);
  });

  it("a style still on its way to the one chosen counts as no change made to it", async () => {
    const { at, show } = await settings(DEFAULT_STYLE_CHOICE);
    const before = pages[pages.length - 1];
    await show({ ...DEFAULT_STYLE_CHOICE, changes: { bondLengthPt: styleOf(DEFAULT_STYLE_CHOICE).bondLengthPt + 1 } });
    expect(at.all("button").filter((b) => b.textContent.startsWith("Reset all"))).toEqual([]);
    expect(pages[pages.length - 1]).toBe(before);
  });
});

describe("the Dictionary", () => {
  it("a new label's form makes its room, *None yet.* giving up its own, and none of Meno's hundreds of entries is made again", async () => {
    const { at } = await mounted(<AbbreviationSettings />);
    const said = () => at.all("p").find((p) => p.textContent === "None yet.");
    expect(drawn.length).toBeGreaterThan(100);
    drawn.length = 0;
    await act(async () => props(button(at, "Add a label")!).onClick({}));
    expect(said()!.parentNode!.hasAttribute("inert")).toBe(true);
    await act(async () => over.forEach((f) => f()));
    expect(said()).toBeUndefined();
    await act(async () => props(button(at, "Cancel")!).onClick({}));
    expect(eased(button(at, "Cancel"))).not.toBeNull();
    expect(drawn).toEqual([]);
  });
});

describe("Colours", () => {
  it("a set of one's own, made or chosen, has its colours' room open, and shut as another is chosen", async () => {
    const was = useAppSettings.getState().colours;
    const own = { id: "own-1", name: "My colours", colours: ["#112233"] };
    useAppSettings.setState({ colours: { use: "meno", sets: [own] } });
    const { at } = await mounted(<ColourSettings />);
    const row = () => button(at, "Add a colour");
    expect(row()).toBeUndefined();
    await act(async () => useAppSettings.setState({ colours: { use: own.id, sets: [own] } }));
    expect(JSON.parse(eased(row())!.getAttribute("data-exit")!)).toEqual({ height: 0, opacity: 0 });
    await act(async () => useAppSettings.setState({ colours: { use: "meno", sets: [own] } }));
    // (still there, its room shutting, till that is over)
    expect(row()).toBeDefined();
    await act(async () => over.forEach((f) => f()));
    expect(row()).toBeUndefined();
    useAppSettings.setState({ colours: was });
  });
});

describe("Export's card", () => {
  /** A kind of file with nothing to choose. */
  const NONE = { id: "plain", name: "Plain", extensions: [".txt"], takes: "page" as const, options: [], by: "somebody" };

  it("a kind's own rows are a page of its own, and one with none has no room for any", async () => {
    const { at } = await mounted(
      <ExportCard writers={[WRITERS.mol, WRITERS.sdf, NONE]} from="mol" what={{ solid: false, reaction: false, drawn: true }} selected={[]} known={() => ({})} skeletons={() => 0} bare={() => null} onExport={() => {}} onCancel={() => {}} />,
    );
    const kinds = () => at.all("button").filter((b) => b.getAttribute("role") === "radio" && b.parentNode!.getAttribute("aria-label") === "Kind of file");
    const shown = [pages[pages.length - 1]];
    for (const k of kinds().slice(1)) {
      await act(async () => props(k).onClick({}));
      shown.push(pages[pages.length - 1]);
    }
    expect(shown).toEqual(["mol:", "sdf:", "none"]);
  });
});
