import { ELEMENTS } from "./elements";
import { chargedBrackets } from "./formula";
import { counterIonStructure, ligandStructure, namedLigand, type GroupStructure, type StructureBond } from "./ligands";
import { hydrogenCounts } from "./perception/hydrogens";
import { reagentOf, smilesStructure } from "./reagents";

/**
 * Whether what a formula was read as is all of the formula: every atom and every charge it writes, none left out and none added. Asked in
 * one place (./abbreviations `composedOf`) of every formula read by rule - a complex's (./ligands), a salt's, an adduct's, a condensed one
 * (./condensed) - whatever its reader made of it: a reading that is not all of it is no reading, and the label stays the words it is.
 *
 * The label is counted by itself, beside its reader: it is taken apart into the names the dictionary has (groups, ligands, reagents) and
 * the elements, the longest first, each as often as its count and its brackets say, and one way of doing so must come to the structure's
 * own atoms, its H among them, and its charge.
 */

type GroupOf = (label: string) => GroupStructure | null;
/** How many of each element there are, deuterium as D, and the charge, as `CHARGE`. */
type Atoms = ReadonlyMap<string, number>;
const CHARGE = "charge";

/** The longest name tried: longer than any is written. */
const LONGEST_NAME = 32;
const SYMBOLS: ReadonlySet<string> = new Set([...ELEMENTS.map((e) => e.symbol), "D"]);
const TRIFLUOROACETATE: Atoms = new Map([["C", 2], ["F", 3], ["O", 2]]);
/** What a formula says of how a part is bound, or of how its parts lie: no atom. */
const HOW_BOUND = /^(?:(?:[μηκ]\d*|mu\d*)-|(?:trans|cis|fac|mer)-)/;

/** A structure's atoms, with `open` the bonds a group or a ligand has outside it: its H as many as with them made. */
export function atomsHeld(s: GroupStructure, open: readonly { at: number; order: number }[] = []): Atoms {
  const outside = open.map((_, k) => s.atoms.length + k);
  const bonds: StructureBond[] = [...s.bonds, ...open.map((o, k) => ({ a1: o.at, a2: outside[k], order: o.order }) as StructureBond)];
  const hs = hydrogenCounts(
    [...s.atoms, ...open.map(() => ({ el: "*", hs: 0 }))].map((a) => ({ el: a.el, ...("charge" in a && a.charge ? { charge: a.charge } : {}), ...(a.hs != null ? { hs: a.hs } : {}) })),
    bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, ...(b.coordination ? { coordination: true } : {}), ...(b.quadruple ? { quadruple: true } : {}) })),
  );
  const out = new Map<string, number>();
  const add = (el: string, n: number) => n && out.set(el, (out.get(el) ?? 0) + n);
  s.atoms.forEach((a, i) => {
    if (a.el === "*") return;
    add(a.el === "H" && a.isotope === 2 ? "D" : a.el, 1);
    add("H", hs[i]);
    add(CHARGE, a.charge ?? 0);
  });
  return out;
}

/** What each name holds, by the groups it was read with: asked again and again as a label is typed. */
let named = new WeakMap<GroupOf, Map<string, Atoms | null>>();

/** Forgets what each name holds: the user's own may have changed. */
export function forgetNamesHeld(): void {
  named = new WeakMap();
}

function nameHolds(t: string, groupOf: GroupOf): Atoms | null {
  let seen = named.get(groupOf);
  if (!seen) named.set(groupOf, (seen = new Map()));
  if (!seen.has(t)) seen.set(t, read());
  return seen.get(t)!;
  function read(): Atoms | null {
    const ligand = namedLigand(t, true);
    if (ligand) {
      const s = ligandStructure(ligand.ligand, ligand.descriptor);
      const held = new Map(atomsHeld(s, s.attach.flatMap((at, k) => (s.double[k] ? [{ at, order: 2 }] : s.anionic[k] ? [{ at, order: 1 }] : []))));
      // (a ligand written as an anion, Cp*-, leaves its charge on the metal it is bound to: ./ligands `complexStructure`)
      held.delete(CHARGE);
      return held;
    }
    const group = groupOf(t);
    if (group) return atomsHeld(group, group.attach.map((at) => ({ at, order: 1 })));
    const counter = counterIonStructure(t);
    if (counter) {
      // (nor is a counter-anion's charge written, nor its cation's: BArF)
      const held = new Map(atomsHeld(counter));
      held.delete(CHARGE);
      return held;
    }
    const reagent = reagentOf(t)?.reagent;
    return reagent?.smiles ? atomsHeld(smilesStructure(reagent.smiles)) : null;
  }
}

