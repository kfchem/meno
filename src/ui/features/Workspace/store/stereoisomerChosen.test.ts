/**
 * Who tells which stereoisomer each molecule in 3D is, in the steps that ask it and in a join by hand (docs/PLUGINS.md, *Configurations*):
 * Meno, no plugin asked though one is there; or the plugin the chemist chose for it, first and alone (lib/roles/worker `filledByMeno`),
 * what it does not tell said by its name, and its keys never compared with Meno's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import { standing } from "../../../../lib/chem/geometries.fixtures";
import type { Configured } from "../../../../lib/roles/client";
import "../../../../testing/runsThere";
import { measured } from "../../../../testing/timeouts";
import type { Model, Molecule3D } from "./types";

const SKETCHKIT = { id: "sketchkit", name: "Sketchkit", version: "1.2.0", profile: "sketchkit" } as unknown as PythonPlugin;
const ONE: Configured = { elements: [], key: "one" };
const there = vi.hoisted(() => ({ asked: [] as number[], answer: (() => []) as (blocks: string[]) => unknown[], byMeno: 0 }));
vi.mock("../../../../lib/calc/catalog", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/catalog")>()),
  pluginsFilling: (role: string) => (role === "configurations" ? [SKETCHKIT] : []),
}));
vi.mock("../../../../lib/plugins/process", async (actual) => {
  const chem = {
    request: async (op: string, { molblocks }: { molblocks: string[] }) => {
      if (op !== "configurations") throw new Error(`no ${op} here`);
      there.asked.push(molblocks.length);
      return { molecules: there.answer(molblocks) };
    },
  };
  return { ...(await actual<typeof import("../../../../lib/plugins/process")>()), workerRunning: () => true, workerOf: async () => ({ version: "1.2.0", chem }) };
});
vi.mock("../workflow/stereoOff", async (actual) => {
  const real = await actual<typeof import("../workflow/stereoOff")>();
  return { ...real, stereoRead: (asked: Parameters<typeof real.stereoRead>[0]) => ((there.byMeno += asked.length), real.stereoRead(asked)) };
});

const { ChemRefusal, ChemTimeout } = await import("../../../../lib/roles/errors");
const { useAppSettings } = await import("../../../../lib/settings/appSettings");
const { connectStoreToDocument, createEditorStore } = await import(".");
const { createWorkspaceDocument } = await import("../document");
const { notOneCompound } = await import("../utils/asConformers");
const { signatureOf } = await import("../utils/drawnLink");
const { drawnFromSmiles } = await import("../utils/smilesDrawn");
const { forgetStereo, perceiveStereo } = await import("../workflow/configurations");
const { askerFor } = await import("../workflow/configurationsAsker");
const { setEntries } = await import("../workflow/entries");
const { runMeno } = await import("../workflow/meno");

const choose = (roles: Record<string, string>, removed: string[] = []) => useAppSettings.setState((s) => ({ ...s, plugins: { ...s.plugins, roles, removed } }));

type Solid = Pick<Molecule3D, "atoms" | "bonds">;
const butanol = standing("CC[C@H](C)O");
/** A molecule on the page, `off` ångströms of its first atom away from how it stands, or its mirror image. */
const placed = (id: number, { atoms, bonds }: Solid, off = 0, hand: 1 | -1 = 1): Molecule3D => ({
  id,
  atoms: atoms.map((a, i) => ({ ...a, x: a.x + (i ? 0 : off), z: hand * a.z })),
  bonds: bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order })),
  at: { x: 20 * id, y: 0 },
});

