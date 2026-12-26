/**
 * The bonds of a PDB entry's chains, as their residues' kinds have them
 * (docs/FILE-IO.md, *What is made of a PDB file*). An entry's file gives no
 * bond of a standard residue: they are in the wwPDB's Chemical Component
 * Dictionary. Meno has a table of its own for the residues chains are made
 * of (./chainResidues), and takes their bonds from it, by their atoms'
 * names, with the bond of each residue to the next, and to the cap on an
 * end. Distances alone miss a bond an old entry has too long, and find one
 * where two residues stand too near each other.
 *
 * Pure: over atoms, their names and residues, and the pairs that distances
 * give.
 */
import { chainRuns, hydrogensAlone, isWater, type Biopolymer, type BioResidue } from "./biopolymer";
import { currentName, hydrogenNames, residueKind, type ResidueKind } from "./chainResidues";
import { metal } from "./perception/elements";

type Placed = { el: string; x: number; y: number; z: number };

/** An entry's atoms with their names and residues, and the alternate location each is of, where it has more than one place. */
export type NamedAtoms = { atoms: readonly Placed[]; biopolymer: Biopolymer; altLocs?: readonly string[] };

/**
 * How far apart, in ångströms, two atoms may stand and still be bonded as
 * their residues' kinds have it. Bonds found by distance end well short of
 * either; an old entry's worst places do not.
 *
 * One residue's link to the next (`LINK_REACH`): as far as atoms with one
 * between them stand (propane's ends). That the two are bonded is taken from
 * their order in the chain, and further apart there is a gap between them.
 *
 * Two atoms of one residue (`OWN_REACH`): twice a single bond between
 * carbons. Their names alone say that they are bonded, and no other atom is
 * meant by them, so that the length only says how badly they are placed.
 */
export const LINK_REACH = 2.5;
export const OWN_REACH = 3;
/** The longest bonds a residue has as it should be, in ångströms, and a little more: a selenomethionine's from its selenium to carbon. Two atoms with one between them stand further apart. */
const LONGEST = 2.1;
/** Nearer than this two atoms are in one place, and no bond: as distances have it (utils/structureParsers, `ONE_PLACE`). */
const ONE_PLACE = 0.1;

/** How far apart two atoms stand. */
export const apart = (a: Omit<Placed, "el">, b: Omit<Placed, "el">) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Whether a residue's name is a cap's: a small group that closes a protein's chain (./chainResidues). */
export const isCap = (name: string) => residueKind(name)?.type === "cap";

/** The elements that carry hydrogens in what an entry holds: a residue of none of them - an ion's - has none to be without. */
const CARRY = new Set(["C", "N", "O", "P", "S", "Se"]);

/** The chains' residues, by place: those the entry's ATOM records give, any in a run of a chain (a selenomethionine's HETATM records), and the caps on its ends; no water, and no ion, which a dynamics program writes among the ATOM records. */
export function chainResidues(m: Pick<NamedAtoms, "biopolymer" | "atoms">): number[] {
  const bp = m.biopolymer;
  const inChain = new Uint8Array(bp.residues.length);
  for (const run of chainRuns(bp, m.atoms)) for (const r of run.residues) inChain[r] = 1;
  const carries = new Uint8Array(bp.residues.length);
  m.atoms.forEach((a, i) => {
    if (CARRY.has(a.el)) carries[bp.residueOf[i]] = 1;
  });
  bp.residues.forEach((r, i) => {
    inChain[i] = ((r.standard && carries[i]) || inChain[i]) && !isWater(r) ? 1 : 0;
  });
  for (const r of chainCaps(m, inChain)) inChain[r] = 1;
  return bp.residues.flatMap((_, i) => (inChain[i] ? [i] : []));
}

/** The caps an entry's HETATM records give (./chainResidues): each as near a residue's nitrogen, or its carbonyl's carbon, of its own chain as a bond is. */
function chainCaps(m: Pick<NamedAtoms, "biopolymer" | "atoms">, inChain: Uint8Array): number[] {
  const bp = m.biopolymer;
  const caps = bp.residues.flatMap((r, i) => (!inChain[i] && isCap(r.name) ? [i] : []));
  if (!caps.length) return [];
  const named = (n: string, of: (r: number) => boolean) => m.atoms.flatMap((_, i) => (bp.names[i] === n && of(bp.residueOf[i]) ? [i] : []));
  const ends = { N: named("N", (r) => !!inChain[r]), C: named("C", (r) => !!inChain[r]) };
  const isIts = new Set(caps);
  const by = { N: named("N", (r) => isIts.has(r)), C: named("C", (r) => isIts.has(r)) };
  return caps.filter((r) => {
    // (an acetyl's C on a residue's N; an amide's N on a residue's C)
    const [mine, theirs] = residueKind(bp.residues[r].name)!.links.after ? [by.C, ends.N] : [by.N, ends.C];
    return mine.some((i) => bp.residueOf[i] === r && theirs.some((j) => bp.residues[bp.residueOf[j]].chain === bp.residues[r].chain && apart(m.atoms[i], m.atoms[j]) <= LINK_REACH));
  });
}

