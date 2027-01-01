import { readSmiles, type SmilesRead } from "../../../../lib/chem/smiles";
import { unheldSaid, withBlock, type BlockRadical } from "../../../../lib/chem/smilesBlock";
import { rAtomTyped } from "../../../../lib/chem/rNumbers";
import { pageCounts } from "../../../../lib/chem/smilesCounts";
import { metal } from "../../../../lib/chem/perception/elements";
import { pairedAsDrawn } from "../../../../lib/chem/perception/lonePairs";
import { plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import { renumbered, type Polyhedral } from "../../../../lib/chem/perception/polyhedral";
import type { Radical } from "../../../../lib/chem/perception/hydrogens";
import { layout2D, type Layout2D } from "../../../../lib/layout/engine";
import type { LayoutInput } from "../../../../lib/layout/perceive";
import { bondChem } from "../../../../lib/chem/molecule";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { emptyWorkspaceDocument } from "../emptyDocument";
import { relayout } from "../chem/relayout";
import type { Model } from "../store/types";
import { OverlapsRefused, relayoutFrom } from "../chem/engineLayout";
import { layOut } from "../chem/layOut";
import { centresStatingNothingDropped } from "./centresStated";

/** What a SMILES gives the engine to lay out, with what it says of an octahedron's or a trigonal bipyramid's donors by their corners, which the engine has no use of and identity reads (lib/chem/perception/polyhedral). */
type SmilesInput = LayoutInput & { shaped?: readonly Polyhedral[] };

export { centresStatingNothingDropped };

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
 * as a MOL file's RAD gives them; more, none ([C]) - and what the block between bars after it says of its atoms (lib/chem/smilesBlock):
 * the AND, OR or absolute group of a centre, which spin a carbene has. What of it is not kept is said by `blockUnshown`.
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
 * Symbol*, says only that its atom is unknown) -, or what the block after it calls it, R1 or a label's words. A plain H written on a centre the text marks ([H][C@@](C)(O)CC) is that centre's own H,
 * folded into it - as Clean-up reads one drawn on a stereocentre (chem/engineLayout `layoutJob`), and as the drawing a SMILES's
 * configuration is drawn by puts one back only where a wedge needs it; every other H written stays an atom. `atoms`: each of the
 * drawing's atoms' places among the SMILES's.
 */
export function smilesUnplaced(smiles: string): { model: Model; input: SmilesInput; atoms: number[] } {
  const { model, laid, labels } = toLay(smiles, "flat", true);
  const { sugarsFlat: _flat, ...input } = laid;
  // (R1 is the R of group 1, as one typed or a file's is, its number raised: `rAtomTyped`)
  const named = (a: { el: string }, i: number): { el: string; rgroups?: number[] } => {
    if (a.el !== "*") return { el: a.el };
    const label = labels?.get(i) ?? "R";
    const rgroups = rAtomTyped(label);
    return rgroups ? { el: "R#", rgroups } : { el: label };
  };
  return centresHydrogensFolded({ ...model, atoms: model.atoms.map((a, i) => ({ ...a, ...named(a, i) })) }, { ...input, atoms: input.atoms.map((a, i) => ({ ...a, el: named(a, i).el })) });
}

/**
 * `model` and its engine `input`, atom for atom, with each plain H on a centre the input configures folded into that centre (lib/chem
 * perception/fold `plainHydrogenAtoms`, the one test of a plain H): the centre's H count one more, its configuration's neighbours with
 * that H as its own (-1), last, the sense turned for each place it moves - as chem/engineLayout `layoutJob` folds one. An H a double
 * bond's, an axis's or a run's configuration is set by stays an atom; so does a second on one centre (a centre with two H's states
 * nothing, and the reader marks none).
 */
