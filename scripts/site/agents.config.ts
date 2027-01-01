import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The page for agents' one stage (agents.stage.ts) runs as Vitest runs the tests, from the repository's root, so that the app's
// modules load as they do there: it writes the page's made sections from the app's own code.
const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
export default defineConfig({
  root,
  test: { environment: "node", silent: false, include: ["scripts/site/agents.stage.ts"] },
});
