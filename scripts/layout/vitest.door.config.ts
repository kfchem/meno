import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The one door's gate (`npm run layout-one-door`): the one file, src/ui/features/Workspace/chem/cleanUp.door.ts, run as Vitest runs
// the tests - from the repository's root, with the same setup - but never by the whole test run, which takes only files ending in
// .test.ts. It exits non-zero where any of its checks fails.
const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
export default defineConfig({
  root,
  test: {
    environment: "node",
    setupFiles: ["src/test/pluginsInPlace.ts"],
    include: ["src/**/*.door.ts"],
    testTimeout: 2 * 60 * 60 * 1000,
  },
});
