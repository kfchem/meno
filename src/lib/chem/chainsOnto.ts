/**
 * Which chain of one PDB entry goes on which of another, and which residue on which: what the chains are laid on each other by
 * (./superpose; docs/WORKSPACE.md, *Superposition*). One of these, the first there is:
 *
 * - **By their sequences**, aligned (./align): every two chains are looked at for a stretch in common, those with the best are aligned, and
 *   an alignment counts where two such sequences are more alike than chance makes them (./kinship).
 * - **By their sequences where these repeat** (`doubt` "repeats"): alike as any two coiled coils, two collagens or two rows of one small
 *   repeat are, and not beyond that. Laid by that alignment, and that they are related is not said.
 * - **By their fold** (`fold`): two proteins' chains whose sequences do not show them to be related - of relatives far apart, under about a
 *   quarter of the residues are the same, and no alignment is to be trusted by itself (B. Rost, Protein Eng. 12, 85 (1999)) -, but whose
 *   shapes agree, paired by that same alignment (./foldFit). That they are related is not said. Not nucleic acids: any strand of a duplex
 *   lies on any other.
 * - **By their numbers in the entries** (`numbered`): two strands, or two short peptides, numbered alike, with more of the same residues at the same
 *   numbers than chance gives; only where such chains are the greater part of both entries.
 * - **By their ends** (`doubt` "ends"): two short chains alike there, as two that carry one tag are, and not beside that.
 * - **By being short** (`doubt` "short"): a strand or a peptide so short that chance makes as much alike, most often one wholly in the other.
 *
 * A chain of repeats lies on another of the same in more than one way, one or more repeats along: of an alignment nearly as good as the best
 * that shares no pair with it, both are given (`along`), for the fit to choose from. Residues an entry marks as an expression tag's take
 * no part, unless they are what is chosen. Pure.
 */
import { aligned, bestStretch, score, type Alignment, type ChainKind } from "./align";
import { chainRuns, type Biopolymer } from "./biopolymer";
import { alikeInFold } from "./foldFit";
import { akin, BY_CHANCE, LEAST_PAIRED, samePlaces, type Kinship } from "./kinship";

export type { ChainKind };

/** Peptides of under so many residues can go by their numbers. */
const SHORT = 10;
/** How often chance may put so many of the same residues at the same numbers, at the most, in chains of under so many: eight of ten, in two decamers each its own partner, are there once in 64 times. In longer ones, no oftener than their sequences may be alike (./kinship). */
const BY_NUMBERS = 0.02;
const FEW = 20;

/**
 * The amino acid's letter a residue's name stands for: the twenty standard ones; the residues made from one of them that entries hold most
 * often, as the wwPDB's Chemical Component Dictionary names each one's parent; and the names a molecular dynamics program gives a
 * standard one by its protonation (histidine's HID, HIE and HIP or HSD, HSE and HSP; CYX, CYM, ASH, GLH, LYN).
 */
const AMINO_ACIDS: Record<string, string> = {
  ALA: "A", ARG: "R", ASN: "N", ASP: "D", CYS: "C", GLN: "Q", GLU: "E", GLY: "G", HIS: "H", ILE: "I",
  LEU: "L", LYS: "K", MET: "M", PHE: "F", PRO: "P", SER: "S", THR: "T", TRP: "W", TYR: "Y", VAL: "V",
  MSE: "M", FME: "M", SEP: "S", SAC: "S", TPO: "T", PTR: "Y", TYS: "Y", HYP: "P", CSO: "C", CSD: "C", CME: "C", OCS: "C", CSX: "C",
  CAS: "C", SEC: "C", KCX: "K", MLY: "K", M3L: "K", MLZ: "K", ALY: "K", LLP: "K", PYL: "K", PCA: "Q", CGU: "E", NEP: "H", HIC: "H",
  HID: "H", HIE: "H", HIP: "H", HSD: "H", HSE: "H", HSP: "H", CYX: "C", CYM: "C", ASH: "D", GLH: "E", LYN: "K",
};

