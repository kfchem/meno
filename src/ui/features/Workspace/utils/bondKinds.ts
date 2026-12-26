/**
 * The kinds of bond the right-click menu of a bond chooses among
 * (docs/EDITOR-2D.md, *Menus*): what a bond is drawn as - its order, its
 * wedge or wave, how a single one is drawn (bold, hashed, dashed), a dative
 * one - each a patch to the bond that makes it that kind and nothing else
 * (its colour and the rest it has are kept; a wedge or a hashed wedge is
 * narrow at the end a fresh one is, `bondKindPatchOn`).
 */
import type { Bond } from "../store/types";
import { degrees, freshNarrowEnd, narrowEnd } from "../chem/drawing";
import { doubleBondSides } from "../../../../lib/chem/doubleSides";
import { dBlockMetal } from "../../../../lib/chem/perception/elements";
import { isQuadruple, ofTheStructure } from "../../../../lib/chem/perception/graph";

export type BondKindName = "single" | "double" | "triple" | "quadruple" | "wedge" | "hashed-wedge" | "wavy" | "bold" | "hashed" | "dashed" | "dative";

/** The five that are done most, as icons; the rest in a second row, shown as "more" is pressed. */
export const COMMON_BOND_KINDS: readonly BondKindName[] = ["single", "double", "triple", "wedge", "hashed-wedge"];
export const OTHER_BOND_KINDS: readonly BondKindName[] = ["quadruple", "wavy", "bold", "hashed", "dashed", "dative"];

/** What each kind is called where it is named. */
export const BOND_KIND_NAMES: Record<BondKindName, string> = {
  single: "Single bond",
  double: "Double bond",
  triple: "Triple bond",
  quadruple: "Quadruple bond",
  wedge: "Wedge",
  "hashed-wedge": "Hashed wedge",
  wavy: "Wavy bond",
  bold: "Bold bond",
  hashed: "Bold dashed bond",
  dashed: "Dashed bond",
  dative: "Dative bond",
};

/** The bond key that makes each kind, said with its name where it is named (`bondKeyOf`). */
export const BOND_KIND_KEYS: Partial<Record<BondKindName, string>> = { single: "1", double: "2", triple: "3" };

type KindPatch = Pick<Bond, "order" | "stereo" | "display" | "dative" | "quadruple">;

/** The patch that makes a bond of `kind`. */
export function bondKindPatch(kind: BondKindName): KindPatch {
  const plain = { stereo: "none" as const, display: undefined, dative: undefined, quadruple: undefined };
  switch (kind) {
    case "single":
      return { order: 1, ...plain };
    case "double":
      return { order: 2, ...plain };
    case "triple":
      return { order: 3, ...plain };
    case "quadruple":
      return { order: 3, ...plain, quadruple: true };
    case "wedge":
      return { order: 1, ...plain, stereo: "up" };
    case "hashed-wedge":
      return { order: 1, ...plain, stereo: "down" };
    case "wavy":
      return { order: 1, ...plain, stereo: "wavy" };
    case "bold":
      return { order: 1, ...plain, display: "bold" };
    case "hashed":
      return { order: 1, ...plain, display: "hashed" };
    case "dashed":
      return { order: 1, ...plain, display: "dashed" };
    case "dative":
      return { order: 1, ...plain, dative: true };
  }
}

/** The kind a bond is, or null where it is none of these (a ring's perspective bond, say). */
export function bondKindOf(b: Pick<Bond, "order" | "stereo" | "display" | "dative" | "quadruple">): BondKindName | null {
  if (b.dative) return "dative";
  if (isQuadruple(b)) return "quadruple";
  if (b.order === 3) return "triple";
  if (b.order === 2) return "double";
  if (b.stereo === "up") return "wedge";
  if (b.stereo === "down") return "hashed-wedge";
  if (b.stereo === "wavy") return "wavy";
  if (b.display === "bold") return "bold";
  if (b.display === "hashed") return "hashed";
  if (b.display === "dashed") return "dashed";
  if (b.display === "wedge") return null;
  return "single";
}

/**
 * Why a bond is not made a quadruple one, in words: such a bond is one between two metals of the d block. None where both its ends are.
 */
export function quadrupleNot(b: Pick<Bond, "a" | "b">, atoms: readonly { id: number; el?: string; abbrev?: unknown }[]): string | null {
  const metals = atoms.filter((a) => (a.id === b.a || a.id === b.b) && !a.abbrev && dBlockMetal.has(a.el ?? ""));
  return metals.length === 2 ? null : "only between two d-block metals";
}

