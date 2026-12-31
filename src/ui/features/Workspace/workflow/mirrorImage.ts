/**
 * Whether a conformer's mirror image is a conformer of the same compound,
 * and which atom of it plays the part of which: worked out from the one
 * geometry, so that *Remove duplicates* counts a mirror image in whether or
 * not a search came upon it (docs/WORKFLOWS.md, *A conformer's mirror
 * image*).
 *
 * A geometry reflected is the same molecule with every hand of it turned:
 * its atoms, numbered as they were, stand at each centre the other way
 * round. It is a conformer of the same compound where its atoms can be
 * numbered anew, by one of the ways the molecule maps onto itself, so that
 * each hand is again what it was - at each centre of four neighbours (a
 * CH2's among them: its two hydrogens change places), at each of three that
 * keeps its lone pair where it is (lib/chem/lonePairCentres: a sulfoxide's
 * S, no amine's N), at a metal's donors, along an allene, and along an axis
 * its stereo gives (a biaryl's its drawing states) - and each double bond's cis and trans
 * what they were. What turns freely - a single bond, an amine's N through
 * the plane, protonated or not - holds nothing. Where no way does, the mirror image is another
 * compound: a chiral molecule's enantiomer.
 */
import { isMetal } from "../../../../lib/layout/perceive";
import { lonePairCentres, protonatedAmineHeld } from "../../../../lib/chem/lonePairCentres";
import { clearTurnAt } from "../../../../lib/chem/perception/stereo/from3d";
import { CLEAR_CENTRE, signedVolume } from "../../../../lib/chem/perception/stereo/geometry";
import { runsOf } from "../../../../lib/chem/perception/stereo/runs";
import type { SetEntry } from "./entries";
import type { Sameness } from "./sameConformer";

/** The cosine past which two neighbours of a centre are across from each other (150 degrees, lib/chem/arrangement `ACROSS_FOUR`), and that short of which they are not (120). */
const ACROSS = Math.cos((150 * Math.PI) / 180);
const BESIDE = Math.cos((120 * Math.PI) / 180);

/** What stands at two ends, by their groups: on one side of the line between them or on two (`cis`), or turned one way about it (`turned`). */
type Ends = { a: number; b: number; as: "cis" | "turned" };

/** A compound's mirror images: what of it keeps its hand, read once from its atoms and bonds. */
export class MirrorImages {
  private readonly near: number[][];
  /** The neighbours at each atom that keep a hand together: none, at one that keeps none. */
  private readonly held: number[][];
  private readonly ends: Ends[] = [];

  constructor(
    private readonly of: Pick<SetEntry, "atoms" | "bonds" | "stereo">,
    private readonly same: Sameness,
  ) {
    const { atoms, bonds, stereo } = of;
    this.near = atoms.map(() => []);
    for (const b of bonds) {
      this.near[b.a1].push(b.a2);
      this.near[b.a2].push(b.a1);
    }
    const graph = { atoms, bonds: bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) };
    const pyramid = lonePairCentres(atoms, graph.bonds);
    const ammonium = protonatedAmineHeld(atoms, graph.bonds);
    const said = stereo?.perceived ? stereo.elements.filter((e) => e.specified) : [];
    const centres = new Set(said.flatMap((e) => (e.kind === "centre" ? e.atoms : [])));
    this.held = atoms.map((a, i) => {
      const n = this.near[i];
      // (a metal's donors: a ring's or a double bond's atoms, bonded to each other, turn over it as one - their own four neighbours, the metal one of them, say which face it is on)
      if (isMetal(a.el)) return n.filter((x) => !this.near[x].some((y) => n.includes(y)));
      if (ammonium(i) === false && !centres.has(i)) return [];
      return n.length >= 4 || (n.length === 3 && (centres.has(i) || pyramid(i))) ? n : [];
    });
    const runs = runsOf(graph);
    for (const b of graph.bonds)
      if (b.order === 2 && runs.of(b.a, b.b).doubles === 1 && this.near[b.a].length <= 3 && this.near[b.b].length <= 3) this.ends.push({ a: b.a, b: b.b, as: "cis" });
    for (const r of runs.all) this.ends.push({ a: r.atoms[0], b: r.atoms[r.atoms.length - 1], as: r.odd ? "cis" : "turned" });
    for (const e of said) if (e.kind === "axis" && e.atoms.length === 2) this.ends.push({ a: e.atoms[0], b: e.atoms[1], as: "turned" });
  }

  /**
   * Geometry `xyz`'s mirror image as a conformer of the same compound: its
   * atom i plays in it the part of its atom to[i], as few of its atoms but
   * the hydrogens changing places as may be. `another`, where its mirror
   * image is another compound; null, where the ways the molecule maps onto
   * itself were too many to try (`Sameness.capped`).
   */
  to(xyz: readonly number[]): number[] | "another" | null {
    if (this.same.capped) return null;
    const at = this.of.atoms.map((_, i) => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]]);
    const way = (c: number, i: number) => {
      const v = at[i].map((x, d) => x - at[c][d]);
      const long = Math.hypot(...v) || 1;
      return v.map((x) => x / long);
    };
    const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    /** Whether the neighbours held at atom `c` stand about to[c] the other way round - so that reflected they stand as they did. */
    const turnedOver = (c: number, to: readonly number[]) => {
      const n = this.held[c];
      if (n.length < 3) return true;
      const here = n.map((i) => way(c, i));
      const there = n.map((i) => way(to[c], to[i]));
      for (let i = 0; i < n.length; i++)
        for (let j = i + 1; j < n.length; j++) {
          const [p, q] = [dot(here[i], here[j]), dot(there[i], there[j])];
          if ((p < ACROSS && q > BESIDE) || (q < ACROSS && p > BESIDE)) return false;
          for (let k = j + 1; k < n.length; k++) {
            const [v, w] = [signedVolume(here[i], here[j], here[k]), signedVolume(there[i], there[j], there[k])];
            if (Math.abs(v) > CLEAR_CENTRE && Math.abs(w) > CLEAR_CENTRE && v * w > 0) return false;
          }
        }
      return true;
    };
    /** Whether the groups at two ends stand about to's ends so that reflected they stand as they did. */
    const endsStand = ({ a, b, as }: Ends, to: readonly number[]) =>
      this.near[a].every((p) =>
        this.near[b].every((q) => {
          if (p === b || q === a) return true;
          const [here, there] = [clearTurnAt(at[a], at[b], at[p], at[q]), clearTurnAt(at[to[a]], at[to[b]], at[to[p]], at[to[q]])];
          return as === "cis" ? here.cis == null || there.cis == null || here.cis === there.cis : here.sense * there.sense <= 0;
        }),
      );
    const stands = (i: number, to: readonly number[], settled: (j: number) => boolean) =>
      turnedOver(i, to) && this.ends.every((e) => (e.a !== i && e.b !== i) || !settled(e.a === i ? e.b : e.a) || endsStand(e, to));
    return this.same.onto(stands) ?? "another";
  }
}
