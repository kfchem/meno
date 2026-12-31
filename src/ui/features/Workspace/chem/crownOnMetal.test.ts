import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { MENO } from "../../../../lib/chem/style";
import { identityText } from "../../../../lib/chem/identity";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";
import { smilesDrawing } from "./fromSmiles";
import { identityOfDrawn, structureInputOf } from "./identityOf";
import { liesOnItself } from "./namedWhereCrossed";

// A ring of nine whose three donors cap a metal (./crownOnMetal), seen from the side: the three lines through the metal, the ring's bonds one long, one crossing with a gap.

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const CO = "[C-]#[O+]";
const COMPLEXES: [string, string, number][] = [
  ["the N of 1,4,7-triazacyclononane, three CO", `[Mo]12(<-${CO})(<-${CO})(<-${CO})<-[NH]3CC[NH]->1CC[NH]->2CC3`, 1],
  ["the S of 1,4,7-trithiacyclononane, three CO", `[Mn+]12(<-${CO})(<-${CO})(<-${CO})<-S3CCS->1CCS->2CC3`, 1],
  ["a methyl on each N, three chlorides", "Cl[Ru]12(Cl)(Cl)<-N3(C)CCN->1(C)CCN->2(C)CC3", 1],
  ["an oxalate and a chloride below", "Cl[Co]123(OC(=O)C(=O)O1)<-[NH]4CC[NH]->2CC[NH]->3CC4", 1],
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
    places: m.atoms.map((a) => ({ el: a.el, x: (a.x - metal.x) / NOMINAL_BOND_LENGTH, y: (a.y - metal.y) / NOMINAL_BOND_LENGTH })),
    metal: metal.id,
  };
}

/** How far, in bonds, an atom of the one drawing is at the most from the nearest of its element in the other, both about their metal. */
function apart(p: Model, q: Model): number {
  const [a, b] = [seen(p).places, seen(q).places];
  const most = (of: typeof a, to: typeof a) => Math.max(...of.map((u) => Math.min(...to.filter((v) => v.el === u.el).map((v) => Math.hypot(u.x - v.x, u.y - v.y)))));
  return a.length === b.length ? Math.max(most(a, b), most(b, a)) : Infinity;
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

  it("one compound, one drawing, whichever atom its text begins with", async () => {
    const [p, q, r] = await Promise.all(
      [
        `Cl[Re]12(<-${CO})(<-[N+]#[O+])<-[NH]3CC[NH]->1CC[NH]->2CC3`,
        `[O+]#[N+]->[Re]12(<-${CO})(Cl)<-[NH]3CC[NH]->1CC[NH]->2CC3`,
        `[O+]#[C-]->[Re]12(Cl)(<-[N+]#[O+])<-[NH]3CC[NH]->1CC[NH]->2CC3`,
      ].map((t) => smilesDrawing(t, MENO)),
    );
    expect(apart(q, p)).toBeLessThan(0.01);
    expect(apart(r, p)).toBeLessThan(0.01);
    // (a methyl on one donor alone: that donor stands where it does, first in the text or second)
    const [one, two] = await Promise.all(["Cl[Re]12(Cl)(Cl)<-N3(C)CC[NH]->1CC[NH]->2CC3", "Cl[Re]12(Cl)(Cl)<-[NH]3CCN->1(C)CC[NH]->2CC3"].map((t) => smilesDrawing(t, MENO)));
    expect(apart(two, one)).toBeLessThan(0.01);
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

const STATED = (mark: string) => `Cl[Re${mark}]12(<-${CO})(<-[N+]#[O+])<-[NH]3CC[NH]->1CC[NH]->2CC3`;

/** `models` put down on one page, each apart from the next, and the whole page cleaned up by its command: what it says, or null, and each as it then is. */
async function pageCleaned(models: readonly Model[]): Promise<{ said: string | null; now: Model[] }> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const of = models.map((m, i) => {
    const had = new Set(store.getState().model.atoms.map((a) => a.id));
    store.getState().pasteModel({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x + (i % 2) * 30, y: a.y + Math.floor(i / 2) * 30 })) });
    return new Set(store.getState().model.atoms.filter((a) => !had.has(a.id)).map((a) => a.id));
  });
  const said = await cleanUp(store, null).then(() => null, (e: Error) => e.message);
  const { atoms, bonds } = store.getState().model;
  return { said, now: of.map((ids) => ({ ...models[0], atoms: atoms.filter((a) => ids.has(a.id)), bonds: bonds.filter((b) => ids.has(b.a)) })) };
}

