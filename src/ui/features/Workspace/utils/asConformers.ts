/**
 * Frames taken as conformers, on purpose (docs/WORKSPACE.md, *Frames taken
 * as conformers*): a molecule read from a file stays a molecule with frames,
 * and a file's records stay compounds of their own, until the chemist says
 * otherwise - on the molecule's menu, *Frames are conformers*, or, with
 * several molecules of one compound selected, *Join as conformers*. Nothing
 * is asked as a single file is read; several files of the same atoms in the
 * same order, dropped or pasted together, are asked about (`asFrames`,
 * ./framesOfFiles).
 */
import type { Molecule3D } from "../store/types";
import type { Biopolymer } from "../../../../lib/chem/biopolymer";
import { recordsIn, withEach } from "../../../../lib/chem/entryRecords";
import { ASK_COPIES } from "../workflow/copies";
import { energiesFrom, lowestKept, lowestKnown, ownLowest } from "./lowest";
import { frameBondsOf } from "./molecule3d";
import { asConformers, compoundKey, compoundKeysAsked } from "../workflow/compoundKeys";
import { frameXyz, howUnlike, recordOfSet, setEntries, vibrationsAt } from "../workflow/entries";
import { countMatched, matchedSaid, noneMatched, orderedLike } from "../workflow/renumbered";
import { motionsFitting } from "./motions";
import { inOneOrder } from "../../../../lib/chem/atomOrder";
import { geometryKey, notShown, stereoIdentity } from "../../../../lib/entry";
import { NO_ANSWER, NOT_ASKED, perceiveStereo, type Asker } from "../workflow/configurations";

type Framed = Pick<Molecule3D, "atoms" | "bonds" | "frames"> & Partial<Pick<Molecule3D, "bondsFrom" | "atomsDiffer" | "path">>;

/**
 * Whether each of its frames has the same atoms in the same order and the
 * same joins, as Meno perceives them - bonds where its atoms stand close
 * enough, frame by frame, for a file that gives none (`frameBondsOf`); the
 * file's own, the same in every frame, for one that gives them. A file whose
 * frames' elements differ (`atomsDiffer`), or a path, has not.
 */
export function framesAlike(m: Framed): boolean {
  if (m.atomsDiffer || m.path) return false;
  const each = frameBondsOf(m);
  return !each || each.present.every((p) => p.every(Boolean));
}

/** Whether *Frames are conformers* is offered on its menu: it has several frames, each alike (`framesAlike`). */
export const conformersOffered = (m: Framed): boolean => (m.frames?.length ?? 0) > 0 && framesAlike(m);

/**
 * The same atoms in the same order: each atom the same element - and isotope - at the same place in the list, and the same
 * atoms bonded to each other, whatever the bonds' orders (lib/chem/atomOrder `inOneOrder`). Frames are joined atom by atom, so this is asked of molecules before
 * whether they are one compound (`oneCompound`): two files of one compound whose atoms are listed in another order are not
 * joined.
 */
export function sameAtomsInOrder(a: Pick<Molecule3D, "atoms" | "bonds">, b: Pick<Molecule3D, "atoms" | "bonds">): boolean {
  return inOneOrder(a, b);
}

/**
 * Whether these molecules are one compound as *As conformers* takes one (workflow/meno `compoundKey`, as *Group* by
 * constitution keys it): the same constitution - a ring in either of its Kekule structures one - and the same charge and spin.
 * Their first frames' structures written alike are one without working anything out; else each one's key as kept, worked out
 * here where it is small, else asked of the worker - undefined, not known, until its answer lands, and where none came.
 */
export function oneCompound(ms: readonly Molecule3D[]): boolean | undefined {
  const entries = setEntries(ms, "molecules", () => [0]);
  const written = entries.map((e) => JSON.stringify(recordOfSet(e)));
  if (written.every((w) => w === written[0])) return true;
  const keys = entries.map((e) => compoundKey(e));
  if (keys.some((k) => k == null)) return undefined;
  return keys.every((k) => k === keys[0]);
}

/**
 * The molecules *Join as conformers* is offered for, as a right-click opens
 * its menu (`menu`, Workspace `MenuTarget`): with the selection, the molecules
 * in 3D it holds, in page order - on one of them, or on the page beside them
 * (where it is the selection's menu); none where they are not `joinable`.
 */
