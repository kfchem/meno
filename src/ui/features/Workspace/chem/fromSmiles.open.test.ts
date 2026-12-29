import { describe, expect, it, vi } from "vitest";
import { measured } from "../../../../testing/timeouts";

// (what Meno reads a structure to leave open - centres on `atoms`, double bonds on `bonds`, of ethanol's - or that it cannot be read
//  or does not answer, scripted: chem/menoIsomers. No plugin is at hand, nor asked)
let open: { atoms: number[]; bonds: number[] } | "fails" | "hangs" = { atoms: [], bonds: [] };
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));
vi.mock("./cleanUp", () => ({ laidOut: async (m: unknown) => m }));
vi.mock("./menoIsomers", async (actual) => ({
  ...(await actual<typeof import("./menoIsomers")>()),
  leftByMeno: () => {
    if (open === "fails" || open === "hangs") throw new Error("it could not be read");
    return { left: { atoms: open.atoms, bonds: open.bonds, cumulenes: [], cumulated: [], notEnumerated: [], said: null }, centres: open.atoms, doubles: open.bonds, handed: false };
  },
}));


describe("a structure read from a SMILES, and the stereo it leaves open", () => {
  it("says how many stereocentres and double bonds its SMILES leaves without a configuration - none where none is", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const { stereoOpenSaid } = await import("./openSaid");
    open = { atoms: [1], bonds: [] };
    expect(stereoOpenSaid((await structureFromSmiles("CCO")).stereoOpen)).toBe("1 stereocentre not specified");
    open = { atoms: [0, 1], bonds: [1] };
    expect(stereoOpenSaid((await structureFromSmiles("CCO")).stereoOpen)).toBe("2 stereocentres and 1 double bond not specified");
    open = { atoms: [], bonds: [0, 1] };
    expect(stereoOpenSaid((await structureFromSmiles("CCO")).stereoOpen)).toBe("2 double bonds not specified");
    open = { atoms: [], bonds: [] };
    const plain = await structureFromSmiles("CCO");
    expect("stereoOpen" in plain).toBe(false);
    expect(stereoOpenSaid(plain.stereoOpen)).toBeNull();
  }, measured(390));

  it("says nothing where what it leaves open cannot be read, and the structure comes all the same", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const { stereoOpenSaid } = await import("./openSaid");
    open = "fails";
    const drawn = await structureFromSmiles("CCO");
    expect(drawn.atoms.map((a) => a.el)).toEqual(["C", "C", "O"]);
    expect(stereoOpenSaid(drawn.stereoOpen)).toBeNull();
  });

  it("counts a run of cumulated double bonds once: an allene's axis, a butatriene's cis or trans", async () => {
    const { stereoOpenOf } = await import("./fromSmiles");
    const { stereoOpenSaid } = await import("./openSaid");
    expect(stereoOpenSaid(stereoOpenOf({ atoms: [], bonds: [1, 2], cumulated: [[1, 2]] }))).toBe("1 axis not specified");
    expect(stereoOpenSaid(stereoOpenOf({ atoms: [], bonds: [1, 2, 3], cumulated: [[1, 2, 3]] }))).toBe("1 double bond not specified");
    expect(stereoOpenSaid(stereoOpenOf({ atoms: [4], bonds: [1, 2, 6], cumulated: [[1, 2]] }))).toBe("1 stereocentre, 1 double bond and 1 axis not specified");
    // (a worker that says no runs - an older one: every bond as one)
    expect(stereoOpenSaid(stereoOpenOf({ atoms: [], bonds: [1, 2] }))).toBe("2 double bonds not specified");
    expect(stereoOpenOf({ atoms: [], bonds: [] })).toBeUndefined();
  });

  it("never waits on a reading that does not answer: past its time, nothing said, the structure there", async () => {
    vi.useFakeTimers();
    try {
      const { structureFromSmiles } = await import("./fromSmiles");
      const { STEREO_ASK_MS } = await import("./openSaid");
      open = "hangs";
      const reading = structureFromSmiles("CCO");
      await vi.advanceTimersByTimeAsync(STEREO_ASK_MS + 1);
      const drawn = await reading;
      expect(drawn.atoms.map((a) => a.el)).toEqual(["C", "C", "O"]);
      expect("stereoOpen" in drawn).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("goes onto the page without what it is told to be", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const { withoutStereoOpen } = await import("./openSaid");
    open = { atoms: [1], bonds: [] };
    const read = await structureFromSmiles("CCO");
    expect("stereoOpen" in withoutStereoOpen(read)).toBe(false);
  });
});
