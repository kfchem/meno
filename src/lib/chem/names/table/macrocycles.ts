/**
 * Large rings by the names they are known by: crown ethers, cyclam and cyclen, cryptands, calixarenes, [2.2]paracyclophane, and the rings of four
 * pyrroles. None is named so in the recommendations of 2013 but porphyrin: the rule of each is that of the systematic name it stands for. A square
 * bracket stands here as a round one, as in every name read (../words).
 */
import type { Row } from "../table";
import { NUMBERS } from "./numbers";

const read = (word: string, kind: Row["kind"], structure: string, rule: string, locants?: readonly string[], more: Partial<Row> = {}): Row => ({ word, kind, structure, rule, status: "read", source: "calculated", ...(locants ? { locants } : {}), ...more });

/** A crown ether of `k` oxygens, two carbons between each and the next; those after the oxygens `on` are two of a ring of six, which has places with primes. */
function crown(k: number, on: readonly number[] = [], ring = ""): { structure: string; locants: string[] } {
  const locants: string[] = [];
  const structure = Array.from({ length: k }, (_, i) => {
    const [o, a, b] = [1, 2, 3].map((n) => String(3 * i + n));
    const primes = "'".repeat(on.indexOf(i) + 1);
    locants.push(o, a, ...(primes ? ["6", "5", "4", "3"].map((l) => l + primes) : []), b);
    return `O${i ? "" : "1"}${primes ? ring : "CC"}`;
  }).join("");
  return { structure: `${structure}1`, locants };
}
const BENZO = "C2=CC=CC=C2";
const CYCLOHEXANO = "C2CCCCC2";

const CROWNS: Row[] = [4, 5, 6, 7, 8, 10].flatMap((k) => {
  const word = `${3 * k}-crown-${k}`;
  const row = (before: string, on: number[], ring: string) => {
    const c = crown(k, on, ring);
    return read(before + word, "parent", c.structure, "P-22.2.3", c.locants);
  };
  const bare = crown(k);
  return [
    row("", [], ""),
    row("benzo-", [0], BENZO),
    // (the two across from each other, which is what the name is used for)
    ...(k % 2 ? [] : [row("dibenzo-", [0, k / 2], BENZO), row("dicyclohexano-", [0, k / 2], CYCLOHEXANO)]),
    { ...read(`aza-${word}`, "parent", bare.structure.replace("O", "N"), "P-22.2.3", bare.locants), isomers: { "1": bare.structure.replace("O", "N") } },
  ];
});

const CRYPTANDS: Row[] = ([["2.2.2", 2, 2, 2], ["2.2.1", 2, 2, 1], ["2.1.1", 2, 1, 1]] as const).map(([of, a, b, c]) => {
  const arm = (n: number) => `CC${"OCC".repeat(n)}`;
  return read(`(${of})cryptand`, "parent", `N1(${arm(a)}2)${arm(b)}N2${arm(c)}1`, "P-23.3.1");
});