export function joinOffered(
  molecules: readonly Molecule3D[],
  sel3d: ReadonlySet<number>,
  menu: { kind?: string | null; id?: number | null; selection?: string } | null | undefined,
): number[] {
  if (menu?.selection !== "here") return [];
  if (menu.kind != null && !(menu.kind === "molecule3d" && menu.id != null && sel3d.has(menu.id))) return [];
  const ms = molecules.filter((m) => sel3d.has(m.id));
  return ms.length >= 2 && joinable(ms) ? ms.map((m) => m.id) : [];
}

/**
 * Whether *Join as conformers* is offered for these molecules: two or more, each with its frames alike, the same atoms in the
 * same order (`sameAtomsInOrder`), and one compound (`oneCompound`) - or not yet known to be two, a large one's constitution
 * still being worked out off the drawing thread: the join itself waits for it, and says where they are not (`notOneCompound`).
 */
export function joinable(ms: readonly Molecule3D[]): boolean {
  if (ms.length < 2 || !ms.every(framesAlike) || ms.some((m) => m.biopolymer)) return false;
  return ms.every((m) => sameAtomsInOrder(ms[0], m)) && oneCompound(ms) !== false;
}

/**
 * Whether the molecules *Join as conformers* was offered for as the menu opened (`joinOffered`, by their ids) are known since not
 * to be one compound (`oneCompound`): a large one's constitution, still being worked out as the menu opened, answered while it is
 * open. The menu keeps the item where it was and says so, rather than taking it away from under the pointer.
 */
export function joinKnownNot(molecules: readonly Molecule3D[], ids: readonly number[]): boolean {
  const ms = molecules.filter((m) => ids.includes(m.id));
  return ms.length >= 2 && oneCompound(ms) === false;
}

/** The words a join refused says: why, of the molecules selected, in one plain sentence (docs/WORKSPACE.md, *Frames taken as conformers*). */
export const JOIN_REFUSED = {
  compounds: "Not joined as conformers: the selected molecules are not all one compound.",
  notWorkedOut: "Not joined as conformers: whether the selected molecules are one compound was not worked out in time.",
  stereoisomers: "Not joined as conformers: the selected molecules are not all the same stereoisomer.",
  nothingTells: "Not joined as conformers: no plugin added tells which stereoisomer the selected molecules are.",
  notTold: "Not joined as conformers: the stereoisomer of one of the selected molecules could not be worked out.",
  unspecified: "Not joined as conformers: the geometry of one of the selected molecules does not clearly show",
  calculations: "Not joined as conformers: the selected molecules come from different calculations.",
  sources: "Not joined as conformers: the selected molecules' energies come from different sources.",
  labels: "Not joined as conformers: the selected molecules' stereo labels differ, so they may be different stereoisomers.",
  atoms: "Not joined as conformers: which atom of one selected molecule is which of another is not certain:",
} as const;

/**
 * Why these molecules are not one compound's conformers, judged as *As
 * conformers* judges them (workflow/meno `asConformers`): one compound
 * first (`oneCompound`, their keys asked off the drawing thread), which stereoisomer
 * each geometry is asked first, as that step asks it (workflow/configurations
 * `perceiveStereo`), then the same judgement - the same constitution and the
 * same stereoisomer, made alike (workflow/entries `unlikeMade`). Null where
 * they are one compound; else why not, in one plain sentence (`JOIN_REFUSED`) -
 * and, where the plugin asked gave words of its own, those after it, by its
 * name ("<name>: <its words>"), as a plugin's own words are shown elsewhere.
 * (Which atom of one is which of another is `joined`'s to say, frame by frame.)
 */
