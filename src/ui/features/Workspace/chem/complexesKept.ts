/**
 * The finished drawings of the dictionary's complexes, and of its other compounds of as many atoms, made ahead (docs/LAYOUT-2D.md, *A
 * complex put down*): how a complex is drawn takes seconds to find, a large ligand's layout a good part of one, and is the same each time.
 * Each is as *Clean up* with its first choices draws the compound. Made by `npm run complexes` (scripts/complexes), in complexesKept.json,
 * a line each.
 *
 * Put down by a name, each is found by the structure the name reads as (`of`), not by the name: another name of the same compound has it
 * too, and one the chemist's own abbreviation reads otherwise, or the dictionary since, does not - that is laid out as any other is.
 * Cleaned up, a complex is found by what it is (`is`), however it is drawn and its atoms are numbered (./cleanUp `asKept`).
 */
import { hashed, identity } from "../../../../lib/chem/identity";
import type { GroupStructure } from "../../../../lib/chem/ligands";
import { bondFraction, STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import type { LabelSide } from "../../../../lib/layout/names";
import type { Atom, Bond, Model } from "../store/types";
import { atomsHeld } from "./atomsHeld";
import { etaHeld } from "./eta";
import { structureInputOf } from "./identityOf";
import { fragmentsOf } from "./pieces";

/**
 * One kept: the name it was made by, its structure's key, and its drawing as it is put down (`packed`); and, of a complex, the key of what
 * it is (`keptIdentity`, of its piece with the metal: ./cleanUp `complexOf`) and the groups *Clean up* writes by name.
 */
export type KeptComplex = { name: string; of: string; is?: string; names?: KeptName[]; atoms: KeptAtom[]; bonds: KeptBond[] };
/**
 * A group *Clean up* writes by name where the drawing put down may have it drawn out: its name, the atom it stands at, the atom that is joined
 * to outside it (null: to none), and which way it reads, where that is said (Atom `reads`).
 */
export type KeptName = [label: string, at: number, on: number | null, reads?: LabelSide];
/** An atom: where it is, its element or name where not C, and what else it has - its id where not the one after the last. */
type KeptAtom = [x: number, y: number, el?: string, more?: Partial<Atom>];
/** A bond, between two atoms' ids, and what else it has: its order where not 1, its stereo where it has any. */
type KeptBond = [a: number, b: number, more?: Partial<Bond>];

/** How many atoms a compound has that is kept: a smaller one is laid out in well under a tenth of a second. */
export const KEPT_FROM = 20;

/** The atoms' radius on the page, every one's the same. */
const RADIUS = 0.9;

/** What a structure is found by among those kept: its atoms, bonds and configuration, and its donors across from each other where its name says them, as they are read. */
export function complexKey({ atoms, bonds, attach, haptic, lends, axes, arrangements }: GroupStructure): string {
  return hashed(JSON.stringify([atoms, bonds, attach, haptic, lends, axes, ...(arrangements ? [arrangements] : [])]));
}

/** Whether a structure is one to be kept: one of enough atoms. */
export const isKept = (s: GroupStructure): boolean => s.atoms.length >= KEPT_FROM;

/** A drawing as it is kept: places to a ten-thousandth of the page's unit, a bond being 1.8 long. */
export function packed({ atoms, bonds }: Model): Pick<KeptComplex, "atoms" | "bonds"> {
  const near = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
  const said = (more: object): boolean => Object.keys(more).length > 0;
  let next = 1;
  return {
    atoms: atoms.map(({ id, x, y, z, r: _r, el, ...rest }): KeptAtom => {
      const more: Partial<Atom> = { ...(id === next ? {} : { id }), ...(z == null ? {} : { z: near(z) }), ...rest };
      next = id + 1;
      return [near(x), near(y), ...(said(more) ? ([el, more] as const) : el === "C" ? [] : ([el] as const))] as KeptAtom;
    }),
    bonds: bonds.map(({ id, a, b, order, stereo, ...rest }): KeptBond => {
      const more: Partial<Bond> = { ...(id === next ? {} : { id }), ...(order === 1 ? {} : { order }), ...(stereo === "none" ? {} : { stereo }), ...rest };
      next = id + 1;
      return said(more) ? [a, b, more] : [a, b];
    }),
  };
}

/** The drawing kept so: the middle of each ligand bound by its face, or by a C=C, where its atoms put it, as on the page (./eta), not to the digits it is kept with. */
export function unpacked(kept: Pick<KeptComplex, "atoms" | "bonds">): Model {
  let next = 1;
  const id = <T extends { id?: number }>(more?: T) => {
    const mine = more?.id ?? next;
    next = mine + 1;
    return mine;
  };
  return etaHeld({
    atoms: kept.atoms.map(([x, y, el = "C", more]) => ({ x, y, r: RADIUS, el, ...more, id: id(more) })),
    bonds: kept.bonds.map(([a, b, more]) => ({ a, b, order: 1, stereo: "none", ...more, id: id(more) })),
  });
}

/** All of them: read the first time one is asked for. */
let all: Promise<readonly KeptComplex[]> | null = null;
const read = () => (all ??= import("./complexesKept.json?raw").then((file) => JSON.parse(file.default) as KeptComplex[]));

/** All of them, by their structures' keys. */
let byKey: Promise<ReadonlyMap<string, KeptComplex>> | null = null;
export const complexesKept = (): Promise<ReadonlyMap<string, KeptComplex>> => (byKey ??= read().then((kept) => new Map(kept.map((k) => [k.of, k]))));

/** The complexes among them, by what each is; and how many of each element each one's pieces hold (`heldSaid`). */
let byIdentity: Promise<{ of: ReadonlyMap<string, KeptComplex>; held: ReadonlySet<string> }> | null = null;
const keptByIdentity = () =>
  (byIdentity ??= read().then((kept) => {
    const complexes = kept.filter((k) => k.is);
    const pieces = (m: Model) => fragmentsOf(m, false).map((ids) => ({ atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => ids.has(b.a)) }));
    return { of: new Map(complexes.map((k) => [k.is!, k])), held: new Set(complexes.flatMap((k) => pieces(unpacked(k)).map(heldSaid))) };
  }));

