import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseRun } from "./run.mjs";

describe("how the figure scripts take their manifest", () => {
  it("a path is taken from where npm run was typed, and put in the script's own variable", () => {
    expect(parseRun("still", ["m.json"], { INIT_CWD: "/work/job" })).toEqual({ config: "scripts/figure/still/vitest.config.ts", filter: ["still.stage"], env: { STILL_MANIFEST: resolve("/work/job", "m.json") } });
    expect(parseRun("draw", ["/abs/m.json"], { INIT_CWD: "/work/job" }).env).toEqual({ MENO_DRAW_MANIFEST: resolve("/abs/m.json") });
    expect(parseRun("document", ["sub/r.json"], {}, "/here").env).toEqual({ MENO_DOCUMENT_MANIFEST: resolve("/here", "sub/r.json") });
  });

  it("no argument: the variable still does, and nothing else is set; neither is an error that says how", () => {
    expect(parseRun("draw", [], { MENO_DRAW_MANIFEST: "x.json" }).env).toEqual({});
    expect(() => parseRun("still", [], {})).toThrow(/no manifest given. Use: npm run still -- path\/to\/manifest.json/);
  });

  it("the still alone has --check, which names the check and takes no manifest", () => {
    expect(parseRun("still", ["--check"], {})).toEqual({ config: "scripts/figure/still/vitest.config.ts", filter: ["check.stage"], env: {} });
    expect(() => parseRun("still", ["--check", "m.json"], {})).toThrow(/takes no manifest/);
    expect(() => parseRun("draw", ["--check"], {})).toThrow(/unknown option --check/);
  });

  it("more than one manifest, an unknown option or an unknown script is refused", () => {
    expect(() => parseRun("still", ["a.json", "b.json"], {})).toThrow(/one manifest at a time, not 2/);
    expect(() => parseRun("still", ["--frobnicate", "a.json"], {})).toThrow(/unknown option --frobnicate/);
    expect(() => parseRun("nothing", [], {})).toThrow(/unknown script/);
  });
});
