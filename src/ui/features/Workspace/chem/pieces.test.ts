/** What of a drawing is one (./pieces): in a file that asks for nothing of the page's, so that no order of loading changes what is found. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Atom, Bond, Model } from "../store/types";
import { fragmentsHolding, fragmentsOf, structuresOf } from "./pieces";

const model = (atoms: Partial<Atom>[], bonds: Partial<Bond>[]): Model => ({
  atoms: atoms.map((a, i) => ({ id: i + 1, el: "C", x: i, y: 0, ...a }) as Atom),
  bonds: bonds.map((b, i) => ({ id: 100 + i, order: 1, ...b }) as Bond),
});

describe("what of a drawing is one", () => {
  it("loads nothing of the page's but types", () => {
    const from = [...readFileSync(new URL("./pieces.ts", import.meta.url), "utf8").matchAll(/^import (type )?.*from "(.*)";$/gm)];
    expect(from.length).toBeGreaterThan(0);
    for (const [, type, path] of from) expect(type != null || path.includes("/lib/"), path).toBe(true);
  });

  it("sodium acetate made one structure: one of five atoms, a water beside it another, its ions told apart only as pieces", () => {
    const salt = model([{ joined: 1 }, { joined: 1 }, { el: "O", joined: 1 }, { el: "O", joined: 1 }, { el: "Na", joined: 1 }, { el: "O" }], [{ a: 1, b: 2 }, { a: 2, b: 3, order: 2 }, { a: 2, b: 4 }]);
    expect(structuresOf(salt).map((s) => s.length).sort()).toEqual([1, 5]);
    expect(fragmentsHolding(salt, [5]).map((s) => s.size)).toEqual([5]);
    expect(fragmentsHolding(salt, [5], false).map((s) => s.size)).toEqual([1]);
    expect(fragmentsOf(salt, false).map((s) => s.size)).toEqual([4]);
  });
});
