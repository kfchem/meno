import type { Found, Row } from "../table";

/**
 * Acids of phosphorus, arsenic, antimony, boron, nitrogen and sulfur with other groups for their =O and -OH, said by infixes (P-67.1.2.3.5,
 * P-67.1.2.4.1): "phosphonochloridothioic acid". There are too many of them for a list, so each is made from its word where a name has it, with its
 * esters' ending (P-67.1.3.2), its halides and pseudohalides (P-67.1.2.5.1), amides and hydrazides (P-67.1.2.6.1). What the table has of its own stands.
 */
type Part = { smiles: string; at: readonly string[] };
const part = (smiles: string, ...at: string[]): Part => ({ smiles, at });
/** By infix, without its last "o": what stands for an -OH ... (a letter "n" is the next of N, N', N'') */
const FOR_OH: Readonly<Record<string, Part>> = {
  amid: part("N", "n"), azid: part("N=[N+]=[N-]", "", "", ""), bromid: part("Br", ""), chlorid: part("Cl", ""), cyanatid: part("OC#N", "", "", ""), cyanid: part("C#N", "", ""),
  fluorid: part("F", ""), hydrazid: part("NN", "", ""), iodid: part("I", ""), isocyanatid: part("N=C=O", "", "", ""), isocyanid: part("[N+]#[C-]", "", ""), isothiocyanatid: part("N=C=S", "", "", ""),
};
/** ... and for an =O; sulfur, selenium and tellurium stand for either. */
const FOR_O: Readonly<Record<string, Part>> = { imid: part("N", "n"), hydrazon: part("NN", "", "") };
const CHALCOGENS: Readonly<Record<string, string>> = { thi: "S", selen: "Se", tellur: "Te" };
/** The classes named after the acid. A cyanate is no halide of it but an anhydride (P-67.1.2.4.1.3). */
const CLASSES: Readonly<Record<string, string>> = { amide: "amid", hydrazide: "hydrazid", azide: "azid", bromide: "bromid", chloride: "chlorid", cyanide: "cyanid", fluoride: "fluorid", iodide: "iodid", isocyanate: "isocyanatid", isocyanide: "isocyanid", isothiocyanate: "isothiocyanatid" };
const COUNT: Readonly<Record<string, number>> = { di: 2, tri: 3 };
const ELEMENTS: Readonly<Record<string, string>> = { phosph: "P", ars: "As", stib: "Sb", bor: "B", az: "N", sulfur: "S" };

const oneOf = (words: Readonly<Record<string, unknown>>) => Object.keys(words).sort((a, b) => b.length - a.length).join("|");
const INFIX = `(?:di|tri)?(?:${oneOf({ ...FOR_OH, ...FOR_O, ...CHALCOGENS })})`;
const CLASS = `(?:di|tri)?(?:${oneOf(CLASSES)})`;
const ACID = new RegExp(`(?:(phosph|ars|stib)(or|on|in)|(bor)(on|in|)|(az)(on|in)|(sulfur)())((?:o?${INFIX})*)(o?)(?:(ic|ous) (?:((?:(?:o|s|se|te)(?:,(?:o|s|se|te))*-)?)acid|(${CLASS}(?: ${CLASS})*))(?![a-z])|(ate|ite)(?![a-z])|(yl))`, "y");
const ACYL = new RegExp(`(phosphor|sulfur)yl (${CLASS}(?: ${CLASS})*)(?![a-z])`, "y");

/** The groups a run of words says, each as often as it is said; null where a word is not between its vowels as the rule has it. */
function said(text: string, word: RegExp): string[] {
  return [...text.matchAll(word)].flatMap(([, n, w]) => Array<string>(COUNT[n] ?? 1).fill(w));
}
const infixes = (text: string) => said(text, new RegExp(`o?(di|tri)?(${oneOf({ ...FOR_OH, ...FOR_O, ...CHALCOGENS })})`, "g"));
const classes = (text: string) => said(text, new RegExp(`(di|tri)?(${oneOf(CLASSES)})`, "g")).map((c) => CLASSES[c]);

