/**
 * How the page asks for a 3D structure (docs/WORKSPACE.md, stage 2): the worker of the plugin that fills the conformers role, and who
 * counts the stereoisomers of a drawing that leaves a configuration open (`stereoAsked`) - each let go of
 * when `signal` ends; and the options the conformers plugin is asked with, as chosen in Settings, Chemistry, on its 3D card - and
 * whether its search takes another set of tries for each draw. One place for the person's *3D structure* and a conversation's
 * (conversation/made3d), so that neither asks another program, or otherwise.
 */
import { valuesOf, type OptionValues } from "../../../../lib/options";
import { roleOptionsRole } from "../../../../lib/plugins/roles";
import type { ChemClient } from "../../../../lib/roles/client";
import { chemWorker, filledByMeno, rolePlugin } from "../../../../lib/roles/worker";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import type { StereoAsked } from "./menoIsomers";

export type Asked3D = { chem: ChemClient; stereo: StereoAsked | null; options: OptionValues; draws: boolean };

/**
 * Who says what a drawing's stereoisomers are: Meno (none), whose count they are (chem/menoIsomers), so that a drawing is made with what
 * makes structures in 3D alone - or the plugin the chemist chose for them in Settings, found and started by the first thing asked of it,
 * and never by a drawing that leaves nothing open: that Meno reads itself.
 */
export function stereoAsked(signal?: AbortSignal): StereoAsked | null {
  if (filledByMeno("stereoisomers")) return null;
  let worker: Promise<ChemClient> | null = null;
  return {
    request: async (op, args, ask, heard) => {
      worker ??= chemWorker("stereoisomers").then((chem) => (signal ? chem.asking({ signal }) : chem));
      return (await worker).request(op, args, ask, heard);
    },
  };
}

/** Refused, naming and offering what is needed, where nothing here makes a structure in 3D: before anything is asked of the chemist about one. */
export async function makes3d(): Promise<void> {
  if (!rolePlugin("conformers") && !filledByMeno("conformers")) await chemWorker("conformers");
}

export async function asked3d(signal: AbortSignal): Promise<Asked3D> {
  const plugin = rolePlugin("conformers");
  const chem = (await chemWorker("conformers")).asking({ signal });
  const declared = plugin?.roleOptions.conformers ?? [];
  const options = valuesOf(declared, useAppSettings.getState().options[roleOptionsRole("conformers")]);
  return { chem, stereo: stereoAsked(signal), options, draws: !!plugin?.roleDraws.includes("conformers") };
}
