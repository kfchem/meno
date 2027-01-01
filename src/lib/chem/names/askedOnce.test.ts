import { beforeEach, describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => ({ n: 0 }));
vi.mock("../identity", async (actual) => {
  const real = await actual<typeof import("../identity")>();
  return { ...real, identity: (input: Parameters<typeof real.identity>[0]) => ((asked.n += 1), real.identity(input)) };
});
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.smiles);
};

describe("what a name's reading works out", () => {
  beforeEach(() => void (asked.n = 0));
  it("the identity of the whole, and of none of its parts that can be read in one way only", () => {
    expect(read("2-(hexanoyloxy)-3-[(4Z,7Z)-deca-4,7-dienoyloxy]propyl acetate")).toHaveLength(1);
    expect(asked.n).toBe(1);
  });
  it("no identity at all where the name is not read", () => {
    const [said] = read("2-(hexanoyloxy)-3-[(4Z,7Z)-deca-4,7-dienoyloxy]propyl acetat");
    expect(said).toMatch(/propyl ac"/);
    expect(asked.n).toBe(0);
  });
  it("nothing of it is kept for the next name", () => {
    const first = read("3-ethylpentan-2-ol");
    read("3-ethylpentan-2-one");
    expect(read("3-ethylpentan-2-ol")).toEqual(first);
  });
});
