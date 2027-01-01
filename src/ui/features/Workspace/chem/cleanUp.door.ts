// The one door (chem/cleanUp `drawnAfresh`): a structure placed is drawn as the Clean-up key draws it, by whichever path it comes.
// Run by `npm run layout-one-door` (scripts/layout/vitest.door.config.ts), never by the whole test run, whose files end in .test.ts;
// it fails - the command exits non-zero - where any check fails, one line for each structure that does, with its largest move in bonds.
//
// The seed: Meno's own SMILES reader, its reading laid out by the door once, as a SMILES typed or pasted is drawn (chem/fromSmiles
// `structureFromSmiles`), with no plugin at hand. From 3D, the molecule is testdata/flatSeed's
// (`seedIn3d`: the engine's flat drawing of the SMILES, its atoms raised or sunk until each centre has its sense), no plugin at hand.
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
//   G4  the same structure drawn from 3D (make3d `formulaOf`): every atom where P has it. One whose wedges, depths or H alone differ
//       is not counted among those that fail, and is said apart.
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
//   W1  P turned a quarter turn by hand, then Clean up with options, Way round As it lies: each piece Clean-up lays out (a lone ion is
//       not one) the same as the key's drawing of it turned a quarter turn (chem/wayRound), where the screen offers As it lies - not for
//       a structure in perspective, which is counted.
//   W2  P, then Way round This bond level, and This bond upright, of its first bond between two atoms the key's drawing shows by
//       their element (not a label): that bond level (upright) within a millionth of a radian, its piece the same as the key's drawing
//       of it turned by the smaller turn that lays it so, and every other piece as the key draws it, where the screen offers it.
//   For W1 and W2 the screen's record is its row picked as the chemist picks it (cleanUpChoices `rowSet`, of the rows the screen lists
//   for that structure and bond - chem/cleanUpRows `cleanUpRowsAt`), and the form's the JSON a conversation gives naming the bond
//   (`{"wayRound": {"bond": "bond:12", "lies": "level"}}`), read; one record, laid out once.
//   H1  P, then Clean up with options, Hydrogens Fewer - asked both ways, each laid out: the screen's row picked as the chemist picks
//       it (`rowSet`, of the rows `cleanUpRowsAt` lists for P) and the JSON a conversation gives (`{"hydrogens": "fewer"}`), read
//       (`optionsRead`) - the two drawings the same, every atom, and every configuration of P read from it as P states it, nothing
//       lost (engineLayout `stereoOf`), where the screen offers the row - not for a structure with no stereocentre carrying an H, which is counted.
//   H2  the same with Hydrogens None: and each H still drawn at a centre marked as drawn though none was asked (utils/layoutMarks
//       `hKeptStands`) - how many, and on which structures, said.
//   P1  the same with Perspective Flat, where the screen offers the row - not for a structure with no bridged ring system, which is
//       counted: no atom of a bridged ring system left as part of a solid - or refused in the words for it, nothing moved: which, said.
//   R1  P turned a quarter turn by hand before an arrow, and P as placed after it - its ids moved on - the step's atom map pairing each
//       atom after the arrow with its own before it (testdata/reactionStep), then Clean up with options, Way round As it lies and
//       Reaction Alike across the arrow: what is after the arrow, piece by piece, the same as what is before it (chem/alikeAcross), where
//       the screen offers both - not for a structure in perspective, which is counted. Asked both ways, as W1.
//   S1  P, then Clean up with options, Shape Square - asked both ways, each laid out, as H1: the two drawings the same, every atom, every
//       bond as long as the key draws it, every configuration of P read from it as P states it, and asked again nothing moved, where the
//       screen offers the row - not for an atom alone or a cage alone, which is counted; one that comes no nearer a square is left as it
//       was both ways, and counted.
// The structures: the layout bench (scripts/layout/molecules.json and heldout.json) as their SMILES give them, G1 to G12, W1, W2, H1, H2, P1, R1, S1; and again
// without their @ marks - a structure whose stereocentres its text leaves open, as a chemist often types one - aconitine first: G1, G2,
// G3, G5 (from 3D every centre is given). Paclitaxel has its own line, both ways. The bench's metals (organometallics.json): each drawn
// from its label as Quick Add draws one (utils/quickAddSmiles `namedDrawn`, a group drawn out - not through the door), then placed as a
// structure through the door: G2 and G3; one the layout refuses is left as it came, as placement leaves it, and named.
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
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { optionsRead, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { elementOf } from "../../../../lib/chem/elements";
import { styleOf } from "../../../../lib/chem/style";
import { askedOf, rowSet, type Picks } from "../cleanUpChoices";
import { planStructure } from "../conversation/change";
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, Model } from "../store/types";
import { layRing, namedDrawn } from "../utils/quickAddSmiles";
import { cleanUp, laidOut } from "./cleanUp";
import { fragmentsOf, nextFree } from "./pieces";
import { CleanUpRefused } from "./cleanUpSaid";
import { cleanUpRowsAt, sugarRingAtoms } from "./cleanUpRows";
import { onNumbers } from "../utils/renumbered";
import { stereoOf } from "./stereoOf";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import { hKeptStands } from "../utils/layoutMarks";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { formulaOf } from "./make3d";
import { bridgedRingAtoms, NOT_DRAWN_FLAT } from "./perspectiveAsked";
import { noPlugin, seedIn3d } from "./testdata/flatSeed";
import { apart, NO_MOVE, same, type Apart } from "./testdata/oneDrawing";
import { heldMap, levelArrow } from "./testdata/reactionStep";
import { bondTurn } from "./wayRound";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const read = (f: string) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string; label?: string }[];
const bench = [...read("molecules.json"), ...read("heldout.json")].filter((m) => m.smiles) as { name: string; smiles: string }[];
const open = [...bench.filter((m) => m.name === "Aconitine"), ...bench.filter((m) => m.name !== "Aconitine")]
  .filter((m) => m.smiles.includes("@"))
  .map((m) => ({ name: m.name, smiles: m.smiles.replace(/@+/g, "") }));
