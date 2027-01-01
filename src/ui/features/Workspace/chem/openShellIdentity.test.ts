// Radicals drawn on the page, their unpaired electron and charge at one atom or another of their pi system: one compound for Remove
// duplicates, and what it says of them (lib/chem/perception/openShell).
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { runMenoDrawn } from "../workflow/meno";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { identityOfStructure } from "./identityOf";

const typed = (smiles: string): Model => drawnFromSmiles(smiles, "flat", true);
const texts = (smiles: readonly string[]) => new Set(smiles.map((s) => identityOfStructure(typed(s)).text));
/** What Remove duplicates keeps of these, by their places from 1, what it says of each of the rest, and its line. */
const duplicates = (smiles: readonly string[]) => {
  const out = runMenoDrawn("duplicates", smiles.map((s, place) => ({ place, drawn: typed(s) })), {});
  if (!out.ok) throw new Error(out.said);
  return { kept: out.kept.map((e) => e.place + 1), rest: out.aside.map((e) => e.record?.status), said: out.said };
};

const DIAMINE = ["C[N+](C)C1=CC=C(N)C=C1", "CN(C)C1=CC=C([NH2+])C=C1", "C[N+](C)=C1C=C[C](N)C=C1", "CN(C)C1=C[CH][C+](N)C=C1"];

describe("a radical drawn on the page", () => {
  it("Remove duplicates keeps one of the four drawings of a diamine's radical cation, and says which the rest are the same as", () => {
    expect(duplicates(DIAMINE)).toEqual({ kept: [1], rest: [{ aside: "Same as 1" }, { aside: "Same as 1" }, { aside: "Same as 1" }], said: "1 of 4 entries kept \u00b7 rest 3" });
  });

  it("and keeps the neutral diamine, its closed-shell dication and an isomer beside it", () => {
    const others = ["CN(C)C1=CC=C(N)C=C1", "C[N+](C)=C1C=CC(=[NH2+])C=C1", "CN(C)C1=CC=CC([NH2+])=C1"];
    expect(duplicates([DIAMINE[0], ...others, DIAMINE[2]])).toMatchObject({ kept: [1, 2, 3, 4], rest: [{ aside: "Same as 1" }] });
  });

  it("TEMPO, benzyl, and an N-alkyl diamine drawn with a double bond to its nitrogen are each one", () => {
    expect(texts(["CC1(C)CCCC(C)(C)N1[O]", "CC1(C)CCCC(C)(C)[N+]1[O-]"]).size).toBe(1);
    expect(texts(["[CH2]C1=CC=CC=C1", "C=C1C=C[CH]C=C1", "C=C1C=CC=C[CH]1"]).size).toBe(1);
    expect(texts(["C1CCCCC1[NH+]C1=CC=C(N)C=C1", "C1CCCCC1NC1=CC=C([NH2+])C=C1", "C1CCCCC1[NH+]=C1C=C[C](N)C=C1"]).size).toBe(1);
  });

  it("but-2-enyl drawn with its double bond trans is another than one that states no side, from either end", () => {
    expect(texts(["C/C=C/[CH2]", "C/C=C\\[CH2]", "CC=C[CH2]", "C[CH]C=C"]).size).toBe(3);
  });
});
