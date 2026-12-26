import { describe, expect, it } from "vitest";
import { identityText } from "../../../../lib/chem/identity";
import { arrangementsIn, comparedTo } from "../../../../lib/chem/perception/polyhedral";
import { usualForm } from "../../../../lib/chem/perception/shapeDrawn";
import { MENO } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { laidOut } from "./cleanUp";
import { drawingOf } from "./drawing";
import { drawnWritten } from "./drawnSmiles";
import { smilesBlock, smilesDrawing } from "./fromSmiles";
import { drawingFrom3d } from "../../../../lib/chem/drawingFrom3d";
import { formulaOf } from "./make3d";
import { identityOfDrawn } from "./identityOf";
import { spokesAt } from "./shapesOfDrawing";

// A SMILES that states how five or six donors stand, put down, read back from its drawing, and cleaned up: one structure all the way.

const en = (n: number, m: number) => `[NH2]${n}CC[NH2]${m}`;
const gly = (n: number, m: number) => `[NH2]${n}CC(=O)O${m}`;
const tris = (mark: number, l: typeof en, charge = "") => `[Co@OH${mark}${charge}]123456.${l(1, 2)}.${l(3, 4)}.${l(5, 6)}`;
const cisEn = (mark: number) => `[Co@OH${mark}+]1234(Cl)Cl.${en(1, 2)}.${en(3, 4)}`;
const SIX = "F[Co@OH*](Cl)(Br)(I)([NH3])[OH2]";
const FIVE = "S[As@TB*](F)(Cl)(Br)N";

const typed = (s: string) => identityText(smilesUnplaced(s).input);
const text = (m: Model) => identityOfDrawn(m).text;
const cleaned = (m: Model) => laidOut(m, MENO);
/** The bonds at the drawing's one atom of five or six, by angle: each one's angle, to the nearest degree, and kind. */
function round(m: Model): string[] {
  const drawing = drawingOf(m);
  const at = m.atoms.findIndex((_, i) => [5, 6].includes(drawing.bonds.filter((b) => b.a === i || b.b === i).length));
  return spokesAt(drawing, at).map(({ spoke }) => `${Math.round(spoke.angle + 360) % 360} ${spoke.kind}`).sort();
}
const formOf = (shape: "OC-6" | "TBPY-5" | "SPY-5") => usualForm(shape).map((s) => `${s.angle} ${s.kind}`).sort();
/** The lengths of the ligands' own bonds, but those to an end atom, which its label may lengthen. */
/** That form, and a bipyramid's from below: solid for hashed. */
const formsOf = (shape: "OC-6" | "TBPY-5") => [formOf(shape), ...(shape === "TBPY-5" ? [formOf(shape).map((s) => (s.endsWith("up") ? s.replace("up", "down") : s.replace("down", "up"))).sort()] : [])];
const bondsOf = (m: Model) => {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const degree = (id: number) => m.bonds.filter((b) => b.a === id || b.b === id).length;
  return m.bonds.filter((b) => [b.a, b.b].every((i) => degree(i) > 1 && degree(i) < 5)).map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y));
};

