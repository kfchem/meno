// The document, and what it calls, run on no reader of calculation output and no plugin: these are named in ./reading, and filled in by the shell.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kindOf } from "../io/kinds";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import { reached } from "../../testing/importsReached";
import { measured } from "../../testing/timeouts";
import { processFileContent } from "../../ui/features/Workspace/utils/io";
import { NotRead } from "./found";
import { fillReading, NOTHING_READS, reading } from "./reading";

/** The readers, the plugins' code, their environments, their processes and the jobs. */
const READS_OR_RUNS = (module: string) => /^lib\/(calc\/(read|readingHere|asks|workers|client|builtin|builtinWorker|menoReads|probe)|plugins\/(online|installed|process|firstSetUp|awake|queue|idle|usedBefore)|roles\/worker|pyEnv|runners|jobs)\.ts$|\/workflow\/keptJobs\.ts$/.test(module);

const CUBE = " cube\n a grid\n    1    0.0    0.0    0.0\n    1    1.0    0.0    0.0\n    1    0.0    1.0    0.0\n    1    0.0    0.0    1.0\n    8    8.0    0.0    0.0    0.0\n  0.1\n";
const XYZ = "3\nwater\nO 0 0 0\nH 0.96 0 0\nH -0.24 0.93 0\n";

describe("the document (lib/calc/reading)", () => {
  it.each(["ui/features/Workspace/document.ts", "ui/features/Workspace/utils/io.ts", "ui/features/Workspace/utils/drawingFiles.ts", "ui/features/Workspace/chem/fromSmiles.ts"])(
    "loads no reader of calculation output, no plugin's code and no job's: %s",
    (file) => {
      const { apart, lost } = reached(file, READS_OR_RUNS, true);
      expect(apart).toEqual([]);
      expect(lost).toEqual([]);
    },
    measured(1_500),
  );

  it("is told from what the app fills in, which loads them all", () => {
    const ends = reached("lib/platform/startReaders.ts", READS_OR_RUNS, true).apart.map((way) => way.split(" > ").pop());
    expect(ends).toEqual(expect.arrayContaining(["lib/calc/read.ts", "lib/calc/asks.ts", "lib/calc/workers.ts", "lib/plugins/process.ts", "lib/roles/worker.ts", "lib/pyEnv.ts", "lib/jobs.ts"]));
  }, measured(1_500));
});

describe("with nothing filled in, as in a browser page,", () => {
  const filled = reading();
  beforeEach(() => fillReading(NOTHING_READS));
  afterEach(() => fillReading(filled));

  it("a calculation's output is one nothing reads, in the words for such a file", async () => {
    const kind = kindOf("orbital.cube", CUBE);
    expect(kind?.output).toBeTruthy();
    const failed = await processFileContent("orbital.cube", CUBE, kind).catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(NotRead);
    expect(failed).toMatchObject({ message: "No plugin added reads orbital.cube.", suggest: [] });
  });

  it("a structure's file is read by Meno, as with its readers", async () => {
    const alone = await processFileContent("water.xyz", XYZ);
    expect(alone.molecules3d?.[0].atoms).toHaveLength(3);
    fillReading(filled);
    expect(await processFileContent("water.xyz", XYZ)).toEqual(alone);
  });

  it("no plugin is at hand to draw a SMILES", async () => {
    expect(await reading().smilesAtHand()).toBe(false);
  });
});

describe("the shell, as it starts,", () => {
  beforeEach(() => vi.resetModules());
  afterEach(takenAway);

  it("fills them in in the app, asking the shell for nothing", async () => {
    const shell = standInShell();
    await import("../platform/startReaders");
    const [{ reading: here }, { readingHere }] = [await import("./reading"), await import("./readingHere")];
    expect(here()).toBe(readingHere);
    expect(shell.lines).toEqual([]);
  }, measured(3_000));

  it("fills in none in a browser page", async () => {
    await import("../platform/startReaders");
    const { reading: here, NOTHING_READS: none } = await import("./reading");
    expect(here()).toBe(none);
  }, measured(3_000));

  it("does so in the page's entry, before the first draw", () => {
    const main = readFileSync(new URL("../../main.tsx", import.meta.url), "utf8");
    const at = main.indexOf('import "./lib/platform/startReaders";');
    expect(at).toBeGreaterThan(main.indexOf('import "./lib/platform/start";'));
    expect(at).toBeLessThan(main.indexOf("beforeFirstDraw("));
  });
});