/**
 * A residue read by its names: its kind, where it is one of the table's;
 * its atoms by the table's names; the place in its chain it is at, and
 * whether it is of a chain. Two residues found at one place - the entry
 * gives either, by alternate locations - are two of these, however the
 * entry lists their atoms: one after the other, or in turn.
 */
type Read = { k: number; kind: ResidueKind | null; at: Map<string, number>; chain: string; place: number; ofChain: boolean };

function read(m: NamedAtoms): { residues: Read[]; of: Int32Array; names: (string | null)[] } {
  const bp = m.biopolymer;
  const ofChain = new Uint8Array(bp.residues.length);
  for (const r of chainResidues(m)) ofChain[r] = 1;
  const residues: Read[] = [];
  const twice: boolean[] = [];
  const heavy: number[] = [];
  // (each of the entry's runs of atoms, by the residue it is of)
  const readAs: number[] = [];
  let here = new Map<string, number>();
  let place = -1;
  let before: BioResidue | undefined;
  bp.residues.forEach((r, i) => {
    if (!before || r.chain !== before.chain || r.seq !== before.seq || r.iCode !== before.iCode) {
      here = new Map();
      place++;
    }
    before = r;
    let k = here.get(r.name);
    if (k == null) {
      k = residues.length;
      here.set(r.name, k);
      residues.push({ k, kind: residueKind(r.name) ?? null, at: new Map(), chain: r.chain, place, ofChain: false });
      twice.push(false);
      heavy.push(0);
    }
    if (ofChain[i]) residues[k].ofChain = true;
    readAs[i] = k;
  });
  const of = new Int32Array(m.atoms.length);
  const names: (string | null)[] = m.atoms.map((a, i) => {
    const k = (of[i] = readAs[bp.residueOf[i]]);
    const r = residues[k];
    if (a.el !== "H") heavy[k]++;
    if (!r.kind) return null;
    const name = currentName(bp.residues[bp.residueOf[i]].name, bp.names[i]);
    if ((r.kind.atoms.get(name) ?? (name === endOf(r.kind) ? "O" : null)) !== a.el) return null;
    if (r.at.has(name)) twice[k] = true;
    r.at.set(name, i);
    return name;
  });
  residues.forEach((r, k) => {
    if (r.kind && (twice[k] || r.at.size * 2 < heavy[k] || !isKind(m, residues, r))) r.kind = null;
  });
  return { residues, of, names: names.map((n, i) => (residues[of[i]].kind ? n : null)) };
}

/** The atom in the middle of a kind's link of its chain, whichever residue of the kind: what every one of them has, and little else has by that name. */
const MIDDLE: Partial<Record<ResidueKind["type"], string>> = { protein: "CA", nucleic: "C4'" };

/**
 * Whether a residue is of the kind its name says, by its atoms. The name by
 * itself says little: a program may call any molecule A or C, or ALA. It is
 * of the kind only where at least half its atoms bear the kind's names, each
 * once (`read`), and one of them is the middle one of its chain (`MIDDLE`) -
 * an imidazole's N1 to C5 are all adenine's names, and not its ring; and
 * where the atoms the kind bonds stand as bonded ones do, at least half of
 * the pairs no further apart than bonds are long (`LONGEST`), and none too
 * far to be one (`OWN_REACH`): what bears the names in another order has
 * most of them two bonds apart, and more. A residue that is not has its
 * bonds by distance. (Of two residues at one place, the atoms both have may
 * be listed with the other.)
 */
function isKind(m: NamedAtoms, residues: readonly Read[], r: Read): boolean {
  const kind = r.kind!;
  const has = (n: string) => [r, residues[r.k - 1], residues[r.k + 1]].some((o) => o?.place === r.place && o.at.has(n));
  const middle = MIDDLE[kind.type];
  if (middle && !has(middle)) return false;
  const lengths = kind.bonds.flatMap((b) => {
    const [p, q] = [r.at.get(b.a), r.at.get(b.b)];
    return p == null || q == null || !together(m, p, q) ? [] : [apart(m.atoms[p], m.atoms[q])];
  });
  return lengths.every((d) => d <= OWN_REACH) && lengths.filter((d) => d <= LONGEST).length * 2 >= lengths.length;
}

