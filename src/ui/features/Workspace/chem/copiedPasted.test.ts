// What *Copy as SMILES* puts on the clipboard, pasted: the same compound, whatever a SMILES writes it with - and words and code that have an
// arrow in them stay words (docs/EDITOR-2D.md, *Copy, cut and paste*).
import { describe, expect, it, vi } from "vitest";
import { writeClipboard } from "../../../../lib/clipboard";
import { styleOf } from "../../../../lib/chem/style";
import { CORPUS } from "../configuration/corpus";
import { createWorkspaceDocument } from "../document";
import { looksLikeSmiles } from "../utils/looksLikeSmiles";
import { readOne } from "../utils/readEach";
import { textPut } from "../utils/textOnPage";
import { COMPLEXES } from "./arrowsTyped.fixtures";
import { smilesToCopy } from "./drawnSmiles";
import { structureOnClipboard } from "./fromClipboard";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen, type Arrived } from "./openSaid";
import { identityOfStructure } from "./identityOf";
import "../../../../testing/cleaningThere";
import { measured } from "../../../../testing/timeouts";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(createWorkspaceDocument().getState().style);
const paste = async (text: string) => {
  await writeClipboard([{ flavor: "text", text }]);
  const found = await structureOnClipboard(style);
  return found && withoutStereoOpen(found as Arrived);
};

/** Each form a drawing is written in, by what of it is hard to tell from words, and what the text copied has to show. */
const FORMS: [string, string, RegExp][] = [
  ["an arrow each way", "N->[Pd](Cl)(Cl)<-N", /->.*<-/],
  ["an arrow at the start of a branch", "[Pd](Cl)(Cl)(<-N)<-N", /<-/],
  ["a complex with a charge and its counterion", "[Cu+](<-N#CC)(<-N#CC)(<-N#CC)<-N#CC.F[P-](F)(F)(F)(F)F", /<-.*\./],
  ["a complex and its solvent", "N->[Pd](Cl)(Cl)<-N.ClCCl", /\./],
  ["an isotope at an arrow", "[15NH3]->[Pt](Cl)(Cl)<-[15NH3]", /\[15NH3\]->/],
  ["a radical", "CC1(C)CCCC(C)(C)N1[O]", /\[O\]/],
  ["a radical and a lent pair", "[CH2]CN->[Pd](Cl)(Cl)<-N", /\[CH2\]/],
  ["cisplatin, its arrows typed", "Cl[Pt@SP1](Cl)(<-[NH3])<-[NH3]", /@SP/],
  ["transplatin, its arrows typed", "Cl[Pt@SP2](Cl)(<-[NH3])<-[NH3]", /@SP/],
  ["one hand of [Co(en)3]3+", "[Co@OH1+3]123456.[NH2]1CC[NH2]2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6", /@OH/],
  ["a centre and a double bond", "C/C=C/[C@H](O)CN->[Pd](Cl)(Cl)<-N", /@.*->|<-.*@/],
  ["a quadruple bond", "Cl[Re-](Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl", /\$/],
  ["an open group", "*N->[Pd](Cl)(Cl)<-N", /\*/],
  ["a map number", "[NH3:7]->[Pd](Cl)(Cl)<-N", /:7\]/],
];

describe("a compound copied as SMILES and pasted", () => {
  it.each([...FORMS, ...COMPLEXES.map(([name, smiles]): [string, string, RegExp] => [name, smiles, /->|<-/])])("%s is the same compound, written the same way", async (_, typed, shows) => {
    const first = withoutStereoOpen(await structureFromSmiles(typed, style));
    const copied = smilesToCopy(first).smiles;
    expect(copied).toMatch(shows);
    const again = await paste(copied);
    expect(again && identityOfStructure(again).text).toBe(identityOfStructure(first).text);
    expect(smilesToCopy(again!).smiles).toBe(copied);
  }, measured(2_800));

  it("of more rings open at once than one digit counts, and of more letters than most, is it too", async () => {
    // (a metal of six chelates written with their rings' numbers first: twelve open at once)
    const many = `[Zr]${[..."123456789"].map((n) => `${n}`).join("")}%10%11%12.${[1, 3, 5, 7, 9, 11].map((n) => `O${n > 9 ? `%${n}` : n}CCO${n + 1 > 9 ? `%${n + 1}` : n + 1}`).join(".")}`;
    const first = withoutStereoOpen(await structureFromSmiles(many, style));
    const again = await paste(smilesToCopy(first).smiles);
    expect(identityOfStructure(again!).text).toBe(identityOfStructure(first).text);
    expect(looksLikeSmiles("C".repeat(6000))).toBe(true);
    expect(looksLikeSmiles("QmFzZTY0".repeat(1000))).toBe(false);
  });

  it("each drawing of a configuration Meno reads is it too", async () => {
    const other: string[] = [];
    for (const { name, smiles, from } of CORPUS.filter((c) => c.from ?? c.smiles)) {
      const first = withoutStereoOpen(await structureFromSmiles(from ?? smiles, style));
      const again = await paste(smilesToCopy(first).smiles);
      if (!again || smilesToCopy(again).smiles !== smilesToCopy(first).smiles) other.push(name);
    }
    expect(other).toEqual([]);
  }, 120_000);

  it("mistyped, a complex is said to be, not set as words", async () => {
    await expect(paste("N->[Pd](Cl)(Cl<-N")).rejects.toThrow(/could not be read/);
  });
});

describe("words and code with an arrow", () => {
  it.each(["A -> B", "NaBH4 -> MeOH", "NaBH4->MeOH", "A->B", "I->II", "II<-I", "x<-3", "x[2]<-3", "p<0.05", "I<5", "(a)=>b", "a->b(c)", "if(a<b)", "<b>x</b>", "this->count++;", "for(i=0;i<10;i++)"])("%s stays words", async (said) => {
    expect(await paste(said)).toBeNull();
    expect(textPut(said)).toEqual({ text: said });
  });
});

it("a file of SMILES a line, with arrows as without, is a text on the page", async () => {
  for (const line of ["CCO ethanol", "N->[Pd](Cl)(Cl)<-N a complex"]) {
    const text = `${line}\n${line}\n`;
    expect(await readOne(new File([text], "list.smi"))).toMatchObject({ kind: "text", text });
  }
});
