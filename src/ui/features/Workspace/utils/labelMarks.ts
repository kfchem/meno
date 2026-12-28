/**
 * The marks of labels an earlier Meno's file does not tell the whole of (docs/EDITOR-2D.md, *A group held under its label*): a group held
 * under its label that may have been turned over with the page and left as it was, unsaid, one whose ways out may stand in another
 * order than its bonds, and a label with no group under it that Meno reads otherwise now. Put as such a file is opened (chem/groupsSince), kept as a part read from a figure keeps its mark (Atom
 * `unsure`), and shown while the label is as it was then: drawn out, its bonds changed, or what is across its double bond on the other side,
 * it goes; and by its menu's *Labels checked*. Pure.
 */
import { groupReads } from "../../../../lib/fileForms";
import { heldAsItLies, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Atom, Bond, Model } from "../store/types";

/** How the mark of such a label is kept (Atom `unsure.as`): this, then what the label was (`labelsAs`). */
export const LABEL = "label|";

/** What such a mark can ask to be checked: E or Z, R or S, which atom of the group each of its bonds is at, what the label stands for. */
export type LabelDoubt = "read" | "ez" | "rs" | "ways";

/** The order they are said in. */
export const DOUBTS = ["read", "ways", "ez", "rs"] as const satisfies readonly LabelDoubt[];

/** What the ring at such a label says, one line to each doubt. */
export const LABEL_SAID: Readonly<Record<LabelDoubt, string>> = {
  ez: "Check E or Z here: an earlier version may have lost it when this label was turned over.",
  rs: "Check R or S here: an earlier version may have lost it when this label was turned over.",
  read: "Check what this label stands for: an earlier version read it as something else.",
  ways: "Check which atom each bond is at here: an earlier version may have exchanged them.",
};

/** What a structure's note says of `n` labels in one doubt: of one alone as its ring says it. */
export function labelsSaid(doubt: LabelDoubt, n: number): string {
  if (n === 1) return LABEL_SAID[doubt];
  if (doubt === "read") return `Check what ${n} labels stand for: an earlier version read them as something else (ringed).`;
  if (doubt === "ways") return `Check which atom each bond is at, at ${n} labels: an earlier version may have exchanged them (ringed).`;
  return `Check ${doubt === "ez" ? "E or Z" : "R or S"} at ${n} labels: an earlier version may have lost it when they were turned over (ringed).`;
}

/**
 * What each label of `model` is, as far as its mark goes: its text, its charge and its bonds' orders, and on which side of
 * each double bond out of it what is beyond lies, against its own group: read at the two atoms that bond joins, wherever they lie under the
 * two labels. A turn, a turn over - which exchanges the wedges at it - and Clean-up leave all of it.
 */
export function labelsAs(model: Pick<Model, "atoms" | "bonds">): (a: Atom) => string {
  let drawn: Drawn | null = null;
  return (a) => (a.abbrev || !isElementSymbol(a.el) ? labelAs(a, (drawn ??= drawnOf(model))) : "");
}

type P = { x: number; y: number };
/** A drawing as the marks of its labels read it: its atoms, each one's bonds, and the group a label holds as it lies, read once. */
type Drawn = { atoms: ReadonlyMap<number, Atom>; bonds: ReadonlyMap<number, readonly Bond[]>; lies: (a: Atom) => NonNullable<Atom["abbrev"]> | null };

function drawnOf(model: Pick<Model, "atoms" | "bonds">): Drawn {
  const atoms = new Map(model.atoms.map((a) => [a.id, a]));
  const bonds = new Map<number, Bond[]>(model.atoms.map((a) => [a.id, []]));
  for (const b of model.bonds) {
    bonds.get(b.a)?.push(b);
    bonds.get(b.b)?.push(b);
  }
  const beside = standingBeside(model);
  const lying = new Map<number, NonNullable<Atom["abbrev"]> | null>();
  const lies = (a: Atom) => {
    if (!lying.has(a.id)) lying.set(a.id, groupReads(a.abbrev) && a.abbrev!.atoms.length ? heldAsItLies(a.abbrev!, beside(a.id)[0]) : null);
    return lying.get(a.id)!;
  };
  return { atoms, bonds, lies };
}

