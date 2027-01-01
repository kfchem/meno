import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import { smilesListIn } from "./smilesList";

// What is a list of SMILES, tried on texts of each kind made up for it: a list, and what is none though its lines may read as SMILES.

/** Each list: the text, and its lines as read - the SMILES, with the name after a space. */
const LISTS: [string, string[]][] = [
  // alone
  ["CCO\nCCN", ["CCO", "CCN"]],
  ["CCO\r\nCCN\r\n", ["CCO", "CCN"]],
  ["\n\nCCO\n\nCCN\n\nCCC\n", ["CCO", "CCN", "CCC"]],
  ["  CCO  \n\tCCN\t", ["CCO", "CCN"]],
  ["CC\nCCC\nCCCC", ["CC", "CCC", "CCCC"]],
  ["CO\nCCO", ["CO", "CCO"]],
  ["C\nCC", ["C", "CC"]],
  ["O\nO=C=O", ["O", "O=C=O"]],
  ["c1ccccc1\nc1ccncc1\nc1ccoc1", ["c1ccccc1", "c1ccncc1", "c1ccoc1"]],
  ["C=O\nC#N", ["C=O", "C#N"]],
  ["CCCl\nCCBr\nCCI", ["CCCl", "CCBr", "CCI"]],
  ["CC(=O)[O-].[Na+]\nC[NH3+].[Cl-]", ["CC(=O)[O-].[Na+]", "C[NH3+].[Cl-]"]],
  ["C[C@H](N)C(=O)O\nC[C@@H](N)C(=O)O", ["C[C@H](N)C(=O)O", "C[C@@H](N)C(=O)O"]],
  ["C/C=C/C\nC/C=C\\C", ["C/C=C/C", "C/C=C\\C"]],
  ["[2H]C([2H])[2H]\n[13CH4]\nCO", ["[2H]C([2H])[2H]", "[13CH4]", "CO"]],
  ["\uFEFFOCC\nOCCO", ["OCC", "OCCO"]],
  ["O=C1CCC(=O)N1Br\nNBS", ["O=C1CCC(=O)N1Br", "NBS"]],
  // a name after it, or before it
  ["CCO ethanol\nCCN ethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ["CCO\tethanol\nCCN\tethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ["CCO  1\nCCN  2\nCCC  3", ["CCO 1", "CCN 2", "CCC 3"]],
  ["CC(=O)O acetic acid\nCCC(=O)O propionic acid", ["CC(=O)O acetic acid", "CCC(=O)O propionic acid"]],
  ["CCO ethanol\nCCN\nCCC propane", ["CCO ethanol", "CCN", "CCC propane"]],
  ["ethanol CCO\nethylamine CCN", ["CCO ethanol", "CCN ethylamine"]],
  ["ethanol\tCCO\nacetic acid\tCC(=O)O", ["CCO ethanol", "CC(=O)O acetic acid"]],
  ["ethanol: CCO\nmethanol: CO", ["CCO ethanol", "CO methanol"]],
  ["acetic acid CC(=O)O\npropionic acid CCC(=O)O", ["CC(=O)O acetic acid", "CCC(=O)O propionic acid"]],
  ["- CCO\n- CCN", ["CCO", "CCN"]],
  ["1. CCO\n2. CCN", ["CCO 1.", "CCN 2."]],
  ["C1CCOCO1 1,3-dioxane\nC1COCCO1 1,4-dioxane", ["C1CCOCO1 1,3-dioxane", "C1COCCO1 1,4-dioxane"]],
  ["C methane\nCC ethane\nCCC propane", ["C methane", "CC ethane", "CCC propane"]],
  ["CPD-1 CCO\nCPD-2 CCN", ["CCO CPD-1", "CCN CPD-2"]],
  // under a heading
  ["SMILES\nCCO\nCCN", ["CCO", "CCN"]],
  ["SMILES\nCO\nNO", ["CO", "NO"]],
  ["Compounds\nCCO\nCCN", ["CCO", "CCN"]],
  ["I made these:\nCCO ethanol\nCCN ethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ["SMILES name\nCCO ethanol\nCCN ethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ["List of amines\nCCN ethylamine\nCCCN propylamine", ["CCN ethylamine", "CCCN propylamine"]],
  // columns
  ["SMILES,name\nCCO,ethanol\nCCN,ethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ["name;canonical_smiles\nethanol;CCO\nethylamine;CCN", ["CCO ethanol", "CCN ethylamine"]],
  ["entry\tSMILES\tyield\n1\tCCO\t92\n2\tCCN\t85", ["CCO", "CCN"]],
  ["ID\tSMILES\tyield\n1\tCCO\t92\n2\tCCN\t85", ["CCO 1", "CCN 2"]],
  ["CCO\t45\nCCN\t30", ["CCO", "CCN"]],
  ["1\tCCO\tethanol\n2\tCCN\tethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ["reactant\tproduct\nCCO\tCC=O\nCCCO\tCCC=O", ["CCO", "CCCO"]],
  ["CCO,ethanol\nCCN,ethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ['"1,3-dioxane",C1CCOCO1\n"1,4-dioxane",C1COCCO1', ["C1CCOCO1 1,3-dioxane", "C1COCCO1 1,4-dioxane"]],
  ["C1CCOCO1,1,3-dioxane\nCCO,ethanol", ["C1CCOCO1 1,3-dioxane", "CCO ethanol"]],
  ["CCO\tethanol\tdry\nCCN\tethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ["CCO, ethanol\nCCN, ethylamine", ["CCO ethanol", "CCN ethylamine"]],
  ["NBS\tO=C1CCC(=O)N1Br\nNCS\tO=C1CCC(=O)N1Cl", ["O=C1CCC(=O)N1Br NBS", "O=C1CCC(=O)N1Cl NCS"]],
  ["Compound name\tMW\tSMILES\nethanol\t46.07\tCCO\nmethanol\t32.04\tCO", ["CCO ethanol", "CO methanol"]],
  ['"CCO",\n"CCN",', ["CCO", "CCN"]],
  // one of them with a slip in it
  ["CCO\nCCN\nC1CC", ["CCO", "CCN", "C1CC"]],
  ["CCO ethanol\nc1ccccc benzene\nCCN ethylamine", ["CCO ethanol", "c1ccccc benzene", "CCN ethylamine"]],
  ["SMILES,name\nCCO,ethanol\n,water\nCCN,ethylamine", ["CCO ethanol", " water", "CCN ethylamine"]],
];

/** Each text that is no list. */
const NONE: string[] = [
  // one line, one SMILES
  "",
  "\n\n",
  "CCO",
  "CCO ethanol",
  "CCO\tethanol",
  "CC(=O)Oc1ccc\ncc1C(=O)O",
  "SMILES\nCCO",
  "name;canonical_smiles\nethanol;CCO",
  "entry\tSMILES\tyield\n1\tCCO\t92",
  "ethanol\nCCO",
  // words that read
  "CO\nNO",
  "I\nIn",
  "I\nI\nI",
  "NO\nON",
  "IF\nNO\nSO",
  "ICON\nBOSS\nSNOB",
  "BIOS\nICON",
  "C\nN\nO",
  "C\nH\nN\nO",
  "I\nII\nIII",
  "I->II\nII->III",
  "C-C\nC-N\nC-O",
  "FBI\nNSF",
  // formulas, reagents, groups
  "CO2\nH2O\nCHCl3",
  "NBS\nNCS\nNIS",
  "CO\nNO\nNBS",
  "OCN\nSCN",
  "CN\nCO",
  "THF\nDMF\nDMSO",
  "K2CO3\nCs2CO3",
  "[Pd]\n[Cu]",
  "SnCl4\nTiCl4",
  "Boc\nCbz\nFmoc",
  "THF\nCCO\nCCN",
  "CCO\nK2CO3\nCCN",
  // names
  "ethanol\nmethanol",
  "toluene\nhexane\nacetone",
  "acetic acid\npropionic acid",
  "aspirin\nCCO",
  "CCO\nethanol",
  "benzaldehide\nanilin",
  // conditions and steps
  "rt\n2 h",
  "reflux\novernight",
  "NBS, AIBN\nCCl4, reflux",
  "1. NaBH4\n2. HCl",
  // a peptide's letters
  "RGD\nKLVFF",
  "Boc-Ala-OH\nH-Gly-OMe",
  // paragraphs
  "I ran the column twice.\nNO product was seen.\nI will try again.",
  "The yield was low,\nso the reaction was run again\nin CCO",
  "CO was bubbled through the flask\nCO was then shut off",
  "Dear all,\nplease find the list below.\nBest wishes",
  // tables of something else
  "entry\tyield\n1\t45\n2\t92",
  "NBS\t45\nNCS\t30",
  "solvent\tyield (%)\nTHF\t45\nDMF\t30",
  "ligand,ee\nBINAP,92\nPPh3,0",
  "C 0.00 0.00 0.00\nO 1.20 0.00 0.00\nN 0.00 1.40 0.00",
  "C\t12.011\nN\t14.007\nO\t15.999",
  // code, places, numbers
  "x<-3\ny<-4",
  "10%\n20%",
  "https://example.org/a\nhttps://example.org/b",
  '"a ""b""\nc"\td\ne',
  "a@example.org\nb@example.org",
  "50-00-0\n64-17-5",
];

const lines = (text: string) => smilesListIn(text)?.rows.map((r) => (r.name ? `${r.smiles} ${r.name}` : r.smiles)) ?? null;

describe("a list of SMILES in a text", () => {
  it("fifty texts of each kind and more", () => {
    expect(LISTS.length).toBeGreaterThanOrEqual(50);
    expect(NONE.length).toBeGreaterThanOrEqual(50);
  });
  it.each(LISTS)("is one: %j", (text, rows) => expect(lines(text)).toEqual(rows));
  it.each(NONE)("is none: %j", (text) => expect(lines(text)).toBeNull());

  it("has a reaction as a line, its two sides' formulas its own, or why it does not read", () => {
    const rows = smilesListIn("CCO.[Na+].[I-]>O>CC=O\toxidation\n>>CCO\nCC\nCCO>>C1CC\nCCO>>CC>>C")!.rows;
    expect(rows.map((r) => [r.name, r.formula])).toEqual([["oxidation", "C2H6O + INa \u2192 C2H4O"], ["", "\u2192 C2H6O"], ["", "C2H6"], ["", undefined], ["", undefined]]);
    expect(rows[3].why).toBe("In its products, a ring is left open: 1 is opened and not closed.");
    expect(rows[4].why).toMatch(/give its steps one at a time\.$/);
  });

  it("says each line's formula, its hydrogens and its charge with it, or why it does not read", () => {
    const rows = smilesListIn("CCO\nCC(=O)[O-].[Na+]\nC[NH3+]\n[2H]OC\nC1CC")!.rows;
    expect(rows.map((r) => r.formula)).toEqual(["C2H6O", "C2H3NaO2", "CH6N+", "CH4O", undefined]);
    expect(rows.map((r) => r.why)).toEqual([undefined, undefined, undefined, undefined, "A ring is left open: 1 is opened and not closed."]);
    expect(smilesListIn("SMILES,name\nCCO,ethanol\n,water\nCCN,ethylamine")!.rows[1].why).toBe("There is no SMILES on this line.");
  });

  it("says the heading it took no SMILES from, and the columns it leaves", () => {
    const of = (text: string) => {
      const { heading, left } = smilesListIn(text)!;
      return { heading, left };
    };
    expect(of("CCO\nCCN")).toEqual({ heading: undefined, left: { named: [], more: 0 } });
    expect(of("Compounds\nCCO\nCCN")).toEqual({ heading: "Compounds", left: { named: [], more: 0 } });
    expect(of("I made these:\nCCO ethanol\nCCN ethylamine").heading).toBe("I made these:");
    expect(of("entry\tSMILES\tyield (%)\n1\tCCO\t92\n2\tCCN\t85")).toEqual({ heading: undefined, left: { named: ["entry", "yield (%)"], more: 0 } });
    expect(of("1\tCCO\tethanol\t92\n2\tCCN\tethylamine\t85").left).toEqual({ named: [], more: 2 });
    // (a second column of SMILES is left as well, the one headed so taken before one with more that are plainly SMILES)
    expect(of("CO.CCO\tSMILES\nCCO\tCO\nCCN\tCCO")).toEqual({ heading: undefined, left: { named: ["CO.CCO"], more: 0 } });
  });

  it("tells a slip from words under a heading that says SMILES as under none: a list where two lines read, whatever the rest are", () => {
    const rows = ["CCOC(C)=O", "CC(=O)Nc1ccc(O)cc", "THF", "c1ccccc1O"];
    expect(smilesListIn(["SMILES", ...rows].join("\n"))!.rows.map((r) => !!r.formula)).toEqual([true, false, false, true]);
    // (THF, a word, among SMILES of no such heading: words)
    expect(smilesListIn(rows.join("\n"))).toBeNull();
    expect(smilesListIn(rows.filter((r) => r !== "THF").join("\n"))!.rows.map((r) => !!r.formula)).toEqual([true, false, true]);
    // (none of its first lines one, nor one with a slip: no list, whatever is far below)
    const words = Array.from({ length: 40 }, () => "THF");
    expect(smilesListIn(["SMILES", ...words, "CCOC(C)=O", "c1ccccc1O"].join("\n"))).toBeNull();
    expect(smilesListIn(["SMILES", ...words.slice(2), "CC(=O)Nc1ccc(O)cc", "CCOC(C)=O", "c1ccccc1O"].join("\n"))!.rows).toHaveLength(41);
  });

  it("is one with a slip in it only where more lines read than do not", () => {
    expect(lines("CCO\nCCN\nC1CC")).toHaveLength(3);
    // (wherever they stand: the first fifty of a hundred and ten)
    expect(lines([...Array.from({ length: 50 }, (_, i) => `C1CC${"C".repeat(i)}`), ...Array.from({ length: 60 }, (_, i) => `${"C".repeat(i + 1)}O`)].join("\n"))).toHaveLength(110);
    expect(lines("CCO\nC1CC\nc1ccc")).toBeNull();
    expect(lines("CCO\nCCN\nC1CC\nc1ccc")).toBeNull();
    // (and two of them plainly SMILES: CO, NO and a word with a slip's look are words)
    expect(lines("CO\nCCO\nC1CC")).toBeNull();
  });

  it("reads ten thousand lines, and a long text of words, in a moment", () => {
    const many = Array.from({ length: 10000 }, (_, i) => `${"C".repeat(1 + (i % 9))}O alcohol ${i}`).join("\n");
    expect(lines(many)).toHaveLength(10000);
    expect(lines("NO product was seen, and the column was run again.\n".repeat(20000))).toBeNull();
  }, measured(1000));
});