describe("a centre of five or six put down from a SMILES that states its arrangement", () => {
  it.each([
    ["[Co(en)3]3+, one hand", tris(1, en, "+3"), "OC-6"],
    ["[Co(en)3]3+, the other", tris(2, en, "+3"), "OC-6"],
    ["Co(gly)3, one hand", tris(1, gly), "OC-6"],
    ["Co(gly)3, the other", tris(2, gly), "OC-6"],
    ["cis-[Co(en)2Cl2]+, one hand", cisEn(1), "OC-6"],
    ["cis-[Co(en)2Cl2]+, the other", cisEn(2), "OC-6"],
    ["Fe(CO)4(PMe3), P on the axis", "CP(C)(C)[Fe@TB1](C#O)(C#O)(C#O)C#O", "TBPY-5"],
    ["Fe(CO)4(PMe3), P round the middle", "O#C[Fe@TB1](P(C)(C)C)(C#O)(C#O)C#O", "TBPY-5"],
    ["PF3Cl2, Cl on the axis", "Cl[P@TB1](F)(F)(F)Cl", "TBPY-5"],
    ["a phosphorane of two catechols", "c1ccccc1[P@TB9]23(Oc4ccccc4O2)Oc4ccccc4O3", "TBPY-5"],
  ] as const)("%s: in the usual form, read back the same, nothing left to say, and the same cleaned up", async (_name, smiles, shape) => {
    const put = await smilesDrawing(smiles, MENO);
    expect(text(put)).toBe(typed(smiles));
    expect(formsOf(shape)).toContainEqual(round(put));
    expect(put.unshown).toBeUndefined();
    const lengths = bondsOf(put);
    if (lengths.length) expect(Math.max(...lengths) / Math.min(...lengths)).toBeLessThan(1.01);
    const once = await cleaned(put);
    expect(text(once)).toBe(typed(smiles));
    expect(round(once)).toEqual(round(put));
    expect(round(await cleaned(once))).toEqual(round(once));
  });

  it("a chelate stands on two bonds next to each other, whichever the hand, and the largest ligand beside the axis in the page", async () => {
    const angleOf = (m: Model, id: number) => {
      const c = m.atoms.find((a) => ["P", "Fe"].includes(a.el) && m.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 5)!;
      const d = m.atoms.find((a) => a.id === id)!;
      return (Math.round((Math.atan2(d.y - c.y, d.x - c.x) * 180) / Math.PI) + 360) % 360;
    };
    for (const mark of [9, 11]) {
      const m = await smilesDrawing(`c1ccccc1[P@TB${mark}]23(Oc4ccccc4O2)Oc4ccccc4O3`, MENO);
      expect(angleOf(m, m.atoms[5].id)).toBe(0);
      expect(text(m)).toBe(typed(`c1ccccc1[P@TB${mark}]23(Oc4ccccc4O2)Oc4ccccc4O3`));
    }
    const m = await smilesDrawing("O#C[Fe@TB1](P(C)(C)C)(C#O)(C#O)C#O", MENO);
    expect(angleOf(m, m.atoms.find((a) => a.el === "P")!.id)).toBe(0);
  });

  it("keeps a stereocentre of a chelate as it is, in either hand of its phosphorane", async () => {
    let drawn = 0;
    for (const centre of ["@", "@@"])
      for (let mark = 1; mark <= 20; mark++) {
        const s = `C[P@TB${mark}]2(F)(Cl)O[C${centre}H](C)C(=O)O2`;
        const put = await smilesDrawing(s, MENO);
        // (two of the twenty have the chelate's ends on the axis: drawn plain, and said)
        if (put.unshown) continue;
        drawn++;
        expect(text(put), s).toBe(typed(s));
        // (and what the chelate carries stands clear of its ring: turned over with it, never into it)
        const o = put.atoms.filter((a) => a.el === "O");
        const [methyl] = put.atoms.filter((a) => a.el === "C" && put.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1 && !put.bonds.some((b) => [b.a, b.b].includes(a.id) && [b.a, b.b].includes(put.atoms.find((x) => x.el === "P")!.id)));
        const p = put.atoms.find((a) => a.el === "P")!;
        expect(Math.hypot(methyl.x - p.x, methyl.y - p.y), s).toBeGreaterThan(Math.max(...o.slice(0, 1).map((a) => Math.hypot(a.x - p.x, a.y - p.y))) * 2);
      }
    expect(drawn).toBe(36);
  });

  it("two ends of one chelate on a bipyramid's axis are not drawn so: plain bonds, and said", async () => {
    const put = await smilesDrawing("Cl[P@TB9]2(Cl)(Cl)Oc4ccccc4O2", MENO);
    expect(put.bonds.some((b) => b.stereo === "up" || b.stereo === "down")).toBe(false);
    expect(put.unshown).toHaveLength(1);
  });

  it("every one of the 30 octahedra of six unlike donors and the 20 bipyramids of five is drawn as itself", async () => {
    for (const [smiles, n] of [[SIX, 30], [FIVE, 20]] as const) {
      const drawn = new Set<string>();
      for (let k = 1; k <= n; k++) {
        const s = smiles.replace("*", String(k));
        const got = text(await smilesDrawing(s, MENO));
        expect(got, s).toBe(typed(s));
        drawn.add(got);
      }
      expect(drawn.size).toBe(n);
    }
  }, 60_000);

  it("cis and trans of MA4B2, fac and mer of MA3B3, trans-[Co(en)2Cl2]+ and Fe(CO)5 have no hand, and are drawn in plain lines", async () => {
    for (const s of ["Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl", "Cl[Co@OH1+](Cl)([NH3])([NH3])([NH3])[NH3]", "Cl[Co@OH1](Cl)([NH3])(Cl)([NH3])[NH3]", "Cl[Co@OH1](Cl)(Cl)([NH3])([NH3])[NH3]", `Cl[Co@OH1+]1234Cl.${en(1, 2)}.${en(3, 4)}`, "O=C=[Fe@TB1](=C=O)(=C=O)(=C=O)=C=O"]) {
      const put = await smilesDrawing(s, MENO);
      expect(text(put), s).toBe(typed(s));
      expect(put.bonds.some((b) => b.stereo === "up" || b.stereo === "down"), s).toBe(false);
    }
  });
});

