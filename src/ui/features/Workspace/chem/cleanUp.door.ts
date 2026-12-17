// The one door (chem/cleanUp `drawnAfresh`): a structure placed is drawn as the Clean-up key draws it, by whichever path it comes.
// Run by `npm run layout-one-door` (scripts/layout/vitest.door.config.ts), never by the whole test run, whose files end in .test.ts;
// it fails - the command exits non-zero - where any check fails, one line for each structure that does, with its largest move in bonds.
//
// The seed: Meno's own SMILES reader, its reading laid out by the door once, as a SMILES typed or pasted is drawn (chem/fromSmiles
// `structureFromSmiles`), with no plugin at hand. From 3D, the plugin stood in for by testdata/flatSeed (`seedIn3d`: the engine's flat drawing of the SMILES).
//
// Two drawings are the same (testdata/oneDrawing `apart`) where, on the atoms both hold by id, one translation - their middles' -
// brings each to within a millionth of a bond of where the other has it; each wedge and hashes is on the same bond, from the same end;
// each atom has the same depth (a sugar drawn as a chair in one is so in the other); and each centre has the same H drawn as an atom.
// Labels - groups written by name - and the atoms they hide are not compared.
//
// The checks, each of the structures below (P, a structure placed: as a SMILES typed into Quick Add or pasted is put down):
//   G1  P, then the key: the same as P.
//   G2  the key pressed a second time: nothing moves.
//   G3  P placed again, from itself: the same as P.
//   G4  the same structure drawn from 3D (make3d `formulaOf`, the plugin's flat drawing as its drawing): the same as P.
//   G5  the same SMILES put by a conversation (conversation/change `planStructure`, Meno's own reading): the same as P.
//   G6  a ring by its size (utils/quickAddSmiles `layRing`), three to eight: the same as the ring placed from its SMILES.
//   G7  P, then Clean up with options, Labels Drawn out: the same as P, every atom of it (lib/chem/cleanUpOptions).
//   G8  P, then Clean up with options, Chairs Flat: no atom of a sugar unit's ring in depth; a structure with no sugar unit, the same
//       as the key draws it (a ring system the engine draws in perspective, a cage, stays so: Chairs is about sugars).
//   G9  P, then Clean up with options, Labels Written by name, and again: nothing moves the second time; two atoms or more stay drawn.
//   G10 the key's drawing of P, then Labels Kept as written: every label it has stays, by id, in its words, and no other is written.
//   G11 the key's drawing of P, then Labels Drawn out - its labels on the page drawn out and judged: the same as P, as many atoms.
//   G12 P, then Labels Written by name, alkyls drawn, and again - asked both ways, as G7 to G11 below: nothing moves the second time;
//       two atoms or more stay drawn; no alkyl written on a carbon.
//   For G7 to G11 the record is asked both ways - the screen's picks (cleanUpChoices `askedOf`) and the form a conversation gives, read
//   (`optionsRead` of its JSON) - and the two must be one record, before it is laid out once.
// The structures: the layout bench (scripts/layout/molecules.json and heldout.json) as their SMILES give them, G1 to G11; and again
// without their @ marks - a structure whose stereocentres its text leaves open, as a chemist often types one - aconitine first: G1, G2,
// G3, G5 (from 3D every centre is given). Paclitaxel has its own line, both ways. The bench's metals (organometallics.json): each drawn
// from its label as Quick Add draws one (utils/quickAddSmiles `namedDrawn`, a group drawn out - not through the door), then placed as a
// structure through the door: G2 and G3; one the layout refuses is left as it came, as placement leaves it, and named.
// Left out: halichondrin B - the seed's flat drawing puts two of its atoms 0.03 of a bond apart, which no placement is asked to mend.
//
// Not through the door, each for its reason (docs/LAYOUT-2D.md, *A structure from a plugin*): Clean-up of part of a structure (it
// lays out what is selected, the rest held); a conversation's rewrite of a structure (its atoms kept where they were); a file read
// without coordinates (lib/io unplaced: laid out once as it is read, before anything is placed); a group drawn out onto its bond (a
// label written, or Quick Add's group); "Draw as chair" (a projection, not a layout).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import { optionsRead, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { elementOf } from "../../../../lib/chem/elements";
import { styleOf } from "../../../../lib/chem/style";
import { askedOf } from "../cleanUpChoices";
import { planStructure } from "../conversation/change";
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { layRing, namedDrawn } from "../utils/quickAddSmiles";
import { cleanUp, CleanUpRefused, laidOut } from "./cleanUp";
import { sugarRingAtoms } from "./cleanUpRows";
import { nextFree } from "./engineLayout";
import { structureFromSmiles, withoutStereoOpen } from "./fromSmiles";
import { formulaOf } from "./make3d";
import { seedIn3d } from "./testdata/flatSeed";
import { apart, same, type Apart } from "./testdata/oneDrawing";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const read = (f: string) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string; label?: string }[];
const LEFT_OUT = new Map([["Halichondrin B", "the seed's flat drawing puts two of its atoms 0.03 of a bond apart"]]);
const bench = [...read("molecules.json"), ...read("heldout.json")].filter((m) => m.smiles && !LEFT_OUT.has(m.name)) as { name: string; smiles: string }[];
const open = [...bench.filter((m) => m.name === "Aconitine"), ...bench.filter((m) => m.name !== "Aconitine")]
  .filter((m) => m.smiles.includes("@"))
  .map((m) => ({ name: m.name, smiles: m.smiles.replace(/@+/g, "") }));