/** The nucleotide's letter a residue's name stands for, T for U: the standard ones, and those made from one that entries hold most often, by their parents. */
const NUCLEOTIDES: Record<string, string> = {
  A: "A", C: "C", G: "G", U: "T", DA: "A", DC: "C", DG: "G", DT: "T", DU: "T", I: "I", DI: "I",
  PSU: "T", H2U: "T", "5MU": "T", "4SU": "T", OMU: "T", "5MC": "C", OMC: "C", "1MA": "A", "6MZ": "A", "2MG": "G", M2G: "G", "7MG": "G", OMG: "G",
};

/** A residue as an alignment reads it: its letter, or where it has none, its name. */
const letterOf = (kind: ChainKind, name: string): string => (kind === "protein" ? AMINO_ACIDS : NUCLEOTIDES)[name] ?? name;

/** The names an entry gives a residue whose kind it does not know: two of these are not known to be the same. */
const NOT_KNOWN: Record<ChainKind, ReadonlySet<string>> = { protein: new Set(["UNK"]), nucleic: new Set(["N", "DN"]) };
const notKnown = (c: Chain) => c.letters.some((x) => NOT_KNOWN[c.kind].has(x));
/** Two chains' letters, those of residues not known unlike each other. */
const known = (p: Chain, q: Chain) => [p, q].map((c, side) => c.letters.map((x) => (NOT_KNOWN[c.kind].has(x) ? `${x} ${side}` : x)));

/** A chain as an alignment reads it: its id, its kind, its residues by their place in the entry's list, each one's letter, and its backbone atom - an alpha carbon, a phosphorus - where the entry has it. */
export type Chain = { id: string; kind: ChainKind; residues: number[]; letters: string[]; trace: (number | null)[] };

/** What the chains are read from: an entry's atoms, and what it says of them. */
export type ChainStructure = { atoms: readonly { el: string; x: number; y: number; z: number }[]; biopolymer?: Biopolymer };

/**
 * An entry's chains, each a protein's or a nucleic acid's residues in order, gaps in it passed over: those its ribbons are drawn of (./biopolymer
 * `chainRuns`), an expression tag's only where `tags` are asked for - and the nucleotide before a run's first, which an entry often gives without its phosphorus, so that it has a partner by
 * its letter and none to fit.
 */
export function chainsOf(s: ChainStructure, tags = false): Chain[] {
  const bp = s.biopolymer;
  if (!bp) return [];
  const chains = new Map<string, Chain>();
  for (const run of chainRuns(bp, s.atoms)) {
    const id = bp.residues[run.residues[0]].chain;
    const key = `${run.kind}|${id}`;
    const chain = chains.get(key) ?? { id, kind: run.kind, residues: [], letters: [], trace: [] };
    const add = (r: number, atom: number | null) => {
      chain.residues.push(r);
      chain.letters.push(letterOf(run.kind, bp.residues[r].name));
      chain.trace.push(atom);
    };
    const before = run.residues[0] - 1;
    if (run.kind === "nucleic" && before >= 0 && bp.residues[before].chain === id && NUCLEOTIDES[bp.residues[before].name] && !chain.residues.includes(before)) add(before, null);
    run.residues.forEach((r, k) => (tags || !bp.residues[r].tag) && add(r, run.trace[k]));
    chains.set(key, chain);
  }
  return [...chains.values()].filter((c) => c.residues.length);
}

/** Two chains paired: which, and the backbone atoms of each pair of residues that has both - the first's, the second's - with the residues they are of; how many residues were paired and how many of them are identical; `numbered` where they were paired by their numbers in the entries and not by their sequences; `fold`, how near their folds are, from 0.5 to 1 (./foldFit), where only that and not the sequences speaks for the pairing; `doubt`, where the sequences are alike and that does not show the chains to be related: only where they repeat themselves, or only at their ends, or being so short that chance makes as much alike (./kinship); `along` where it is not the best alignment but one some of their repeats along. */
export type AlignedChains = { kind: ChainKind; chains: [Chain, Chain]; atoms: [number, number][]; residues: [number, number][]; aligned: number; identical: number; numbered?: true; fold?: number; doubt?: Exclude<Kinship, "sure">; along?: true };

/** The most a sequence can score with any other: each residue with its own kind. */
const most = (c: Chain) => c.letters.reduce((s, x) => s + score(c.kind, x, x), 0);