/** The atom a kind has only at a chain's end - a protein's last oxygen, a nucleic acid's first phosphate's third - and the atom it is on; a cap has none. */
export const endOf = (kind: ResidueKind): string | null => (kind.type === "protein" ? "OXT" : kind.type === "nucleic" ? "OP3" : null);
export const endOn = (kind: ResidueKind): string => (kind.type === "protein" ? "C" : "P");

function byKind(m: NamedAtoms, residues: readonly Read[]): [number, number][] {
  const out = new Map<number, [number, number]>();
  const bond = (p: number, q: number, reach: number) => {
    const d = apart(m.atoms[p], m.atoms[q]);
    const pair: [number, number] = [Math.min(p, q), Math.max(p, q)];
    if (d <= reach && d >= ONE_PLACE) out.set(pair[0] * m.atoms.length + pair[1], pair);
  };
  const own = (p: number | undefined, q: number | undefined) => {
    if (p != null && q != null && together(m, p, q)) bond(p, q, OWN_REACH);
  };
  const last = new Map<string, Read[]>();
  let step: Read[] = [];
  const linkUp = () => {
    if (!step.length) return;
    const from = last.get(step[0].chain) ?? [];
    for (const r of from)
      for (const s of step) {
        // (a protein's residue, or a cap, to another; a nucleotide to another; not one to the other)
        if (!r.kind?.links.after || !s.kind?.links.before || (r.kind.type === "nucleic") !== (s.kind.type === "nucleic")) continue;
        const [p, q] = [atomOf(r, r.kind.links.after), atomOf(s, s.kind.links.before)];
        // (either of two residues at one place goes on to the next as its own alternate location does)
        if (p != null && q != null && (from.length * step.length === 1 || together(m, p, q))) bond(p, q, LINK_REACH);
      }
    last.set(step[0].chain, step);
    step = [];
  };
  // (of two residues at one place, an atom both have - in one place, whichever is there - may be listed with the first alone)
  const atomOf = (r: Read, name: string): number | undefined => {
    const own = r.at.get(name);
    if (own != null) return own;
    const beside = [residues[r.k - 1], residues[r.k + 1]].flatMap((o) => (o?.place === r.place ? [o.at.get(name)] : []));
    return beside.find((i) => i != null && !m.altLocs?.[i]);
  };
  for (const r of residues) {
    for (const b of r.kind?.bonds ?? []) own(atomOf(r, b.a), atomOf(r, b.b));
    const end = r.kind && endOf(r.kind);
    if (r.kind && end) own(r.at.get(endOn(r.kind)), r.at.get(end));
    if (!r.ofChain) continue;
    if (step.length && (step[0].place !== r.place || step[0].chain !== r.chain)) linkUp();
    step.push(r);
  }
  linkUp();
  return [...out.values()];
}

/** Whether two atoms can be there at once: not where each is in more than one place and the two are of different alternate locations. */
const together = (m: NamedAtoms, p: number, q: number) => !m.altLocs?.[p] || !m.altLocs[q] || m.altLocs[p] === m.altLocs[q];

/** The bonds the chains' residues have by their kinds, and each to the next: pairs of atoms by place, the lower first. */
export const kindBonds = (m: NamedAtoms): [number, number][] => byKind(m, read(m).residues);

/** The atoms that may be on another residue's carbonyl, in place of what it lost (`acyl`): a residue's own nitrogen, a lysine's, a hydroxyl, a thiol. */
const TAKES_ACYL = new Set(["N", "NZ", "OG", "OG1", "OH", "SG"]);

/**
 * An entry's bonds, of the pairs its atoms' distances give (`near`): the
 * residues' own as their kinds have them (`kindBonds`), and of the rest
 * those that can be bonds. Between two atoms the table knows: a disulfide;
 * a chain's link, where a ring of residues closes or the numbering does not
 * follow it; an amide, ester or thioester of a side chain; and what the
 * entry's own records link (`linked`). A carbonyl or a phosphate with all of
 * its own atoms has room for no link, and two residues else are only too
 * near each other.
 * A residue's hydrogen has one atom of its residue: of those near it the one
 * its name says it is on, or else the nearest; one listed
 * apart from its residue's other atoms (./biopolymer `hydrogensAlone`), the
 * nearest atom there is, water's too; water, else, a metal alone; and two
 * atoms of different alternate locations, never there at once, no bond.
 * What the table does not know - a ligand, a sugar, a metal, a modified
 * residue - has the bonds its distances give.
 */
