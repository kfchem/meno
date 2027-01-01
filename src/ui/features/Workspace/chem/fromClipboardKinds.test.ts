import { afterEach, describe, expect, it, vi } from "vitest";
import { writeClipboard } from "../../../../lib/clipboard";
import { registerKinds } from "../../../../lib/io/kinds";
import { MANIFESTS } from "../../../../lib/plugins/known";
import { structureInOutput, structureOnClipboard } from "./fromClipboard";
import { outputKindIn } from "../../../../lib/calc/probe";
import * as calc from "../../../../lib/calc/read";
import { NotRead } from "../../../../lib/calc/read";
import { acceptManifest } from "../../../../lib/plugins/manifest";
import { useNotices } from "../../../notices";

// (no plugin's worker in tests: Meno's own reader alone added - or, where a test says, the Quanta interface too, its reading a stand-in)
const added = vi.hoisted(() => ({ ids: new Set(["meno"]) }));
vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/workers")>()),
  addedReaders: async () => added.ids,
  readerClient: () => Promise.reject(new Error("no workers in tests")),
}));
vi.mock("../../../../lib/calc/read", async (actual) => {
  const real = await actual<typeof import("../../../../lib/calc/read")>();
  return {
    ...real,
    readOutput: async (...args: Parameters<typeof real.readOutput>) =>
      added.ids.has("quanta")
        ? { output: { schema: 1, program: "Quanta", version: "6.1.0", method: "M1", atoms: ["O", "H", "H"], frames: [[0, 0, 0.1173, 0, 0.7572, -0.4692, 0, -0.7572, -0.4692]], energies: [-76.4] }, readers: ["quanta 0.4.0"] }
        : real.readOutput(...args),
  };
});

const QUANTA = "\n\n                                 ~ Q   U   A   N   T   A ~\n";

describe("text pasted that is a calculation's output", () => {
  afterEach(() => registerKinds([]));

  it("is told as Open tells it: one a plugin not added reads names that plugin, to be added", async () => {
    registerKinds([], MANIFESTS);
    await writeClipboard([{ flavor: "text", text: QUANTA }]);
    await expect(structureOnClipboard()).rejects.toThrow(/Quanta output\): Quanta interface or Manyread would read it/);
  });
});

describe("text pasted of a kind whose reader gives a drawing", () => {
  afterEach(() => registerKinds([]));

  it("is that drawing, and what the text held besides is said of the text pasted", async () => {
    const kind = { id: "doodle-page", name: "Doodle page", extensions: [".doodle"], marks: [{ text: "DOODLE PAGE" }], gives: "drawing" };
    registerKinds([acceptManifest({ id: "doodle", name: "Doodle files", version: "0.1.0", contract: 2, environment: "uv", kinds: [kind], reads: ["doodle-page"] })!]);
    const asked = vi.spyOn(calc, "readDrawingFile").mockResolvedValue({
      record: { format: "meno-structure", version: 6, bondPt: 20, atoms: [{ id: 1, x: 0, y: 0, el: "C" }], bonds: [] },
      dropped: { things: {}, details: 0, foreign: 0 },
      notCarried: { list: [{ what: "spectra", count: 2, how: "left-out" }], more: 0 },
      chosen: [], starts: [],
    });
    await writeClipboard([{ flavor: "text", text: "DOODLE PAGE\n" }]);
    expect((await structureOnClipboard())?.atoms).toMatchObject([{ el: "C" }]);
    expect(asked.mock.calls[0].slice(0, 2)).toEqual(["Pasted text", "DOODLE PAGE\n"]);
    expect(useNotices.getState().notices.map((n) => n.text)).toContain("Left out: 2 spectra. The rest of Pasted text opened.");
    asked.mockRestore();
  });
});

describe("a calculation's output pasted in Quick Add, or chosen in a text", () => {
  afterEach(() => {
    registerKinds([]);
    added.ids = new Set(["meno"]);
  });

  it("is read as one opened is, by its reader, where its plugin is added", async () => {
    added.ids = new Set(["meno", "quanta"]);
    registerKinds(MANIFESTS.filter((m) => m.id === "quanta"), MANIFESTS);
    const drawn = await structureInOutput(QUANTA, outputKindIn(QUANTA)!, "Pasted text");
    expect(drawn?.molecules3d).toHaveLength(1);
    expect(drawn!.molecules3d![0]).toMatchObject({ atoms: [{ el: "O" }, { el: "H" }, { el: "H" }], energies: [-76.4], calc: { program: "Quanta", method: "M1" } });
  });

  it("is said to be what a plugin not added reads, naming it, as Open says it - nothing of it read", async () => {
    registerKinds([], MANIFESTS);
    const said = await structureInOutput(QUANTA, outputKindIn(QUANTA)!, "Pasted text").then(
      () => null,
      (e: unknown) => e,
    );
    // (named once, as given; the plugins that would read it each one Meno knows of that says it reads Quanta's output)
    expect(said).toBeInstanceOf(NotRead);
    expect((said as NotRead).message).toMatch(/^Pasted text \(Quanta output\): .+ would read it\.$/);
    expect([...(said as NotRead).suggest].sort()).toEqual(MANIFESTS.filter((m) => m.reads.includes("quanta")).map((m) => m.id).sort());
  });
});
