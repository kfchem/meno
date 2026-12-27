/**
 * The finished drawings of the dictionary's complexes, and of its other compounds of as many atoms, made ahead (docs/LAYOUT-2D.md, *A
 * complex put down*): which of a complex's groups are written by name, and where it all lies, takes seconds to find, a large ligand's
 * layout a good part of one, and is the same each time. Made by `npm run complexes`
 * (scripts/complexes) as Quick Add makes one that is not kept (utils/quickAddSmiles `namedArriving`), in complexesKept.json, a line each.
 *
 * Each is found by the structure its name reads as, not by the name: another name of the same complex has it too, and one the
 * chemist's own abbreviation reads otherwise, or the dictionary since, does not - that is laid out as any other is.
 */
import { hashed } from "../../../../lib/chem/identity";
import type { GroupStructure } from "../../../../lib/chem/ligands";
import { bondFraction, STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import type { Atom, Bond, Model } from "../store/types";
import { asKeyLays, complexInStyle } from "./cleanUp";

/**
 * One kept: the name it was made by, its structure's key, whether it was laid out on the page's own terms (`complexPlaced`) and not as the
 * dictionary draws it - or, one with no metal or written by its formula, as the key lays it out (`asKeyLays`: 2) - and its drawing (`packed`).
 */
export type KeptComplex = { name: string; of: string; laid?: 1 | 2; atoms: KeptAtom[]; bonds: KeptBond[] };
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

/** The drawing kept so. */
export function unpacked(kept: Pick<KeptComplex, "atoms" | "bonds">): Model {
  let next = 1;
  const id = <T extends { id?: number }>(more?: T) => {
    const mine = more?.id ?? next;
    next = mine + 1;
    return mine;
  };
  return {
    atoms: kept.atoms.map(([x, y, el = "C", more]) => ({ x, y, r: RADIUS, el, ...more, id: id(more) })),
    bonds: kept.bonds.map(([a, b, more]) => ({ a, b, order: 1, stereo: "none", ...more, id: id(more) })),
  };
}

/** All of them, by their structures' keys: read the first time a complex is asked for. */
let all: Promise<ReadonlyMap<string, KeptComplex>> | null = null;
export const complexesKept = (): Promise<ReadonlyMap<string, KeptComplex>> =>
  (all ??= import("./complexesKept.json?raw").then((file) => new Map((JSON.parse(file.default) as KeptComplex[]).map((k) => [k.of, k]))));

/** Whether a style's letters take more of a bond, or stand clear of it by more, than any of Meno's own styles': what was laid out ahead has room for those. */
export function lettersTakeMore(style: DrawingStyle): boolean {
  return (["fontSize", "labelClearance"] as const).some((k) => bondFraction(style[k], style) > Math.max(...STYLE_PRESETS.map((p) => bondFraction(p.style[k], p.style))) + 1e-9);
}

/**
 * The finished drawing of the complex a name reads as (`s`), put down in `style`; null for one not kept. As it was made, in every style
 * whose letters have the room there; else laid out once more, its names as they were found (./cleanUp `complexInStyle`) - but one that
 * stands as the dictionary draws it, which does so in any style.
 */
export async function complexKept(s: GroupStructure, style: DrawingStyle, signal?: AbortSignal): Promise<Model | null> {
  if (!isKept(s)) return null;
  const kept = (await complexesKept()).get(complexKey(s));
  if (!kept) return null;
  const drawn = unpacked(kept);
  if (!kept.laid || !lettersTakeMore(style)) return drawn;
  return kept.laid === 2 ? asKeyLays(drawn, style, signal) : complexInStyle(drawn, style, signal);
}
