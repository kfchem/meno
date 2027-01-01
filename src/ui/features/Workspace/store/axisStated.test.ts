/**
 * A biaryl's two hands in the steps that ask which stereoisomer each molecule in 3D is, and in a join by hand: told apart where the
 * drawing each was made from states the axis, one compound where it does not, or where there is no drawing (docs/PLUGINS.md,
 * *Configurations*). BINOL, read by Meno itself.
 */
import { afterEach, describe, expect, it } from "vitest";
import { standing } from "../../../../lib/chem/geometries.fixtures";
import "../../../../testing/runsThere";
import { measured } from "../../../../testing/timeouts";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { JOIN_REFUSED, notOneCompound } from "../utils/asConformers";
import { axesStated, signatureOf } from "../utils/drawnLink";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { forgetStereo } from "../workflow/configurations";
import { askerFor } from "../workflow/configurationsAsker";
import { setEntries, setMolecules } from "../workflow/entries";
import { resultOf } from "../workflow/flow";
import type { Model, Molecule3D } from "./types";

const BINOL = "Oc1ccc2ccccc2c1-c1c(O)ccc2ccccc12";
/** The two atoms of the bond between its rings, by their places in the SMILES. */
const AXIS: [number, number] = [10, 11];
const flat = drawnFromSmiles(BINOL);
/** Drawn with its axis: a wedge, or hashes, on a ring bond from one end of it. */
const wedged = (stereo: "up" | "down"): Model => {
  const at = flat.atoms[AXIS[0]].id;
  const ring = flat.bonds.find((b) => b.order === 1 && [b.a, b.b].includes(at) && ![b.a, b.b].includes(flat.atoms[AXIS[1]].id))!;
  return { ...flat, bonds: flat.bonds.map((b) => (b === ring ? { ...b, a: at, b: b.a === at ? b.b : b.a, stereo } : b)) };
};

const solid = standing(BINOL);
/** BINOL in 3D, or its mirror image, shaken a little by `off`, made from `drawing` or from none. */
const binol = (id: number, hand: 1 | -1, drawing: Model | null, off = 0): Molecule3D => {
  const ids = solid.atoms.map((a, i) => (a.el === "H" ? null : flat.atoms[i].id));
  return {
    id,
    atoms: solid.atoms.map((a, i) => ({ el: a.el, x: a.x + (i ? 0 : off), y: a.y, z: hand * a.z })),
    bonds: solid.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order })),
    at: { x: 20 * id, y: 0 },
    ...(drawing ? { drawnFrom: ids, drawnAs: signatureOf(drawing, ids.filter((x) => x != null)) } : {}),
  };
};

/** What a step of `kind` makes of these: its line, and each exit entry's compound and degeneracy. */
async function run(kind: "as-conformers" | "duplicates", ms: readonly Molecule3D[], options = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  doc.edit("add", (d) => ({ ...d, molecules3d: [...ms], nextMolecule3dId: 100 }));
  const set = st().addSet({ x0: -10, y0: -20, x1: 90, y1: 20 });
  const step = st().addStep(kind, "meno", 120, 0);
  st().updateStep(step, { options });
  st().connect({ set }, step);
  await st().runStep(step);
  const { ok, said } = doc.getState().steps!.find((s) => s.id === step)!.ran!;
  const out = resultOf(doc.getState(), step, "out");
  const entries = out ? setEntries(setMolecules(doc.getState(), out), kind === "duplicates" ? "molecules" : "conformers") : [];
  return { ok, said, compounds: new Set(entries.map((e) => e.compound)).size, degeneracies: entries.map((e) => e.degeneracy ?? 1) };
}

afterEach(forgetStereo);

describe("a biaryl's two hands", () => {
  it("has the axis its drawing states by the molecule's own atoms, and none of a drawing that states none", () => {
    expect(solid.atoms.slice(0, flat.atoms.length).map((a) => a.el)).toEqual(flat.atoms.map((a) => a.el));
    expect((["up", "down"] as const).map((way) => axesStated(binol(1, 1, wedged(way))))).toEqual([[AXIS], [AXIS]]);
    expect([axesStated(binol(1, 1, flat)), axesStated(binol(1, 1, null))]).toEqual([[], []]);
    // (the atom at one end of it not drawn: under a label, say)
    const m = binol(1, 1, wedged("up"));
    expect(axesStated({ ...m, drawnFrom: m.drawnFrom!.map((id, i) => (i === AXIS[0] ? null : id)) })).toEqual([]);
  });

  it("are two compounds as conformers where the drawing states the axis, and one where it does not or there is none", async () => {
    const [up, down] = [wedged("up"), wedged("down")];
    expect(await run("as-conformers", [binol(1, 1, up), binol(2, -1, down), binol(3, 1, up, 0.05)])).toMatchObject({ ok: true, said: "2 compounds \u00b7 3", compounds: 2 });
    // (read from where each one's atoms are: one that has gone over to the other hand is not taken for the hand drawn)
    expect(await run("as-conformers", [binol(1, 1, up), binol(2, -1, up)])).toMatchObject({ ok: true, compounds: 2 });
    for (const drawing of [flat, null]) expect(await run("as-conformers", [binol(1, 1, drawing), binol(2, -1, drawing)])).toMatchObject({ ok: true, said: "1 compound \u00b7 2", compounds: 1 });
  }, measured(310));

  it("are joined by hand as conformers only where no drawing states the axis", async () => {
    expect(await notOneCompound([binol(1, 1, wedged("up")), binol(2, -1, wedged("down"))], askerFor())).toBe(JOIN_REFUSED.stereoisomers);
    expect(await notOneCompound([binol(1, 1, wedged("up")), binol(2, 1, wedged("up"), 0.05)], askerFor())).toBeNull();
    expect(await notOneCompound([binol(1, 1, flat), binol(2, -1, flat)], askerFor())).toBeNull();
  });

  it("are each other's mirror image counted in only where no drawing states the axis", async () => {
    const counted = { mirrors: "counted" };
    expect(await run("duplicates", [binol(1, 1, flat)], counted)).toMatchObject({ ok: true, degeneracies: [2] });
    expect(await run("duplicates", [binol(1, 1, wedged("up"))], counted)).toMatchObject({ ok: true, degeneracies: [1] });
  });
});
