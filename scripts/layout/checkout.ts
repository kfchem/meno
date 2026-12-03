/**
 * What drawings.ts and timing.ts measure in a checkout: its engine and the
 * entries the bench gives it, imported from that checkout (`--root=`, this
 * one by default) - so that one copy of the scripts measures any checkout,
 * one written before them too - and the molecules of this checkout's lists,
 * the same whichever checkout draws them.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
/** This checkout. */
export const ownRoot = resolve(here, "../..");

export const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
export const flag = (name: string) => process.argv.includes(`--${name}`);

/** The lists the scripts measure, in this order. */
export const LISTS = ["molecules", "heldout", "organometallics"] as const;
export type ListName = (typeof LISTS)[number];

/** An entry of a list: a molecule by its SMILES, or a complex by Meno's own label for it. */
export type Entry = { name: string; smiles?: string; label?: string };

/** The lists asked for (`--list=`, all three by default), each with its entries as `--only=` keeps them (names as they start). */
export function listsAsked(): { list: ListName; entries: Entry[] }[] {
  const asked = arg("list");
  if (asked && !(LISTS as readonly string[]).includes(asked)) throw new Error(`--list= takes one of ${LISTS.join(", ")}`);
  const only = arg("only")?.split(",");
  return LISTS.filter((l) => !asked || l === asked).map((list) => ({
    list,
    entries: (JSON.parse(readFileSync(resolve(here, `${list}.json`), "utf8")).molecules as Entry[]).filter(
      (m) => (m.smiles || m.label) && (!only || only.some((o) => m.name.startsWith(o))),
    ),
  }));
}

/** The modules measured, as a checkout has them. */
export type Measured = {
  engine: typeof import("../../src/lib/layout/engine");
  smiles: typeof import("../../src/lib/layout/testdata/fromSmiles");
  placed: typeof import("../../src/lib/chem/abbreviationPlace");
  readBack: typeof import("../../src/lib/layout/readBack");
  drawn: typeof import("../../src/lib/layout/drawn");
};

/** The checkout measured: `--root=`, or this one. */
export const measuredRoot = () => resolve(arg("root") ?? ownRoot);

/** The modules measured, imported from the checkout at `root`. */
export async function measuredIn(root: string): Promise<Measured> {
  const from = (path: string) => import(pathToFileURL(resolve(root, path)).href);
  const [engine, smiles, placed, readBack, drawn] = await Promise.all([
    from("src/lib/layout/engine.ts") as Promise<Measured["engine"]>,
    from("src/lib/layout/testdata/fromSmiles.ts") as Promise<Measured["smiles"]>,
    from("src/lib/chem/abbreviationPlace.ts") as Promise<Measured["placed"]>,
    from("src/lib/layout/readBack.ts") as Promise<Measured["readBack"]>,
    from("src/lib/layout/drawn.ts") as Promise<Measured["drawn"]>,
  ]);
  return { engine, smiles, placed, readBack, drawn };
}

/** The commit a checkout is at, and whether anything in it is changed beside it. */
export function commitOf(root: string): string {
  try {
    const head = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["-C", root, "status", "--porcelain", "--untracked-files=no"], { encoding: "utf8" }).trim();
    return dirty ? `${head} (changed)` : head;
  } catch {
    return "unknown";
  }
}
