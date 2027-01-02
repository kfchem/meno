import type { Row } from "../table";

/**
 * The endings of acids whose oxygens are replaced, and of their esters and acyl groups, made by the rule and not listed: the =O and the OH of "carboxylic",
 * "sulfonic" and "sulfinic" acid and of their selenium and tellurium kin by S, Se, Te, =NH, =N-NH2 and the peroxy groups (P-65.1.3 to P-65.1.5, P-65.3.1.1 to
 * P-65.3.1.4; the affixes of table 4.2 and the endings of table 4.3). The affixes stand in the order of the alphabet whatever "di" is before them. Where a
 * hydrogen, or an ester's group, can be on more than one element, letters before "acid" say which, and a name without them is given each way. Read and not written.
 */
type At = "O" | "S" | "Se" | "Te";
const CHALCOGENS: readonly At[] = ["S", "O", "Se", "Te"];
const AFFIX: Readonly<Record<string, string>> = { S: "thio", Se: "seleno", Te: "telluro", N: "imido", NN: "hydrazono", OO: "peroxo", OS: "(thioperoxo)", SO: "(thioperoxo)", OSe: "(selenoperoxo)", SeO: "(selenoperoxo)", SS: "(dithioperoxo)",
  F: "fluorido", Cl: "chlorido", Br: "bromido", I: "iodido", N3: "azido", CN: "cyanido", NCO: "isocyanatido", NCS: "isothiocyanatido", NCSe: "isoselenocyanatido" };
const DOUBLE: Readonly<Record<string, string>> = { O: "O", S: "S", Se: "[Se]", Te: "[Te]", N: "N", NN: "NN" };
const SINGLE: Readonly<Record<string, string>> = { F: "F", Cl: "Cl", Br: "Br", I: "I", N3: "N=[N+]=[N-]", CN: "C#N", NCO: "N=C=O", NCS: "N=C=S", NCSe: "N=C=[Se]", NH2: "N", O: "O", S: "S", Se: "[SeH]", Te: "[TeH]", OO: "OO", OS: "OS", SO: "SO", OSe: "O[SeH]", SeO: "[Se]O", SS: "SS" };
const PEROXY = ["OO", "OS", "SO", "OSe", "SeO", "SS"];
const bare = (affix: string) => affix.replace(/^\((?:di)?|\)$/g, "");

/** The affixes of what replaces oxygen, joined: an "o" falls before "i", "hydrazonimidothio". */
function affixes(by: readonly string[]): string {
  const count = new Map<string, number>();
  for (const x of by) if (AFFIX[x]) count.set(AFFIX[x], (count.get(AFFIX[x]) ?? 0) + 1);
  return [...count].sort(([p], [q]) => (bare(p) < bare(q) ? -1 : 1)).map(([w, n]) => ["", "di", "tri"][n - 1] + w).join("").replace(/o(?=i)/g, "");
}
/** ... and before what closes the word: "thioic" and "peroxoic" keep their "o", "imidic", "hydrazonic" and "chloridic" do not. */
export const closed = (made: string, end: string): string => (/(?:id|hydrazon)o$/.test(made) ? made.slice(0, -1) : made.endsWith(")") ? made.slice(0, -1) : made) + end + (made.endsWith(")") ? ")" : "");

/** An acid group: what is before the affixes, its structure, and the double bonds it has. `plain`: what the acid itself is. */
type Group = { stem: string; on: string; doubles: 1 | 2; at?: "end"; rule: string };
const GROUPS: readonly Group[] = [
  { stem: "", on: "*", doubles: 1, at: "end", rule: "P-65.1.5.1" },
  { stem: "carbo", on: "*C", doubles: 1, rule: "P-65.1.5.1" },
  ...([["sulf", "S"], ["selen", "[Se]"], ["tellur", "[Te]"]] as const).flatMap(([w, el]): Group[] => [
    { stem: `${w}ono`, on: `*${el}`, doubles: 2, rule: "P-65.3.1.3" },
    { stem: `${w}ino`, on: `*${el}`, doubles: 1, rule: "P-65.3.1.3" },
  ]),
];

