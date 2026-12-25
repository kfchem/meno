import { describe, expect, it } from "vitest";
import { keptRecent } from "./keptRecent";

const thing = (size: number) => ({ size });
const kept = (most: number) => keptRecent<{ size: number }, string>(most, (k) => k.size);

describe("what is kept beside the things last asked about", () => {
  it("is let go of by size, what was asked for longest ago first", () => {
    const k = kept(1000);
    const [a, b, c, d] = [thing(250), thing(250), thing(250), thing(250)];
    // (250 and 50 each: three are 900, a fourth is over 1000)
    k.keep(a, "a");
    k.keep(b, "b");
    k.keep(c, "c");
    expect(k.held()).toEqual({ count: 3, size: 900 });
    // (a asked for again: b is now the one asked for longest ago)
    expect(k.get(a)).toBe("a");
    k.keep(d, "d");
    expect([a, b, c, d].map((x) => k.get(x))).toEqual(["a", undefined, "c", "d"]);
    expect(k.held()).toEqual({ count: 3, size: 900 });
  });

  it("keeps the last two however large they are, and no third", () => {
    const k = kept(1000);
    const [a, b, c] = [thing(50_000), thing(50_000), thing(50_000)];
    k.keep(a, "a");
    k.keep(b, "b");
    expect([k.get(a), k.get(b)]).toEqual(["a", "b"]);
    k.keep(c, "c");
    expect([k.get(a), k.get(b), k.get(c)]).toEqual([undefined, "b", "c"]);
  });

  it("holds no endless number of things that weigh nothing", () => {
    const k = kept(1000);
    for (let i = 0; i < 500; i++) k.keep(thing(0), "x");
    expect(k.held()).toEqual({ count: 20, size: 1000 });
  });

  it("takes what was let go of again, and counts what is kept twice once", () => {
    const k = kept(1000);
    const [a, b, c] = [thing(900), thing(900), thing(900)];
    for (const [x, v] of [[a, "a"], [b, "b"], [c, "c"]] as const) k.keep(x, v);
    expect(k.get(a)).toBeUndefined();
    k.keep(a, "again");
    expect(k.get(a)).toBe("again");
    k.keep(a, "anew");
    expect(k.get(a)).toBe("anew");
    expect(k.held()).toEqual({ count: 2, size: 1900 });
  });
});