type Acid = { el: string; hydrogens: number; doubles: number; singles: number };
/** How the acid's atom is bonded: its own hydrogens, its =O and its -OH. */
function acidOf(stem: string, kind: string, ous: boolean): Acid | null {
  const el = ELEMENTS[stem];
  if (stem === "sulfur") return { el, hydrogens: 0, doubles: ous ? 1 : 2, singles: 2 };
  const hydrogens = kind === "on" ? 1 : kind === "in" ? 2 : 0;
  // (boron has the "-ic" acids only, and azinous acid is hydroxylamine)
  if ((stem === "bor" && ous) || (stem === "az" && ous && kind === "in")) return null;
  return { el, hydrogens, doubles: ous || stem === "bor" ? 0 : 1, singles: 3 - hydrogens };
}

/** The structures such an acid can be: where S stands for one O of several, on which of them the word does not say. `letters`: the elements of its -OH, as the name has them. */
function formsOfAcid(acid: Acid, inside: readonly string[], ends: readonly string[], letters: readonly string[] | null, role: "acid" | "ester" | "class"): { structure: string; locants: string[] }[] {
  const single = inside.filter((w) => FOR_OH[w]), double = inside.filter((w) => FOR_O[w]), other = inside.flatMap((w) => CHALCOGENS[w] ?? []);
  const [free, oxo] = [acid.singles - single.length - ends.length, acid.doubles - double.length];
  if (free < 0 || oxo < 0 || other.length > free + oxo || (role === "class" ? free > 0 : free < 1)) return [];
  // (the nitrogen of azonic acid is [N+]-[O-], with nothing for that O; a letter N is its own there)
  if (acid.el === "N" && (double.length || inside.includes("amid") || ends.includes("amid") || (role === "class" && other.length))) return [];
  const forms = new Map<string, { structure: string; locants: string[] }>();
  const most = Math.min(oxo, other.length);
  for (let onDouble = most; onDouble >= 0; onDouble--)
    for (const picked of picks(other, onDouble)) {
      const rest = [...other];
      picked.forEach((x) => rest.splice(rest.indexOf(x), 1));
      if (rest.length > free || (acid.el === "N" && picked.length)) continue;
      const held = [...rest, ...Array<string>(free - rest.length).fill("O")].sort();
      // ("S-acid" beside an -OH as well: the letter is that of the one of them that is not O)
      if (letters && ![held, held.filter((x) => x !== "O")].some((h) => h.join() === [...letters].sort().join())) continue;
      let n = 0;
      const placed = ({ at }: Part) => at.map((l) => (l === "n" ? `N${"'".repeat(n++)}` : l));
      let hydrazides = 0;
      const atom = (x: string) => (x === "O" || x === "S" ? x : `[${x}H]`);
      const groups: [string, string[]][] = [
        ...[...picked, ...Array<string>(oxo - picked.length).fill("O")].map((x): [string, string[]] => [acid.el === "N" ? "[O-]" : x === "O" || x === "S" ? `=${x}` : `=[${x}]`, [""]]),
        ...held.map((x): [string, string[]] => [atom(x), [role === "ester" && other.length ? x : ""]]),
        ...[...single.map((w) => FOR_OH[w]), ...ends.filter((w) => w !== "hydrazid").map((w) => FOR_OH[w])].map((p): [string, string[]] => [p.smiles, placed(p)]),
        // (the nitrogens of a class hydrazide are 1 and 2, and primed: P-67.1.2.6.1)
        ...ends.filter((w) => w === "hydrazid").map((): [string, string[]] => { const p = "'".repeat(hydrazides++); return ["NN", [`1${p}`, `2${p}`]]; }),
        ...double.map((w): [string, string[]] => [`=${FOR_O[w].smiles}`, placed(FOR_O[w])]),
      ];
      const charged = acid.el === "N" && acid.doubles > 0;
      const centre = `[${acid.el}${acid.hydrogens ? `H${acid.hydrogens}` : ""}${charged ? "+" : ""}]`;
      const structure = centre + groups.map(([s], i) => (i < groups.length - 1 ? `(${s})` : s)).join("");
      forms.set(structure, { structure, locants: [acid.hydrogens ? acid.el : "", ...groups.flatMap(([, l]) => l)] });
    }
  return [...forms.values()];
}
function picks(of: readonly string[], n: number): string[][] {
  if (!n) return [[]];
  return of.flatMap((x, i) => (of.indexOf(x) === i ? picks(of.slice(i + 1), n - 1).map((p) => [x, ...p]) : []));
}

