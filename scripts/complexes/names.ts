import { abbreviationStructure } from "../../src/lib/chem/abbreviations";
import { COMPOUND_NAMES } from "../../src/lib/chem/compoundNames";
import { LIGANDS, type GroupStructure } from "../../src/lib/chem/ligands";
import { labelRead } from "../../src/lib/chem/abbreviationPlace";
import { PRECATALYST_GENERATIONS, REAGENTS } from "../../src/lib/chem/reagents";
import { isMetal } from "../../src/lib/layout/perceive";
import { resolve } from "../../src/ui/features/Workspace/chem/resolve";
import { isKept } from "../../src/ui/features/Workspace/chem/complexesKept";

/** Complexes chemists write by their formula, which the dictionary reads by rule: to keep another, its formula goes here. */
export const BY_FORMULA = [
  ...["Pd(PPh3)4", "PdCl2(PPh3)2", "Pd(OAc)2(PPh3)2", "PdCl2(dppf)", "PdCl2(dppe)", "PdCl2(PCy3)2", "PdCl2(P(o-tol)3)2"],
  ...["Pd(P(o-tol)3)2", "Pd(PCy3)2", "Pd(P(t-Bu)3)2", "Pd(dppf)2", "Pd(dppe)2"],
  ...["Pt(PPh3)4", "Ni(PPh3)4", "NiCl2(PPh3)2", "NiCl2(dppp)", "CuI(PPh3)3", "AuCl(PPh3)"],
  ...["RhCl(PPh3)3", "RhH(CO)(PPh3)3", "IrCl(CO)(PPh3)2", "[Ir(cod)Cl]2", "RuCl2(PPh3)3"],
];

/** Whether a compound to keep is kept as the key lays it out (chem/cleanUp `asKeyLays`): one with no metal, one written by its formula, and PDC, a salt. A complex with a name of its own is kept as it is placed (`complexPlaced`). */
export const asKeyLaysIt = ({ name, s }: { name: string; s: GroupStructure }): boolean => name === "PDC" || BY_FORMULA.includes(name) || !s.atoms.some((a) => isMetal(a.el));

/** The compounds whose finished drawings are kept, each by a name it is read by, and what that reads as: the dictionary's own reagents and ligands, both enantiomers, and the compounds it knows by name; the precatalysts it reads by a phosphine and a generation; and those above. */
export function complexesToKeep(): { name: string; s: GroupStructure }[] {
  const own = [...REAGENTS, ...LIGANDS].flatMap((r) => [r.label, ...(r.enantiomers ? [...r.enantiomers.as, ...r.enantiomers.mirror].map((d) => `${d}-${r.label}`) : [])]);
  const precatalysts = LIGANDS.filter((l) => l.smiles.includes("[P:1]")).flatMap((l) => PRECATALYST_GENERATIONS.map((g) => `${l.label} Pd ${g.generation}`));
  return [...own, ...COMPOUND_NAMES.map(([label]) => label), ...precatalysts, ...BY_FORMULA].flatMap((name) => {
    // (a ligand that is no compound alone - salen, without its H - is not one)
    if (!abbreviationStructure(name) || resolve(name, "molecule").readings[0]?.as !== "label") return [];
    const s = labelRead(name, []);
    return s && isKept(s) ? [{ name, s }] : [];
  });
}
