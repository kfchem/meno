import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

const same = (smiles: string) => identity(smilesInput(smiles) as never).text;
const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};

describe("endings and groups of a name, each by its rule", () => {
  it.each([
    ["P-66.4.1.1", "butanimidamide", "CCCC(=N)N"],
    ["P-66.4.1.3.1", "N-ethylbutanimidamide", "CCCC(=N)NCC"],
    ["P-66.4.1.3.1", "N'-ethylbutanimidamide", "CCCC(=NCC)N"],
    ["P-66.4.1.1", "cyclopentanecarboximidamide", "C1CCCC1C(=N)N"],
    ["P-66.3.1.1", "pentanohydrazide", "CCCCC(=O)NN"],
    ["P-66.3.2.1", "N-methylpentanohydrazide", "CCCCC(=O)N(C)N"],
    ["P-66.3.2.1", "N'-methylpentanohydrazide", "CCCCC(=O)NNC"],
    ["P-66.3.1.1", "cyclohexanecarbohydrazide", "C1CCCCC1C(=O)NN"],
    ["P-65.1.4.1", "hexaneperoxoic acid", "CCCCCC(=O)OO"],
    ["P-65.1.4.1", "cyclohexanecarboperoxoic acid", "C1CCCCC1C(=O)OO"],
    ["P-66.6.3", "butanethial", "CCCC=S"],
    ["P-64.6.1", "pentane-3-thione", "CCC(=S)CC"],
    ["P-63.4.2.2", "4-hydroperoxypentanoic acid", "CC(OO)CCC(=O)O"],
    ["P-63.3.1", "1-(ethylperoxy)butane", "CCCCOOCC"],
    ["P-66.4.1.2.1.3", "4-carbamimidoylbenzoic acid", "OC(=O)c1ccc(cc1)C(=N)N"],
    ["P-66.4.1.2.1.3", "3-carbamimidamidopropanoic acid", "OC(=O)CCNC(=N)N"],
    ["P-68.3.1.3.2.2", "4-[(E)-phenyldiazenyl]phenol", "Oc1ccc(cc1)/N=N/c1ccccc1"],
    ["P-63.2.2.2", "1-dodecoxybutane", "CCCCOCCCCCCCCCCCC"],
    ["P-63.2.2.2", "[(E)-pent-2-enoxy]benzene", "c1ccccc1OC/C=C/CC"],
    ["P-14.1.3", "1H-1lambda(4)-thiophene", "[SH2]1C=CC=C1"],
    ["P-103.2.1", "N(2)-acetyl-L-lysine", "CC(=O)N[C@@H](CCCCN)C(=O)O"],
  ])("%s: %s", (_, name, smiles) => expect(first(name)).toBe(same(smiles)));
});

describe("a sign before a whole whose parts in brackets have their own (P-91.2.1.1)", () => {
  it("is the whole's", () => {
    expect(first("(Z)-N-[(E)-but-2-enyl]but-2-enamide")).toBe(same("C/C=C\\C(=O)NC/C=C/C"));
    expect(first("(E)-3-[2-[(1Z)-prop-1-enyl]phenyl]prop-2-enoic acid")).toBe(same("OC(=O)/C=C/c1ccccc1/C=C\\C"));
  });
  it("is not placed where a part says nothing of its own", () => expect(first("(Z)-N-(but-2-enyl)but-2-enamide")).toMatch(/several/));
});