export async function notOneCompound(ms: readonly Molecule3D[], asker: Asker): Promise<string | null> {
  // (their constitutions first, asked off the drawing thread: a large one's takes several frames)
  await compoundKeysAsked(setEntries(ms, "molecules", () => [0]));
  const one = oneCompound(ms);
  if (!one) return one === false ? JOIN_REFUSED.compounds : JOIN_REFUSED.notWorkedOut;
  await perceiveStereo(setEntries(ms, "molecules"), asker);
  const entries = setEntries(ms, "molecules");
  const out = asConformers(entries);
  if (out.ok) return new Set(out.kept.map((e) => e.compound)).size > 1 ? JOIN_REFUSED.stereoisomers : null;
  // (refused: a molecule whose stereoisomer is not known - nothing to ask, not told, or left unspecified - else made unlike)
  const unknown = entries.find((e) => stereoIdentity(e.stereo) == null);
  if (unknown) {
    if ("none" in asker) return JOIN_REFUSED.nothingTells;
    const st = unknown.stereo;
    const open = st?.perceived ? notShown(st.elements) : null;
    if (st?.perceived) return open ? `${JOIN_REFUSED.unspecified} ${open}.` : JOIN_REFUSED.notTold;
    // (its own words: what it answered for the molecule, or what went wrong asking it - none where it gave no answer)
    const own = !st || st.why === NO_ANSWER ? "" : st.why.startsWith(NOT_ASKED) ? st.why.slice(NOT_ASKED.length) : st.why;
    const who = "read" in asker ? "" : `${asker.name || asker.plugin}: `;
    return own.trim() ? `${JOIN_REFUSED.notTold} ${who}${own.trim()}${"read" in asker ? "." : ""}` : JOIN_REFUSED.notTold;
  }
  const unlike = howUnlike(entries);
  if (unlike) return JOIN_REFUSED[unlike];
  return new Set(entries.map((e) => stereoIdentity(e.stereo))).size > 1 ? JOIN_REFUSED.stereoisomers : null;
}

/**
 * Molecules of one compound as one conformer set, in the order given: the
 * first's atoms, bonds and place, and every frame of each after it - each
 * frame with its energy, where it had one (NaN, none, where it had not), and
 * its name: its own, else its molecule's title (an SD record's). Each frame's
 * atoms stand for the first's that they are by hand too (lib/chem/atomOrder):
 * a CH2's two hydrogens, a meso compound's two halves, listed the other way
 * round in one of the files, are each at its own atom's place - and a frame
 * whose atoms are at their own as listed is left as it is. Why a frame
 * failed is kept, and its own vibrations (utils/motions), each atom's
 * displacements with the atom; what was worked out of the molecules as wholes - numbers,
 * shares, a calculation's results - is not, as it is of none of the set.
 * With it what is to be said (`said`, null for nothing), as *As conformers*
 * says it (workflow/renumbered `matchedSaid`): how many frames had atoms put
 * in the first's order, and what came of the rest. Or, where which atom is
 * which is not certain in one of the frames, no set, and `why`.
 */
export function joined(ms: readonly Molecule3D[]): { set: Molecule3D; said: string | null } | { why: string } {
  const [first] = setEntries(ms.slice(0, 1), "molecules", () => [0]);
  const like = orderedLike(first);
  const matched = noneMatched();
  let why: string | null = null;
  const asFirst = ({ atoms, bonds }: Pick<Molecule3D, "atoms" | "bonds">, xyz: number[]): readonly number[] | null => {
    if (why != null) return null;
    const found = like({ atoms: atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })), bonds });
    if ("why" in found) {
      why = found.why;
      return null;
    }
    countMatched(matched, found);
    return found.order;
  };
  // (whether one of them is another's copy is asked: workflow/copies)
  const set: Molecule3D = { ...framesJoined(ms, asFirst), conformerSet: true, ...ASK_COPIES };
  // (their energies told from the lowest any of them was, where that is none of these: utils/lowest - its number was among other conformers)
  const by = energiesFrom(set);
  const zero = lowestKept([...ms.flatMap((m) => (m.conformerSet ? [{ zero: lowestKnown(m) }] : [])), { energy: ownLowest(set)?.energy }], by);
  if (zero) set.zero = { energy: zero.energy, by };
  if (why != null) return { why: `${JOIN_REFUSED.atoms} ${why}.` };
  const { moved } = matched;
  const said = [...(moved ? [`atoms of ${moved} ${moved === 1 ? "frame" : "frames"} put in the first's order`] : []), ...matchedSaid(matched, "frame", "frames")];
  return { set, said: said.length ? `Joined as conformers: ${said.join("; ")}.` : null };
}

/**
 * Molecules read from several files as the frames of ONE molecule - files
 * dropped or pasted together that hold the same atoms in the same order,
 * taken so when the chemist answers so (docs/WORKSPACE.md, *Frames taken as
 * conformers*): joined as `joined` joins them, in the files' name order
 * (`byName`), each frame named by its file - and by its own name or number
 * after it, where its file gives several. Not a conformer set, and not
 * judged one compound: a reaction path's frames are not conformers.
 */
export function asFrames<M extends Molecule3D>(files: readonly { name: string; molecule: M }[]): Molecule3D {
  const ordered = [...files].sort((a, b) => byName(a.name, b.name));
  return framesJoined(
    ordered.map(({ name, molecule: m }) => {
      const n = 1 + (m.frames?.length ?? 0);
      const frameNames = Array.from({ length: n }, (_, f) => (n === 1 ? name : `${name} ${m.frameNames?.[f] || f + 1}`));
      return { ...m, frameNames };
    }),
  );
}

