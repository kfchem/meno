import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (smiles: string) => identity(smilesInput(smiles) as never).text;
const read = (name: string) => { const r = readName(name); return "stopped" in r ? [] : r.readings.map((x) => x.identity); };
const is = (rows: readonly (readonly [string, ...string[]])[]) => it.each(rows.map(([n, ...s]) => [n, s] as const))("%s", (name, smiles) => expect(read(name)).toEqual(smiles.map(id)));
const refused = (names: readonly string[]) => it.each(names)("not read: %s", (name) => expect(read(name)).toEqual([]));

describe("acids of atoms that are not carbon, other groups for their O said by infixes (P-67.1.2.3.5, P-67.1.2.4.1)", () => {
  is([
    ["ethylstibonic acid", "CC[Sb](=O)(O)O"],
    ["arsoric acid", "O=[As](O)(O)O"],
    ["P-ethylphosphonimidic acid", "CCP(=N)(O)O"],
    ["diethylphosphinothious acid", "CCP(S)CC"],
    ["P-ethylphosphonamidothioic O-acid", "CCP(=S)(O)N"],
    ["P-ethylphosphonamidothioic S-acid", "CCP(=O)(S)N"],
    ["ethylphosphonothioic O,O-acid", "CCP(=S)(O)O"],
    ["ethylphosphonothioic S-acid", "CCP(=O)(O)S"],
    // (no letter: S is for the =O or for an -OH)
    ["ethylphosphonothioic acid", "CCP(=S)(O)O", "CCP(=O)(O)S"],
    ["diethylphosphinodithioic acid", "CCP(=S)(S)CC"],
    ["ethylboronothioic acid", "CCB(O)S"],
    ["B-ethyl-N-methylboronamidic acid", "CCB(O)NC"],
    ["ethylazonic acid", "CC[N+]([O-])(O)O"],
    ["sulfurochloridic acid", "O=S(=O)(O)Cl"],
    ["phosphorochloridofluoridic acid", "O=P(O)(Cl)F"],
  ]);
  refused([
    "phosphorotetrathiotrichloridic acid", // more than the acid has places for
    "phosphorothiic acid", // "thio" keeps its "o" (P-67.1.2.3.5)
    "phosphorothiocyanatidic acid", // "thio" and "cyanatido", or "(thiocyanatido)"
    "ethylphosphonotrichloridic acid",
  ]);
});

describe("their halides, amides and hydrazides (P-67.1.2.5.1, P-67.1.2.6.1)", () => {
  is([
    ["ethylphosphonothioic dichloride", "CCP(=S)(Cl)Cl"],
    ["ethylphosphonous bromide chloride", "CCP(Br)Cl"],
    ["phosphoryl tribromide", "O=P(Br)(Br)Br"],
    ["sulfuryl diisothiocyanate", "O=S(=O)(N=C=S)N=C=S"],
    ["arsorous triisocyanate", "[As](N=C=O)(N=C=O)N=C=O"],
    ["N,N'-diethylsulfurous diamide", "CCNS(=O)NCC"],
    ["N,N'-dimethyl-N''-ethylsulfurimidic diamide", "CNS(=O)(NC)=NCC"],
    ["As-ethyl-N,N'-dimethylarsonic diamide", "CC[As](=O)(NC)NC"],
    ["1,1'-dimethylphosphoric trihydrazide", "CN(N)P(=O)(N(C)N)NN"],
    ["2,2'-dimethylphosphoric trihydrazide", "CNNP(=O)(NNC)NN"],
  ]);
  refused(["ethylphosphonic trichloride", "phosphoric dichloride", "ethylboronic dichloride"]);
});

describe("their esters (P-67.1.3.2), and groups (P-67.1.4.1.1.4, P-67.1.4.5)", () => {
  is([
    ["triethyl arsorite", "CCO[As](OCC)OCC"],
    ["O-ethyl ethylphosphonochloridothioate", "CCOP(=S)(Cl)CC"],
    ["S-ethyl ethylphosphonochloridothioate", "CCSP(=O)(Cl)CC"],
    ["S-ethyl ethylphosphonochloridothioite", "CCSP(Cl)CC"],
    ["S-ethyl diethylarsinothioate", "CCS[As](=O)(CC)CC"],
    ["tetraethyl silicate", "CCO[Si](OCC)(OCC)OCC"],
    ["S-ethyl thionitrite", "CCSN=O"],
    ["ethyl hypochlorite", "CCOCl"],
    ["3-(phosphorodichloridoyl)propanoic acid", "O=P(Cl)(Cl)CCC(=O)O"],
    ["3-arsonopropanoic acid", "O=[As](O)(O)CCC(=O)O"],
    ["chlorylbenzene", "c1ccccc1Cl(=O)=O"],
  ]);
  // (orthosilicate or metasilicate: the name does not say)
  refused(["sodium silicate", "calcium silicate"]);
});
