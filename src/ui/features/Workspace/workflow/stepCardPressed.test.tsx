import { describe, expect, it } from "vitest";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import type { WorkflowStep } from "../store/types";
import { RowEasing } from "../MenuChoice";
import StepCard, { type StepCardProps } from "./StepCard";
import { kindInfo } from "./kinds";

// An open card's field has the keys while a press lands beside it. A press takes them from it by default - what is typed is set then, the
// card says it in its lines and may grow, and what was pressed goes from under the pointer before it is let go (a click is then none).

type Pressed = { prevented: boolean };
type Any = ReactElement<{ children?: unknown; onMouseDown?: (e: unknown) => void; onClick?: () => void; onClickCapture?: (e: unknown) => void; className?: string }>;

/** Every element of an open card, as it gives them - what goes out of view with it drawn as it is shown. */
function parts(more: Partial<StepCardProps> = {}): Any[] {
  const noop = () => {};
  const out: Any[] = [];
  const walk = (n: ReactNode): void => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!isValidElement(n)) return;
    const el = n as Any;
    out.push(el);
    walk(el.props.children as ReactNode);
  };
  walk(StepCard({ step: { id: 1, kind: "energy-window", x: 0, y: 0, options: {} } as unknown as WorkflowStep, info: kindInfo("energy-window"), who: "Meno", how: "", state: "ready", open: true, inputs: [], optionList: [], options: {}, kinds: [], runs: [], onOptions: noop, onKind: noop, onShowRun: noop, onKeepRun: noop, onCardDown: noop, onContextMenu: noop, onHover: noop, onClose: noop, ...more }));
  return out;
}
/** What a press on `el` does with the keys: left where they are, where its default is prevented. */
const press = (el: Any): Pressed => {
  const was = { prevented: false };
  el.props.onMouseDown?.({ preventDefault: () => void (was.prevented = true) });
  return was;
};

describe("an open step's card pressed", () => {
  it("on Close: the field keeps the keys until the click, which shuts the card", () => {
    let shut = 0;
    const close = parts({ onClose: () => void shut++ }).find((e) => e.type === "button" && e.props.children === "Close")!;
    expect(press(close).prevented).toBe(true);
    close.props.onClick!();
    expect(shut).toBe(1);
  });

  it("on its head: only the second press of the click that opened it leaves the keys in the field", () => {
    const head = (keeps: boolean) => parts({ keepsKeys: () => keeps }).find((e) => e.type === "div" && e.props.className === "grid")!;
    expect(press(head(true)).prevented).toBe(true);
    expect(press(head(false)).prevented).toBe(false);
  });

  it("and its options give up the keys as they go, what is typed in them set then", () => {
    // (a row that makes its room: going, it lets go of the keys - MenuChoice `RowEasing`, theme/leaving)
    const options = (open: boolean) => parts({ open }).filter((e) => e.type === RowEasing).slice(-1)[0].props as { open?: boolean };
    expect(options(true).open).toBe(true);
    expect(options(false).open).toBe(false);
  });
});
