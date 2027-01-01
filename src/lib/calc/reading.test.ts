// The document, and what it calls, run on no reader of calculation output and no plugin: these are named in ./reading, and filled in by the shell.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import { reached } from "../../testing/importsReached";
import { measured } from "../../testing/timeouts";
import { processFileContent } from "../../ui/features/Workspace/utils/io";
import { NotRead } from "./found";
import { kindById, registerKinds } from "../io/kinds";
import { MANIFESTS } from "../plugins/known";
import { fillReading, MENO_ALONE, reading } from "./reading";

/** The readers, the plugins' code, their environments, their processes and the jobs. */
const READS_OR_RUNS = (module: string) => /^lib\/(calc\/(read|readingHere|asks|workers|client|builtin|builtinWorker|menoAlone|menoReads|probe)|plugins\/(online|installed|process|firstSetUp|awake|queue|idle|usedBefore)|roles\/worker|pyEnv|runners|jobs)\.ts$|\/workflow\/keptJobs\.ts$/.test(module);

const CUBE = " cube\n a grid\n    1    0.0    0.0    0.0\n    1    1.0    0.0    0.0\n    1    0.0    1.0    0.0\n    1    0.0    0.0    1.0\n    8    8.0    0.0    0.0    0.0\n  0.1\n";
/** A WFX file of made-up numbers: an O and an H, one orbital of two primitives. */
const WFX = Object.entries({
  Title: "made up",
  Keywords: "GTO",
  "Number of Nuclei": "2",
  "Number of Occupied Molecular Orbitals": "1",
  "Number of Perturbations": "0",
  "Nuclear Names": "O1\nH2",
  "Atomic Numbers": "8\n1",
  "Nuclear Charges": "8.0\n1.0",
  "Nuclear Cartesian Coordinates": "0 0 0\n0 0 1.8",
  "Net Charge": "0",
  "Electronic Spin Multiplicity": "1",
  "Number of Primitives": "2",
  "Primitive Centers": "1 2",
  "Primitive Types": "1 1",
  "Primitive Exponents": "1.2 0.8",
  "Molecular Orbital Occupation Numbers": "2",
  "Molecular Orbital Energies": "-0.5",
  "Molecular Orbital Spin Types": "Alpha and Beta",
  "Molecular Orbital Primitive Coefficients": "<MO Number>\n1\n</MO Number>\n0.5 0.2",
  "Energy = T + Vne + Vee + Vnn": "-75.0",
})
  .map(([name, held]) => `<${name}>\n${held}\n</${name}>\n`)
  .join("");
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

  it.each(["ui/features/Workspace/document.ts", "ui/features/Workspace/Workspace.tsx"])(
    "loads nothing that reaches the desktop shell, and nor does its page: %s",
    (file) => {
      const shell = (module: string) => /^@tauri-apps\/|^lib\/platform\/app\//.test(module);
      expect(reached(file, shell, true).apart).toEqual([]);
      // (which the entry of the app does)
      expect(reached("lib/platform/start.ts", shell, true).apart).not.toEqual([]);
    },
    measured(3_000),
  );

  it("is asked through a registry that loads no chemistry and no layout, nor does the set-up of the tests, which fills it in before a test stands in for any of them", () => {
    for (const file of ["lib/calc/reading.ts", "test/pluginsInPlace.ts"]) expect(reached(file, (module) => /^lib\/(chem|layout)\//.test(module), true).apart).toEqual([]);
  });

  it("is told from what the app fills in, which loads them all", () => {
    const ends = reached("lib/platform/startReaders.ts", READS_OR_RUNS, true).apart.map((way) => way.split(" > ").pop());
    expect(ends).toEqual(expect.arrayContaining(["lib/calc/read.ts", "lib/calc/asks.ts", "lib/calc/workers.ts", "lib/plugins/process.ts", "lib/roles/worker.ts", "lib/pyEnv.ts", "lib/jobs.ts"]));
  }, measured(1_500));
});

describe("with nothing filled in, as in a browser page,", () => {
  const filled = reading();
  beforeEach(() => fillReading(MENO_ALONE));
  afterEach(() => {
    fillReading(filled);
    registerKinds([]);
  });

  it.each([
    ["orbital.cube", CUBE, ["O"]],
    ["made-up.wfx", WFX, ["O", "H"]],
  ])("a calculation's file Meno reads itself is read, as by the app's readers: %s", async (name, text, elements) => {
    const alone = await processFileContent(name, text);
    expect(alone.molecules3d?.[0].atoms.map((a) => a.el)).toEqual(elements);
    expect(alone.molecules3d?.[0].calc?.readers).toEqual(["meno"]);
    fillReading(filled);
    expect(await processFileContent(name, text)).toEqual(alone);
  });

  it("a promise of such a file is given: it is kept as the app keeps one", async () => {
    const calc = (await processFileContent("orbital.cube", CUBE)).molecules3d![0].calc!;
    expect((await (await import("./asks")).heldOutput(calc.source!.sha256))?.text).toBe(CUBE);
  });

  it("a kind only a plugin reads is one nothing reads, in the words for such a file", async () => {
    registerKinds(MANIFESTS);
    const plugins = MANIFESTS.flatMap((m) => m.kinds ?? []).map((k) => kindById(k.id)).find((k) => k?.output);
    expect(plugins).toBeTruthy();
    const failed = await processFileContent("water.out", "made up", plugins).catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(NotRead);
    expect(failed).toMatchObject({ message: "No plugin added reads water.out.", suggest: [] });
  });

  it("a structure's file is read by Meno, as with its readers", async () => {
    const alone = await processFileContent("water.xyz", XYZ);
    expect(alone.molecules3d?.[0].atoms).toHaveLength(3);
    fillReading(filled);
    expect(await processFileContent("water.xyz", XYZ)).toEqual(alone);
  });

  it("a SMILES is Meno's own to draw, no plugin's", async () => {
    expect(await reading().smilesDrawn("CCO")).toBeNull();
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

  it("fills in none in a browser page, where Meno still reads a cube", async () => {
    await import("../platform/startReaders");
    const { reading: here, MENO_ALONE: alone } = await import("./reading");
    expect(here()).toBe(alone);
    const { processFileContent: read } = await import("../../ui/features/Workspace/utils/io");
    expect((await read("orbital.cube", CUBE)).molecules3d).toHaveLength(1);
  }, measured(3_000));

  it("does so in the page's entry, before the first draw", () => {
    const main = readFileSync(new URL("../../main.tsx", import.meta.url), "utf8");
    const at = main.indexOf('import "./lib/platform/startReaders";');
    expect(at).toBeGreaterThan(main.indexOf('import "./lib/platform/start";'));
    expect(at).toBeLessThan(main.indexOf("beforeFirstDraw("));
  });
});
