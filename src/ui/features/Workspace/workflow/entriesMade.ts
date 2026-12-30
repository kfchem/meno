/**
 * What a run makes of a set's entries, and says of them: the record of one worked out, what is carried on to it and what is not, those it
 * refuses and why. What an entry is, and what it keeps, is `entries`', which a page reads, copies and saves a set by.
 */
import { copiesThere, COPIES_SAID } from "./copies";
import { geometryKey, type At, type Entry, type Property } from "../../../../lib/entry";
import { signedAlike } from "../utils/drawnLink";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import { isSkeleton, ordersUnknown } from "../utils/completeness";
import { motionsProperty } from "../utils/motions";
import { chainResidues } from "../../../../lib/chem/residueBonds";
import { aboveText, numberText } from "../../../../lib/calc/results";
import type { DrawnRecord, Model, Molecule3D, WorkflowSet } from "../store/types";
import { kindInfo, type StepKind } from "./kinds";
import { isOxygen } from "../../../../lib/chem/electrons";
import { fragmentsOf } from "../../../../lib/chem/fragments";
import { skeletonWhy } from "../../../../lib/chem/skeleton";
import { type Page, recordInputOf, anewOf, readSinceSaid, recordNumber, recordName, countOf, framesOf, type DrawnEntry, type SetEntry, type Kept, stableJson, type FrameMarks, calcFrame, imaginaryAt, THERMO_PROPERTIES, thermoOf, vibrationsOf, CALC_CARRIED, imaginaryOf, MENO_OWN, menoProperties, imaginaryProperties, MADE_FROM, FINISHED, ALWAYS_MENO } from "./entries";

/**
 * Where each structure a step numbered lies on the page, with what the step
 * said of it (Enumerate's: its record, `numberedRecord`): the middle of its atoms across, and
 * its lowest atom - where its number is shown under it - for each structure
 * member of the page's sets that has one, with the first of its atoms.
 */
export function numberedOn(page: Page, sets: readonly WorkflowSet[]): { key: string; atom: number; x: number; y: number; record: DrawnRecord }[] {
  const at = new Map(page.model.atoms.map((a) => [a.id, a]));
  return sets.flatMap((set) =>
    (set.members ?? []).flatMap((m) => {
      if (!("structure" in m) || recordNumber(m.record) == null) return [];
      const atoms = m.structure.flatMap((id) => (at.has(id) ? [at.get(id)!] : []));
      if (!atoms.length) return [];
      const xs = atoms.map((a) => a.x);
      return [{ key: `${set.id}:${m.structure[0]}`, atom: atoms[0].id, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: Math.min(...atoms.map((a) => a.y)), record: m.record! }];
    }),
  );
}

/**
 * `go`, once the identity of each of `models` - the drawings a step gives, each with its record - is known (`drawnHash`,
 * `placedRecord`): at once where each is, or is small enough to work out here; else once the worker has answered, so that the
 * drawing thread never works one out. Where none came, `go` all the same.
 */
export function whenDrawnKnown(models: readonly Model[], go: () => void): void {
  const inputs = models.map((m) => recordInputOf(m).input);
  if (inputs.every((input) => identityKnown(input))) return go();
  void identitiesAsked(inputs).then(go, go);
}
/** What a stale record says once a step has worked new values out of the structure as it is: those it had before the edit are gone still. */
export const TAKEN_AT_THE_EDIT = "the properties it had before the edit were taken away; those it has are of it as it is";

/** How what is made of a structure drawn names it in its lineage (`SetEntry.madeOf`): by its lasting id (`DrawnRecord.id`). */
export const structureLineage = (id: string): string => `structure:${id}`;

/**
 * Enumerate's record of a structure it made (docs/WORKFLOWS-FOUNDATION.md,
 * *R groups*): its number - its combination's place in the step's order,
 * from 1, kept whether it was made or set aside - and how it was made, in
 * words ("R1 = Me, R2 = OMe"), as its properties; and, where it was set
 * aside, why ("Same as 2"), as its status.
 */
