import { PHOSPHOCHOLINE } from "./lipids";

/**
 * The sphingoids (P-107.4.3; lipids Lip-1.8 to Lip-1.11; glycolipids GL-3). Each is sphinganine, (2S,3R)-2-aminooctadecane-1,3-diol, with `hydroxy` at place 4 or
 * the double bond 4E; `acyl`, a name that is of no one compound without the acid on its nitrogen; `end`, what the name has on O-1 in itself.
 */
export type Sphingoid = { hydroxy?: true; ene?: true; acyl?: true; end?: string };
const CHOLINE = PHOSPHOCHOLINE.word;
export const SPHINGOIDS: Readonly<Record<string, Sphingoid>> = {
  sphinganine: {}, dihydrosphingosine: {}, sphingosine: { ene: true }, phytosphingosine: { hydroxy: true }, sphing: {}, sphinga: {},
  ceramide: { ene: true, acyl: true }, dihydroceramide: { acyl: true }, phytoceramide: { hydroxy: true, acyl: true },
  sphingomyelin: { ene: true, acyl: true, end: CHOLINE }, dihydrosphingomyelin: { acyl: true, end: CHOLINE },
};
export const SPHINGOID_CHAIN = 18;
/** A word that ends like a ceramide and is none: the amide of lignoceric acid. */
export const NO_CERAMIDE = /lignoceramide$/;
/** What stands on O-1 after the name (Lip-2.11, GL-6.4); `~` as in ./cyclitols. */
export const ON_FIRST: Readonly<Record<string, string>> = { phosphate: "P(=O)(~)~", [CHOLINE]: PHOSPHOCHOLINE.structure, phosphoethanolamine: "P(=O)(~)OCCN" };
/** The OH at 4, the one group that changes the letter at 3. */
export const HYDROXY = "hydroxy";
/** C-3 as a ketone, by the words it is met with. */
export const KETONES: readonly string[] = ["oxo", "keto", "dehydro"];
const GAL = "beta-D-galactopyranosyl", LAC = `${GAL}-(1->4)-beta-D-glucopyranosyl`, MAN = "beta-D-mannopyranosyl-(1->4)-beta-D-glucopyranosyl";
const acetamido = (sugar: string) => `2-acetamido-2-deoxy-beta-D-${sugar}opyranosyl`;
/** The sugar chains of the glycolipids' short names, joined beta (GL-5.2, GL-5.3, table 2): the root with the size that its name says. */
export const GLYCOLIPID_CHAINS: Readonly<Record<string, string>> = {
  lactosyl: LAC,
  globotriaosyl: `alpha-D-galactopyranosyl-(1->4)-${LAC}`, globotetraosyl: `${acetamido("galact")}-(1->3)-alpha-D-galactopyranosyl-(1->4)-${LAC}`,
  isoglobotriaosyl: `alpha-D-galactopyranosyl-(1->3)-${LAC}`, isoglobotetraosyl: `${acetamido("galact")}-(1->3)-alpha-D-galactopyranosyl-(1->3)-${LAC}`,
  gangliotriaosyl: `${acetamido("galact")}-(1->4)-${LAC}`, gangliotetraosyl: `${GAL}-(1->3)-${acetamido("galact")}-(1->4)-${LAC}`,
  lactotriaosyl: `${acetamido("gluc")}-(1->3)-${LAC}`, lactotetraosyl: `${GAL}-(1->3)-${acetamido("gluc")}-(1->3)-${LAC}`, neolactotetraosyl: `${GAL}-(1->4)-${acetamido("gluc")}-(1->3)-${LAC}`,
  mollutriaosyl: `alpha-D-mannopyranosyl-(1->3)-${MAN}`, mollutetraosyl: `${acetamido("gluc")}-(1->2)-alpha-D-mannopyranosyl-(1->3)-${MAN}`,
  arthrotriaosyl: `${acetamido("gluc")}-(1->3)-${MAN}`, arthrotetraosyl: `${acetamido("galact")}-(1->4)-${acetamido("gluc")}-(1->3)-${MAN}`,
};
