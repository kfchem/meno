// A drawing is laid out and written as a picture with no file, no store and nothing of the desktop shell reached (./drawingLayout;
// docs/ARCHITECTURE.md, *Meno in a browser page*): what only shows a structure takes that file, and all it runs on, and no more.
import { describe, expect, it } from "vitest";
import { reached, runsOn, shellOrStore } from "../../../testing/importsReached";
import { measured } from "../../../testing/timeouts";

describe("a drawing laid out and written as a picture", () => {
  it(
    "reaches no file, no store and nothing of the desktop shell",
    () => {
      const { apart, modules, lost } = reached("ui/features/Workspace/drawingLayout.ts", shellOrStore);
      expect(apart).toEqual([]);
      // (what it does run on is followed, every file of it found)
      expect(lost).toEqual([]);
      expect(modules).toEqual(expect.arrayContaining(["lib/layout/engine.ts", "lib/chem/layout2d.ts", "lib/settings/drawnBy.ts"]));
    },
    measured(1_000),
  );

  it("is told from what does reach them, in each way of writing an import, those of types only aside", () => {
    expect(runsOn('import a from "a"; import { type B } from "b"; import type { C } from "c"; import "d"; export { e } from "e"; export type { F } from "f"; export * from "g"; const h = () => import("h"); import i, { type I } from "i";')).toEqual(["a", "d", "e", "g", "h", "i"]);
    const { apart } = reached("lib/settings/appSettings.ts", shellOrStore);
    // (the store alone: how the settings are kept, and so what else that file reaches, is not this test's to pin)
    expect(apart).toEqual(expect.arrayContaining(["lib/settings/appSettings.ts", "lib/settings/appSettings.ts > zustand"]));
  }, measured(300));
});