export function numberedRecord(number: number, how: string, why?: string): DrawnRecord {
  return {
    properties: { number: { value: number, unit: "none", status: "computed" }, "made.how": { value: how, unit: "none", status: "computed" } },
    status: why ? { aside: why } : "done",
  };
}

/** How a record says its structure was made (`numberedRecord`), where it says. */
export function recordHow(r: DrawnRecord | undefined): string | undefined {
  const v = r?.properties?.["made.how"]?.value;
  return typeof v === "string" ? v : undefined;
}

/** Why a record's structure was set aside, where it was. */
export function recordWhy(r: DrawnRecord | undefined): string | undefined {
  const s = r?.status;
  return s && typeof s === "object" && "aside" in s ? s.aside : undefined;
}

/** The name given with the compound frame `f` of a molecule in 3D is of - by a list pasted, or a file - which it carries among its properties from the structure drawn it was made of (`recordName`): what names it where it has no name of its own (`nameOf`). */
export const nameGiven = (m: Pick<Molecule3D, "frames" | "properties">, f = 0): string | undefined =>
  m.properties?.length === framesOf(m) ? recordName({ properties: m.properties[f] }) : undefined;

/** A number as Meno writes one: an energy in kcal/mol as the chips write it ("1.89 kcal/mol"), else with all its digits and its unit. */
export function numberShown(n: { value: number; unit: string }): string {
  if (n.unit === "kcal/mol") return aboveText(n.value);
  return `${numberText(n.value)}${n.unit !== "none" ? ` ${n.unit}` : ""}`;
}

/** A set's count line, as its frame says it: how many of what it holds - and, of structures drawn more than the page shows (look `DRAWN_ON_PAGE`), how many it shows of how many - or that it is empty, not run yet, or not kept. */
export function countSaid(b: Pick<WorkflowSet, "notKept" | "made" | "number" | "chart" | "drawnCollection">, count: ReturnType<typeof countOf>, scheme: readonly string[] = []): string {
  // (a result set the file did not keep: how many it held; one kept out of the file from now on, said so;
  // a step's exit not run yet, so - not empty, which would say it ran and gave nothing - while it holds nothing: one copied
  // with what a run gave it says what it holds, as it shows it)
  return b.notKept && !count.entries
    ? `Not kept · ${b.notKept.count}`
    : !count.entries
    ? b.made && !b.made.holds
      ? "Not run yet"
      : "Empty"
    : count.holds === "table"
      ? plural(count.entries, "row")
    : count.holds === "number" && b.number
      ? numberShown(b.number)
    : count.holds === "chart"
      ? plural(count.entries, b.chart?.kind === "diagram" ? "level" : "point")
    : count.holds === "pictures"
      ? plural(count.entries, "picture")
      : count.holds === "structures"
        ? // (more than the page shows - look DRAWN_ON_PAGE - how many it shows of how many it holds)
          b.drawnCollection?.length && count.entries > b.drawnCollection.length
          ? `${(count.entries - b.drawnCollection.length).toLocaleString("en-US")} of ${plural(count.entries, "structure")} shown`
          : // (and what a drawn reaction in its frame says of them: schemeRoles)
            [plural(count.entries, "structure"), ...scheme].join(" \u00b7 ")
        : count.holds === "molecules"
          ? plural(count.compounds, "compound")
          : // (a conformer set: as its exit's chip and its step's line say it - "1,800 conformers of 3 compounds")
            `${plural(count.entries, "conformer", "conformers", true)} of ${plural(count.compounds, "compound")}`;
}

const plural = (n: number, one: string, many = `${one}s`, grouped = false) => `${grouped ? n.toLocaleString("en-US") : n} ${n === 1 ? one : many}`;

/**
 * The entries a step that needs whole molecules refuses, by their places:
 * the skeletons among them, each to its Failed exit, kind "refused", with
 * why - the rest run (lib/chem/skeleton `skeletonWhy`).
 */
