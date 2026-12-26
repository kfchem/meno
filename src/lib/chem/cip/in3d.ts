/**
 * R and S, E and Z of a molecule in 3D, by Meno's own reading of the CIP
 * rules (docs/CIP.md), its configurations read from where its atoms are.
 * Its units are the drawing's: Meno's candidates (lib/chem/perception/stereo/candidates
 * `candidates`) of the molecule with its plain hydrogens counted on the atoms
 * they are on (lib/chem/perception/fold `hydrogensFolded`) - never the toolkit's
 * list of which atoms are centres. Each centre of four groups and each double
 * bond is given a configuration by its places (lib/chem/perception/stereo/from3d
 * `clearlyConfiguredFrom`), each centre of three and a lone pair by its pyramid
 * (lib/chem `lonePairsIn3d`). The CIP's own ranking decides which of them have
 * a descriptor at all: a CH(CH3)2's two methyls are alike.
 */
import { boundThrough } from "../heldIn3d";
import type { IdentityInput } from "../identity";
import { lonePairsIn3d } from "../lonePairsIn3d";
import { metal } from "../perception/elements";
import { hydrogensFolded, plainHydrogenAtoms } from "../perception/fold";
import { candidates, CANDIDATE_WHY, NOT_CANDIDATE, notCandidate } from "../perception/stereo/candidates";
import { clearlyConfiguredFrom, runsFrom3d, type Place } from "../perception/stereo/from3d";
import type { Axial, Cumulated } from "../perception/stereo/types";
import { cipLabels } from "./index";

/**
 * A molecule in 3D as this reads it: its atoms, its bonds by their atoms' numbers from 0, and its places (x, y, z for each atom, in its
 * order). `hs`: how many hydrogens an atom has that are no atoms of the molecule's own - of one whose hydrogens are not there
 * (../skeleton `skeletonHydrogens`): a CH's carbon is then a centre by where its three others stand.
 */
export type In3d = { atoms: readonly { el: string; charge?: number; isotope?: number; hs?: number }[]; bonds: readonly { a1: number; a2: number; order: number }[]; xyz: readonly number[] };

/**
 * Why a unit of a molecule in 3D has no descriptor: its places give it no sense clearly (`flat`) - a centre's groups nearly in a plane, a
 * double bond's or an odd cumulene's two ends turned nearly a right angle (stereo/geometry `CLEAR_CENTRE`, `CLEAR_TURN`), an allene's two
 * ends' groups nearly in one plane (stereo/from3d `FLAT_ALLENE`); an N that exchanges its H (`exchanges`); or the CIP's own why - the
 * structure too large to work out, a group it depends on not told apart. Never for an atom or a bond that is no unit: two of its groups alike.
 */
export type In3dWhy = "flat" | "exchanges" | "large" | "unsure" | "open";

/** What a molecule in 3D says of its configurations (`cipIn3d`): each unit's descriptor, by atom and bond number - and, of a unit with none, why. */
export type In3dLabels = { atoms: Record<string, string>; bonds: Record<string, string>; said?: { atoms: Record<string, In3dWhy>; bonds: Record<string, In3dWhy> } };

/**
 * A molecule in 3D with the configurations its places give it, by its own atom and bond numbers, every hydrogen an atom: each centre's and
 * each double bond's as `input` holds them, its allenes' axes and odd cumulenes - each only where its places show it clearly
 * (stereo/from3d `clearlyConfiguredFrom`), for another shape of the same molecule may else show the other. And what may be without one: the
 * centres (`centres`) and double bonds (`doubles`) that could have one, the allenes nearly in one plane (`flatAxes`), the odd cumulenes
 * turned nearly a right angle (`turnedRuns`), and the N's that exchange their H (`exchanging`): `unreadIn3d` says which of them are units.
 * A bond to an atom of a ring or chain bound to a metal through all of them (../heldIn3d `boundThrough`) is none of that atom's four, nor beside its double
 * bond: a ferrocene's ring carbons are no centres.
 * An atom of a ring or a chain that lies flat on a metal is no centre: the metal stands over its plane, whatever the metal.
 * What the CIP names (`cipIn3d`), and what a drawing of the molecule is laid out from (lib/chem/drawingFrom3d), one reading.
 */
