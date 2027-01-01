/** Names of terpenes and alkaloids written: of each known compound a name on its parent that reads back to it. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { MORE_NATURAL_ANSWERS, NATURAL_ANSWERS } from "./naturalAnswers.fixtures";
import { writeClassName } from "./write";

const wrote = (smiles: string) => { const w = writeClassName(smilesInput(smiles)); return "name" in w ? w.name : "none"; };
const signs = (name: string) => name.replace(/alpha/g, "\u03b1").replace(/beta/g, "\u03b2");
/** The same compound said another way: 8 by R and S, "didehydro" next to the parent, ent- before the whole name (P-101.8.1), a hand the parent has left unsaid. */
const WRITTEN_SO: Readonly<Record<string, string>> = {
  "(8alpha,9R)-6'-methoxycinchonan-9-ol": "(8S,9R)-6'-methoxycinchonan-9-ol",
  "(8alpha,9R)-cinchonan-9-ol": "(8S,9R)-cinchonan-9-ol",
  "9,10-didehydro-6-methylergoline-8beta-carboxylic acid": "6-methyl-9,10-didehydroergoline-8beta-carboxylic acid",
  "7,8-didehydro-4,5alpha-epoxy-17-methylmorphinan-3,6alpha-diol": "4,5alpha-epoxy-17-methyl-7,8-didehydromorphinan-3,6alpha-diol",
  "7,8-didehydro-4,5alpha-epoxy-3-methoxy-17-methylmorphinan-6alpha-ol": "4,5alpha-epoxy-3-methoxy-17-methyl-7,8-didehydromorphinan-6alpha-ol",
  "13-hydroxy-ent-kaur-16-en-19-oic acid": "ent-13-hydroxykaur-16-en-19-oic acid",
  "(20S)-dammar-24-ene-3beta,12beta,20-triol": "dammar-24-ene-3beta,12beta,20-triol",
};
/** Read, and not written yet: no name is said for them, and no wrong one. */
const NOT_YET = [/tax-11-en/];
describe("a terpene's or an alkaloid's name on its parent", () => {
  it.each([...NATURAL_ANSWERS, ...MORE_NATURAL_ANSWERS])("%s", (name, smiles) => expect(wrote(smiles)).toBe(NOT_YET.some((r) => r.test(name)) ? "none" : signs(WRITTEN_SO[name] ?? name)));
});
