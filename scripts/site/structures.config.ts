import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The hero's structures (structures.stage.ts) are drawn by the app's own code, run as Vitest runs the tests,
// from the repository's root, so that its modules load as they do there.
const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
export default defineConfig({
  root,
  test: { environment: "node", silent: false, include: ["scripts/site/structures.stage.ts"], testTimeout: 5 * 60 * 1000 },
});
