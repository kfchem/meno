/**
 * R and S at a centre beside a ferrocenyl: one letter, however the iron is bound to its rings. By hand, Sequence Rule 1a at the second
 * sphere: the ring's carbon has (Fe, C, C), a phenyl's (C, C, C), so that N > ferrocenyl > phenyl > H - as N > carboxyl (O, O, O) > phenyl > H.
 */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { cipAnswersOf, cipJobsOf } from "./cipMarks";
import { Hand } from "./testdata/handDrawn";

const CP = [2, 1, 2, 1, 1] as const;
/** A CH with an amine on a wedge, a phenyl, and on its other side a carboxyl, or a ferrocenyl with its iron bound by lines or at the middle. */
function drawn(beside: "carboxyl" | "lines" | "middle"): { m: Model; centre: number } {
  const h = new Hand();
  const fe = h.at("Fe", 6, 0);
  const over = h.ring(fe, CP, 2);
  const centre = h.at("C", 3, 3);
  h.bond(centre, h.at("N", 3, 4.4), 1, { stereo: "up" });
  const ph = Array.from({ length: 6 }, (_, k) => h.at("C", 0.5 + 1.4 * Math.cos((k * Math.PI) / 3), 1.6 + 1.4 * Math.sin((k * Math.PI) / 3)));
  ph.forEach((a, k) => h.bond(a, ph[(k + 1) % 6], k % 2 ? 1 : 2));
  h.bond(centre, ph[0]);
  if (beside === "carboxyl") {
    const c = h.at("C", 4.3, 2.4);
    h.bond(centre, c).bond(c, h.at("O", 5.4, 3.2), 2).bond(c, h.at("O", 4.3, 1), 1);
    const gone = new Set([fe, ...over]);
    return { m: { atoms: h.atoms.filter((a) => !gone.has(a.id)), bonds: h.bonds.filter((b) => !gone.has(b.a) && !gone.has(b.b)) }, centre };
  }
  const under = h.ring(fe, CP, -2);
  h.bond(centre, over[2]).on(fe, over, beside === "middle").on(fe, under, beside === "middle");
  return { m: h.model, centre };
}
/** Asked of every atom: Meno shows a letter only where it is asked for one. */
const jobs = (m: Model) => cipJobsOf(m, { atoms: m.atoms.map((a) => a.id), bonds: [] });
const letters = ({ m }: { m: Model }) => jobs(m).flatMap((job) => cipAnswersOf(job).flatMap((a) => ("label" in a ? [a.label] : [])));

describe("a centre beside a ferrocenyl", () => {
  it("has the letter of the carboxyl's in its place, its iron bound by ten lines or at the rings' middles, and its mirror image the other", () => {
    const [known] = letters(drawn("carboxyl"));
    expect(known).toMatch(/^[RS]$/);
    for (const by of ["lines", "middle"] as const) {
      expect(letters(drawn(by)), by).toEqual([known]);
      const { m, centre } = drawn(by);
      expect(letters({ m: { ...m, atoms: m.atoms.map((a) => ({ ...a, x: -a.x })) } }), by).toEqual([known === "R" ? "S" : "R"]);
      expect(jobs(m).flatMap((j) => j.centres.map((c) => c.id)).includes(centre)).toBe(true);
    }
  });

  it("asks nothing new of the ring's own atoms, and leaves a double bond bound at its middle as it is", () => {
    const { m } = drawn("middle");
    const bound = new Set(m.bonds.flatMap((b) => b.endpoints ?? []));
    expect(jobs(m).flatMap((j) => j.centres.filter((c) => bound.has(c.id)))).toEqual([]);
    // (ethene keeps its double bond; but-2-ene its two hydrogens, beside a ring too: by plain lines it would be an alkyne's complex)
    const alkene = (methyls: boolean, ring: boolean) => {
      const h = new Hand();
      const rh = h.at("Rh", 0, 0);
      const [a, b] = [h.at("C", 0, 2), h.at("C", 1.4, 2)];
      h.bond(a, b, 2).on(rh, [a, b], true);
      if (methyls) h.bond(a, h.at("C", -0.7, 3.2)).bond(b, h.at("C", 2.1, 3.2));
      if (ring) h.on(rh, h.ring(rh, CP, -2), true);
      return jobs(h.model)[0].input;
    };
    expect(alkene(false, false).bonds[0].order).toBe(2);
    for (const ring of [false, true]) expect(alkene(true, ring).atoms.slice(1, 3).map((x) => x.hs)).toEqual([1, 1]);
  });
});
