/**
 * Which of a structure's centres state a configuration, and which state nothing (`centresStatingNothingDropped`). Apart from what lays a
 * drawing out, so that a worker asks it too (chem/formulaReadWorker). Pure: over atoms and bonds.
 */
import { groupsAlike, identity, type IdentityInput } from "../../../../lib/chem/identity";
import type { Radical } from "../../../../lib/chem/perception/hydrogens";
import { partsOf } from "../../../../lib/chem/perception/parts";
import { candidates } from "../../../../lib/chem/perception/stereo/candidates";
import type { Polyhedral } from "../../../../lib/chem/perception/polyhedral";
import type { LayoutInput } from "../../../../lib/layout/perceive";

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
export function centresStatingNothingDropped<I extends Stated>(input: I, told: readonly Told[] = []): I {
  if (!input.atoms.some((a) => a.tetra)) return input;
  const known = new Map<string, readonly number[]>();
  const drop = partsOf(input).flatMap(({ atoms, own }) => {
    const here = atoms.map((i) => ({ isotope: told[i]?.isotope, radical: told[i]?.radical }));
    const key = JSON.stringify([own.atoms, own.bonds, own.axes, own.cumulated, own.arrangements, own.shaped, here]);
    const nothing = known.get(key) ?? centresStatingNothing(own, here);
    known.set(key, nothing);
    return nothing.map((k) => atoms[k]);
  });
  return unmarked(input, new Set(drop));
}

/** What is asked: what the engine is given, with how the donors of a centre of five or six stand where the SMILES states it (lib/chem/perception/polyhedral) - a carbon between two phosphorus atoms may be a centre only through theirs. */
type Stated = LayoutInput & { shaped?: readonly Polyhedral[] };

/** What else of an atom tells two apart, as the drawing holds it. */
type Told = { isotope?: number; radical?: Radical };

/** `from` with the configurations of the centres `drop` left out. */
const unmarked = <I extends Stated>(from: I, drop: ReadonlySet<number>): I =>
  drop.size ? { ...from, atoms: from.atoms.map((a, i) => (drop.has(i) ? (({ tetra: _t, ...rest }) => rest)(a) : a)) } : from;

/** The centres of one molecule whose configurations state nothing (`centresStatingNothingDropped`). */
function centresStatingNothing(input: Stated, told: readonly Told[]): number[] {
  const marked = input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
  if (!marked.length) return [];
  // (each `*` one mass number of its own, as identity tells two atoms apart: lib/chem/identity `compared`)
  const open = input.atoms.flatMap((a, i) => (a.el === "*" ? [i] : []));
  const mass = (i: number) => (input.atoms[i].el === "*" ? open.indexOf(i) + 1 : told[i]?.isotope);
  const tells = (i: number) => ({ ...(mass(i) ? { isotope: mass(i) } : {}), ...(told[i]?.radical ? { radical: told[i].radical } : {}) });
  // (each atom as identity reads it, and as the candidates read one: its mass number and unpaired electrons part of what it is -
  //  lib/chem/perception/stereo/from2d `writtenEl`)
  const asRead = (from: Stated): IdentityInput => ({ ...from, atoms: from.atoms.map((a, i) => ({ ...a, ...tells(i) })) });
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
