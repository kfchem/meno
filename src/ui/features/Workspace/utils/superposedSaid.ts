/**
 * What a superposition's chip says (docs/WORKSPACE.md, *Superposition*; components/SuperposedChip3D): shut, the RMSD and over how many
 * atoms it is; opened, each structure by its colour and name, what it was laid by, and what a reader of the number has to know of it -
 * how much of a chain was left out, what the two hold otherwise - centres, double bonds, axes, metals -, what was not compared, and whether
 * another way could be better (`LINES`). And what is said where structures could not be laid (`WHY_NOT`). One thing a line, each true by
 * itself, so that any of them can stand together; what holds of the shapes the two were laid in, and not of every frame, is said as past.
 * Never R or S, E or Z: those are shown where they are asked for.
 */
import type { CardGroups } from "../components/PointedCard3D";
import type { ChipFacts } from "./chipSaid";
import { SAID_NAMED_MOST } from "./stereoSaid";
import { laidSays, type LaidSays } from "./superposition3d";
import { APART, type NoSuperposition } from "../../../../lib/chem/superpose";
import type { Molecule3D } from "../store/types";

/** An RMSD as it is written: two decimals, in ångströms. */
const distance = (a: number) => a.toFixed(2);
const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What a fit is over, counted: atoms, or a chain's alpha carbons or phosphorus. */
function overWords(s: LaidSays, n = s.n): string {
  if (!s.chains || s.chains.over === "chosen") return counted(n, "atom");
  return `${n} ${s.chains.kind === "protein" ? "Cα" : "P"}`;
}

/** A structure's name in its superposition: its title; without one, its number in it. */
export const structureName = (m: Pick<Molecule3D, "title" | "superposed">): string => m.title || `Structure ${m.superposed?.n ?? 1}`;

/** The atoms or bonds that are the other way round, named, counted past `SAID_NAMED_MOST`. */
const named = (names: readonly string[], one: string, more = `${one}s`) => (names.length > SAID_NAMED_MOST ? `${names.length} ${more}` : names.join(", "));

const BASIS: Record<LaidSays["basis"], string> = {
  same: "The same atoms and bonds",
  skeleton: "The same skeleton, hydrogens in other places",
  shared: "The part they share",
  picked: "The atoms chosen",
  sequence: "By sequence",
};

/** Why chains laid by their sequences are not shown to be related by them. */
const DOUBTED: Record<NonNullable<NonNullable<LaidSays["chains"]>["doubt"]>, string> = {
  repeats: "Alike only where they repeat, not shown to be related",
  ends: "Alike only at their ends, not shown to be related",
  short: "Too short to show whether they are related",
};

type Chains = NonNullable<LaidSays["chains"]>;
const several = (chains: Chains) => chains.ids[0].includes(", ");
const NOT_ALL = "Not all of them shown to be related";
/** That chains are alike in their fold alone: of several on several, which of them are, each by its name on its partner's - unless all are. */
function foldWords({ ids, foldOf, doubt }: Chains): string | false {
  const alike = "Alike in fold, not shown to be related";
  const [mine, theirs] = ids.map((x) => x.split(", ").map((id) => id || "?"));
  if (mine.length < 2 || foldOf?.length === mine.length) return alike;
  // (one saved before this was held: that one at least is so - said once, where another line says it)
  if (!foldOf) return !doubt && NOT_ALL;
  return `${alike}: ${foldOf.length > FOLDS_NAMED_MOST ? `${foldOf.length} of the ${mine.length} pairs` : foldOf.map((k) => `${mine[k]} on ${theirs[k]}`).join(", ")}`;
}
/** So many pairs of chains are named on one line of the chip; more are counted. */
const FOLDS_NAMED_MOST = 2;

/** What a line is made from: what is said of the fit, an atom of the one it is on by its name - as the structure laid has it -, and whether the hydrogens there are took no part. */
type Of = { s: LaidSays; name: (atom: number) => string; hydrogensOut: boolean };
const along = (name: Of["name"], atoms: readonly number[]) => atoms.map(name).join("=");

