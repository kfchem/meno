import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { MENO } from "../../../../lib/chem/style";
import { identityText } from "../../../../lib/chem/identity";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { laidOut } from "./cleanUp";
import { smilesDrawing } from "./fromSmiles";
import { identityOfDrawn } from "./identityOf";
import { liesOnItself } from "./namedWhereCrossed";

// A ring of nine whose three donors cap a metal (./crownOnMetal), seen from the side: the three lines through the metal, the ring's bonds one long, one crossing with a gap.

const CO = "[C-]#[O+]";
const COMPLEXES: [string, string, number][] = [
  ["the N of 1,4,7-triazacyclononane, three CO", `[Mo]12(<-${CO})(<-${CO})(<-${CO})<-[NH]3CC[NH]->1CC[NH]->2CC3`, 1],
  ["the S of 1,4,7-trithiacyclononane, three CO", `[Mn+]12(<-${CO})(<-${CO})(<-${CO})<-S3CCS->1CCS->2CC3`, 1],
  ["a methyl on each N, three chlorides", "Cl[Ru]12(Cl)(Cl)<-N3(C)CCN->1(C)CCN->2(C)CC3", 1],
  ["two rings on one metal", "[Co+3]1234(<-[NH]5CC[NH]->1CC[NH]->2CC5)<-[NH]5CC[NH]->3CC[NH]->4CC5", 2],
];

const METALS = ["Mo", "Mn", "Ru", "Co", "Re"];

/** What is seen of `m`: the metal's bonds by the way they go, whose the donors are, the ring's bonds in bonds, the gaps, and where every atom is about the metal. */
function seen(m: Model) {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const metal = m.atoms.find((a) => METALS.includes(a.el))!;
  const round = (i: number) => m.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  const deg = (i: number) => (Math.round((Math.atan2(at.get(i)!.y - metal.y, at.get(i)!.x - metal.x) * 180) / Math.PI) + 360) % 360;
  const carbons = m.atoms.filter((a) => a.el === "C" && round(a.id).length === 2 && !round(a.id).includes(metal.id)).map((a) => a.id);
  const ringDonors = round(metal.id).filter((d) => round(d).some((v) => carbons.includes(v)));
  const inRing = new Set([...carbons, ...ringDonors]);
  const far = (p: number, q: number) => Math.hypot(at.get(p)!.x - at.get(q)!.x, at.get(p)!.y - at.get(q)!.y) / NOMINAL_BOND_LENGTH;
  return {
    ways: round(metal.id).map(deg).sort((p, q) => p - q),
    ring: ringDonors.map(deg).sort((p, q) => p - q),
    bonds: m.bonds.filter((b) => inRing.has(b.a) && inRing.has(b.b)).map((b) => far(b.a, b.b)),
    gaps: m.bonds.flatMap((b) => (b.behindLaid ?? []).map((front) => ({ back: b, front: m.bonds.find((o) => o.id === front)! }))),
    places: m.atoms.map((a) => `${a.el} ${((a.x - metal.x) / NOMINAL_BOND_LENGTH).toFixed(1)} ${((a.y - metal.y) / NOMINAL_BOND_LENGTH).toFixed(1)}`.replace(/-0\.0/g, "0.0")).sort(),
    metal: metal.id,
  };
}

describe("a ring of three donors that caps a metal", () => {
  it.each(COMPLEXES)("%s: on three neighbouring spokes, each bond of the ring one long, nothing on anything but the one bridge", async (_name, smiles, rings) => {
    const m = await smilesDrawing(smiles, MENO);
    const s = seen(m);
    expect(s.ways).toEqual([30, 90, 150, 210, 270, 330]);
    expect(s.ring).toEqual(rings === 1 ? [30, 90, 150] : [30, 90, 150, 210, 270, 330]);
    expect(s.bonds.length).toBe(9 * rings);
    for (const b of s.bonds) expect(b).toBeCloseTo(1, 2);
    expect(liesOnItself(m).length).toBe(rings);
    // (the bridge is broken where it passes behind the bond to the donor in the middle)
    expect(s.gaps.length).toBe(rings);
    for (const { back, front } of s.gaps) {
      expect([front.a, front.b]).toContain(s.metal);
      expect([back.a, back.b]).not.toContain(s.metal);
    }
    expect(identityOfDrawn(m).text).toBe(identityText(smilesUnplaced(smiles).input));
  });

  it.each(COMPLEXES)("%s: the key gives the drawing that was put down", async (_name, smiles) => {
    const m = await smilesDrawing(smiles, MENO);
    expect(seen(await laidOut(m, MENO, undefined, undefined, true)).places).toEqual(seen(m).places);
  });

  it("one compound, one drawing, whichever atom its text begins with", async () => {
    const [p, q, r] = await Promise.all(
      [
        `Cl[Re]12(<-${CO})(<-[N+]#[O+])<-[NH]3CC[NH]->1CC[NH]->2CC3`,
        `[O+]#[N+]->[Re]12(<-${CO})(Cl)<-[NH]3CC[NH]->1CC[NH]->2CC3`,
        `[O+]#[C-]->[Re]12(Cl)(<-[N+]#[O+])<-[NH]3CC[NH]->1CC[NH]->2CC3`,
      ].map((t) => smilesDrawing(t, MENO)),
    );
    expect(seen(q).places).toEqual(seen(p).places);
    expect(seen(r).places).toEqual(seen(p).places);
    // (a methyl on one donor alone: that donor stands where it does, first in the text or second)
    const [one, two] = await Promise.all(["Cl[Re]12(Cl)(Cl)<-N3(C)CC[NH]->1CC[NH]->2CC3", "Cl[Re]12(Cl)(Cl)<-[NH]3CCN->1(C)CC[NH]->2CC3"].map((t) => smilesDrawing(t, MENO)));
    expect(seen(two).places).toEqual(seen(one).places);
  });

  it.each(["@OH1", "@OH2"])("three other ligands that all differ, arranged %s: said by wedges, and the bridge on the side of the two donors it joins", async (mark) => {
    const smiles = `Cl[Re${mark}]12(<-${CO})(<-[N+]#[O+])<-[NH]3CC[NH]->1CC[NH]->2CC3`;
    const m = await smilesDrawing(smiles, MENO);
    const s = seen(m);
    expect(identityOfDrawn(m).text).toBe(identityText(smilesUnplaced(smiles).input));
    expect(m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length).toBe(4);
    const [{ back, front }] = s.gaps;
    const ofMetal = [back, front].find((b) => b.a === s.metal || b.b === s.metal)!;
    const bridge = ofMetal === back ? front : back;
    // (its two donors: each on the bond from the metal of one kind, solid before the page, hashed behind it)
    const joined = m.bonds.filter((b) => [b.a, b.b].includes(s.metal) && b !== ofMetal && m.bonds.some((o) => (o.a === bridge.a || o.b === bridge.a || o.a === bridge.b || o.b === bridge.b) && [o.a, o.b].some((v) => v !== s.metal && [b.a, b.b].includes(v))));
    expect(joined.map((b) => b.stereo)).toEqual(ofMetal === back ? ["up", "up"] : ["down", "down"]);
  });
});
