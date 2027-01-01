/** The configuration a drawing shows, read once for one drawing (./drawnOnce): the same reading, and not another drawing's. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrawnAtom, DrawnBond } from "./drawn";

const reads = vi.hoisted(() => ({ n: 0 }));
vi.mock("./drawn", async (real) => {
  const drawn = await real<typeof import("./drawn")>();
  return { ...drawn, readStereo: (...of: Parameters<typeof drawn.readStereo>) => (reads.n++, drawn.readStereo(...of)) };
});
import { readStereo } from "./drawn";
import { KEPT_CHARACTERS, readStereoOnce } from "./drawnOnce";

/** CHFClBr, its F wedged or hashed; `far` moves the whole. */
const drawing = (stereo: "up" | "down", far = 0): [DrawnAtom[], DrawnBond[]] => [
  [
    { x: far, y: 0, el: "C", hs: 1 },
    { x: far, y: 1, el: "F", hs: 0 },
    { x: far - 0.87, y: -0.5, el: "Cl", hs: 0 },
    { x: far + 0.87, y: -0.5, el: "Br", hs: 0 },
  ],
  [
    { a: 0, b: 1, order: 1, wedge: { narrow: 0, stereo } },
    { a: 0, b: 2, order: 1 },
    { a: 0, b: 3, order: 1 },
  ],
];

beforeEach(() => void (reads.n = 0));

describe("readStereoOnce", () => {
  it("reads a drawing once, made anew each time or not, and says what the reader says", () => {
    const first = readStereoOnce(...drawing("up"));
    expect(readStereoOnce(...drawing("up"))).toEqual(first);
    expect(reads.n).toBe(1);
    expect(first).toEqual(readStereo(...drawing("up")));
    expect(first.tetra.size).toBe(1);
  });

  it("reads again what is drawn otherwise: the other wedge is the other hand, and a place, a charge or a nought's sign is another drawing", () => {
    const up = readStereoOnce(...drawing("up", 5));
    const down = readStereoOnce(...drawing("down", 5));
    expect(down.tetra.get(0)).not.toEqual(up.tetra.get(0));
    expect(reads.n).toBe(2);
    const [atoms, bonds] = drawing("up", 5);
    readStereoOnce(atoms.map((a, i) => (i === 1 ? { ...a, y: 1.01 } : a)), bonds);
    readStereoOnce(atoms.map((a, i) => (i === 1 ? { ...a, charge: 1 } : a)), bonds);
    readStereoOnce(atoms.map((a, i) => (i === 0 ? { ...a, y: -0 } : a)), bonds);
    expect(reads.n).toBe(5);
  });

  it("gives each who asks maps of its own", () => {
    readStereoOnce(...drawing("up", 7)).tetra.clear();
    expect(readStereoOnce(...drawing("up", 7)).tetra.size).toBe(1);
    expect(reads.n).toBe(1);
  });

  it("keeps the last asked for, and only so much", () => {
    // (each with a label of a tenth of what is kept)
    const large = (k: number): [DrawnAtom[], DrawnBond[]] => [[{ x: k, y: 0, el: "R".repeat(KEPT_CHARACTERS / 10), hs: 0 }], []];
    readStereoOnce(...drawing("up", 9));
    for (let k = 0; k < 15; k++) {
      readStereoOnce(...large(k));
      readStereoOnce(...drawing("up", 9));
    }
    // (asked for all along, it was read the once)
    expect(reads.n).toBe(16);
    const before = reads.n;
    readStereoOnce(...drawing("up", 9));
    expect(reads.n).toBe(before);
    readStereoOnce(...large(14));
    expect(reads.n).toBe(before);
    readStereoOnce(...large(0));
    expect(reads.n).toBe(before + 1);
  });
});
