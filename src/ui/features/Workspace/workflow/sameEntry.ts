/**
 * What an entry is told by when a step has run again: which of what it gives now is the one it gave before (./inPlace, on the page; a
 * rendered picture, by what it keeps of the entry it is of, `PictureItem.entry`). Never by a place in a list, and never by the atoms and
 * bonds alone: two hands of one compound, two poses of it, have those alike. The surest first:
 *
 * - `at`: what it is made of and where its atoms are, to 1e-5 A - a step that chooses among entries passes them through as they came;
 * - `made`: what it was made from (`Molecule3D.madeOf`), with what it `is`;
 * - `is`: its name, what it is made of, and which stereoisomer it is (lib/chem/configurationIn3d) - none where its places do not say.
 */
import type { EntryMark, Molecule3D } from "../store/types";
import { sha256Hex } from "../../../../lib/binary/sha256";
import { configurationIn3d } from "../../../../lib/chem/configurationIn3d";
import { framesOf, frameXyz, nameOf, type SetEntry } from "./entries";

/** `make`, worked out once, and only where it is asked. */
export function once<T>(make: () => T): () => T {
  let made: { is: T } | null = null;
  return () => (made ??= { is: make() }).is;
}

/** What a molecule in 3D is made of: its atoms, with their charges, isotopes and radicals, and its bonds, in their order. */
const constitutionOf = (m: Pick<Molecule3D, "atoms" | "bonds">): string =>
  `${m.atoms.map((a) => [a.el, a.charge || "", a.isotope || "", a.radical || ""].join(":")).join(",")}|${m.bonds.map((b) => `${b.a1}-${b.a2}:${b.order}`).join(",")}`;

const placesText = (xyz: readonly number[]): string => xyz.map((v) => (Math.round(v * 1e5) / 1e5 || 0).toFixed(5)).join(",");

/** How an entry is told: each as text, two of the same where the texts are, asked for as it is needed; `of`, what it is made of. */
export type Told = { of: string; at: () => string; made: () => string | undefined; is: () => string | undefined };

function told(m: Pick<Molecule3D, "atoms" | "bonds" | "madeOf"> & { name?: string }, xyz: readonly number[], at: () => string): Told {
  const of = constitutionOf(m);
  const is = once(() => {
    const configuration = configurationIn3d({ atoms: m.atoms, bonds: m.bonds, xyz });
    return configuration == null ? undefined : JSON.stringify([m.name ?? "", of, configuration]);
  });
  return { of, at: once(() => `${of}@${at()}`), is, made: () => (m.madeOf?.length && is() !== undefined ? JSON.stringify([m.madeOf, is()]) : undefined) };
}

/** How a molecule in 3D on the page is told: at all its frames, and by its first which stereoisomer it is. */
export const moleculeTold = (m: Omit<Molecule3D, "id" | "at">): Told => told({ ...m, name: nameOf(m) }, frameXyz(m, 0), () => framePlaces(m).join(";"));

/** Where a molecule's atoms are in each of its frames, as text. */
export const framePlaces = (m: Pick<Molecule3D, "atoms" | "frames">): string[] => Array.from({ length: framesOf(m) }, (_, f) => placesText(frameXyz(m, f)));

const toldOf = (e: SetEntry): Told => told({ atoms: [...e.atoms], bonds: [...e.bonds], name: e.name, madeOf: e.madeOf }, e.xyz, () => placesText(e.xyz));
const short = (text: string) => sha256Hex(new TextEncoder().encode(text)).slice(0, 32);

/** What a picture rendered of an entry keeps of it: how it is told, each short; and the molecule on the page it is a frame of, by its id - on this page, while it is open, so never saved. */
export function entryMark(e: SetEntry): EntryMark {
  const t = toldOf(e);
  const [made, is] = [t.made(), t.is()];
  return { ...placesMark(e, t), ...(made ? { made: short(made) } : {}), ...(is ? { is: short(is) } : {}) };
}

/** That of it which costs nothing to tell, so that a file opens without waiting for it: where its atoms are, and which molecule on the page it is of. */
export const placesMark = (e: SetEntry, t: Told = toldOf(e)): EntryMark => ({ at: short(t.at()), ...(e.from != null && e.from > 0 ? { from: short(`${e.from}#${e.frame ?? 0}|${t.of}`) } : {}) });
