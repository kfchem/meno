/**
 * A step's entry with its atoms in another order, all that names them by
 * number gone along (docs/WORKFLOWS.md, *As conformers*; docs/STRUCTURE-STEPS.md,
 * *Atom map*): the one way every step that renumbers an entry does it, so
 * that nothing it keeps per atom stays behind on what are now other atoms.
 */
import { geometryKey, type Property } from "../../../../lib/entry";
import { orderedAs, orderedInTurns, type Known, type Ordered, type Placed } from "../../../../lib/chem/atomOrder";
import type { ParsedAtom, ParsedBond } from "../../../../lib/chem/molecule";
import { renumberedEntry } from "../../../../lib/steps/reaction";
import { keyNow, NUMBERING, oneNumbering, OWN_NUMBERING } from "../../../../lib/steps/numbering";
import { convergedOf } from "./converged";
import { CALC_CARRIED, calcRenumbered, compoundLetter, entryOfSet, keptRenumbered, numberingKey, numberingOf, setEntryOfEntry, type SetEntry } from "./entries";

const pairOf = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/**
 * `was` with its atoms in `order` (`order[i]` its atom that is atom `i`
 * now, from 0): the same structure at the same places, so that all it held
 * is kept - its energy, its imaginary frequencies, its marks, how many it
 * stands for, its charge and spin, its lineage - and what names atoms by
 * number is renumbered with them: its properties (a list by atom, a
 * vibration's modes, restraints and where they were first held, a measure's
 * name), its stereo elements and labels, the drawing's atom each is, its
 * bonds to ring centres, the atoms its mirror image swaps, those a run held.
 * Its calculation's results as numbered now, but those that cannot be and
 * the files they were read from, numbered as it was (`leftBehind`); its
 * thermochemistry and its vibrations' frequencies its own properties, of its
 * geometry however it is numbered. Its bonds written as `bonds` - the same
 * pairs, as another entry of its compound has them: either Kekule structure
 * of a ring, a charge drawn on one atom or another - where given, its atoms'
 * charges as `atoms` then. Why not, where `order` is not each of its atoms
 * once.
 */
export function entryRenumbered(was: SetEntry, order: readonly number[], written?: { atoms: readonly ParsedAtom[]; bonds: readonly ParsedBond[] }): { entry: SetEntry; leftBehind: boolean } | { failed: string } {
  const r = renumberedEntry(entryOfSet(was, ""), order, "");
  if ("failed" in r) return r;
  const made = setEntryOfEntry(r, { compound: was.compound, number: was.number }, was);
  if (!made) return { failed: "It has no single geometry in 3D." };
  const now = new Array<number>(order.length);
  order.forEach((j, at) => (now[j] = at));
  const { xyz } = made;
  const from = written?.atoms ?? order.map((j) => was.atoms[j]);
  const bonds = (written?.bonds ?? made.bonds).map((b) => ({ ...b }));
  const bondAt = new Map(bonds.map((b, i) => [pairOf(b.a1, b.a2), i]));
  const bondNow = was.bonds.map((b) => bondAt.get(pairOf(now[b.a1], now[b.a2])) ?? -1);
  // (its vibrations' displacements where it carries them itself: a calculation it keeps has its own, renumbered below)
  const carried = Object.fromEntries(CALC_CARRIED.flatMap((key) => (r.properties[key] && (key !== "modes" || was.properties?.modes) ? [[key, r.properties[key]]] : [])));
  const properties = { ...made.properties, ...carried };
  const converged = convergedOf(was);
  const ran = was.calc ? calcRenumbered(was.calc, order) : undefined;
  // (a pair's other end and a guess's sides are a step's own, of one run: none of them renumbered here)
  const { properties: _p, calc: _c, keep: _k, stereo: _s, mirror: _m, converged: _v, end: _e, sides: _i, paired: _d, ...held } = was;
  return {
    entry: {
      ...held,
      atoms: from.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })),
      bonds,
      xyz,
      ...(Object.keys(properties).length ? { properties } : {}),
      ...(ran ? { calc: ran.calc } : {}),
      ...(was.keep ? { keep: keptRenumbered(was.keep, order, now, bondNow) } : {}),
      ...(r.stereo ? { stereo: r.stereo } : {}),
      ...(was.mirror ? { mirror: order.map((j) => now[was.mirror![j]]) } : {}),
      ...(converged
        ? {
            converged: {
              ...converged,
              geometry: geometryKey(xyz),
              ...(converged.held ? { held: converged.held.map((a) => now[a]) } : {}),
              ...(converged.rows ? { rows: converged.rows.map((row) => ({ ...row, atoms: row.atoms.map((a) => now[a]) })) } : {}),
            },
          }
        : {}),
    },
    leftBehind: !!ran?.leftBehind,
  };
}