describe("a page with a capped metal, cleaned up by its command", () => {
  const each: [string, string][] = [...COMPLEXES.map(([name, smiles]): [string, string] => [name, smiles]), ["an arrangement stated", STATED("@OH1")], ["the other one stated", STATED("@OH2")]];

  it.each(each)("%s, alone: as it was put down, and nothing refused", async (_name, smiles) => {
    const m = await smilesDrawing(smiles, MENO);
    const { said, now } = await pageCleaned([m]);
    expect(said).toBeNull();
    expect(apart(now[0], m)).toBeLessThan(0.01);
    expect(seen(now[0]).gaps.length).toBe(seen(m).gaps.length);
    expect(identityOfDrawn(now[0]).text).toBe(identityOfDrawn(m).text);
  });

  it("all of them on one page", async () => {
    const models = await Promise.all(each.map(([, smiles]) => smilesDrawing(smiles, MENO)));
    const { said, now } = await pageCleaned(models);
    expect(said).toBeNull();
    now.forEach((m, i) => expect(apart(m, models[i])).toBeLessThan(0.01));
  });

  it.each(each)("%s, moved by hand - turned a little, one of the metal's ligands dragged: as it was put down", async (_name, smiles) => {
    const m = await smilesDrawing(smiles, MENO);
    const metal = m.atoms.find((a) => METALS.includes(a.el))!;
    const [c, s] = [Math.cos(0.15), Math.sin(0.15)];
    const lowest = m.atoms.reduce((p, q) => (q.y < p.y ? q : p)).id;
    const dragged: Model = { ...m, atoms: m.atoms.map((a) => ({ ...a, x: metal.x + (a.x - metal.x) * c - (a.y - metal.y) * s + (a.id === lowest ? 0.4 : 0), y: metal.y + (a.x - metal.x) * s + (a.y - metal.y) * c })) };
    const { said, now } = await pageCleaned([dragged]);
    expect(said).toBeNull();
    expect(apart(now[0], m)).toBeLessThan(0.01);
  });

  it("which ligand is across from which donor stays as the chemist drew it", async () => {
    // (a methyl on one of the three N, three ligands that all differ, their arrangement not stated)
    const m = await smilesDrawing(`Cl[Re]12(<-${CO})(<-[N+]#[O+])<-N3(C)CC[NH]->1CC[NH]->2CC3`, MENO);
    const metal = m.atoms.find((a) => a.el === "Re")!;
    const nearOf = (d: Model, i: number) => d.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
    const el = (d: Model, i: number) => d.atoms.find((a) => a.id === i)!;
    /** The element across from the N with three neighbours besides the metal, and its atom. */
    const acrossMethyl = (d: Model) => {
      const c = d.atoms.find((a) => a.el === "Re")!;
      const n = nearOf(d, c.id).find((i) => el(d, i).el === "N" && nearOf(d, i).length === 4)!;
      const cos = (i: number) => {
        const [p, q] = [el(d, i), el(d, n)].map((a) => [a.x - c.x, a.y - c.y]);
        return (p[0] * q[0] + p[1] * q[1]) / Math.hypot(...p) / Math.hypot(...q);
      };
      return nearOf(d, c.id).reduce((p, q) => (cos(q) < cos(p) ? q : p));
    };
    const was = acrossMethyl(m);
    const others = nearOf(m, metal.id).filter((i) => i !== was && !nearOf(m, i).some((v) => el(m, v).el === "C" && nearOf(m, v).length === 2));
    expect(others.length).toBe(2);
    for (const other of others) {
      // (the two change places, each with what it carries, turned about the metal)
      const deg = (i: number) => Math.atan2(el(m, i).y - metal.y, el(m, i).x - metal.x);
      const unit = (i: number) => new Set([i, ...nearOf(m, i).filter((v) => v !== metal.id)]);
      const turns = [[unit(was), deg(other) - deg(was)], [unit(other), deg(was) - deg(other)]] as const;
      const swapped: Model = {
        ...m,
        atoms: m.atoms.map((a) => {
          const t = turns.find(([of]) => of.has(a.id))?.[1] ?? 0;
          const [x, y] = [a.x - metal.x, a.y - metal.y];
          return { ...a, x: metal.x + x * Math.cos(t) - y * Math.sin(t), y: metal.y + x * Math.sin(t) + y * Math.cos(t) };
        }),
      };
      const { said, now } = await pageCleaned([swapped]);
      expect(said).toBeNull();
      expect(el(now[0], acrossMethyl(now[0])).el).toBe(el(m, other).el);
      expect(seen(now[0]).ring).toEqual([30, 90, 150]);
    }
  });
});

