import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";

type Counts = Record<string, number>;

const root = fileURLToPath(new URL("../../../", import.meta.url));
const read = (name: string) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8")) as { entries?: Counts; files: Counts };
const ties = read("./shellTies.json");
const asks = read("./shellAsks.json");

/** The two rules on the shell, each with what is listed for it, and a text with it in each way of writing one: on lines 1 to `each`, the last of them no such thing. */
const RULES = [
  {
    of: "reach the desktop shell",
    rule: "shell/no-new-tie",
    list: "shellTies.json",
    listed: { ...ties.entries, ...ties.files },
    free: "src/lib/platform/app/example.ts",
    held: ["src/lib/platform/example.ts", "src/lib/platform/page/example.ts"],
    text: ['import { invoke } from "@tauri-apps/api/core";', 'const a = import("@tauri-apps/plugin-fs");', 'export { open } from "@tauri-apps/plugin-dialog";', 'export * from "@tauri-apps/api/path";', 'type W = typeof import("@tauri-apps/api/window");', 'import x from "./tauri-apps";'],
  },
  {
    of: "ask which shell this is",
    rule: "shell/no-new-ask",
    list: "shellAsks.json",
    listed: asks.files,
    free: "src/lib/platform/example.ts",
    held: [],
    text: ['import { isTauri } from "./core";', 'import { isTauri as inApp } from "./core";', "const a = core.isTauri();", "const b = globalThis.isTauri;", 'const c = globalThis["isTauri"];', "const d = isTauriLike();"],
  },
] as const;

/** How many places each of `files` has that `rule` refuses: the repository's own lint, that rule alone, turned on for the listed files too. */
async function places(rule: string, files: string[]): Promise<Counts> {
  // (named at run time: the config is JavaScript, with no types of its own)
  const at: string = new URL("eslint.config.js", `file://${root}`).href;
  const config = (await import(/* @vite-ignore */ at)).default as { rules?: Record<string, unknown> }[];
  const block = config.find((c) => c.rules && rule in c.rules)!;
  const parser = { files: ["**/*.{ts,tsx}"], languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } };
  const eslint = new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: [parser, { ...block, ignores: [] }] as never,
  });
  const out: Counts = {};
  for (const r of await eslint.lintFiles(files)) {
    const file = r.filePath.slice(root.length).split("\\").join("/");
    // (a file not read would count none, and pass)
    expect([file, r.fatalErrorCount]).toEqual([file, 0]);
    out[file] = r.messages.filter((m) => m.ruleId === rule).length;
  }
  return out;
}

/** The lines of a text `rule` refuses, as the repository lints it at `filePath`. */
async function refused(rule: string, text: readonly string[], filePath: string): Promise<number[]> {
  const [r] = await new ESLint({ cwd: root }).lintText(text.join("\n"), { filePath });
  return r.messages.filter((m) => m.ruleId === rule).map((m) => m.line);
}

describe.each(RULES)("the files that $of (docs/ARCHITECTURE.md, Meno in a browser page)", ({ rule, list, listed: counts, free, held, text }) => {
  const listed: Counts = counts;
  it(
    "each have no more places than listed, and are there: fewer, and the count is to be lowered (said, not failed)",
    async () => {
      const files = Object.keys(listed);
      expect(files.filter((f) => !existsSync(new URL(f, `file://${root}`)))).toEqual([]);
      const now = await places(rule, files);
      const under = files.filter((f) => now[f] < listed[f]).map((f) => `${f}: ${now[f]} now, cap ${listed[f]}: lower the cap`);
      if (under.length) console.warn(`The shell: lower these caps in src/lib/platform/${list}:\n${under.join("\n")}`);
      expect(files.filter((f) => now[f] > listed[f]).map((f) => `${f}: ${now[f]} now, cap ${listed[f]}`)).toEqual([]);
    },
    measured(3_000),
  );

  it(
    "are the only ones, with the platform: refused in any other, in each way of writing it; tests stand in for the shell",
    async () => {
      for (const at of ["src/lib/example.ts", "src/lib/settings/appSettings.ts", "scripts/browser/example.ts", ...held]) expect([at, await refused(rule, text, at)]).toEqual([at, [1, 2, 3, 4, 5]]);
      for (const at of ["src/lib/example.test.ts", free, Object.keys(listed)[0]]) expect([at, await refused(rule, text, at)]).toEqual([at, []]);
    },
    measured(3_000),
  );
});