/** Phenols in a ring, a methylene between each and the next. Groups go para to the oxygens only, on 5, 11, 17: the 4 of "4-tert-butylcalix[4]arene" is a phenol's own. */
function calixarenes(): Row[] {
  return [4, 5, 6, 7, 8].flatMap((n) => {
    const count = (kind: Row["kind"]) => NUMBERS.find((r) => r.kind === kind && r.value === n)!.word.replace(/[()]/g, "").replace(/a$/, "");
    const made = (on: string) => Array.from({ length: n }, (_, i) => `C${i ? "" : "1"}C2=CC${on}=CC${i < n - 1 ? "(=C2O)" : "1=C2O"}`).join("");
    const locants = (on: number) => Array.from({ length: n }, (_, i) => [2, 3, 0, 5, ...Array<number>(on).fill(0), 0, 7, 0, 0].map((l) => (l ? String(((6 * i + l - 1) % (6 * n)) + 1) : ""))).flat();
    const places = Array.from({ length: n }, (_, i) => 6 * n + i + 1).join(",");
    const bare = `calix(${n})aren`;
    return [
      read(`${bare}(e)`, "functional", made(""), "P-52.2.5.1", locants(0)),
      ...["ol", "aol"].map((end) => read(`${bare}e-${places}-${count("numeral")}${end}`, "functional", made(""), "P-52.2.5.1", locants(0))),
      ...["p", "4"].map((l) => read(`${l}-tert-butyl${bare}(e)`, "functional", made("(C(C)(C)C)"), "P-52.2.5.1", locants(4))),
    ];
  });
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const PORPHYRIN = "N1C2CCC1CC3CCC(N3)CC4CCC(N4)CC5CCC(N5)C2";
const AROUND = ["21", ...upTo(1, 9), "22", ...upTo(10, 14), "23", ...upTo(15, 19), "24"];
const pyrroles = (word: string, tautomers: readonly (readonly string[])[], more: Partial<Row> = {}): Row =>
  read(word, "parent", PORPHYRIN, "P-101.2.7", [...AROUND, "20"], { mancude: true, fused: true, tautomers, ...more });
/** The numbers are those of the figures of the nomenclature of tetrapyrroles (TP-1.1, TP-1.6, TP-4.1, TP-5.3), and so are the nitrogens that hold hydrogen. */
const TETRAPYRROLES: Row[] = [
  pyrroles("porphyrin", [["21", "23"]], { status: "general", source: "read" }),
  pyrroles("porphin(e)", [["21", "23"]]),
  // (of a reduced ring: first the form with hydrogen on the nitrogens of the others, then that of the figures)
  pyrroles("chlorin", [["22", "24"], ["21", "23"]], { holds: ["2", "3"] }),
  pyrroles("bacteriochlorin", [["21", "23"]], { holds: ["7", "8", "17", "18"] }),
  pyrroles("isobacteriochlorin", [["23", "24"], ["21", "23"]], { holds: ["2", "3", "7", "8"] }),
  pyrroles("corrol(e)", [["21", "22", "23"]], { structure: "N1C2CCC1CC3CCC(N3)CC4CCC(N4)CC5CCC2N5", locants: AROUND }),
  pyrroles("phthalocyanin(e)", [["29", "31"]], {
    structure: "N1C2C3CCCCC3C1NC4C5CCCCC5C(N4)NC6C7CCCCC7C(N6)NC8C9CCCCC9C(N8)N2",
    locants: ["29", "28", "28a", ...upTo(1, 4), "4a", ...upTo(5, 7), "7a", ...upTo(8, 11), "11a", "12", "32", "13", "14", "14a", ...upTo(15, 18), "18a", "19", "31", "20", "21", "21a", ...upTo(22, 25), "25a", "26", "30", "27"],
  }),
  read("protoporphyrin ix", "functional", "N1C2=C(C)C(C=C)=C1C=C3C(C)=C(C=C)C(=N3)C=C4C(C)=C(CCC(=O)O)C(N4)=CC5=NC(C(C)=C5CCC(=O)O)=C2", "P-101.2.7"),
  // (Table 2 of the nomenclature of tetrapyrroles, TP-2.1, whose note d keeps the word apart from a porphyrin with deuterium, "deuterioporphyrin")
  read("deuteroporphyrin", "functional", "N1C2=C(C)C=C1C=C3C(C)=CC(=N3)C=C4C(C)=C(CCC(=O)O)C(N4)=CC5=NC(C(C)=C5CCC(=O)O)=C2", "P-101.2.7"),
  read("deuteroporphyrin ix", "functional", "N1C2=C(C)C=C1C=C3C(C)=CC(=N3)C=C4C(C)=C(CCC(=O)O)C(N4)=CC5=NC(C(C)=C5CCC(=O)O)=C2", "P-101.2.7"),
];

export const MACROCYCLES: Row[] = [
  ...CROWNS,
  ...CRYPTANDS,
  ...calixarenes(),
  read("cyclam", "parent", "N1CCNCCCNCCNCCC1", "P-22.2.3", upTo(1, 14)),
  read("cyclen", "parent", "N1CCNCCNCCNCC1", "P-22.2.3", upTo(1, 12)),
  // (4 and 8 are beside 3, 5 and 7 beside 6; 12 and 16 beside 11, 13 and 15 beside 14)
  { ...read("(2.2)paracyclophan(e)", "parent", "C1CC2=CC=C(CCC3=CC=C1C=C3)C=C2", "P-52.2.5.1", ["1", "2", "3", "4", "5", "6", ...upTo(9, 16), "7", "8"]), facing: [["4", "5", "7", "8"], ["12", "13", "15", "16"]] },
  ...TETRAPYRROLES,
];
