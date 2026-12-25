import { readSmiles, type SmilesRead } from "../../../../lib/chem/smiles";
import { pageCounts } from "../../../../lib/chem/smilesCounts";
import { metal } from "../../../../lib/chem/perception/elements";
import { pairedAsDrawn } from "../../../../lib/chem/perception/lonePairs";
import { plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import { partsOf } from "../../../../lib/chem/perception/parts";
import { candidates } from "../../../../lib/chem/perception/stereo/candidates";
import { groupsAlike, identity, type IdentityInput } from "../../../../lib/chem/identity";
import type { Radical } from "../../../../lib/chem/perception/hydrogens";
import { layout2D, type Layout2D } from "../../../../lib/layout/engine";
import type { LayoutInput } from "../../../../lib/layout/perceive";
import { bondChem } from "../../../../lib/chem/molecule";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { emptyWorkspaceDocument, relayout } from "../document";
import type { Model } from "../store/types";
import { OverlapsRefused, relayoutFrom } from "../chem/engineLayout";
import { layOut } from "../chem/layOut";

/**
 * A SMILES drawn as Meno's engine draws it, as a drawing on the page: its
 * atoms (ids from 1, in the SMILES's order), each with its charge and mass
 * number, the H's it writes on an atom where they are not those the page
 * counts there ([NH3] or [OH2] on a metal, [BH3]: its valence, as a file
 * sets one; an H-phosphonate's [PH](=O) none, the page counting that H), its
 * bonds Kekulé, laid out and wedged by the engine - the same
 * path Clean-up takes (`relayoutFrom`), given the SMILES's configurations
 * in place of a drawing's. Read by Meno's own reader (lib/chem/smiles): it
 * throws where the SMILES is not one it reads. Its sugars flat with wedges, as
 * Clean-up's *Chairs* *Flat* draws them - the drawing a chemist starts a sugar
 * from - unless `sugars` asks for them as chairs, as Clean-up's first choice has them.
 * `typed`: as a SMILES typed, pasted or made by a step goes onto the page
 * (chem/fromSmiles `smilesDrawing`) - each atom class its atom's map number
 * ([CH3:1]: *Atom Class* numbers its atom), and a bracket atom left one or
 * two short of the H's the page counts there a radical (`ownElectrons`),
 * as a MOL file's RAD gives them; more, none ([C]).
 */
export function drawnFromSmiles(smiles: string, sugars: "flat" | "chairs" = "flat", typed = false): Model {
  const { model, laid, job } = toLay(smiles, sugars, typed);
  return drawnAs(model, job, layout2D(laid));
}

/**
 * `drawnFromSmiles`, laid out off the thread the page runs on (chem/layOut `layOut`, the engine's worker): the same drawing, the page
 * not held while a large structure is laid out - as a SMILES typed, pasted or made by a step, and a name's found SMILES, are drawn.
 * Refused as `drawnFromSmiles` throws, where the engine cannot lay it out.
 */
export async function drawnFromSmilesOff(smiles: string, sugars: "flat" | "chairs" = "flat", typed = false): Promise<Model> {
  const { model, laid, job } = toLay(smiles, sugars, typed);
  return drawnAs(model, job, await layOut(laid));
}

/**
 * A SMILES as Meno's reader reads it, as it goes onto the page before anything lays it out (chem/fromSmiles `ownLaidOut`, through the one
 * door): the drawing it becomes - `drawnFromSmiles`'s, typed, every atom on one point - and the engine's input it stands for, atom for
 * atom (its bonds Kekule, each centre's and double bond's configuration, its axes, odd cumulenes and metals' marks as the reader reads
 * them). Its `*` is an R - a group left open, as a chemist draws one and the templates number them (OpenSMILES, *The Wildcard '*' Atomic
 * Symbol*, says only that its atom is unknown). A plain H written on a centre the text marks ([H][C@@](C)(O)CC) is that centre's own H,
 * folded into it - as Clean-up reads one drawn on a stereocentre (chem/engineLayout `layoutJob`), and as the drawing a SMILES's
 * configuration is drawn by puts one back only where a wedge needs it; every other H written stays an atom. `atoms`: each of the
 * drawing's atoms' places among the SMILES's.
 */
export function smilesUnplaced(smiles: string): { model: Model; input: LayoutInput; atoms: number[] } {
  const { model, laid } = toLay(smiles, "flat", true);
  const { sugarsFlat: _flat, ...input } = laid;
  const r = <A extends { el: string }>(a: A): A => (a.el === "*" ? { ...a, el: "R" } : a);
  return centresHydrogensFolded({ ...model, atoms: model.atoms.map(r) }, { ...input, atoms: input.atoms.map(r) });
}

/**
 * `model` and its engine `input`, atom for atom, with each plain H on a centre the input configures folded into that centre (lib/chem
 * perception/fold `plainHydrogenAtoms`, the one test of a plain H): the centre's H count one more, its configuration's neighbours with
 * that H as its own (-1), last, the sense turned for each place it moves - as chem/engineLayout `layoutJob` folds one. An H a double
 * bond's, an axis's or a run's configuration is set by stays an atom; so does a second on one centre (a centre with two H's states
 * nothing, and the reader marks none).
 */
function centresHydrogensFolded(model: Model, input: LayoutInput): { model: Model; input: LayoutInput; atoms: number[] } {
  const plain = plainHydrogenAtoms({ ...input, atoms: input.atoms.map((a, i) => ({ ...a, ...(model.atoms[i].isotope ? { isotope: model.atoms[i].isotope } : {}), ...(model.atoms[i].map ? { mapped: true as const } : {}) })) });
  const refs = new Set([...input.bonds.flatMap((b) => b.stereo?.refs ?? []), ...[...(input.axes ?? []), ...(input.cumulated ?? [])].flatMap((x) => x.refs)]);
  const into = new Map<number, number>();
  for (const b of input.bonds) {
    for (const [h, c] of [[b.a, b.b], [b.b, b.a]] as const) {
      const t = input.atoms[c].tetra;
      if (!plain[h] || refs.has(h) || !t?.neighbours.includes(h) || t.neighbours.includes(-1) || [...into.values()].includes(c)) continue;
      into.set(h, c);
    }
  }
  const all = model.atoms.map((_, i) => i);
  if (!into.size) return { model, input, atoms: all };
  const kept = all.filter((i) => !into.has(i));
  const at = new Map(kept.map((i, k) => [i, k]));
  const onCentre = new Map([...into].map(([h, c]) => [c, h]));
  const atoms = kept.map((i) => {
    const a = input.atoms[i];
    const h = onCentre.get(i);
    if (h == null || !a.tetra) return { ...a, ...(a.tetra ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((n) => (n === -1 ? -1 : at.get(n)!)) } } : {}) };
    // (the H its own: last among its neighbours, the sense turned for each place it moves)
    const order = a.tetra.neighbours.map((n) => (n === h ? -1 : at.get(n)!));
    const moves = order.length - 1 - order.indexOf(-1);
    return { ...a, hs: (a.hs ?? 0) + 1, tetra: { neighbours: [...order.filter((n) => n !== -1), -1], volume: (moves % 2 ? -a.tetra.volume : a.tetra.volume) as 1 | -1 } };
  });
  const gone = (b: { a: number; b: number }) => into.has(b.a) || into.has(b.b);
  const pair = <T extends { atoms: readonly [number, number]; refs: readonly [number, number] }>(x: T): T => ({ ...x, atoms: [at.get(x.atoms[0])!, at.get(x.atoms[1])!], refs: [at.get(x.refs[0])!, at.get(x.refs[1])!] });
  const folded: LayoutInput = {
    ...input,
    atoms,
    bonds: input.bonds.filter((b) => !gone(b)).map((b) => ({ ...b, a: at.get(b.a)!, b: at.get(b.b)!, ...(b.stereo ? { stereo: { ...b.stereo, refs: [at.get(b.stereo.refs[0])!, at.get(b.stereo.refs[1])!] as const } } : {}) })),
    ...(input.axes ? { axes: input.axes.map(pair) } : {}),
    ...(input.cumulated ? { cumulated: input.cumulated.map(pair) } : {}),
    ...(input.arrangements ? { arrangements: input.arrangements.map((x) => ({ metal: at.get(x.metal)!, pairs: x.pairs.map(([p, q]) => [at.get(p)!, at.get(q)!] as const) })) } : {}),
  };
  const ids = new Set(kept.map((i) => model.atoms[i].id));
  return { model: { ...model, atoms: kept.map((i) => model.atoms[i]), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) }, input: folded, atoms: kept };
}

