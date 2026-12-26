// The finished drawings of the dictionary's complexes, made ahead (./complexesKept): all there, as Quick Add would make them now, and
// put down with nothing laid out.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { complexesToKeep } from "../../../../../scripts/complexes/names";
import { labelRead } from "../../../../lib/chem/abbreviationPlace";
import { structureFormula } from "../../../../lib/chem/ligands";
import { MENO, STYLE_PRESETS, type DrawingStyle } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import { namedArriving, namedDrawn } from "../utils/quickAddSmiles";
import { complexPlaced, partFormula } from "./cleanUp";
import { complexesKept, complexKey, lettersTakeMore, packed, unpacked, type KeptComplex } from "./complexesKept";
import { labelsDrawnOut } from "./identityOf";
import * as layOut from "./layOut";
import { liesOnItself } from "./namedWhereCrossed";

/** What to do where one is not as it would be drawn now. */
const RUN = "drawn otherwise now: run `npm run complexes` (about three minutes; ONLY=<part of a name> before it draws those alone), and look at what changed";

const laying = vi.spyOn(layOut, "layOut");
beforeEach(() => void laying.mockClear());
const large: DrawingStyle = { ...MENO, fontSize: { value: 14, unit: "pt" } };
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
  });

  // (one that stands as the dictionary draws it; one no name makes better; three with names, each of its own kind)
  it.each(["Grubbs III", "Crabtree's catalyst", "PPh3 Pd G3", "TFP Pd G2", "SPhos Pd G2"])("%s is as it would be drawn now", async (name) => {
    const k = (await complexesKept()).get(complexKey(labelRead(name, [])!))!;
    const drawn = namedDrawn(name);
    const placed = await complexPlaced(drawn, MENO);
    expect({ laid: !!k.laid, atoms: k.atoms, bonds: k.bonds }, RUN).toEqual({ laid: placed !== drawn, ...packed(placed) });
  }, 60000);

  it("lie on themselves nowhere, but these, which no name mends", async () => {
    const lying = [...(await complexesKept()).values()].flatMap((k) => (liesOnItself(unpacked(k)).length ? [k.name] : []));
    expect(lying).toEqual(["Crabtree's catalyst", "Krische's catalyst", "(R)-Krische's catalyst", "(S)-Krische's catalyst", "Pd(dppf)2", "[Ir(cod)Cl]2"]);
  });
});

/** Those kept as they were drawn while an allyl's end was marked with the electron it gives its metal: to be drawn again (`ONLY=Krische npm run complexes`), after which none is left here. */
const DRAWN_BEFORE = ["Krische's catalyst", "(R)-Krische's catalyst", "(S)-Krische's catalyst"];

it("the complexes kept have an unpaired electron on no atom, but those to be drawn again", async () => {
  const marked = [...(await complexesKept()).values()].filter((k) => unpacked(k).atoms.some((a) => a.radical)).map((k) => k.name);
  expect(marked.filter((name) => !DRAWN_BEFORE.includes(name)), RUN).toEqual([]);
});

describe("a complex put down by its name", () => {
  it("comes with nothing laid out, its groups by name where they would lie on something", async () => {
    const names = [["BrettPhos Pd G3", ["Cy", "Cy"]], ["XPhos Pd G3", []], ["Pd(PPh3)4", []], ["Krische's catalyst", ["Ph", "Ph", "Ph", "Ph"]]] as const;
    for (const [name, want] of names) expect([name, written(await namedArriving(name, MENO))]).toEqual([name, [...want]]);
    expect(laying).not.toHaveBeenCalled();
  });

  it("is found by every name it has", async () => {
    const [one, other] = [await namedArriving("Wilkinson's catalyst", MENO), await namedArriving("RhCl(PPh3)3", MENO)];
    expect(one).toEqual(other);
    expect(await namedArriving("XPhos-Pd-G3", MENO)).toEqual(await namedArriving("XPhos Pd G3", MENO));
    expect(laying).not.toHaveBeenCalled();
  });

  it("not kept, is laid out off the page's thread, and drawn as the dictionary draws it", async () => {
    for (const name of ["PdBr2(PPh3)2", "PdCl2", "DMF"]) {
      laying.mockClear();
      expect(await namedArriving(name, MENO)).toEqual(namedDrawn(name));
      expect([name, laying.mock.calls.length]).toEqual([name, 1]);
    }
  });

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
    expect(apart(roomier, await complexPlaced(namedDrawn("BrettPhos Pd G2"), large))).toBeLessThan(0.01);
    expect(apart(roomier, await namedArriving("BrettPhos Pd G2", MENO))).toBeGreaterThan(0.1);
    // (one that stands as the dictionary draws it does so in any)
    laying.mockClear();
    expect(await namedArriving("Grubbs III", large)).toEqual(await namedArriving("Grubbs III", MENO));
    expect(laying).not.toHaveBeenCalled();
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