/**
 * What the key 1 makes of a single bond, pressed again and again: plain,
 * wedge, hashed wedge, plain again with the wedge's other end narrow - and
 * a click on a bond does the same (the maintainer, 2026-11-17). A
 * bond that is another kind - wavy, or bold, hashed, dashed or dative, as
 * its menu or a file made it - is taken out of it into the round's plain,
 * not left as it was. `narrowNow` is the end a wedge is narrow at as drawn
 * (chem/drawing `narrowEnd`), and on a plain bond the end its wedge will be
 * narrow at (`roundNarrow`).
 */
export function singleRoundPatch(b: Pick<Bond, "a" | "b" | "stereo" | "display" | "dative">, narrowNow: number): Partial<Bond> {
  const stereo = b.stereo ?? "none";
  // (another kind of single: the plain one first)
  const other = stereo === "wavy" || stereo === "either" || b.dative || b.display === "bold" || b.display === "hashed" || b.display === "dashed";
  if (other) return { stereo: "none", display: undefined, dative: undefined };
  if (stereo === "none") return { stereo: "up", narrow: narrowNow };
  if (stereo === "up") return { stereo: "down", narrow: narrowNow };
  return { stereo: "none", narrow: narrowNow === b.a ? b.b : b.a };
}

type At = { id: number; x: number; y: number; el?: string; charge?: number; hs?: number };
type Link = { id: number; a: number; b: number; hydrogen?: boolean };

/**
 * The end a wedge or hashed wedge freshly given to `b` is narrow at (chem/drawing `freshNarrowEnd`): its stereocentre where only one end is
 * one, else the end on the structure's side - never at a group's own centre, a tert-butyl's C.
 */
function freshNarrow(b: Pick<Bond, "a" | "b">, atoms: readonly At[], bonds: readonly Link[]): number {
  return freshNarrowEnd(b, { atoms, bonds });
}

/**
 * The end the key 1's round has a single bond narrow at (`singleRoundPatch`'s `narrowNow`): a wedge's or a hashed wedge's, where it is
 * narrow as drawn; the end a plain bond holds, the other end the round left it narrow at - or the one a wedge it was had - where it holds
 * one; else where a fresh wedge is narrow (`freshNarrow`).
 */
function roundNarrow(b: Link & Pick<Bond, "stereo" | "narrow">, atoms: readonly At[], bonds: readonly Link[]): number {
  const wedged = b.stereo === "up" || b.stereo === "down";
  return wedged || b.narrow === b.a || b.narrow === b.b ? narrowEnd(b, degrees(bonds)) : freshNarrow(b, atoms, bonds);
}
type Side = NonNullable<Bond["doubleMode"]>;
type Look = "left" | "center" | "right";

/**
 * The side a double bond is drawn on by itself (`doubleMode` "auto"), left or right of it from its first atom to its second, or
 * in the middle: the drawing's own rule (lib/chem/doubleSides, IUPAC 2008 GR-1.10), read over the bonds given.
 */
export function doubleSideAuto(b: Link, atoms: readonly At[], bonds: readonly (Link & { order?: number })[]): Look {
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  if (!index.has(b.a) || !index.has(b.b)) return "center";
  // (the bonds in their order, as the drawing takes them: the one asked about - written as it is asked, and after the rest where
  //  they do not hold it - as a double bond whose side Meno chooses, every other as it is, its own side not asked for)
  const drawn = bonds.filter((x) => ofTheStructure(x) && index.has(x.a) && index.has(x.b));
  if (!drawn.some((x) => x.id === b.id)) drawn.push(b);
  const sides = doubleBondSides(
    atoms.map((a) => ({ x: a.x, y: a.y, el: a.el ?? "C", ...(a.charge ? { charge: a.charge } : {}), ...(a.hs != null ? { hs: a.hs } : {}) })),
    drawn.map((x) => (x.id === b.id ? { a1: index.get(b.a)!, a2: index.get(b.b)!, order: 2, doubleMode: "auto" as const } : { a1: index.get(x.a)!, a2: index.get(x.b)!, order: x.order ?? 1, doubleMode: "center" as const })),
  );
  const sgn = sides.get(drawn.findIndex((x) => x.id === b.id));
  return sgn == null ? "center" : sgn > 0 ? "left" : "right";
}

