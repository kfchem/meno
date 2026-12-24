/**
 * What a plugin's search for conformers is told of the plugin's own rules for
 * torsions (docs/PLUGINS.md, *No rule of the plugin's leaves a conformer
 * out*). A program that makes conformers may hold some torsions one way as it
 * makes them - an amide's, an ester's, a diene's - and a form it holds away
 * from is then never made, however many tries it is given. How high such a
 * form stands is the force field's to say, so a share of the tries is asked
 * for free of those rules.
 */
import type { PythonPlugin } from "../calc/catalog";

/**
 * The share of a search's tries asked for free of the plugin's own rules for
 * torsions: half. Each kind alone never comes to some conformers - held, a
 * secondary amide's cis form; free, many that a ring of nine or eleven takes
 * round a trans amide - and half of each, at as many tries in all, comes to
 * as many as the better kind alone does, or nearly (measured:
 * docs/PLUGINS.md, *No rule of the plugin's leaves a conformer out*).
 */
export const FREE_SHARE = 0.5;

/**
 * What every search of this plugin's for conformers says besides what it
 * asks: the share of its tries to be free, where its role takes one
 * (lib/plugins/manifest `RoleDecl.free`); nothing, where it does not - it is
 * asked as it was. Put into each request of a drawn structure's by the
 * plugin's client (lib/plugins/process), whoever asks, and beside the number
 * of tries of each molecule of a step's job.
 */
export const searchFree = (p: Pick<PythonPlugin, "roleFree">): { free?: number } => (p.roleFree?.includes("conformers") ? { free: FREE_SHARE } : {});