/**
 * `model` - a SMILES's drawing not laid out (`smilesUnplaced`) - set out by Meno's engine from `input`, its engine input atom for atom,
 * on the engine's worker (chem/layOut `layOut`): as a structure with no bond is, which the one door lays out nothing of.
 */
export async function setOutOff(model: Model, input: LayoutInput, signal?: AbortSignal): Promise<Model> {
  return drawnAs(model, { input, ids: model.atoms.map((a) => a.id), folded: new Map<number, number[]>() }, await layOut(input, signal));
}

/**
 * `input` - a SMILES's, as Meno's reader reads it - with each centre's configuration that states nothing dropped, so that no wedge is
 * drawn for it (OpenSMILES, *Writing SMILES: Normalizations*: chirality removed where it states nothing): at an atom that is no centre
 * (perception/stereo/candidates: a metal, whose groups are not surely tetrahedral; an atom with two H's; ...), and at one two of whose
 * groups are alike, with every configuration the SMILES gives (lib/chem/identity `groupsAlike`, the one test), where left out the
 * structure is written the same (lib/chem/identity `identity`): an isopropyl's CH, the C3 of (2R,4R)-2,3,4-trihydroxypentanedioic acid
 * between two R's - not the C3 between an R and an S, whose arms are mirror images, nor a 2,6-dimethylspiro[3.3]heptane's carbons, which
 * set its hand. Those left out together must leave it the same too: of cis,trans-1,3,5-trimethylcyclohexane's two like carbons either
 * alone states nothing, both together its isomer, and both stay. Each other configuration as the SMILES gives it. `told`: what else of
 * each atom tells two apart, as the drawing holds it - its mass number and its unpaired electrons - so that a centre only an isotope
 * makes one (C[C@H]([2H])CC) keeps its configuration. Each `*`, a group left open, is told apart from any other: a template numbers them
 * R1, R2, and a centre between two (F[C@](*)(*)Cl) states its hand once they are. Each molecule and ion the SMILES holds is asked by
 * itself, those alike once: what a centre states is a question of its own molecule, whatever stands beside it.
 */
