import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";

type Ties = { files: Record<string, number> };

const root = fileURLToPath(new URL("../../../", import.meta.url));
const listed: Ties["files"] = (JSON.parse(readFileSync(new URL("./shellTies.json", import.meta.url), "utf8")) as Ties).files;

/** The repository's own lint, the listed files linted as well: its rule on the shell alone, turned on for them too. */
async function places(files: string[]): Promise<Record<string, number>> {
  // (named at run time: the config is JavaScript, with no types of its own)
  const at: string = new URL("eslint.config.js", `file://${root}`).href;
  const config = (await import(/* @vite-ignore */ at)).default as { files?: string[]; ignores?: string[]; plugins?: Record<string, unknown> }[];
  const tie = config.find((c) => c.plugins && "shell" in c.plugins)!;
  const parser = { files: ["**/*.{ts,tsx}"], languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } };
  const eslint = new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: [parser, { ...tie, ignores: [] }] as never,
  });
  const out: Record<string, number> = {};
  for (const r of await eslint.lintFiles(files)) {
    const file = r.filePath.slice(root.length).split("\\").join("/");
    // (a file not read would count none, and pass)
    expect([file, r.fatalErrorCount]).toEqual([file, 0]);
    out[file] = r.messages.filter((m) => m.ruleId === "shell/no-new-tie").length;
  }
  return out;
}

/** What a text is refused for, as the repository lints it at `filePath`. */
async function refused(text: string, filePath: string): Promise<number[]> {
  const [r] = await new ESLint({ cwd: root }).lintText(text, { filePath });
  return r.messages.filter((m) => m.ruleId === "shell/no-new-tie").map((m) => m.line);
}

const TIES = ['import { invoke } from "@tauri-apps/api/core";', 'const a = import("@tauri-apps/plugin-fs");', 'export { open } from "@tauri-apps/plugin-dialog";', 'export * from "@tauri-apps/api/path";', 'type W = typeof import("@tauri-apps/api/window");', 'import x from "./tauri-apps";'].join("\n");

describe("the files that reach the desktop shell (docs/ARCHITECTURE.md, Meno in a browser page)", () => {
  it(
    "each have no more places than listed, and are there: fewer, and the count is to be lowered (said, not failed)",
    async () => {
      const files = Object.keys(listed);
      expect(files.filter((f) => !existsSync(new URL(f, `file://${root}`)))).toEqual([]);
      const now = await places(files);
      const under = files.filter((f) => now[f] < listed[f]).map((f) => `${f}: ${now[f]} now, cap ${listed[f]}: lower the cap`);
      if (under.length) console.warn(`Shell ties: lower these caps in src/lib/platform/shellTies.json:\n${under.join("\n")}`);
      expect(files.filter((f) => now[f] > listed[f]).map((f) => `${f}: ${now[f]} now, cap ${listed[f]}`)).toEqual([]);
    },
    measured(3_000),
  );

  it(
    "are the only ones: an import of the shell is refused in any other, in each way of writing one; tests stand in for it",
    async () => {
      expect(await refused(TIES, "src/lib/example.ts")).toEqual([1, 2, 3, 4, 5]);
      expect(await refused(TIES, "scripts/browser/example.ts")).toEqual([1, 2, 3, 4, 5]);
      expect(await refused(TIES, "src/lib/example.test.ts")).toEqual([]);
      expect(await refused(TIES, Object.keys(listed)[0])).toEqual([]);
    },
    measured(3_000),
  );
});