/** What a step of `kind` says of these, run on a page of its own. */
async function run(kind: "as-conformers" | "duplicates" | "populations", ms: readonly Molecule3D[], options = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  doc.edit("add", (d) => ({ ...d, molecules3d: [...ms], nextMolecule3dId: 100 }));
  const set = st().addSet({ x0: -10, y0: -20, x1: 190, y1: 20 });
  const step = st().addStep(kind, "meno", 220, 0);
  st().updateStep(step, { options });
  st().connect({ set }, step);
  await st().runStep(step);
  const { ok, said } = doc.getState().steps!.find((s) => s.id === step)!.ran!;
  return { ok, said };
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  Object.assign(there, { asked: [], answer: (blocks: string[]) => blocks.map(() => ONE), byMeno: 0 });
});
afterEach(() => {
  choose({});
  forgetStereo();
});

describe("where nobody chose a plugin for it", () => {
  it("is told by Meno, the plugin that could never asked, and nothing said of who", async () => {
    expect(await run("as-conformers", [placed(1, butanol), placed(2, butanol, 0.05), placed(3, butanol, 0, -1)])).toEqual({ ok: true, said: "2 compounds \u00b7 3" });
    expect([there.asked, there.byMeno]).toEqual([[], 3]);
  });

  it("is so too where the one chosen was taken away: the choice stays, and holds again when it is back", async () => {
    choose({ configurations: "sketchkit" }, ["sketchkit"]);
    expect("read" in askerFor()).toBe(true);
    choose({ configurations: "sketchkit" });
    expect(askerFor()).toMatchObject({ plugin: "sketchkit", name: "Sketchkit", version: "1.2.0" });
  });
});

describe("where the chemist chose a plugin for it", () => {
  beforeEach(() => choose({ configurations: "sketchkit" }));

  it("asks it alone, first, in each step that needs it and in a join by hand; and the step says who told", async () => {
    // (it keys one compound's two conformers apart, where to Meno they are one: its answer is the one taken)
    there.answer = (blocks) => blocks.map((_b, i) => ({ elements: [], key: `${i}` }));
    const two = [placed(1, butanol), placed(2, butanol, 0.05)];
    expect(await run("as-conformers", two)).toEqual({ ok: true, said: "2 compounds \u00b7 2 \u00b7 stereoisomers told apart by Sketchkit" });
    expect(there.asked).toEqual([2]);
    forgetStereo();
    expect(await notOneCompound(two, askerFor())).toBe("Not joined as conformers: the selected molecules are not all the same stereoisomer.");
    forgetStereo();
    expect((await run("duplicates", two, { mirrors: "counted" })).said).toMatch(/ \u00b7 stereoisomers told apart by Sketchkit$/);
    forgetStereo();
    await run("populations", [{ ...two[0], frames: [two[1].atoms.flatMap((a) => [a.x, a.y, a.z])], conformerSet: true }]);
    expect(there.asked).toEqual([2, 2, 2, 2]);
    // (a step that does not go by it asks nobody, and names nobody)
    forgetStereo();
    expect((await run("duplicates", two, { mirrors: "apart" })).said).not.toMatch(/Sketchkit/);
    expect([there.asked.length, there.byMeno]).toEqual([4, 0]);
  });

  it("says what it could not do by its name, and Meno's answer is not put in its place", async () => {
    const two = [placed(1, butanol), placed(2, butanol, 0.05)];
    const said = async () => {
      forgetStereo();
      return [(await run("as-conformers", two)).said, await notOneCompound(two, askerFor())];
    };
    const step = "Which stereoisomer entry 1 is is not known: ";
    const join = "Not joined as conformers: the stereoisomer of one of the selected molecules could not be worked out. ";
    there.answer = (blocks) => blocks.map(() => ({ error: "valence of atom 4 not known" }));
    expect(await said()).toEqual([`${step}Sketchkit: valence of atom 4 not known`, `${join}Sketchkit: valence of atom 4 not known.`]);
    // (an interpreter's lines are no words)
    there.answer = (blocks) => blocks.map(() => ({ error: "Traceback:\n  File /made/up/worker.py" }));
    expect(await said()).toEqual([`${step}Sketchkit could not read this molecule`, `${join}Sketchkit could not read this molecule.`]);
    there.answer = () => {
      throw new ChemRefusal("no molecule given");
    };
    expect(await said()).toEqual([`${step}Sketchkit: no molecule given`, `${join}Sketchkit: no molecule given.`]);
    there.answer = () => {
      throw new ChemTimeout("held");
    };
    expect(await said()).toEqual([`${step}Sketchkit did not answer. Try again.`, `${join}Sketchkit did not answer. Try again.`]);
    there.answer = () => [];
    expect(await said()).toEqual([`${step}Sketchkit gave no answer for this molecule`, `${join}Sketchkit gave no answer for this molecule.`]);
    expect(there.byMeno).toBe(0);
  });
});

