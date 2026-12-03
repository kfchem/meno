import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Clean-up timed on a canvas (`npm run layout-timing-command`): the one file, src/ui/features/Workspace/chem/cleanUp.timing.ts,
// run as Vitest runs the tests - from the repository's root, with the same setup - but never by the whole test run, which takes
// only files ending in .test.ts.
const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
export default defineConfig({
  root,
  test: {
    environment: "node",
    setupFiles: ["src/test/pluginsInPlace.ts"],
    include: ["src/**/*.timing.ts"],
    testTimeout: 60 * 60 * 1000,
  },
});