/** The atom the bond `b` is at in `a`, by its place in the group `a` holds: 0 where it holds none. */
function wayOf(a: Atom, b: Bond, drawn: Drawn): number {
  const held = drawn.lies(a);
  return held ? (held.attach[drawn.bonds.get(a.id)!.indexOf(b)] ?? held.attach[0] ?? 0) : 0;
}

/** Where that atom lies. */
function placeOf(a: Atom, b: Bond, drawn: Drawn): P {
  const at = drawn.lies(a)?.atoms[wayOf(a, b, drawn)];
  return at ? { x: a.x + at.x, y: a.y + at.y } : a;
}

/** Where the atoms bonded to that atom lie but for the one across `b`: in its group, then on the page, in the drawing's order. */
function nextTo(a: Atom, b: Bond, drawn: Drawn): P[] {
  const [held, way] = [drawn.lies(a), wayOf(a, b, drawn)];
  const own = held ? held.bonds.flatMap((h) => (h.a1 === way ? [held.atoms[h.a2]] : h.a2 === way ? [held.atoms[h.a1]] : [])).map((p) => ({ x: a.x + p.x, y: a.y + p.y })) : [];
  const out = drawn.bonds.get(a.id)!.flatMap((c) => {
    const far = drawn.atoms.get(c.a === a.id ? c.b : c.a);
    return c === b || !far || wayOf(a, c, drawn) !== way ? [] : [placeOf(far, c, drawn)];
  });
  return [...own, ...out];
}

function labelAs(a: Atom, drawn: Drawn): string {
  const own = drawn.bonds.get(a.id)!;
  const sides = own.flatMap((b) => {
    const far = drawn.atoms.get(b.a === a.id ? b.b : b.a);
    if (b.order !== 2 || !far) return [];
    const [at, to] = [placeOf(a, b, drawn), placeOf(far, b, drawn)];
    const line = { x: to.x - at.x, y: to.y - at.y };
    // (on the line of the bond, or as good as: on neither side)
    const side = (p: P): -1 | 0 | 1 => {
      const [x, y] = [p.x - at.x, p.y - at.y];
      const s = (line.x * y - line.y * x) / (Math.hypot(line.x, line.y) * Math.hypot(x, y) || 1);
      return Math.abs(s) < 0.01 ? 0 : s > 0 ? 1 : -1;
    };
    const its = nextTo(a, b, drawn).map(side).find((s) => s !== 0) ?? 0;
    return [nextTo(far, b, drawn).map((p) => side(p) * its).join()];
  });
  return `${LABEL}${[a.el, a.charge ?? 0, own.map((b) => b.order).join(), ...sides].join("|")}`;
}

/**
 * The atoms of `laid`, the drawing `was` laid out anew: each label whose mark stood in `was` marked still, whichever side the layout put what is
 * across its double bond on - no layout tells what the file did not - and what the layout itself says of it said after that, on the one ring.
 */
export function labelMarksKept(was: Pick<Model, "atoms" | "bonds">, laid: Pick<Model, "atoms" | "bonds">): Atom[] {
  const marked = was.atoms.filter((a) => a.unsure?.as.startsWith(LABEL));
  if (!marked.length) return laid.atoms;
  const [before, now] = [labelsAs(was), labelsAs(laid)];
  const stood = new Map(marked.flatMap((a) => (before(a) === a.unsure!.as ? [[a.id, a.unsure!.said] as const] : [])));
  return laid.atoms.map((a) => {
    const said = stood.get(a.id);
    // (a label drawn out as its atoms by the layout is asked nothing more)
    if (!said || !now(a)) return a;
    const unsure = { said: [...new Set([...said, ...(a.unsure?.said ?? [])])], as: now(a) };
    return a.unsure?.as === unsure.as && a.unsure.said.length === unsure.said.length ? a : { ...a, unsure };
  });
}

/** What the mark of a label in the doubts `doubts` says, a line to each. */
export const labelSaid = (doubts: ReadonlySet<LabelDoubt>): string[] => DOUBTS.filter((d) => doubts.has(d)).map((d) => LABEL_SAID[d]);

/** The doubts the mark of the label `a` says. */
export function doubtsOf(a: Pick<Atom, "unsure">): LabelDoubt[] {
  if (!a.unsure?.as.startsWith(LABEL)) return [];
  return DOUBTS.filter((d) => a.unsure!.said.includes(LABEL_SAID[d]));
}