describe("where the choice changes", () => {
  it("keeps with each entry who told it until it is asked of again, and then all are told by the one chosen, one asked once", async () => {
    const [one, two, three] = [placed(1, butanol), placed(2, butanol, 0.05), placed(3, butanol, 0.1)];
    const tellers = (ms: Molecule3D[]) => setEntries(ms, "molecules").map(({ stereo }) => (stereo?.perceived ? (stereo.name ?? stereo.by.plugin) : null));
    await perceiveStereo(setEntries([one, two], "molecules"), askerFor());
    choose({ configurations: "sketchkit" });
    expect(tellers([one, two, three])).toEqual(["meno", "meno", null]);
    await perceiveStereo(setEntries([two, three], "molecules"), askerFor());
    expect([tellers([one, two, three]), there.asked]).toEqual([["meno", "Sketchkit", "Sketchkit"], [2]]);
    await perceiveStereo(setEntries([one, two, three], "molecules"), askerFor());
    expect([tellers([one, two, three]), there.asked]).toEqual([["Sketchkit", "Sketchkit", "Sketchkit"], [2, 1]]);
    // (back to Meno: what it had told is known still)
    choose({});
    await perceiveStereo(setEntries([one, two, three], "molecules"), askerFor());
    expect([tellers([one, two, three]), there.byMeno]).toEqual([["meno", "meno", "meno"], 3]);
  });

  it("compares no key of one with a key of the other: a step that finds two tellers says so, and does nothing", async () => {
    const [one, two] = [placed(1, butanol), placed(2, butanol, 0.05)];
    await perceiveStereo(setEntries([one], "molecules"), askerFor());
    choose({ configurations: "sketchkit" });
    await perceiveStereo(setEntries([two], "molecules"), askerFor());
    const entries = setEntries([one, two], "molecules");
    const said = "Which stereoisomer each entry is was told by Meno and by Sketchkit, which are not compared: run it again";
    for (const [kind, options] of [["as-conformers", {}], ["duplicates", { mirrors: "counted" }], ["populations", {}]] as const) expect(runMeno(kind, entries, "molecules", options)).toEqual({ ok: false, said });
    expect(runMeno("duplicates", entries, "molecules", { mirrors: "apart" }).ok).toBe(true);
  });
});