const metals = read("organometallics.json").filter((m) => m.label) as { name: string; label: string }[];
const style = styleOf(createWorkspaceDocument().getState().style);
// (a conversation's frame with room for any structure of the bench: what is looked at is its drawing, not where it finds room)
const ROOMY = { frame: { x0: -500, y0: -500, x1: 500, y1: 500 } } as Parameters<typeof planStructure>[1];

/** A canvas holding `m`, as a workspace tab is put together. */
function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

/** `m` after the Clean-up key - or one Clean-up asked `options` - every structure on its canvas: as it is left where it refuses some. */
async function keyed(m: Model, options?: CleanUpOptions): Promise<Model> {
  const store = canvas(m);
  try {
    await cleanUp(store, null, options);
  } catch (e) {
    if (!(e instanceof CleanUpRefused)) throw e;
  }
  return store.getState().model;
}

/** `smiles` placed, as Quick Add or a paste puts it down. */
async function placed(smiles: string): Promise<Model> {
  return withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
}

/** `smiles`'s structure drawn from 3D, the plugin's flat drawing of it standing for the plugin's drawing of the molecule. */
async function from3d(smiles: string): Promise<Model> {
  const { molecule, chem } = await seedIn3d(smiles);
  return (await formulaOf(chem as never, molecule as never, 0, style)).model;
}

/** `smiles` put by a conversation on an empty page. */
async function conversed(smiles: string): Promise<Model | string> {
  const r = await planStructure(emptyWorkspaceDocument(), ROOMY, smiles);
  return r.ok ? r.plan : r.why;
}

const fails: Record<string, string[]> = {};
const counted: Record<string, number> = {};
const lines: string[] = [];
const asCame: string[] = [];
const sugared: string[] = [];

/** The labels of a drawing - groups written by name - by id, each with its words. */
const labelsOf = (m: Model) => m.atoms.filter((a) => a.el !== "*" && !elementOf(a.el)).map((a) => `${a.id} ${a.el}`).sort();

/** The labels of a drawing that stand for an alkyl - carbons alone, by single bonds, in no ring - written on a carbon, by id. */
function alkylsOnCarbon(m: Model): string[] {
  const el = new Map(m.atoms.map((a) => [a.id, a.el]));
  const alkyl = (label: string) => {
    const s = abbreviationStructure(label);
    const heavy = new Set(s?.atoms.flatMap((a, i) => (a.el === "H" || a.el === "*" ? [] : [i])) ?? []);
    const bonds = s?.bonds.filter((b) => heavy.has(b.a1) && heavy.has(b.a2)) ?? [];
    return heavy.size > 0 && [...heavy].every((i) => s!.atoms[i].el === "C") && bonds.every((b) => (b.order ?? 1) === 1) && bonds.length === heavy.size - 1;
  };
  const onCarbon = (id: number) => m.bonds.some((b) => (b.a === id && el.get(b.b) === "C") || (b.b === id && el.get(b.a) === "C"));
  return m.atoms.filter((a) => !elementOf(a.el) && a.el !== "*" && alkyl(a.el) && onCarbon(a.id)).map((a) => `${a.id} ${a.el}`);
}

/** One check of one structure: counted, and, where it fails, its line. */
function check(g: string, name: string, d: Apart | string) {
  counted[g] = (counted[g] ?? 0) + 1;
  if (typeof d === "string") (fails[g] ??= []).push(`${g} ${name}: ${d}`);
  else if (!same(d)) (fails[g] ??= []).push(`${g} ${name}: largest move ${d.move.toFixed(3)} bonds (atom ${d.worst})${d.marks.length ? `; ${d.marks.slice(0, 4).join(", ")}` : ""}`);
}

/**
 * `P` after one Clean-up with options asked `json`, as a conversation gives it and as the screen's picks ask it - one record, else
 * said - judged by `judge`.
 */
async function asked(P: Model, json: string, judge: (X: Model) => Apart | string | Promise<Apart | string>): Promise<Apart | string> {
  const X = await askedOnce(P, json);
  return typeof X === "string" ? X : judge(X);
}

/** `P` after one Clean-up with options asked `json`, both ways one record (`asked`) - else why not. */
async function askedOnce(P: Model, json: string): Promise<Model | string> {
  const form = optionsRead(JSON.parse(json));
  if (!form.ok) return `refused: ${form.why}`;
  const screen = askedOf(JSON.parse(json));
  if (JSON.stringify(screen) !== JSON.stringify(form.options)) return `the screen asks ${JSON.stringify(screen)}, the form ${JSON.stringify(form.options)}`;
  return keyed(P, form.options);
}

