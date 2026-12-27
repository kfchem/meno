import { anionOf, chargedBrackets, HIGHEST_STATE, longestGroup, partsOf, type Part } from "./formula";
import { complexStructure, counterIonStructure, structureFormula, type GroupStructure } from "./ligands";
import { alwaysIonic, drawnRoundMetal } from "./perception/elements";
import type { SmilesAtom } from "./smiles";
import { movedAtom, movedBond } from "./structureBonds";

/**
 * Ions written in square brackets, and the salts written of them: [BF4]-, [NH4]+, [MnO4]-, [SiF6]2-, each with its charge behind the
 * brackets; and a salt with its cations first, [NBu4][PF6], K2[PtCl4], K4[Fe(CN)6] - or with none about its anion, Na2PdCl4, K2Cr2O7 -
 * whose anion has the charge its cations leave it. A complex in the brackets is read as every complex is (./ligands `complexStructure`).
 */

type GroupOf = (label: string) => GroupStructure | null;

/** The metals whose MO4 ions chemists write, each up to its highest oxidation state: manganate and permanganate, chromate, ferrate, vanadate. */
const TETRAOXO: ReadonlyMap<string, number> = new Map([...[...HIGHEST_STATE].filter(([, state]) => state > 4), ["Fe", 6]]);
/** The metals of dichromate and its like: two MO3 joined by an O. */
const HEPTAOXO: ReadonlySet<string> = new Set(["Cr", "Mo", "W"]);

/**
 * A metal's oxoanion of `charge` negative charges, each on an O of its own, the rest of the O by double bonds: MO4, tetrahedral, and
 * M2O7 of two, its middle O between the two metals. Null of any other text, and where the charge would take the metal past its highest state.
 */
function metallate(text: string, charge: number): GroupStructure | null {
  const m = /^([A-Z][a-z]?)(?:O4|(2)O7)$/.exec(text);
  if (!m) return null;
  const [, el, two] = m;
  if (two ? charge !== 2 || !HEPTAOXO.has(el) : charge > 3 || !(8 - charge <= (TETRAOXO.get(el) ?? 0))) return null;
  const atoms: SmilesAtom[] = [];
  const bonds: GroupStructure["bonds"] = [];
  const metal = () => atoms.push({ el, hs: 0 }) - 1;
  const oxygen = (on: number, charged: boolean) => bonds.push({ a1: on, a2: atoms.push({ el: "O", hs: 0, ...(charged ? { charge: -1 } : {}) }) - 1, order: charged ? 1 : 2 });
  if (!two) {
    const at = metal();
    for (let k = 0; k < 4; k++) oxygen(at, k < charge);
    return { atoms, bonds, attach: [] };
  }
  const ends = [metal(), metal()];
  const between = atoms.push({ el: "O", hs: 0 }) - 1;
  for (const at of ends) {
    bonds.push({ a1: at, a2: between, order: 1 });
    for (let k = 0; k < 3; k++) oxygen(at, k < 1);
  }
  return { atoms, bonds, attach: [] };
}

/** The centres that take one part more than their valence, as a cation of one charge: ammonium, phosphonium, oxonium, sulfonium. */
const ONIUM: Readonly<Record<string, number>> = { N: 4, P: 4, As: 4, O: 3, S: 3 };

/** A cation of one charge: one of `ONIUM`'s atoms with as many hydrogens and groups bound by one bond as it takes so - NH4, NBu4, PPh4, SMe3 - or null. */
function oniumOf(parts: readonly Part[]): GroupStructure | null {
  const isH = (p: Part) => p.kind === "element" && p.el === "H";
  const centres = parts.filter((p) => p.kind === "element" && p.el in ONIUM);
  const [centre] = centres;
  if (centres.length !== 1 || centre.kind !== "element" || parts.length !== ONIUM[centre.el] + 1) return null;
  const rest = parts.filter((p) => p !== centre && !isH(p));
  if (rest.some((p) => p.kind === "element" || p.s.atoms[p.s.attach[0]].el !== "C")) return null;
  const atoms: SmilesAtom[] = [{ el: centre.el, hs: parts.length - 1 - rest.length, charge: 1 }];
  const bonds: GroupStructure["bonds"] = [];
  for (const p of rest) {
    if (p.kind === "element") continue;
    const at = atoms.length;
    atoms.push(...p.s.atoms.map((a) => movedAtom(a, (i) => i + at, 0)));
    bonds.push(...p.s.bonds.map((b) => movedBond(b, (i) => i + at, 0)), { a1: 0, a2: p.s.attach[0] + at, order: 1 });
  }
  return { atoms, bonds, attach: [] };
}

/** The ion of `charge` that `text` writes without it, no complex's: BF4 of -1, SiF6 of -2, MnO4 of -1, NBu4 of +1. Null of any other. */
function ionOf(text: string, charge: number, groupOf: GroupOf): GroupStructure | null {
  const listed = charge === -1 ? counterIonStructure(text) : null;
  if (listed) return listed;
  const metal = charge < 0 ? metallate(text, -charge) : null;
  if (metal) return metal;
  // (its elements first: NO3 is no three nitroso)
  for (const group of [() => undefined, longestGroup(groupOf)]) {
    const parts = partsOf(text, group, groupOf);
    const ion = parts && parts.length > 1 ? (charge < 0 ? anionOf(parts, -charge) : charge === 1 ? oniumOf(parts) : null) : null;
    if (ion) return ion;
  }
  return null;
}