/** How many of each element `m` holds, its labels' and its hydrogens' among them, in one line. */
const heldSaid = (m: Model): string => [...atomsHeld(m)].sort(([p], [q]) => (p < q ? -1 : 1)).join();

/** What the drawing `m` says the compound is, as it is kept: its identity (./identityOf `structureInputOf`), configurations and all, by its key; null where that is not known whole. */
export function keptIdentity(m: Model): string | null {
  const { input, unread } = structureInputOf(m);
  if (unread.length) return null;
  const { text, complete } = identity(input);
  return complete ? hashed(text) : null;
}

/** The complex kept that the drawing `m`, one piece with a metal, is, atom for atom and in every configuration, however it is drawn; null where it is none. */
export async function complexKeptOf(m: Model): Promise<KeptComplex | null> {
  const { of, held } = await keptByIdentity();
  // (what holds other atoms than any of them is none, and its identity not worked out)
  const is = held.has(heldSaid(m)) ? keptIdentity(m) : null;
  return (is && of.get(is)) || null;
}

/** Whether a style's letters take more of a bond, or stand clear of it by more, than any of Meno's own styles': what was laid out ahead has room for those. */
export function lettersTakeMore(style: DrawingStyle): boolean {
  return (["fontSize", "labelClearance"] as const).some((k) => bondFraction(style[k], style) > Math.max(...STYLE_PRESETS.map((p) => bondFraction(p.style[k], p.style))) + 1e-9);
}

/** The finished drawing of the compound a name reads as (`s`), as it was made; null for one not kept. */
export async function compoundKept(s: GroupStructure): Promise<Model | null> {
  const kept = isKept(s) ? (await complexesKept()).get(complexKey(s)) : undefined;
  return kept ? unpacked(kept) : null;
}
