import { describe, expect, it, vi } from "vitest";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { OPEN_NOT_TOLD, OPEN_NOT_TOLD_SAID, type Arrived, type OpenTold } from "../chem/openSaid";
import { smilesListIn } from "./smilesList";
import { opensOfAll, smilesListDrawn } from "./smilesListDrawn";
import "../../../../testing/cleaningThere";

// What becomes of each line of a list of SMILES as it is laid out, and what is said of them: the layout stood in for where it is to fail,
// or to come with something to say.

vi.mock("../chem/fromSmiles", async (original) => {
  const own = await original<typeof import("../chem/fromSmiles")>();
  return {
    ...own,
    smilesArriving: async (...asked: Parameters<typeof own.smilesArriving>) => {
      if (/F/.test(asked[0])) throw new Error("It could not be laid out.");
      const drawn = await own.smilesArriving(...asked);
      return /S/.test(asked[0]) ? { ...drawn, unshown: ["A mark is not shown."] } : drawn;
    },
  };
});
vi.spyOn(console, "warn").mockImplementation(() => undefined);

const laid = async (text: string, signal = new AbortController().signal) => (await smilesListDrawn(smilesListIn(text)!.rows, styleOf(DEFAULT_STYLE_CHOICE), signal))!;
const named = (l: Awaited<ReturnType<typeof laid>>) => l.drawn.map((d) => d.record?.properties?.name?.value ?? null);

describe("a list of SMILES laid out", () => {
  it("leaves out a line that cannot be laid out, and says which", async () => {
    const one = await laid("CCO ethanol\nCCF fluoroethane\nCCN");
    expect(named(one)).toEqual(["ethanol", null]);
    expect(one.said()).toBe("fluoroethane could not be laid out, and was left out.");
    const more = await laid("CCO\nCF\nCCF\nCCCF\nCCCCF\nCCN");
    expect(more.drawn).toHaveLength(2);
    expect(more.said()).toBe("CF, CCF, CCCF and 1 more could not be laid out, and were left out.");
  });

  it("says what a drawing does not show with the lines it is of, the same words once", async () => {
    expect((await laid("CCS ethanethiol\nCCO\nCCCS")).said()).toBe("ethanethiol and CCCS: A mark is not shown.");
    expect((await laid("CCO\nCCN")).said()).toBe("");
  });

  it("is let go of with its signal", async () => {
    const making = new AbortController();
    making.abort();
    expect(await laid("CCO\nCCN", making.signal)).toBeNull();
  });
});

describe("the stereo several structures leave open", () => {
  const one = (n: number, open?: OpenTold): Pick<Arrived, "atoms" | "opens"> => ({ atoms: Array.from({ length: n }, (_, id) => ({ id, el: "C", x: 0, y: 0 })) as Arrived["atoms"], opens: async () => open });

  it("is counted together, each centre by its place among all their atoms", async () => {
    expect(await opensOfAll([one(4, { centres: 1, bonds: 0, at: [2] }), one(3), one(5, { centres: 2, bonds: 1, axes: 1, at: [0, 4] })])()).toEqual({ centres: 3, bonds: 1, axes: 1, ends: 0, at: [2, 7, 11], of: [0, 2] });
    expect(await opensOfAll([one(4), one(3)])()).toBeUndefined();
  });

  it("is said with the structures that leave it, by name or by their places in the set, the first few of many", async () => {
    const said = async (text: string) => {
      const l = await laid(text);
      return l.said(await l.opens());
    };
    expect(await said("CCO ethanol\nCC(O)CC butan-2-ol\nCCN")).toBe("butan-2-ol: 1 stereocentre not specified");
    expect(await said("CC(O)CC\nCCO\nCC=CC but-2-ene")).toBe("structure 1 and but-2-ene: 1 stereocentre and 1 double bond not specified");
    expect(await said("CC(O)CC a\nCC(N)CC b\nCC(Cl)CC c\nCC(Br)CC d\nCC(I)CC e")).toBe("a, b, c and 2 more: 5 stereocentres not specified");
    expect(await said("CCO\nCCN")).toBe("");
    // (counted anew once the drawing was edited: which centres, and no more)
    const l = await laid("CCO ethanol\nCC(O)CC butan-2-ol");
    expect([l.said({ centres: 1, bonds: 0, at: [4] }), l.said({ centres: 1, bonds: 1, at: [4] })]).toEqual(["butan-2-ol: 1 stereocentre not specified", "1 stereocentre and 1 double bond not specified"]);
  });

  it("is not told where one could not be, and nothing else is known to be open", async () => {
    expect(await opensOfAll([one(4), one(3, OPEN_NOT_TOLD)])()).toBe(OPEN_NOT_TOLD);
    expect(await opensOfAll([one(4, { centres: 1, bonds: 0, at: [0] }), one(3, OPEN_NOT_TOLD)])()).toMatchObject({ centres: 1 });
    expect((await laid("CCO\nCCN")).said(OPEN_NOT_TOLD)).toBe(OPEN_NOT_TOLD_SAID);
  });
});