/**
 * What a double-click makes of a bond, the cycle drawing wants: one that is not double becomes a double drawn on its own side,
 * the side Meno chooses; a double one goes one step round its sides - its own side, the middle, the other side, and its own
 * again (one in the middle by itself: the middle, the left, the right) - so that three steps bring it back, the middle always
 * among them, each a look it has not now.
 */
export function doubleClickPatch(b: Link & Pick<Bond, "order" | "doubleMode">, atoms: readonly At[], bonds: readonly (Link & { order?: number })[]): Partial<Bond> {
  if (b.order !== 2) return { order: 2, doubleMode: "auto", stereo: "none", display: undefined, dative: undefined };
  const dm: Side = b.doubleMode ?? "auto";
  const own = doubleSideAuto(b, atoms, bonds);
  const now: Look = dm === "auto" ? own : dm;
  // (its own side, the middle, the other side - centred by itself: the middle, the left, the right)
  const looks: Look[] = own === "center" ? ["center", "left", "right"] : [own, "center", own === "left" ? "right" : "left"];
  const next = looks[(looks.indexOf(now) + 1) % looks.length];
  return { doubleMode: next === own ? "auto" : next };
}

/** The keys that set a bond's kind, with the pointer on it (docs/EDITOR-2D.md, *Bond keys*). */
export type BondKey = 1 | 2 | 3;

/**
 * What a bond key makes of the bond under the pointer (the maintainer, 2026-11-04: pressed again, it goes on round), as all
 * it is: 1, a single - on a single, its round (`singleRoundPatch`); 2, a double - on a double, the double-click's sides
 * (`doubleClickPatch`); 3, a triple.
 */
export function bondKeyPatch(key: BondKey, b: Link & Pick<Bond, "order" | "doubleMode" | "stereo" | "narrow" | "display" | "dative">, atoms: readonly At[], bonds: readonly Link[]): Partial<Bond> {
  const plain = { stereo: "none" as const, display: undefined, dative: undefined, quadruple: undefined };
  if (key === 3) return { order: 3, ...plain };
  if (key === 2) return b.order === 2 ? { order: 2, ...plain, ...doubleClickPatch(b, atoms, bonds) } : doubleClickPatch(b, atoms, bonds);
  return b.order === 1 ? { order: 1, display: undefined, dative: undefined, ...singleRoundPatch(b, roundNarrow(b, atoms, bonds)) } : { order: 1, ...plain };
}

/**
 * What a kind chosen from a bond's menu makes of a bond that is not that kind already (`bondKindPatch`): a wedge or a hashed wedge
 * narrow at the end a wedge freshly given to that bond is narrow at - its stereocentre, else the end on the structure's side
 * (`freshNarrow`) - whatever end the bond was narrow at before (a plain bond the click's round left narrow at its other end, a wedge
 * turned about from its menu). Only the click's round, and the wedge's own icon pressed again (`bondKindStepPatch`), turn a wedge's
 * narrow end.
 */
export function bondKindPatchOn(kind: BondKindName, b: Pick<Bond, "a" | "b"> & { order?: Bond["order"] }, atoms: readonly At[], bonds: readonly Link[]): Partial<Bond> {
  const patch = bondKindPatch(kind);
  // (a bond made double: drawn on the side Meno chooses, whatever side it had when it was double before)
  if (kind === "double") return b.order === 2 ? patch : { ...patch, doubleMode: "auto" };
  if (kind !== "wedge" && kind !== "hashed-wedge") return patch;
  return { ...patch, narrow: freshNarrow(b, atoms, bonds) };
}

/**
 * What a kind chosen from a bond's menu makes of a bond: that kind (`bondKindPatchOn`) - or, where the bond already has it, one
 * step on in the kind's own round (the maintainer, 2026-11-14): a wedge or a hashed wedge narrow at its other end; a double
 * bond's second line on its next side, as a double-click puts it; a single, a triple or any other kind as it is (nothing).
 */
export function bondKindStepPatch(kind: BondKindName, b: Link & Pick<Bond, "order" | "doubleMode" | "stereo" | "narrow" | "display" | "dative" | "quadruple">, atoms: readonly At[], bonds: readonly Link[]): Partial<Bond> {
  if (bondKindOf(b) !== kind) return bondKindPatchOn(kind, b, atoms, bonds);
  if (kind === "wedge" || kind === "hashed-wedge") {
    const now = narrowEnd(b, degrees(bonds));
    return { narrow: now === b.a ? b.b : b.a };
  }
  if (kind === "double") return doubleClickPatch(b, atoms, bonds);
  return {};
}