/**
 * `e`, numbered anew in `references`' numbering - by Atom map, by As
 * conformers as its compound's first - with its numbering said (lib/steps
 * `NUMBERING`): the one it had (`was`'s) and, after it, this one - the
 * references by name and by the key of the numbering they are in, so that
 * two references of one compound number alike, and two of different
 * compounds never do. One reference's key is the one its own numbering says
 * now: numbered as a reference itself in a reactant's numbering - a
 * product's conformer as that product - an entry is in the reactant's
 * numbering too, atom for atom. Several together, the key of their atoms
 * and bonds. A label: it rides on as an ID does. The restraints it carries,
 * renumbered with it, are in this numbering now, where they were in its own;
 * those of another numbering, which name no atoms of it, stay as they were.
 */
export function numberedAnew(e: SetEntry, was: SetEntry, references: readonly SetEntry[]): SetEntry {
  const n = was.properties?.[NUMBERING];
  const before = n?.status === "computed" && typeof n.value === "string" ? n.value : null;
  const key = (references.length === 1 ? keyNow(numberingOf(references[0])) : null) ?? numberingKey(references);
  const now = `as ${references.map((r) => r.name ?? `${compoundLetter(r.compound)} #${r.number}`).join(" + ")} (${key})`;
  const label = before ? `${before}, then ${now}` : now;
  const properties: Record<string, Property> = { ...e.properties, [NUMBERING]: { value: label, unit: "none", status: "computed", label: true } };
  const [had, has] = [was.properties?.restraints?.value, properties.restraints?.value];
  if (typeof had === "object" && "restraints" in had && typeof has === "object" && "restraints" in has)
    properties.restraints = { ...properties.restraints, value: oneNumbering(had.numbering ?? OWN_NUMBERING, numberingOf(was)) ? { ...has, numbering: label } : had };
  return { ...e, properties };
}

/** An entry as its atoms are matched with another's (lib/chem/atomOrder): each at its own places. */
export const entryPlaced = (e: SetEntry): Placed => ({ atoms: e.atoms.map((a, i) => ({ ...a, x: e.xyz[3 * i], y: e.xyz[3 * i + 1], z: e.xyz[3 * i + 2] })), bonds: [...e.bonds] });

/** The centres and axes an entry's stereo names, told by their hand too where another's atoms are matched with its. */
function knownOf(e: SetEntry): Known {
  const elements = e.stereo?.perceived ? e.stereo.elements.filter((s) => s.specified) : [];
  return { centres: elements.filter((s) => s.kind === "centre").map((s) => s.atoms[0]), axes: elements.filter((s) => s.kind === "axis").map((s) => s.atoms) };
}

/** How another entry's atoms are matched with `first`'s (lib/chem/atomOrder `orderedAs`). */
export const orderedLike = (first: SetEntry) => orderedAs(entryPlaced(first), knownOf(first));

