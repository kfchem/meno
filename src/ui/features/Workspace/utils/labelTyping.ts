/**
 * Typing a label: which key starts one, and what the text typed becomes.
 *
 * With an input method on (Japanese, say), a key pressed over an atom comes
 * as the input method's own - `key` is "Process" or the kana it will make,
 * and `keyCode` 229 - but the key the hand pressed is still in `code`. A
 * label is chemistry, typed in Latin letters, so that key is what starts
 * it. And while the input method is composing, the text in the box is its
 * own: changing it under it (capitalising the first letter) makes it put
 * its text in again, several times over. The label's own rules are applied
 * once the text is committed.
 */

import { abbreviationOf, GENERIC_SYMBOLS, NAMED_WHOLE } from "../../../../lib/chem/abbreviations";
import { elementHasCharge } from "../../../../lib/chem/chargeWritten";
import { isotopeMass } from "../../../../lib/chem/isotopes";
import { writesGroup } from "../../../../lib/chem/labelOnBonds";
import { implicitHydrogens } from "../../../../lib/chem/perception/hydrogens";
import { reagentOf } from "../../../../lib/chem/reagents";
import { rAtomTyped } from "../../../../lib/chem/rNumbers";
import type { AtomChem } from "../../../../lib/chem/molecule";
import type { Reading } from "../../../../lib/chem/smartLabel";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { EditorState } from "../store/types";
import { wholeStructures } from "./menuScope";
import { withTheirHydrogens } from "./selection";

type KeyLike = { key: string; code?: string; keyCode?: number; isComposing?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; getModifierState?: (key: "AltGraph") => boolean };

/** Whether `e` is pressed with AltGr held - as some browsers say it, Ctrl and Alt with it. */
const altGr = (e: KeyLike) => e.getModifierState?.("AltGraph") === true;

/**
 * Whether a key is one that may write - a label begun by it, or words over an arrow -, by what is held with it: nothing but Shift, AltGr,
 * or on a Mac Option, whose keys give signs. A key with Ctrl, ⌘ or Alt is a command's, Meno's or the system's.
 */
export const mayWrite = (e: KeyLike, mac = IS_MAC): boolean => altGr(e) || (!e.ctrlKey && !e.metaKey && (!e.altKey || mac));

/**
 * What a key pressed over an atom starts its label with, or null: a letter, or the "(" of a label begun by a group in parentheses,
 * (MeO)2CH. With Option or AltGr held only what it gives, never the letter on it.
 */