const KNOWN = new Map<string, Row[]>();
function rowsOf(word: string, m: RegExpExecArray | null, acyl: RegExpExecArray | null): Row[] {
  const make = (forms: { structure: string; locants: string[] }[], rule: string, more: Partial<Row> = {}): Row[] => {
    const [first, ...swapped] = forms;
    return first ? [{ word, kind: "functional", ...first, rule, status: "read", source: "calculated", ...more, ...(swapped.length ? { swapped } : {}) } as Row, ...swapped.map((s) => ({ word, kind: "functional", ...s, rule, status: "read", source: "calculated", ...more }) as Row)] : [];
  };
  if (acyl) return make(formsOfAcid(acyl[1] === "sulfur" ? acidOf("sulfur", "", false)! : acidOf("phosph", "or", false)!, [], classes(acyl[2]).filter((c) => c !== "amid" && c !== "hydrazid"), null, "class"), "P-67.1.2.5.1");
  const [stem, kind] = [m![1] ?? m![3] ?? m![5] ?? m![7], m![2] ?? m![4] ?? m![6] ?? ""];
  const [run, o, ending, letters, named, ester, yl] = m!.slice(9);
  const inside = infixes(run ?? "");
  // ("thiocyanato" is a group of its own, and stands in brackets where it is meant: P-67.1.2.4.1)
  if (/thiocyan/.test((run ?? "").replace(/isothiocyan/g, ""))) return [];
  // ("-thioic" keeps its "o", and "-amidic" and "-thious" have none)
  if (!yl && !!o !== (ending !== "ous" && inside.length > 0 && inside[inside.length - 1] in CHALCOGENS)) return [];
  const acid = acidOf(stem, kind, ending === "ous" || ester === "ite");
  if (!acid) return [];
  // (a group by its one place left, every other -OH replaced: "phosphorodichloridoyl", P-67.1.4.1.1.4; with no infix it has a word of its own)
  if (yl) {
    const [first] = inside.some((w) => FOR_OH[w]) && !inside.includes("amid") && !inside.includes("hydrazid") && acid.el !== "N" ? formsOfAcid({ ...acid, singles: acid.singles - 1 }, inside, [], null, "class") : [];
    return first ? [{ word, kind: "prefix", structure: `*${first.structure}`, locants: first.locants, rule: "P-67.1.4.1.1.4", status: "read", source: "calculated" }] : [];
  }
  if (named) {
    const ends = classes(named);
    // (one that has an amide's group by an infix beside an amide's word is said otherwise; boron's are boranes)
    if (stem === "bor" || ((ends.includes("amid") || ends.includes("hydrazid")) && (inside.some((w) => FOR_OH[w]) || new Set(ends).size > 1))) return [];
    return make(formsOfAcid(acid, inside, ends, null, "class"), ends.some((w) => w === "amid" || w === "hydrazid") ? "P-67.1.2.6.1" : "P-67.1.2.5.1");
  }
  // (phosphate, phosphite, sulfate and sulfite have words of their own)
  if (ester && !inside.length && (stem === "sulfur" || (stem === "phosph" && kind === "or"))) return [];
  if (ester) return make(formsOfAcid(acid, inside, [], null, "ester"), "P-67.1.3.2", { ester: true });
  const on = letters ? letters.slice(0, -1).split(",").map((l) => l[0].toUpperCase() + l.slice(1)) : null;
  return make(formsOfAcid(acid, inside, [], on, "acid"), "P-67.1.2.4.1");
}

/** An ester of silicic acid (P-67.1.3.2), after its groups only: a salt's "silicate" is in use for the metasilicate too, and is left alone. */
const SILICATE: Row = { word: "silicate", kind: "functional", structure: "O[Si](O)(O)O", rule: "P-67.1.3.2", status: "read", source: "calculated", ester: true };

/** The acids, esters' endings, halides and amides of this kind that stand in `text` at `at`. */
export function atomAcidAt(text: string, at: number): Found[] {
  if (text.startsWith("silicate", at) && text.slice(0, at).endsWith("yl ")) return [{ row: SILICATE, end: at + SILICATE.word.length, elided: false }];
  ACID.lastIndex = ACYL.lastIndex = at;
  const acyl = ACYL.exec(text), m = acyl ? null : ACID.exec(text);
  const word = (m ?? acyl)?.[0];
  if (!word) return [];
  let rows = KNOWN.get(word);
  if (!rows) KNOWN.set(word, (rows = rowsOf(word, m, acyl)));
  return rows.map((row) => ({ row, end: at + word.length, elided: false }));
}