describe("Clean-up of a centre of five or six drawn with wedges", () => {
  /** [Co(en)3]3+ put down, its wedges made plain. */
  const plain = async () => {
    const put = await smilesDrawing(tris(1, en, "+3"), MENO);
    return { ...put, bonds: put.bonds.map(({ stereo: _s, narrow: _n, ...b }) => b) } as Model;
  };

  it("gives no hand to a [Co(en)3]3+ drawn in plain lines", async () => {
    const m = await plain();
    const after = await cleaned(m);
    expect(after.bonds.some((b) => b.stereo === "up" || b.stereo === "down")).toBe(false);
    expect(text(after)).toBe(text(m));
  });

  it("keeps the hand of a [Co(en)3]3+ drawn down its threefold axis, and that form", async () => {
    const put = await smilesDrawing(tris(1, en, "+3"), MENO);
    const metal = put.atoms.find((a) => a.el === "Co")!;
    const at = new Map(put.atoms.map((a) => [a.id, a]));
    const alternate = (odd: number) =>
      ({
        ...put,
        bonds: put.bonds.map((b) => {
          if (b.a !== metal.id && b.b !== metal.id) return b;
          const d = at.get(b.a === metal.id ? b.b : b.a)!;
          const place = Math.round(((Math.atan2(d.y - metal.y, d.x - metal.x) * 180) / Math.PI + 330) / 60);
          return { ...b, stereo: (place + odd) % 2 ? "up" : "down", narrow: metal.id };
        }),
      }) as Model;
    const [one, other] = [alternate(0), alternate(1)];
    expect(new Set([text(one), text(other)])).toEqual(new Set([typed(tris(1, en, "+3")), typed(tris(2, en, "+3"))]));
    for (const m of [one, other]) {
      const after = await cleaned(m);
      expect(text(after)).toBe(text(m));
      expect(round(after).filter((s) => s.endsWith("plain"))).toEqual([]);
    }
  });

  it("lays every arrangement of a square pyramid out as itself, its apex upright", async () => {
    const els = ["F", "Cl", "Br", "I", "O"];
    const all = arrangementsIn({ metal: 0, shape: "SPY-5", sites: [1, 2, 3, 4, 5] });
    const texts = new Set<string>();
    for (const x of all) {
      // (drawn askew: turned by 40 degrees, one bond long)
      const spokes = usualForm("SPY-5");
      const m = {
        atoms: [{ id: 0, el: "V", x: 0, y: 0, r: 0.9 }, ...els.map((el, k) => {
          const c = x.sites.indexOf(k + 1);
          const [t, r] = [((spokes[c].angle + 40) * Math.PI) / 180, k ? 1.4 : 2];
          return { id: k + 1, el, r: 0.9, x: r * Math.cos(t), y: r * Math.sin(t) };
        })],
        bonds: els.map((_, k) => {
          const { kind } = spokes[x.sites.indexOf(k + 1)];
          return { id: 10 + k, a: 0, b: k + 1, order: 1 as const, ...(kind === "plain" ? {} : { stereo: kind, narrow: 0 }) };
        }),
      } as unknown as Model;
      const after = await cleaned(m);
      expect(text(after)).toBe(text(m));
      expect(round(after)).toEqual(formOf("SPY-5"));
      texts.add(text(after));
    }
    expect(texts.size).toBe(30);
    expect(comparedTo(all[0], all[1])).not.toBe("same");
  }, 60_000);
});

