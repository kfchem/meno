/**
 * Which carbon is an acyl carbon and of what kind, once: the structure's own reading, asked through `Facts.acyls` and worked out on its first
 * asking. It reads what the atoms are bound to, never a name, and it is not the question a name asks: a lactone is an ester here, a lactam
 * and every amide of a cyclic peptide an amide, a carbamate and a carbonate two kinds - whatever a name would make senior.
 *
 * An **acyl carbon** is a carbon with one double bond to an O, an S or an N, that bond in no ring, and every other bond single: a ketone's
 * carbon, an ester's, an amide's, and their S and N forms (a thioamide's, an amidine's), but not CO2's, a ketene's or an isocyanate's
 * middle carbon (two double bonds), and not a ring's own C=N (a pyridine's, an imidazoline's: the double bond is the ring's). The graph is
 * read as given: an aromatic bond (order 4) is no single bond, so a ring written aromatic is read in its Kekulé form or not at all.
 *
 * Its **kind** is read from the O, N, S and halogens on its single bonds, the O and N first:
 * - two of O and N: a **carbonate** (two O), a **carbamate** (an N and an O), a **urea** (two N);
 * - one N: an **amide** (a lactam, an imide, a hydrazide too);
 * - one O: an **acid** where that O carries nothing else - its H, or a charge, or a metal (a carboxylate) - an **anhydride** where it
 *   carries another acyl carbon, an **ester** otherwise (a lactone too);
 * - no O or N: an **acyl halide** with a halogen on it, a **thioester** with an S;
 * - none of these: a **ketone** with two other atoms on it (a carbon, or a Si or a metal, counted as a carbon is), an **aldehyde** with
 *   fewer (formaldehyde's carbon has none).
 * An S or a halogen beside an O or an N leaves the kind theirs: a chloroformate is an ester, a carbamoyl chloride an amide. The kind is
 * the same for the S and N forms; the atom of the double bond (`form`) tells them apart - a thioamide is an amide whose double bond is to
 * an S.
 */
import type { ChemGraph } from "./graph";
import type { Facts } from "./facts";
import { halogens, metal } from "./elements";

export type AcylKind =
  | "acid"
  | "ester"
  | "anhydride"
  | "amide"
  | "carbamate"
  | "carbonate"
  | "urea"
  | "thioester"
  | "acyl halide"
  | "ketone"
  | "aldehyde";

/** An acyl carbon as read: the carbon; the atom of its double bond and that atom's element; its O, N, S and halogens on single bonds, in the order of its bonds; its kind; whether it is an atom of a ring. */
export type Acyl = {
  readonly carbon: number;
  readonly double: number;
  readonly form: "O" | "S" | "N";
  readonly hetero: readonly number[];
  readonly kind: AcylKind;
  /** Whether the carbon is an atom of a ring (a lactone's, a lactam's, a cyclic peptide's, a ring ketone's): worked out on its first asking, the rings waiting until then as the facts' do. */
  readonly inRing: boolean;
  /**
   * Its own chain, where the acyl is a straight chain's - a fatty acyl's: the acyl carbon and the carbons on from it, in order to the
   * chain's end, where the acyl carbon has one carbon on it and that carbon starts a chain of carbons in no ring, each bonded to no
   * atom but the carbon before it, the carbon after it and H's - single, double or triple bonds between them - the last to the one
   * before it alone. A palmitoyl's, an oleoyl's, an acetyl's (the acyl carbon and its methyl); not a branched or substituted chain's
   * (a 3-hydroxybutanoyl's, an amino acid's), nor one that meets a ring (a benzoyl's, a phenylacetyl's). Null otherwise. Worked out on
   * its first asking.
   */
  readonly chain: readonly number[] | null;
};

/** The acyl carbons of a graph, each with its reading, by the carbon, in the order of the atoms. */
export type Acyls = ReadonlyMap<number, Acyl>;

/** The kinds that are an acid or what an acid makes with an O or an N on its carbon. */
const OF_AN_ACID: ReadonlySet<AcylKind> = new Set<AcylKind>(["acid", "ester", "anhydride", "amide", "carbamate", "carbonate", "urea"]);

