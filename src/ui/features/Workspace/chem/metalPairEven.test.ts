import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { structureFromSmiles } from "./fromSmiles";
import { liesOnItself } from "./namedWhereCrossed";

const style = STYLE_PRESETS[0].style;
const near = (p: number, q: number) => Math.abs(p - q) < 0.02;

/** What `text` is put down as: its two metals, left and right, and round each, from its middle and in bonds, where its four ligands stand. */
async function halves(text: string) {
  const m = await structureFromSmiles(text, style);
  const el = new Map(m.atoms.map((a) => [a.id, a]));
  const metals = m.atoms.filter((a) => ["Re", "Mo"].includes(a.el)).sort((p, q) => p.x - q.x);
  const long = metals[1].x - metals[0].x;
  const of = (k: number) =>
    m.bonds.flatMap((b) => (b.a === metals[k].id ? [el.get(b.b)!] : b.b === metals[k].id ? [el.get(b.a)!] : [])).filter((a) => a !== metals[1 - k])
      .map((a) => ({ el: a.el, x: ((k ? 1 : -1) * (a.x - metals[k].x)) / long, y: (a.y - metals[k].y) / long })).sort((p, q) => p.y - q.y || p.x - q.x);
  return { model: m, level: metals[1].y - metals[0].y, left: of(0), right: of(1) };
}

describe("two metals bound to each other, four ligands on each", () => {
  for (const [name, text] of [
    ["octachlorodirhenate", "Cl[Re-](Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl"],
    ["the same from the metal", "[Re-](Cl)(Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl"],
    ["beside its counter-ions", "[K+].Cl[Re-](Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl.[K+]"],
    ["octamethyldimolybdate", "C[Mo-2](C)(C)(C)$[Mo-2](C)(C)(C)C"],
    ["two bromides, one on each", "Cl[Re-](Cl)(Br)(Cl)$[Re-](Cl)(Cl)(Cl)Br"],
  ])
    it(`${name}: the halves are mirror images, each even about the level bond between the metals`, async () => {
      const { model, level, left, right } = await halves(text);
      expect(near(level, 0)).toBe(true);
      expect(left.length).toBe(4);
      left.forEach((a, i) => {
        expect(right[i].el).toBe(a.el);
        expect(near(a.x, right[i].x) && near(a.y, right[i].y)).toBe(true);
        expect(near(a.x, left[3 - i].x) && near(a.y, -left[3 - i].y)).toBe(true);
        // (away from the other metal, never leaning over the bond between them)
        expect(a.x).toBeGreaterThan(-0.02);
      });
      expect(liesOnItself(model)).toEqual([]);
    });

  it("leaves a pair whose halves differ", async () => {
    const { left, right } = await halves("Cl[Re](Cl)(Cl)(Cl)[Re](Br)(Br)(Br)Br");
    expect(left.every((a, i) => near(a.x, right[i].x) && near(a.y, right[i].y))).toBe(false);
  });
});