export function bondsOfEntry(m: NamedAtoms, near: readonly (readonly [number, number])[], linked: readonly (readonly [number, number])[] = []): [number, number][] {
  const { residues, of, names } = read(m);
  const bp = m.biopolymer;
  const water = bp.residues.map(isWater);
  const alone = hydrogensAlone(bp, m.atoms);
  const known = byKind(m, residues);
  const key = (p: number, q: number) => Math.min(p, q) * m.atoms.length + Math.max(p, q);
  const seen = new Set(known.map(([p, q]) => key(p, q)));
  const said = new Set(linked.map(([p, q]) => key(p, q)));
  // (each atom's bonds by its kind; and whether it has its link in its chain: once it has one, the next is no other's)
  const holds = new Uint8Array(m.atoms.length);
  const inLink = new Uint8Array(m.atoms.length);
  for (const [p, q] of known) {
    holds[p]++;
    holds[q]++;
    if (of[p] !== of[q]) inLink[p] = inLink[q] = 1;
  }
  /** Whether an atom is a residue's carbonyl carbon with room for one bond more. */
  const acyl = (i: number) => holds[i] < 3 && !!residues[of[i]].kind?.bonds.some((b) => b.a === names[i] && b.order === 2 && b.b.startsWith("O"));
  const between = (p: number, q: number) =>
    (names[p] === "SG" && names[q] === "SG") ||
    [[p, q], [q, p]].some(([c, o]) => !inLink[o] && ((acyl(c) && TAKES_ACYL.has(names[o]!)) || (names[c] === "P" && holds[c] < 4 && names[o] === "O3'")));
  const ofHydrogen = new Map<number, [number, number]>();
  // (two hydrogens near each other and no other atom: a molecule of hydrogen)
  const ofTwo: [number, number][] = [];
  /** Whether an atom's own hydrogens are called as this one of its residue is, by their residue's kind. */
  const calledOf = (h: number, o: number) => {
    const { kind, place } = residues[of[o]];
    const name = names[o];
    if (!kind || name == null || place !== residues[of[h]].place || (kind.hydrogens && !kind.hydrogens[name])) return false;
    return [1, 2, 3].some((n) => hydrogenNames(kind, name, n).includes(bp.names[h]));
  };
  /** A hydrogen's bond to an atom, where none before it is nearer - or by its name is the one it is on. */
  const nearest = (h: number, o: number) => {
    const was = ofHydrogen.get(h);
    if (was) {
      const before = was[0] === h ? was[1] : was[0];
      const called = calledOf(h, before);
      if (called !== calledOf(h, o) ? called : apart(m.atoms[h], m.atoms[before]) <= apart(m.atoms[h], m.atoms[o])) return;
    }
    ofHydrogen.set(h, [Math.min(h, o), Math.max(h, o)]);
  };
  const out = [...known];
  for (const [p, q] of near) {
    if (seen.has(key(p, q))) continue;
    if (alone[bp.residueOf[p]] || alone[bp.residueOf[q]]) {
      const [h, o] = alone[bp.residueOf[p]] ? [p, q] : [q, p];
      if (!alone[bp.residueOf[o]]) {
        if (together(m, h, o)) nearest(h, o);
      } else if (bp.residueOf[h] === bp.residueOf[o]) ofTwo.push([p, q]);
      continue;
    }
    if (water[bp.residueOf[p]] || water[bp.residueOf[q]]) {
      if (bp.residueOf[p] === bp.residueOf[q] || metal.has(m.atoms[p].el) || metal.has(m.atoms[q].el)) out.push([p, q]);
      continue;
    }
    if (said.has(key(p, q))) {
      out.push([p, q]);
      continue;
    }
    if (!together(m, p, q)) continue;
    const h = [p, q].find((i) => m.atoms[i].el === "H" && residues[of[i]].kind);
    if (h != null) {
      const o = h === p ? q : p;
      if (residues[of[o]].place === residues[of[h]].place && m.atoms[o].el !== "H") nearest(h, o);
      continue;
    }
    if (names[p] != null && names[q] != null && (of[p] === of[q] || !between(p, q))) continue;
    out.push([p, q]);
  }
  return [...out, ...ofHydrogen.values(), ...ofTwo.filter((pair) => !pair.some((i) => ofHydrogen.has(i)))];
}
