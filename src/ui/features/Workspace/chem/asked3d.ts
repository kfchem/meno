/**
 * How the page asks for a 3D structure (docs/WORKSPACE.md, stage 2): the worker of the plugin that fills the conformers role and the
 * one that fills the stereoisomers role, each let go of when `signal` ends - and the options the conformers plugin is asked with,
 * as chosen in Settings, Chemistry, on its 3D card - and whether its search takes another set of tries for each draw. One place for
 * the person's *3D structure* and a conversation's (conversation/made3d), so that neither asks another program, or otherwise.
 */
import { valuesOf, type OptionValues } from "../../../../lib/options";
import { roleOptionsRole } from "../../../../lib/plugins/roles";
import type { ChemClient } from "../../../../lib/roles/client";
import { chemWorker, rolePlugin } from "../../../../lib/roles/worker";
import { useAppSettings } from "../../../../lib/settings/appSettings";

export type Asked3D = { chem: ChemClient; stereo: ChemClient; options: OptionValues; draws: boolean };

export async function asked3d(signal: AbortSignal): Promise<Asked3D> {
  const plugin = rolePlugin("conformers");
  const chem = (await chemWorker("conformers")).asking({ signal });
  const stereo = (await chemWorker("stereoisomers")).asking({ signal });
  const declared = plugin?.roleOptions.conformers ?? [];
  const options = valuesOf(declared, useAppSettings.getState().options[roleOptionsRole("conformers")]);
  return { chem, stereo, options, draws: !!plugin?.roleDraws.includes("conformers") };
}