/**
 * How a bond lies on the page, as its kind's icon shows it (the icons run from lower left up to the right): whether a wedge is
 * narrow at the icon's left end - the bond's left atom, or its upper one where it stands upright - and on which side of the
 * line a double bond's second line is drawn, seen so: "upper" (the icon's upper left), "lower" or "center".
 */
export function bondLie(b: Link & Pick<Bond, "narrow" | "doubleMode">, atoms: readonly At[], bonds: readonly Link[]): { narrowLeft: boolean; side: "upper" | "lower" | "center" } {
  const p = atoms.find((x) => x.id === b.a);
  const q = atoms.find((x) => x.id === b.b);
  if (!p || !q) return { narrowLeft: true, side: "center" };
  // (the atom at the icon's left: the bond's left one - the upper one, y up, where it stands all but upright)
  const aLeft = Math.abs(q.x - p.x) > 1e-6 * Math.max(1, Math.abs(q.y - p.y)) ? p.x < q.x : p.y > q.y;
  const left = aLeft ? b.a : b.b;
  const narrowLeft = narrowEnd(b, degrees(bonds)) === left;
  // (the side its second line is on, from a to b - "left" turning anticlockwise, y up - seen from the icon's left end)
  const dm = b.doubleMode ?? "auto";
  const side = dm === "auto" ? doubleSideAuto(b, atoms, bonds) : dm;
  if (side === "center") return { narrowLeft, side: "center" };
  const anticlockwise = (side === "left") === aLeft;
  return { narrowLeft, side: anticlockwise ? "upper" : "lower" };
}

/**
 * What a bond's right-click menu offers of its kinds (PartMenu `bondKind`), the menu opened on bond `id`: its kind, how it lies,
 * whether the menu acts on it alone, and a kind chosen - for the bonds selected, where it is among them, one step for all; the
 * bond's own kind chosen again, one step on in its round, each bond selected of that kind about itself; and the kinds it does not take, each
 * with why, in words (a quadruple bond, `quadrupleNot`: where any of the bonds it acts on takes none). None where it is no bond.
 */
export function bondKindMenu(
  st: { sel: { bonds: ReadonlySet<number> }; model: { atoms: readonly At[]; bonds: readonly (Link & Pick<Bond, "order" | "stereo" | "display" | "dative" | "narrow" | "doubleMode" | "quadruple">)[] }; setBondsKind: (ids: readonly number[], kind: BondKindName, stepOn?: boolean) => boolean },
  id: number,
): { current: BondKindName | null; lie: ReturnType<typeof bondLie>; one: boolean; refused: Partial<Record<BondKindName, string>>; choose: (kind: BondKindName) => void } | undefined {
  const bond = st.model.bonds.find((b) => b.id === id);
  if (!bond) return undefined;
  const ids = st.sel.bonds.has(id) ? [...st.sel.bonds] : [id];
  const current = bondKindOf(bond);
  const acted = new Set(ids);
  // (the bond's own kind stands, drawn from a SMILES between any two atoms)
  const not = current === "quadruple" ? null : (st.model.bonds.filter((b) => acted.has(b.id)).map((b) => quadrupleNot(b, st.model.atoms)).find((why) => why != null) ?? null);
  return { current, lie: bondLie(bond, st.model.atoms, st.model.bonds), one: ids.length === 1, refused: not ? { quadruple: not } : {}, choose: (kind) => void st.setBondsKind(ids, kind, kind === current) };
}

/** Whether `patch` would change nothing of `b`: each field as it reads where it is not set. */
export function patchChangesNothing(b: Partial<Bond>, patch: Partial<Bond>): boolean {
  const unset: Partial<Record<keyof Bond, unknown>> = { stereo: "none", doubleMode: "auto", dative: false };
  return (Object.keys(patch) as (keyof Bond)[]).every((k) => (b[k] ?? unset[k]) === (patch[k] ?? unset[k]));
}

/**
 * The bond key a key press is, or null: read by the key the hand pressed (`code`, the top row's or the keypad's), so that
 * a keyboard whose digits take Shift (AZERTY) or an input method that is on (Japanese, keyCode 229) sets it all the same;
 * none with Ctrl, Cmd or Alt held - those chords are others' (Cmd+1 fits the view) - nor a key held down and coming again.
 */
export function bondKeyOf(e: { code?: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; repeat?: boolean }): BondKey | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code ?? "");
  return m ? (Number(m[1]) as BondKey) : null;
}
