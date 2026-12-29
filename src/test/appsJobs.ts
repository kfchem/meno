/**
 * The app's jobs as the platform (lib/platform), the shell's commands
 * behind them stood in for by the test (`vi.mock` of its packages), beside
 * whatever else the platform has.
 */
import { platform, setPlatform } from "../lib/platform";
import { jobs } from "../lib/platform/app/jobs";
import { desktop } from "../lib/platform/app/transport";

export const appsJobs = (): void => setPlatform({ ...platform(), jobs: jobs(desktop) });
