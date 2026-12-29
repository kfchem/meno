/**
 * What a kind of file has no room for of what is chosen to be written, by what it is called: said on Export's card before the file is
 * written, in the line the card has for what a file does not hold (docs/FILE-IO.md, *Save and Export*). Of a picture, what has no drawing
 * in it, as a print says it (presenting/notDrawn).
 */
import type { Writer, WriterId } from "../../../../lib/io/writers";
import { electronArrows, orbitalsOf } from "../../../../lib/chem/relation";
import { structuresOf } from "../chem/pieces";
import { notInReaction } from "../chem/reactionFile";
import { structuresTogether } from "../chem/saltsDrawn";
import { leftOutOf } from "../presenting/notDrawn";
import { named, type Name } from "../presenting/printFrames";
import type { Drawn } from "../store/types";
import { lyingIn } from "../workflow/entries";

/** What Meno's own files that are no picture hold of a page; a plugin's writer is given molecules in 3D alone. Else what is chosen is left out of them. */
const HOLDS: Record<Exclude<WriterId, "svg" | "png" | "pdf">, readonly ("drawn" | "solid" | "reaction" | "own words")[]> = {
  mol: ["drawn"],
  // (a structure's own words are its record's Caption)
  sdf: ["drawn", "solid", "own words"],
  // (its arrow and its plus signs are the reaction it says)
  rxn: ["drawn", "reaction"],
  pdb: ["solid"],
  xyz: ["solid"],
};

const isPicture = (id: string): id is "svg" | "png" | "pdf" => id === "svg" || id === "png" || id === "pdf";

/** What of `part` a file of this kind leaves out, by name: "a structure drawn", "2 arrows", "words". */
export function leftOutOfFile(writer: Pick<Writer, "id" | "by">, part: Drawn): string[] {
  if (writer.by === "meno" && isPicture(writer.id)) return part.column ? [] : leftOutOf(part, writer.id);
  const holds = writer.by === "meno" ? HOLDS[writer.id as keyof typeof HOLDS] : ["solid" as const];
  const has = (what: (typeof holds)[number]) => holds.some((h) => h === what);
  const many = (n: number, name: Name): Name[] => Array.from({ length: n }, () => name);
  const model = { atoms: part.atoms, bonds: part.bonds };
  const drawn = () => {
    const pieces = structuresOf(model);
    return pieces.length - structuresTogether({ model, arrows: part.arrows, pluses: part.pluses }, pieces).one.reduce((n, g) => n + g.length - 1, 0);
  };
  const words = (part.captions ?? []).some((c) => c.text.trim() && !(c.of && has("own words")));
  return [
    ...named([
      ...(has("drawn") ? [] : many(drawn(), ["a structure drawn", "structures drawn"])),
      ...(has("solid") ? [] : many(part.molecules3d?.length ?? 0, ["a molecule in 3D", "molecules in 3D"])),
      ...(has("reaction") ? [] : [...many(part.arrows?.length ?? 0, ["an arrow", "arrows"]), ...many(part.pluses?.length ?? 0, ["a plus sign", "plus signs"])]),
      // (an arrow between two atoms is written with them: lib/chem/linkSgroups)
      ...many(electronArrows(part.relations ?? []).length, ["an electron-pushing arrow", "electron-pushing arrows"]),
      ...many(orbitalsOf(part.relations ?? []).length, ["an orbital", "orbitals"]),
      ...many(part.cycles?.length ?? 0, ["a cycle", "cycles"]),
      ...many(part.shapes?.length ?? 0, ["a shape", "shapes"]),
    ]),
    ...(words ? ["words"] : []),
    ...(part.inks?.length ? ["handwriting"] : []),
    ...named([
      ...(part.pictures ?? []).map((p): Name => (p.media === "video/mp4" ? ["a film", "films"] : ["a picture", "pictures"])),
      ...many(part.pdfs?.length ?? 0, ["a PDF", "PDFs"]),
    ]),
    ...(writer.id === "sdf" ? withoutSetsWritten(part) : (part.undrawn ?? [])),
  ];
}

/** What has no drawing (`Drawn.undrawn`), without the sets whose structures are all held off the page: an SD file has a record of each. */
function withoutSetsWritten(part: Drawn): string[] {
  const written = (part.flow?.sets ?? []).filter((b) => b.drawnCollection?.length && !lyingIn({ model: { atoms: part.atoms, bonds: part.bonds } }, b).structures.length).length;
  return (part.undrawn ?? []).flatMap((name) => {
    const sets = name === "a set" ? 1 : Number(/^(\d+) sets$/.exec(name)?.[1] ?? 0);
    const left = sets - written;
    return !sets ? [name] : left > 0 ? [left === 1 ? "a set" : `${left} sets`] : [];
  });
}

/** That in words, as the card says it: "Not in the PDB file: a structure drawn and 2 arrows." None where all of it is written. */
export function leftOutOfFileSaid(writer: Pick<Writer, "id" | "by" | "name">, part: Drawn): string[] {
  const names = leftOutOfFile(writer, part);
  return names.length ? [`Not in the ${writer.name}: ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]}.`] : [];
}

/** A sentence on Export's card: as it is, or begun by the names of structures, their formulas set as such (abbreviations/FormulaText `NamedText`). */
export type CardNote = string | { named: string; then: string };

const apart = new WeakMap<Drawn, CardNote[]>();

/** What stands apart from the arrow of a reaction and so is not in its RXN file, in words, as the card says it before it is written: worked out once for each part chosen, of what is written of it (`written`). */
export function apartFromArrowSaid(part: Drawn, written: () => Drawn): CardNote[] {
  const known = apart.get(part);
  if (known) return known;
  const left = notInReaction(written(), true);
  const said = left ? [{ named: left.named, then: left.said.slice(left.named.length) }] : [];
  apart.set(part, said);
  return said;
}

/** `part` as it is written once the card has said that: a picture's notice after it names what was found as it was written alone, not the same again. */
export const saidOnCard = (writer: Pick<Writer, "id" | "by">, part: Drawn): Drawn =>
  writer.by === "meno" && isPicture(writer.id) && !part.column ? { ...part, undrawn: undefined, ...(writer.id === "pdf" ? {} : { pdfs: undefined }) } : part;
