/**
 * How long the engine takes over each molecule, the same way every time:
 * one call first, untimed, then five timed, the median kept - with what the
 * engine keeps of its last drawings forgotten before every call (cold), or
 * not (`--warm`: a call that finds its molecule kept is a copy). And two
 * checkouts timed turn and turn about, in rounds, so that a difference can
 * be read against how much one checkout's own rounds spread.
 *
 *   npm run layout-timing                                        # all three lists -> .layout/timing.json
 *   npm run layout-timing -- --list=heldout --only=Menthol       # one list; names as they start
 *   npm run layout-timing -- --warm                              # what the engine keeps not forgotten
 *   npm run layout-timing -- --what=read                         # reading each drawing back, not making it
 *   npm run layout-timing -- --root=<another checkout>           # that checkout's engine
 *   npm run layout-timing -- --rounds=5 --against=<checkout>     # this checkout and that one, five rounds each
 *   npm run layout-timing -- --out=<file>                        # written there
 *
 * `--what=engine` (the default) times layout2D on each molecule, and for a
 * complex placedAbbreviation, which lays its label's structure out; `--what=read`
 * times reading a molecule's own drawing back - notAsGiven, and readStereo
 * on drawnOf - for the molecules of the first two lists (a complex's input
 * to the engine is not handed out).
 *
 * The machine's load over one minute is written at the start and the end of
 * each run; a run with either at LOUD_LOAD or more is marked loud, and in
 * rounds that round is run once more, both kept - if the load has fallen
 * below LOUD_LOAD by then: on a machine that stays busy, a second loud run
 * would only double the time. Nothing here says what is
 * slower: the numbers are reported, not judged.
 */

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { listTimes, median, medianAbsoluteDeviation, timesOf, TIMED_CALLS, type ListTimes } from "../../src/lib/layout/testdata/measure";
import { arg, commitOf, flag, listsAsked, measuredIn, measuredRoot, ownRoot } from "./checkout";

/** The load over one minute (os.loadavg) at which a run is too loud to time by: a guess, kept here to change in one place. */
const LOUD_LOAD = 4;

const what = arg("what") ?? "engine";
if (what !== "engine" && what !== "read") throw new Error("--what= takes engine or read");
const warm = flag("warm");

/** One run's times over one checkout, in milliseconds. */
type Run = {
  commit: string;
  root: string;
  what: string;
  cold: boolean;
  /** The load over one minute at the start of the run and at its end. */
  load: { start: number; end: number };
  loud: boolean;
  /** Each molecule's median of its timed calls, by list. */
  molecules: Record<string, Record<string, number>>;
  errors: Record<string, Record<string, string>>;
  lists: Record<string, ListTimes>;
};

async function run(root: string): Promise<Run> {
  const start = loadavg()[0];
  const { engine, smiles, placed, readBack, drawn } = await measuredIn(root);
  const forget = warm ? null : engine.forgetLaidOut;
  const molecules: Run["molecules"] = {};
  const errors: Run["errors"] = {};
  for (const { list, entries } of listsAsked()) {
    const times: Record<string, number> = {};
    const failed: Record<string, string> = {};
    for (const m of entries) {
      try {
        let call: () => unknown;
        if (m.smiles) {
          const g = smiles.fromSmiles(m.smiles);
          if (what === "engine") call = () => engine.layout2D(g);
          else {
            const laid = engine.layout2D(g);
            call = () => {
              readBack.notAsGiven(g, laid);
              const d = readBack.drawnOf(g, laid);
              return drawn.readStereo(d.atoms, d.bonds);
            };
          }
        } else if (what === "engine") call = () => placed.placedAbbreviation(m.label!, null, 1);
        else continue;
        times[m.name] = median(timesOf(call, forget));
      } catch (e) {
        failed[m.name] = String(e);
      }
    }
    if (Object.keys(times).length) molecules[list] = times;
    if (Object.keys(failed).length) errors[list] = failed;
  }
  const end = loadavg()[0];
  return {
    commit: commitOf(root),
    root,
    what,
    cold: !warm,
    load: { start, end },
    loud: start >= LOUD_LOAD || end >= LOUD_LOAD,
    molecules,
    errors,
    lists: Object.fromEntries(Object.entries(molecules).map(([list, t]) => [list, listTimes(Object.values(t))])),
  };
}

const ms = (v: number) => (Number.isFinite(v) ? v.toFixed(v < 10 ? 2 : 1) : "-");
const loudness = (r: Run) => `load ${r.load.start.toFixed(2)} -> ${r.load.end.toFixed(2)}${r.loud ? "  LOUD" : ""}`;
const out = resolve(arg("out") ?? resolve(ownRoot, ".layout", "timing.json"));
const write = (data: unknown) => {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(data, null, 1));
};
const how = `${what}, ${warm ? "warm" : "cold"}, median of ${TIMED_CALLS} after one untimed`;

