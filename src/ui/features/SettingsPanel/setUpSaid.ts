import type { ChemState } from "../../../lib/roles/worker";
import type { RoleId } from "../../../lib/plugins/roles";

/** The role whose plugin's set-up is said in Settings, *Chemistry*: structures in 3D. */
export const MAKES_3D = "conformers" satisfies RoleId;

/**
 * What Settings, *Chemistry* says of the plugin that makes structures in 3D: what it is doing, else whether it is here to do it.
 * `atHand`: whether it is set up, null while that is asked; nothing is said then, nor of one that failed, whose own words follow.
 */
export function setUpSaid(chem: ChemState, { name, atHand, takenAway }: { name: string; atHand: boolean | null; takenAway: boolean }): string {
  if (chem.state === "ready") return `${chem.plugin} ${chem.version} is running.`;
  if (chem.state === "setting-up") return `Setting up ${chem.plugin}…`;
  if (chem.state === "starting") return `Starting ${chem.plugin}…`;
  if (atHand) return `${name} is set up, and starts when something needs it.`;
  if (takenAway) return `${name} was taken away. Add it again in Settings, Plugins, to make structures in 3D.`;
  return atHand === false
    ? `${name} is not set up yet. Meno sets it up - asking before it downloads - the first time something needs it: a structure in 3D, stereoisomers, or a molecule in 3D drawn as a formula.`
    : "";
}