export function centresStatingNothingDropped(input: LayoutInput, told: readonly Told[] = []): LayoutInput {
  if (!input.atoms.some((a) => a.tetra)) return input;
  const known = new Map<string, readonly number[]>();
  const drop = partsOf(input).flatMap(({ atoms, own }) => {
    const here = atoms.map((i) => ({ isotope: told[i]?.isotope, radical: told[i]?.radical }));
    const key = JSON.stringify([own.atoms, own.bonds, own.axes, own.cumulated, own.arrangements, here]);
    const nothing = known.get(key) ?? centresStatingNothing(own, here);
    known.set(key, nothing);
    return nothing.map((k) => atoms[k]);
  });
  return unmarked(input, new Set(drop));
}

/** What else of an atom tells two apart, as the drawing holds it. */
type Told = { isotope?: number; radical?: Radical };

/** `from` with the configurations of the centres `drop` left out. */
const unmarked = (from: LayoutInput, drop: ReadonlySet<number>): LayoutInput =>
  drop.size ? { ...from, atoms: from.atoms.map((a, i) => (drop.has(i) ? (({ tetra: _t, ...rest }) => rest)(a) : a)) } : from;

/** The centres of one molecule whose configurations state nothing (`centresStatingNothingDropped`). */
function centresStatingNothing(input: LayoutInput, told: readonly Told[]): number[] {
  const marked = input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
  if (!marked.length) return [];
  // (each `*` one mass number of its own, as identity tells two atoms apart: lib/chem/identity `compared`)
  const open = input.atoms.flatMap((a, i) => (a.el === "*" ? [i] : []));
  const mass = (i: number) => (input.atoms[i].el === "*" ? open.indexOf(i) + 1 : told[i]?.isotope);
  const tells = (i: number) => ({ ...(mass(i) ? { isotope: mass(i) } : {}), ...(told[i]?.radical ? { radical: told[i].radical } : {}) });
  // (each atom as identity reads it, and as the candidates read one: its mass number and unpaired electrons part of what it is -
  //  lib/chem/perception/stereo/from2d `writtenEl`)
  const asRead = (from: LayoutInput): IdentityInput => ({ ...from, atoms: from.atoms.map((a, i) => ({ ...a, ...tells(i) })) });
  const named = { ...input, atoms: input.atoms.map((a, i) => ({ ...a, el: `${a.el}${mass(i) ? `^${mass(i)}` : ""}${told[i]?.radical ? `.${told[i].radical}` : ""}` })) };
  const centres = new Set(candidates(named).flatMap((c) => (c.kind === "centre" ? [c.at] : [])));
  const none = marked.filter((i) => !centres.has(i));
  const plain = unmarked(input, new Set(none));
  let alike: ReturnType<typeof groupsAlike> | undefined;
  const suspects = marked.filter((i) => centres.has(i) && (alike ??= groupsAlike(asRead(input)))(i));
  if (!suspects.length) return none;
  const base = identity(asRead(plain)).text;
  const written = (drop: readonly number[]) => identity(asRead(unmarked(plain, new Set(drop)))).text;
  const alone = suspects.filter((i) => written([i]) === base);
  if (!alone.length) return none;
  if (written(alone) === base) return [...none, ...alone];
  // (left out together they set something: each left out that the others' leaving out does not need)
  const all = written(alone);
  const drop = alone.filter((i) => written(alone.filter((j) => j !== i)) === all);
  return drop.length && written(drop) === base ? [...none, ...drop] : none;
}