describe("what the plugin chosen does not tell", () => {
  const BINOL = "Oc1ccc2ccccc2c1-c1c(O)ccc2ccccc12";
  const flat = drawnFromSmiles(BINOL);
  const wedged = (): Model => {
    const at = flat.atoms[10].id;
    const ring = flat.bonds.find((b) => b.order === 1 && [b.a, b.b].includes(at) && ![b.a, b.b].includes(flat.atoms[11].id))!;
    return { ...flat, bonds: flat.bonds.map((b) => (b === ring ? { ...b, a: at, b: b.a === at ? b.b : b.a, stereo: "up" as const } : b)) };
  };
  const solid = standing(BINOL);
  const binol = (id: number, drawing: Model): Molecule3D => {
    const ids = solid.atoms.map((a, i) => (a.el === "H" ? null : flat.atoms[i].id));
    return { ...placed(id, solid, 0.05 * id), drawnFrom: ids, drawnAs: signatureOf(drawing, ids.filter((x) => x != null)) };
  };
  /** Four or six ends round a metal, each on an axis: x, y, then z. */
  const complex = (id: number, metal: string, ends: string[]): Molecule3D => {
    const places = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const at = (k: number, x: number) => (k === 0 && x === 2 ? 0.02 * id : 0) + 2.2 * places[k][x];
    return placed(id, { atoms: [{ el: metal, x: 0, y: 0, z: 0 }, ...ends.map((el, k) => ({ el, x: at(k, 0), y: at(k, 1), z: at(k, 2) }))], bonds: ends.map((_, k) => ({ a1: 0, a2: k + 1, order: 1 })) });
  };
  const told = async (make: (id: number) => Molecule3D) => {
    forgetStereo();
    return run("as-conformers", [make(1), make(2)]);
  };
  beforeEach(() => choose({ configurations: "sketchkit" }));

  it("is said by its name: a biaryl's axis its drawing states, an allene, a metal's arrangement - Meno's key put in for none", async () => {
    const untold = (what: string) => ({ ok: false, said: `Which stereoisomer entry 1 is is not known: Sketchkit does not tell ${what}` });
    const axis = "which way an axis is turned, an allene's or a biaryl's";
    expect(await told((id) => binol(id, wedged()))).toEqual(untold(axis));
    const allene = standing("CC=C=CC");
    expect(await told((id) => placed(id, allene, 0.01 * id))).toEqual(untold(axis));
    // (its two double bonds named as if each were E or Z by itself: the axis is what is not told)
    const silent = there.answer;
    there.answer = (blocks) => blocks.map(() => ({ elements: [{ kind: "double", atoms: [1, 2], specified: false }, { kind: "double", atoms: [2, 3], specified: false }], key: "one" }));
    expect(await told((id) => placed(id, allene, 0.01 * id))).toEqual(untold(axis));
    there.answer = silent;
    expect(await told((id) => complex(id, "Pt", ["Cl", "Cl", "N", "N"]))).toEqual(untold("how the groups round an atom stand"));
    expect(await told((id) => complex(id, "Co", ["F", "Cl", "Br", "I", "N", "O"]))).toEqual(untold("how the groups round an atom stand"));
    expect(await notOneCompound([complex(1, "Pt", ["Cl", "Cl", "N", "N"]), complex(2, "Pt", ["Cl", "Cl", "N", "N"])], askerFor())).toBe("Not joined as conformers: in one of the selected molecules, Sketchkit does not tell how the groups round an atom stand.");
    expect(there.byMeno).toBe(0);
  }, measured(400));

  it("is nothing where there is nothing to tell: an axis its drawing does not state, named by the plugin or not, a metal whose donors stand one way", async () => {
    const all = { ok: true, said: "1 compound \u00b7 2 \u00b7 stereoisomers told apart by Sketchkit" };
    expect(await told((id) => binol(id, flat))).toEqual(all);
    expect(await told((id) => complex(id, "Pt", ["Cl", "Cl", "Cl", "Br"]))).toEqual(all);
    expect(await told((id) => complex(id, "Co", ["Cl", "Cl", "Cl", "Cl", "Cl", "Cl"]))).toEqual(all);
    there.answer = (blocks) => blocks.map(() => ({ elements: [{ kind: "axis", atoms: [10, 11], specified: false }], key: "one" }));
    expect(await told((id) => binol(id, flat))).toEqual(all);
    expect((await told((id) => binol(id, wedged()))).ok).toBe(false);
  }, measured(400));

  it("is not said of what it does tell: the metal it names, given", async () => {
    there.answer = (blocks) => blocks.map(() => ({ elements: [{ kind: "other", atoms: [0], specified: true }], key: "cis" }));
    expect((await told((id) => complex(id, "Pt", ["Cl", "Cl", "N", "N"]))).ok).toBe(true);
  });
});