/** What came of matching a compound's entries, or a joined set's frames, with the first (lib/chem/atomOrder `Ordered`): how many had atoms put in its order; how many of these could lie nearer (`cut`), and how many would with a metal's ligands the other way round (`kept`); how many are left as listed, no order of theirs standing as the first (`unlike`). */
export type Matched = { moved: number; cut: number; kept: number; unlike: number };
export const noneMatched = (): Matched => ({ moved: 0, cut: 0, kept: 0, unlike: 0 });

/** One more matched, counted. */
export function countMatched(all: Matched, one: Ordered): void {
  if ("why" in one) return;
  if (one.order.some((j, k) => j !== k)) all.moved++;
  if (one.cut) all.cut++;
  if (one.kept) all.kept++;
  if (one.unlike) all.unlike++;
}

/**
 * What is said of them besides how many were put in the first's order, for
 * nothing where nothing is to be: those whose equal atoms - a methyl's
 * hydrogens, like parts - can be matched in more ways than were tried, each
 * matched right though not surely as near as it can lie; those that lie
 * nearer with the ligands round a metal the other way round, each kept as
 * it stands; and those listed as the first already that no order has
 * standing as it.
 */
export function matchedSaid(m: Matched, one = "entry", several = "entries"): string[] {
  const has = (n: number) => `${n} ${n === 1 ? `${one} has` : `${several} have`}`;
  const first = (n: number) => `${n === 1 ? "its" : "their"} compound's first`;
  return [
    ...(m.cut ? [`${has(m.cut)} too many ways to match equal atoms to try them all: a nearer one could be missed`] : []),
    ...(m.kept ? [`${m.kept} ${m.kept === 1 ? one : several} would lie nearer ${first(m.kept)} with a metal's ligands the other way round: kept as ${m.kept === 1 ? "it stands" : "they stand"}`] : []),
    ...(m.unlike ? [`${has(m.unlike)} a centre or double bond the other way round than ${first(m.unlike)}: atoms left as listed`] : []),
  ];
}

/** `turns`, each over saying `at`. */
function* sayingAt<T>(at: number, turns: Generator<void, T>): Generator<number, T> {
  for (;;) {
    const turn = turns.next();
    if (turn.done) return turn.value;
    yield at;
  }
}

/** One compound's entries in its first's order, or which cannot be, and why (`asFirstInTurns`). */
export type AsFirst = { entries: SetEntry[]; matched: Matched } | { at: number; why: string };

/** `asFirstInTurns`, done at once. */
export const asFirst = (entries: readonly SetEntry[]) => asFirstInTurns(entries, () => false).next().value as AsFirst;

/**
 * One compound's entries, each with its atoms in the first's order
 * (lib/chem/atomOrder `orderedAs`), so that they can be the frames of one
 * molecule: one in that order already as it came; another renumbered
 * (`entryRenumbered`, `numberedAnew`), its atoms and bonds written as the
 * first's; and what came of it, counted (`matched`, `matchedSaid`). Or the
 * first of them (`at`, its place) whose order
 * is not certain, and why. In turns: where its turn is up (`due`), how
 * many it has been through.
 */
export function* asFirstInTurns(entries: readonly SetEntry[], due: () => boolean): Generator<number, AsFirst> {
  const [first] = entries;
  const ordered = entries.length > 1 ? orderedInTurns(entryPlaced(first), knownOf(first)) : null;
  const out = [first];
  const matched = noneMatched();
  for (const [i, e] of entries.entries()) {
    if (!i) continue;
    if (due()) yield i;
    // (one of a thousand atoms can take many turns: the page goes on, and Stop is heeded, inside it too)
    const found = yield* sayingAt(i, ordered!(entryPlaced(e), due));
    if ("why" in found) return { at: i, why: found.why };
    countMatched(matched, found);
    if (found.order.every((j, k) => j === k)) {
      out.push(e);
      continue;
    }
    const own = entryRenumbered(e, found.order, first);
    if ("failed" in own) return { at: i, why: own.failed };
    out.push(numberedAnew(own.entry, e, [first]));
  }
  return { entries: out, matched };
}