/** A pairing that scores at least so much of the best one's is of chains as much alike: a dimer's two, one of them with a loop its entry lacks. */
const AS_ALIKE = 0.9;
/** The most places compared in alignments, a residue of the one with a residue of the other, over all chains: past it, the pairs of chains left are not aligned, and that is said. (Two entries as large as the PDB format's 99,999 atoms allow, of chains all different, come to some 5e7 of the 1.6e8 there are: `MANY`.) */
const MOST_PLACES = 1e8;
/** Of more than so many pairs of chains, those whose best stretch in common (./align `bestStretch`) is not so far above chance are not aligned: three of four unrelated pairs, and of related ones 30 % the same one or two in 200, which as one of so many would not be sure. */
const MANY = 16;
const A_LITTLE = 1;
/** The most places looked at before that; past it, the same. */
const MOST_LOOKED = 1e9;
/** The most places gone through to tell what chance gives, over all chains (./kinship): past it, the pairs left are not judged, and that is said. */
const MOST_DRAWN = 2e8;
/** The most pairs of chains whose folds are compared: those with the best alignments. */
const MOST_FOLDS = 24;
/** The most places of an alignment for others beside it to be looked for, and the most of these. */
const MOST_ALONG = 4e6;
const MOST_WAYS_ALONG = 24;
/** Of chains as much alike, those of which that is asked. */
const MOST_REPEATING = 4;
/** A stretch in common so far above chance (./align `bestStretch`) leaves no doubt: one in a million times would chance give it. */
const PLAIN = Math.log(1e6);

/** A sequence aligned with itself. */
const itself = (c: Chain): Alignment => ({ pairs: c.letters.map((_, i) => [i, i]), identical: c.letters.length, score: most(c) });

/** Two chains' residues paired, by their places in each. */
function pairedAs(p: Chain, q: Chain, pairs: readonly (readonly [number, number])[], how: Pick<AlignedChains, "numbered" | "fold" | "doubt" | "along"> = {}): AlignedChains {
  const both = pairs.filter(([i, j]) => p.trace[i] !== null && q.trace[j] !== null);
  return {
    kind: p.kind,
    chains: [p, q],
    atoms: both.map(([i, j]) => [p.trace[i]!, q.trace[j]!]),
    residues: both.map(([i, j]) => [p.residues[i], q.residues[j]]),
    aligned: pairs.length,
    identical: pairs.filter(([i, j]) => p.letters[i] === q.letters[j] && !NOT_KNOWN[p.kind].has(p.letters[i])).length,
    ...how,
  };
}

type Found = { by: AlignedChains; score: number };

