// The finished drawings of the dictionary's complexes and of its other compounds of twenty atoms or more, made ahead (./complexesKept): all there, as Quick Add would make them now, and
// put down with nothing laid out.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { compoundDrawn } from "../../../../../scripts/complexes/draw";
import { complexesToKeep } from "../../../../../scripts/complexes/names";
import { labelRead } from "../../../../lib/chem/abbreviationPlace";
import { structureFormula } from "../../../../lib/chem/ligands";
import { MENO, STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { namedArriving } from "./namedArriving";
import { asKeyLays, complexPlaced } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { complexesKept, complexKey, lettersTakeMore, packed, unpacked, type KeptComplex } from "./complexesKept";
import { labelsDrawnOut } from "./identityOf";
import * as layOut from "./layOut";
import { liesOnItself } from "./namedWhereCrossed";
import { measured } from "../../../../testing/timeouts";

/** What to do where one is not as it would be drawn now. */
const RUN = "drawn otherwise now: run `npm run complexes` (about four minutes; ONLY=<part of a name> before it draws those alone), and look at what changed";

const laying = vi.spyOn(layOut, "layOut");
beforeEach(() => void laying.mockClear());
const large: DrawingStyle = { ...MENO, fontSize: { value: 14, unit: "pt" } };
/** The one kept that `name` reads as, and as it would be drawn now. */
async function bothOf(name: string): Promise<[KeptComplex, KeptComplex]> {
  const s = labelRead(name, [])!;
  const k = (await complexesKept()).get(complexKey(s))!;
  return [k, await compoundDrawn({ name: k.name, s })];
}
const written = (m: Model): string[] => m.atoms.map((a) => a.el).filter((el) => /^(PPh3|PCy3|Cy|Ph|OMs)$/.test(el));

describe("the complexes kept", () => {
  it("are every one of those to keep, each found by what its name reads as, and of its formula", async () => {
    const kept = await complexesKept();
    const all = complexesToKeep();
    const drawnOut = (k: KeptComplex) => partFormula(labelsDrawnOut(unpacked(k)));
    const wrong = all.flatMap(({ name, s }) => {
      const k = kept.get(complexKey(s));
      return !k ? [`${name}: none`] : drawnOut(k) !== structureFormula(s) ? [`${name}: ${drawnOut(k)}, not ${structureFormula(s)}`] : [];
    });
    expect(wrong, RUN).toEqual([]);
    expect(kept.size, RUN).toBe(new Set(all.map(({ s }) => complexKey(s))).size);
  }, measured(510));

  // (one laid out as the dictionary's own drawing is; one no name makes better; three with names, each of its own kind)
  it.each(["Grubbs III", "Crabtree's catalyst", "PPh3 Pd G3", "TFP Pd G2", "SPhos Pd G2", "GPhos Pd G4", "P(OPh)3 Pd G3", "icosane"])("%s is as it would be drawn now", async (name) => {
    const [k, now] = await bothOf(name);
    expect(k, RUN).toEqual(now);
  }, 60000);

  it("lie on themselves nowhere, but these, which no name mends", async () => {
    const lying = [...(await complexesKept()).values()].flatMap((k) => (liesOnItself(unpacked(k)).length ? [k.name] : []));
    const complexes = ["Crabtree's catalyst", "Krische's catalyst", "(R)-Krische's catalyst", "(S)-Krische's catalyst", "[Ir(cod)Cl]2"];
    // (a cage's bonds seen one behind another, and two phosphines whose alkyls and isopropyls have no room beside each other)
    const others = ["Selectfluor", "(S)-CBS", "(R)-CBS", "tBuBrettPhos", "AdBrettPhos"];
    // (the H of a ring fusion, 8 and 9, stands inside the ring beside it, as in every drawing of a steroid)
    const steroids = ["cholesterol", "testosterone", "estradiol"];
    expect(lying.sort()).toEqual([...complexes, ...others, ...steroids].sort());
  }, measured(260));
});

it("the complexes kept have an unpaired electron on no atom, but the one compound that is a radical", async () => {
  const marked = [...(await complexesKept()).values()].filter((k) => unpacked(k).atoms.some((a) => a.radical)).map((k) => k.name);
  expect(marked, RUN).toEqual(["DPPH"]);
});

describe("a complex put down by its name", () => {
  it("comes with nothing laid out, its groups by name where they would lie on something", async () => {
    const names = [["BrettPhos Pd G3", ["Cy", "Cy"]], ["XPhos Pd G3", []], ["GPhos Pd G4", ["Cy", "Cy", "OMs"]], ["Pd(PPh3)4", []], ["Krische's catalyst", ["Ph", "Ph", "Ph", "Ph"]]] as const;
    for (const [name, want] of names) expect([name, written(await namedArriving(name, MENO)).sort()]).toEqual([name, [...want]]);
    expect(laying).not.toHaveBeenCalled();
  });

  it("is found by every name it has", async () => {
    const [one, other] = [await namedArriving("Wilkinson's catalyst", MENO), await namedArriving("RhCl(PPh3)3", MENO)];
    expect(one).toEqual(other);
    expect(await namedArriving("XPhos-Pd-G3", MENO)).toEqual(await namedArriving("XPhos Pd G3", MENO));
    expect(laying).not.toHaveBeenCalled();
  });

  it("not kept, is laid out off the page's thread, as the key lays it out, a complex or any other compound", async () => {
    for (const name of ["PdBr2(PPh3)2", "PdCl2", "DMF", "TFAA"]) {
      laying.mockClear();
      const put = await namedArriving(name, MENO);
      expect(laying, name).toHaveBeenCalled();
      expect(put, name).toEqual(await asKeyLays(await complexPlaced(namedDrawn(name), MENO), MENO));
    }
  });

  it("with no metal and of twenty atoms or more, comes with nothing laid out too, as the key lays it out: BINAP, RuPhos, DMP", async () => {
    for (const name of ["BINAP", "(R)-BINAP", "RuPhos", "DMP", "P4-tBu", "Martin sulfurane"]) await namedArriving(name, MENO);
    expect(laying).not.toHaveBeenCalled();
    for (const name of ["(R)-BINAP", "RuPhos", "DMP"]) {
      const [k, now] = await bothOf(name);
      expect(k, `${name} ${RUN}`).toEqual(now);
    }
  }, 60000);

  // (its layout tries its eight phenyls against each other for many seconds; each phosphine's two P side by side, the two chlorides across the Ru)
  it.each([
    ["RuCl2(dppe)2", "C52H48Cl2P4Ru", 0],
    ["trans-RuCl2(dppe)2", "C52H48Cl2P4Ru", 0],
    ["RuCl2(dppp)2", "C54H52Cl2P4Ru", 8],
  ])("whose layout takes long, comes with nothing laid out: %s", async (name, formula, phenyls) => {
    const m = await namedArriving(name, MENO);
    expect(laying).not.toHaveBeenCalled();
    expect([partFormula(labelsDrawnOut(m)), written(m).length]).toEqual([formula, phenyls]);
    const ru = m.atoms.find((a) => a.el === "Ru")!;
    const [p, q] = m.atoms.filter((a) => a.el === "Cl").map((a) => Math.atan2(a.y - ru.y, a.x - ru.x));
    expect(Math.cos(p - q)).toBeCloseTo(-1, 3);
    const near = (el: string) => m.bonds.flatMap((b) => [[b.a, b.b], [b.b, b.a]]).filter(([p, q]) => m.atoms.find((a) => a.id === p)!.el === "Ru" && m.atoms.find((a) => a.id === q)!.el === el).length;
    expect([near("P"), near("Cl")]).toEqual([4, 2]);
  });

  it("written by its formula, is as the key lays it out now: PdCl2(PPh3)2", async () => {
    const [k, now] = await bothOf("PdCl2(PPh3)2");
    // (its bonds' looks among them: no near edge on a phenyl laid flat)
    expect(k, RUN).toEqual(now);
    expect(unpacked(k).bonds.filter((b) => b.display)).toEqual([]);
    // (and in a style whose letters take more room, where that puts its two PPh3 above and below its Pd as well)
    const [here, there] = [await namedArriving("PdCl2(PPh3)2", large), await asKeyLays(await complexPlaced(namedDrawn("PdCl2(PPh3)2"), large), large)];
    const upright = (m: Model) => {
      const [p, q] = m.atoms.filter((a) => a.el === "P");
      return Math.abs(p.y - q.y) > Math.abs(p.x - q.x);
    };
    expect([upright(unpacked(k)), upright(here), upright(there)]).toEqual([true, true, true]);
  }, 60000);

  it("lies on itself nowhere as the key lays it out, and keeps the names it came with: Pd(OAc)2(PPh3)2, Pd(dppf)2", async () => {
    const placed = await complexPlaced(namedDrawn("Pd(OAc)2(PPh3)2"), MENO);
    expect(liesOnItself(await asKeyLays(placed, MENO))).toEqual([]);
    const dppf = await complexPlaced(namedDrawn("Pd(dppf)2"), MENO);
    const names = (m: Model) => m.atoms.map((a) => a.el).filter((el) => el === "Ph").length;
    expect([names(dppf), names(await asKeyLays(dppf, MENO))]).toEqual([8, 8]);
    // (laid out with them again, in the room larger letters take)
    const [here, there] = [await namedArriving("Pd(dppf)2", MENO), await namedArriving("Pd(dppf)2", large)];
    expect(names(there)).toBe(8);
    expect(there.atoms.some((a, i) => Math.hypot(a.x - here.atoms[i].x, a.y - here.atoms[i].y) > 0.1)).toBe(true);
  }, measured(6800));

  it("is as it was made in each of Meno's styles, and laid out once more where a style's letters take more room", async () => {
    const made = await namedArriving("PPh3 Pd G3", MENO);
    for (const p of STYLE_PRESETS) expect([p.id, lettersTakeMore(p.style), await namedArriving("PPh3 Pd G3", p.style)]).toEqual([p.id, false, made]);
    expect(laying).not.toHaveBeenCalled();
    // (a longer bond gives the letters more room, a shorter one less)
    expect([lettersTakeMore({ ...MENO, bondLengthPt: 20 }), lettersTakeMore({ ...MENO, bondLengthPt: 10 }), lettersTakeMore(large)]).toEqual([false, true, true]);
    const roomier = await namedArriving("BrettPhos Pd G2", large);
    expect(laying).toHaveBeenCalled();
    /** How far two drawings of the same atoms are from each other's shape. */
    const apart = (p: Model, q: Model) => {
      const between = (m: Model) => m.atoms.flatMap((a) => m.atoms.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
      const [d, e] = [between(p), between(q)];
      return Math.max(...d.map((v, i) => Math.abs(v - e[i])));
    };
    expect(written(roomier)).toEqual(["Cy", "Cy"]);
    expect(apart(roomier, await namedArriving("BrettPhos Pd G2", MENO))).toBeGreaterThan(0.1);
  }, 60000);
});

it("a drawing is kept whole: its ids, charges, orders, wedges, depths and marks", () => {
  const m = {
    atoms: [
      { id: 1, x: 0.12345, y: -2, r: 0.9, el: "Pd", unsure: { said: ["x"], as: "y" } },
      { id: 4, x: 1, y: 0, r: 0.9, el: "C", z: 0.57 },
      { id: 5, x: 2, y: 0, r: 0.9, el: "N", charge: 1 },
    ],
    bonds: [
      { id: 9, a: 1, b: 4, order: 1, stereo: "none" },
      { id: 10, a: 4, b: 5, order: 2, stereo: "none" },
      { id: 12, a: 1, b: 5, order: 1, stereo: "up", narrow: 1, coordination: true },
    ],
  } as unknown as Model;
  expect(unpacked(packed(m))).toEqual({ ...m, atoms: [{ ...m.atoms[0], x: 0.1235 }, ...m.atoms.slice(1)] });
});
