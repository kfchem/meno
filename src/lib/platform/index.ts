/**
 * The one place that knows the shell Meno runs in (docs/ARCHITECTURE.md,
 * *The platform*). Everything else asks it for a thing,
 * `platform().storage`, and gets it, or null where there is none - never
 * which shell this is, nor how many there are: another is a maker beside
 * ./app and ./page, and no caller changes.
 *
 * The shell says it once, as it starts (./start, imported by main.tsx).
 * Where none did - a worker, a script, a test, the presenter's view, which
 * asks for nothing yet - it is the one with nothing in it (./none). It is asked when a thing is done, never
 * as a module loads: the shell may not have said it yet.
 */
import { none } from "./none";
import type { Platform } from "./types";

export type { Platform } from "./types";

let here: Platform = none;

export const platform = (): Platform => here;

/** Called by the shell, before anything draws; and by a test, for a shell of its own. */
export function setPlatform(p: Platform): void {
  here = p;
}
