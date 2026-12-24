import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CornerPill, CornerStack } from "./CornerStack";

const html = (el: Parameters<typeof renderToString>[0]) => renderToString(el).replace(/<!-- -->/g, "");
/** Every element's classes, in the page's order. */
const classes = (s: string) => [...s.matchAll(/class="([^"]*)"/g)].map((m) => m[1].split(" "));

/** Every source file under a folder, its tests aside. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sources(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : [];
  });
}

describe("the stack at the page's bottom right", () => {
  it("is one column up from the corner: the cards, then what is under way under them - only the column itself placed", () => {
    const s = html(
      <CornerStack right={12}>
        <i>card 1</i>
        <i>card 2</i>
      </CornerStack>,
    );
    const [stack, cards, under] = classes(s);
    expect(stack).toEqual(expect.arrayContaining(["absolute", "bottom-3", "flex", "flex-col", "w-80"]));
    expect(s).toContain('style="right:12px"');
    // (8 px apart; what is under way after them, each with its own 8 px over it, at the column's right)
    expect(cards).toEqual(["flex", "flex-col", "gap-2"]);
    expect(under).toEqual(["flex", "flex-col", "items-end"]);
    expect(s.indexOf("card 2")).toBeLessThan(s.indexOf("items-end"));
    expect(classes(s).filter((c) => c.includes("absolute") || c.includes("fixed"))).toHaveLength(1);
  });

  it("holds what is under way in the column's flow, its room made from none; none of it over a talk", () => {
    const s = html(<CornerPill said="a">Mapping…</CornerPill>);
    expect(s).toMatch(/^<div style="height:0(px)?"><div class="pt-2">/);
    expect(classes(s).flat()).not.toContain("absolute");
    expect(classes(s).flat()).not.toContain("fixed");
    expect(classes(html(<CornerStack right={12} talk />))[2]).toEqual(["hidden"]);
  });

  it("is the only thing placed there: none of the page's other parts stands at a distance of its own from the bottom right", () => {
    const all = sources("src/ui").map((p) => [p.split("\\").join("/"), readFileSync(p, "utf8")] as const);
    expect(all.length).toBeGreaterThan(100);
    // (the corner's distance from the right, worked out for the stack alone: ./pageCorner)
    expect(all.filter(([, s]) => /cornerRight\(/.test(s)).map(([p]) => p).sort()).toEqual(["src/ui/features/Workspace/followPageEdge.ts", "src/ui/pageCorner.ts"]);
    // (and what a workspace says is under way goes into it)
    const page = all.find(([p]) => p.endsWith("/Workspace/Workspace.tsx"))![1];
    const inCorner = /<InCorner>([\s\S]*?)<\/InCorner>/.exec(page)![1];
    // (each by its key: the atom map being made, a Clean up that takes long, and the rest)
    expect([...inCorner.matchAll(/<CornerPill\s+key="([^"]+)"/g)].map((m) => m[1])).toEqual(["mapping", "cleaning", "working"]);
    expect(page.match(/<CornerPill\b/g)).toHaveLength(3);
  });
});