/** Every line there may be under a structure's RMSD, in their order; each makes its words, or nothing where it has nothing to say. One more to be said is one more here. */
const LINES: readonly ((of: Of) => string | false | 0 | undefined)[] = [
  ({ s: { all, n } }) => all && all.n > n && `${all.n - n}${all.apart ? ` more than ${APART} Å apart` : ""} left out`,
  ({ s: { all, n } }) => all && all.n > n && `${distance(all.rmsd)} Å if laid over all ${all.n}`,
  ({ s: { chains } }) => {
    if (!chains) return false;
    // (of several, "A, B": each on the one in its place)
    const [mine, theirs] = chains.ids.map((ids) => ids.split(", ").map((id) => id || "?"));
    // (by fold: their sequences pair the residues, but are no ground for it)
    const by = chains.numbered ? " by residue numbers" : chains.fold === undefined ? " by sequence" : "";
    return `Chain${mine.length > 1 ? "s" : ""} ${mine.join(", ")} on ${theirs.join(", ")}${by}, ${chains.identical} of ${chains.aligned} identical`;
  },
  ({ s: { chains } }) => chains?.fold !== undefined && foldWords(chains),
  // (of several, "A, B": one at least is so, and which is not held)
  ({ s: { chains } }) => chains?.doubt && (several(chains) ? NOT_ALL : DOUBTED[chains.doubt]),
  ({ s: { chains } }) => chains?.along && `Repeats: ${counted(chains.along, "other place")} along them fitted nearly as well`,
  ({ s: { chains } }) => chains?.far !== undefined && `${chains.far ? `Only ${chains.far}` : "No three"} came within ${APART} Å together, so none were left out`,
  ({ s: { chains, basis }, hydrogensOut }) => !chains && `${BASIS[basis]}${hydrogensOut && basis !== "skeleton" ? ", without hydrogens" : ""}`,
  ({ s: { inLine } }) => inLine && "In a line here: any turn about it would fit as well",
  ({ s: { opposite }, name }) => opposite.length && `Opposite configuration at ${named(opposite.map(name), "centre")}`,
  ({ s: { axes }, name }) => axes.length && `Opposite configuration along ${named(axes.map((a) => along(name, a)), "axis", "axes")}`,
  ({ s: { doubles }, name }) => doubles.length && `Opposite geometry at ${named(doubles.map((d) => along(name, d)), "double bond")}`,
  ({ s: { metals }, name }) => metals.length && `Another arrangement around ${named(metals.map(name), "metal")}`,
  ({ s: { metalsUntold }, name }) => metalsUntold.length && `Arrangement around ${named(metalsUntold.map(name), "metal")} not compared`,
  ({ s: { handsUntold }, name }) => handsUntold.length && `Handedness at ${named(handsUntold.map((atoms) => atoms.map(name).join("-")), "place")} not compared`,
  ({ s: { mirror } }) => mirror && "Mirror images of each other as they stand",
  ({ s: { searched, chains, basis } }) =>
    !searched && (chains ? "Two other chains of theirs could fit better" : basis === "shared" ? "The part they share could be larger, or lie nearer" : "Another pairing of like atoms could lie nearer"),
];

/** What a structure's rows say under its RMSD, a line each (`LINES`). */
function underRmsd(m: Molecule3D, on: Molecule3D, s: LaidSays): string[] {
  const { pairs, rest = [] } = m.superposed!.fit!;
  // (what is the other way round: in the structure's own atoms, not in those of the one it is laid on)
  const partner = new Map([...pairs, ...rest].map(([i, j]) => [j, i]));
  const name = (j: number) => `${on.atoms[j].el}${(partner.get(j) ?? j) + 1}`;
  const hydrogensOut = [m, on].some((x) => x.atoms.some((a) => a.el === "H")) && !pairs.some(([i]) => m.atoms[i].el === "H");
  return LINES.flatMap((line) => line({ s, name, hydrogensOut }) || []);
}