const metals = read("organometallics.json").filter((m) => m.label) as { name: string; label: string }[];
const style = styleOf(createWorkspaceDocument().getState().style);
// (a conversation's frame with room for any structure of the bench: what is looked at is its drawing, not where it finds room)
const ROOMY = { frame: { x0: -500, y0: -500, x1: 500, y1: 500 } } as Parameters<typeof planStructure>[1];

/** A canvas holding `m` - and `arrows`, where some are given - as a workspace tab is put together. */
function canvas(m: Model, arrows: Arrow[] = []) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, arrows, nextId: Math.max(nextFree(m), ...arrows.map((a) => a.id + 1)) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

/** `m` after the Clean-up key - or one Clean-up asked `options` - every structure on its canvas (with `arrows`): as it is left where it refuses some. */
async function keyed(m: Model, options?: CleanUpOptions, arrows: Arrow[] = []): Promise<Model> {
  const store = canvas(m, arrows);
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

/** `smiles`'s structure drawn from 3D, each centre raised off the page as it says (`seedIn3d`), no plugin at hand. */
async function from3d(smiles: string): Promise<Model> {
  return (await formulaOf(noPlugin, seedIn3d(smiles), 0, style)).model;
}

/** `smiles` put by a conversation on an empty page. */
async function conversed(smiles: string): Promise<Model | string> {
  const r = await planStructure(emptyWorkspaceDocument(), ROOMY, smiles);
  return r.ok ? r.plan : r.why;
}

const fails: Record<string, string[]> = {};
const counted: Record<string, number> = {};
/** By its check, what has every atom in its place and is marked otherwise, where the check asks for the places alone (G4). */
const marked: Record<string, string[]> = {};
const lines: string[] = [];
const asCame: string[] = [];
const sugared: string[] = [];
const unturned: Record<string, string[]> = {};
const hKept: string[] = [];
const notFlat: string[] = [];
const unfolded: string[] = [];

/** The labels of a drawing - groups written by name - by id, each with its words. */
const labelsOf = (m: Model) => m.atoms.filter((a) => a.el !== "*" && !elementOf(a.el)).map((a) => `${a.id} ${a.el}`).sort();

/** The labels of a drawing that stand for a chain of carbons alone, in no ring - an alkyl, a vinyl, an allyl - written on a carbon, by id. */
function alkylsOnCarbon(m: Model): string[] {
  const el = new Map(m.atoms.map((a) => [a.id, a.el]));
  const alkyl = (label: string) => {
    const s = abbreviationStructure(label);
    const heavy = new Set(s?.atoms.flatMap((a, i) => (a.el === "H" || a.el === "*" ? [] : [i])) ?? []);
    const bonds = s?.bonds.filter((b) => heavy.has(b.a1) && heavy.has(b.a2)) ?? [];
    return heavy.size > 0 && [...heavy].every((i) => s!.atoms[i].el === "C") && bonds.length === heavy.size - 1;
  };
  const onCarbon = (id: number) => m.bonds.some((b) => (b.a === id && el.get(b.b) === "C") || (b.b === id && el.get(b.a) === "C"));
  return m.atoms.filter((a) => !elementOf(a.el) && a.el !== "*" && alkyl(a.el) && onCarbon(a.id)).map((a) => `${a.id} ${a.el}`);
}

/** One check of one structure: counted, and, where it fails, its line. */
function check(g: string, name: string, d: Apart | string) {
  counted[g] = (counted[g] ?? 0) + 1;
  if (typeof d === "string") (fails[g] ??= []).push(`${g} ${name}: ${d}`);
  else if (!same(d)) {
    const moves = d.move > NO_MOVE;
    const said = [moves ? `largest move ${d.move < 0.001 ? d.move.toExponential(1) : d.move.toFixed(3)} bonds (atom ${d.worst})` : "no atom moves", ...(d.marks.length ? [d.marks.slice(0, 4).join(", ")] : [])];
    ((!moves && g.startsWith("G4") ? marked : fails)[g] ??= []).push(`${g} ${name}: ${said.join("; ")}`);
  }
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

/** `m` turned about its middle by `rad` (anticlockwise), every atom, nothing else: as by hand. A quarter turn exactly, where asked. */
function turnedBy(m: Model, rad: number): Model {
  const [cx, cy] = [m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length];
  const [cos, sin] = rad === Math.PI / 2 ? [0, 1] : [Math.cos(rad), Math.sin(rad)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: cx + (a.x - cx) * cos - (a.y - cy) * sin, y: cy + (a.x - cx) * sin + (a.y - cy) * cos })) };
}

