/**
 * One way in for the three scripts that make Meno's pictures and workspaces
 * without the app, each taking its manifest as an argument:
 *
 *   npm run draw-figures -- path/to/manifest.json
 *   npm run build-document -- path/to/manifest.json
 *   npm run still -- path/to/manifest.json
 *   npm run still -- --check
 *
 * It starts the script under Vitest (as the scripts need, so that the app's
 * modules load as they do in its tests) and ends with Vitest's own exit
 * status: 0 where it went well, otherwise not 0, with the reason written.
 * A relative path is taken from where `npm run` was typed. The manifest's
 * environment variable (named per script below) still works where no
 * argument is given.
 */
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Each script: its Vitest config, the environment variable its manifest is also given in, the npm line, and what it can be asked besides. */
export const TOOLS = {
  draw: { config: "scripts/figure/draw/vitest.config.ts", variable: "MENO_DRAW_MANIFEST", npm: "npm run draw-figures", filters: { run: [] } },
  document: { config: "scripts/document/vitest.config.ts", variable: "MENO_DOCUMENT_MANIFEST", npm: "npm run build-document", filters: { run: [] } },
  still: { config: "scripts/figure/still/vitest.config.ts", variable: "STILL_MANIFEST", npm: "npm run still", filters: { run: ["still.stage"], check: ["check.stage"] } },
};

/**
 * What to run for `tool` given its arguments `argv`: `{ config, filter, env }`,
 * `env` being what is added to the environment; or an error that says how to
 * use it. `env` is the environment it is run in, `cwd` where it was typed.
 */
export function parseRun(tool, argv, env = process.env, cwd = process.cwd()) {
  const t = TOOLS[tool];
  if (!t) throw new Error(`unknown script "${tool}": give one of ${Object.keys(TOOLS).join(", ")}`);
  const usage = `${t.npm} -- path/to/manifest.json${t.filters.check ? `   (or ${t.npm} -- --check)` : ""}`;
  let check = false;
  const paths = [];
  for (const a of argv) {
    if (a === "--check" && t.filters.check) check = true;
    else if (a.startsWith("--") && a.length > 2) throw new Error(`unknown option ${a}. Use: ${usage}`);
    else paths.push(a);
  }
  if (check) {
    if (paths.length) throw new Error(`--check takes no manifest (it draws nothing). Use: ${usage}`);
    return { config: t.config, filter: t.filters.check, env: {} };
  }
  if (paths.length > 1) throw new Error(`one manifest at a time, not ${paths.length}. Use: ${usage}`);
  const base = env.INIT_CWD || cwd;
  if (paths.length === 1) return { config: t.config, filter: t.filters.run, env: { [t.variable]: resolve(base, paths[0]) } };
  if (env[t.variable]) return { config: t.config, filter: t.filters.run, env: {} };
  throw new Error(`no manifest given. Use: ${usage}`);
}

/** The script run; its exit status. */
function main(argv) {
  let plan;
  try {
    plan = parseRun(argv[0], argv.slice(1));
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  const r = spawnSync(process.execPath, [resolve(ROOT, "node_modules/vitest/vitest.mjs"), "run", "--config", plan.config, ...plan.filter], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, ...plan.env },
  });
  if (r.error) {
    console.error(`could not start Vitest: ${r.error.message}`);
    return 1;
  }
  return r.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
