import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import AnalysisPills, { AnalysisPill } from "./AnalysisPills";
import { CornerPill, InCorner, PillStop } from "./CornerStack";
import { LayingSaid } from "./features/Workspace/components/LayingPill";
import { analysisOver, analysisSaid, usePdfAnalyses } from "./pdfAnalyses";

const pdf = (sha256: string, percent: number, name = `${sha256}.pdf`) => ({ sha256, name, percent, stop: () => undefined });
const html = (el: ReactElement) => renderToString(el).replace(/<!-- -->/g, "");
const words = (s: string) => s.replace(/<span aria-hidden[^>]*>[^<]*<\/span>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

beforeEach(() => usePdfAnalyses.setState({ all: [] }));

// The PDFs being analyzed, said at the window's bottom right with the rest of what is under way (./CornerStack).
describe("a PDF being analyzed, in its pill", () => {
  it("says that it is analyzed, by its name, how much in percent, and Stop", () => {
    const s = html(<AnalysisPill pdf={pdf("a", 35, "paper.pdf")} />);
    expect(words(s)).toBe("Analyzing paper.pdf 35 % Stop");
    expect(s).toContain('role="status"');
    expect(s).not.toMatch(/class="[^"]*\b(absolute|fixed)\b/);
  });

  it("gives way in the middle of a long name alone: its end, the percent and Stop never narrower, in a pill no wider than the stack", () => {
    const s = html(<AnalysisPill pdf={pdf("a", 5, "a very long name of a paper and its supporting information.pdf")} />);
    // (as wide as the stack, a length of its own: a share of what holds it would be one of the whole name's width, which that takes)
    expect(s).toMatch(/role="status" class="[^"]*\bmax-w-80\b/);
    expect(s).toContain('<span class="min-w-0 truncate whitespace-pre">a very long name of a paper and its supporting infor</span><span class="shrink-0 whitespace-pre">mation.pdf</span>');
    expect(s.match(/\btruncate\b/g)).toHaveLength(1);
    expect(s).toMatch(/<button class="shrink-0 /);
    // (the room of two figures of one width, whatever it says)
    expect(s).toMatch(/<span class="grid shrink-0 text-right tabular-nums"><span aria-hidden="true" class="invisible [^"]*">00\u00A0%<\/span>/);
  });

  it("is measured anew for another name alone, never as the percent goes on", () => {
    const said = (percent: number) => (AnalysisPill({ pdf: pdf("a", percent) }) as ReactElement<{ said: string }>).props.said;
    expect(said(9)).toBe(said(10));
  });

  it("has the one Stop all pills have", () => {
    const last = (el: ReactElement) => {
      const all = (el.props as { children: ReactElement[] }).children;
      return all[all.length - 1].type;
    };
    expect(last(AnalysisPill({ pdf: pdf("a", 1) }))).toBe(PillStop);
    expect(last(LayingSaid({ line: { what: "arriving", said: "a", since: 0, stop: () => undefined } }))).toBe(PillStop);
    const page = readFileSync("src/ui/features/Workspace/Workspace.tsx", "utf8");
    expect(/<InCorner>([\s\S]*?)<\/InCorner>/.exec(page)![1]).not.toMatch(/<button\b/);
  });

  it("stands in the window's one stack, where a talk holds it back, whichever tab is in front", () => {
    // (the stack hidden over a talk: ./CornerStack.test)
    const app = readFileSync("src/App.tsx", "utf8");
    expect(app.match(/<AnalysisPills \/>/g)).toHaveLength(1);
    const source = readFileSync("src/ui/AnalysisPills.tsx", "utf8");
    expect(source).toMatch(/<InCorner>\s*<AnimatePresence>/);
    expect([typeof AnalysisPills, (AnalysisPill({ pdf: pdf("a", 1) }) as ReactElement).type, typeof InCorner]).toEqual(["function", CornerPill, "function"]);
  });

  it("is one for each PDF, in the order they were begun; its percent never goes back; gone once it is over", () => {
    analysisSaid(pdf("a", 10));
    analysisSaid(pdf("b", 0));
    analysisSaid(pdf("a", 40));
    analysisSaid(pdf("a", 20));
    expect(usePdfAnalyses.getState().all.map((x) => [x.sha256, x.percent])).toEqual([["a", 40], ["b", 0]]);
    analysisOver("a");
    expect(usePdfAnalyses.getState().all.map((x) => x.sha256)).toEqual(["b"]);
  });
});