/** Each piece Clean-up lays out of `m` (`fragmentsOf`, a lone atom not one) turned about its own middle by `turn` of it. */
function piecesTurned(m: Model, turn: (piece: Set<number>) => number): Model {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  for (const piece of fragmentsOf(m, false)) {
    const t = turn(piece);
    if (t === 0) continue;
    const turned = turnedBy({ atoms: m.atoms.filter((a) => piece.has(a.id)), bonds: [] }, t);
    for (const a of turned.atoms) at.set(a.id, a);
  }
  return { ...m, atoms: m.atoms.map((a) => at.get(a.id)!) };
}

/** `apart` piece by piece (the pieces of `a` Clean-up lays out), each brought together by its own translation: a piece is laid out alone. */
function apartByPiece(a: Model, b: Model): Apart {
  const of = (m: Model, piece: Set<number>): Model => ({ ...m, atoms: m.atoms.filter((x) => piece.has(x.id)), bonds: m.bonds.filter((o) => piece.has(o.a) && piece.has(o.b)) });
  const out: Apart = { shared: 0, move: 0, worst: null, marks: [] };
  for (const piece of fragmentsOf(a, false)) {
    const d = apart(of(a, piece), of(b, piece));
    out.shared += d.shared;
    out.marks.push(...d.marks);
    if (d.move > out.move) [out.move, out.worst] = [d.move, d.worst];
  }
  return out;
}

/**
 * The record one Clean-up with options asks with *Way round* at `choice`, of `P` - opened on the bond `bond`, where one is named - as the
 * screen's row picked asks it and as the JSON `json` a conversation gives does: one record, else said; null where the screen does not
 * offer that choice there.
 */
function wayAsked(P: Model, choice: string, json: string, bond?: number): CleanUpOptions | string | null {
  const row = cleanUpRowsAt(P, null, bond != null ? { bond } : {}).find((r) => r.field === "wayRound");
  let picks: Picks = {};
  const option = row && rowSet(row, picks, (field, value) => (picks = { ...picks, [field]: value }), bond).options.find((o) => o.name === choice);
  if (!option) return null;
  option.pick();
  const form = optionsRead(JSON.parse(json));
  if (!form.ok) return `refused: ${form.why}`;
  const screen = askedOf(picks);
  return JSON.stringify(screen) === JSON.stringify(form.options) ? form.options : `the screen asks ${JSON.stringify(screen)}, the form ${JSON.stringify(form.options)}`;
}

