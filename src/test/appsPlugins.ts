/**
 * The app's plugins as the platform (lib/platform), the shell's commands
 * behind them stood in for by the test (`vi.mock` of its packages), beside
 * whatever else the platform has. `pluginsBy`: the same, handed to one
 * function, each command answered by `ask`.
 */
import { platform, setPlatform } from "../lib/platform";
import { plugins } from "../lib/platform/app/plugins";
import { desktop, type Transport } from "../lib/platform/app/transport";
import type { OfPlugins } from "../lib/plugins/ofPlugins";

export const appsPlugins = (): void => setPlatform({ ...platform(), plugins: plugins(desktop) });
export const pluginsBy =
  (ask: (command: string, args?: Record<string, unknown>) => Promise<unknown>): OfPlugins =>
  (what) =>
    what(plugins({ call: ask } as unknown as Transport));