export function configuredIn3d(m: In3d) {
  const bound = new Set(boundThrough(m.atoms, m.bonds).flatMap((r) => r.bonds));
  // (its own bonds, by their numbers in the molecule: `own`)
  const own = m.bonds.flatMap((_, k) => (bound.has(k) ? [] : [k]));
  const its = own.map((k) => m.bonds[k]);
  const around = neighboursOf(m.atoms.length, its);
  const places = placesOf(m);
  const bonds = its.map((b) => ({ a: b.a1, b: b.a2, order: b.order }));
  const atoms = m.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) }));
  // (the units, as the drawing's: the candidates of the molecule with its plain hydrogens folded, by this molecule's atom and bond numbers)
  const graph = { atoms, bonds };
  const plain = plainHydrogenAtoms(graph);
  const keptAtoms = atoms.flatMap((_, i) => (plain[i] ? [] : [i]));
  const keptBonds = bonds.flatMap((b, k) => (plain[b.a] || plain[b.b] ? [] : [k]));
  const folded = hydrogensFolded(graph);
  const found = candidates(folded);
  // (a centre of four groups - a protonated amine's N held as its amine's among them - or of three and a lone pair)
  const centres = (lonePair: boolean) => found.flatMap((c) => (c.kind === "centre" && (c.why === CANDIDATE_WHY.lonePair) === lonePair ? [keptAtoms[c.at]] : []));
  const [four, three] = [centres(false), centres(true)];
  const doubles = found.flatMap((c) => (c.kind === "bond" ? [keptBonds[c.at]] : []));
  // (a protonated amine's N whose amine's N turns over is none: it gives its H up and takes one back - but where, given either sense,
  //  the CIP names it, its card says why it has none)
  const exchanging = keptAtoms.filter((i, k) => around[i].length + atoms[i].hs === 4 && atoms[i].el === "N" && notCandidate(folded, { kind: "centre", at: k }) === NOT_CANDIDATE.ammonium);
  const read = clearlyConfiguredFrom(bonds, places, four, doubles, plain.map((h, i) => h || metal.has(atoms[i].el)));
  const { read: pyramids, flat: flatPyramids } = lonePairsIn3d(m.atoms, its, m.xyz, three);
  // (a metal two of an atom's others have too: where the atom lies flat among those others, or its own hydrogen is not there to say, it is
  //  an atom of a ring or a chain bound face-on, no centre)
  const faceOn = (i: number) => around[i].some((x) => metal.has(atoms[x].el) && around[i].filter((y) => around[y].includes(x)).length > 1);
  const tetra = new Map<number, { neighbours: number[]; volume: 1 | -1 }>();
  for (const c of read.centres) if (!atoms[c.atom].hs || !faceOn(c.atom)) tetra.set(c.atom, { neighbours: withCounted(atoms[c.atom], c.neighbours), volume: c.sense });
  for (const [a, t] of pyramids) tetra.set(a, t);
  const stereo = new Map(read.doubles.map((d) => [own[d.bond], { refs: d.ends, cis: d.cis }]));
  const { axes, cumulated, shownOn, flat, turned } = runsFrom3d(around, its, places, atoms);
  const input: IdentityInput = {
    atoms: atoms.map((a, i) => ({ ...a, ...(tetra.has(i) ? { tetra: tetra.get(i)! } : {}) })),
    bonds: m.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: bound.has(k) ? 1 : b.order, ...(stereo.has(k) ? { stereo: stereo.get(k)! } : {}) })),
    ...(axes.length ? { axes } : {}),
    ...(cumulated.length ? { cumulated } : {}),
  };
  const shown = <T extends { shownOn: number }>(runs: readonly T[]) => runs.map((x) => ({ ...x, shownOn: own[x.shownOn] }));
  return {
    input, around, own, centres: [...four.filter((i) => tetra.has(i) || !faceOn(i)), ...flatPyramids.keys()], doubles: doubles.map((k) => own[k]), exchanging, tetra, stereo,
    shownOn: { axes: shownOn.axes.map((k) => own[k]), cumulated: shownOn.cumulated.map((k) => own[k]) }, flatAxes: shown(flat), turnedRuns: shown(turned),
  };
}