/** The checks of one bench structure, `form` its SMILES as given or without its @ marks. */
async function structure(name: string, smiles: string, form: "given" | "open") {
  const label = `${name} (${form})`;
  const P = await placed(smiles).catch((e: unknown) => `not placed: ${String(e).slice(0, 120)}`);
  if (typeof P === "string") {
    for (const g of ["G1", "G2", "G3", "G5", ...(form === "given" ? ["G4"] : [])]) check(`${g} ${form}`, label, P);
    return;
  }
  const K = await keyed(P);
  const d1 = apart(P, K);
  check(`G1 ${form}`, label, d1);
  check(`G2 ${form}`, label, apart(K, await keyed(K)));
  check(`G3 ${form}`, label, apart(P, await laidOut(P, style)));
  const c = await conversed(smiles);
  check(`G5 ${form}`, label, typeof c === "string" ? `refused: ${c}` : apart(P, c));
  if (form === "given") {
    check("G4 given", label, apart(P, await from3d(smiles)));
    check("G7 given", label, await asked(P, '{"labels": "drawnOut"}', (X) => (X.atoms.length === P.atoms.length ? apart(P, X) : `${X.atoms.length} atoms, placed ${P.atoms.length}`)));
    check("G8 given", label, await asked(P, '{"chairs": "flat"}', (X) => {
      const ring = sugarRingAtoms(X);
      if (!ring.size) return apart(K, X);
      sugared.push(name);
      const deep = X.atoms.filter((a) => ring.has(a.id) && a.z != null).length;
      return deep ? `${deep} atoms of its sugar rings in depth` : { shared: X.atoms.length, move: 0, worst: null, marks: [] };
    }));
    const BY_NAME = '{"labels": "byName"}';
    check("G9 given", label, await asked(P, BY_NAME, async (X) => {
      const drawn = X.atoms.filter((a) => elementOf(a.el) && a.el !== "H").length;
      return drawn < 2 ? `${drawn} atoms left drawn` : asked(X, BY_NAME, (Y) => apart(X, Y));
    }));
    check("G10 given", label, await asked(K, '{"labels": "kept"}', (X) => {
      const [was, now] = [labelsOf(K), labelsOf(X)];
      return JSON.stringify(was) === JSON.stringify(now) ? apart(X, X) : `labels ${was.join(", ")} became ${now.join(", ")}`;
    }));
    check("G11 given", label, await asked(K, '{"labels": "drawnOut"}', (X) => (X.atoms.length === P.atoms.length ? apart(P, X) : `${X.atoms.length} atoms, placed ${P.atoms.length}`)));
    const ALKYLS_DRAWN = '{"labels": "byNameAlkylsDrawn"}';
    check("G12 given", label, await asked(P, ALKYLS_DRAWN, async (X) => {
      const [drawn, on] = [X.atoms.filter((a) => elementOf(a.el) && a.el !== "H").length, alkylsOnCarbon(X)];
      return drawn < 2 ? `${drawn} atoms left drawn` : on.length ? `an alkyl written on a carbon: ${on.join(", ")}` : asked(X, ALKYLS_DRAWN, (Y) => apart(X, Y));
    }));
  }
  if (name === "Paclitaxel") lines.push(`Paclitaxel (${form}): placed ${P.atoms.length} atoms, after the key ${K.atoms.length}; G1 largest move ${d1.move.toFixed(6)} bonds, ${d1.marks.length} marks`);
}

describe("one door: a structure placed is drawn as the Clean-up key draws it", () => {
  it("on every structure of the bench, and again without their @ marks", async () => {
    for (const m of bench) await structure(m.name, m.smiles, "given");
    for (const m of open) await structure(m.name, m.smiles, "open");
    for (const m of metals) {
      // (placed: where the layout refuses it, left as it came, as placement leaves it - chem/fromSmiles, chem/make3d - and said so)
      const place = (d: Model, at: string) =>
        laidOut(d, style).catch((e: unknown) => {
          asCame.push(`${m.name}, ${at}: ${e instanceof Error ? e.message : String(e)}`);
          return d;
        });
      const P = await place(namedDrawn(m.label), "placed");
      const K = await keyed(P);
      check("G2 metals", m.name, apart(K, await keyed(K)));
      check("G3 metals", m.name, apart(P, await place(P, "placed again")));
    }
    for (let n = 3; n <= 8; n++) {
      const ring = await layRing(n, createWorkspaceDocument().getState().style);
      check("G6", `ring of ${n}`, apart(await placed(`C1${"C".repeat(n - 1)}1`), ring));
    }
    const said = [
      ...Object.keys(counted).map((g) => `${g}: ${fails[g]?.length ?? 0} of ${counted[g]} differ`),
      ...lines,
      `G8 given: ${sugared.length} with a sugar unit (${sugared.join(", ")})`,
      ...[...LEFT_OUT].map(([name, why]) => `left out: ${name} - ${why}`),
      ...asCame.map((s) => `metal left as it came, the layout refusing it: ${s}`),
      ...Object.values(fails).flat(),
    ];
    console.log(said.join("\n"));
    expect(Object.values(fails).flat(), said.join("\n")).toEqual([]);
  });
});
