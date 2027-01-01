/**
 * Who perceives configurations now (workflow/configurations): Meno itself, from where each entry's atoms are (lib/chem/stereoIn3d), off the
 * drawing thread (./stereoOff) - or the plugin the chemist chose for it in Settings (lib/roles/worker `filledByMeno`), asked in its worker,
 * first and alone, set up first where it must be. Apart from the rest, which is plain data and is read where no worker runs.
 */
import { chosenFailed, wordsOf } from "../../../../lib/roles/chosen";
import { filledByMeno, pluginWorker, rolePlugin } from "../../../../lib/roles/worker";
import { axesOf, type Asker, type Geometry } from "./configurations";
import { stereoRead, untoldRead, type StereoAsked } from "./stereoOff";

/** Which way of reading a key was made by: another, should the same molecule's key ever be written otherwise. */
const READING = "2";

const asked = (e: Geometry): StereoAsked => [e.atoms, e.bonds, e.xyz, axesOf(e)];

export function askerFor(): Asker {
  const plugin = filledByMeno("configurations") ? undefined : rolePlugin("configurations");
  if (!plugin) return { version: READING, read: (entries) => stereoRead(entries.map(asked)) };
  return {
    plugin: plugin.id,
    name: plugin.name,
    version: plugin.version,
    ask: async (molblocks) => {
      try {
        const { molecules } = await (await pluginWorker(plugin)).request("configurations", { molblocks });
        // (what it says of one it cannot read: its words, by its name)
        return molecules.map((m) => ("error" in m ? { error: wordsOf(m.error) ? `${plugin.name}: ${wordsOf(m.error)}` : `${plugin.name} could not read this molecule` } : m));
      } catch (e) {
        throw chosenFailed(e, "configurations", "stereoisomer");
      }
    },
    untold: (entries) => untoldRead(entries.map(asked)),
  };
}