/** Each atom's neighbours among `n`, by the bonds given. */
function neighboursOf(n: number, bonds: In3d["bonds"]): number[][] {
  const around: number[][] = Array.from({ length: n }, () => []);
  for (const b of bonds) {
    around[b.a1]?.push(b.a2);
    around[b.a2]?.push(b.a1);
  }
  return around;
}

/** Each atom's place, by its number. */
const placesOf = (m: In3d): Record<number, Place> => Object.fromEntries(m.atoms.map((_, i) => [i, [m.xyz[3 * i], m.xyz[3 * i + 1], m.xyz[3 * i + 2]]]));

/** A centre's neighbours with the one hydrogen counted on it last, as a drawing holds it (-1). */
const withCounted = (a: { hs: number }, neighbours: readonly number[]): number[] => [...neighbours, ...(a.hs === 1 ? [-1] : [])];

/**
 * The units of a molecule in 3D its places leave without a sense (`configuredIn3d`), and the N's that exchange their H: those that are units,
 * for given either sense the CIP names them - each given one for the asking, never shown. Centres and N's by atom, double bonds by bond, and
 * allenes (`axes`) and odd cumulenes (among the double bonds) by the first double bond of their run, where their label would be.
 */
export function unreadIn3d({ input, around, own, centres, doubles, exchanging, tetra, stereo, flatAxes, turnedRuns }: ReturnType<typeof configuredIn3d>): { centres: number[]; exchanging: number[]; doubles: number[]; axes: number[] } {
  const flat = [...centres.filter((i) => !tetra.has(i)), ...exchanging];
  const open = doubles.filter((i) => !stereo.has(i));
  if (!flat.length && !open.length && !flatAxes.length && !turnedRuns.length) return { centres: [], exchanging: [], doubles: [], axes: [] };
  const { axes = [], cumulated = [] } = input;
  const asked: IdentityInput = {
    ...input,
    ...(axes.length + flatAxes.length ? { axes: [...axes, ...flatAxes.map((x) => ({ atoms: x.atoms, refs: x.refs, sense: 1 as const }))] } : {}),
    ...(cumulated.length + turnedRuns.length ? { cumulated: [...cumulated, ...turnedRuns.map((x) => ({ atoms: x.atoms, refs: x.refs, cis: true }))] } : {}),
    atoms: input.atoms.map((a, i) => (flat.includes(i) ? { ...a, tetra: { neighbours: withCounted({ hs: a.hs ?? 0 }, around[i]), volume: 1 as const } } : a)),
    // (a metal's bonds to a ring's atoms left out: with them there is no telling the ranks of the groups beyond the ring)
    bonds: own.map((i) => {
      const b = input.bonds[i];
      if (!open.includes(i)) return b;
      const na = around[b.a].find((x) => x !== b.b);
      const nb = around[b.b].find((x) => x !== b.a);
      return na != null && nb != null ? { ...b, stereo: { refs: [na, nb] as [number, number], cis: true } } : b;
    }),
  };
  const t = cipLabels(asked, { centres: flat, bonds: open.map((i) => own.indexOf(i)), axes: flatAxes.map((_, k) => axes.length + k), cumulated: turnedRuns.map((_, k) => cumulated.length + k) });
  const named = (v: unknown) => !!v && typeof v === "object" && "label" in v;
  // (a centre that a small ring ties to another, given one sense, may stand as it cannot beside that one: it is asked the other way round too)
  const turned = (i: number): IdentityInput => ({ ...asked, atoms: asked.atoms.map((a, k) => (k === i && a.tetra ? { ...a, tetra: { ...a.tetra, volume: -1 as const } } : a)) });
  const units = flat.filter((i) => named(t.centres.get(i)) || named(cipLabels(turned(i), { centres: [i], bonds: [], axes: [], cumulated: [] }).centres.get(i)));
  return {
    centres: units.filter((i) => !exchanging.includes(i)),
    exchanging: units.filter((i) => exchanging.includes(i)),
    doubles: [...open.filter((i) => named(t.bonds.get(own.indexOf(i)))), ...turnedRuns.flatMap((x, k) => (named(t.cumulated.get(cumulated.length + k)) ? [x.shownOn] : []))],
    axes: flatAxes.flatMap((x, k) => (named(t.axes.get(axes.length + k)) ? [x.shownOn] : [])),
  };
}