/** How far the bond `id` of `m` lies from level (upright), in radians, either way along it. */
function offLying(m: Model, id: number, lies: "level" | "upright"): number {
  const b = m.bonds.find((x) => x.id === id);
  const [p, q] = [m.atoms.find((a) => a.id === b?.a), m.atoms.find((a) => a.id === b?.b)];
  if (!p || !q) return Infinity;
  const t = Math.atan2(q.y - p.y, q.x - p.x) - (lies === "level" ? 0 : Math.PI / 2);
  return Math.abs(t - Math.PI * Math.round(t / Math.PI));
}

/** `m` with every id moved on by `by`: its atoms', its bonds' and its groups', and whatever in it names one. */
function idsMoved(m: Model, by: number): Model {
  const on = (ids: readonly number[]) => new Map(ids.map((id) => [id, id + by]));
  return onNumbers(m, { atoms: on(m.atoms.map((a) => a.id)), bonds: on(m.bonds.map((b) => b.id)), groups: on(m.atoms.flatMap((a) => (a.sgroups ?? []).map((g) => g.id))) });
}

/** R1 of one bench structure, placed (`P`). */
async function reaction(label: string, P: Model) {
  const k = NOMINAL_BOND_LENGTH;
  const T = turnedBy(P, Math.PI / 2);
  const by = nextFree(P) + 1000;
  const xs = (m: Model) => m.atoms.map((a) => a.x);
  const ys = (m: Model) => m.atoms.map((a) => a.y);
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  const [dx, dy] = [Math.max(...xs(T)) - Math.min(...xs(P)) + 6 * k, mid(ys(T)) - mid(ys(P))];
  const R = idsMoved({ ...P, atoms: P.atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy })) }, by);
  const model: Model = { atoms: [...T.atoms, ...R.atoms], bonds: [...T.bonds, ...R.bonds] };
  const heavy = T.atoms.filter((a) => a.el !== "H").map((a) => a.id);
  const map = heldMap(model, heavy, heavy.map((id) => id + by), new Map(heavy.map((id) => [id + by, id])));
  const arrows = [{ ...levelArrow(9_000_000, Math.max(...xs(T)) + k, Math.min(...xs(R)) - k, mid(ys(T))), atomMap: map }];
  // (both rows as the screen lists them for the step, picked as the chemist picks them; the form a conversation gives, read)
  const rows = cleanUpRowsAt(model, null, {}, { arrows, pluses: [] });
  let picks: Picks = {};
  const set = (field: string, value: unknown) => (picks = { ...picks, [field]: value });
  const pick = (field: string, choice: string) => {
    const row = rows.find((r) => r.field === field);
    const option = row && rowSet(row, picks, set).options.find((o) => o.name === choice);
    option?.pick();
    return !!option;
  };
  if (!pick("wayRound", "As it lies") || !pick("reaction", "Alike across the arrow")) return void (unturned.R1 ??= []).push(label);
  const json = '{"wayRound": "asItLies", "reaction": "alike"}';
  const form = optionsRead(JSON.parse(json));
  if (!form.ok) return check("R1 given", label, `refused: ${form.why}`);
  const screen = askedOf(picks);
  if (JSON.stringify(screen) !== JSON.stringify(form.options)) return check("R1 given", label, `the screen asks ${JSON.stringify(screen)}, the form ${JSON.stringify(form.options)}`);
  const X = await keyed(model, form.options, arrows);
  // (what is after the arrow, its ids moved back, against what is before it)
  const left = new Set(T.atoms.map((a) => a.id));
  const before: Model = { atoms: X.atoms.filter((a) => left.has(a.id)), bonds: X.bonds.filter((b) => left.has(b.a) && left.has(b.b)) };
  const after = idsMoved({ atoms: X.atoms.filter((a) => left.has(a.id - by)), bonds: X.bonds.filter((b) => left.has(b.a - by) && left.has(b.b - by)) }, -by);
  check("R1 given", label, apartByPiece(before, after));
}

