/** How many cores and threads a step, a search or the page may use, as Settings, *Calculations*, has them (lib/jobs starts the jobs). */
import type { CalculationSettings } from "./settings/appSettings";

/** This computer's cores, as far as the webview can tell. */
export const computerCores = () => Math.max(1, (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 1);

/**
 * How many cores each of a step's `jobs` takes, as Settings, *Calculations*,
 * has it: set, that many; unset, those jobs may use shared among them - all
 * of them for one job, one each for as many jobs as there are cores - so
 * that a step of many small jobs runs them side by side, not one after
 * another each with every core (the maintainer, 2026-11-06). Never more
 * than they may use, nor than the computer has, and at least one.
 */
export function runningOf(c: Pick<CalculationSettings, "cores" | "coresAll">, cores = computerCores(), jobs = 1): { cores: number } {
  const all = Math.min(c.coresAll ?? cores, cores);
  const shared = Math.floor(all / Math.max(1, Math.min(jobs, all)));
  return { cores: Math.max(1, Math.min(c.cores ?? shared, all)) };
}

/** The most threads a search may be told it can use: what the plugins that take the number accept. */
export const MOST_THREADS = 1024;

/**
 * How many threads one conformer search may use, as Settings, *Calculations*,
 * has its cores (`runningOf`): the cores a job may take, a search being one -
 * or, where `searches` run side by side, those shared among them - sent to the
 * plugin with the request, which uses every core where it is told none. Never
 * more than `MOST_THREADS`.
 */
export function threadsOf(c: Pick<CalculationSettings, "cores" | "coresAll">, cores = computerCores(), searches = 1): number {
  return Math.min(MOST_THREADS, runningOf(c, cores, searches).cores);
}

/**
 * How many threads a search made on the page may use - a 3D structure made
 * from a drawing, an atom map's: the cores Settings, *Calculations*, gives
 * a job, where the chemist set them; where not - every core, Settings' own -
 * all but one of them, at least one, so that the page is drawn on the one
 * left while it searches: a search on every core starved the page of its
 * frames (docs/WORKSPACE.md, *Conformers tried*). A workflow's steps take
 * theirs as ever (`threadsOf`).
 */
export function pageThreadsOf(c: Pick<CalculationSettings, "cores" | "coresAll">, cores = computerCores()): number {
  const threads = threadsOf(c, cores);
  return c.cores != null ? threads : Math.max(1, threads - 1);
}
