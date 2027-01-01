/**
 * Which stereoisomer each entry is (docs/WORKFLOWS-FOUNDATION.md, *The
 * entry*, its stereo): Meno's own reading (lib/chem/stereoIn3d), from each
 * entry's own geometry - every conformer its own, so that a set that holds
 * two configurations is seen to, not named for its first - and, of a
 * biaryl's axis, which a geometry does not state, whether the drawing it was
 * made from states one (utils/drawnLink `axesStated`). Or that of the plugin
 * the chemist chose for it (./configurationsAsker), first and alone: of a
 * centre of three bonds it leaves open, a lone pair its fourth group, the
 * role has Meno read it (lib/chem/lonePairsIn3d); anything else its answer
 * leaves out (`withUntold`) is said not to be told by it, and never put in
 * from Meno's. Kept here for the session by who told it, what the entry is
 * and where its atoms are, so that a conformer is read once by each; derived
 * from the page, never saved with it.
 */
import { lonePairsIn3d } from "../../../../lib/chem/lonePairsIn3d";
import { geometryKey, type EntryStereo, type StereoElement } from "../../../../lib/entry";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import type { Configured } from "../../../../lib/roles/client";
import { axesStated } from "../utils/drawnLink";
import type { SetEntry } from "./entries";

/** An entry's geometry, and the drawing it was made from, where it was. */
export type Geometry = Pick<SetEntry, "atoms" | "bonds" | "xyz"> & { keep?: Pick<NonNullable<SetEntry["keep"]>, "drawnFrom" | "drawnAs"> };

/** What a plugin's answer may leave out unsaid of an entry that has it (lib/chem/stereoIn3d `oftenUntold`); or why that could not be looked at. */
type Untold = StereoElement[] | { error: string };

/**
 * Who answers, in order: Meno (`read`: the whole answer, known by the way of
 * reading it was made by) - or a plugin (its id and version, and the name it
 * is shown by), of MOL blocks, a failure said whole in its error's words,
 * with what of each entry its answer may leave out (`untold`); or nothing to
 * ask, and why.
 */
export type Asker =
  | { version: string; read: (entries: readonly Geometry[]) => Promise<Configured[]> }
  | { plugin: string; version: string; name?: string; ask: (molblocks: string[]) => Promise<Configured[]>; untold?: (entries: readonly Geometry[]) => Promise<Untold[]> }
  | { none: string };

/** Why a molecule was not perceived where Meno's reading gave no answer for it, or could not be asked at all: these words, then what went wrong. */
const NO_ANSWER = "It gave no answer for this molecule";
const NOT_ASKED = "It could not be asked: ";

/** What each has answered, by who it is (`teller`) and by entry (`keyOf`): one that failed is not kept, and is asked again next time. */
const told = new Map<string, Map<string, EntryStereo>>();
/** What each entry was last found to be, by whoever was asked: what a result shows until something is asked of it again, whoever is chosen meanwhile. */
const known = new Map<string, EntryStereo>();

/** Who answers, as its answers are kept: a plugin's by its version too, Meno's by its way of reading. */
const teller = (asker: Asker): string => ("none" in asker ? "" : "read" in asker ? `meno ${asker.version}` : `${asker.plugin} ${asker.version}`);

/** The bonds of an entry at which the drawing it was made from states an axis (a biaryl's), each by its two atoms. */
export const axesOf = (e: Geometry): [number, number][] => (e.keep ? axesStated(e.keep) : []).filter(([p, q]) => e.bonds.some((b) => (b.a1 === p && b.a2 === q) || (b.a1 === q && b.a2 === p)));

/** What an entry is known by: its atoms (element, charge, isotope, radical), its bonds, where its atoms are, and the axes its drawing states, where it states one. */
export const keyOf = (e: Geometry) =>
  `${e.atoms.map((a) => `${a.el}${a.charge ?? ""}${a.isotope ? `@${a.isotope}` : ""}${a.radical ?? ""}`).join(",")}|${e.bonds.map((b) => `${b.a1}-${b.a2}:${b.order}`).join(",")}|${geometryKey(e.xyz)}${axesOf(e).map(([a, b]) => `|a${a}-${b}`).join("")}`;

/** Which stereoisomer an entry is, where it has been asked: absent where it has not. */
export const stereoKnown = (e: Geometry): EntryStereo | undefined => known.get(keyOf(e));

/** An entry as a MOL block in 3D, for the plugin. */
const molblockOf = (e: Geometry) =>
  writeMolfile3d(
    e.atoms.map((a, i) => ({ el: a.el, x: e.xyz[3 * i], y: e.xyz[3 * i + 1], z: e.xyz[3 * i + 2], ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) })),
    e.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order })),
  );

/**
 * What the plugin answered of an entry, with each centre of three bonds it
 * left unspecified taken by Meno's rule on lone pairs and read from the
 * entry's geometry (lib/chem/lonePairsIn3d): one read is specified, and its
 * configuration is in the key - the plugin's key, then Meno's for those
 * centres - so that two stereoisomers that differ there are told apart,
 * and one is not taken for unspecified; one too close to flat stays
 * unspecified, and says so (`flat`); one whose lone pair keeps no
 * configuration (a plain N-alkyl aziridine's N) is no centre, and goes.
 */
