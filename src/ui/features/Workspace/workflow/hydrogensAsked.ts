/**
 * What a step that needs whole molecules asks of an entry that has no
 * hydrogens (docs/WORKFLOWS.md, *A step that asks*): how it is protonated,
 * without which its charge and spin are not known. Its answers are the forms
 * the page's own card lists for each of its sites (lib/chem/protonation
 * `protonationSites`, chem/protonate `protonationOf`), all its sites
 * together, one question for an entry; answered, it goes on with its
 * hydrogens as *Add hydrogens* would put them. Nothing is chosen for the
 * chemist: one not answered waits. One that can take its hydrogens in one
 * way only, where there is nothing to choose, is given them first, and that
 * is said (`hydrogensGiven`).
 */
import { HYDROGEN_BOND } from "../chem/bondedOut";
import { hydrogensAddedSaid, withHydrogensOneWay } from "../chem/hydrogensOneWay";
import { drawnAs, moleculeProtonated, protonationOf, type Protonation } from "../chem/protonate";
import { COORDINATION_BOND } from "../../../../lib/chem/molecule";
import { reactionText } from "../../../../lib/chem/reactionMap";
import { writeSmiles } from "../../../../lib/chem/smiles";
import type { Molecule3D } from "../store/types";
import { answerTo, ASIDE, nothingAsked, questionMet, questionOn } from "./asked";
import { frameXyz, setEntries, type SetEntry } from "./entries";
import { entryRow } from "./entryRows";
import { chosenBy, type Asking, type LeftAsked } from "./matchAsked";

/** The property an entry given its hydrogens has: which form it is, and who chose it. */
export const PROTONATION_CHOSEN = "protonation_chosen";
/** The most answers a question draws, and the most ways its sites are put together to find them: past either, the hydrogens are added on the molecule itself, a site at a time. */
export const MOST_FORMS = 24;
const MOST_WAYS = 512;

/** Entries as a step goes on with them: those answered with their hydrogens, those set aside refused; and how many wait, in none of them, with what was asked. */
export type HydrogensNow = { entries: SetEntry[]; refused: { entry: number; why: string; aside?: true }[]; waits?: number; left?: LeftAsked };

/** A part drawn as chosen, by its SMILES - and by what it is however its atoms are numbered, so that an acid's hydrogen on either of its oxygens is one form. */
function formOf(p: Protonation, forms: readonly number[]): { smiles: string; is: string } | null {
  const r = drawnAs(p, { forms, charges: new Map() });
  if ("why" in r) return null;
  const n = p.atoms.length;
  const atoms = p.part.atoms.slice(0, n).map((a, k) => ({ el: a.el, x: 0, y: 0, z: 0, charge: r.charges[k] }));
  const bonds = p.part.bonds.flatMap((b, k) => (b.a1 < n && b.a2 < n && b.order !== HYDROGEN_BOND ? [{ a1: b.a1, a2: b.a2, order: r.orders[k] }] : []));
  const on = r.hydrogens.slice(0, n).flatMap((h, k) => Array.from({ length: h }, () => k));
  const whole = {
    atoms: [...atoms, ...on.map(() => ({ el: "H", x: 0, y: 0, z: 0 }))],
    bonds: [...bonds, ...on.map((k, i) => ({ a1: k, a2: n + i, order: 1 }))],
  };
  return {
    smiles: writeSmiles(
      atoms.map((a, k) => ({ el: a.el, charge: a.charge, hs: r.hydrogens[k] })),
      bonds.map((b) => (b.order === COORDINATION_BOND ? { ...b, order: 1, coordination: true as const } : b)),
    ),
    is: reactionText(whole, whole),
  };
}

/** The forms a molecule's sites make together, each once, in the card's order: by the SMILES of each, the form of each site. Or that they are too many to be drawn. */
export function formsOf(p: Protonation): Map<string, number[]> | "too many" {
  // (each site's own first, those alike left out, so that a phosphate's oxygens are not counted against each other)
  const first = p.sites.map(() => 0);
  const each = p.sites.map((s, k) => {
    const seen = new Set<string>();
    return s.forms.flatMap((_f, i) => {
      const is = formOf(p, first.map((f, j) => (j === k ? i : f)))?.is;
      if (is != null && seen.has(is)) return [];
      if (is != null) seen.add(is);
      return [i];
    });
  });
  if (each.reduce((n, of) => n * of.length, 1) > MOST_WAYS) return "too many";
  const out = new Map<string, number[]>();
  const seen = new Set<string>();
  for (const forms of each.reduce<number[][]>((ways, of) => ways.flatMap((w) => of.map((i) => [...w, i])), [[]])) {
    const made = formOf(p, forms);
    if (!made || seen.has(made.is)) continue;
    seen.add(made.is);
    out.set(made.smiles, forms);
  }
  return out.size > MOST_FORMS ? "too many" : out;
}

/** The sites asked about, as groups: "carboxyl, 2 amines". Which atoms they are is highlighted in the drawing, so none is named - nor numbered, no number being on it. */
export function sitesSaid(sites: readonly { title: string }[]): string {
  const count = new Map<string, number>();
  // (only its first capital: a metal's symbol, in "Bond to Zn", stays)
  for (const { title } of sites) {
    const name = title.replace(/[A-Z]/, (c) => c.toLowerCase());
    count.set(name, (count.get(name) ?? 0) + 1);
  }
  return [...count].map(([name, n]) => (n === 1 ? name : `${n} ${name.startsWith("bond to ") ? name.replace("bond", "bonds") : `${name}s`}`)).join(", ");
}