export function skeletonEntries(kind: StepKind, entries: readonly SetEntry[]): number[] {
  return kindInfo(kind).whole ? entries.flatMap((e, i) => (e.skeleton ? [i] : [])) : [];
}

/**
 * Why a step of `kind` is not run on `entries`, where its plugin needs whole
 * molecules (KindInfo `whole`) and some came in as skeletons - their
 * hydrogens not there (lib/chem/skeleton): counted by molecule, and said
 * before anything is sent. None, where it may run.
 */
export function skeletonsRefused(kind: StepKind, entries: readonly SetEntry[]): string | null {
  if (!kindInfo(kind).whole) return null;
  const skeletons = new Set(entries.flatMap((e, i) => (e.skeleton ? [e.from ?? `#${i}`] : [])));
  return skeletons.size ? skeletonWhy(skeletons.size) : null;
}

/**
 * Why a step of `kind`, whose program is told a multiplicity (KindInfo `whole`), is not run on an entry none was given, or null: one with O2
 * in it. Its atoms' electrons count as a singlet's, all paired, and oxygen in its ground state is a triplet: never set in silence. Conformers of O2 alone are looked for as they come: it has one shape in
 * either state.
 */
export function spinUnsaidWhy(kind: StepKind, e: Pick<SetEntry, "atoms" | "bonds" | "charge" | "multiplicity" | "skeleton">): string | null {
  if (!kindInfo(kind).whole || e.skeleton || (Number.isInteger(e.multiplicity) && e.multiplicity! > 0) || (kind === "conformers" && e.atoms.length === 2)) return null;
  // (given a charge, two O alone are superoxide or another ion, not O2)
  if (e.charge && e.atoms.length === 2) return null;
  return fragmentsOf(e.atoms.length, e.bonds).some((of) => isOxygen(of.map((i) => e.atoms[i]))) ? "O2 has two unpaired electrons, which O=O does not say. Give its multiplicity with a Species step: 3 for its ground state, 1 for singlet oxygen" : null;
}

/**
 * Why a molecule's bond orders are not to be counted on, for values worked
 * out of every bond it has (kinds `givesValues`): they are not known, as its
 * own mark says it (utils/completeness `ordersUnknown`) - its file gave none
 * and none have been found; for a PDB entry, a ligand's, or its chains', which
 * no plugin finds and are given from the dictionary or with their hydrogens,
 * whatever was found of its ligands - or some were estimated from where its
 * atoms stand, which is a guess. None, where they are known: its file's,
 * found from its shape, given from a SMILES or from the dictionary.
 */
export function ordersNotKnownWhy(m: Molecule3D): string | null {
  if (ordersUnknown(m, false)) return "its bond orders are not known";
  if (m.biopolymer && ordersUnknown(m, chainResidues({ atoms: m.atoms, biopolymer: m.biopolymer }).length > 0)) return "the bond orders of its chains are not known";
  const estimated = m.bondOrders === "estimated" || Object.values(m.ligandOrders ?? {}).includes("estimated");
  return estimated ? "its bond orders are estimated from where its atoms stand" : null;
}

/**
 * Why a step that works values out of whole molecules (kinds `givesValues`)
 * works none out of this one: its bond orders are not to be counted on
 * (`ordersNotKnownWhy`), or its hydrogens, or some of them, are not in its
 * file (lib/chem/skeleton) - or both, said together, so that the chemist
 * mends both at once. Such an entry is set aside by name before anything is
 * sent, never counted as the molecule it is not, and the rest are worked out.
 */
export function notDescribedWhy(m: Molecule3D): string | null {
  const orders = ordersNotKnownWhy(m);
  const hydrogens = isSkeleton(m) ? "its hydrogens are not in its file" : null;
  return orders && hydrogens ? `${orders} and ${hydrogens}` : (orders ?? hydrogens);
}