/**
 * Whether an acyl carbon is the carbonyl carbon of an acid or of what an acid makes with an O or an N on it - an acid or its anion, an
 * ester or a lactone, an anhydride, an amide, a lactam or an imide, a carbamate, a carbonate, a urea: its double bond to an O, a single bond
 * to an O or an N. Not a ketone's or an aldehyde's, a thioester's or an acyl halide's, nor any S or N form's (a thioamide's, an amidine's).
 * False for no acyl.
 */
export function isAcidCarbonyl(acyl: Acyl | null | undefined): boolean {
  return !!acyl && acyl.form === "O" && OF_AN_ACID.has(acyl.kind);
}

const FORMS: ReadonlySet<string> = new Set(["O", "S", "N"]);

/** The acyl carbons of a graph, from its facts. */
export function acylsOf(g: ChemGraph, f: Facts): Acyls {
  const el = (a: number) => g.atoms[a]?.el;
  const order = (bond: number) => g.bonds[bond]?.order ?? 0;
  // (the atom of a carbon's one double bond, where it has one to an O, an S or an N in no ring and every other bond single; else -1)
  const doubleOf = (c: number): number => {
    if (el(c) !== "C") return -1;
    let to = -1;
    for (let k = 0; k < f.around[c].length; k++) {
      const o = order(f.bondsAt[c][k]);
      if (o < 2) continue;
      if (o !== 2 || to >= 0) return -1;
      to = f.around[c][k];
    }
    if (to < 0 || !FORMS.has(el(to)!)) return -1;
    // (a bond to an end is in no ring; only one to an atom with more bonds asks the rings)
    return f.around[to].length === 1 || !f.inRing[f.bondBetween(c, to)] ? to : -1;
  };
  const acyls = new Map<number, Acyl>();
  for (let c = 0; c < g.atoms.length; c++) {
    const double = doubleOf(c);
    if (double < 0) continue;
    const singles = f.around[c].filter((_, k) => order(f.bondsAt[c][k]) === 1);
    const hetero = singles.filter((v) => FORMS.has(el(v)!) || halogens.has(el(v)!));
    const o = hetero.filter((v) => el(v) === "O");
    const n = hetero.filter((v) => el(v) === "N");
    let kind: AcylKind;
    if (o.length + n.length >= 2) kind = n.length === 0 ? "carbonate" : o.length === 0 ? "urea" : "carbamate";
    else if (n.length === 1) kind = "amide";
    else if (o.length === 1) {
      // (what the O carries besides this carbon, its H drawn as atoms left out)
      const beyond = f.around[o[0]].filter((v) => v !== c && el(v) !== "H");
      if (beyond.every((v) => metal.has(el(v)!))) kind = "acid";
      else if (beyond.some((v) => doubleOf(v) >= 0)) kind = "anhydride";
      else kind = "ester";
    } else if (hetero.some((v) => halogens.has(el(v)!))) kind = "acyl halide";
    else if (hetero.length) kind = "thioester";
    else kind = singles.filter((v) => el(v) !== "H").length >= 2 ? "ketone" : "aldehyde";
    acyls.set(c, {
      carbon: c,
      double,
      form: el(double) as Acyl["form"],
      hetero,
      kind,
      get inRing() {
        return f.sizeAt(c) > 0;
      },
      get chain() {
        return chainOf(c);
      },
    });
  }
  return acyls;

  // (the acyl carbon's straight chain, or null: on from its one carbon, each carbon bonded to the one before, at most one carbon after and
  //  nothing else but H's, in no ring - a carbon with no carbon after it the end)
  function chainOf(c: number): number[] | null {
    const carbons = f.around[c].filter((v) => el(v) === "C");
    if (carbons.length !== 1) return null;
    const chain = [c];
    let [before, at] = [c, carbons[0]];
    for (;;) {
      if (f.sizeAt(at) > 0) return null;
      const on = f.around[at].filter((v) => v !== before && el(v) !== "H");
      if (on.some((v) => el(v) !== "C") || on.length > 1) return null;
      chain.push(at);
      if (!on.length) return chain;
      [before, at] = [at, on[0]];
    }
  }
}
