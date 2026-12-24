import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The import statements of a module of src, in order - those of types alone, which run nothing, apart. */
function importsOf(path: string): { runs: string[]; types: string[] } {
  const text = readFileSync(new URL(path, import.meta.url), "utf8");
  const all = [...text.matchAll(/^\s*import\s([^;]*?)["']([^"']+)["']/gm)];
  return { runs: all.filter((m) => !/^type\s/.test(m[1])).map((m) => m[2]), types: all.filter((m) => /^type\s/.test(m[1])).map((m) => m[2]) };
}

describe("a press let go outside the window, watched for before any other listener but whose a touch is and which button a press is", () => {
  it("by the module main.tsx imports third, which imports only the watch, whose own imports are of types alone", () => {
    expect(importsOf("./main.tsx").runs.slice(0, 3)).toEqual(["./touchesFirst", "./ctrlPressFirst", "./releasesFirst"]);
    expect(importsOf("./releasesFirst.ts").runs).toEqual(["./ui/features/Workspace/store/gesture"]);
    expect(importsOf("./ui/features/Workspace/store/gesture.ts").runs).toEqual([]);
  });
});
