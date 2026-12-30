// The parts of the page stay apart (docs/ARCHITECTURE.md, *A part fetched when it is needed*): what a page that is not Meno's fetches to
// show a drawing has nothing of a part with a door; and nothing takes anything from inside a part but through its door.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { expect, it } from "vitest";
import { reached, runsOn, SRC } from "../../../../testing/importsReached";
import { measured } from "../../../../testing/timeouts";
import { isOf, OFF_THE_PAGE, PART_FILES } from "./files";
import type { PartName } from "./registry";

const NAMES = Object.keys(PART_FILES) as PartName[];
const PARTS_AT = "ui/features/Workspace/parts/";
const named = (file: string) => relative(SRC, file).split("\\").join("/");

/** Every source file under src, but the tests and what only they use. */
const sources = (readdirSync(SRC, { recursive: true }) as string[]).map((f) => f.split("\\").join("/")).filter((f) => /\.tsx?$/.test(f) && !/\.(test|fixture|door|d)\.tsx?$/.test(f) && !/^(test|testing)\//.test(f));

/** What `file` imports as it is written, each by its path under src. */
const importsOf = (file: string): string[] =>
  runsOn(readFileSync(join(SRC, file), "utf8"))
    .filter((spec) => spec.startsWith("."))
    .map((spec) => resolve(SRC, dirname(file), spec.replace(/\?.*$/, "")))
    .map((at) => named([at, `${at}.ts`, `${at}.tsx`, join(at, "index.ts")].find((p) => /\.[a-z]+$/i.test(p) && existsSync(p)) ?? at));

it("what a page that is not Meno's loads with the page has nothing of a part with a door", () => {
  const { apart, modules } = reached("web/workspace/editor.tsx", (m) => NAMES.some((name) => isOf(name, m)) || OFF_THE_PAGE.includes(m) || m === `${PARTS_AT}all.ts`, true);
  expect(apart).toEqual([]);
  expect(modules).toContain(`${PARTS_AT}onNeed.ts`);
  // (nor a grammar: a text's kind is told, and its words kept, without one)
  expect(modules.filter((m) => m.startsWith("@lezer/") || m === "lib/text/markdown.ts")).toEqual([]);
  // (the page's own files of each part, still there: its records are kept, moved and saved without it)
  for (const name of NAMES) for (const file of PART_FILES[name].page) expect(modules, file).toContain(file);
}, measured(3_000));

it("a door is opened by the two lists alone, and nothing outside a part imports a file inside it", () => {
  const wrong: string[] = [];
  for (const file of sources) {
    const doors = file === `${PARTS_AT}all.ts` || file === `${PARTS_AT}onNeed.ts`;
    for (const at of importsOf(file))
      for (const name of NAMES) {
        if (!isOf(name, at) || isOf(name, file)) continue;
        if (doors && at === `${PARTS_AT}${name}.ts`) continue;
        if (!at.startsWith(PARTS_AT) && PART_FILES[name].window.some((w) => file.startsWith(w))) continue;
        wrong.push(`${file} imports ${at}, of ${name}`);
      }
  }
  expect(wrong).toEqual([]);
}, measured(3_000));

it("each file named as a part's, or as the page's of one, is there", () => {
  for (const at of [...OFF_THE_PAGE, ...NAMES.flatMap((name) => [...PART_FILES[name].own, ...PART_FILES[name].page, ...PART_FILES[name].window])]) expect(existsSync(join(SRC, at)), at).toBe(true);
});

it("the app begins with every part, and the page that is not Meno's with none", () => {
  const at = (file: string) => readFileSync(join(SRC, file), "utf8");
  expect(at("ui/features/Workspace/index.ts")).toContain('import "./parts/all";');
  expect(runsOn(at("web/workspace/editor.tsx"))).toContain("../../ui/features/Workspace/parts/onNeed");
});
