/**
 * The characteristic groups of a molecule for level 2 of IUPAC numbering (foundation part 16b; docs/ATOM-MAPPING.md, *IUPAC
 * numbering*): each group's class in the order of seniority of P-41 Table 4.1 (with Tables 3.3 and 4.4), where it sits in a parent,
 * and whether Meno builds it. Pure.
 *
 * A group is found by a pattern on the graph and by what that pattern must not match: a carboxylic acid is an acyl carbon (=O, its
 * third neighbour C or H) with OH - not one on an acyclic N or O (carbamic, carbonic acids); an ester ranks as its acid; a lactone,
 * a lactam or a cyclic anhydride is a ring ketone (P-64); an acyl group on a ring N is a ketone on the chain. A class Meno does not
 * build is said (`built: false`): the carbonic family, peroxy acids, thio acids and their kin, imidic acids, anhydrides, hydrazides, amidines, the oxoacids of
 * P, B, S, Si and their esters and amides, N-halo and N-nitroso amines, hydroxylamines.
 */
import { oxoBonding } from "./bondingNumber";
export type GroupAtom = { el: string; hs: number; charge?: number };
export type GroupBond = { a: number; b: number; order: number };

/** A characteristic group: its class's place in the order (lower is senior), its name, whether it is built, the atom its suffix
 *  sits on in a parent (`at`), the carbon a chain may end on (`carbon`: an acid's, an amide's, a nitrile's, an aldehyde's), the
 *  group's own atoms, and for an ester the alkoxy side (`away`: never the parent). One not built that has a `carbon` is not numbered
 *  here, and a name is built on it. */
export type Group = { rank: number; name: string; built: boolean; at: number; carbon?: number; atoms: number[]; away?: number };

/** The classes, top first (P-41 Table 4.1; the not-built ones where the text puts them). */
export const CLASS = {
  carboxylicAcid: 10,
  peroxyAcid: 11,
  thioAcid: 12,
  imidicAcid: 13,
  sulfonicAcid: 14,
  sulfinicAcid: 15,
  carbonicAcid: 16,
  oxoacid: 17,
  anhydride: 18,
  carboxylicEster: 20,
  peroxyEster: 21,
  thioEster: 22,
  imidicEster: 23,
  sulfonateEster: 24,
  sulfinateEster: 25,
  carbonicEster: 26,
  carboxylicHalide: 30,
  sulfonylHalide: 31,
  sulfinylHalide: 32,
  carboxamide: 40,
  thioAmide: 41,
  amidine: 42,
  sulfonamide: 43,
  sulfinamide: 44,
  urea: 45,
  thioUrea: 46,
  guanidine: 47,
  hydrazide: 48,
  sulfonohydrazide: 49,
  sulfinohydrazide: 50,
  nitrile: 51,
  aldehyde: 60,
  ketone: 70,
  thioketone: 71,
  hydroxy: 80,
  thiol: 81,
  selanyl: 82,
  tellanyl: 83,
  hydroperoxide: 90,
  amine: 100,
  imine: 110,
} as const;

const HALOGEN = new Set(["F", "Cl", "Br", "I"]);

/** The elements an acyl group may hang on besides carbon, as A3 step 0's parents: Si, Ge, Sn, Pb, B. */
const STEP_ZERO = new Set(["Si", "Ge", "Sn", "Pb", "B"]);

