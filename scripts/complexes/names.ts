import { abbreviationStructure } from "../../src/lib/chem/abbreviations";
import { LIGANDS, type GroupStructure } from "../../src/lib/chem/ligands";
import { labelRead } from "../../src/lib/chem/abbreviationPlace";
import { PRECATALYST_GENERATIONS, REAGENTS } from "../../src/lib/chem/reagents";
import { isKept } from "../../src/ui/features/Workspace/chem/complexesKept";

/** Complexes chemists write by their formula, which the dictionary reads by rule: to keep another, its formula goes here. */
export const BY_FORMULA = [
  ...["Pd(PPh3)4", "PdCl2(PPh3)2", "Pd(OAc)2(PPh3)2", "PdCl2(dppf)", "PdCl2(dppe)", "PdCl2(PCy3)2", "PdCl2(P(o-tol)3)2"],
  ...["Pd(P(o-tol)3)2", "Pd(PCy3)2", "Pd(P(t-Bu)3)2", "Pd(dppf)2", "Pd(dppe)2", "Pd2(dba)3"],
  ...["Pt(PPh3)4", "Ni(PPh3)4", "NiCl2(PPh3)2", "NiCl2(dppp)", "CuI(PPh3)3", "AuCl(PPh3)"],
  ...["RhCl(PPh3)3", "RhH(CO)(PPh3)3", "IrCl(CO)(PPh3)2", "[Ir(cod)Cl]2", "RuCl2(PPh3)3"],
];

/** The complexes whose finished drawings are kept, each by a name it is read by, and what that reads as: the dictionary's own, both enantiomers; the precatalysts it reads by a phosphine and a generation; and those above. */
export function complexesToKeep(): { name: string; s: GroupStructure }[] {
  const own = REAGENTS.flatMap((r) => [r.label, ...(r.enantiomers ? [...r.enantiomers.as, ...r.enantiomers.mirror].map((d) => `${d}-${r.label}`) : [])]);
  const precatalysts = LIGANDS.filter((l) => l.smiles.includes("[P:1]")).flatMap((l) => PRECATALYST_GENERATIONS.map((g) => `${l.label} Pd ${g.generation}`));
  return [...own, ...precatalysts, ...BY_FORMULA].flatMap((name) => {
    if (!abbreviationStructure(name)) return [];
    const s = labelRead(name, []);
    return s && isKept(s) ? [{ name, s }] : [];
  });
}