/** The index of the bracket that closes the one opened at the start of `text`, or -1. */
function closing(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "[" || text[i] === "(") depth++;
    else if ((text[i] === "]" || text[i] === ")") && !--depth) return i;
  }
  return -1;
}

/** Ammonium and its like at the start of a salt with no brackets about them: NH4PF6, NBu4PF6. */
const BARE_ONIUM = /^N(?:H|Me|Et|Pr|nPr|n-Pr|Bu|nBu|n-Bu)4(?!\d)/;

/** The cations a salt's formula begins with - alkali metals, each with its count (K4, Na2), ammoniums and phosphoniums (NH4, (NH4)2, [NBu4]) - and what is written after them. */
function cationsFirst(label: string, groupOf: GroupOf): { cations: GroupStructure[]; rest: string } | null {
  const cations: GroupStructure[] = [];
  let rest = label;
  while (rest) {
    let ion: GroupStructure | null = null;
    let after = "";
    const alkali = /^[A-Z][a-z]?/.exec(rest)?.[0] ?? "";
    const bare = BARE_ONIUM.exec(rest)?.[0];
    if (bare) [ion, after] = [ionOf(bare, 1, groupOf), rest.slice(bare.length)];
    else if (alkali === "Li" || alwaysIonic.has(alkali)) [ion, after] = [{ atoms: [{ el: alkali, hs: 0, charge: 1 }], bonds: [], attach: [] }, rest.slice(alkali.length)];
    else if (/^[[(]/.test(rest)) {
      const end = closing(rest);
      ion = end > 0 ? ionOf(rest.slice(1, end), 1, groupOf) : null;
      after = rest.slice(end + 1);
    }
    if (!ion) break;
    const count = /^\d+/.exec(after)?.[0] ?? "";
    for (let k = 0; k < Number(count || 1); k++) cations.push(ion);
    rest = after.slice(count.length);
  }
  return cations.length && rest ? { cations, rest } : null;
}

/** A complex anion written with no brackets about it in a salt of alkali metals: one metal with halides or cyanides alone (PtCl4, Fe(CN)6). */
const BARE_COMPLEX = /^([A-Z][a-z]?)(?:(?:F|Cl|Br|I)\d*|\(CN\)\d*)$/;

/**
 * An ion in square brackets, its charge behind them, that is no complex - or a salt written as its ions, its cations first - as those
 * ions, or null of any other label. The anion's charge is what its cations leave it: K2[PtCl4] is two K+ and [PtCl4]2-, and a formula
 * whose charges come out even in no such way is not read.
 */
export function ionsWritten(label: string, groupOf: GroupOf): (GroupStructure & { name: string }) | null {
  const one = chargedBrackets(label);
  if (one) {
    const ion = ionOf(one.body.slice(1, -1), one.charge, groupOf);
    return ion && { ...ion, name: label };
  }
  const first = cationsFirst(label, groupOf);
  if (!first) return null;
  const { cations, rest } = first;
  const end = /^[[(]/.test(rest) ? closing(rest) : -1;
  const text = end > 0 ? rest.slice(1, end) : rest;
  const count = end > 0 ? rest.slice(end + 1) : "";
  if (count && !/^[1-9]\d*$/.test(count)) return null;
  const anions = Number(count || 1);
  const charge = cations.length / anions;
  if (!Number.isInteger(charge)) return null;
  const bare = end < 0 ? BARE_COMPLEX.exec(text) : null;
  const complex = (end > 0 && rest[0] === "[") || (bare && drawnRoundMetal.has(bare[1]));
  const anion: GroupStructure | null = ionOf(text, -charge, groupOf) ?? (complex ? complexStructure(`[${text}]${charge}-`, groupOf) : null);
  if (!anion) return null;
  const atoms: SmilesAtom[] = [];
  const bonds: GroupStructure["bonds"] = [];
  const haptic: NonNullable<GroupStructure["haptic"]> = [];
  const axes: NonNullable<GroupStructure["axes"]> = [];
  for (const s of [...cations, ...Array.from({ length: anions }, () => anion)]) {
    const at = atoms.length;
    atoms.push(...s.atoms.map((a) => movedAtom(a, (i) => i + at)));
    bonds.push(...s.bonds.map((b) => movedBond(b, (i) => i + at)));
    for (const x of s.axes ?? []) axes.push({ atoms: [x.atoms[0] + at, x.atoms[1] + at], refs: [x.refs[0] + at, x.refs[1] + at], sense: x.sense });
    for (const h of s.haptic ?? []) haptic.push({ star: h.star + at, atoms: h.atoms.map((i) => i + at) });
  }
  const s: GroupStructure = { atoms, bonds, attach: [], ...(haptic.length ? { haptic } : {}), ...(axes.length ? { axes } : {}), ...(anion.untold ? { untold: true as const } : {}) };
  return { ...s, name: structureFormula(s) };
}
