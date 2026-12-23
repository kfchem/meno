import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IdentityInput } from "../../../../lib/chem/identity";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { configurationChanges } from "./changes";

const asked = vi.hoisted(() => [] as { atoms: readonly unknown[] }[]);
vi.mock("../chem/identityOff", async (original) => {
  const own = await original<typeof import("../chem/identityOff")>();
  return { ...own, identityKnown: (input: IdentityInput, ...rest: []) => (asked.push(input), own.identityKnown(input, ...rest)) };
});

/** (2S,3R)-threonine and its like, side by side: 8 heavy atoms and 2 centres each. */
const THREONINE = "C[C@@H](O)[C@H](N)C(=O)O";
const three = (): Model => drawnFromSmiles([THREONINE, THREONINE, THREONINE].join("."));
/** The wedge at atom `at` turned to the other kind. */
const turnedAt = (m: Model, at: number): Model => ({ ...m, bonds: m.bonds.map((b) => (b.stereo && b.stereo !== "none" && (b.a === at || b.b === at) ? { ...b, stereo: b.stereo === "up" ? "down" : "up" } : b)) });

describe("which identities are asked after a change of the drawing", () => {
  beforeEach(() => void (asked.length = 0));

  it("asks none for a drawing wiped, whole or a structure of it: what is gone says nothing", () => {
    const m = three();
    expect(configurationChanges(m, { atoms: [], bonds: [] })).toEqual([]);
    const first = new Set(m.atoms.slice(0, 8).map((a) => a.id));
    const left: Model = { atoms: m.atoms.filter((a) => !first.has(a.id)), bonds: m.bonds.filter((b) => !first.has(b.a)) };
    expect(configurationChanges(m, left)).toEqual([]);
    expect(asked).toHaveLength(0);
  });

  it("asks none for a structure put down, all of whose centres are new", () => {
    expect(configurationChanges({ atoms: [], bonds: [] }, three())).toEqual([]);
    expect(asked).toHaveLength(0);
  });

  it("asks of the structure turned alone, whatever stands beside it, and says it", () => {
    const m = three();
    const joined = (x: Model): Model => ({ ...x, atoms: x.atoms.map((a) => ({ ...a, x: a.x + 0.01 })) });
    const centre = m.atoms[1].id;
    // (all three touched: moved together, one of them turned)
    const changes = configurationChanges(m, turnedAt(joined(m), centre));
    expect(changes).toEqual([{ unit: { kind: "centre", at: centre }, how: "inverted" }]);
    expect(asked.length).toBeGreaterThan(0);
    expect(new Set(asked.map((x) => x.atoms.length))).toEqual(new Set([8]));
  });
});