/** The pairings of one entry's chains with another's there is a ground for, each with its score; and whether every two were compared, within `MOST_PLACES` and the like of `work`. */
function worthPairing(a: ChainStructure, b: ChainStructure, mine: readonly Chain[], theirs: readonly Chain[], work: { places: number; looked: number; drawn: number }): { found: Found[]; searched: boolean } {
  let searched = true;
  const unsure: { p: Chain; q: Chain; by: Alignment }[] = [];
  const doubted: Record<Exclude<Kinship, "sure">, Found[]> = { repeats: [], ends: [], short: [] };
  for (const kind of ["protein", "nucleic"] as const) {
    const [ps, qs] = [mine, theirs].map((cs) => cs.filter((c) => c.kind === kind));
    // (of the sequences there are, each once: a second copy of a chain is no second chance)
    const residues = (cs: readonly Chain[]) => [...new Map(cs.map((c) => [c.letters.join(" "), c.letters.length])).values()].reduce((s, n) => s + n, 0);
    const among = residues(ps) * residues(qs);
    // (every two looked at, and those with the best stretch in common aligned first, one name on the same before others)
    const [first, second] = [ps, qs].map((cs) => cs.map((c) => c.letters.join(" ")));
    const looked = new Map<string, number>();
    const tries = ps.flatMap((p, i) =>
      qs.map((q, j) => {
        const key = `${first[i]}|${second[j]}`;
        if (!looked.has(key)) {
          const same = first[i] === second[j] && !notKnown(p);
          if (!same) work.looked += p.letters.length * q.letters.length;
          looked.set(key, same ? Infinity : work.looked > MOST_LOOKED ? -Infinity : bestStretch(kind, p.letters, q.letters));
        }
        return { p, q, key, look: looked.get(key)!, most: Math.min(most(p), most(q)) };
      }),
    );
    tries.sort((x, y) => (x.look === y.look ? 0 : y.look - x.look) || y.most - x.most || Number(y.p.id === y.q.id) - Number(x.p.id === x.q.id));
    const told = new Map<string, { by: Alignment; akin: Kinship | null }>();
    const found: Found[] = [];
    let best = 0;
    let plain = false;
    const nothing = Math.log(looked.size);
    for (const { p, q, key, look, most: could } of tries) {
      // (one that cannot reach nearly the best; and, where two have a stretch in common that is no chance, one whose best is as good as chance gives among so many)
      if (could < AS_ALIKE * best || (look > -Infinity && ((plain && look < nothing) || (looked.size > MANY && look < A_LITTLE)))) continue;
      if (!told.has(key)) {
        const places = look === Infinity ? 0 : p.letters.length * q.letters.length;
        if (look === -Infinity || work.places + places > MOST_PLACES || work.drawn > MOST_DRAWN) {
          searched = false;
          continue;
        }
        work.places += places;
        const [mine, theirs] = known(p, q);
        const by = places ? aligned(kind, mine, theirs) : itself(p);
        const alike = !places ? "sure" : by.score >= AS_ALIKE * best ? akin(kind, mine, theirs, by, among, looked.size, work) : null;
        // (their sequences say nothing: residues not known are paired with such, for the folds to be compared)
        told.set(key, { by: !alike && notKnown(p) && notKnown(q) ? aligned(kind, p.letters, q.letters) : by, akin: alike });
      }
      const { by, akin: alike } = told.get(key)!;
      if (alike !== "sure") {
        if (alike) doubted[alike].push({ by: pairedAs(p, q, by.pairs, { doubt: alike }), score: by.score });
        unsure.push({ p, q, by });
        continue;
      }
      best = Math.max(best, by.score);
      plain ||= look >= PLAIN;
      found.push({ by: pairedAs(p, q, by.pairs), score: by.score });
    }
    if (found.length) return { found, searched };
  }
  for (const ground of [() => doubted.repeats, () => foldedAlike(a, b, unsure), () => numberedAlike(a, b, mine, theirs)]) {
    const found = ground();
    if (found.length) return { found, searched };
  }
  return { found: doubted.ends.length ? doubted.ends : doubted.short, searched };
}

/** Of proteins' chains whose sequences say nothing sure, aligned, those whose folds agree. */
function foldedAlike(a: ChainStructure, b: ChainStructure, unsure: readonly { p: Chain; q: Chain; by: Alignment }[]): Found[] {
  const enough = unsure.filter(({ p, q, by }) => p.kind === "protein" && by.pairs.length >= LEAST_PAIRED * Math.min(p.letters.length, q.letters.length));
  const places = (s: ChainStructure, c: Chain) => c.trace.map((i) => (i === null ? null : s.atoms[i]));
  return enough
    .sort((x, y) => y.by.score - x.by.score)
    .slice(0, MOST_FOLDS)
    .flatMap(({ p, q, by }) => {
      const fold = alikeInFold(places(a, p), places(b, q), by.pairs);
      return fold === null ? [] : [{ by: pairedAs(p, q, by.pairs, { fold }), score: fold }];
    });
}

/** Two strands, or two short peptides, paired by their residues' numbers in the entries (the header says when). */
function numberedAlike(a: ChainStructure, b: ChainStructure, mine: readonly Chain[], theirs: readonly Chain[]): Found[] {
  const goes = (c: Chain) => c.kind === "nucleic" || c.letters.length < SHORT;
  const greater = (s: ChainStructure) => {
    const all = chainsOf(s);
    const count = (some: readonly Chain[]) => some.reduce((n, c) => n + c.letters.length, 0);
    return 2 * count(all.filter(goes)) > count(all);
  };
  if (![...mine, ...theirs].some(goes) || !greater(a) || !greater(b)) return [];
  const numbers = (s: ChainStructure, c: Chain) => new Map(c.residues.map((r, k) => [`${s.biopolymer!.residues[r].seq} ${s.biopolymer!.residues[r].iCode}`, k]));
  return mine.filter(goes).flatMap((p) =>
    theirs.flatMap((q) => {
      if (p.kind !== q.kind || !goes(q)) return [];
      const [one, two] = [numbers(a, p), numbers(b, q)];
      const pairs = [...one].flatMap(([number, i]): [number, number][] => (two.has(number) ? [[i, two.get(number)!]] : []));
      if (pairs.length < LEAST_PAIRED * Math.min(one.size, two.size) || pairs.some(([, j], k) => k && j <= pairs[k - 1][1])) return [];
      const by = pairedAs(p, q, pairs, { numbered: true });
      return samePlaces(p.kind, p.letters, q.letters, pairs) <= (Math.min(p.letters.length, q.letters.length) < FEW ? BY_NUMBERS : BY_CHANCE) ? [{ by, score: by.identical }] : [];
    }),
  );
}