export function labelKey(e: KeyLike): string | null {
  const ime = e.isComposing || e.keyCode === 229;
  if (!ime && /^[a-zA-Z(]$/.test(e.key)) return e.key;
  // an input method's key: the letter on the key pressed; a "(", its full-width one too, by what is given, as its key differs from keyboard to keyboard
  if (ime && !e.altKey && !altGr(e)) {
    const m = /^Key([A-Z])$/.exec(e.code ?? "");
    return m ? m[1].toLowerCase() : /^[(\uff08]$/.test(e.key) ? "(" : null;
  }
  return null;
}

/** The signs on a key of their own wherever an input method for Chinese, Japanese or Korean is used, by the key. */
const SIGN_KEYS: Readonly<Record<string, string>> = { Minus: "-", Comma: ",", Period: ".", Slash: "/", NumpadSubtract: "-", NumpadAdd: "+", NumpadDecimal: ".", NumpadDivide: "/", NumpadMultiply: "*" };

/**
 * What a key pressed with a reaction arrow chosen starts its words with (./wordsTyped `begunOver`), or null: the letter a label
 * would start with (`labelKey`), or any other letter, a digit or a sign - never a space. An input method's key is again the one
 * the hand pressed: a letter, a capital with Shift; a digit or a sign by its key - with Shift, where keyboards differ, by what it
 * gives, if that is a sign. With Option or AltGr held, what the key gives, an input method on or not.
 */
export function wordsKey(e: KeyLike & { shiftKey?: boolean }): string | null {
  const ime = e.isComposing || e.keyCode === 229;
  const letter = labelKey(e);
  if (letter) return ime && e.shiftKey ? letter.toUpperCase() : letter;
  const one = e.key && [...e.key].length === 1 ? e.key : "";
  if (!ime || e.altKey || altGr(e)) return /[\p{L}\p{N}\p{P}\p{S}]/u.test(one) ? one : null;
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code ?? "")?.[1];
  if (!e.shiftKey && (digit || SIGN_KEYS[e.code ?? ""])) return digit ?? SIGN_KEYS[e.code!];
  // (a full-width sign as the ordinary one)
  const given = one.normalize("NFKC");
  return /^[!-/:-@[-`{-~]$/.test(given) ? given : null;
}

/**
 * What a label reads as (lib/chem/smartLabel `Reading`): an element - with
 * its H, its charge, its mass number - or a charge alone, an Rgroup, or
 * a symbol for a kind of group (PG, Nu), or what the abbreviations read - Meno's, the user's own, those put together
 * by rule - part of a structure; a reagent or a complex, a whole molecule,
 * by a reagent's name where the reagents list it (TBME, CPME) - not by a
 * formula read by rule (HOAc, H2Zn, PdCl2); a ligand by its name, named
 * too; an atom carrying a group (NBoc, ONa), so marked. A group named as an element is - Ac,
 * Pr, Ts, Fm, At - is the group (the maintainer, 2026-10-10). `anyMass` as in `readLabel`.
 */
export function labelReading(label: string, anyMass = false): Reading {
  if (!label) return null;
  const read = elementRead(label, isElementSymbol, anyMass);
  const named = abbreviationOf(label);
  if (read.kind === "element" && named && isElementSymbol(label)) return { whole: false };
  if (read.kind !== "text") return { whole: false, ...(read.kind === "element" ? { element: read.el } : {}) };
  if (rAtomTyped(label)) return { whole: false };
  // (a symbol for a kind of group - PG, Nu, Hal - alone, or behind what
  // reads as part of a structure: OPG, NHPG, CH2Hal - its element said, so
  // that none after uranium is read from letters typed small: NHPG, not NhPG)
  const generic = named ? undefined : [...GENERIC_SYMBOLS.keys()].find((g) => label.endsWith(g));
  if (generic && label === generic) return { whole: false };
  const before = generic && !NAMED_WHOLE.has(label.slice(0, -generic.length)) ? labelReading(label.slice(0, -generic.length)) : null;
  if (before && !before.whole) return { whole: false, ...(before.element ? { element: before.element } : {}) };
  // (an atom with what it carries, spelled out - CHF, SiMe2, SO3Na -: a group on its bonds, lib/chem/labelOnBonds. CO is a ligand's name
  //  first: an OC typed left of a metal stays as it is written)
  if (!named) return label.trim() !== "CO" && writesGroup(label) ? { whole: false, carrying: true } : null;
  if (named.kind === "reagent" && reagentOf(label.trim())) return { whole: true, named: true };
  // (a ligand by its name - TFP, dppf - is named too, part of a structure as it is; an atom carrying a group says so)
  return { whole: named.kind === "reagent" || named.kind === "complex", ...(named.kind === "ligand" ? { named: true } : {}), ...(named.carrying ? { carrying: true } : {}) };
}

/**
 * What a typed label says of its atom. An element's symbol, with the
 * mass number of an isotope it has (lib/chem/isotopes) before it, its H after it and a charge last - 13C,
 * NH3+, O-, Fe2+, Fe+2, N++ - is that element with that charge (the H the
 * drawing works out for itself, as it does for any atom; an element it
 * works out none for - CuH, SnH3 - is a label with its H), its charge
 * behind a space or in parentheses too: Fe 3+, Fe(3+). A figure before the
 * sign is the charge where the element can have it, else a count: I3- is
 * three iodines, C60- a cage (lib/chem/chargeWritten). A charge alone -
 * +, 2-, - - is the atom as it is with that charge. Anything else - Me,
 * OMe, CO2H - is a label, as typed, with no charge.
 */
export type ReadLabel =
  | { kind: "element"; el: string; charge: number; isotope?: number }
  | { kind: "charge"; charge: number }
  | { kind: "text"; el: string };

const SIGN = "[+\\-\\u2212]";

/** A charge as typed - +, ++, 2+, +2, -, 3- - or null. */
function readCharge(s: string): number | null {
  if (!s) return 0;
  const sign = (c: string) => (c === "+" ? 1 : -1);
  let m = new RegExp(`^(${SIGN})\\1*$`).exec(s);
  if (m) return sign(m[1]) * s.length;
  m = new RegExp(`^(\\d+)(${SIGN})$`).exec(s) ?? new RegExp(`^(${SIGN})(\\d+)$`).exec(s);
  if (!m) return null;
  const [n, c] = /\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
  return sign(c) * Number.parseInt(n);
}

/** `text` as a label. `anyMass`: a number before a symbol is given as its mass though the element has no such isotope - a figure's, whose reader says so and leaves it out. */
export function readLabel(text: string, isElement: (s: string) => boolean, anyMass = false): ReadLabel {
  const read = elementRead(text, isElement, anyMass);
  // (a metal, or tin, with its H, the drawing giving it none: the label as typed, where Meno reads one - CuH, SnH3, as CuMe and SnMe3 are)
  const itsH = read.kind === "element" && /^\s*[A-Z][a-z]?H/.test(text) && !implicitHydrogens(read.el, 0);
  return itsH && abbreviationOf(text.trim()) ? { kind: "text", el: text.trim() } : read;
}

/** What a typed label says of its atom by its letters alone: the element, whatever H is typed on it. */
function elementRead(text: string, isElement: (s: string) => boolean, anyMass = false): ReadLabel {
  const t = text.trim();
  const alone = readCharge(t);
  if (t && alone != null) return { kind: "charge", charge: alone };
  // (N2+ is a diazonium's N2 with its one +, no nitrogen of two charges)
  if (t === "N2+") return { kind: "element", el: "N2", charge: 1 };
  const m = new RegExp(`^(\\d{1,3})?([A-Z][a-z]?)(H\\d*)?(?:((?:${SIGN}|\\d)*)| ((?:${SIGN}|\\d)+)| ?\\(((?:${SIGN}|\\d)+)\\))$`).exec(t);
  if (m && isElement(m[2])) {
    const written = m[4] ?? m[5] ?? m[6];
    const read = readCharge(written);
    // (a figure straight before the sign may be a count, one first behind the sign, a space or a bracket not)
    const counted = m[4] && !m[3] && /^\d/.test(m[4]) && read != null && !elementHasCharge(m[2], read);
    const charge = counted ? null : read;
    const isotope = m[1] ? Number.parseInt(m[1]) : null;
    // (a mass number the element has: 80C and 24h are a temperature and a time)
    if (charge != null && (isotope == null || anyMass || isotopeMass(m[2], isotope) != null)) {
      return { kind: "element", el: m[2], charge, ...(isotope != null ? { isotope } : {}) };
    }
  }
  return { kind: "text", el: t };
}

/**
 * An atom's label as it is typed: the mass number, the symbol and the
 * charge (2+, -), what `readLabel` reads back. A carbon with none of them
 * is typed as nothing - its label is its bonds' meeting.
 */
export function labelTextOf(a: { el: string; charge?: number; isotope?: number; rgroups?: number[] }): string {
  // (an Rgroup as it is typed: R1, and R1,2 for one that is 1 or 2)
  if (a.el === "R#") return `R${a.rgroups?.join(",") ?? ""}`;
  const q = a.charge ?? 0;
  // (one the element cannot have, given it otherwise, sign first: I-3, which reads back as that)
  const [n, sign] = [Math.abs(q) === 1 ? "" : String(Math.abs(q)), q > 0 ? "+" : "-"];
  const charge = !q ? "" : elementHasCharge(a.el, q) || !n ? n + sign : sign + n;
  if (a.el === "C" && !q && !a.isotope) return "";
  return `${a.isotope ?? ""}${a.el}${charge}`;
}

/**
 * Whether `text`, written on atom `a`, is the label it has already, of no reading of Meno's but with a group behind it, from a reader or a
 * file: R2N over an N with the substituent R(2), a chemist's own word for a group. Kept as it is, what is behind it too: its letters alone
 * would say less, or something else - R2N an N with two R's.
 */
export const labelKeptOver = (a: Parameters<typeof labelTextOf>[0] & Pick<AtomChem, "abbrev">, text: string): boolean =>
  !!a.abbrev && text === labelTextOf(a) && !labelReading(text);

/**
 * Where a letter typed begins a label (docs/EDITOR-2D.md, *Labels typed in place*): on the atom under the pointer when it is
 * not among those selected; with whole structures selected (`whole`), on the atom under the pointer alone, and on nobody with
 * the pointer on none - nobody relabels a whole molecule; else on the selection's atoms, the pointer on one of them or on the
 * page - the caret on the one nearest the pointer `at` (on the page; none known, the one chosen first, `anchor`, or the
 * first) - and, with no atom selected, on the atom under the pointer; nowhere with neither. `atoms`, every atom it is written
 * on, where there are several.
 */
export function labelBegunOn(
  selected: readonly { id: number; x: number; y: number }[],
  hovered: number | null,
  at: { x: number; y: number } | null,
  anchor: number | null,
  whole = false,
): { id: number; atoms?: number[] } | null {
  if (hovered != null && !selected.some((a) => a.id === hovered)) return { id: hovered };
  if (whole) return hovered != null ? { id: hovered } : null;
  if (!selected.length) return null;
  const near = at
    ? selected.reduce((m, a) => (Math.hypot(a.x - at.x, a.y - at.y) < Math.hypot(m.x - at.x, m.y - at.y) ? a : m))
    : (selected.find((a) => a.id === anchor) ?? selected[0]);
  return selected.length > 1 ? { id: near.id, atoms: selected.map((a) => a.id) } : { id: near.id };
}

/**
 * Where a letter typed begins a label with the selection `st` holds and the atom under the pointer `hovered` (`labelBegunOn`):
 * whole structures are the menu's own (`wholeStructures`, utils/menuScope), more than one atom or bond selected - an atom
 * selected by itself is one atom. A bond selected never gives its two atoms the label: the atoms selected take it, and with
 * bonds alone selected it is the atom under the pointer's, as with nothing selected - and nobody's with the pointer on none.
 * A structure with all of it selected but H's drawn at its stereocentres is whole here too (utils/selection `withTheirHydrogens`).
 */
export function labelBegunOnSelection(
  st: Pick<EditorState, "model" | "sel" | "selAnchor">,
  hovered: number | null,
  at: { x: number; y: number } | null,
): { id: number; atoms?: number[] } | null {
  const selected = st.model.atoms.filter((a) => st.sel.atoms.has(a.id));
  const whole = st.sel.atoms.size + st.sel.bonds.size > 1 && wholeStructures({ model: st.model, sel: withTheirHydrogens(st.model, st.sel) });
  return labelBegunOn(selected, hovered, at, st.selAnchor, whole);
}
