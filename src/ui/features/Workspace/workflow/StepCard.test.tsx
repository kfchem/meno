import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { ReactElement, ReactNode } from "react";
import type { WorkflowStep } from "../store/types";
import StepCard, { Port, stateLine } from "./StepCard";
import { kindInfo } from "./kinds";
import { PORT_SHARE } from "./look";
import { portSize } from "./wireLanes";

// Vitest runs in Node, with no page to mount on: the server's renderer draws the port.

describe("a port", () => {
  it("begins no selection of the page's text when pressed", () => {
    // (one left over - a wire pulled out of a selection's port - turned a later
    // drag on the drawing into the system's own drag-and-drop, which took the
    // pointer's moves and its release from the gesture under way)
    const html = renderToString(<Port look="plain" label="Set as input" data={{}} onPointerDown={() => {}} style={{}} />);
    expect(html).toMatch(/class="[^"]*\bselect-none\b/);
  });

  it("asks for Meno's own crosshair, as a port the page draws does - none of the system's written on it", () => {
    const html = renderToString(<Port look="plain" label="Into Filter" data={{}} onPointerDown={() => {}} style={{}} />);
    expect(html).toContain('data-cursor="crosshair"');
    expect(html).not.toMatch(/style="[^"]*cursor:/);
  });

  it("is 9 page px, nor more than a sixth of its set's height, at every zoom - no least on the screen: round, its ring a page px or a fifth of it", () => {
    // (a set 300 px tall: its own 9 px - as many of the screen's pixels as the layer's scale makes them)
    expect(portSize(300)).toBe("calc(var(--scale, 1) * 9.00px)");
    // (a set 36 px tall: a sixth of it, 6 px)
    expect(portSize(36)).toBe(`calc(var(--scale, 1) * ${(36 * PORT_SHARE).toFixed(2)}px)`);
    const html = renderToString(<Port look="plain" label="Into Filter" data={{}} onPointerDown={() => {}} style={{}} of={36} />);
    expect(html).toContain("width:calc(var(--scale, 1) * 6.00px)");
    expect(html).toContain("height:calc(var(--scale, 1) * 6.00px)");
    expect(html).toContain("border-width:min(calc(var(--scale, 1) * 1px), calc(calc(var(--scale, 1) * 6.00px) / 5))");
    expect(html).toMatch(/class="[^"]*\brounded-full\b/);
  });

  it("is laid out in the screen's pixels, the layer's scale undone on it, and centred by the same transform - not by margins", () => {
    // (laid out in the layer's pixels, Chromium rounds its size, edges and ring each to a whole one of them, magnified zoomed in: ovals and dots on Windows)
    const html = renderToString(<Port look="plain" label="Into Filter" data={{}} onPointerDown={() => {}} style={{ left: 0, top: 28 }} />);
    expect(html).toContain("transform:scale(calc(1 / var(--scale, 1))) translate(-50%, -50%)");
    expect(html).toContain("transform-origin:0 0");
    expect(html).not.toContain("margin");
    expect(html).toContain("top:28px");
  });
});

describe("a running step's line", () => {
  it("says how long its quietest running job has written nothing, where that is past what Settings says - said only", () => {
    expect(stateLine("running", undefined, { ended: 1, total: 4, quiet: 47 }, 0).text).toBe("Running \u00b7 1 of 4 \u00b7 no output for 47 min");
    expect(stateLine("running", undefined, { ended: 0, total: 1, since: 0, quiet: 125 }, 3_600_000).text).toBe("Running 1:00:00 \u00b7 no output for 2 h 5 min");
    expect(stateLine("running", undefined, { ended: 1, total: 4 }, 0).text).toBe("Running \u00b7 1 of 4");
  });
});

describe("a failed step's line, and one that cannot run", () => {
  it("says only Failed, short - why it failed is said in the mark beside its card, its words in its tip", () => {
    expect(stateLine("failed", "ORCA stopped: SCF did not converge", undefined, 0)).toMatchObject({ text: "Failed", why: "ORCA stopped: SCF did not converge" });
    // (nothing said of why: no mark)
    expect(stateLine("failed", undefined, undefined, 0).why).toBeUndefined();
  });

  it("says Cannot run where it would say Ready - a program found nowhere, an option still needed - and why in its mark", () => {
    expect(stateLine("ready", undefined, undefined, 0, "ORCA not found")).toMatchObject({ text: "Cannot run", why: "ORCA not found" });
    expect(stateLine("changed", undefined, undefined, 0, "Name the tag")).toMatchObject({ text: "Cannot run", why: "Name the tag" });
  });

  it("says the other states as they were, with no mark: No input, Ready, Running, Done", () => {
    for (const [state, text] of [["no-input", "No input"], ["ready", "Ready"], ["done", "Done"]] as const) expect(stateLine(state, undefined, undefined, 0)).toEqual(expect.objectContaining({ text }));
    for (const state of ["no-input", "ready", "running", "waiting", "done", "stopped"] as const) expect(stateLine(state, undefined, { ended: 0, total: 1, since: 0 }, 0).why).toBeUndefined();
    // (a step that cannot run, given no input yet: No input, as it was)
    expect(stateLine("no-input", undefined, undefined, 0, "ORCA not found")).toMatchObject({ text: "No input" });
  });
});