/** What the chip of a superposition (`laid`, all of it, the first first) says, its structures in the frames shown. */
export function superposedFacts(laid: readonly Molecule3D[], frames: Readonly<Record<number, number>>): ChipFacts {
  const says = laid.map((m) => laidSays(laid, m, frames));
  const rmsds = says.flatMap((s) => (s ? [s] : []));
  const [least, most] = [Math.min(...rmsds.map((s) => s.rmsd)), Math.max(...rmsds.map((s) => s.rmsd))].map(distance);
  const title = !rmsds.length
    ? `${laid.length} structures superposed`
    : rmsds.length === 1 && laid.length === 2
      ? `RMSD ${least} Å · ${overWords(rmsds[0])}`
      : `${laid.length} structures · RMSD ${least === most ? least : `${least} to ${most}`} Å`;
  const pale = laid.some((m) => m.superposed?.pale);
  const rows: CardGroups[number]["rows"] = laid.flatMap((m, k) => {
    const s = says[k];
    const on = s && laid.find((x) => x.superposed?.n === s.onto);
    const row = { label: structureName(m), ...(pale ? {} : { dot: m.superposed!.colour }) };
    // (the one the rest are on; one kept where it lay - the atoms it was laid by gone, or the one it was laid on gone, or itself laid on another since; and the first, where none is laid on it any more)
    if (!s || !on) return [{ ...row, text: k === 0 && says.some((x) => x?.onto === m.superposed?.n) ? `The one the other${laid.length > 2 ? "s are" : " is"} on` : "No RMSD: kept as it lies, not laid by any atoms" }];
    const onto = on === laid[0] ? "" : `, on ${structureName(on)}`;
    return [{ ...row, text: `${distance(s.rmsd)} Å over ${overWords(s)}${onto}` }, ...underRmsd(m, on, s).map((text) => ({ label: "", text }))];
  });
  return { count: 1, frame: 0, title, groups: [{ group: "RMSD after superposing", rows }] };
}

/** Why structures cannot be laid on each other, in words. */
export const WHY_NOT: Record<NoSuperposition["none"], string> = {
  "no place": "One of the two has an atom without coordinates",
  "too few in common": "Too little in common to lay one on the other, hydrogens and water aside",
  "too few chosen": "Too few atoms are chosen to go by: three at the least, or of a chain three residues",
  "not in the other": "The other has fewer than three of the atoms chosen",
  "ligand and residues": "A ligand goes by itself: its atoms alone, or three residues or more",
  "in a line": "The atoms to go by are in a line, and any turn about it would fit as well",
  "mirror images": "Mirror images, and no turn lays one on the other",
  "sequences unlike": "No two of their chains are alike enough in sequence, or in a protein's fold",
  "not all compared": "Nothing in common was found, but they are too large to be compared whole",
};

/** What is said where how they lie could not be worked out at all (./superposeOff), and nothing was laid. */
export const NOT_WORKED_OUT = "Not superposed. How they lie on each other could not be worked out.";

/**
 * What is said where some, or all, of the structures asked for could not be laid (`left`, each of those: its title, and why; `of`, how many
 * were asked). For more reasons than one, whose each is: by their titles, or where one has none, how many.
 */
export function notLaidWords(left: readonly { title?: string; none: NoSuperposition["none"] }[], of: number): string | null {
  if (!left.length) return null;
  const reasons = [...new Set(left.map((x) => x.none))];
  const whose = (none: NoSuperposition["none"]) => {
    const those = left.filter((x) => x.none === none);
    return those.every((x) => x.title) ? those.map((x) => x.title).join(", ") : `${those.length} of them`;
  };
  const why = reasons.length === 1 ? WHY_NOT[reasons[0]] : reasons.map((r) => `${whose(r)}: ${WHY_NOT[r][0].toLowerCase()}${WHY_NOT[r].slice(1)}`).join(". ");
  return left.length === of ? `Not superposed. ${why}.` : `${left.length} of ${of} not superposed. ${why}.`;
}
