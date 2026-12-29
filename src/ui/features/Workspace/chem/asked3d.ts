/**
 * How the page asks for a 3D structure (docs/WORKSPACE.md, stage 2): the worker of the plugin that fills the conformers role, and what
 * asks the one that fills the stereoisomers role - only where a drawing leaves a configuration open (`stereoAsked`) - each let go of
 * when `signal` ends; and the options the conformers plugin is asked with, as chosen in Settings, Chemistry, on its 3D card - and
 * whether its search takes another set of tries for each draw. One place for the person's *3D structure* and a conversation's
 * (conversation/made3d), so that neither asks another program, or otherwise.
 */
import { valuesOf, type OptionValues } from "../../../../lib/options";
import { roleOptionsRole } from "../../../../lib/plugins/roles";
import type { ChemClient } from "../../../../lib/roles/client";
import { chemWorker, rolePlugin } from "../../../../lib/roles/worker";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import type { StereoAsked } from "./menoIsomers";

export type Asked3D = { chem: ChemClient; stereo: StereoAsked; options: OptionValues; draws: boolean };

/**
 * The plugin that fills the stereoisomers role, found and started by the first thing asked of it, and never by a drawing that leaves
 * nothing open: what is open Meno reads itself (chem/menoIsomers), so that ethanol, or a structure with its wedges drawn, is made with
 * the plugin that makes structures in 3D alone - and where none is here, that is the one said to be needed. Of a drawing that leaves
 * something open too: a structure in 3D is what was asked for, so where neither is here the one that makes it is named and offered first.
 */
export function stereoAsked(signal?: AbortSignal): StereoAsked {
  let worker: Promise<ChemClient> | null = null;
  return {
    request: async (op, args, ask, heard) => {
      worker ??= (rolePlugin("stereoisomers") || rolePlugin("conformers") ? chemWorker("stereoisomers") : chemWorker("conformers")).then((chem) => (signal ? chem.asking({ signal }) : chem));
      return (await worker).request(op, args, ask, heard);
    },
  };
}

export async function asked3d(signal: AbortSignal): Promise<Asked3D> {
  const plugin = rolePlugin("conformers");
  const chem = (await chemWorker("conformers")).asking({ signal });
  const declared = plugin?.roleOptions.conformers ?? [];
  const options = valuesOf(declared, useAppSettings.getState().options[roleOptionsRole("conformers")]);
  return { chem, stereo: stereoAsked(signal), options, draws: !!plugin?.roleDraws.includes("conformers") };
}
