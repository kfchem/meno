// Draws the dictionary's complexes, and its other compounds of twenty atoms or more, ahead: `npm run complexes`, about four minutes. To be run when a change to the layout, or to the
// dictionary, changes how one is drawn - src/ui/features/Workspace/chem/complexesKept.test.ts says so. `ONLY=BrettPhos npm run complexes`
// draws those alone whose names that expression finds, and leaves the others as they are kept.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { it, vi } from "vitest";
import { complexKey, type KeptComplex } from "../../src/ui/features/Workspace/chem/complexesKept";
import { compoundDrawn } from "./draw";
import { complexesToKeep } from "./names";

// (Meno's own engine draws them: no plugin is asked)
vi.mock("../../src/lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const FILE = resolve(process.cwd(), "src/ui/features/Workspace/chem/complexesKept.json");

it("draws the complexes", async () => {
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const before = new Map(only ? (JSON.parse(readFileSync(FILE, "utf8")) as KeptComplex[]).map((k) => [k.of, k]) : []);
  const kept = new Map<string, KeptComplex>();
  for (const { name, s } of complexesToKeep()) {
    const of = complexKey(s);
    // (one complex by two names: once)
    if (kept.has(of)) continue;
    const was = before.get(of);
    if (was && !only!.test(name)) {
      kept.set(of, was);
      continue;
    }
    if (only && !only.test(name)) continue;
    kept.set(of, await compoundDrawn({ name, s }));
  }
  writeFileSync(FILE, `[\n${[...kept.values()].map((k) => JSON.stringify(k)).join(",\n")}\n]\n`);
  console.log(`${kept.size} complexes kept`);
});
