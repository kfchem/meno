/**
 * What a drawing states of configuration (./changes), read a structure at a time and kept: one edit asks it of the same structures some
 * four times over - as they were and as they are, for what they keep and for what is said of them - and a page of hundreds takes a second
 * to read. A structure is read again only where one of its atoms or bonds is not the object it was, and what the page's own thread will
 * ask in one go is read ahead of it, in steps (`readingAhead`).
 */
import { readStereoOnce } from "../../../../lib/layout/drawnOnce";
import { unreadWhy } from "../../../../lib/layout/drawn";
import type { Said } from "../../../../lib/chem/perception/stereo/compare";
import type { Shape } from "../../../../lib/chem/perception/polyhedral";
import { drawingOf } from "../chem/drawing";
import { unreadWedges } from "../chem/unreadWedges";
import { structuresApart } from "../chem/pieces";
import { shapesOfDrawing } from "../chem/shapesOfDrawing";
import { stereoOf } from "../chem/stereoOf";
import type { Atom, Bond, Model } from "../store/types";
import type { Steps } from "../utils/inTurns";

/** A drawing's reading of configuration, by atom id: what it states, each atom whose marks it cannot read, with why, and how the donors of each centre of five or six stand, where it states that (chem/shapesOfDrawing). */
export type Reading = { said: Said; unread: Map<number, string>; open: Set<number>; about: Map<number, { shape: Shape; sites: number[] }> };

/** How many atoms' structures are kept read, the last asked for: a page of some twenty thousand as it was and as it is. */
export const READ_ATOMS = 40_000;

type Kept = { atoms: readonly Atom[]; bonds: readonly Bond[]; reading: Reading };
/** The structures read, each by its first atom: the last asked for last. */
const kept = new Map<Atom, Kept>();
let atomsKept = 0;

const sameObjects = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function keep(part: Model, reading: Reading): void {
  const first = part.atoms[0];
  letGo(first);
  kept.set(first, { atoms: part.atoms, bonds: part.bonds, reading });
  atomsKept += part.atoms.length;
  for (const oldest of kept.keys()) {
    if (atomsKept <= READ_ATOMS || oldest === first) break;
    letGo(oldest);
  }
}
function letGo(first: Atom): void {
  atomsKept -= kept.get(first)?.atoms.length ?? 0;
  kept.delete(first);
}

/** How much is kept now, in atoms. */
export const readAtomsKept = () => atomsKept;

/** What one structure states (`stereoOf`), the atoms whose wedges say nothing readable (`unreadWedges`, with `unreadWhy`'s words), and those a wavy bond or an "either" double bond leaves not known. */
function read(part: Model): Reading {
  const was = kept.get(part.atoms[0]);
  if (was && sameObjects(was.atoms, part.atoms) && sameObjects(was.bonds, part.bonds)) {
    // (the last asked for kept longest)
    kept.delete(part.atoms[0]);
    kept.set(part.atoms[0], was);
    return was.reading;
  }
  const drawing = drawingOf(part);
  const said = stereoOf(part, drawing);
  const stereo = readStereoOnce(drawing.atoms, drawing.bonds);
  const unread = new Map(unreadWedges(drawing, stereo).map((i) => [part.atoms[i].id, unreadWhy(drawing.atoms, drawing.bonds, i)]));
  const open = new Set<number>();
  for (const b of part.bonds) {
    if (b.stereo !== "wavy" && b.stereo !== "either") continue;
    open.add(b.a);
    open.add(b.b);
  }
  const ids = part.atoms.map((a) => a.id);
  const about = new Map(shapesOfDrawing(part, drawing, true).map((x) => [ids[x.metal], { shape: x.shape, sites: x.sites.map((d) => ids[d]) }]));
  for (const metal of about.keys()) unread.delete(metal);
  const reading = { said, unread, open, about };
  keep(part, reading);
  return reading;
}

/** What `part` states, all its structures' together: maps and sets of its own, so that what one does with them is not read by the next. */
export function readingOf(part: Model): Reading {
  const [centres, doubles, axes, hydrogens, plain] = [new Map(), new Map(), new Map(), new Map(), new Set()] as [Said["centres"], Said["doubles"], Said["axes"], Said["hydrogens"], Set<number>];
  const out: Reading = { said: { centres, doubles, axes, hydrogens, plain }, unread: new Map(), open: new Set(), about: new Map() };
  for (const s of structuresApart(part)) {
    const r = read(s);
    r.said.centres.forEach((v, k) => centres.set(k, v));
    r.said.doubles.forEach((v, k) => doubles.set(k, v));
    r.said.axes.forEach((v, k) => axes.set(k, v));
    r.said.hydrogens.forEach((v, k) => hydrogens.set(k, v));
    r.said.plain.forEach((k) => plain.add(k));
    r.unread.forEach((v, k) => out.unread.set(k, v));
    r.open.forEach((k) => out.open.add(k));
    r.about.forEach((v, k) => out.about.set(k, v));
  }
  return out;
}

/** `part` read ahead of being asked for, a structure a step. */
export function* readingAhead(part: Model): Steps<void> {
  for (const s of structuresApart(part)) {
    read(s);
    yield;
  }
}

/** Field by field the same but for what is kept of configuration, which no reading goes by. */
function sameButKept(a: Atom | Bond, b: Atom | Bond): boolean {
  if (a === b) return true;
  const fields = (x: object) => Object.entries(x).filter(([k]) => k !== "config");
  const now = new Map(fields(b));
  const was = fields(a);
  return was.length === now.size && was.every(([k, v]) => now.get(k) === v);
}

/** What was read of `was` read of `now`, the same drawing with what it states kept on it (./kept `withKept`): a structure with anything else of it changed is read anew. */
export function readAgainAs(was: Model, now: Model): void {
  const after = new Map(structuresApart(now).map((s) => [s.atoms[0].id, s]));
  for (const s of structuresApart(was)) {
    const r = kept.get(s.atoms[0]);
    const to = after.get(s.atoms[0].id);
    if (!r || !to || !sameObjects(r.atoms, s.atoms) || !sameObjects(r.bonds, s.bonds)) continue;
    if (to.atoms.length === s.atoms.length && to.bonds.length === s.bonds.length && s.atoms.every((a, i) => sameButKept(a, to.atoms[i])) && s.bonds.every((b, i) => sameButKept(b, to.bonds[i]))) keep(to, r.reading);
  }
}