export function withLonePairs(e: Geometry, answer: { elements: StereoElement[]; key: string }): { elements: StereoElement[]; key: string } {
  const one = (el: StereoElement) => el.kind === "centre" && !el.specified && el.atoms.length === 1;
  const open = answer.elements.flatMap((el) => (one(el) ? el.atoms : []));
  if (!open.length) return answer;
  const { read, flat, none, key } = lonePairsIn3d(e.atoms, e.bonds, e.xyz, open);
  if (!read.size && !flat.size && !none.size) return answer;
  return {
    elements: answer.elements.flatMap((el): StereoElement[] => {
      if (!one(el)) return [el];
      const c = el.atoms[0];
      if (none.has(c)) return [];
      if (read.has(c)) return [{ ...el, specified: true }];
      if (flat.has(c)) return [{ ...el, flat: flat.get(c)! }];
      return [el];
    }),
    key: key == null ? answer.key : `${answer.key}|${key}`,
  };
}

/** Whether two elements are at the same atoms. */
const sameAtoms = (p: readonly number[], q: readonly number[]) => p.length === q.length && p.every((i) => q.includes(i));

/**
 * What the plugin answered of an entry, with what of `untold` - which the
 * entry has, and a toolkit's key often holds nothing of - it does not name
 * put among its elements as not specified: its key would make one of two
 * stereoisomers that differ there. The key stays the plugin's: Meno's
 * reading of these is never put beside it. An axis of a single bond that
 * the drawing does not state, named and left open by the plugin, is none:
 * nor is a double bond at a carbon that has two, which is E or Z only as
 * part of its whole row (an allene's axis, a longer cumulene).
 */
export function withUntold(e: Geometry, answer: { elements: StereoElement[]; key: string }, untold: readonly StereoElement[]): { elements: StereoElement[]; key: string } {
  const stated = axesOf(e);
  const turnsFreely = (el: StereoElement) => el.kind === "axis" && !el.specified && e.bonds.some((b) => b.order === 1 && sameAtoms([b.a1, b.a2], el.atoms)) && !stated.some((x) => sameAtoms(x, el.atoms));
  const twoDoubles = (i: number) => e.atoms[i]?.el === "C" && e.bonds.filter((b) => b.order === 2 && (b.a1 === i || b.a2 === i)).length > 1;
  const inARow = (el: StereoElement) => el.kind === "double" && !el.specified && el.atoms.some(twoDoubles);
  const elements = answer.elements.filter((el) => !turnsFreely(el) && !inARow(el));
  const left = untold.filter((u) => !elements.some((el) => sameAtoms(el.atoms, u.atoms)));
  return { ...answer, elements: [...elements, ...left.map((u) => ({ ...u, specified: false }))] };
}

/**
 * Those of `entries` this asker has not told yet asked, all at once, and
 * what each is kept: its elements and key, with who read it and by which
 * version; or not perceived, and why - nothing added to ask, or it could not
 * read that molecule, or failed altogether. Every one of `entries` is then
 * known by this asker's answer, those asked of another before too: so that
 * what is compared is told by one.
 */
export async function perceiveStereo(entries: readonly Geometry[], asker: Asker): Promise<void> {
  const each = new Map(entries.map((e) => [keyOf(e), e]));
  const own = told.get(teller(asker)) ?? new Map<string, EntryStereo>();
  const fresh = [...each].filter(([key]) => !own.has(key));
  let failed: string | null = null;
  if (fresh.length)
    try {
      if ("none" in asker) failed = asker.none;
      else for (const [i, stereo] of (await answersOf(fresh.map(([, e]) => e), asker)).entries()) own.set(fresh[i][0], stereo);
      told.set(teller(asker), own);
    } catch (err) {
      // (asked again next time, once it can answer)
      failed = `${"read" in asker ? NOT_ASKED : ""}${err instanceof Error ? err.message : String(err)}`;
    }
  for (const key of each.keys()) known.set(key, own.get(key) ?? { perceived: false, why: failed ?? NO_ANSWER });
}

/** What `asker` answers of each of `entries`, as it is kept. */
async function answersOf(entries: readonly Geometry[], asker: Exclude<Asker, { none: string }>): Promise<EntryStereo[]> {
  if ("read" in asker) {
    const answers = await asker.read(entries);
    return entries.map((_e, i): EntryStereo => {
      const a = answers[i];
      return !a ? { perceived: false, why: NO_ANSWER } : "error" in a ? { perceived: false, why: a.error } : { perceived: true, ...a, by: { plugin: "meno", version: asker.version } };
    });
  }
  const name = asker.name || asker.plugin;
  const [answers, untold] = await Promise.all([asker.ask(entries.map(molblockOf)), asker.untold?.(entries)]);
  return entries.map((e, i): EntryStereo => {
    const a = answers[i];
    if (!a) return { perceived: false, why: `${name} gave no answer for this molecule` };
    if ("error" in a) return { perceived: false, why: a.error };
    const out = untold?.[i] ?? [];
    if ("error" in out) return { perceived: false, why: out.error };
    return { perceived: true, ...withUntold(e, withLonePairs(e, a), out), by: { plugin: asker.plugin, version: asker.version }, name };
  });
}

/** Everything known forgotten (tests). */
export const forgetStereo = () => {
  told.clear();
  known.clear();
};