/**
 * The electrons a SMILES's bracket atoms keep to themselves, by index: an atom one short of the H's the page counts there a doublet, its
 * electron unpaired ([O] of TEMPO, [CH3]); two short a singlet, the two paired, where the drawing says so (perception/lonePairs
 * `pairedAsDrawn`: an N-heterocyclic carbene's [C]), a triplet for any other element than carbon ([O], [NH]), and "open" for a carbon
 * where nothing says which it is ([CH2], a dialkylcarbene). None for one more than two short, and none for a carbon on a metal: a
 * carbene there, its pair the metal's, with no electron of its own.
 */
export function ownElectrons(s: SmilesRead): Map<number, Radical | "open"> {
  const atoms = s.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) }));
  const bonds = s.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: s.orders[k], ...bondChem({ quadruple: b.quadruple }), ...(b.coordination ? { coordination: true as const } : {}) }));
  const { hs } = pageCounts(
    s,
    atoms,
    bonds.map(({ coordination: _lent, ...b }) => b),
  );
  const own = new Map<number, Radical | "open">();
  s.atoms.forEach(({ el, hs: given }, i) => {
    const short = given == null ? 0 : hs[i] - given;
    if (short !== 1 && short !== 2) return;
    if (el === "C" && bonds.some((b) => (b.a === i && metal.has(atoms[b.b].el)) || (b.b === i && metal.has(atoms[b.a].el)))) return;
    if (short === 1) return void own.set(i, "doublet");
    const written = atoms.map((a, k) => ({ ...a, hs: s.hydrogens[k] }));
    own.set(i, pairedAsDrawn(i, written, bonds) ? "singlet" : el === "C" ? "open" : "triplet");
  });
  return own;
}

