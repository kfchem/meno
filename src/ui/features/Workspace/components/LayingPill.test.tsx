import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PillWords } from "../../../CornerStack";
import { ArrivingPill, LayingSaid } from "./LayingPill";

// Structures to come onto the page, said at its bottom right with the rest of what is under way (../../../CornerStack): in the one stack
// there, in its flow, with how long and *Stop*.
describe("structures to come, said in the page corner's stack", () => {
  const line = { what: "arriving" as const, said: "Laying out 2 structures…", since: Date.now() - 40_000, stop: () => undefined };

  it("says how many, how long and Stop, in one line that makes its own room", () => {
    const html = renderToString(<ArrivingPill line={line} />).replace(/<!-- -->/g, "");
    expect(html).toMatch(/^<div style="height:0(px)?"><div class="pt-2">/);
    expect(html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).toMatch(/^Laying out 2 structures… 40 s Stop$/);
    expect(html).toContain('role="status"');
    expect(html).not.toMatch(/class="[^"]*\b(absolute|fixed)\b/);
  });

  it("eases to the width of new words: they are in the line as it is measured, the old taken out of it, in the pill they fade over", () => {
    const [words] = (LayingSaid({ line }) as ReactElement<{ children: ReactElement<{ children: string }>[] }>).props.children;
    // (its words as every pill's are: ../../../CornerStack `PillWords`, whose own test holds how they change)
    expect([words.type, words.props]).toEqual([PillWords, { children: line.said }]);
    expect(renderToString(<ArrivingPill line={line} />)).toMatch(/role="status" class="[^"]*\brelative\b/);
  });

  it("stands in the workspace's stack, before a Clean-up's line, and nowhere else", () => {
    const page = readFileSync("src/ui/features/Workspace/Workspace.tsx", "utf8");
    const inCorner = /<InCorner>([\s\S]*?)<\/InCorner>/.exec(page)![1];
    expect([...inCorner.matchAll(/<(?:ArrivingPill|CornerPill)\s+key="([^"]+)"/g)].map((m) => m[1])).toEqual(["mapping", "arriving", "cleaning", "working"]);
    expect(page.match(/<ArrivingPill\b/g)).toHaveLength(1);
  });
});