/** The molecule in 3D an entry is of, that entry's geometry alone. */
function aloneAs(m: Molecule3D, e: SetEntry): Molecule3D {
  const xyz = frameXyz(m, e.frame ?? 0);
  const { frames: _f, energies: _e, calc: _c, ...rest } = m;
  return { ...rest, atoms: m.atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })) };
}

/** An entry with its molecule's hydrogens put on: where it stands in its set and what it was made from as before; its energy, and all a calculation said of it without them, not. `said`, the form chosen and by whom, where one was. */
function entryWhole(e: SetEntry, m: Molecule3D, said?: string): SetEntry {
  const [whole] = setEntries([m], "molecules");
  const labels = Object.fromEntries(Object.entries(e.properties ?? {}).filter(([, p]) => p.label));
  return {
    ...whole,
    compound: e.compound,
    number: e.number,
    ...(e.name ? { name: e.name } : {}),
    ...(e.from != null ? { from: e.from } : {}),
    ...(e.frame != null ? { frame: e.frame } : {}),
    ...(e.last ? { last: e.last } : {}),
    ...(e.madeOf ? { madeOf: e.madeOf } : {}),
    properties: { ...labels, ...(said ? { [PROTONATION_CHOSEN]: { value: said, unit: "none", label: true, status: "computed" } } : {}) },
  };
}

/**
 * Entries, those without their hydrogens that can take them in one way only
 * given them (chem/hydrogensOneWay), and what was added in one line
 * (`added`), for a step to say; the others as they came, in their places.
 * A compound's conformers are given them together or not at all: they have
 * the same atoms.
 */
export function hydrogensGiven(entries: readonly SetEntry[], molecules: readonly Molecule3D[]): { entries: SetEntry[]; added?: string } {
  if (!entries.some((e) => e.skeleton)) return { entries: [...entries] };
  const whole = entries.map((e) => {
    const of = e.skeleton ? molecules.find((m) => m.id === e.from) : undefined;
    return of ? withHydrogensOneWay(aloneAs(of, e)) : null;
  });
  const without = new Set(entries.flatMap((e, i) => (e.skeleton && !whole[i] ? [e.compound] : [])));
  const given = whole.map((m, i) => (without.has(entries[i].compound) ? null : m));
  const added = hydrogensAddedSaid(given.filter((m) => m !== null));
  return { entries: entries.map((e, i) => (given[i] ? entryWhole(e, given[i]) : e)), ...(added ? { added } : {}) };
}

/**
 * The entries a step goes on with, those without their hydrogens asked
 * about: each that can be given them in more ways than one. The others that
 * have none are left as they are, for the step to refuse as it does:
 * one whose bond orders are not known, that has some hydrogens already, or
 * that has one form alone, where there is nothing to choose, and was not
 * given its hydrogens for all that (`hydrogensGiven`).
 */
export function hydrogensAsked(entries: readonly SetEntry[], molecules: readonly Molecule3D[], asking: Asking): HydrogensNow {
  if (!entries.some((e) => e.skeleton)) return { entries: [...entries], refused: [] };
  const left = nothingAsked();
  const out: SetEntry[] = [];
  const refused: HydrogensNow["refused"] = [];
  let waits = 0;
  // (a molecule's forms are its frames' too: worked out once for all its conformers)
  const known = new Map<number, ReturnType<typeof formsOf>>();
  for (const e of entries) {
    const of = e.skeleton ? molecules.find((m) => m.id === e.from) : undefined;
    const m = of && aloneAs(of, e);
    const p = m && protonationOf(m, null);
    // (all of it alone: a PDB entry's ligand is a part of what comes in)
    if (!p || p.why || !p.sites.length || p.atoms.length !== m.atoms.length) {
      out.push(e);
      continue;
    }
    const forms = known.get(m.id) ?? formsOf(p);
    known.set(m.id, forms);
    if (forms === "too many") {
      refused.push({ entry: out.length, why: "This molecule has no hydrogens, and can be protonated in too many ways to choose from here. Add its hydrogens on the page, choosing how each site is protonated." });
      out.push(e);
      continue;
    }
    if (forms.size < 2) {
      out.push(e);
      continue;
    }
    const atoms = [...new Set(p.sites.flatMap((s) => s.changing))].sort((a, b) => a - b);
    const q = questionOn(entryRow(e), { kind: "hydrogens", said: `no hydrogens: ${sitesSaid(p.sites)}`, atoms, bonds: [], choices: [...forms.keys()], every: 0 });
    const given = answerTo(asking.answers, q);
    questionMet(left, q, given);
    if (!given) waits++;
    else if (given.choice === ASIDE) {
      refused.push({ entry: out.length, why: "It has no hydrogens, and how it is protonated was not chosen: set aside when asked", aside: true });
      out.push(e);
    } else {
      out.push(entryWhole(e, moleculeProtonated(m, p, { forms: forms.get(given.choice)!, charges: new Map() }), `${given.choice}, ${chosenBy(given)}`));
    }
  }
  return { entries: out, refused, ...(left.met.size ? { waits, left } : {}) };
}