/**
 * Each centre's R, S, r or s and each double bond's E or Z, by atom and bond number: those that have one; and of each unit that has none
 * though it is one, why (`said`): its places showing none clearly, an N that exchanges its H, or the CIP's why.
 */
export function cipIn3d(m: In3d): In3dLabels {
  const configured = configuredIn3d(m);
  const { input, tetra, stereo, shownOn } = configured;
  const { axes = [], cumulated = [] } = input;
  const r = cipLabels(input, { centres: [...tetra.keys()], bonds: [...stereo.keys()], axes: axes.map((_, k) => k), cumulated: cumulated.map((_, k) => k) });
  const labels = (of: Map<number, unknown>) => Object.fromEntries([...of].flatMap(([k, v]) => (v && typeof v === "object" && "label" in v ? [[String(k), String(v.label)]] : [])));
  // (an allene's axis and an odd cumulene's shown on the first double bond of its run, as the drawing shows them: Ra or Sa, E or Z)
  const runs: Record<string, string> = {};
  for (const [k, v] of r.axes) if ("label" in v && AXIS_SHOWN[v.label]) runs[String(shownOn.axes[k])] = AXIS_SHOWN[v.label]!;
  for (const [k, v] of r.cumulated) if ("label" in v) runs[String(shownOn.cumulated[k])] = v.label;
  // (a unit with no descriptor, said why: the CIP's own why - but none for one whose groups are alike, which is no unit)
  const said = { atoms: {} as Record<string, In3dWhy>, bonds: {} as Record<string, In3dWhy> };
  const why = (v: unknown): In3dWhy | null => (v && typeof v === "object" && "why" in v && v.why !== "alike" ? (v.why as In3dWhy) : null);
  for (const [k, v] of r.centres) if (why(v)) said.atoms[String(k)] = why(v)!;
  for (const [k, v] of r.bonds) if (why(v)) said.bonds[String(k)] = why(v)!;
  const unread = unreadIn3d(configured);
  for (const i of unread.centres) said.atoms[String(i)] = "flat";
  for (const i of unread.exchanging) said.atoms[String(i)] = "exchanges";
  for (const i of [...unread.doubles, ...unread.axes]) said.bonds[String(i)] = "flat";
  const anySaid = Object.keys(said.atoms).length + Object.keys(said.bonds).length > 0;
  return { atoms: labels(r.centres), bonds: { ...labels(r.bonds), ...runs }, ...(anySaid ? { said } : {}) };
}

/** Each allene's axis and each odd cumulene's cis or trans of a molecule in 3D, read from where its atoms are (perception/stereo/from3d `runsFrom3d`), by atom number. */
export function runsIn3dOf(m: In3d): { axes: Axial[]; cumulated: Cumulated[] } {
  const { axes, cumulated } = runsFrom3d(neighboursOf(m.atoms.length, m.bonds), m.bonds, placesOf(m), m.atoms);
  return { axes, cumulated };
}

/** An axis's descriptor as the page shows it (docs/CIP.md, *Axes*): M is Ra, P is Sa. */
const AXIS_SHOWN: Record<string, string | undefined> = { M: "Ra", P: "Sa", m: "ra", p: "sa" };
