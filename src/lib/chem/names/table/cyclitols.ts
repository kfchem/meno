/**
 * The inositols (P-104.2.1; cyclitols I-1.1): for each, the places whose OH stand on one side of the ring, the side of place 1; the others stand on the
 * other. Seen from the side of the OH on the centre that D or L is said of, the numbers run against the clock in D and with it in L (I-10).
 */
export const INOSITOLS: Readonly<Record<string, string>> = { cis: "123456", epi: "12345", allo: "1234", myo: "1235", muco: "1245", neo: "123", scyllo: "135", chiro: "124" };
export const INOSITOL = "inositol";
/** The one meant where no prefix is said: the biochemists' symbol for inositol is of this one, numbered as 1D (Numbering of atoms in myo-inositol, 3.2). */
export const PLAIN_INOSITOL = "myo";
/** A compound with a name of its own. */
export const PHYTIC: Readonly<Record<string, string>> = { "phytic acid": "myo-inositol hexakisphosphate", phytate: "myo-inositol hexakisphosphate" };
/** What an acid's word after the name, or its prefix before it, puts on an oxygen; `~`, an OH that an acid gives its hydrogen from. */
export const ON_OXYGENS: Readonly<Record<string, string>> = {
  phosphate: "P(=O)(~)~", diphosphate: "P(=O)(~)OP(=O)(~)~", pyrophosphate: "P(=O)(~)OP(=O)(~)~", sulfate: "S(=O)(=O)~", acetate: "C(=O)C", benzoate: "C(=O)c1ccccc1",
  phospho: "P(=O)(~)~", phosphono: "P(=O)(~)~", diphospho: "P(=O)(~)OP(=O)(~)~", sulfo: "S(=O)(=O)~",
};
export const CYCLIC_PHOSPHATE = "cyclic phosphate";
/** The esters a written name says after it: of phosphoric and of diphosphoric acid. */
export const AS_ESTERS = ["phosphate", "diphosphate"] as const;