const rounds = Number(arg("rounds") ?? 0);
if (flag("child")) {
  // (one round's run over one checkout, as JSON on stdout)
  process.stdout.write(JSON.stringify(await run(measuredRoot())));
} else if (!rounds) {
  const r = await run(measuredRoot());
  console.log(`${r.root} (${r.commit}): ${how}; ${loudness(r)}`);
  for (const [list, t] of Object.entries(r.lists)) console.log(`${list.padEnd(16)} ${String(t.n).padStart(3)}  median ${ms(t.median)} ms  90th percentile ${ms(t.p90)} ms  sum ${ms(t.sum)} ms`);
  for (const [list, e] of Object.entries(r.errors)) for (const [name, why] of Object.entries(e)) console.log(`${name} (${list}) failed: ${why}`);
  write(r);
  console.log(`-> ${out}`);
} else {
  // (each round one process per checkout, which goes first turning about; a loud round run once more, both kept, where the load has fallen below the limit)
  const roots = [measuredRoot(), ...(arg("against") ? [resolve(arg("against")!)] : [])];
  const passed = process.argv.slice(2).filter((a) => !/^--(rounds|against|root|out)=/.test(a));
  const child = (root: string) =>
    new Promise<Run>((done, fail) => {
      const p = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), ...passed, `--root=${root}`, "--child"], { stdio: ["ignore", "pipe", "inherit"] });
      let text = "";
      p.stdout.on("data", (d) => (text += d));
      p.on("close", (code) => (code === 0 ? done(JSON.parse(text) as Run) : fail(new Error(`timing ${root} exited ${code}`))));
    });
  const byRoot: Run[][] = roots.map(() => []);
  let loudRounds = 0;
  for (let k = 0; k < rounds; k++) {
    for (let again = 0; again < 2; again++) {
      const order = roots.map((_, i) => i);
      if (k % 2) order.reverse();
      const round: Run[] = [];
      for (const i of order) {
        const r = await child(roots[i]);
        byRoot[i].push(r);
        round.push(r);
        console.log(`round ${k + 1}${again ? " (again)" : ""}: ${r.root} ${loudness(r)}`);
      }
      if (!round.some((r) => r.loud)) break;
      if (!again) loudRounds++;
      if (loadavg()[0] >= LOUD_LOAD) break;
    }
  }
  // (each checkout's median over its rounds; the spread, the median absolute deviation of the first checkout's rounds)
  type Compared = { values: number[]; spread: number; difference?: number; inSpreads?: number };
  const compared = (pick: (r: Run) => number | undefined): Compared => {
    const per = byRoot.map((rs) => rs.map(pick).filter((v): v is number => v != null));
    const values = per.map(median);
    const spread = medianAbsoluteDeviation(per[0]);
    if (values.length < 2) return { values, spread };
    const difference = values[1] - values[0];
    return { values, spread, difference, ...(spread > 0 ? { inSpreads: difference / spread } : {}) };
  };
  const first = byRoot[0][0];
  const lists = Object.fromEntries(
    Object.keys(first.lists).map((list) => [
      list,
      {
        median: compared((r) => r.lists[list]?.median),
        p90: compared((r) => r.lists[list]?.p90),
        sum: compared((r) => r.lists[list]?.sum),
      },
    ]),
  );
  const molecules = Object.fromEntries(
    Object.entries(first.molecules).map(([list, t]) => [list, Object.fromEntries(Object.keys(t).map((name) => [name, compared((r) => r.molecules[list]?.[name])]))]),
  );
  console.log(`${how}; ${rounds} rounds; spread = median absolute deviation of ${roots[0]}'s rounds${roots.length > 1 ? `; difference = ${roots[1]} less ${roots[0]}` : ""}`);
  const said = (c: Compared) =>
    `${c.values.map(ms).join(" / ")} ms  spread ${ms(c.spread)}${c.difference != null ? `  difference ${ms(c.difference)} = ${c.inSpreads != null ? c.inSpreads.toFixed(1) : "-"} spreads` : ""}`;
  for (const [list, c] of Object.entries(lists)) {
    console.log(`${list}`);
    for (const [stat, v] of Object.entries(c)) console.log(`  ${stat.padEnd(7)} ${said(v)}`);
  }
  const loud = byRoot.flat().filter((r) => r.loud).length;
  if (loud) console.log(`${loudRounds} of ${rounds} rounds loud, ${loud} of ${byRoot.flat().length} runs (load ${LOUD_LOAD} or more)`);
  write({ what, cold: !warm, rounds, loudRounds, roots: roots.map((root, i) => ({ root, commit: byRoot[i][0]?.commit, runs: byRoot[i] })), lists, molecules });
  console.log(`-> ${out}`);
}
