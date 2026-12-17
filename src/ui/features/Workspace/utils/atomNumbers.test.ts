import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { atomCardHead, atomGlyphsOf, atomNumberSaid, atomNumbersOf, glyphCode, glyphsWidth, textCode, PRIME_WIDTH, SUP_SIZE, numberHeight, numberPlaces, numbersLeftOut, NUMBER_HEIGHT, NUMBER_LEAST_PX, ballNumberUniforms, placesViewKey } from "./atomNumbers";

describe("atom numbers", () => {
  it("are each atom's place, counted from 1, or its atom-map number where it has one", () => {
    const m = { atoms: [{ el: "C", x: 0, y: 0, z: 0, map: 3 }, { el: "O", x: 1, y: 0, z: 0 }] };
    expect([...atomNumbersOf(m, "order")]).toEqual([1, 2]);
    expect([...atomNumbersOf(m, "map")]).toEqual([3, 0]);
  });

  it("stand as high as a share of the ball, never past a height of their own, and narrower with more digits", () => {
    expect(numberHeight(1, 0.3)).toBe(NUMBER_HEIGHT);
    expect(numberHeight(1, 1.7)).toBeLessThan(NUMBER_HEIGHT);
    expect(numberHeight(4, 0.3)).toBeLessThan(numberHeight(2, 0.3));
  });
});

describe("where a number goes on its ball", () => {
  const placed = (centres: number[], radii: number[]) => {
    const out = new Float32Array(3 * radii.length);
    numberPlaces(centres, radii, radii.map(() => 0.6), radii.map(() => 2), out);
    return [...out].map((v) => Math.round(v * 100) / 100);
  };

  it("is its middle where the ball is seen whole", () => {
    expect(placed([0, 0, 0, 5, 0, 0], [1, 1])).toEqual([0, 0, 1, 0, 0, 1]);
  });

  it("is in the part not behind a ball in front of it, smaller where that part is small, and none where it is hidden", () => {
    // (a ball in front over its left half: the number to the right; the front ball's own in its middle)
    const [x, y, share, ...front] = placed([0, 0, 0, -1, 0, 1], [1, 1]);
    expect(x).toBeGreaterThan(0.2);
    expect(Math.abs(y)).toBeLessThan(0.3);
    expect(share).toBeGreaterThan(0);
    expect(front).toEqual([0, 0, 1]);
    // (a larger ball right in front of it: none)
    expect(placed([0, 0, 0, 0, 0, 3], [1, 2]).slice(0, 3)).toEqual([0, 0, 0]);
  });
});

describe("a number beside a stick", () => {
  it("is moved off a stick seen in front of its ball", () => {
    const out = new Float32Array(6);
    // (a stick from an atom far in front down across the ball's left side)
    numberPlaces([0, 0, 0, -0.4, 0, 3], [1, 0], [0.6, 0.6], [2, 0], out, { bonds: [{ a1: 1, a2: 1 }], r: 0.35 });
    expect(out[0]).toBeGreaterThan(0.1);
  });
});

describe("the numbers a picture leaves out", () => {
  it("counts those the balls' shader leaves out: under three quarters of the least height, or squeezed under 0.4 of their size", () => {
    // (each at 0.78 of its ball's radius, times the share it has room for, drawn 0.7 of that high, against 0.75 of 6, 4.5:
    // a ball of 10 pixels, 5.46 - drawn; of 8, 4.37 - left out; squeezed to 0.39 - left out; to 0.6 on a ball of 20, 6.55 - drawn)
    const h = [0.78, 0.78, 0.78, 0.78, 0.78];
    const shares = [1, 1, 0.39, 0.6, 1];
    const radii = [10, 8, 10, 20, 10];
    const digits = [2, 2, 2, 2, 0];
    expect(NUMBER_LEAST_PX).toBe(6);
    // (left out: the small ball's, and the squeezed one's; not the one without a number)
    expect(numbersLeftOut(h, shares, radii, digits, NUMBER_LEAST_PX)).toBe(2);
    // (an atom the look leaves out - no ball - is none of them)
    expect(numbersLeftOut([0.78], [1], [0], [1], NUMBER_LEAST_PX)).toBe(0);
  });
});

