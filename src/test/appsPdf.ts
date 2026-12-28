/**
 * The app's reader of PDFs, and its way to the system's browser, as the
 * platform (lib/platform) - the shell's commands behind them stood in for by
 * the test (`vi.mock` of its packages) - and nothing else of a shell.
 */
import { setPlatform } from "../lib/platform";
import { open } from "../lib/platform/app/open";
import { pdf } from "../lib/platform/app/pdf";
import { desktop } from "../lib/platform/app/transport";
import { none } from "../lib/platform/none";

export const appsPdf = (): void => setPlatform({ ...none, open, pdf: pdf(desktop) });
