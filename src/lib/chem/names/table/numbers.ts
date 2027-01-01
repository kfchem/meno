import type { Row } from "../table";

const numeral = (word: string, value: number, more: Partial<Row> = {}): Row => ({ word, kind: "numeral", value, rule: "P-14.2.1", status: "preferred", source: "read", ...more });
const TENS = ["tri", "tetra", "penta", "hexa", "hepta", "octa", "nona"];

/** The basic numerical terms (P-14.2.1, table 1.4): any other number is put together from these (../words `numerals`). */
export const NUMBERS: Row[] = [
  numeral("hen", 1, { joined: "only" }),
  numeral("di", 2, { joined: "never" }),
  numeral("do", 2, { joined: "only" }),
  numeral("tri", 3),
  ...["tetr", "pent", "hex", "hept", "oct", "non", "dec", "undec"].map((w, i) => numeral(`${w}(a)`, i + 4)),
  numeral("icos(a)", 20),
  numeral("cos(a)", 20, { rule: "P-14.2.1.2" }),
  numeral("eicos(a)", 20, { rule: "P-21.2.1", status: "read" }),
  numeral("triacont(a)", 30),
  ...TENS.slice(1).map((w, i) => numeral(`${w}cont(a)`, (i + 4) * 10)),
  numeral("hect(a)", 100),
  ...["di", ...TENS].map((w, i) => numeral(`${w}ct(a)`, (i + 2) * 100)),
  numeral("kili(a)", 1000),
  ...["di", ...TENS].map((w, i) => numeral(`${w}li(a)`, (i + 2) * 1000)),
  { word: "bis", kind: "times", value: 2, rule: "P-14.2.2", status: "preferred", source: "read" },
  { word: "tris", kind: "times", value: 3, rule: "P-14.2.2", status: "preferred", source: "read" },
  { word: "kis", kind: "times", rule: "P-14.2.2", status: "preferred", source: "read" },
];

/** One and no more, before the ions of a salt and the acids on a base: "monosodium", "monohydrochloride" (P-14.2.1). */
export const MONO = "mono";
