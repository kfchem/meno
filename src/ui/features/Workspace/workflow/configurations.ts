/**
 * Which stereoisomer each entry is (docs/WORKFLOWS-FOUNDATION.md, *The
 * entry*, its stereo): Meno's own reading (lib/chem/stereoIn3d), from each
 * entry's own geometry - every conformer its own, so that a set that holds
 * two configurations is seen to, not named for its first - and, of a
 * biaryl's axis, which a geometry does not state, whether the drawing it was
 * made from states one (utils/drawnLink `axesStated`). Kept here for the
 * session by what the entry is and where its atoms are, so that a conformer
 * is read once; derived from the page, never saved with it. Where a plugin's
 * answer is given instead (`Asker`, the role `configurations`), what its key
 * leaves out is Meno's still: a centre of three bonds, a lone pair its fourth
 * group (lib/chem/lonePairsIn3d), and which of a metal's donors are across
 * from each other (lib/chem/arrangement).
 */
import { arrangementKey } from "../../../../lib/chem/arrangement";
import { lonePairsIn3d } from "../../../../lib/chem/lonePairsIn3d";
import { geometryKey, type EntryStereo, type StereoElement } from "../../../../lib/entry";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import type { Configured } from "../../../../lib/roles/client";
import { axesStated } from "../utils/drawnLink";
import type { SetEntry } from "./entries";

/** An entry's geometry, and the drawing it was made from, where it was. */
type Geometry = Pick<SetEntry, "atoms" | "bonds" | "xyz"> & { keep?: Pick<NonNullable<SetEntry["keep"]>, "drawnFrom" | "drawnAs"> };

/** Who answers, in order: Meno (`read`: the whole answer, known by the way of reading it was made by) - or a plugin (its id and version, and the name it is shown by), of MOL blocks; or nothing to ask, and why. */
export type Asker = { version: string; read: (entries: readonly Geometry[]) => Promise<Configured[]> } | { plugin: string; version: string; name?: string; ask: (molblocks: string[]) => Promise<Configured[]> } | { none: string };

/** Why a molecule was not perceived where the plugin gave no answer for it: Meno's words, not the plugin's. */
export const NO_ANSWER = "It gave no answer for this molecule";
/** Why, where the plugin could not be asked at all: these words, then what went wrong, as the plugin's worker said it. */
export const NOT_ASKED = "It could not be asked: ";

const known = new Map<string, EntryStereo>();
/** Those known only as not asked - nothing added to ask, or the plugin failed altogether: asked again next time. */
const again = new Set<string>();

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

/**
 * What the plugin answered of an entry, with Meno's key of its metals'
 * donors across from each other (lib/chem/arrangement `arrangementKey`)
 * after the plugin's, where it has a metal of four or six donors: so that
 * cis and trans isomers of a square-planar or an octahedral complex are
 * two stereoisomers, and the conformers of one are one.
 */
export function withArrangements(e: Geometry, answer: { elements: StereoElement[]; key: string }): { elements: StereoElement[]; key: string } {
  const key = arrangementKey(e.atoms, e.bonds, e.xyz);
  return key == null ? answer : { ...answer, key: `${answer.key}|m${key}` };
}

/**
 * Those of `entries` not yet known asked, all at once, and what each is
 * kept: its elements and key, with who read it and by which version; or
 * not perceived, and why - nothing added to ask, or the plugin could not
 * read that molecule, or failed altogether.
 */
export async function perceiveStereo(entries: readonly Geometry[], asker: Asker): Promise<void> {
  const fresh = [...new Map(entries.filter((e) => !known.has(keyOf(e)) || again.has(keyOf(e))).map((e) => [keyOf(e), e])).values()];
  if (!fresh.length) return;
  const unasked = (why: string) => {
    for (const e of fresh) {
      known.set(keyOf(e), { perceived: false, why });
      again.add(keyOf(e));
    }
  };
  if ("none" in asker) return unasked(asker.none);
  let answers: Configured[];
  try {
    answers = await ("read" in asker ? asker.read(fresh) : asker.ask(fresh.map(molblockOf)));
  } catch (err) {
    // (asked again next time, once the plugin can answer)
    return unasked(`${NOT_ASKED}${err instanceof Error ? err.message : String(err)}`);
  }
  const own = "read" in asker;
  const by = { plugin: own ? "meno" : asker.plugin, version: asker.version };
  fresh.forEach((e, i) => {
    const a = answers[i];
    again.delete(keyOf(e));
    known.set(
      keyOf(e),
      !a ? { perceived: false, why: NO_ANSWER } : "error" in a ? { perceived: false, why: a.error } : { perceived: true, ...(own ? a : withArrangements(e, withLonePairs(e, a))), by },
    );
  });
}

/** Everything known forgotten (tests). */
export const forgetStereo = () => {
  known.clear();
  again.clear();
};
