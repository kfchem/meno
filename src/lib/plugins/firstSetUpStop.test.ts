// Stop on the first start's card (found in review): the environment's set-up is ended, nothing more is done after any other step under way, and it is never taken up again.
import { beforeEach, describe, expect, it } from "vitest";
import { useNetwork } from "../net/network";
import { DEFAULT_APP_SETTINGS, useAppSettings } from "../settings/appSettings";
import type { Catalogue, CatalogueEntry } from "./catalogue";
import { filledOtherwise, setUpChemistry, stopFirstSetUp, useFirstSetUp, type FirstSetUpDeps } from "./firstSetUp";

const HEX = "a".repeat(64);
const ENTRY: CatalogueEntry = {
  id: "chem", version: "1.0.0", name: "chem plugin", licence: "BSD-3-Clause", contract: 1, systems: [], roles: ["smiles", "checks", "conformers"], kinds: [], reads: [], fileKinds: [],
  quotedTables: [], source: { url: "https://github.com/example/plugins/releases/download/chem-v1.0.0/chem-1.0.0.tar.gz", sha256: HEX, bytes: 52_000 }, manifestSha256: HEX,
};
const CATALOGUE: Catalogue = { schema: 1, issued: "2026-11-14T00:00:00Z", plugins: [ENTRY] };
const answered = () => useAppSettings.getState().plugins.firstSetUp;

describe("Stop pressed, and a plugin added meanwhile", () => {
  beforeEach(() => {
    useAppSettings.setState({ plugins: { ...DEFAULT_APP_SETTINGS.plugins } });
    useNetwork.setState({ offline: false, granted: [], asking: null });
    useFirstSetUp.setState({ phase: "none" });
  });

  it("Stop while the list is being fetched: the list is let come, and nothing more is got or set up", async () => {
    const got: string[] = [];
    const added: string[] = [];
    let release = () => {};
    const d: FirstSetUpDeps = {
      setUpBefore: async () => [],
      filledHere: () => false,
      here: () => [],
      allow: async () => true,
      list: () => new Promise((ok) => (release = () => ok({ catalogue: CATALOGUE }))),
      offered: () => CATALOGUE.plugins,
      get: async (e) => void got.push(e.id),
      plan: async () => ({ questions: [], files: 0, uses: [] }),
      add: async (e) => void added.push(e.id),
      stop: async () => {},
    };
    const going = setUpChemistry(d);
    await new Promise((ok) => setTimeout(ok, 0));
    stopFirstSetUp();
    release();
    await going;
    expect([got, added, useFirstSetUp.getState().phase, answered()]).toEqual([[], [], "none", "no"]);
  });

  /** What the card does with its environment's set-up going on until it is ended: `add` waits, and is refused as `stop` is asked. */
  const settingUp = (over: Partial<FirstSetUpDeps> = {}) => {
    const stopped: string[] = [];
    let refuse = (_: Error) => {};
    const d: FirstSetUpDeps = {
      setUpBefore: async () => [],
      filledHere: () => false,
      here: () => [],
      allow: async () => true,
      list: async () => ({ catalogue: CATALOGUE }),
      offered: () => CATALOGUE.plugins,
      get: async () => {},
      plan: async () => ({ questions: [], files: 0, uses: [] }),
      add: () => new Promise((_, no) => (refuse = no)),
      stop: async (e) => {
        stopped.push(e.id);
        refuse(new Error("its set-up was stopped."));
      },
      ...over,
    };
    return { d, stopped };
  };
  const till = async (what: () => boolean) => {
    for (let n = 0; n < 200 && !what(); n++) await new Promise((ok) => setTimeout(ok, 0));
    expect(what()).toBe(true);
  };
  const setting = () => {
    const now = useFirstSetUp.getState();
    return now.phase === "going" && now.step === "environment";
  };

  it("Stop while the environment is being set up ends that set-up: the card goes, nothing said to have failed, and it is not asked again", async () => {
    const { d, stopped } = settingUp();
    const going = setUpChemistry(d);
    await till(setting);
    await new Promise((ok) => setTimeout(ok, 0));
    expect(stopped).toEqual([]);
    stopFirstSetUp();
    await going;
    expect([stopped, useFirstSetUp.getState().phase, answered()]).toEqual([["chem"], "none", "no"]);
  });

  it("Stop just before the environment's set-up is begun: none is begun", async () => {
    const added: string[] = [];
    const { d } = settingUp({
      // (pressed as its leave is given for the environment, the last thing before it)
      allow: async (purposes) => {
        if (purposes.length === 0) stopFirstSetUp();
        return true;
      },
      add: async (e) => void added.push(e.id),
    });
    await setUpChemistry(d);
    expect([added, useFirstSetUp.getState().phase, answered()]).toEqual([[], "none", "no"]);
  });

  it("a set-up that ended before Stop ends nothing more", async () => {
    const { d, stopped } = settingUp({ add: async () => {} });
    await setUpChemistry(d);
    stopFirstSetUp();
    expect(stopped).toEqual([]);
  });

  it("a plugin that fills the role added meanwhile takes the card that still only asks away, and it is not asked again", () => {
    useFirstSetUp.setState({ phase: "offered" });
    filledOtherwise();
    expect([useFirstSetUp.getState().phase, answered()]).toEqual(["none", "done"]);
  });
});
