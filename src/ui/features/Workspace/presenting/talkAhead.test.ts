/** The pairs of a talk made ready one after another (./talkAhead): a large one's atoms worked out beside the page, and nothing held by it. */
import { describe, expect, it } from "vitest";
import type { SharedAsked } from "../utils/atomsShared";
import type { Morph } from "./morphs";
import { TalkAhead } from "./talkAhead";

const pair = (key: string, structures = true) => ({ key, a: `${key}a`, b: `${key}b`, from: structures ? { structure: 1 } : { thing: "arrow", id: 1 }, into: structures ? { structure: 2 } : { thing: "arrow", id: 2 } }) as unknown as Morph;

/** The pairs as they are made ready, and what was asked of them, each answered when told to. */
function made(...pairs: Morph[]) {
  const asked: { key: string; done: (of: number[] | null) => void; fail: () => void }[] = [];
  const ready = new Set<string>();
  const ahead = new TalkAhead(
    pairs,
    (m) => ("structure" in m.from ? ({ key: m.key } as unknown as SharedAsked) : null),
    (two) => new Promise((done, fail) => void asked.push({ key: (two as unknown as { key: string }).key, done, fail })),
  );
  const next = () => {
    const one = ahead.next((m) => ready.has(m.key));
    if (one && one !== "waits") ready.add(one.m.key);
    return one && one !== "waits" ? [one.m.key, one.of] : one;
  };
  return { asked, next, ready };
}

describe("the pairs of a talk made ready", () => {
  it("one whose atoms are still worked out lets those after it go first, and is made once it has its answer", async () => {
    const { asked, next } = made(pair("large"), pair("arrow", false), pair("small"), pair("third"));
    expect(next()).toEqual(["arrow", undefined]);
    expect(next()).toBe("waits");
    // (no more than two are asked for at once, the nearest first)
    expect(asked.map((x) => x.key)).toEqual(["large", "small"]);
    asked[1].done([0, 1]);
    await Promise.resolve();
    expect(next()).toEqual(["small", [0, 1]]);
    expect(next()).toBe("waits");
    expect(asked.map((x) => x.key)).toEqual(["large", "small", "third"]);
    asked[0].done([1, 0]);
    asked[2].done(null);
    await Promise.resolve();
    expect([next(), next(), next()]).toEqual([["large", [1, 0]], ["third", null], null]);
  });

  it("one that does not come goes over as two that share too little; one made already is not asked for", async () => {
    const { asked, next, ready } = made(pair("had"), pair("lost"));
    ready.add("had");
    expect(next()).toBe("waits");
    expect(asked.map((x) => x.key)).toEqual(["lost"]);
    asked[0].fail();
    await new Promise((done) => setTimeout(done));
    expect([next(), next()]).toEqual([["lost", null], null]);
  });
});
