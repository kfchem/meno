// The type check of the whole project: the app, then the scripts that run the app's own code with it (scripts/tsconfig.json), then the
// tools with settings of their own, one after the other, each given the room the app needs (docs/RELEASING.md). The first that fails
// ends it, with its errors shown.

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOM_MB = 6144;
const PARTS = ["tsconfig.json", "scripts/tsconfig.json", "scripts/depiction/tsconfig.json", "scripts/fonts/tsconfig.json", "scripts/layout/tsconfig.json"];

const root = fileURLToPath(new URL("..", import.meta.url));
for (const part of PARTS) {
  const { status } = spawnSync(process.execPath, [`--max-old-space-size=${ROOM_MB}`, "node_modules/typescript/bin/tsc", "-p", part], { cwd: root, stdio: "inherit" });
  if (status !== 0) {
    console.error(`typecheck: ${part} did not pass`);
    process.exit(status ?? 1);
  }
}
