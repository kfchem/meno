/**
 * The requests of a plugin's worker that can take long (docs/PLUGINS.md,
 * *When plugins run*, *A second worker for what takes long*): asked of a
 * second worker of the plugin's, so that what is quick - a SMILES put down,
 * a file's bond orders - never waits behind them.
 *
 * A plugin says which of its requests take long in its manifest (`long`);
 * one that does not say is taken to be as Meno's own table has it.
 */
import type { PythonPlugin } from "../calc/catalog";
import type { RoleId } from "./roles";

/** The requests of the contract that can take long, by name, where a plugin does not say: conformers and stereoisomers searched, and a step its worker computes itself. */
export const LONG_REQUESTS: readonly string[] = ["conformers", "stereoisomers", "run"];

/** A plugin's requests that can take long, by name: as its manifest says, else as Meno's table has them. */
export const longOf = (p: Pick<PythonPlugin, "long">): ReadonlySet<string> => new Set(p.long ?? LONG_REQUESTS);

/**
 * Whether a plugin has requests of both kinds - some that take long, some
 * that are quick - and so a second worker for those that take long: a role
 * it fills that is not itself one of them (its SMILES, its drawing), or a
 * file it reads or writes. One whose requests are all of one kind keeps one
 * worker, so that what it loads - a model, say - is never loaded twice.
 */
export function twoKinds(p: Pick<PythonPlugin, "long" | "roles" | "reads" | "writes">): boolean {
  const long = longOf(p);
  if (!long.size) return false;
  return p.roles.some((r: RoleId) => !long.has(r)) || p.reads.length > 0 || p.writes.length > 0;
}