/** What an entry's molecule knew of its bonds' orders and its hydrogens, as a molecule a step gives back keeps it: "Bond orders unknown" stays said over it. */
export function keptKnown(e: Pick<SetEntry, "bondOrders" | "wholeWithoutH">): Pick<Molecule3D, "bondOrders" | "wholeWithoutH"> {
  return { ...(e.bondOrders ? { bondOrders: e.bondOrders } : {}), ...(e.wholeWithoutH ? { wholeWithoutH: true as const } : {}) };
}

/** What entries all keep alike (`SetEntry.keep`), part by part: a part one of them keeps otherwise - the drawing it was made from, how it was made - is kept by none. */
export function keptAlike(g: readonly SetEntry[]): Kept {
  const out: Record<string, unknown> = {};
  // (which atoms are bonded to a ring's centre, or have their labels shown, is no list in an order: an entry renumbered has them in another)
  const sorted = (as: readonly number[]) => [...as].sort((a, b) => a - b);
  const listed = (k: Kept | undefined, part: keyof Kept): unknown => {
    if (part === "centres") return k?.centres?.map((c) => ({ metal: c.metal, atoms: sorted(c.atoms) })).sort((a, b) => a.metal - b.metal || a.atoms[0] - b.atoms[0]);
    const st = part === "stereo" ? k?.stereo : undefined;
    if (!st) return k?.[part];
    const set = (l: { atoms: readonly number[]; bonds: readonly number[] } | undefined) => l && { atoms: sorted(l.atoms), bonds: sorted(l.bonds) };
    return { ...st, chosen: set(st.chosen), shown: set(st.shown) };
  };
  for (const k of ["drawnFrom", "drawnAs", "stereo", "made", "centres"] as const) {
    const first = g[0]?.keep?.[k];
    // (signed whole or as before Meno said more: utils/drawnLink)
    if (k === "drawnAs") {
      const signed = signedAlike(g.map((e) => e.keep?.drawnAs));
      if (signed !== undefined) out[k] = signed;
    } else if (first !== undefined && g.every((e) => stableJson(listed(e.keep, k)) === stableJson(listed(g[0].keep, k)))) out[k] = first;
  }
  return out as Kept;
}

/**
 * The marks of a molecule made of these frames, in order (one each): why
 * each failed and its imaginary frequencies, a list each where any frame
 * has one; and that its marks did not read, where any frame's did. What
 * every place that makes a molecule of some frames or entries - a step's
 * results, rows of a set's table - gives it, so that no frame that is no
 * minimum, or not known to be one, comes out looking like one.
 */
export function marksOf(frames: readonly FrameMarks[]): Pick<Molecule3D, "failed" | "imaginary" | "marksUnread"> {
  return {
    ...(frames.some((f) => f.failed) ? { failed: frames.map((f) => f.failed ?? null) } : {}),
    // (each frame's as its calculation judged it - none, [], as well as some - null where none judged it)
    ...(frames.some((f) => Array.isArray(f.imaginary)) ? { imaginary: frames.map((f) => (Array.isArray(f.imaginary) ? f.imaginary : null)) } : {}),
    ...(frames.some((f) => f.marksUnread) ? { marksUnread: true as const } : {}),
  };
}

/** A molecule's own marks of frame `f` of `n` (`FrameMarks`). */
export const frameMarks = (m: Pick<Molecule3D, "failed" | "imaginary" | "marksUnread">, f: number, n: number): FrameMarks => ({
  ...(m.failed?.length === n && m.failed[f] ? { failed: m.failed[f] } : {}),
  ...(m.imaginary?.length === n && Array.isArray(m.imaginary[f]) ? { imaginary: m.imaginary[f]! } : {}),
  ...(m.marksUnread ? { marksUnread: true as const } : {}),
});

