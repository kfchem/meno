import { container, FakeNode } from "../../test/fakeDom";
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import CornersCard from "../features/Workspace/CornersCard";
import MeasureField from "../features/Workspace/components/MeasureField";
import { ColourFields } from "../features/SettingsPanel/ColourSettings";
import { NameField, Numeric } from "../features/StyleEditor/StyleEditor";
import { Name } from "../features/StyleEditor/StylePicker3D";
import { PageNumber } from "../features/Workspace/TextColumn";
import { readerOf } from "../features/Workspace/components/pdfColumnReader";
import { createWorkspaceDocument } from "../features/Workspace/document";
import { DEFAULT_STYLE_3D_CHOICE, styles3d } from "../../lib/chem/style3d";
import { EditorProvider, storeOf } from "../features/Workspace/store";
import NumberField from "./NumberField";
import { takesSaid } from "./number";

// What a number field takes, said under it as long as its edge says that it refused what was typed (docs/LOOK.md, Controls).

// (the molecule drawn in space beside a style's name asks for a whole browser)
vi.mock("../features/StyleEditor/Preview3D", () => ({ default: () => null }));
MotionGlobalConfig.skipAnimations = true;
Object.assign(FakeNode.prototype, { getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }), select: () => undefined });
const roots: Root[] = [];
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  Object.assign(window, { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: never) => clearTimeout(t), innerWidth: 800, innerHeight: 600 });
});
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Handlers = { onChange: (e: unknown) => void; onKeyDown: (e: unknown) => void; onBlur: () => void; onFocus: () => void };
const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as Handlers;
/** What is mounted, and its field - the one said `of`, or its first. */
async function mounted(what: React.ReactElement, of?: string) {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () => root.render(what));
  const field = () => at.all("input").find((x) => !of || x.getAttribute("aria-label") === of)!;
  return {
    click: () => act(async () => (Object.entries(at.all("button")[0]).find(([k]) => k.startsWith("__reactProps$"))![1] as { onClick: () => void }).onClick()),
    text: () => (props(field()) as unknown as { value: string }).value,
    focus: () => act(async () => props(field()).onFocus()),
    /** Any of its fields given the keys, as what they stand in is told. */
    focusWithin: () =>
      act(async () => {
        for (let x: FakeNode | null = field(); x; x = x.parentNode as FakeNode | null) {
          const p = Object.entries(x).find(([k]) => k.startsWith("__reactProps$"))?.[1] as { onFocus?: () => void } | undefined;
          p?.onFocus?.();
        }
      }),
    leave: () => act(async () => props(field()).onBlur()),
    type: (text: string) => act(async () => props(field()).onChange({ target: { value: text } })),
    enter: () => act(async () => props(field()).onKeyDown({ key: "Enter", stopPropagation: () => undefined, target: { blur: () => undefined } })),
    red: () => /border-accel-accent/.test(String(field().getAttribute("class"))),
    said: () => (document.body as unknown as FakeNode).all("div").filter((d) => d.getAttribute("role") === "status").map((d) => d.textContent),
  };
}

