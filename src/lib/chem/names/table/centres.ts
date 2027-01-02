import type { Row } from "../table";

const centre = (word: string, structure: string, rule: string, status: Row["status"] = "general", more: Partial<Row> = {}): Row => ({ word, kind: "centre", structure, rule, status, source: "read", ...more });

/** What stands between like parents (P-15.3.1.2.1), each `*` one of them. Those of carbon chains, and of rows of sulfur, are made by the rule: "ethane-1,2-diyl". */
export const JOINING: Row[] = [
  centre("methylene", "*C*", "P-15.3.1.2.1"),
  centre("ethylene", "*CC*", "P-15.3.1.2.1", "read"),
  ...["tri", "tetra", "penta", "hexa", "hepta", "octa", "nona", "deca", "undeca", "dodeca"].map((n, i) => centre(`${n}methylene`, `*${"C".repeat(i + 3)}*`, "P-15.3.1.2.1", "read")),
  centre("phenylene", "", "P-15.3.1.2.1", "general", { structure: undefined, isomers: { "1,2": "*C1=C(*)C=CC=C1", "1,3": "*C1=CC(*)=CC=C1", "1,4": "*C1=CC=C(*)C=C1", "2,1": "*C1=C(*)C=CC=C1", "3,1": "*C1=CC(*)=CC=C1", "4,1": "*C1=CC=C(*)C=C1", o: "*C1=C(*)C=CC=C1", m: "*C1=CC(*)=CC=C1", p: "*C1=CC=C(*)C=C1" } }),
  centre("oxy", "*O*", "P-15.3.1.2.1"),
  centre("peroxy", "*OO*", "P-15.3.1.2.1"),
  centre("sulfanediyl", "*S*", "P-15.3.1.2.1"),
  centre("thio", "*S*", "P-15.3.1.2.1", "read"),
  centre("dithio", "*SS*", "P-15.3.1.2.1", "read"),
  centre("trithio", "*SSS*", "P-15.3.1.2.1", "read"),
  centre("tetrathio", "*SSSS*", "P-15.3.1.2.1", "read"),
  centre("diseleno", "*[Se][Se]*", "P-15.3.1.2.1", "read"),
  centre("sulfinyl", "*S(=O)*", "P-15.3.1.2.1"),
  centre("sulfonyl", "*S(=O)(=O)*", "P-15.3.1.2.1"),
  centre("carbonyl", "*C(=O)*", "P-15.3.1.2.1"),
  centre("azanediyl", "*N*", "P-15.3.1.2.1"),
  centre("hydrazine-1,2-diyl", "*NN*", "P-68.3.1.2.1"),
  centre("diazenediyl", "*N=N*", "P-68.3.1.3.2.1"),
  centre("azo", "*N=N*", "P-68.3.1.3.2.1", "read"),
  centre("imino", "*N*", "P-15.3.1.2.1", "read"),
  centre("nitrilo", "*N(*)*", "P-15.3.1.2.1"),
];
