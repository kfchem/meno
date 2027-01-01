import { defineConfig } from "vitest/config";

// Unit tests cover pure TypeScript (parsers, reducers, stores), the
// website's build script, and the third-party notices against the lock files. They run in Node without the Vite app plugins; GUI
// behaviour still needs manual checks.
export default defineConfig({
  test: {
    environment: "node",
    // (plugins as if put in place, from their manifests in src/test/plugins: src/test/pluginsInPlace)
    setupFiles: ["src/test/pluginsInPlace.ts"],
    include: ["src/**/*.test.{ts,tsx}", "scripts/site/**/*.test.mjs", "scripts/site/**/*.test.ts", "scripts/patch-*.test.mjs", "scripts/release-config.test.mjs", "scripts/licenses/**/*.test.mjs", "scripts/templates/**/*.test.ts", "scripts/figure/*.test.{mjs,ts}", "scripts/figure/draw/**/*.test.ts", "scripts/document/**/*.test.ts", "scripts/browser/**/*.test.ts"],
  },
});