/** What `drawnFromSmiles` lays out: its model, the engine's input and the job that reads the engine's answer back onto the model. */
function toLay(smiles: string, sugars: "flat" | "chairs", typed: boolean) {
  const s = readSmiles(smiles);
  const asLaid = smilesInput(smiles);
  // (its quadruple bonds, which the engine's own input takes for triple ones, said of the bonds compared below)
  const read: LayoutInput = { ...asLaid, bonds: asLaid.bonds.map((b, k) => ({ ...b, ...bondChem({ quadruple: s.bonds[k].quadruple }) })) };
  // (the H's the page counts on each atom of the drawing, as it counts them on any drawing - the core's one count over its bonds, a P's
  //  or an S's valence chosen by its bonds to non-metals - and its bonds' orders summed: an atom whose written H's are the page's own
  //  count keeps no valence, one whose are not keeps the sum and its H's - as does one written without brackets whose line to a metal the
  //  page's count takes for a face-on ligand's (perception/faceOn), where it would give it an H the SMILES does not: read as it is written)
  const counts = pageCounts(
    s,
    s.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) })),
    read.bonds.map((b, k) => ({ a: b.a, b: b.b, order: b.order, ...bondChem({ quadruple: s.bonds[k].quadruple }) })),
  );
  const written = (i: number) => {
    const { hs } = s.atoms[i];
    const drawn = Math.round(counts.drawn[i]);
    if (hs == null) return Math.round(counts.sum[i]) === drawn || s.hydrogens[i] === counts.hs[i] ? {} : { valence: drawn + s.hydrogens[i] };
    return hs === counts.hs[i] ? {} : { valence: drawn + hs };
  };
  const own = typed ? ownElectrons(s) : null;
  const asTyped = (i: number) => {
    if (!own) return {};
    const { cls } = s.atoms[i];
    const radical = own.get(i);
    return { ...(cls ? { map: cls } : {}), ...(radical && radical !== "open" ? { radical } : {}) };
  };
  const atoms = s.atoms.map((a, i) => ({ id: i + 1, el: a.el, x: 0, y: 0, r: 0.9, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...written(i), ...asTyped(i) })) as Model["atoms"];
  // (each configuration that states nothing left out, the atoms read as the drawing holds them)
  const input = centresStatingNothingDropped(read, atoms);
  const model: Model = { atoms, bonds: input.bonds.map((b, k) => ({ id: 1000 + k, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3, ...bondChem({ quadruple: s.bonds[k].quadruple }) })) };
  // (and which donors of a metal its mark puts across - for the engine to lay a chelated metal out so, where it can: lib/layout/ringSystem)
  const marked = s.arrangements ? { ...input, arrangements: s.arrangements } : input;
  const laid = sugars === "flat" ? { ...marked, sugarsFlat: true as const } : marked;
  // (a metal its mark gives the arrangement of is not marked as one nobody gave: chem/engineLayout `relayoutFrom`)
  const arranged = new Set((s.arrangements ?? []).map((x) => x.metal + 1));
  const job = { input: laid, ids: model.atoms.map((a) => a.id), folded: new Map<number, number[]>(), ...(arranged.size ? { arranged } : {}) };
  return { model, laid, job };
}

/**
 * `model` laid out as the engine laid it out (`laidOut`), read back through `job` (chem/engineLayout `relayoutFrom`) - where it lays an
 * atom on another, its stereochemistry kept, as laid out, each such atom marked, as a structure placed is (chem/cleanUp `drawnAfresh`).
 */
function drawnAs(model: Model, job: ReturnType<typeof toLay>["job"], laidOut: Layout2D): Model {
  const change = (() => {
    try {
      return relayoutFrom(model, model, job, laidOut);
    } catch (e) {
      if (e instanceof OverlapsRefused) return e.change;
      throw e;
    }
  })();
  return relayout({ ...emptyWorkspaceDocument(), model, nextId: 2000 }, change).model;
}