/** What the doubles can be. */
const ways = (n: 1 | 2): string[][] => {
  const all = Object.keys(DOUBLE);
  return n === 1 ? all.map((x) => [x]) : all.flatMap((x, i) => all.slice(i).map((y) => [x, y]));
};
/** Tellurium beside sulfur or selenium, which no one has: left out. */
const mixed = (by: readonly string[]) => by.some((x) => x.includes("Te")) && by.some((x) => x.includes("S"));
const joinedTo = (stem: string, made: string) => (stem === "carbo" && made.startsWith("imid") ? `carbox${made}` : made.startsWith("i") ? stem.replace(/o$/, "") + made : stem + made);
const drawn = (g: Group, doubles: readonly string[], single: string) => `${g.on}${doubles.map((x) => `(=${DOUBLE[x]})`).join("")}${single}`;

/** The endings of one acid group, without those the table has already. */
function endingsOf(g: Group): Row[] {
  const made = new Map<string, { letters: string; structure: string; sure: boolean }[]>();
  for (const doubles of ways(g.doubles)) for (const y of [...CHALCOGENS, ...PEROXY]) {
    const by = [...doubles, y];
    if (by.every((x) => x === "O") || mixed(by)) continue;
    const word = affixes(by), forms = made.get(word) ?? [];
    forms.push({ letters: y, structure: drawn(g, doubles, SINGLE[y]), sure: y === "OO" });
    made.set(word, forms);
  }
  const suffix = (word: string, structure: string, more: Partial<Row> = {}): Row => ({
    word, kind: "suffix", structure, rule: g.rule, status: "read", source: "calculated", ...(g.at ? { at: g.at } : {}), ...(g.at && /^(?:thio|seleno|telluro)/.test(word) ? { apart: true as const } : {}), ...(g.at && /^di/.test(word) ? { apart: true as const, enclosed: true as const } : {}), ...more,
  });
  return [...made].flatMap(([affix, all]) => {
    const forms = [...all].sort((p, q) => rank(p.letters) - rank(q.letters));
    const [first, ...rest] = forms, swapped = rest.length ? { swapped: rest.map(({ structure }) => ({ structure })) } : {};
    const start = joinedTo(g.stem, affix), ic = closed(start, "ic"), ate = closed(start, "ate");
    return [
      suffix(`${ic} acid`, first.structure, swapped),
      ...(forms.length > 1 || first.sure ? forms.map((f) => suffix(`${ic} ${f.letters.toLowerCase()}-acid`, f.structure)) : []),
      suffix(ate, first.structure, { kind: "ester", rule: "P-65.6.3.3.7.1", ...swapped }),
      // (the whole ending in the brackets, "benzene(carbothioperoxoate)")
      ...(g.stem === "carbo" && ate.endsWith(")") ? [suffix(ate.replace(/[()]/g, ""), first.structure, { kind: "ester", rule: "P-65.6.3.3.7.1", enclosed: true, ...swapped })] : []),
    ];
  });
}
/** The hydrogen is on sulfur first, then on selenium or tellurium, where the name leaves it open, as in the names the table has for one sulfur. */
const rank = (letters: string) => ["S", "Se", "Te", "O"].indexOf(letters);

/** What is written in place of an acid's O. */
const WRITTEN: ReadonlySet<string> = new Set(["S", "Se"]);

/** The acyl groups: what is left of each without its OH (P-65.1.7.2.2, P-65.1.7.4.1, P-65.3.2.2.2). */
function acylOf(g: Group): Row[] {
  return ways(g.doubles).filter((by) => by.some((x) => x !== "O") && !mixed(by)).map((by): Row => ({
    word: closed(joinedTo(g.stem, affixes(by)), "yl").replace(/(id|hydrazon)yl$/, "$1oyl"), kind: "acyl", structure: drawn(g, by, "").replace(/^\*\[(\w+)\]/, "*[$1H]"), rule: g.at || g.stem === "carbo" ? "P-65.1.7.2.2" : "P-65.3.2.2.2",
    // (written of carbon with S or Se for its one O: "ethanethioyl", "benzenecarbothioyl")
    status: (g.at || g.stem === "carbo") && by.length === 1 && WRITTEN.has(by[0]) ? "preferred" : "read", source: "calculated", ...(g.at ? { at: g.at } : {}),
  }));
}

/**
 * The same groups of carbonic, sulfuric and sulfurous acid, which are on two others: "(ethylsulfanyl)carbonothioyl" (P-65.2.1.5, P-65.3.2.3). Of two groups on
 * one with =NH the letters say which is on its nitrogen: "C,N-dihydroxycarbonimidoyl" (P-65.1.3.3.2).
 */
