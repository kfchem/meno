/**
 * Whether the engine draws every molecule to the same last bit in the JavaScript engine the tests and the Windows app run in and in
 * the one the Mac app's web view runs in (docs/LAYOUT-2D.md, *The same drawing in every engine*).
 *
 *   npm run layout-engines                                   # all three lists -> .layout/engines.json; exits 1 where any differ
 *   npm run layout-engines -- --list=heldout --only=Menthol  # one list; names as they start
 *   npm run layout-engines -- --mac-engine=<path>            # the Mac's engine's shell, where it is not at its usual place
 *   npm run layout-engines -- --out=<file>                   # written there
 *
 * ./enginesEntry.ts is built into one plain script and run once in each: this script's own engine, and the shell of the Mac's (a
 * part of macOS, at MAC_ENGINE). Each molecule is compared number by number, bit for bit: an atom's place and depth, each H the
 * engine draws, each wedge. Where one differs it says by how much the atoms moved, in bond lengths. On a machine without the Mac's
 * engine it says so and exits 2: CI has none, and holds the same by src/lib/ownMath.test.ts instead.
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import type { Asked, ExactDrawing } from "./enginesEntry";
import { arg, commitOf, listsAsked, ownRoot } from "./checkout";

const here = dirname(fileURLToPath(import.meta.url));
/** Where macOS keeps the shell of its own JavaScript engine, the one its web views run. */
const MAC_ENGINE = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc";

const macEngine = arg("mac-engine") ?? MAC_ENGINE;
if (!existsSync(macEngine)) {
  console.error(`No shell of the Mac's JavaScript engine at ${macEngine}: this runs on a Mac (or give --mac-engine=<its path>).`);
  process.exit(2);
}

const asked: Asked[] = listsAsked().flatMap(({ list, entries }) => entries.map((m) => ({ list, ...m })));

// the entry built into one plain script, the molecules set in front of it
const dir = mkdtempSync(join(tmpdir(), "meno-engines-"));
const script = join(dir, "engines.js");
try {
  await build({
    configFile: false,
    logLevel: "error",
    build: {
      lib: {
        entry: resolve(here, "enginesEntry.ts"),
        formats: ["iife"],
        name: "menoEngines",
        fileName: () => "built.js",
      },
      outDir: dir,
      emptyOutDir: false,
      minify: false,
      reportCompressedSize: false,
    },
  });
  writeFileSync(script, `globalThis.menoAsked = ${JSON.stringify(asked)};\n${readFileSync(join(dir, "built.js"), "utf8")}`);

  /** The drawings one engine makes, by list and name. */
  const run = (engine: string): Map<string, ExactDrawing> => {
    const out = execFileSync(engine, [script], {
      encoding: "utf8",
      maxBuffer: 1 << 30,
    });
    const drawings = out
      .split("\n")
      .filter((l) => l.startsWith("{"))
      .map((l) => JSON.parse(l) as ExactDrawing);
    return new Map(drawings.map((d) => [`${d.list}/${d.name}`, d]));
  };
  const engines = [
    { name: "this script's engine", path: process.execPath },
    { name: "the Mac's engine", path: macEngine },
  ];
  const [ours, mac] = engines.map((e) => run(e.path));

  const bits = new DataView(new ArrayBuffer(8));
  const number = (hex: string) => {
    bits.setUint32(0, parseInt(hex.slice(0, 8), 16));
    bits.setUint32(4, parseInt(hex.slice(8), 16));
    return bits.getFloat64(0);
  };
  type Compared = {
    list: string;
    name: string;
    same: boolean;
    move?: number;
    changed?: string[];
  };
  const compared: Compared[] = asked.map(({ list, name }) => {
    const a = ours.get(`${list}/${name}`);
    const b = mac.get(`${list}/${name}`);
    if (!a || !b)
      return {
        list,
        name,
        same: false,
        changed: [!a ? "not drawn here" : "not drawn on the Mac's engine"],
      };
    const strip = ({ ms: _ms, ...d }: ExactDrawing) => JSON.stringify(d);
    if (strip(a) === strip(b)) return { list, name, same: true };
    const changed: string[] = [];
    let move: number | undefined;
    if (a.error !== b.error) changed.push("error");
    if (a.atoms && b.atoms && a.atoms.length === b.atoms.length) {
      move = Math.max(0, ...a.atoms.map((p, i) => Math.hypot(number(b.atoms![i].x) - number(p.x), number(b.atoms![i].y) - number(p.y))));
      if (a.atoms.some((p, i) => p.depth !== b.atoms![i].depth)) changed.push("depth");
    }
    if (JSON.stringify(a.hydrogens) !== JSON.stringify(b.hydrogens)) changed.push("H");
    if (JSON.stringify(a.wedges) !== JSON.stringify(b.wedges)) changed.push("wedge");
    return { list, name, same: false, move, changed };
  });

  const out = resolve(arg("out") ?? resolve(ownRoot, ".layout", "engines.json"));
  mkdirSync(dirname(out), { recursive: true });
  const seconds = (m: Map<string, ExactDrawing>) => [...m.values()].reduce((s, d) => s + d.ms, 0) / 1000;
  writeFileSync(
    out,
    JSON.stringify(
      {
        commit: commitOf(ownRoot),
        engines: engines.map((e, i) => ({
          ...e,
          seconds: seconds([ours, mac][i]),
        })),
        compared,
      },
      null,
      1,
    ),
  );
  const differ = compared.filter((c) => !c.same);
  for (const d of differ) {
    const parts = [
      ...(d.move ? [`largest move ${d.move.toPrecision(3)} bond lengths`] : []),
      ...(d.changed?.length ? [`${d.changed.join(", ")} changed`] : []),
    ];
    console.log(`${d.name} (${d.list}): ${parts.join("; ") || "differs past the atoms' places"}`);
  }
  console.log(
    `${compared.length - differ.length} of ${compared.length} drawings the same to the last bit in both engines, ${differ.length} not` +
      ` (drawn in ${seconds(ours).toFixed(1)} s here, ${seconds(mac).toFixed(1)} s in the Mac's engine) -> ${out}`,
  );
  process.exitCode = differ.length ? 1 : 0;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