describe("a number on a ball as its glyphs: digits, a locant's letters, primes and superscript (part 16a)", () => {
  it("writes a number as its digits, as wide as they are many, and none past four", () => {
    expect([0, 7, 42, 999, 1000, 10000].map((n) => glyphsWidth(glyphCode(n)))).toEqual([0, 1, 2, 3, 4, 0]);
  });

  it("writes a locant as it is shown: 4a two cells, 1' a cell and a prime, 3a with its superscript 1 smaller", () => {
    expect(glyphsWidth(glyphCode(9, { base: "4a" }))).toBe(2);
    expect(glyphsWidth(glyphCode(7, { base: "1'" }))).toBeCloseTo(1 + PRIME_WIDTH, 9);
    expect(glyphsWidth(glyphCode(12, { base: "1''" }))).toBeCloseTo(1 + 2 * PRIME_WIDTH, 9);
    expect(glyphsWidth(glyphCode(15, { base: "3a", sup: "1" }))).toBeCloseTo(2 + SUP_SIZE, 9);
    expect(glyphsWidth(glyphCode(3, { base: "1", sup: "2" }))).toBeCloseTo(1 + SUP_SIZE, 9);
    // (each text its own code: none taken for another, nor for a number)
    const codes = [glyphCode(9, { base: "4a" }), glyphCode(9, { base: "8a" }), glyphCode(9, { base: "4b" }), glyphCode(9, { base: "1'" }), glyphCode(9, { base: "1", sup: "2" }), glyphCode(9, { base: "12" }), glyphCode(9)];
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("writes the number where its text has a glyph a ball does not draw, or more than four", () => {
    expect(glyphCode(11, { base: "10g" })).toBe(glyphCode(11));
    expect(glyphCode(11, { base: "12a'", sup: "1" })).toBe(glyphCode(11));
    expect(glyphCode(11, { base: "4a", sup: "x" })).toBe(glyphCode(11));
    expect(glyphCode(0, { base: "4a" })).toBe(0);
  });

  it("holds every code exactly in a float, as the ball's attribute is", () => {
    const code = glyphCode(9999, { base: "9f'", sup: "9" });
    expect(Math.fround(code)).toBe(code);
  });

  it("gives a molecule's map numbers as plain numbers in every frame, its locants as written, and each kind only its own", () => {
    const m = { atoms: [{ el: "C", x: 0, y: 0, z: 0, map: 9 }, { el: "C", x: 1, y: 0, z: 0, map: 1 }, { el: "O", x: 2, y: 0, z: 0 }], mapFrames: [[1, 9, 0]], locants: [[0, { base: "4a" }], [1, { base: "1" }]] as [number, { base: string }][] };
    expect([...atomGlyphsOf(m, "map")]).toEqual([glyphCode(9), glyphCode(1), 0]);
    expect([...atomGlyphsOf(m, "map", 1)]).toEqual([glyphCode(1), glyphCode(9), 0]);
    expect([...atomGlyphsOf(m, "order")]).toEqual([glyphCode(1), glyphCode(2), glyphCode(3)]);
    // (locants: 4a as two cells; the O, of no parent, none - never its map number or its place)
    expect([...atomGlyphsOf(m, "locant")]).toEqual([glyphCode(9, { base: "4a" }), glyphCode(1, { base: "1" }), 0]);
    expect(glyphsWidth(atomGlyphsOf(m, "locant")[0])).toBe(2);
  });
});

describe("atom numbers on the balls on the page", () => {
  it("have no least height there: drawn at any size, scaled with the zoom (a picture sets its own)", () => {
    expect(ballNumberUniforms().least.value).toBe(0);
  });
});

describe("where the numbers go, as the page zooms and pans", () => {
  // (three made-up balls, hiding some of each other as seen)
  const centres = [0, 0, 0, 0.5, 0.1, 0.4, -0.3, 0.45, 0.8];
  const radii = [0.6, 0.5, 0.55];
  const heights = [0.78, 0.78, 0.78];
  const digits = [1, 1, 1];
  const at = (k: number, dx: number, dy: number, dz: number) => {
    const out = new Float32Array(9);
    numberPlaces(
      centres.map((c, i) => c * k + [dx, dy, dz][i % 3]),
      radii.map((r) => r * k),
      heights,
      digits,
      out,
    );
    return [...out];
  };

  it("stand where they stood on their balls, the molecule moved and scaled as a zoom moves and scales it", () => {
    const here = at(1, 0, 0, 0);
    expect(here.some((v, i) => i % 3 !== 2 && v !== 0)).toBe(true);
    for (const [k, x, y, z] of [
      [2, 0, 0, 0],
      [0.5, 3, -2, -7],
      [1.7, -0.25, 0.5, 1],
    ])
      at(k, x, y, z).forEach((v, i) => expect(v).toBeCloseTo(here[i], 6));
  });

  it("are worked out again as the molecule turns, not as its view is moved or scaled", () => {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, -0.9, 0.3));
    const view = (k: number, x: number, y: number, z: number, q = turn) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(k, k, k));
    const key = placesViewKey(view(1, 0, 0, -5));
    expect(placesViewKey(view(1.06, 0.3, -0.2, -5))).toBe(key);
    expect(placesViewKey(view(40, -12, 8, -9))).toBe(key);
    const turned = turn.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.01));
    expect(placesViewKey(view(1, 0, 0, -5, turned))).not.toBe(key);
    // (a mirror image is not the molecule turned)
    expect(placesViewKey(new THREE.Matrix4().makeScale(1, 1, -1).multiply(view(1, 0, 0, -5)))).not.toBe(key);
  });
});