const CARBONO = { stem: "carbono", on: "*C", doubles: 1, rule: "P-65.2.1.5" } as const;
const BETWEEN: Row[] = [CARBONO, ...GROUPS.filter((g) => !g.at && g.stem !== "carbo")].flatMap((g) =>
  acylOf(g).map((r): Row => {
    const atoms = [...r.structure!.matchAll(/\[?([A-Z][a-z]?)H?\]?/g)].map((m) => m[1]);
    // (the one that is written, where the group is on a parent: "hydroxycarbonothioyl", P-65.1.5.1, "(methylsulfanyl)carbonothioyl", P-65.6.3.3.7.1)
    const written = /^\*C\(=(?:S|\[Se\])\)$/.test(r.structure!) ? { status: "preferred" as const } : {};
    return { ...r, ...written, kind: "prefix", rule: g.stem === "carbono" ? g.rule : "P-65.3.2.3", needs: "a group", also: { [atoms[0]]: "*" }, locants: ["*", ...atoms.slice(1).map(() => "")] };
  }));

/** The acids as groups where the name leaves open on which atom the hydrogen is: "thiocarboxy", "trithiosulfo" (P-65.1.5.1, P-65.2.1.6, P-65.3.2.1). */
const UNPLACED: Row[] = ([["carboxy", "carbo"], ["sulfo", "sulfono"], ["sulfino", "sulfino"], ["selenono", "selenono"], ["selenino", "selenino"]] as const).flatMap(([word, stem]) => {
  const g = GROUPS.find((x) => x.stem === stem)!, made = new Map<string, { y: string; structure: string }[]>();
  for (const doubles of ways(g.doubles)) for (const y of CHALCOGENS) {
    const by = [...doubles, y];
    if (by.some((x) => x.startsWith("N")) || mixed(by)) continue;
    made.set(affixes(by), [...(made.get(affixes(by)) ?? []), { y, structure: drawn(g, doubles, SINGLE[y]) }]);
  }
  return [...made].map(([affix, all]): Row => {
    const [first, ...rest] = [...all].sort((p, q) => rank(p.y) - rank(q.y));
    return { word: affix + word, kind: "prefix", structure: first.structure, rule: word === "carboxy" ? "P-65.2.1.6" : "P-65.3.2.1", ...(/^\*C\(=(?:S\)S|\[Se\]\)\[SeH\])$/.test(first.structure) ? { status: "preferred", enclosed: true } as const : { status: "read" } as const), source: "calculated", apart: true, ...(rest.length ? { swapped: rest.map(({ structure }) => ({ structure })) } : {}) };
  });
});

/**
 * Carbonic and carbamic acid with their oxygens replaced, one OH by a halogen or a group like one too, as acids, esters and groups (P-65.2.1.2 to P-65.2.1.5):
 * "carbonimidothioic acid", "carbonochloridimidate", "carbonocyanidothioyl". The letters are those of `GROUPS`; of two hydrogens each has its own, but beside a
 * peroxy group they are that group's alone.
 */
