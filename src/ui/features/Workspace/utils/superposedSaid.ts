/**
 * What a superposition's chip says (docs/WORKSPACE.md, *Superposition*; components/SuperposedChip3D): shut, the RMSD and over how many
 * atoms it is; opened, each structure by its colour and name, what it was laid by, and what a reader of the number has to know of it -
 * how much of a chain was left out, and what the two hold otherwise: centres, double bonds, axes, metals. Never R or S, E or Z: those are
 * shown where they are asked for.
 */
import type { CardGroups } from "../components/PointedCard3D";
import type { ChipFacts } from "./chipSaid";
import { SAID_NAMED_MOST } from "./stereoSaid";
import { laidSays, type LaidSays } from "./superposition3d";
import { APART } from "../../../../lib/chem/superpose";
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
  skeleton: "The same skeleton, hydrogens placed otherwise",
  shared: "The part they share",
  picked: "The atoms chosen",
  sequence: "By sequence",
};

/** What a structure's rows say under its RMSD, a line each. */
function underRmsd(m: Molecule3D, on: Molecule3D, s: LaidSays): string[] {
  const out: string[] = [];
  if (s.all && s.all.n > s.n) out.push(`${distance(s.all.rmsd)} Å over all ${s.all.n} aligned`);
  if (s.chains) {
    // (of several, "A, B": each on the one in its place)
    const [mine, theirs] = s.chains.ids.map((ids) => ids.split(", ").map((id) => id || "?"));
    out.push(`Chain${mine.length > 1 ? "s" : ""} ${mine.join(", ")} on ${theirs.join(", ")} by ${s.chains.numbered ? "residue numbers" : "sequence"}, ${s.chains.identical} of ${s.chains.aligned} identical`);
    if (s.chains.fold !== undefined) out.push("Alike in fold, not shown to be related");
    if (s.chains.along) out.push(`Repeats: ${counted(s.chains.along, "other way")} along lie${s.chains.along === 1 ? "s" : ""} as near`);
    if (s.chains.far !== undefined) out.push(`Over every pair: no ${s.chains.far ? `more than ${s.chains.far}` : "three"} of them come within ${APART} Å at once`);
  } else {
    const hydrogens = [m, on].some((x) => x.atoms.some((a) => a.el === "H")) && !m.superposed!.fit!.pairs.some(([i]) => m.atoms[i].el === "H");
    out.push(`${BASIS[s.basis]}${hydrogens && s.basis !== "skeleton" ? ", without hydrogens" : ""}`);
  }
  // (what is the other way round: in the structure's own atoms, not in those of the one it is laid on)
  const partner = new Map([...m.superposed!.fit!.pairs, ...(m.superposed!.fit!.rest ?? [])].map(([i, j]) => [j, i]));
  const name = (j: number) => `${on.atoms[j].el}${(partner.get(j) ?? j) + 1}`;
  const along = (atoms: readonly number[]) => atoms.map(name).join("=");
  if (s.opposite.length) out.push(`Opposite configuration at ${named(s.opposite.map(name), "centre")}`);
  if (s.axes.length) out.push(`Opposite configuration along ${named(s.axes.map(along), "axis", "axes")}`);
  if (s.doubles.length) out.push(`Opposite geometry at ${named(s.doubles.map(along), "double bond")}`);
  if (s.metals.length) out.push(`Another arrangement around ${named(s.metals.map(name), "metal")}`);
  if (s.metalsUntold.length) out.push(`Arrangement not compared around ${named(s.metalsUntold.map(name), "metal")}`);
  if (s.handsUntold.length) out.push(`Hands not compared at ${named(s.handsUntold.map((atoms) => atoms.map(name).join("-")), "place")}`);
  if (s.mirror) out.push("Mirror images of each other");
  if (!s.searched) out.push(`Not every way of pairing ${s.chains ? "the chains" : "like atoms"} was tried`);
  return out;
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
    // (the one the rest are on; one whose own fit is gone - its atoms, or the one it was laid on)
    if (!s || !on) return [{ ...row, text: k === 0 ? `The one the other${laid.length > 2 ? "s are" : " is"} on` : "No RMSD: what it was laid by is gone" }];
    const onto = on === laid[0] ? "" : `, on ${structureName(on)}`;
    return [{ ...row, text: `${distance(s.rmsd)} Å over ${overWords(s)}${onto}` }, ...underRmsd(m, on, s).map((text) => ({ label: "", text }))];
  });
  return { count: 1, frame: 0, title, groups: [{ group: "RMSD after superposing", rows }] };
}