/**
 * What an entry's calculation read, as properties of its own: its
 * thermochemistry (`thermoOf`) and its vibrations (`vibrationsOf`), their
 * displacements with three decimals (utils/motions `motionsKept`), at its
 * geometry - what a conformer carries, frame by frame, where its molecule
 * cannot keep each conformer's calculation (run `moleculesOf`).
 */
export function calcProperties(e: SetEntry): Record<string, Property> {
  const at: At = { geometry: geometryKey(e.xyz), ...(e.calc?.solvation ? { solvent: e.calc.solvation } : {}) };
  const { vibrations, modes } = vibrationsOf(e, at);
  return { ...thermoOf(e, at.geometry), ...(vibrations ? { vibrations } : {}), ...(modes ? { modes: motionsProperty(modes) } : {}) };
}

/**
 * A frame's own vibrations, as a molecule made of some frames of it keeps
 * them: those it carries, else its calculation's where that is of this frame.
 * Nothing where none were worked out for it.
 */
export function vibrationsAt(m: Molecule3D, f: number): Record<string, Property> {
  const n = framesOf(m);
  const own = m.properties?.length === n ? m.properties[f] : undefined;
  if (own?.vibrations) return { vibrations: own.vibrations, ...(own.modes ? { modes: own.modes } : {}) };
  if (!m.calc?.results || f !== calcFrame(m, n)) return {};
  const xyz = f === 0 ? m.atoms.flatMap((a) => [a.x, a.y, a.z]) : m.frames![f - 1];
  const { vibrations, modes } = calcProperties({ compound: 0, number: 1, atoms: m.atoms, bonds: m.bonds, xyz, calc: m.calc });
  return { ...(vibrations ? { vibrations } : {}), ...(modes ? { modes } : {}) };
}

/** An entry without what it carries of a calculation (`CALC_CARRIED`): of a geometry it is no longer at, or one a new calculation reads again. */
export function withoutCarried(e: SetEntry): SetEntry {
  if (!e.properties || !CALC_CARRIED.some((k) => k in e.properties!)) return e;
  const { properties, ...rest } = e;
  const left = Object.fromEntries(Object.entries(properties).filter(([k]) => !CALC_CARRIED.includes(k)));
  return Object.keys(left).length ? { ...rest, properties: left } : rest;
}

/**
 * An entry's free energy G: its calculation's (`thermoOf`), else one it
 * carries (`calcProperties`) - only one of its geometry, worked out, a
 * finite number in hartrees. None where it has none.
 */
export function freeEnergyOf(e: SetEntry): Property | undefined {
  const geometry = geometryKey(e.xyz);
  const p = thermoOf(e, geometry)["thermo.free-energy"] ?? e.properties?.["thermo.free-energy"];
  if (!p || p.status !== "computed" || p.unit !== "Eh" || typeof p.value !== "number" || !Number.isFinite(p.value)) return undefined;
  return p.at?.geometry == null || p.at.geometry === geometry ? p : undefined;
}

/**
 * What was found of frame `f` of a molecule a set holds, beyond what its
 * table's own columns say - its energy, name and number (workflow/setTable):
 * its properties as its entry record has them (`entryOfSet`) - its own, a
 * model's or a step's, and what it carries of its calculation - with its
 * calculation's thermochemistry and how many imaginary frequencies it has.
 * Read off the molecule itself, no entry made of it: a set's table opens
 * on every entry at once. `key` is its geometry's (lib/entry
 * `geometryKey`), asked for only where one of them is of a geometry.
 */
export function foundOf(m: Molecule3D, f: number, key: () => string): Record<string, Property> {
  const n = framesOf(m);
  const properties = m.properties?.length === n ? m.properties[f] : undefined;
  const calc = m.calc && f === calcFrame(m, n) ? m.calc : undefined;
  const e = { calc, properties, imaginary: imaginaryAt(m, f, n) };
  const at = (): At => ({ geometry: key(), ...(calc?.solvation ? { solvent: calc.solvation } : {}) });
  return {
    ...Object.fromEntries(Object.entries(properties ?? {}).filter(([k]) => k !== "modes" && (!MENO_OWN.has(k) || CALC_CARRIED.includes(k)))),
    ...(calc?.results?.some((r) => (THERMO_PROPERTIES as readonly string[]).includes(r.id)) ? thermoOf(e, key()) : {}),
    ...(imaginaryOf(e) === "not computed" ? {} : imaginaryProperties(e, at())),
  };
}