/** The other ways two chains of repeats go on each other: alignments nearly as good as theirs that share no pair with it or with one another. */
function waysAlong({ kind, chains: [p, q], residues, numbered, fold, doubt }: AlignedChains): AlignedChains[] {
  const [n, m] = [p.letters.length, q.letters.length];
  if (numbered || fold !== undefined || n * m > MOST_ALONG) return [];
  const barred = new Uint8Array((n + 1) * (m + 1));
  const bar = (pairs: Alignment["pairs"]) => pairs.forEach(([i, j]) => (barred[(i + 1) * (m + 1) + j + 1] = 1));
  const [mine, theirs] = [p, q].map((c) => new Map(c.residues.map((r, k) => [r, k])));
  const best = residues.map(([r, s]): [number, number] => [mine.get(r)!, theirs.get(s)!]);
  bar(best);
  const least = AS_ALIKE * aligned(kind, p.letters, q.letters).score;
  const out: AlignedChains[] = [];
  while (out.length < MOST_WAYS_ALONG) {
    const by = aligned(kind, p.letters, q.letters, barred);
    if (by.score < least) break;
    out.push(pairedAs(p, q, by.pairs, { ...(doubt ? { doubt } : {}), along: true }));
    bar(by.pairs);
  }
  return out;
}

/**
 * Which chain of one entry goes on which of another: the two that align best, a protein's before a nucleic acid's - and, with residues of
 * the second chosen (`only`), one for each chain that has any of them. Where several chains of the first are as much alike (`AS_ALIKE`), as
 * a dimer's are, all of them, for the fit to choose from: those of the same name as the chain they go on alone, where there are any; and
 * after them the other ways a chain of repeats goes on its like. In the order they are to be taken in: for each chain of the second, its
 * own list. Empty where no two go together.
 */
export function chainsOnto(a: ChainStructure, b: ChainStructure, only?: ReadonlySet<number>): { each: AlignedChains[][]; searched: boolean } {
  // (a tag's residues take part where they are what is chosen)
  const tags = !!only && [...only].some((r) => b.biopolymer?.residues[r].tag);
  const [mine, all] = [chainsOf(a, tags), chainsOf(b, tags)];
  const chosen = (c: Chain) => c.residues.filter((r) => only!.has(r)).length;
  const alike = (found: readonly { by: AlignedChains; score: number }[]) => {
    const best = Math.max(...found.map((x) => x.score));
    const near = found.filter((x) => x.score >= AS_ALIKE * best).map((x) => x.by);
    const named = near.filter(({ chains: [p, q] }) => p.id === q.id);
    const those = named.length ? named : near;
    return [...those, ...those.slice(0, MOST_REPEATING).flatMap(waysAlong)];
  };
  const work = { places: 0, looked: 0, drawn: 0 };
  if (!only) {
    const { found, searched } = worthPairing(a, b, mine, all, work);
    return { each: found.length ? [alike(found)] : [], searched };
  }
  const theirs = all.filter((c) => chosen(c) > 0).sort((p, q) => chosen(q) - chosen(p));
  const by = theirs.map((q) => worthPairing(a, b, mine, [q], work));
  return { each: by.flatMap(({ found }) => (found.length ? [alike(found)] : [])), searched: by.every((x) => x.searched) };
}

/** The two chains of two entries that go together (`chainsOnto`): of several as much alike, the first. Null where none do. */
export const alignedChains = (a: ChainStructure, b: ChainStructure, only?: ReadonlySet<number>): AlignedChains | null => chainsOnto(a, b, only).each[0]?.[0] ?? null;