describe("an open step's runs", () => {
  /** Every button of what is drawn, in its order. */
  const buttons = (n: ReactNode): ReactElement<{ onClick: () => void; children: ReactNode }>[] => {
    if (Array.isArray(n)) return n.flatMap(buttons);
    if (!n || typeof n !== "object" || !("props" in n)) return [];
    const e = n as ReactElement<{ onClick: () => void; children: ReactNode }>;
    // (its options are given by a function: what they are while the card is open)
    const inner = e.props.children as ReactNode | ((held: object, leaving: boolean) => ReactNode);
    return [...(e.type === "button" ? [e] : []), ...buttons(typeof inner === "function" ? inner({}, false) : inner)];
  };

  it("are each kept and shown by its own buttons, the run that is shown with none to show it", () => {
    const pressed: unknown[] = [];
    const noop = () => {};
    const runs = [-1, 0, 1].map((index) => ({ index, at: 1000 - index, name: `14:${20 + index}`, said: "3 found", how: "", keep: index === 1 }));
    const drawn = StepCard({
      step: { id: 1, kind: "rank", x: 0, y: 0, options: {} } as unknown as WorkflowStep,
      info: kindInfo("rank"),
      who: "Meno",
      state: "done",
      open: true,
      inputs: [],
      optionList: [],
      options: {},
      how: "",
      kinds: [],
      runs,
      onOptions: noop,
      onKind: noop,
      onShowRun: (index) => pressed.push(["show", index]),
      onKeepRun: (index, keep) => pressed.push(["keep", index, keep]),
      onCardDown: noop,
      onContextMenu: noop,
      onHover: noop,
      onClose: noop,
    });
    for (const b of buttons(drawn).filter((x) => ["Keep", "Kept", "Show"].includes(String(x.props.children)))) b.props.onClick();
    expect(pressed).toEqual([["keep", -1, true], ["keep", 0, true], ["show", 0], ["keep", 1, false], ["show", 1]]);
  });
});

describe("an opened card on a page given to be looked at", () => {
  const info = kindInfo("energy-window");
  const nothing = () => {};
  const card = (more: object) =>
    renderToString(
      <StepCard
        step={{ id: 1, kind: "energy-window", x: 0, y: 0 } as WorkflowStep} info={info} who="Meno" how="" state="done" open inputs={[]}
        optionList={info.options!} options={{ within: "3" }} kinds={[{ kind: "energy-window", name: "Energy window" }, { kind: "rank", name: "Rank" }]}
        runs={[{ at: 2, name: "now", said: "2 kept", how: "", index: -1, keep: false }, { at: 1, name: "before", said: "3 kept", how: "", index: 0, keep: true }]} drops="1 run"
        onClose={nothing} onOptions={nothing} onKind={nothing} onShowRun={nothing} onKeepRun={nothing} onCardDown={nothing} onContextMenu={nothing} onHover={nothing}
        {...more}
      />,
    );
  const buttons = (html: string) => [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]).filter((b) => /^(Keep|Kept|Show|Close)$/.test(b));

  it("reads its options and its runs, and has nothing to press that would change them", () => {
    const html = card({ looked: true });
    expect(html).toMatch(/<fieldset disabled=""/);
    expect(html).toContain("3 kept");
    expect(html).not.toContain("Calculation");
    expect(buttons(html)).toEqual(["Close"]);
  });

  it("is said to have no options, but where how it was set is known by its run alone, and said in its line", () => {
    expect(card({ optionList: [] })).toContain("No options");
    expect(card({ optionList: [], setAs: true, how: "2400 px" })).not.toContain("No options");
  });

  it("edited, as in the app, has all of it; and what running again would drop only where it can run", () => {
    const html = card({});
    expect(html).not.toMatch(/<fieldset disabled/);
    expect(html).toContain("Calculation");
    expect(buttons(html)).toEqual(["Keep", "Kept", "Show", "Close"]);
    expect(html).toContain("Running again drops 1 run");
    expect(card({ runsNothing: true })).not.toContain("Running again");
  });
});