describe("a number field that refuses", () => {
  it("says what it takes under it, in one short line, as long as its edge is red", async () => {
    vi.useFakeTimers();
    const set: number[] = [];
    const f = await mounted(<NumberField label="Passes" value={3} min={1} max={100} whole onChange={(n) => set.push(n)} />);
    expect(f.said()).toEqual([]);
    await f.type("300");
    expect([f.red(), f.said()]).toEqual([false, []]);
    await f.enter();
    expect([f.red(), f.said(), set]).toEqual([true, ["A whole number from 1 to 100"], []]);
    await act(async () => void vi.advanceTimersByTime(1600));
    expect([f.red(), f.said()]).toEqual([false, []]);
  });

  it("says nothing of a number it takes, and goes as another is typed", async () => {
    const f = await mounted(<NumberField label="Passes" value={3} min={1} max={100} onChange={() => undefined} />);
    await f.type("30");
    await f.enter();
    expect(f.said()).toEqual([]);
    await f.type("0");
    await f.enter();
    expect(f.said()).toEqual(["From 1 to 100"]);
    await f.type("5");
    expect([f.red(), f.said()]).toEqual([false, []]);
  });

  it("says so wherever a number is typed: a corner's radius past the most it can be", async () => {
    const f = await mounted(<CornersCard now={0} most={12.3} rounded={4} onCorners={() => undefined} x={0} y={0} within={{ width: 800, height: 600 }} onClose={() => undefined} />);
    expect([f.red(), f.said()]).toEqual([false, []]);
    await f.type("50");
    expect([f.red(), f.said()]).toEqual([true, ["From 0 to 12.3"]]);
    await f.type("5");
    expect([f.red(), f.said()]).toEqual([false, []]);
  });

  it("in a style: goes back to the number before it was typed over, what was typed on the way taken back too; one it takes stays, a comma read", async () => {
    let value = 14.4;
    const Field = () => {
      const [v, setV] = useState(value);
      return <Numeric value={v} min={4} max={100} step={0.1} digits={1} label="Bond length" onChange={(n) => setV((value = n))} />;
    };
    const f = await mounted(<Field />, "Bond length");
    await f.focus();
    await f.type("50");
    expect(value).toBe(50);
    await f.type("500");
    await f.leave();
    expect([value, f.text(), f.red(), f.said()]).toEqual([14.4, "14.4", true, ["From 4 to 100"]]);
    await f.focus();
    await f.type("20,5");
    await f.leave();
    expect([value, f.text(), f.red(), f.said()]).toEqual([20.5, "20.5", false, []]);
  });

  it("in a colour's red, green or blue: the colour as it was", async () => {
    let colour = "#c81428";
    const Fields = () => {
      const [c, setC] = useState(colour);
      return <ColourFields colour={c} onChange={(x) => setC((colour = x))} />;
    };
    const at = await mounted(<Fields />, "Red");
    await at.focusWithin();
    await at.type("30");
    expect(colour).toBe("#1e1428");
    await at.type("300");
    await at.leave();
    expect([colour, at.text(), at.red(), at.said()]).toEqual(["#c81428", "200", true, ["A whole number from 0 to 255"]]);
    await at.type("7");
    await at.leave();
    expect([colour, at.text(), at.red(), at.said()]).toEqual(["#071428", "7", false, []]);
  });

  it("in a colour's hex: the colour as it was, what a colour is typed as said; with its # or without it, one is taken", async () => {
    let colour = "#c81428";
    const Fields = () => {
      const [c, setC] = useState(colour);
      return <ColourFields colour={c} onChange={(x) => setC((colour = x))} />;
    };
    const at = await mounted(<Fields />, "Hex");
    await at.focusWithin();
    await at.type("#1E90FF");
    expect(colour).toBe("#1e90ff");
    await at.type("#1e90f");
    await at.leave();
    expect([colour, at.text(), at.red(), at.said()]).toEqual(["#c81428", "#c81428", true, ["A colour as #1e90ff"]]);
    await at.type("1e90ff");
    await at.leave();
    expect([colour, at.text(), at.red(), at.said()]).toEqual(["#1e90ff", "#1e90ff", false, []]);
    await at.focusWithin();
    await at.type("#1e90fg");
    await at.leave();
    expect([colour, at.red()]).toEqual(["#1e90ff", true]);
  });

  it.each(["a drawing style", "a style in 3D"])("over the name of %s: why it cannot be kept, as long as it cannot", async (of) => {
    const done: (string | null)[] = [];
    const [{ id, name: mine }, { name: other }] = styles3d(DEFAULT_STYLE_3D_CHOICE);
    const f = await mounted(
      of === "a style in 3D" ? <Name id={id} choice={DEFAULT_STYLE_3D_CHOICE} renaming onDone={(n) => done.push(n)} /> : <NameField name={mine} taken={(n) => n === other} onDone={(n) => done.push(n)} />,
    );
    expect(f.said()).toEqual([]);
    await f.type(other);
    expect(f.said()).toEqual(["Another style has this name."]);
    await f.type(" ");
    expect(f.said()).toEqual(["A style needs a name."]);
    await f.enter();
    expect(done).toEqual([]);
    await f.type("Mine");
    expect(f.said()).toEqual([]);
    await f.leave();
    expect(done).toEqual(["Mine"]);
  });

  it("over a measurement: open still, with the value it is; one that is a number is set", async () => {
    const set: number[] = [];
    let done = 0;
    const f = await mounted(<MeasureField text={"1.54 \u00c5"} onSet={(v) => set.push(v)} onDone={() => done++} />);
    await f.type("1.5.4");
    await f.enter();
    expect([set, done, f.text(), f.said()]).toEqual([[], 0, "1.54", ["A number"]]);
    await f.type("1,60");
    expect(f.said()).toEqual([]);
    await f.enter();
    expect(set).toEqual([1.6]);
  });

  it("for a page to go to: open still, with the page shown; one there is is gone to", async () => {
    vi.useFakeTimers();
    const doc = createWorkspaceDocument();
    const went: number[] = [];
    vi.spyOn(readerOf(storeOf(doc)), "goTo").mockImplementation((page) => void went.push(page));
    const at = await mounted(
      <EditorProvider tabId="t" document={doc}>
        <PageNumber pages={12} over />
      </EditorProvider>,
    );
    await at.click();
    await act(async () => void vi.advanceTimersByTime(600));
    await at.type("40");
    await at.enter();
    expect([went, at.text(), at.said()]).toEqual([[], "1", ["A whole number from 1 to 12"]]);
    await at.type("0");
    expect(at.said()).toEqual([]);
    await at.enter();
    expect([went, at.said()]).toEqual([[], ["A whole number from 1 to 12"]]);
    await act(async () => void vi.advanceTimersByTime(1600));
    expect(at.said()).toEqual([]);
    await at.type("12");
    await at.enter();
    expect([went, at.said()]).toEqual([[11], []]);
  });

  it("has a line for every number's red edge in the app", () => {
    const files = readdirSync("src/ui", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx") && !f.includes(".test."));
    const red = files.filter((f) => {
      const text = readFileSync(`src/ui/${f}`, "utf8");
      return /inputMode="(numeric|decimal)"/.test(text) && /className=[^\n]*border-accel-accent|\? "border-accel-accent"/.test(text);
    });
    expect(red.length).toBeGreaterThan(4);
    expect(red.filter((f) => !readFileSync(`src/ui/${f}`, "utf8").includes("<Takes "))).toEqual([]);
  });

  it("says that it takes a number where it takes any", () => {
    expect([takesSaid({}), takesSaid({ min: 0 }), takesSaid({ max: 5 }), takesSaid({ min: 1, whole: true })]).toEqual(["A number", "At least 0", "At most 5", "A whole number, at least 1"]);
  });
});