/** Whether what `s` holds is all that `label` writes, and no more. */
export function holdsFormula(label: string, s: GroupStructure, groupOf: GroupOf): boolean {
  const ion = chargedBrackets(label);
  const whole = new Map(atomsHeld(s));
  const charge = (whole.get(CHARGE) ?? 0) - (ion?.charge ?? 0);
  whole.delete(CHARGE);
  if (charge) whole.set(CHARGE, charge);
  const text = ion?.body ?? label;

  const plus = (a: Atoms, b: Atoms, n: number): Atoms | null => {
    const sum = new Map(a);
    for (const [el, k] of b) {
      const now = (sum.get(el) ?? 0) + n * k;
      if (el !== CHARGE && now > (whole.get(el) ?? 0)) return null;
      if (now) sum.set(el, now);
      else sum.delete(el);
    }
    return sum;
  };
  const same = (a: Atoms) => a.size === whole.size && [...a].every(([el, n]) => whole.get(el) === n);
  const NONE: Atoms = new Map();

  /** What `t` may hold, each way of taking it apart once, the one by the longest names first; no way that has more than all of it. */
  function* ways(t: string): Generator<Atoms> {
    const been = new Set<string>();
    function* from(i: number, held: Atoms): Generator<Atoms> {
      const key = `${i}:${[...held].map(([el, n]) => el + n).sort()}`;
      if (been.has(key)) return;
      been.add(key);
      if (i >= t.length) {
        yield held;
        return;
      }
      /** On from `j`, behind a part that holds `part`, with its count. */
      function* counted(j: number, part: Atoms): Generator<Atoms> {
        const count = /^\d+/.exec(t.slice(j))?.[0] ?? "";
        const all = plus(held, part, count ? Number(count) : 1);
        if (all) yield* from(j + count.length, all);
        // (Ca2+, trans-[...]2+: the 2 its charge's)
        if (count.length !== 1 || !/[+\-\u2212]/.test(t[j + 1] ?? "")) return;
        const one = plus(held, part, 1);
        if (one) yield* from(j, one);
      }
      const how = HOW_BOUND.exec(t.slice(i));
      if (how) yield* from(i + how[0].length, held);
      if (/[\s,^]/.test(t[i])) yield* from(i + 1, held);
      // (an adduct's part, each with how many there are before it: CeCl3·7H2O)
      if (/[·•∙.]/.test(t[i]) || (i === 0 && /\d/.test(t[i]))) {
        const start = /\d/.test(t[i]) ? i : i + 1;
        const n = /^\d+/.exec(t.slice(start))?.[0] ?? "";
        const end = t.slice(start).search(/[·•∙.]/);
        for (const part of ways(t.slice(start + n.length, end < 0 ? t.length : start + end))) {
          const all = plus(held, part, n ? Number(n) : 1);
          if (all) yield* from(end < 0 ? t.length : start + end, all);
        }
        return;
      }
      // (a charge written, PF6-, Ca2+ - or a hyphen)
      const sign = /^(\d?)([+\-\u2212])/.exec(t.slice(i));
      if (sign) {
        if (sign[2] !== "+" && !sign[1]) yield* from(i + 1, held);
        const charged = plus(held, new Map([[CHARGE, sign[2] === "+" ? 1 : -1]]), Number(sign[1] || 1));
        if (charged) yield* from(i + sign[0].length, charged);
      }
      if (/\d/.test(t[i])) return;
      if (t[i] === "(" || t[i] === "[") {
        const j = closed(t, i);
        if (j < 0) return;
        const inner = t.slice(i + 1, j);
        const name = nameHolds(inner, groupOf);
        if (name) yield* counted(j + 1, name);
        for (const part of ways(inner)) yield* counted(j + 1, part);
      }
      for (let len = Math.min(t.length - i, LONGEST_NAME); len > 0; len--) {
        const part = t.slice(i, i + len);
        // (TFA on a metal is its trifluoroacetate, not the acid: ./ligands)
        if (part === "TFA") yield* counted(i + len, TRIFLUOROACETATE);
        const name = nameHolds(part, groupOf);
        if (name) yield* counted(i + len, name);
        if (!SYMBOLS.has(part)) continue;
        yield* counted(i + len, new Map([[part, 1]]));
      }
    }
    yield* from(0, NONE);
  }
  for (const way of ways(text)) if (same(way)) return true;
  return false;
}

/** The index of the bracket that closes the one at `i`, or -1. */
function closed(text: string, i: number): number {
  let depth = 0;
  for (let j = i; j < text.length; j++) {
    if (text[j] === "(" || text[j] === "[") depth++;
    else if ((text[j] === ")" || text[j] === "]") && !--depth) return j;
  }
  return -1;
}
