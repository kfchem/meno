import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { WorkflowStep } from "../store/types";
import StepCard from "./StepCard";
import { kindInfo } from "./kinds";

// Vitest runs in Node, with no page to mount on: the server's renderer draws the card.

/** A card whose setting takes more than four lines, shut or opened. */
function card(open: boolean): string {
  const noop = () => {};
  const how = `G = ${Array.from({ length: 20 }, (_, i) => `part${i}`).join(" + ")} + lastpart`;
  return renderToString(
    <StepCard step={{ id: 1, kind: "add", x: 0, y: 0, options: {} } as WorkflowStep} info={kindInfo("add")} who="Meno" how={how} state="ready" open={open} inputs={[]} optionList={[]} options={{}} kinds={[]} runs={[]} onOptions={noop} onKind={noop} onShowRun={noop} onKeepRun={noop} onCardDown={noop} onContextMenu={noop} onHover={noop} onClose={noop} />,
  );
}

/** The setting's lines as they are seen (not the tip's words). */
const seen = (html: string) => [...html.matchAll(/<span class="block whitespace-nowrap">([^<]*)<\/span>/g)].map((m) => m[1]);

describe("a setting longer than a card's four lines", () => {
  it("is cut on the shut card and said whole on the opened one", () => {
    const shut = seen(card(false));
    expect(shut).toHaveLength(4);
    expect(shut[3].endsWith("…")).toBe(true);
    const open = seen(card(true));
    expect(open.length).toBeGreaterThan(4);
    expect(open.slice(0, 3)).toEqual(shut.slice(0, 3));
    expect(open.join(" ")).toContain("lastpart");
    expect(open.join(" ")).not.toContain("…");
  });
});
