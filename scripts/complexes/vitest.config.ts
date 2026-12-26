import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The complexes' one stage (`write.stage.ts`) runs as Vitest runs the tests, from the repository's root, so that the app's modules load as
// they do there: it writes src/ui/features/Workspace/chem/complexesKept.json.
const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
export default defineConfig({
  root,
  test: { environment: "node", silent: false, include: ["scripts/complexes/write.stage.ts"], testTimeout: 60 * 60 * 1000 },
});