describe("a SMILES written of a drawing that states such an arrangement", () => {
  it.each([["a hand", tris(1, en, "+3"), true], ["a bipyramid's axis", "Cl[P@TB1](F)(F)(F)Cl", true], ["nothing told", "O=C=[Fe@TB1](=C=O)(=C=O)(=C=O)=C=O", false]] as const)("says that it leaves out %s", async (_name, smiles, left) => {
    const written = drawnWritten(await smilesDrawing(smiles, MENO));
    expect(written.left).toBe(left);
    expect(written.unwritten.atoms).toHaveLength(left ? 1 : 0);
  });
});

describe("a SMILES a name's service gave alone", () => {
  it("is the drawing put down of it, as the MOL block that is worked with: the hand by its wedges", async () => {
    const [one, other] = await Promise.all([1, 2].map((n) => smilesBlock(tris(n, en, "+3"))));
    const wedges = (block: string | null) => block!.split("\n").filter((l) => / CFG=[13]\b/.test(l)).length;
    expect([wedges(one), wedges(other)]).toEqual([4, 4]);
    expect(one).not.toBe(other);
  });
});

describe("a molecule in 3D drawn as a formula", () => {
  it("shows which way the ligands of its metal turn, the two hands two drawings, and says nothing of it", async () => {
    const at = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]];
    // (six halides and pseudohalides of a metal, all unlike, along the axes at usual lengths)
    const els = ["F", "Cl", "Br", "I", "F", "Cl"];
    const far = [1.9, 2.3, 2.45, 2.7, 1.9, 2.3];
    const molecule = (z: 1 | -1) =>
      ({ atoms: [{ el: "Pt", x: 0, y: 0, z: 0 }, ...els.map((el, k) => ({ el, x: at[k][0] * far[k], y: at[k][1] * far[k], z: at[k][2] * far[k] * z }))], bonds: els.map((_, k) => ({ a1: 0, a2: k + 1, order: 1 })) }) as unknown as Parameters<typeof formulaOf>[1];
    const drawn = await Promise.all([molecule(1), molecule(-1)].map((m) => formulaOf(async () => null, m, 0, MENO)));
    for (const d of drawn) {
      expect(d.unsaid.filter((s) => s.includes("turn round"))).toEqual([]);
      expect(round(d.model)).toEqual(formOf("OC-6"));
    }
    expect(text(drawn[0].model)).not.toBe(text(drawn[1].model));
  });

  it("a tris(oxalate)'s hand is shown, so that the sentence saying it is not is not said", async () => {
    // (each oxalate in the plane of two axes, its O 2 from the metal: usual lengths)
    const chelates = (z: 1 | -1) => [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 0, z]], [[0, -1, 0], [0, 0, -z]]];
    const molecule = (z: 1 | -1) => {
      const atoms = [{ el: "Cr", x: 0, y: 0, z: 0 }];
      const bonds: { a1: number; a2: number; order: number }[] = [];
      for (const [u, v] of chelates(z)) {
        const n = atoms.length;
        for (const [el, a, b] of [["O", 2, 0], ["C", 2.45, 1.2], ["C", 1.2, 2.45], ["O", 0, 2], ["O", 3.6, 1.5], ["O", 1.5, 3.6]] as const) atoms.push({ el, x: a * u[0] + b * v[0], y: a * u[1] + b * v[1], z: a * u[2] + b * v[2] });
        for (const [p, q, order] of [[0, 1, 1], [1, 2, 1], [2, 3, 1], [1, 4, 2], [2, 5, 2]]) bonds.push({ a1: n + p, a2: n + q, order });
        bonds.push({ a1: 0, a2: n, order: 1 }, { a1: 0, a2: n + 3, order: 1 });
      }
      return { atoms, bonds } as unknown as Parameters<typeof formulaOf>[1];
    };
    const drawn = await Promise.all([molecule(1), molecule(-1)].map((m) => formulaOf(async () => null, m, 0, MENO)));
    for (const [i, d] of drawn.entries()) {
      // (what is read from the places alone, before it is drawn, does say it)
      const m = molecule(i ? -1 : 1);
      expect(drawingFrom3d(m.atoms, m.bonds, m.atoms.flatMap((a) => [a.x, a.y, a.z])).unsaid.hands).toHaveLength(1);
      expect(round(d.model)).toEqual(formOf("OC-6"));
      expect(d.unsaid.filter((s) => s.includes("turn round"))).toEqual([]);
    }
    expect(text(drawn[0].model)).not.toBe(text(drawn[1].model));
  });
});