/** H1 and H2 of one bench structure, placed (`P`). */
async function hydrogens(label: string, P: Model) {
  const row = cleanUpRowsAt(P, null).find((r) => r.field === "hydrogens");
  if (!row) return void (unturned.H1 ??= []).push(label);
  for (const [g, choice, value] of [["H1", "Fewer", "fewer"], ["H2", "None", "none"]] as const) {
    let picks: Picks = {};
    const option = rowSet(row, picks, (field, v) => (picks = { ...picks, [field]: v })).options.find((o) => o.name === choice);
    if (!option) {
      check(`${g} given`, label, `the row offers no ${choice}`);
      continue;
    }
    option.pick();
    const form = optionsRead({ hydrogens: value });
    if (!form.ok) {
      check(`${g} given`, label, `refused: ${form.why}`);
      continue;
    }
    const [byScreen, byForm] = [await keyed(P, askedOf(picks)), await keyed(P, form.options)];
    const lost = compared(stereoOf(P), stereoOf(byForm));
    const d = apart(byScreen, byForm);
    if (lost.length || !same(d)) {
      check(`${g} given`, label, lost.length ? `configuration ${lost.map((x) => `${x.kind} ${x.at} ${x.how}`).slice(0, 4).join(", ")}` : d);
      continue;
    }
    // (with none asked: every H still drawn at a centre is one drawn though none was asked, and marked so)
    const centres = new Set(stereoOf(byForm).centres.keys());
    const hs = byForm.atoms.filter((a) => a.el === "H" && byForm.bonds.some((b) => (b.a === a.id && centres.has(b.b)) || (b.b === a.id && centres.has(b.a))));
    const unmarked = hs.filter((a) => !hKeptStands(a, byForm.bonds));
    if (value === "none" && hs.length) hKept.push(`${label} ${hs.length}`);
    check(`${g} given`, label, value === "none" && unmarked.length ? `${unmarked.length} H's drawn at a centre unmarked: ${unmarked.map((a) => a.id).join(", ")}` : d);
  }
}

/** P1 of one bench structure, placed (`P`). */
async function perspective(label: string, P: Model) {
  const row = cleanUpRowsAt(P, null).find((r) => r.field === "perspective");
  if (!row) return void (unturned.P1 ??= []).push(label);
  let picks: Picks = {};
  rowSet(row, picks, (field, v) => (picks = { ...picks, [field]: v })).options.find((o) => o.name === "Flat")?.pick();
  const form = optionsRead({ perspective: "flat" });
  if (!form.ok) return check("P1 given", label, `refused: ${form.why}`);
  const flat = async (options: CleanUpOptions): Promise<{ m: Model; said: string | null }> => {
    const store = canvas(P);
    const said = await cleanUp(store, null, options).then(() => null, (e: unknown) => {
      if (e instanceof CleanUpRefused) return e.message;
      throw e;
    });
    return { m: store.getState().model, said };
  };
  const [byScreen, byForm] = [await flat(askedOf(picks)), await flat(form.options)];
  if (byScreen.said !== byForm.said) return check("P1 given", label, `the screen says ${byScreen.said}, the conversation ${byForm.said}`);
  if (byForm.said) {
    notFlat.push(`${label}: ${byForm.said}`);
    const known = Object.values(NOT_DRAWN_FLAT).some((w) => byForm.said!.startsWith(w));
    return check("P1 given", label, known ? apart(P, byForm.m) : byForm.said);
  }
  const lost = compared(stereoOf(P), stereoOf(byForm.m));
  const ring = bridgedRingAtoms(byForm.m);
  const solid = byForm.m.atoms.filter((a, i) => ring.has(i) && a.stereoCentre).length;
  check("P1 given", label, lost.length ? `configuration ${lost.map((x) => `${x.kind} ${x.at} ${x.how}`).slice(0, 4).join(", ")}` : solid ? `${solid} atoms of a bridged ring system left in space` : apart(byScreen.m, byForm.m));
}

