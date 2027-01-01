/**
 * Words of the older rules and of everyday use that other names are made with ("4-methylumbelliferyl acetate", "n-amyl alcohol", "triphenylcarbinol"):
 * read, and never written.
 */
import type { Row } from "../table";
import { none, old } from "./everyday";
import type { Understood } from "./understood";

const places = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));

/** Pteroic acid and what has hydrogens on its ring of pteridine: what says them, the ring from carbon 6 on, and its places ("-" has none). */
const PTEROIC = ([
  [[""], "C1=CN=C2N=C(N)NC(=O)C2=N1", "6 7 8 8a 1 2 - 3 4 - 4a 5"],
  [["dihydro", "7,8-dihydro"], "C1=NC2=C(NC1)N=C(N)NC2=O", "6 5 4a 8a 8 7 1 2 - 3 4 -"],
  [["tetrahydro", "5,6,7,8-tetrahydro"], "C1CNC2=C(N1)C(=O)NC(N)=N2", "6 7 8 8a 4a 5 4 - 3 2 - 1"],
] as const).flatMap(([said, ring, locants]) => said.map((hydrogens) => [hydrogens, ring, locants] as const));

export const OLDER_WORDS: Row[] = [
  // (umbelliferone is 7-hydroxycoumarin, and the group is held by 7: P-65.6.3.5.1 for the lactone)
  old("umbelliferyl", "prefix", "*C1=CC2=C(C=C1)C=CC(=O)O2", "P-65.6.3.5.1", ["7", "8", "8a", "4a", "5", "6", "4", "3", "2", "", "1"]),
  // (the groups of the amyl alcohols; "amyl" by itself is the one without a branch)
  old("amyl", "prefix", "*CCCCC", "P-29.6.3", places(1, 5)),
  old("isoamyl", "prefix", "*CCC(C)C", "P-29.6.3", undefined, none),
  old("sec-amyl", "prefix", "*C(C)CCC", "P-29.6.3", undefined, none),
  old("tert-amyl", "prefix", "*C(C)(C)CC", "P-29.6.3", undefined, none),
  // (numbered as 1,2-dihydrocyclobutabenzene)
  old("benzocyclobuten(e)", "parent", "C1CC2=CC=CC=C12", "P-31.2.3.3.1", ["1", "2", "2a", "3", "4", "5", "6", "6a"]),
  // (numbered from one end to the other)
  old("biguanid(e)", "functional", "NC(=N)NC(=N)N", "P-66.4.1.2.1", ["1", "", "", "3", "", "", "5"], { also: { N: "1", N1: "1", N5: "5", "N'": "5" } }),
  old("ureido", "prefix", "*NC(=O)N", "P-66.1.6.1.1.3", ["1", "", "", "3"], { also: { N: "1", "N'": "3" } }),
  ...PTEROIC.flatMap(([hydrogens, ring, locants]): Row[] => {
    const places = ["", "", "1'", "2'", "3'", "4'", "5'", "6'", "10", "9", ...locants.split(" ").map((l) => l.replace("-", ""))];
    const on = `C(=O)C1=CC=C(C=C1)NC${ring}`;
    return [
      old(`${hydrogens}pteroic acid`, "functional", `O${on}`, "P-65.1.1.1", ["", ...places]),
      old(`${hydrogens}pteroyl`, "prefix", `*${on}`, "P-65.1.7.4.1", places),
    ];
  }),
];

/** A group by one word, without a place. */
const GROUP = "(?:n-|iso|cyclo)?(?:meth|eth|prop|but|pent|am|hex|hept|oct|non|dec|undec|dodec|tridec|tetradec|pentadec|hexadec|heptadec|octadec|vin|all|phen|benz|benzo|acet)yl";
/** What is before "carbinol" is on its one carbon, each group a word of its own or all in one; "diphenylene" is one group held twice, and no such name. */
const CARBINOLS: Understood[] = ([
  // (two groups alike and a third: each on the one carbon, as in "dimethylvinylcarbinol")
  ["(di(?:methyl|ethyl|propyl|butyl|phenyl))([a-z]+yl) ?", "$1($2)methanol"],
  [`(${GROUP})-?(${GROUP}) ?`, "($1)($2)methanol"],
  [`(${GROUP})-?(${GROUP})-?(${GROUP}) ?`, "($1)($2)($3)methanol"],
  ["((?:di|tri)\\S*yl) ", "$1methanol"],
  ["((?:di|tri)\\S*yl) (\\S*yl) ", "$1($2)methanol"],
  ["(\\S*yl) ", "($1)methanol"],
  ["(\\S*yl) (\\S*yl) ", "($1)($2)methanol"],
  ["(\\S*yl) (\\S*yl) (\\S*yl) ", "($1)($2)($3)methanol"],
  ["((?:\\S*[a-z)\\]-])?)", "$1methanol"],
] as const).map(([before, as]) => ({ at: new RegExp(`^${before}carbinol(?=$| [a-z]+ate$)`, "i"), as: [as] }));

/** Older ways to say a word, each as the name it stands for. */
export const OLDER_WAYS: readonly Understood[] = [
  // (its one place in use, that of the methyl of ethyl acetoacetate it is made from)
  { at: /(^|[\s([])(?:beta-|\u03b2-)?methylumbellifer(?=yl|one)/i, as: ["$14-methylumbellifer"] },
  // (the alcohol yeast makes from benzaldehyde has both groups on the one carbon)
  { at: /phenyl-?acetyl ?carbinol/i, as: ["phenyl(acetyl)methanol"] },
  ...CARBINOLS,
  // (without a branch; the capital is a place on nitrogen)
  { at: /(^|[\s([-])n-(?=amyl)/, as: ["$1"] },
  { at: /benzocyclobutenone/i, as: ["benzocyclobuten-1-one"] },
  // (these imides' groups are held by nitrogen, and say so once more; "hydroxy" is the oxygen the acid's ester already has)
  { at: /(^|[\s([-])N-(?:hydroxy)?(?=(?:succinimid|maleimid|phthalimid)yl )/i, as: ["$1"] },
  // (without a place on the nitrogen of an end, and two small groups on the same one, as in the medicines named so)
  { at: /^di(meth|eth)ylbiguanide/i, as: ["1,1-di$1ylbiguanide"] },
  { at: /^(\([^()]+\))biguanide/i, as: ["1-$1biguanide"] },
  { at: /^((?!di|tri)(?:[omp]-)?[a-z]+yl)biguanide/i, as: ["1-($1)biguanide"] },
  // (folic acid is pteroyl-L-glutamic acid, and its hydrogens and groups are those of pteroyl)
  { at: /^(?:(\S+?)-?)?pteroyl-?(?:L-)?(?:mono)?glutam(ic acid|ate)$/i, as: ["N-($1pteroyl)-L-glutam$2"] },
  { at: /^folate$/i, as: ["N-(pteroyl)-L-glutamate"] },
  { at: /^(\S*(?:di|tetra)hydro)fol(ic acid|ate)$/i, as: ["N-($1pteroyl)-L-glutam$2"] },
];