const HELD = ["F", "Cl", "Br", "I", "N3", "CN", "NCO", "NCS", "NCSe", "NH2"];
const OF_CARBONIC: Row[] = (() => {
  type Form = { letters: string; structure: string; locants: string[]; rank: number };
  const made = new Map<string, Form[]>(), groups: Row[] = [], ends = [...CHALCOGENS, "OO", "OS", "SO"];
  const atoms = (w: string) => (w.match(/\[[^\]]*\]|[A-Z][a-z]?/g) ?? []).length, blank = (w: string) => Array<string>(atoms(w)).fill("");
  for (const x of Object.keys(DOUBLE)) for (const z of [...ends, ...HELD]) {
    const amide = z === "NH2", held = HELD.includes(z), stem = amide ? "carbamo" : "carbono";
    // (the place of what is taken is on the last atom of each, that of the acid's hydrogen: for two oxygens "O"; of an amide's two nitrogens the double bond's is N')
    const double = x === "N" ? [amide ? "N'" : "N"] : blank(DOUBLE[x]), placed = (w: string) => [...blank(SINGLE[w]).slice(1), w === "OO" ? "O" : w], other = amide ? ["N"] : held ? blank(SINGLE[z]) : placed(z);
    if (held && !mixed([x, z])) groups.push({ word: closed(joinedTo(stem, affixes([x, z])), "yl").replace(/(id|hydrazon)yl$/, "$1oyl"), kind: "prefix", structure: `*C(=${DOUBLE[x]})${SINGLE[z]}`, rule: "P-65.2.1.5", status: ((/^(?:F|Cl|Br|I)$/.test(z) ? x === "O" || WRITTEN.has(x) : z === "NH2" && WRITTEN.has(x)) ? "preferred" : "read") as Row["status"], source: "calculated", locants: ["", ...double, ...other] });
    for (const y of ends) {
      const by = [z, x, y], peroxy = by.filter((w) => PEROXY.includes(w));
      if (mixed(by) || (!held && ends.indexOf(z) > ends.indexOf(y)) || !affixes(by)) continue;
      const letters = held ? y : peroxy.length ? peroxy.join(",") : [z, y].sort().join(","), word = joinedTo(stem, affixes(by));
      made.set(word, [...(made.get(word) ?? []), { letters, structure: `C(=${DOUBLE[x]})(${SINGLE[z]})${SINGLE[y]}`, locants: ["", ...double, ...other, ...placed(y)], rank: (held ? 0 : rank(z)) + rank(y) }]);
    }
  }
  const row = (word: string, structure: string, more: Partial<Row>): Row => ({ word, kind: "functional", structure, rule: "P-65.2.1.2", status: "read", source: "calculated", ...more });
  // (in an acid only its nitrogens have a place)
  const nitrogens = (l: string[]) => l.map((x) => (x.startsWith("N") ? x : ""));
  return [...groups, ...[...made].flatMap(([word, all]) => {
    const [first, ...rest] = [...all].sort((p, q) => p.rank - q.rank), ic = closed(word, "ic"), ate = closed(word, "ate");
    const swapped = (own: (l: string[]) => string[]) => (rest.length ? { swapped: rest.map((f) => ({ structure: f.structure, locants: own(f.locants) })) } : {});
    return [
      row(`${ic} acid`, first.structure, { locants: nitrogens(first.locants), ...swapped(nitrogens) }),
      // (beside a peroxy group its letters leave open what the other oxygens are, and each is given)
      ...[...new Set(all.map((f) => f.letters))].map((l) => {
        const [one, ...more] = all.filter((f) => f.letters === l);
        return row(`${ic} ${l.toLowerCase()}-acid`, one.structure, { locants: nitrogens(one.locants), ...(more.length ? { swapped: more.map((f) => ({ structure: f.structure, locants: nitrogens(f.locants) })) } : {}) });
      }),
      row(ate.endsWith(")") ? ate : `${ate.slice(0, -1)}(e)`, first.structure, { locants: first.locants, ester: true, rule: "P-65.6.3.3.7.2.1", ...swapped((l) => l) }),
    ];
  })];
})();

/** Cyanic acid's groups and peroxy acids, named by prefixes (P-65.2.2), and the carbonic acids of three and four carbons (P-65.2.3). */
const OTHERS: Row[] = ([
  ["cyanato", "*OC#N"], ["thiocyanato", "*SC#N"], ["selenocyanato", "*[Se]C#N"], ["tellurocyanato", "*[Te]C#N"],
  ["peroxycyanic acid", "N#COO"], ["dithioperoxycyanic acid", "N#CSS"], ["tricarbonic acid", "OC(=O)OC(=O)OC(=O)O"], ["tetracarbonic acid", "OC(=O)OC(=O)OC(=O)OC(=O)O"],
] as const).map(([word, structure]): Row => ({ word, kind: structure.startsWith("*") ? "prefix" : "functional", structure, rule: word.endsWith("carbonic acid") ? "P-65.2.3" : "P-65.2.2", status: "read", source: "read" }));

const ALL: readonly Row[] = [...GROUPS.flatMap((g) => [...endingsOf(g), ...acylOf(g)]), ...BETWEEN, ...UNPLACED, ...OF_CARBONIC, ...OTHERS];
/** Those whose word is not among `known`, of the same kind. */
export const replacedAcids = (known: readonly Row[]): Row[] => {
  const has = new Set(known.map((r) => `${r.kind} ${r.word}`));
  return ALL.filter((r) => !has.has(`${r.kind} ${r.word}`));
};
