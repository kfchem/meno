/**
 * A cation whose N or P has its four bonds in rings has one bond more there than in the neutral ring: it is named by its bonding number and
 * "ylium" (P-73.3.1, P-73.4), its place the lowest that the ring's numbers leave (P-31.1.4). One with a group on it stays an "ium" (P-73.1.1.2).
 */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeNames } from "./write";

const key = (smiles: string): string => identity(smilesInput(smiles) as never).text;
const read = (name: string) => { const r = readName(name); return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said; };
const L = "\u03bb5";

const WRITTEN: [name: string, smiles: string, preferred: boolean][] = [
  [`5${L}-azaspiro[4.4]nonan-5-ylium`, "C1CC[N+]2(C1)CCCC2", true],
  [`8-oxa-5${L}-azaspiro[4.5]decan-5-ylium`, "C1CC[N+]2(C1)CCOCC2", true],
  // (four single bonds: the charge is on no other N)
  [`8-methyl-5${L},8-diazaspiro[4.5]decan-5-ylium`, "C1CC[N+]2(C1)CCN(C)CC2", true],
  // (a cation is senior to an acid, P-41)
  [`2-carboxy-5${L}-azaspiro[4.4]nonan-5-ylium`, "C1CC[N+]2(C1)CC(C(=O)O)CC2", true],
  [`5${L}-phosphaspiro[4.4]nonan-5-ylium`, "C1CC[P+]2(C1)CCCC2", true],
  [`4${L},7${L}-diazadispiro[3.2.3^7.2^4]dodecane-4,7-bis(ylium)`, "C1C[N+]2(C1)CC[N+]1(CCC1)CC2", false],
  // (in fused rings, a double bond at the N counted with its bonds)
  [`5${L}-quinolizin-5-ylium`, "c1cc[n+]2ccccc2c1", true],
  [`1,2,3,4-tetrahydro-5${L}-quinolizin-5-ylium`, "c1cc[n+]2CCCCc2c1", true],
  [`1H-4${L}-indolizin-4-ylium`, "C1C=C[N+]2=CC=CC=C12", true],
  // (a bridged or fused ring and another that share the atom, which the part's own word says: P-73.4)
  [`8${L}-spiro[8-azabicyclo[3.2.1]octane-8,1'-pyrrolidin]-8-ylium`, "C1CC2CCC(C1)[N+]21CCCC1", true],
  [`8${L}-spiro[8-azabicyclo[3.2.1]octane-8,4'-morpholin]-8-ylium`, "C1CC2CCC(C1)[N+]23CCOCC3", true],
  [`3-hydroxy-8${L}-spiro[8-azabicyclo[3.2.1]octane-8,1'-pyrrolidin]-8-ylium`, "OC1CC2CCC(C1)[N+]23CCCC3", true],
  [`2${L}-spiro[2-azabicyclo[2.2.2]octane-2,1'-pyrrolidin]-2-ylium`, "C1CC2CCC1C[N+]23CCCC3", true],
  [`8${L}-spiro[8-phosphabicyclo[3.2.1]octane-8,1'-phospholan]-8-ylium`, "C1CC2CCC(C1)[P+]23CCCC3", true],
  [`1,3-dihydro-2${L}-spiro[isoindole-2,1'-pyrrolidin]-2-ylium`, "C1c2ccccc2C[N+]12CCCC2", true],
  [`3,4-dihydro-1H-2${L}-spiro[isoquinoline-2,4'-morpholin]-2-ylium`, "C1Cc2ccccc2C[N+]12CCOCC2", true],
  // (arsenic: P-73.4 has the first)
  [`5${L}-arsaspiro[4.4]nonan-5-ylium`, "C1CC[As+]2(C1)CCCC2", true],
  [`1',3'-dihydro-1${L}-spiro[arsolane-1,2'-isoarsindol]-1-ylium`, "C1c2ccccc2C[As+]12CCCC2", true],
  ["1,1-dimethylarsolan-1-ium", "C[As+]1(C)CCCC1", true],
  ["1-methyl-1-arsabicyclo[2.2.2]octan-1-ium", "C[As+]12CCC(CC1)CC2", true],
  // (not these)
  ["1,1-dimethylpiperidin-1-ium", "C[N+]1(C)CCCCC1", true],
  ["1-methylpyridin-1-ium", "C[n+]1ccccc1", true],
  ["1-methyl-1-azabicyclo[2.2.2]octan-1-ium", "C[N+]12CCC(CC1)CC2", true],
];

describe("a cation whose atom has one bond more in its rings", () => {
  it.each(WRITTEN)("is written %s, and read", (name, smiles, preferred) => {
    expect(writeNames(smilesInput(smiles) as never)).toEqual({ names: [{ name, preferred, kind: "systematic" }] });
    expect(read(name)).toEqual([key(smiles)]);
  });

  it("has no name where a bridged part has another atom than the shared one that is not carbon", () => {
    expect(writeNames(smilesInput("C1CC2CCC(O1)[N+]23CCCC3") as never)).toHaveProperty("none");
  });

  it("is named in a salt and as a zwitterion", () => {
    expect(writeNames(smilesInput("C1CC[N+]2(C1)CCCC2.[Br-]") as never)).toMatchObject({ names: [{ name: `5${L}-azaspiro[4.4]nonan-5-ylium bromide`, preferred: true }] });
    expect(writeNames(smilesInput("C1CC[N+]2(C1)CC(C(=O)[O-])CC2") as never)).toMatchObject({ names: [{ name: `5${L}-azaspiro[4.4]nonan-5-ylium-2-carboxylate`, preferred: false }] });
  });

  it("keeps the older form beside a charge of the other kind on one parent", () => {
    expect(writeNames(smilesInput("C1CC[N+]2(C1)CC[N+](C)(C)CC2") as never)).toMatchObject({ names: [{ name: "8,8-dimethyl-5,8-diazaspiro[4.5]decane-5,8-diium", preferred: false }] });
  });

  it.each([
    ["5-azaspiro[4.4]nonan-5-ium", "C1CC[N+]2(C1)CCCC2"],
    ["5lambda5-azaspiro[4.4]nonan-5-ylium", "C1CC[N+]2(C1)CCCC2"],
    [`1,3-dihydro-2${L}-spiro[isoindole-2,1'-pyrrolidin]-2-ylium`, "C1c2ccccc2C[N+]12CCCC2"],
    ["1,3-dihydrospiro[isoindole-2,1'-pyrrolidin]-2-ium", "C1c2ccccc2C[N+]12CCCC2"],
    [`8${L}-spiro[8-azabicyclo[3.2.1]octane-8,1'-pyrrolidin]-8-ylium`, "C1CC2CCC(C1)[N+]21CCCC1"],
    ["spiro[8-azabicyclo[3.2.1]octane-8,1'-pyrrolidin]-8-ium", "C1CC2CCC(C1)[N+]21CCCC1"],
  ])("is read as %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("is no neutral compound, and no other place has the charge", () => {
    for (const name of ["5-azaspiro[4.4]nonane", "1,3-dihydrospiro[isoindole-2,1'-pyrrolidine]", "spiro[8-azabicyclo[3.2.1]octane-8,1'-pyrrolidine]"]) expect(read(name)).toMatch(/Nitrogen \d would have too many bonds/);
    for (const name of [`5${L}-azaspiro[4.4]nonane`, `5${L}-azaspiro[4.4]nonan-2-ylium`]) expect(typeof read(name)).toBe("string");
  });
});