/** Files' names in order as a chemist reads them: numbers in them counted as numbers - a2 before a10 - letters' case aside. */
export const byName = (a: string, b: string): number => NAMES.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
const NAMES = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** The molecules' frames, one after another, as one molecule (`joined`, `asFrames`): each molecule's after the first with its atoms in the order `order` gives, else as they came. */
function framesJoined(ms: readonly Molecule3D[], order: (m: Molecule3D, xyz: number[]) => readonly number[] | null = () => null): Molecule3D {
  const [base] = ms;
  const each = ms.flatMap((m) => Array.from({ length: 1 + (m.frames?.length ?? 0) }, (_, f) => ({ m, f })));
  const inOrder = (v: number[], by: readonly number[] | null) => (by ? by.flatMap((j) => v.slice(3 * j, 3 * j + 3)) : v);
  const orders = each.map(({ m, f }) => (m === base ? null : order(m, frameXyz(m, f))));
  const xyz = each.map(({ m, f }, k) => inOrder(frameXyz(m, f), orders[k]));
  // (each frame's own vibrations, of its geometry as it stands here)
  const vibrations = each.map(({ m, f }, k) => {
    const own = vibrationsAt(m, f);
    const at = { at: { ...own.vibrations?.at, geometry: geometryKey(xyz[k]) } };
    const modes = own.modes?.value;
    return {
      ...(own.vibrations ? { vibrations: { ...own.vibrations, ...at } } : {}),
      ...(modes && typeof modes === "object" && "modes" in modes ? { modes: { ...own.modes, ...at, value: { modes: modes.modes.map((mode) => inOrder(mode, orders[k])) } } } : {}),
    };
  });
  const energies = each.map(({ m, f }) => (m.energies?.length === 1 + (m.frames?.length ?? 0) && Number.isFinite(m.energies[f]) ? m.energies[f] : NaN));
  const names = each.map(({ m, f }) => m.frameNames?.[f] || m.title || "");
  const failed = each.map(({ m, f }) => m.failed?.[f] ?? null);
  const calc = base.calc ? (({ results: _r, imaginary: _i, ...rest }) => rest)(base.calc) : undefined;
  const {
    frames: _frames,
    energies: _energies,
    zero: _zero,
    frameNames: _names,
    failed: _failed,
    numbers: _numbers,
    shares: _shares,
    degeneracies: _degeneracies,
    countsFrom: _countsFrom,
    symmetryNumbers: _symmetryNumbers,
    properties: _properties,
    imaginary: _imaginary,
    converged: _converged,
    mirrors: _mirrors,
    entryFrames: _entryFrames,
    noEntryWhy: _noEntryWhy,
    partOf: _partOf,
    partsAlone: _partsAlone,
    mayHoldCopies: _copies,
    title: _title,
    calc: _calc,
    conformerSet: _conformerSet,
    biopolymer,
    fileResidues,
    ...rest
  } = base;
  // (what each one's file says of its atoms, frame by frame, by the names and residues the first has them in)
  const ofEach = (bp: Biopolymer): Biopolymer => {
    const files = each.map(({ m, f }) => ({ of: m.biopolymer ?? m.fileResidues, f }));
    const known = files.every(({ of }) => of?.entry && !of.entry.blank);
    return withEach(bp.entry && !known ? { ...bp, entry: { ...bp.entry, blank: true } } : bp, files.map(({ of, f }) => (of ? recordsIn(of, f) : {})));
  };
  const made: Molecule3D = {
    ...rest,
    ...(biopolymer ? { biopolymer: ofEach(biopolymer) } : {}),
    ...(fileResidues ? { fileResidues: ofEach(fileResidues) } : {}),
    atoms: base.atoms.map((a, k) => ({ ...a, x: xyz[0][3 * k], y: xyz[0][3 * k + 1], z: xyz[0][3 * k + 2] })),
    frames: xyz.slice(1),
    ...(energies.some(Number.isFinite) ? { energies } : {}),
    ...(names.some(Boolean) ? { frameNames: names } : {}),
    ...(failed.some(Boolean) ? { failed } : {}),
    ...(vibrations.some((p) => p.vibrations) ? { properties: vibrations } : {}),
    ...(calc ? { calc } : {}),
  };
  return motionsFitting([made])[0];
}