function centresHydrogensFolded(model: Model, input: SmilesInput): { model: Model; input: SmilesInput; atoms: number[] } {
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
  const folded: SmilesInput = {
    ...input,
    atoms,
    bonds: input.bonds.filter((b) => !gone(b)).map((b) => ({ ...b, a: at.get(b.a)!, b: at.get(b.b)!, ...(b.stereo ? { stereo: { ...b.stereo, refs: [at.get(b.stereo.refs[0])!, at.get(b.stereo.refs[1])!] as const } } : {}) })),
    ...(input.axes ? { axes: input.axes.map(pair) } : {}),
    ...(input.cumulated ? { cumulated: input.cumulated.map(pair) } : {}),
    ...(input.arrangements ? { arrangements: input.arrangements.map((x) => ({ metal: at.get(x.metal)!, pairs: x.pairs.map(([p, q]) => [at.get(p)!, at.get(q)!] as const) })) } : {}),
    ...(input.shaped ? { shaped: input.shaped.flatMap((x) => renumbered(x, (i) => at.get(i)) ?? []) } : {}),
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
 * The electrons a SMILES's bracket atoms keep to themselves, by index: an atom one short of the H's the page counts there a doublet, its
 * electron unpaired ([O] of TEMPO, [CH3]); two short a singlet, the two paired, where the drawing says so (perception/lonePairs
 * `pairedAsDrawn`: an N-heterocyclic carbene's [C]), a triplet for any other element than carbon ([O], [NH]), and "open" for a carbon
 * where nothing says which it is ([CH2], a dialkylcarbene). None for one more than two short, and none for a carbon on a metal: a
 * carbene there, its pair the metal's, with no electron of its own. An atom two short that the block after the SMILES calls a singlet or a
 * triplet (`^3:`, `^4:`, lib/chem/smilesBlock) is that.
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
  s.block?.radicals.forEach((named, i) => void ((named === 3 || named === 4) && radicalFits(named, own.get(i)) && own.set(i, named === 3 ? "singlet" : "triplet")));
  return own;
}

/** What `drawnFromSmiles` lays out: its model, the engine's input and the job that reads the engine's answer back onto the model. */
function toLay(smiles: string, sugars: "flat" | "chairs", typed: boolean) {
  const s = readSmiles(smiles, { block: typed });
  const asLaid = smilesInput(typed ? withBlock(smiles).smiles : smiles);
  // (its quadruple bonds, which the engine's own input takes for triple ones, said of the bonds compared below)
  const read: LayoutInput = { ...asLaid, bonds: asLaid.bonds.map((b, k) => ({ ...b, ...bondChem({ quadruple: s.bonds[k].quadruple }) })) };
  // (the H's the page counts on each atom of the drawing, as it counts them on any drawing - the core's one count over its bonds, a P's
  //  or an S's valence chosen by its bonds to non-metals - and its bonds' orders summed: an atom whose written H's are the page's own
  //  count keeps no valence, one whose are not keeps the sum and its H's - as does one written without brackets whose line to a metal the
  //  page's count takes for a face-on ligand's (perception/faceOn), where it would give it an H the SMILES does not: read as it is written)
  // (what a bond of it is besides its order: a quadruple one, or a pair lent, `->`, drawn as a plain line, its donor kept - as a MOL file's)
  const kindOf = (k: number) => bondChem({ quadruple: s.bonds[k].quadruple, coordination: s.bonds[k].coordination });
  const counts = pageCounts(
    s,
    s.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) })),
    read.bonds.map((b, k) => ({ a: b.a, b: b.b, order: b.order, ...kindOf(k) })),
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
  // - and which donors of a metal its mark puts across, for the engine to lay a chelated metal out so, where it can (lib/layout/ringSystem),
  //  and the donors of an octahedron or a trigonal bipyramid by their corners, for identity: a centre may be one only through them
  const marked: SmilesInput = centresStatingNothingDropped({ ...read, ...(s.arrangements ? { arrangements: s.arrangements } : {}), ...(s.shaped ? { shaped: s.shaped } : {}) }, atoms);
  // (a centre's group, as the block after the SMILES gives it: only where it has a configuration for the group to be of)
  s.block?.groups.forEach((stereoGroup, i) => void (marked.atoms[i].tetra && (atoms[i] = { ...atoms[i], stereoGroup })));
  const model: Model = { atoms, bonds: marked.bonds.map((b, k) => ({ id: 1000 + k, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3, ...kindOf(k) })) };
  const laid = sugars === "flat" ? { ...marked, sugarsFlat: true as const } : marked;
  // (a metal its mark gives the arrangement of is not marked as one nobody gave: chem/engineLayout `relayoutFrom`)
  const arranged = new Set((s.arrangements ?? []).map((x) => x.metal + 1));
  const job = { input: laid, ids: model.atoms.map((a) => a.id), folded: new Map<number, number[]>(), ...(arranged.size ? { arranged } : {}) };
  return { model, laid, job, labels: s.block?.labels };
}

/** Whether a radical the block after a SMILES names is one the atom's own electrons, `own`, can be. */
const radicalFits = (named: BlockRadical, own: Radical | "open" | undefined): boolean => (named === 1 ? own === "doublet" : named <= 4 && own != null && own !== "doublet");

/**
 * What the block between bars after the SMILES `s` says that its drawing does not hold, a sentence each: what Meno has no form of; a
 * group of a centre with no configuration written; a radical at an atom whose hydrogens leave it no such electrons; and a configuration
 * said to be relative. `placed` false, the drawing is a plugin's (chem/fromSmiles `smilesByPlugin`) and holds nothing of the block.
 */
export function blockUnshown(s: SmilesRead, placed = true): string[] {
  if (!s.block) return [];
  const { groups, radicals, labels, relative, unheld } = s.block;
  const own = radicals.size ? ownElectrons(s) : null;
  const all = [
    ...((placed ? [...groups.keys()].some((i) => !s.atoms[i].tetra) : groups.size) ? ["groups of centres with no configuration written"] : []),
    ...([...radicals].some(([i, named]) => !placed || !radicalFits(named, own!.get(i))) ? ["radicals"] : []),
    ...(!placed && labels.size ? ["labels"] : []),
    ...unheld,
  ];
  const left = unheldSaid(placed ? all : all.map((x) => (x.startsWith("groups") ? "AND and OR groups" : x)));
  const alone = relative && s.atoms.some((a, i) => a.tetra && !groups.has(i));
  return [...(left ? [left] : []), ...(alone ? ["The text says that its configuration is relative, which hand it is not being known: it is drawn as written."] : [])];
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