/** S1 of one bench structure, placed (`P`) and as the key draws it (`K`). */
async function shaped(label: string, P: Model, K: Model) {
  const row = cleanUpRowsAt(P, null).find((r) => r.field === "shape");
  if (!row) return void (unturned.S1 ??= []).push(label);
  let picks: Picks = {};
  rowSet(row, picks, (field, v) => (picks = { ...picks, [field]: v })).options.find((o) => o.name === "Square")?.pick();
  const form = optionsRead({ shape: "square" });
  if (!form.ok) return check("S1 given", label, `refused: ${form.why}`);
  const [byScreen, byForm] = [await keyed(P, askedOf(picks)), await keyed(P, form.options)];
  const lost = compared(stereoOf(P), stereoOf(byForm));
  const d = apart(byScreen, byForm);
  if (lost.length || !same(d)) return check("S1 given", label, lost.length ? `configuration ${lost.map((x) => `${x.kind} ${x.at} ${x.how}`).slice(0, 4).join(", ")}` : d);
  // (left as it was: its atoms where they were placed)
  const at = new Map(P.atoms.map((a) => [a.id, a]));
  if (byForm.atoms.every((a) => at.get(a.id)?.x === a.x && at.get(a.id)?.y === a.y)) {
    unfolded.push(label);
    return check("S1 given", label, d);
  }
  const lengths = (m: Model) => {
    const of = new Map(m.atoms.map((a) => [a.id, a]));
    return new Map(m.bonds.map((b) => [b.id, Math.hypot(of.get(b.a)!.x - of.get(b.b)!.x, of.get(b.a)!.y - of.get(b.b)!.y)]));
  };
  const was = lengths(K);
  const other = [...lengths(byForm)].filter(([id, l]) => was.has(id) && Math.abs(was.get(id)! - l) > 1e-6).map(([id, l]) => `bond ${id} ${was.get(id)!.toFixed(3)} now ${l.toFixed(3)}`);
  check("S1 given", label, other.length ? other.slice(0, 4).join(", ") : apart(byForm, await keyed(byForm, form.options)));
}

/** W1 and W2 of one bench structure, placed (`P`) and as the key draws it (`K`). */
async function wayRound(label: string, P: Model, K: Model) {
  const T = turnedBy(P, Math.PI / 2);
  const w1 = wayAsked(T, "As it lies", '{"wayRound": "asItLies"}');
  if (w1 === null) (unturned.W1 ??= []).push(label);
  else check("W1 given", label, typeof w1 === "string" ? w1 : apartByPiece(piecesTurned(K, () => Math.PI / 2), await keyed(T, w1)));
  // (the first bond, by id, between two atoms the key's drawing shows by their element - not an H, not a label)
  const shown = new Map(K.atoms.filter((a) => a.el !== "H" && elementOf(a.el)).map((a) => [a.id, a]));
  const bond = K.bonds.find((b) => shown.has(b.a) && shown.has(b.b));
  if (!bond) return void (unturned.W2 ??= []).push(`${label}: no bond`);
  for (const lies of ["level", "upright"] as const) {
    const w2 = wayAsked(P, lies === "level" ? "This bond level" : "This bond upright", JSON.stringify({ wayRound: { bond: `bond:${bond.id}`, lies } }), bond.id);
    if (w2 === null) {
      if (lies === "level") (unturned.W2 ??= []).push(label);
      continue;
    }
    if (typeof w2 === "string") {
      check("W2 given", `${label} ${lies}`, w2);
      continue;
    }
    const X = await keyed(P, w2);
    const off = offLying(X, bond.id, lies);
    const t = bondTurn(shown.get(bond.a)!, shown.get(bond.b)!, lies);
    check("W2 given", `${label} ${lies}`, off > 1e-6 ? `bond ${bond.id} lies ${off} radians off ${lies}` : apartByPiece(piecesTurned(K, (piece) => (piece.has(bond.a) ? t : 0)), X));
  }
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
    await wayRound(label, P, K);
    await hydrogens(label, P);
    await perspective(label, P);
    await shaped(label, P, K);
    await reaction(label, P);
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
      ...Object.keys(counted).map((g) => `${g}: ${fails[g]?.length ?? 0} of ${counted[g]} differ${marked[g] ? `, ${marked[g].length} more only in how they are marked` : ""}`),
      ...lines,
      `G8 given: ${sugared.length} with a sugar unit (${sugared.join(", ")})`,
      ...Object.entries(unturned).map(([w, names]) => `${w} given: not offered for ${names.length}, ${w === "H1" ? "no stereocentre carrying an H" : w === "P1" ? "no bridged ring system" : w === "S1" ? "nothing to turn or fold" : "a ring system in perspective"} (${names.join(", ")})`),
      `H2 given: ${hKept.length} drawn with an H kept, none asked (${hKept.join(", ")})`,
      `P1 given: ${notFlat.length} with no flat drawing, left as they were (${notFlat.join("; ")})`,
      `S1 given: ${unfolded.length} left as they were, none nearer a square (${unfolded.join(", ")})`,
      ...asCame.map((s) => `metal left as it came, the layout refusing it: ${s}`),
      ...Object.values(marked).flat(),
      ...Object.values(fails).flat(),
    ];
    console.log(said.join("\n"));
    expect(Object.values(fails).flat(), said.join("\n")).toEqual([]);
  });
});