/** The characteristic groups of the molecule given by its heavy atoms and bonds (indices), each once; for `naming` the N of a nitrosamine too. */
export function groupsOf(atoms: readonly GroupAtom[], bonds: readonly GroupBond[], inRing: readonly boolean[], naming = false): Group[] {
  const n = atoms.length;
  const around: { to: number; order: number }[][] = atoms.map(() => []);
  for (const b of bonds) {
    around[b.a].push({ to: b.b, order: b.order });
    around[b.b].push({ to: b.a, order: b.order });
  }
  const el = (i: number) => atoms[i].el;
  const hs = (i: number) => atoms[i].hs;
  const heavy = (i: number) => el(i) !== "H";
  // (not the O+ or S+ of a pyrylium or xanthylium ring, which is bound on both sides: no ketone, whichever of its bonds is drawn double)
  const doubleTo = (i: number, e: string) => around[i].find((x) => x.order === 2 && el(x.to) === e && !(((atoms[x.to].charge ?? 0) > 0 || (e !== "N" && inRing[x.to] && inRing[i])) && around[x.to].length > 1))?.to;
  const singles = (i: number) => around[i].filter((x) => x.order === 1 && heavy(x.to)).map((x) => x.to);
  const out: Group[] = [];
  const used = new Set<number>();
  const add = (g: Group) => {
    out.push(g);
    for (const a of g.atoms) used.add(a);
  };
  // (an O carrying an H and nothing else heavy but `on`: an OH)
  const isOH = (o: number, on: number) => el(o) === "O" && hs(o) >= 1 && singles(o).every((x) => x === on) && (atoms[o].charge ?? 0) === 0;
  const isOminus = (o: number, on: number) => el(o) === "O" && (atoms[o].charge ?? 0) === -1 && singles(o).every((x) => x === on);

  /** The N of a hydrazine or a diazene that a carbonic C has on it, and the C's other N, O or S: both out of rings and without charge, and the other with C and H only. */
  const onHydrazine = (c: number, hetero: readonly number[]): { at: number; beside: number } | null => {
    const single = (x: number) => around[x].every((y) => y.order === 1);
    const ofDiazene = (x: number) => el(x) === "N" && doubleTo(x, "N") != null;
    if (hetero.length !== 2 || !hetero.every((x) => /^[NOS]$/.test(el(x)) && !inRing[x] && !atoms[x].charge && (single(x) || ofDiazene(x)))) return null;
    const next = (x: number) => around[x].map((y) => y.to).filter((y) => y !== c && el(y) !== "C" && el(y) !== "H");
    const at = hetero.find((x) => el(x) === "N" && next(x).length === 1);
    const beside = hetero.find((x) => x !== at);
    if (at == null || beside == null || next(beside).length) return null;
    const far = next(at)[0];
    return el(far) === "N" && !inRing[far] && !atoms[far].charge && around[far].every((y) => y.to === at || /^[CHS]$/.test(el(y.to))) ? { at, beside } : null;
  };
  /** An acid with S for one of its O or both, or with =N for its =O (`imidic`), or its ester, on the carbon `c` held at `at`: a name is built on it, its ester's group no acyl group (P-65.1.5.1, P-65.1.3.1, P-65.6.3.3.7.1). */
  const thioic = (c: number, twice: number, x: number | undefined, at: number, imidic = false): boolean => {
    const [acid, ester, name] = imidic ? ([CLASS.imidicAcid, CLASS.imidicEster, "imidic"] as const) : ([CLASS.thioAcid, CLASS.thioEster, "thio"] as const);
    if (x == null || inRing[c] || inRing[x] || atoms[x].charge || !/^[OS]$/.test(el(x))) return false;
    const away = singles(x).filter((y) => y !== c && el(y) !== "H");
    const atomsOf = [c, twice, x];
    if (!away.length && hs(x) >= 1) add({ rank: acid, name, built: false, at, carbon: c, atoms: atomsOf });
    else if (away.length === 1 && el(away[0]) === "C" && !around[away[0]].some((y) => y.order > 1 && /^[NOS]$/.test(el(y.to)) && !inRing[away[0]])) add({ rank: ester, name, built: false, at, carbon: c, atoms: atomsOf, away: away[0] });
    else return false;
    return true;
  };
  /** What a name lets the N of carbamic acid and of urea carry: C and H, and O, S and the N of a nitroso or nitro group (P-65.2.1.1, P-66.1.6.1.1). */
  const onAmideN = (c: number, x: number): boolean => around[x].every((y) => y.to === c || /^[CHOS]$/.test(el(y.to)) || (el(y.to) === "N" && doubleTo(y.to, "O") != null));
  /**
   * Carbonic or carbamic acid, each O but the N's place S or not, or its ester, on the carbon `c`: a parent of its own (P-65.2.1.1, P-65.2.1.2,
   * P-65.6.3.3.7.2.1), its groups no acyl groups; with one group and one hydrogen an ester too (P-65.6.3.3.5); and the ester of dicarbonic acid, its two carbons one group (P-65.2.3).
   */
  const carbonicEster = (c: number, twice: number, hetero: readonly number[]): boolean => {
    if (inRing[c] || hetero.length !== 2 || singles(c).length !== 2 || hetero.some((x) => inRing[x] || atoms[x].charge || !/^[NOS]$/.test(el(x)))) return false;
    if (hetero.some((x) => el(x) === "N" && (!onAmideN(c, x) || around[x].some((y) => y.order !== 1)))) return false;
    const all = [c, twice, ...hetero];
    const bridge = hetero.find((x) => el(x) === "O" && singles(x).some((y) => y !== c && doubleTo(y, "O") != null));
    if (bridge != null) {
      const other = singles(bridge).find((y) => y !== c)!;
      const end = singles(other).filter((y) => y !== bridge);
      if (el(twice) !== "O" || hetero.some((x) => el(x) !== "O") || inRing[other] || end.length !== 1 || el(end[0]) !== "O" || inRing[end[0]] || atoms[end[0]].charge || used.has(other)) return false;
      all.push(other, doubleTo(other, "O")!, end[0]);
    }
    const links = all.filter((x) => x !== twice && x !== bridge && /^[OS]$/.test(el(x)) && !around[x].some((y) => y.order === 2));
    const away = links.map((x) => singles(x).find((y) => !all.includes(y)));
    const held = links.filter((_, i) => away[i] == null);
    if (!links.length || held.some((x) => !hs(x)) || (bridge != null && held.length)) return false;
    // (of an acid with no group its letter says on which element the hydrogen is, P-65.2.1.2; of one with a group the name does not)
    if (held.length < links.length && held.some((x) => el(x) !== el(twice))) return false;
    if (away.some((a) => a != null && !(el(a) === "C" ? inRing[a] || !around[a].some((y) => y.order > 1 && /^[NOS]$/.test(el(y.to))) : el(a) === "N" && inRing[a]))) return false;
    const group = away.find((a) => a != null);
    if (group == null && held.length > 1 && !all.some((x) => el(x) === "S")) return false;
    add({ rank: group == null || held.length ? CLASS.carbonicAcid : CLASS.carbonicEster, name: "carbonic", built: false, at: c, carbon: c, atoms: all, ...(group == null ? {} : { away: group }) });
    return true;
  };
  /**
   * Carbamic or carbonic acid with =N for its =O, O or S beside it, or its ester (P-65.2.1.3, P-66.1.6.1.2.1): on its N what an amide's has, and no acyl group or
   * the like, beside which the name is another's.
   */
  const imidicAmide = (c: number, imino: number, hetero: readonly number[]): boolean =>
    !atoms[imino].charge && hetero.filter((x) => el(x) === "N").length < 2 &&
    [imino, ...hetero.filter((x) => el(x) === "N")].every((x) => onAmideN(c, x) && singles(x).every((y) => y === c || el(y) !== "C" || inRing[y] || !around[y].some((z) => z.order === 2 && /^[NOS]$/.test(el(z.to)))));
  /** An acid with an oxygen more, or its ester, on the carbon `c` held at `at`: after the acid without it, a name is built on it (P-65.1.4.1, P-65.6.3.3.7.1, P-43). */
  const peroxoic = (c: number, oxo: number, x: number, at: number): boolean => {
    const far = singles(x).find((y) => y !== c);
    if (inRing[c] || inRing[x] || el(x) !== "O" || far == null || el(far) !== "O" || atoms[x].charge || atoms[far].charge) return false;
    const away = singles(far).filter((y) => y !== x);
    const group = { name: "peroxy acid", built: false, at, carbon: c, atoms: [c, oxo, x, far] };
    if (!away.length && hs(far) >= 1) add({ rank: CLASS.peroxyAcid, ...group });
    // (an acyl group there makes it an anhydride, P-65.7.4)
    else if (away.length === 1 && el(away[0]) === "C" && !around[away[0]].some((y) => y.order > 1 && /^[NOS]$/.test(el(y.to)) && !inRing[away[0]])) add({ rank: CLASS.peroxyEster, ...group, away: away[0] });
    else return false;
    return true;
  };
  for (let c = 0; c < n; c++) {
    if (used.has(c)) continue;
    const e = el(c);
    if (e === "C") {
      const oxo = doubleTo(c, "O");
      const thio = doubleTo(c, "S");
      const imino = around[c].find((x) => x.order === 2 && el(x.to) === "N" && !inRing[x.to])?.to;
      const nitrileN = around[c].find((x) => x.order === 3 && el(x.to) === "N")?.to;
      const others = singles(c);
      // (the atom an acyl group hangs on: a carbon, or a senior element of A3 step 0 - silanecarboxylic acid - which is no heteroatom of
      //  the group's own)
      const hangsOn = (x: number) => el(x) === "C" || STEP_ZERO.has(el(x));
      const hetero = others.filter((x) => !hangsOn(x) && el(x) !== "H");
      const carbons = others.filter(hangsOn);
      if (nitrileN != null) {
        // (C#N on carbon: a nitrile; N-C#N, O-C#N, S-C#N are cyanamides and cyanates, not built)
        const on = carbons[0];
        // (on a ring's N it is that ring's suffix: piperidine-1-carbonitrile, P-66.5.1.1.3)
        if (hetero.length === 1 && el(hetero[0]) === "N" && inRing[hetero[0]]) add({ rank: CLASS.nitrile, name: "nitrile", built: true, at: hetero[0], carbon: c, atoms: [c, nitrileN] });
        else if (hetero.length) add({ rank: CLASS.nitrile, name: "cyanate", built: false, at: c, atoms: [c, nitrileN] });
        else add({ rank: CLASS.nitrile, name: "nitrile", built: true, at: on ?? c, carbon: c, atoms: [c, nitrileN] });
        continue;
      }
      // (a carbon with two double bonds to other elements, not both N, is an isocyanate's or a carbon dioxide's: no aldehyde, thio acid or imine)
      if (around[c].filter((x) => x.order === 2 && el(x.to) !== "C").length > 1 && (oxo ?? thio) != null) continue;
      if (oxo != null) {
        const acyclicHetero = hetero.filter((x) => !inRing[x] || !inRing[c]);
        // (two single-bonded heteroatoms on a C=O outside a ring: the carbonic family - carbonates, carbamates, ureas, chloroformates)
        if (!inRing[c] && acyclicHetero.length >= 2) {
          const kinds = acyclicHetero.map(el).sort().join("");
          // (one of the two an N of a ring: the ring's amide, piperidine-1-carboxamide, P-66.1.1.1.1.3, or its ester)
          const ringN = acyclicHetero.find((x) => el(x) === "N" && inRing[x]);
          const beside = acyclicHetero.find((x) => x !== ringN);
          if (ringN != null && beside != null && acyclicHetero.length === 2 && !inRing[beside]) {
            const away = singles(beside).filter((y) => y !== c);
            if (el(beside) === "N" && away.every((y) => el(y) === "C" || el(y) === "H")) {
              add({ rank: CLASS.carboxamide, name: "amide", built: true, at: ringN, carbon: c, atoms: [c, oxo, beside] });
              continue;
            }
            // (and its hydrazide, piperidine-1-carbohydrazide: P-66.3.1.1)
            const outer = el(beside) === "N" ? away.filter((y) => el(y) !== "C" && el(y) !== "H") : [];
            if (outer.length === 1 && el(outer[0]) === "N" && !inRing[outer[0]] && !atoms[outer[0]].charge && around[outer[0]].every((y) => y.to === beside || /^(C|H|S)$/.test(el(y.to)))) {
              add({ rank: CLASS.hydrazide, name: "hydrazide", built: false, at: ringN, carbon: c, atoms: [c, oxo, beside, outer[0]] });
              continue;
            }
            if (el(beside) === "O" && away.length === 1 && el(away[0]) === "C" && doubleTo(away[0], "O") == null) {
              add({ rank: CLASS.carboxylicEster, name: "ester", built: true, at: ringN, carbon: c, atoms: [c, oxo, beside], away: away[0] });
              continue;
            }
            if (el(beside) === "S" && thioic(c, oxo, beside, ringN)) continue;
            if (peroxoic(c, oxo, beside, ringN)) continue;
            // (piperidine-1-carboxylic acid)
            if (isOH(beside, c)) {
              add({ rank: CLASS.carboxylicAcid, name: "carboxylic acid", built: true, at: ringN, carbon: c, atoms: [c, oxo, beside] });
              continue;
            }
          }
          // (semicarbazide and its hydrazones: the amide of hydrazine, hydrazinecarboxamide, P-68.3.1.2.4)
          const hydrazine = onHydrazine(c, acyclicHetero);
          if (hydrazine && el(hydrazine.beside) === "N") {
            add({ rank: CLASS.carboxamide, name: "amide", built: true, at: hydrazine.at, carbon: c, atoms: [c, oxo, hydrazine.beside] });
            continue;
          }
          // (and its acid, hydrazinecarboxylic acid, with the esters: P-65.2.1.4)
          if (hydrazine && el(hydrazine.beside) === "O") {
            const { at, beside } = hydrazine;
            const away = singles(beside).find((y) => y !== c);
            if (away == null || doubleTo(away, "O") == null) {
              add({ built: true, at, carbon: c, atoms: [c, oxo, beside], ...(away == null ? { rank: CLASS.carboxylicAcid, name: "carboxylic acid" } : { rank: CLASS.carboxylicEster, name: "ester", away }) });
              continue;
            }
          }
          if (hydrazine && thioic(c, oxo, hydrazine.beside, hydrazine.at)) continue;
          // (urea is a parent of its own, P-66.1.6.1.1: a name is built on it, `carbon` set, and its atoms have no numbers)
          if (kinds === "NN" && acyclicHetero.every((x) => !inRing[x] && onAmideN(c, x))) {
            add({ rank: CLASS.urea, name: "carbonic", built: false, at: c, carbon: c, atoms: [c, oxo, ...acyclicHetero] });
            continue;
          }
          // (an ester of carbamic acid, a parent of its own as urea is: P-65.2.1.1, P-65.6.3.2.1)
          const o = acyclicHetero.find((x) => el(x) === "O");
          const alcohol = o == null ? undefined : singles(o).find((x) => x !== c);
          if (kinds === "NO" && !inRing[o!] && alcohol != null && el(alcohol) === "C" && doubleTo(alcohol, "O") == null && acyclicHetero.every((x) => el(x) === "O" || (!inRing[x] && singles(x).every((y) => el(y) === "C" || el(y) === "H")))) {
            add({ rank: CLASS.carbonicEster, name: "carbonic", built: false, at: c, carbon: c, atoms: [c, oxo, ...acyclicHetero], away: alcohol });
            continue;
          }
          if (carbonicEster(c, oxo, acyclicHetero)) continue;
          const rank = kinds === "NN" ? CLASS.urea : acyclicHetero.some((x) => isOH(x, c)) ? CLASS.carbonicAcid : CLASS.carbonicEster;
          add({ rank, name: "carbonic", built: false, at: c, atoms: [c, oxo, ...acyclicHetero] });
          continue;
        }
        const x = hetero[0];
        const acylOK = !inRing[c] || carbons.length + hetero.length === 0;
        if (x != null && acylOK && !inRing[c]) {
          const on = carbons[0];
          const acid = isOH(x, c) || isOminus(x, c);
          if (acid) {
            add({ rank: CLASS.carboxylicAcid, name: "carboxylic acid", built: true, at: on ?? c, carbon: c, atoms: [c, oxo, x] });
            continue;
          }
          if (el(x) === "O") {
            if (peroxoic(c, oxo, x, on ?? c)) continue;
            const z = singles(x).find((y) => y !== c);
            if (z != null && doubleTo(z, "O") != null && !inRing[z]) {
              add({ rank: CLASS.anhydride, name: "anhydride", built: false, at: c, atoms: [c, oxo, x] });
              continue;
            }
            // (an N of a ring there is the ester's group as a carbon is: P-65.6.3.4.1)
            if (z != null && (el(z) === "C" || (el(z) === "N" && inRing[z]))) add({ rank: CLASS.carboxylicEster, name: "ester", built: true, at: on ?? c, carbon: c, atoms: [c, oxo, x], away: z });
            else if (z != null && el(z) === "O") add({ rank: CLASS.carboxylicAcid, name: "peroxy acid", built: false, at: c, atoms: [c, oxo, x] });
            // (an N of a chain there makes it a pseudoketone, a ketone for a name and its order, P-65.6.3.4.1, P-64.7.2; with no carbon on it none)
            else if (z != null && el(z) === "N") add(naming && on != null ? { rank: CLASS.ketone, name: "ketone", built: true, at: c, atoms: [c, oxo] } : { rank: CLASS.ketone, name: "pseudoester", built: false, at: c, atoms: [c, oxo, x] });
            else add({ rank: CLASS.carboxylicEster, name: "pseudoester", built: false, at: c, atoms: [c, oxo, x] });
            continue;
          }
          if (HALOGEN.has(el(x))) {
            add({ rank: CLASS.carboxylicHalide, name: "acid halide", built: true, at: on ?? c, carbon: c, atoms: [c, oxo, x] });
            continue;
          }
          // (an acyl isocyanate or azide is an acid's pseudohalide, P-65.5.2.1, no amide)
          if (el(x) === "N" && !inRing[x] && around[x].some((y) => y.order === 2 && ((el(y.to) === "N" && (atoms[y.to].charge ?? 0) > 0) || (el(y.to) === "C" && around[y.to].filter((z) => z.order === 2).length > 1)))) {
            add({ rank: CLASS.carboxylicHalide, name: "acid pseudohalide", built: false, at: c, atoms: [c, oxo, x] });
            continue;
          }
          if (el(x) === "N" && !inRing[x]) {
            const hydrazide = singles(x).filter((y) => el(y) === "N");
            // (the suffix of P-66.3.1.1 has both N: neither in a ring, and no third one or charge on them)
            const end = hydrazide.length === 1 && !inRing[hydrazide[0]] && !atoms[hydrazide[0]].charge && around[hydrazide[0]].every((y) => y.to === x || /^(C|H|S)$/.test(el(y.to))) ? hydrazide[0] : null;
            if (end != null) add({ rank: CLASS.hydrazide, name: "hydrazide", built: false, at: on ?? c, carbon: c, atoms: [c, oxo, x, end] });
            else if (hydrazide.length) add({ rank: CLASS.hydrazide, name: "hydrazide", built: false, at: c, atoms: [c, oxo, x] });
            else add({ rank: CLASS.carboxamide, name: "amide", built: true, at: on ?? c, carbon: c, atoms: [c, oxo, x] });
            continue;
          }
          if (el(x) === "S") {
            if (!thioic(c, oxo, x, on ?? c)) add({ rank: CLASS.thioEster, name: "thioester", built: false, at: c, atoms: [c, oxo, x] });
            continue;
          }
          if (el(x) === "N" && inRing[x]) {
            // (with no carbon on it, the ring's aldehyde: piperidine-1-carbaldehyde, P-66.6.1.1.3)
            if (!carbons.length && hs(c)) {
              add({ rank: CLASS.aldehyde, name: "aldehyde", built: true, at: x, carbon: c, atoms: [c, oxo] });
              continue;
            }
            // (an acyl group on a ring N: a ketone on the chain - P-64; 1-(piperidin-1-yl)propan-1-one)
            add({ rank: CLASS.ketone, name: "ketone", built: true, at: c, atoms: [c, oxo] });
            continue;
          }
        }
        if (inRing[c] && hetero.some((y) => inRing[y])) {
          // (a ring C=O on a ring heteroatom - a lactone, a lactam, a cyclic imide: a ring ketone)
          add({ rank: CLASS.ketone, name: "ketone", built: true, at: c, atoms: [c, oxo] });
          continue;
        }
        if (carbons.length === 2 || (inRing[c] && hetero.length === 0)) {
          add({ rank: CLASS.ketone, name: "ketone", built: true, at: c, atoms: [c, oxo] });
          continue;
        }
        if (carbons.length <= 1 && hetero.length === 0 && hs(c) > 0) {
          // (an acyl carbon with H: an aldehyde - formaldehyde too; without one it is a ketene's, P-64.2.2.4, told below)
          add({ rank: CLASS.aldehyde, name: "aldehyde", built: true, at: carbons[0] ?? c, carbon: c, atoms: [c, oxo] });
          continue;
        }
      }
      // (a ketene's own carbon, C=C=O: each of them, "propa-1,2-diene-1,3-dione")
      if (oxo != null && around[c].length === 2 && around[c].some((x) => x.order === 2 && el(x.to) === "C")) add({ rank: CLASS.ketone, name: "ketene", built: true, at: c, atoms: [c, oxo] });
      if (thio != null) {
        const thioHetero = hetero.filter((x) => !inRing[x]);
        const simple = (x: number) => el(x) === "N" && !inRing[x] && !atoms[x].charge && around[x].every((y) => y.order === 1 && /^[CH]$/.test(el(y.to)));
        const ringN = inRing[c] ? undefined : hetero.find((x) => el(x) === "N" && inRing[x]);
        const beside = hetero.find((x) => x !== ringN);
        const hydrazine = inRing[c] ? null : onHydrazine(c, hetero);
        // (in a ring beside its N, O or S, and an acyl group on the N of a ring: a thione as with oxygen a ketone, P-64.6.1, P-66.1.4.3)
        if ((carbons.length === 2 || inRing[c]) && !thioHetero.length) add({ rank: CLASS.thioketone, name: "thioketone", built: true, at: c, atoms: [c, thio] });
        else if (ringN != null && hetero.length === 1 && carbons.length === 1) add({ rank: CLASS.thioketone, name: "thioketone", built: true, at: c, atoms: [c, thio] });
        // (an amide with S for its O, P-66.1.4.1.1; on the N of a ring or on hydrazine the amide of that, P-68.3.1.2.4)
        else if (!inRing[c] && hetero.length === 1 && simple(hetero[0])) add({ rank: CLASS.thioAmide, name: "thioamide", built: true, at: carbons[0] ?? c, carbon: c, atoms: [c, thio, hetero[0]] });
        else if (ringN != null && beside != null && hetero.length === 2 && simple(beside)) add({ rank: CLASS.thioAmide, name: "thioamide", built: true, at: ringN, carbon: c, atoms: [c, thio, beside] });
        else if (hydrazine && el(hydrazine.beside) === "N") add({ rank: CLASS.thioAmide, name: "thioamide", built: true, at: hydrazine.at, carbon: c, atoms: [c, thio, hydrazine.beside] });
        // (thiourea, a parent of its own as urea is: P-66.1.6.1.3.1)
        else if (!inRing[c] && hetero.length === 2 && hetero.every(simple)) add({ rank: CLASS.thioUrea, name: "thiourea", built: false, at: c, carbon: c, atoms: [c, thio, ...hetero] });
        else if (hetero.length === 1 && carbons.length <= 1 && thioic(c, thio, hetero[0], carbons[0] ?? c)) continue;
        else if (ringN != null && beside != null && hetero.length === 2 && !carbons.length && thioic(c, thio, beside, ringN)) continue;
        else if (hydrazine && thioic(c, thio, hydrazine.beside, hydrazine.at)) continue;
        else if (carbonicEster(c, thio, hetero)) continue;
        else add({ rank: CLASS.thioAcid, name: "thio", built: false, at: c, atoms: [c, thio] });
        continue;
      }
      if (imino != null) {
        const amid = hetero.filter((x) => !inRing[x]);
        const onN = singles(imino).some((y) => el(y) === "N");
        // (an imidic acid or its ester, with C, O or S on its N, and held by a carbon or the N of a ring: P-65.1.3.1, P-65.1.3.3)
        const ringN = hetero.find((x) => el(x) === "N" && inRing[x]);
        const imidicOn = inRing[c] || inRing[imino] || atoms[imino].charge || !singles(imino).every((y) => /^[CHOS]$/.test(el(y))) || hetero.length !== (ringN == null ? 1 : 2) ? null : ringN == null ? carbons[0] ?? c : carbons.length ? null : ringN;
        // (the suffix of P-66.4.1.1: one N beside the imino one, and no N on either)
        const both = [imino, ...amid];
        if (amid.length === 1 && hetero.length === 1 && !inRing[c] && both.every((x) => el(x) === "N" && !atoms[x].charge && singles(x).every((y) => /^[CHO]$/.test(el(y)))))
          add({ rank: CLASS.amidine, name: "amidine", built: false, at: carbons[0] ?? c, carbon: c, atoms: [c, imino, amid[0]] });
        // (guanidine, a parent of its own, after urea as the imidic acid of carbonic acid is after that: P-66.4.1.2.1.1, P-66.4.1.2.1.3)
        else if (!inRing[c] && amid.length === 2 && both.every((x) => el(x) === "N" && !inRing[x] && !atoms[x].charge && singles(x).every((y) => /^[CHO]$/.test(el(y)))))
          add({ rank: CLASS.guanidine, name: "amidine", built: false, at: c, carbon: c, atoms: [c, ...both] });
        // (on hydrazine the amidine of that, hydrazinecarboximidamide: P-68.3.1.2.4, P-66.4.1.1)
        else if (!inRing[c] && !atoms[imino].charge && singles(imino).every((y) => /^[CH]$/.test(el(y))) && onHydrazine(c, hetero)) {
          const { at, beside } = onHydrazine(c, hetero)!;
          add({ rank: CLASS.amidine, name: "amidine", built: false, at, carbon: c, atoms: [c, imino, beside] });
        } else if (imidicAmide(c, imino, hetero) && carbonicEster(c, imino, hetero)) continue;
        else if (imidicOn != null && thioic(c, imino, hetero.find((x) => /^[OS]$/.test(el(x))), imidicOn, true)) continue;
        else if (amid.length) add({ rank: !carbons.length && hetero.length === 2 && hetero.every((x) => el(x) === "N") ? CLASS.guanidine : CLASS.amidine, name: "amidine", built: false, at: c, atoms: [c, imino, ...amid] });
        else if (!onN) add({ rank: CLASS.imine, name: "imine", built: true, at: c, atoms: [c, imino] });
        continue;
      }
    }
    if (e === "S" || e === "Se" || e === "Te") {
      const oxos = around[c].filter((x) => x.order === 2 && el(x.to) === "O").map((x) => x.to);
      const s1 = singles(c);
      // (in a ring, each O on S is a heterone, of the class of the ketones: P-64.4.2)
      if (e === "S" && inRing[c] && oxoBonding(atoms, c, around[c]) && s1.every((x) => inRing[x])) {
        for (const o of oxos) add({ rank: CLASS.ketone, name: "ketone", built: true, at: c, atoms: [c, o] });
        continue;
      }
      if (e === "S" && oxos.length >= 1) {
        const carbon = s1.find((x) => el(x) === "C");
        const rest = s1.filter((x) => x !== carbon);
        const two = oxos.length === 2;
        if (carbon != null && rest.length === 1) {
          const x = rest[0];
          const oh = isOH(x, c) || isOminus(x, c);
          const rank = oh
            ? two
              ? CLASS.sulfonicAcid
              : CLASS.sulfinicAcid
            // (an N of a ring is the ester's group as a carbon is: P-65.6.3.4.1)
            : el(x) === "O" && singles(x).some((y) => y !== c && (el(y) === "C" || (el(y) === "N" && inRing[y])))
              ? two
                ? CLASS.sulfonateEster
                : CLASS.sulfinateEster
              : HALOGEN.has(el(x))
                ? two
                  ? CLASS.sulfonylHalide
                  : CLASS.sulfinylHalide
                : el(x) === "N" && !inRing[x]
                  ? two
                    ? CLASS.sulfonamide
                    : CLASS.sulfinamide
                  : null;
          // (the hydrazide of the acid holds both N as the one of a carboxylic acid does: P-66.3.1.1)
          const further = rank === CLASS.sulfonamide || rank === CLASS.sulfinamide ? singles(x).filter((y) => el(y) === "N") : [];
          if (further.length === 1 && !inRing[further[0]] && !atoms[further[0]].charge && !atoms[x].charge && around[further[0]].every((y) => y.to === x || /^(C|H|S)$/.test(el(y.to)))) {
            add({ rank: two ? CLASS.sulfonohydrazide : CLASS.sulfinohydrazide, name: "sulfur acid", built: true, at: carbon, atoms: [c, ...oxos, x, further[0]] });
            continue;
          }
          if (rank != null) {
            const ester = rank === CLASS.sulfonateEster || rank === CLASS.sulfinateEster;
            add({ rank, name: "sulfur acid", built: true, at: carbon, atoms: [c, ...oxos, x], ...(ester ? { away: singles(x).find((y) => y !== c) } : {}) });
            continue;
          }
          // (on the O of N-O outside a ring: no ester, P-65.6.3.4.1, and a group on that O)
          if (naming && el(x) === "O" && singles(x).some((y) => y !== c && el(y) === "N")) continue;
        }
        // (a sulfonyl group on an N of a ring: a group on that ring, P-65.3.2.2.2; no amide is named on such an N, P-66.1.3)
        if (e === "S" && !inRing[c] && oxos.length === 2 && s1.length === 2 && s1.some((x) => el(x) === "C") && s1.some((x) => el(x) === "N" && inRing[x])) continue;
        // (an S(=O) with OH or O-C but not on carbon - a sulfate, a sulfamic acid: an oxoacid, not built)
        if (s1.some((x) => isOH(x, c) || el(x) === "N" || (el(x) === "O" && singles(x).length === 2))) {
          add({ rank: CLASS.oxoacid, name: "sulfur oxoacid", built: false, at: c, atoms: [c, ...oxos] });
          continue;
        }
        // (a sulfoxide, a sulfone: never a principal group)
        continue;
      }
      // (on an acyclic Si, Ge, Sn or Pb with nothing but hydrogen, carbon and such SH too: "methylgermanethiol", P-68.2.5)
      const metal = (i: number) => /^(Si|Ge|Sn|Pb)$/.test(el(i)) && !inRing[i] && !atoms[i].charge && around[i].every((x) => x.order === 1 && (/^(C|H)$/.test(el(x.to)) || (el(x.to) === e && hs(x.to) >= 1)));
      if (oxos.length === 0 && hs(c) >= 1 && s1.length === 1 && (el(s1[0]) === "C" || (e === "S" && metal(s1[0])))) {
        add({ rank: e === "S" ? CLASS.thiol : e === "Se" ? CLASS.selanyl : CLASS.tellanyl, name: "thiol", built: e === "S", at: s1[0], atoms: [c] });
        continue;
      }
    }
    // (the same of a ring's P: "1,3,2\u03bb5-dioxaphosphepan-2-one", P-65.6.3.5.4)
    if (e === "P" && inRing[c] && oxoBonding(atoms, c, around[c])) {
      const [o, s] = [doubleTo(c, "O"), doubleTo(c, "S")];
      if (o != null) add({ rank: CLASS.ketone, name: "ketone", built: true, at: c, atoms: [c, o] });
      else if (s != null) add({ rank: CLASS.thioketone, name: "thioketone", built: true, at: c, atoms: [c, s] });
      continue;
    }
    if ((e === "P" || e === "B" || e === "As" || e === "Si") && !inRing[c]) {
      const carries = around[c].some((x) => (x.order === 2 && el(x.to) === "O") || (x.order === 1 && (isOH(x.to, c) || (el(x.to) === "N" && !inRing[x.to]))));
      const oc = around[c].some((x) => x.order === 1 && el(x.to) === "O" && !inRing[x.to] && singles(x.to).some((y) => y !== c && el(y) === "C"));
      if (e !== "Si" && (carries || oc)) {
        add({ rank: CLASS.oxoacid, name: "oxoacid", built: false, at: c, atoms: [c] });
        continue;
      }
    }
    if (e === "O" && hs(c) >= 1 && (atoms[c].charge ?? 0) === 0) {
      const s1 = singles(c);
      if (s1.length === 1 && el(s1[0]) === "C" && !used.has(s1[0])) {
        add({ rank: CLASS.hydroxy, name: "hydroxy", built: true, at: s1[0], atoms: [c] });
        continue;
      }
      if (s1.length === 1 && el(s1[0]) === "O") {
        const on = singles(s1[0]).find((y) => y !== c);
        // (on the N of a ring too, "piperidine-1-peroxol": P-63.4.1)
        if (on != null && (el(on) === "C" || (el(on) === "N" && inRing[on] && !atoms[on].charge))) add({ rank: CLASS.hydroperoxide, name: "hydroperoxide", built: true, at: on, atoms: [c, s1[0]] });
        continue;
      }
      if (s1.length === 1 && el(s1[0]) !== "C" && !used.has(s1[0])) {
        // (OH on a ring N, Si, B, P, S - an N-hydroxy group on an amine, imine or amide is a substituent, not this class)
        const on = s1[0];
        // (on a ring's P with =O or =S it is a prefix always: that is a heterone, before any OH)
        const phosphorus = el(on) === "P" && inRing[on] && oxoBonding(atoms, on, around[on]) > 0;
        // (on an acyclic Si, Ge, Sn or Pb a suffix as on carbon, P-68.2.5; four O on it are silicic acid's, P-67.1.1.1, and not built are a halogen on it and a siloxane's chain, P-21.2.3.1)
        const onSi = /^(Si|Ge|Sn|Pb)$/.test(el(on)) && !inRing[on] && !atoms[on].charge && around[on].every((x) => x.order === 1 && !HALOGEN.has(el(x.to)));
        const silanol = onSi && around[on].filter((x) => el(x.to) === "O").length < 4 && !around[on].some((x) => !/^(C|H|Si|Ge|Sn|Pb)$/.test(el(x.to)) && around[x.to].some((y) => y.to !== on && /^(Si|Ge|Sn|Pb)$/.test(el(y.to))));
        // (on the N of a ring too, "piperidin-1-ol": P-63.1.3)
        const onRingN = el(on) === "N" && inRing[on] && !atoms[on].charge && around[on].every((x) => x.order === 1);
        const built = phosphorus || silanol || onRingN;
        if (!(el(on) === "N" && !inRing[on])) add({ rank: CLASS.hydroxy, name: built ? "hydroxy" : "hydroxy on a heteroatom", built, at: on, atoms: [c] });
      }
    }
    if (e === "N" && !inRing[c]) {
      const s1 = singles(c);
      const allSingle = around[c].every((x) => x.order === 1);
      if (!allSingle) continue;
      const toN = s1.some((y) => el(y) === "N");
      const toHalogen = s1.some((y) => HALOGEN.has(el(y)));
      const acylOrSulfonyl = s1.some((y) => (el(y) === "C" && doubleTo(y, "O") != null) || (el(y) === "S" && doubleTo(y, "O") != null));
      const onCarbon = s1.filter((y) => el(y) === "C");
      // (NH2 on an N of a ring is that ring's amine: piperidin-1-amine, P-62.2.1.3)
      const ringN = s1.filter((y) => el(y) === "N" && inRing[y]).length;
      // (the amine with a nitroso group on it, the name for general use of a nitrous amide, P-67.1.2.6.3)
      const nitroso = s1.filter((y) => el(y) === "N" && !inRing[y] && around[y].length === 2 && doubleTo(y, "O") != null);
      if (naming && nitroso.length === 1 && onCarbon.length && !acylOrSulfonyl && s1.every((y) => y === nitroso[0] || /^[CH]$/.test(el(y)))) {
        add({ rank: CLASS.amine, name: "amine", built: true, at: c, atoms: [c] });
        continue;
      }
      if (acylOrSulfonyl || (toN && !(ringN === 1 && s1.every((y) => el(y) === "C" || el(y) === "H" || (el(y) === "N" && inRing[y]))))) continue;
      if (toHalogen) {
        add({ rank: CLASS.amine, name: "N-halo amine", built: false, at: c, atoms: [c] });
        continue;
      }
      const onlyO = s1.filter((y) => el(y) !== "H").every((y) => el(y) === "O");
      if (onlyO && s1.length) {
        add({ rank: CLASS.amine, name: "hydroxylamine", built: false, at: c, atoms: [c] });
        continue;
      }
      if (onCarbon.length || ringN || s1.some((y) => /^(Si|Ge|Sn|Pb|B)$/.test(el(y)))) add({ rank: CLASS.amine, name: "amine", built: true, at: c, atoms: [c] });
    }
  }
  // (an OH is met before the acid it is of where its atom is drawn first: the acid has it, in whatever order the atoms are)
  const ofAnother = (g: Group) => (g.rank === CLASS.hydroxy || g.rank === CLASS.hydroperoxide) && out.some((o) => o !== g && o.atoms.some((x) => x === g.at || x === g.atoms[0]));
  return out.filter((g) => !ofAnother(g));
}