/**
 * The values of the structure one was made from, as that one's (`made_from.nll`): its own, and what it carried of
 * one it was made from in turn, as it is - one level, still of the structure it was made from, at a remove - its
 * own over them; never which of how many it was (`made`).
 */
export function madeFrom(record: DrawnRecord | undefined): [string, Property][] {
  const had = Object.entries(record?.properties ?? {});
  return [
    ...had.filter(([name]) => name.startsWith(MADE_FROM)),
    ...had.filter(([name]) => !name.startsWith(MADE_FROM) && name !== "made").map(([name, p]): [string, Property] => [`${MADE_FROM}${name}`, p]),
  ];
}

/**
 * A structure drawn as an entry record (lib/entry) reads it - by Filter,
 * and as a table of structures (flow `structuresAsTable`) - by `id`: its
 * record's properties, what it was made from and its status, its drawing
 * no part of it (no structure, no geometry); and Meno's `state` of it:
 * "failed: <why>" where its record says it failed; that it is read
 * otherwise since, where a value it holds is of another reading of it
 * (`anewOf`); else finished (one an earlier step set aside - the same as
 * another - is no failure).
 */
export function drawnAsEntry(e: DrawnEntry, id: string): Entry {
  const status = e.record?.status;
  const anew = anewOf(e.record);
  const state = typeof status === "object" && "failed" in status ? `failed: ${status.failed}` : anew ? readSinceSaid(anew) : FINISHED;
  return {
    id,
    from: e.record?.from ?? [],
    structure: { atoms: [], bonds: [] },
    geometry: { kind: "none" },
    species: null,
    properties: { ...e.record?.properties, state: { value: state, unit: "none", status: "computed" } },
    status: status ?? "done",
  };
}
/**
 * The condition that keeps only the entries that are results to stand on, as a Filter is given it (`entryState`):
 * here, beside `FINISHED`, so that it is made once that is - never, across an import cycle, before it ("state = undefined").
 */
export const STATE_FINISHED = `state = ${FINISHED}`;

/** The properties an entry carries of its own under names Meno gives its own (`menoProperties`), which its entry record reads as Meno's: none, mostly. */
export function shadowedIn(e: SetEntry): string[] {
  if (!e.properties) return [];
  const own = menoProperties(e);
  return Object.keys(e.properties).filter((k) => k in own || ALWAYS_MENO.includes(k));
}

/** Why a step that weighs a set's frames as one compound's conformers - Populations, Ensemble - refuses those of a structure of several parts, each searched alone (`SetEntry.partsAlone`): one part varied at a time, the rest at their lowest, its shares would be of nothing. */
export const PARTS_ALONE_REFUSED = "A structure of several parts, each searched alone: each part's conformers are its own, and no shares of the whole are given";

/** Why entries are not weighed as one compound's conformers - by Populations, by Ensemble: each part of theirs searched alone, or copies of one conformer among them (workflow/copies) - measured here, where the page has not yet. None where they are. */
export const notWeighed = (entries: readonly SetEntry[]): string | null => (entries.some((e) => e.partsAlone) ? PARTS_ALONE_REFUSED : copiesThere(entries) ? COPIES_SAID : null);

/** Entries that were weighed (`notWeighed`): no copy among them, so none marked. */
export const weighedOnce = (entries: readonly SetEntry[]): SetEntry[] =>
  entries.map((e) => {
    if (!e.mayHoldCopies) return e;
    const { mayHoldCopies: _asked, ...once } = e;
    return once;
  });
