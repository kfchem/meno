/**
 * A complete label given a charge by the keys (docs/EDITOR-2D.md, *Charge and radical*): CO2H with a minus is the carboxylate, CO2-, and
 * CH2NH2 with a plus the ammonium, CH2NH3+ - the charge on the group's own acidic or basic atom, its H gone from it or come to it, and not
 * on the atom the label is bound by. Which atom that is, is read from the group's structure, and the label written for it is taken only
 * where it reads as just that structure: where a group has no such atom, or no label says it, there is none, and nothing is guessed.
 *
 * Pure: labels in, a label out.
 */
import { drawnAsSaid, labelRead } from "./labelRead";
import { turnedOnBond } from "./labelTurned";
import { sameStructure, type GroupStructure } from "./ligands";

type Read = ReturnType<typeof drawnAsSaid>;

/** The one bond a label stands on here, a single one, from its left. */
const ON = [{ x: -1, y: 0, order: 1 }];

/** What a label on one bond reads as, its H on each atom said; null for an element, and for one that takes more bonds. */
function read(label: string): Read | null {
  const s = labelRead(label, ON);
  return s && s.attach.length === 1 && s.atoms.length > 1 ? drawnAsSaid(s) : null;
}

/** The atoms bound to atom `i`, each with the bond's order. */
const near = (s: GroupStructure, i: number) => s.bonds.flatMap((b) => (b.a1 === i ? [{ to: b.a2, order: b.order }] : b.a2 === i ? [{ to: b.a1, order: b.order }] : []));
/** Whether atom `i` is the middle of an acyl, a sulfonyl or a phosphoryl group: double bonded to an O or an S. */
const acyl = (s: GroupStructure, i: number): boolean => ["C", "S", "P"].includes(s.atoms[i].el) && near(s, i).some((n) => n.order === 2 && ["O", "S"].includes(s.atoms[n.to].el));

/**
 * The atoms of `s` that lose their H first, those alike all given: the OH of an acid - on the C of a carboxylic acid, the S of a sulfonic
 * one, the P of a phosphonic one -; where it has none, its one other OH or SH; where it has none of these either, the NH of an amide or a
 * sulfonamide.
 */
function acidic(s: Read): number[] {
  const withH = (els: readonly string[]) => s.atoms.flatMap((a, i) => (els.includes(a.el) && !a.charge && s.hs[i] > 0 ? [i] : []));
  const [chalcogens, onAcyl] = [withH(["O", "S"]), (i: number) => near(s, i).some((n) => acyl(s, n.to))];
  const acids = chalcogens.filter(onAcyl);
  if (acids.length) return acids;
  return chalcogens.length ? (chalcogens.length === 1 ? chalcogens : []) : withH(["N"]).filter(onAcyl);
}

/** The atoms of `s` that take an H up: its amines' N, each bond of it a single one, on no acyl, sulfonyl or phosphoryl group. The atom the label is bound by is not one: NMe2 with a plus waits for its fourth bond. */
const basic = (s: Read): number[] =>
  s.atoms.flatMap((a, i) => (a.el === "N" && !a.charge && !s.attach.includes(i) && !s.atoms[i].aromatic && near(s, i).every((n) => n.order === 1 && !acyl(s, n.to)) ? [i] : []));

/** `label` with an H fewer and a minus for it, each place it can be so written: CO2H as CO2-, PO3H2 as PO3H-, PO3H- as PO32-. */
const withMinus = (label: string): string[] => [
  ...[...label.matchAll(/H-/g)].map((m) => `${label.slice(0, m.index)}2-${label.slice(m.index + 2)}`),
  ...[...label.matchAll(/H(\d?)(?![a-z\d+-])/g)].map((m) => `${label.slice(0, m.index)}${m[1] === "2" ? "H" : m[1] === "3" ? "H2" : ""}-${label.slice(m.index + m[0].length)}`),
];
/** `label` with an H more and a plus for it, each place it can be so written: NH2 as NH3+, and NMe2 as NHMe2+, its sign behind the whole. */
const withPlus = (label: string): string[] => [
  ...[...label.matchAll(/NH2(?![\d+-])/g)].map((m) => `${label.slice(0, m.index)}NH3+${label.slice(m.index + 3)}`),
  ...[...label.matchAll(/N(H?)(?=[A-Z])(?!H)/g)].map((m) => `${label.slice(0, m.index)}${m[1] ? "NH2" : "NH"}${label.slice(m.index + m[0].length)}+`),
];
/** `label` as it was before one of its signs was given it, each way that may have been: the H back in a minus' place, or gone with its plus. */
const before = (label: string, step: 1 | -1): string[] =>
  step > 0
    ? [
        ...[...label.matchAll(/2-/g)].map((m) => `${label.slice(0, m.index)}H-${label.slice(m.index + 2)}`),
        ...[...label.matchAll(/(H?)-/g)].map((m) => `${label.slice(0, m.index)}${m[1] ? "H2" : "H"}${label.slice(m.index + m[0].length)}`),
      ]
    : [
        ...[...label.matchAll(/NH3\+/g)].map((m) => `${label.slice(0, m.index)}NH2${label.slice(m.index + 4)}`),
        ...(label.endsWith("+") ? [...label.matchAll(/NH(2?)/g)].map((m) => `${label.slice(0, m.index)}${m[1] ? "NH" : "N"}${label.slice(m.index + m[0].length, -1)}`) : []),
      ];

/** `label` with one H given up (`step` -1) or taken up (1) by its own acidic or basic atom, written as a label; null where it has no such atom or no label says it. */
function ionised(label: string, step: 1 | -1): string | null {
  const s = read(label);
  if (!s) return null;
  const at = step < 0 ? acidic(s) : basic(s);
  if (!at.length) return null;
  const made = at.map((i): GroupStructure => ({ ...s, atoms: s.atoms.map((a, k) => ({ ...a, hs: s.hs[k] + (k === i ? step : 0), ...(k === i ? { charge: step } : {}) })) }));
  // (two that are not alike, either of which may be meant: none)
  if (made.some((m) => !sameStructure(m, made[0]))) return null;
  for (const written of step < 0 ? withMinus(label) : withPlus(label)) {
    const r = read(written);
    if (r && sameStructure({ ...r, atoms: r.atoms.map((a, k) => ({ ...a, hs: r.hs[k] })) }, made[0])) return written;
  }
  return null;
}

/**
 * What the complete label `label` on one single bond is with a charge more (`step` 1) or less (-1), as a chemist means it and writes it -
 * from its bond outward, HO2C as CO2- -; null where the charge is the atom's it is bound by, as any atom's.
 */
export function chargedLabel(label: string, step: 1 | -1): string | null {
  if (!labelRead(label, ON)) {
    for (const turned of turnedOnBond(label)) if (read(turned)) return chargedLabel(turned, step);
    return null;
  }
  // (a sign it has goes before another is given: CO2- with a plus is the acid again)
  return before(label, step).find((was) => ionised(was, -step as 1 | -1) === label) ?? ionised(label, step);
}