describe("the numbers on the card of an atom pointed at in 3D", () => {
  const atom = (el: string, map?: number) => ({ el, x: 0, y: 0, z: 0, ...(map ? { map } : {}) });
  // (iodoethane as the map of cyclohexanol + iodoethane -> the ethyl ether + HI numbers it: its CH3 8, CH2 9, I 10 - after
  //  cyclohexanol's seven heavy atoms - and its hydrogens 23 to 27, after cyclohexanol's 11 to 22)
  const mapped = { atoms: [atom("C", 8), atom("C", 9), atom("I", 10), ...[23, 24, 25, 26, 27].map((k) => atom("H", k))] };
  const unmapped = { atoms: mapped.atoms.map(({ el, x, y, z }) => ({ el, x, y, z })) };
  /** Every word the head says, as one line: its title, then each row's name and number. */
  const said = (h: ReturnType<typeof atomCardHead>) => [h.title, ...h.numbers.map((r) => `${r.label} ${r.text}`)].join(" | ");

  it("titles it by its element alone, and writes its Atom order and its Atom map side by side, each under its kind's name", () => {
    expect(atomCardHead(mapped, [1])).toEqual({ title: "C", numbers: [{ label: "Atom order", text: "2" }, { label: "Atom map", text: "9" }] });
    expect(said(atomCardHead(mapped, [2]))).toBe("I | Atom order 3 | Atom map 10");
    expect(said(atomCardHead(mapped, [7]))).toBe("H | Atom order 8 | Atom map 27");
    // (a bond: both elements, and each kind's two numbers, in the order the atoms are given)
    expect(atomCardHead(mapped, [1, 0])).toEqual({ title: "C\u2013C", numbers: [{ label: "Atom order", text: "2\u20131" }, { label: "Atom map", text: "9\u20138" }] });
    expect(said(atomCardHead(mapped, [1, 2]))).toBe("C\u2013I | Atom order 2\u20133 | Atom map 9\u201310");
  });

  it("leaves out a kind the atom has no number of - never filling it from another kind", () => {
    // (no map: its Atom order alone)
    expect(atomCardHead(unmapped, [1])).toEqual({ title: "C", numbers: [{ label: "Atom order", text: "2" }] });
    // (a partial map that leaves out the CH2: its Atom order alone; a bond to it, too - its partner's map number is not said half)
    const partial = { atoms: [atom("C", 8), atom("C"), atom("I", 10)] };
    expect(said(atomCardHead(partial, [1]))).toBe("C | Atom order 2");
    expect(said(atomCardHead(partial, [0, 1]))).toBe("C\u2013C | Atom order 1\u20132");
    expect(said(atomCardHead(partial, [0]))).toBe("C | Atom order 1 | Atom map 8");
    expect(atomNumberSaid(partial, 1, "map")).toBeNull();
    expect(atomNumberSaid(partial, 1, "order")).toBe("2");
  });

  it("is the same whichever kind the balls show, or none", () => {
    const head = atomCardHead(mapped, [1]);
    for (const atomNumbers of [{ kind: "map" as const }, { kind: "order" as const }, { kind: "order" as const, atoms: [0] }, undefined]) {
      expect(atomCardHead({ ...mapped, atomNumbers } as typeof mapped, [1]), JSON.stringify(atomNumbers)).toEqual(head);
    }
  });

  it("says the atom-map number of the conformer shown; none where the map has not numbered that conformer", () => {
    // (a methyl's two hydrogens in each other's places in the second frame: their map numbers swap there, their Atom order never)
    const methyl = { atoms: [atom("C", 1), atom("H", 2), atom("H", 3)], mapFrames: [[1, 3, 2], [1]] };
    expect(said(atomCardHead(methyl, [1], 0))).toBe("H | Atom order 2 | Atom map 2");
    expect(said(atomCardHead(methyl, [1], 1))).toBe("H | Atom order 2 | Atom map 3");
    expect(said(atomCardHead(methyl, [2], 1))).toBe("H | Atom order 3 | Atom map 2");
    // (the third frame not numbered - its list not one a frame: its Atom order alone)
    expect(said(atomCardHead(methyl, [1], 2))).toBe("H | Atom order 2");
  });

  it("says an atom-map number as the number itself, and its locant under Locant - each kind its own number, as its ball shows them", () => {
    // (a fusion atom after Renumber atoms: map number 12, locant 4a - the ball on Atom map shows 12, on Locants 4a)
    const renumbered = { atoms: [atom("C", 1), atom("C", 12)], locants: [[1, { base: "4a" }]] as [number, { base: string }][] };
    expect(said(atomCardHead(renumbered, [1]))).toBe("C | Atom order 2 | Atom map 12 | Locant 4a");
    expect(said(atomCardHead(renumbered, [0]))).toBe("C | Atom order 1 | Atom map 1");
    expect(said(atomCardHead(renumbered, [0, 1]))).toBe("C\u2013C | Atom order 1\u20132 | Atom map 1\u201312");
    expect(atomGlyphsOf(renumbered, "map")[1]).toBe(glyphCode(12));
    expect(atomGlyphsOf(renumbered, "locant")[1]).toBe(textCode({ base: "4a" }));
    // (a locant with a superscript, written with superscript digits)
    expect(atomNumberSaid({ atoms: [atom("C")], locants: [[0, { base: "3a", sup: "1" }]] }, 0, "locant")).toBe("3a\u00b9");
  });

  it("never joins an element to a number: the title is the element, every number stands under its kind's name", () => {
    const molecules = [mapped, unmapped, { atoms: [atom("Cl", 11), atom("O", 3), atom("Br")] }];
    for (const m of molecules) {
      for (let i = 0; i < m.atoms.length; i++) {
        for (const atoms of [[i], [i, (i + 1) % m.atoms.length]]) {
          const h = atomCardHead(m, atoms);
          expect(h.title, said(h)).toMatch(/^[A-Z][a-z]?(\u2013[A-Z][a-z]?)?$/);
          expect(h.numbers.map((r) => r.label).every((l) => l === "Atom order" || l === "Atom map" || l === "Locant"), said(h)).toBe(true);
          expect(h.numbers[0], said(h)).toEqual({ label: "Atom order", text: atoms.map((k) => k + 1).join("\u2013") });
        }
      }
    }
  });
});
