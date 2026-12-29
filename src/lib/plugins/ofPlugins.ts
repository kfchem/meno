import { platform } from "../platform";
import type { Plugins } from "../platform/types";

/** The shell's side of plugins asked for `what` as it is done (lib/platform `plugins`); where there is none - a page, a script - it fails, saying so. */
export const ofPlugins = <T>(what: (plugins: Plugins) => Promise<T>): Promise<T> => {
  const { plugins } = platform();
  return plugins ? what(plugins) : Promise.reject(new Error("Plugins run in the app only."));
};
export type OfPlugins = typeof ofPlugins;
