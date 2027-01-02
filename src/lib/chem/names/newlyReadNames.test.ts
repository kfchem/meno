/** Names whose words say one compound and whose letters, taken one by one, another: what each is, worked out by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (smiles: string) => identity(smilesInput(smiles)).text;
const flat = (smiles: string) => id(smiles.replace(/@/g, "").replace(/[\\/]/g, ""));
const readings = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => x.smiles.split(" ")[0]);
};
const first = (name: string) => flat(readings(name)[0] ?? "C");
const said = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : "";
};

describe("a carotenoid cut off at both ends", () => {
  it("has its acids and aldehydes at those ends where no other place is said (Car-10.4)", () => {
    expect(first("8,8'-diapocarotenedial")).toBe(flat("O=CC(C)=CC=CC(C)=CC=CC=C(C)C=CC=C(C)C=O"));
    expect(first("4,4'-diapo-psi,psi-carotenedioic acid")).toBe(flat("OC(=O)C(C)=CC=CC(C)=CC=CC(C)=CC=CC=C(C)C=CC=C(C)C=CC=C(C)C(=O)O"));
    expect(readings("12'-apo-beta-carotenal")).toEqual(readings("12'-apo-beta-caroten-12'-al"));
    expect(readings("8,8'-diapocarotenedioate")).toEqual(readings("8,8'-diapocarotene-8,8'-dioate"));
  });
  it("has the hydrogens an epoxide of its double bond needs, said or not (Car-7.4)", () => {
    const at = (x: string) => first(`${x}-beta,beta-carotene`);
    expect(at("15,15'-epoxy")).toBe(at("15,15'-epoxy-15,15'-dihydro"));
    expect(at("5,6-epoxy")).toBe(at("5,6-epoxy-5,6-dihydro"));
  });
});

describe("the chains of a phosphatidyl name", () => {
  it("are of acids, by the word itself (Lip-2.3)", () => {
    expect(first("dimyristylphosphatidylethanolamine")).toBe(flat("CCCCCCCCCCCCCC(=O)OCC(COP(=O)(O)OCCN)OC(=O)CCCCCCCCCCCCC"));
    expect(first("1-stearyl lysophosphatidic acid")).toBe(flat("CCCCCCCCCCCCCCCCCC(=O)OCC(O)COP(=O)(O)O"));
    expect(readings("tetrapalmitylcardiolipin")).toEqual(readings("tetrapalmitoylcardiolipin"));
  });
  it("are ethers where the oxygen is said, or an acyl group stands beside", () => {
    const ether = flat("CCCCCCCCCCCCCCCCCCOCC(COP(=O)([O-])OCC[N+](C)(C)C)OC(C)=O");
    expect(first("1-O-stearyl-2-acetylphosphatidylcholine")).toBe(ether);
    expect(first("1-stearyl-2-acetylphosphatidylcholine")).toBe(ether);
  });
});

describe("a group without a place before a name with a place after it", () => {
  const between = (name: string) => readings(name).filter((x) => /CP|NO?P|OOP|P[^)]*\(?[CN]O|COS|CS/.test(x));
  it("is on the compound, never between its oxygen and what the place is for", () => {
    for (const name of ["methylglucose 6-phosphate", "methylquercetin 3-sulfate", "aminofructose 1-phosphate"]) expect([name, between(name)]).toEqual([name, []]);
  });
  it("is part of a word that is a compound's own", () => {
    expect(first("oxyresveratrol 4'-sulfate")).toBe(flat("OS(=O)(=O)Oc1ccc(C=Cc2cc(O)cc(O)c2)c(O)c1"));
    expect(first("ethynylestradiol 3-methyl ether")).toBe(flat("COc1ccc2c(c1)CCC1C2CCC2(C)C1CCC2(O)C#C"));
  });
});

describe("a ring's group on glycerol", () => {
  it("is not put on an oxygen the name does not say", () => {
    for (const name of ["1-C-phenylglycerol 3-phosphate", "1-phenylglycerol 3-phosphate", "1-C-hexadecylglycerol 3-phosphate"]) expect([name, readings(name)]).toEqual([name, []]);
    expect(first("1-O-phenylglycerol 3-phosphate")).toBe(flat("OP(=O)(O)OCC(O)COc1ccccc1"));
  });
});

describe("double bonds without places on two chains", () => {
  it("are refused where they leave more compounds open than are tried", () => {
    expect(said("1-docosadienoyl-2-octadecadienoyl-sn-glycerol")).toMatch(/more ways/);
    expect(readings("1-palmitoyl-2-octadecenoyl-sn-glycerol")).toHaveLength(16);
  });
});

describe("words that are one compound in general use", () => {
  it("has the acid on the ring where the ring is no base for it", () => {
    expect(first("indole pyruvate")).toBe(flat("[O-]C(=O)C(=O)Cc1c[nH]c2ccccc12"));
    expect(first("indole butyrate")).toBe(flat("[O-]C(=O)CCCc1c[nH]c2ccccc12"));
    expect(first("imidazole lactate")).toBe(flat("[O-]C(=O)C(O)Cc1c[nH]cn1"));
    expect(first("imidazole propionate")).toBe(flat("[O-]C(=O)CCc1c[nH]cn1"));
  });
  it("is the medicine, the iodine on the ring, and the rearranged sugar", () => {
    expect(first("prenylamine")).toBe(flat("CC(Cc1ccccc1)NCCC(c1ccccc1)c1ccccc1"));
    expect(readings("prenylamine").map(flat)).toContain(flat("CC(C)=CCN"));
    expect(first("diiodotyrosine")).toBe(flat("NC(Cc1cc(I)c(O)c(I)c1)C(=O)O"));
    expect(readings("Dibromotyrosine, L-")).toEqual(readings("3,5-dibromo-L-tyrosine"));
    expect(first("fructosyllysine 6-phosphate")).toBe(flat("NC(CCCCNCC(=O)C(O)C(O)C(O)COP(=O)(O)O)C(=O)O"));
    expect(first("phenyl-beta-ketopropionic acid")).toBe(flat("OC(=O)CC(=O)c1ccccc1"));
  });
});