describe("a ring that caps a metal another ligand holds by two donors", () => {
  const BPY = "Cl[Ru+]123(<-n4ccccc4-c4ccccn->14)<-[NH]4CC[NH]->2CC[NH]->3CC4";
  const lines = [30, 90, 150, 210, 270, 330];

  it.each([
    ["a bipyridine", BPY],
    ["a phenanthroline", "[OH2]->[Ru+2]123(<-n4cccc5ccc6cccn->1c6c54)<-[NH]4CC[NH]->2CC[NH]->3CC4"],
    ["an acetylacetonate, a methyl on each N", "Cl[Ru+]123(OC(C)=CC(C)=O->1)<-N4(C)CCN->2(C)CCN->3(C)CC4"],
    ["a diphosphine with its phenyls", "Cl[Ru+]123(<-P(c4ccccc4)(c4ccccc4)CCP->1(c4ccccc4)c4ccccc4)<-[NH]4CC[NH]->2CC[NH]->3CC4"],
    ["a diphosphine of one carbon, a ring of four with the metal", "Cl[Ru+]123(<-P(c4ccccc4)(c4ccccc4)CP->1(c4ccccc4)c4ccccc4)<-[NH]4CC[NH]->2CC[NH]->3CC4"],
  ])("%s: its two donors side by side below, one across from the ring's middle donor, nothing on anything but the one bridge; and nothing refused", async (_name, smiles) => {
    const m = await smilesDrawing(smiles, MENO);
    const s = seen(m);
    expect(s.ways).toEqual(lines);
    expect(liesOnItself(m).length).toBe(1);
    expect(s.gaps.length).toBe(1);
    // (the one ligand of one donor beside the lowest line, so that the other two stand side by side)
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    const alone = m.bonds.flatMap((b) => (b.a === s.metal ? [b.b] : b.b === s.metal ? [b.a] : [])).map((d) => at.get(d)!).find((d) => ["Cl", "O"].includes(d.el) && !m.bonds.some((b) => (b.a === d.id || b.b === d.id) && b.a !== s.metal && b.b !== s.metal))!;
    const metal = at.get(s.metal)!;
    expect(Math.abs(alone.x - metal.x)).toBeGreaterThan(0.5 * NOMINAL_BOND_LENGTH);
    expect(alone.y).toBeLessThan(metal.y);
    // (a phenyl by its name read as the group it is, here and below)
    expect(identityText(structureInputOf(m).input)).toBe(identityText(smilesUnplaced(smiles).input));
    const { said, now } = await pageCleaned([m]);
    expect(said).toBeNull();
    expect(seen(now[0]).ways).toEqual(lines);
    const [was, is] = [m, now[0]].map((d) => identityText(structureInputOf(d).input));
    expect(is).toBe(was);
  });

  it("one drawing, whichever atom the text begins with", async () => {
    const [p, q] = await Promise.all([BPY, "[NH]1->2CC[NH]->3CC[NH]->4CC1.n1->5ccccc1-c1ccccn->61.[Ru+]23456Cl"].map((t) => smilesDrawing(t, MENO)));
    expect(apart(q, p)).toBeLessThan(0.01);
  });
});
