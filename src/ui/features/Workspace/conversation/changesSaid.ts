import type { WorkspaceDocument } from "../document";
import type { Shown3D } from "./change";
import { stepsLess, type StepPage } from "../presenting/slideSteps";
import { rowsChanged } from "./setRows";
import { askerOf, proposedBetween } from "../workflow/asked";
import { kindInfo } from "../workflow/kinds";
import { orderSaid } from "../../../../lib/chem/perception/graph";

/**
 * What a change answers (`value`), with what it took of the slides' steps besides (docs/PRESENTING.md, *Steps*): they go with what they
 * are on, and nothing else of the answer says so. As it is, where it took none.
 */
export function withStepsGone(before: WorkspaceDocument, after: WorkspaceDocument, value: unknown): unknown {
  const { gone, less } = stepsLess(before, after);
  if ((!gone && !less) || typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const steps = (n: number) => (n === 1 ? "1 step of the talk's slides" : `${n} steps of the talk's slides`);
  const said = [...(gone ? [`${steps(gone)} went with what ${gone === 1 ? "it" : "they"} showed`] : []), ...(less ? [`${steps(less)} ${less === 1 ? "shows" : "show"} less than before`] : [])];
  return { ...value, slideSteps: said.join("; ") };
}

/** What a turn's changes leave to say besides that it changed the page, as the card and the column say it alike. */
export type RunsAgainOf = { id: number | string; kind: string };

/** "This makes Filter, Optimise run again, when you next run it": which steps its changes made run again, by what each does - none where none. */
export function runsAgainSaid(runsAgain: readonly string[] | undefined, steps: readonly RunsAgainOf[]): string | null {
  const names = (runsAgain ?? []).flatMap((id) => {
    const s = steps.find((x) => String(x.id) === id);
    return s ? [kindInfo(s.kind as Parameters<typeof kindInfo>[0]).name] : [];
  });
  return names.length ? `This makes ${names.join(", ")} run again, when you next run it.` : null;
}

/** Why Discard left the changes as they were, in words: a step they added is running, or the page changed since - none where it dropped them (or there were none). */
export function discardedSaid(result: "dropped" | "running" | "since" | "none" | undefined): string | null {
  return result === "running" ? "A step it added is running: stop it first." : result === "since" ? "Something there has changed since, or is now tied to it. Undo that first, or keep this." : null;
}

/** A page as the turn's changes are told from: what of it they are counted in. */
type Page = Pick<WorkspaceDocument, "model" | "arrows" | "pluses" | "relations" | "captions" | "texts" | "steps" | "sets" | "wires"> & StepPage & Partial<Pick<WorkspaceDocument, "slides" | "pictures">>;

/**
 * What a turn deleted, as it stood before: drawn faint where it was till its changes are kept or discarded (components/ConversationGone2D).
 * `was` is the page before its first change; the rest, by id, what of it the page after its last no longer holds.
 */
export type Gone = { was: Page; atoms: number[]; bonds: number[]; arrows: number[]; pluses: number[]; captions: number[]; relations: number[] };

const missing = <T extends { id: number }>(was: readonly T[] | undefined, now: readonly T[] | undefined): number[] => {
  const kept = new Set((now ?? []).map((x) => x.id));
  return (was ?? []).flatMap((x) => (kept.has(x.id) ? [] : [x.id]));
};

/** What of `was` the page `now` no longer holds: none where nothing went. */
export function goneOf(was: Page, now: Page): Gone | undefined {
  const gone: Gone = {
    was,
    atoms: missing(was.model.atoms, now.model.atoms),
    bonds: missing(was.model.bonds, now.model.bonds),
    arrows: missing(was.arrows, now.arrows),
    pluses: missing(was.pluses, now.pluses),
    captions: missing(was.captions, now.captions),
    relations: missing(was.relations, now.relations),
  };
  return gone.atoms.length || gone.bonds.length || gone.arrows.length || gone.pluses.length || gone.captions.length || gone.relations.length ? gone : undefined;
}

type Pt = { x: number; y: number };

/** A set of the page, its frame, and a row of it, as the page keeps them. */
type SetOf = NonNullable<Page["sets"]>[number];
type Frame = Pick<SetOf, "x0" | "y0" | "x1" | "y1">;
type Row = NonNullable<SetOf["members"]>[number];

/** The atoms of a drawing in its structures, each a list of ids: atoms bonded, one way or another, are of one. */
function structuresOf(model: Page["model"]): number[][] {
  const next = new Map<number, number[]>(model.atoms.map((a) => [a.id, []]));
  for (const b of model.bonds) {
    next.get(b.a)?.push(b.b);
    next.get(b.b)?.push(b.a);
  }
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const a of model.atoms) {
    if (seen.has(a.id)) continue;
    const one: number[] = [];
    const todo = [a.id];
    seen.add(a.id);
    while (todo.length) {
      const id = todo.pop()!;
      one.push(id);
      for (const n of next.get(id) ?? [])
        if (!seen.has(n)) {
          seen.add(n);
          todo.push(n);
        }
    }
    out.push(one);
  }
  return out;
}

/** How a structure's atoms went from `p` to `q`: as they were; moved; turned; turned over; or each its own way. */
function howMoved(p: readonly Pt[], q: readonly Pt[]): "still" | "moved" | "turned" | "over" | "atoms" {
  const near = 1e-6;
  if (p.every((a, i) => Math.hypot(q[i].x - a.x, q[i].y - a.y) < near)) return "still";
  if (p.length === 1) return "moved";
  const mid = (xs: readonly Pt[]) => ({ x: xs.reduce((s, a) => s + a.x, 0) / xs.length, y: xs.reduce((s, a) => s + a.y, 0) / xs.length });
  const [mp, mq] = [mid(p), mid(q)];
  const u = p.map((a) => ({ x: a.x - mp.x, y: a.y - mp.y }));
  const v = q.map((a) => ({ x: a.x - mq.x, y: a.y - mq.y }));
  // (the turn - and the turn over - that best takes the one onto the other, and how far from it each lies)
  const fit = (over: boolean) => {
    const c = u.reduce((s, a, i) => s + a.x * v[i].x + (over ? -1 : 1) * a.y * v[i].y, 0);
    const s = u.reduce((t, a, i) => t + a.x * v[i].y + (over ? 1 : -1) * a.y * v[i].x, 0);
    const th = Math.atan2(s, c);
    const [cos, sin] = [Math.cos(th), Math.sin(th)];
    const off = Math.max(...u.map((a, i) => (over ? Math.hypot(cos * a.x + sin * a.y - v[i].x, sin * a.x - cos * a.y - v[i].y) : Math.hypot(cos * a.x - sin * a.y - v[i].x, sin * a.x + cos * a.y - v[i].y))));
    return { th, off };
  };
  // (each atom put at a place to a hundredth, as `read` gives them, is off by up to 0.0071 and the middle by as much: whole still, where
  //  every atom went - one that stayed was not moved with the rest)
  const whole = p.every((a, i) => Math.hypot(q[i].x - a.x, q[i].y - a.y) >= near) ? 0.015 : 1e-3;
  const turn = fit(false);
  if (turn.off < whole) return Math.abs(turn.th) * Math.max(...u.map((a) => Math.hypot(a.x, a.y))) < whole ? "moved" : "turned";
  return fit(true).off < whole ? "over" : "atoms";
}

/** "an atom", "3 atoms": a count and its noun, as the card says it. */
const counted = (n: number, one: string, many: string) => (n === 1 ? `${/^[aeiou]/.test(one) ? "an" : "a"} ${one}` : `${n} ${many}`);

/** Parts said as one list: "2 atoms, a bond and an arrow". */
const listed = (parts: readonly string[]) => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

/** How many of a kind, with its noun for one and for more: "words" are said without a number. */
type Count = readonly [n: number, one: string, many: string];
const countSaid = ([n, one, many]: Count) => (one === many ? many : counted(n, one, many));

/** One thing a change did: what it did it to, counted, `after` it a word more ("turned a structure over") - or, where it says more than that, its words. */
type Clause = { did: string; to: readonly Count[]; after?: string } | string;
const clauseSaid = (c: Clause) => (typeof c === "string" ? c : `${c.did} ${listed(c.to.map(countSaid))}${c.after ?? ""}`);
const clausesSaid = (clauses: readonly Clause[]) => (clauses.length ? listed(clauses.map(clauseSaid)) : "changed the page");
const sentence = (said: string) => `${said[0].toUpperCase()}${said.slice(1)}`;

const RELATION_NOUN: Record<string, readonly [string, string]> = { link: ["arrow between atoms", "arrows between atoms"], electrons: ["electron arrow", "electron arrows"], orbital: ["orbital", "orbitals"] };

/**
 * What a turn's changes did to the page, as its card's waiting line counts them - what each thing is, never how it was made, never
 * which by name (docs/CONVERSATIONS.md, *Keep and Discard*): "Removed 3 atoms and an arrow between atoms, as one undo step."
 * `was` is the page before its first change, `now` after its last; `shown`, the molecules in 3D they turned or showed another frame of.
 */
export function changesCounted(was: Page, now: Page, shown?: Shown3D): string {
  return `${sentence(changesDone(was, now, shown))}, as one undo step.`;
}

/** What several change sets did, counted together, never a sentence for each: "Put down 3 structures and an arrow, as 3 undo steps." */
export function changesTogether(sets: readonly { was: Page; now: Page; shown?: Shown3D }[]): string {
  const all: Clause[] = [];
  for (const c of sets.flatMap(({ was, now, shown }) => clausesOf(was, now, shown))) {
    const at = typeof c === "string" ? -1 : all.findIndex((x) => typeof x !== "string" && x.did === c.did && x.after === c.after);
    const had = all[at];
    if (typeof c === "string" || !had || typeof had === "string") {
      all.push(c);
      continue;
    }
    const more = c.to.filter(([, one]) => !had.to.some((h) => h[1] === one));
    all[at] = { ...had, to: [...had.to.map(([n, one, many]) => [n + (c.to.find((x) => x[1] === one)?.[0] ?? 0), one, many] as const), ...more] };
  }
  return `${sentence(clausesSaid(all))}, as ${sets.length} undo steps.`;
}

/** The same without what it is one step of, as its step in the history is called: "put down a structure and an arrow". */
export const changesDone = (was: Page, now: Page, shown?: Shown3D): string => clausesSaid(clausesOf(was, now, shown));

function clausesOf(was: Page, now: Page, shown?: Shown3D): Clause[] {
  const atWas = new Map(was.model.atoms.map((a) => [a.id, a]));
  const atNow = new Map(now.model.atoms.map((a) => [a.id, a]));
  const bondsWas = new Map(was.model.bonds.map((b) => [b.id, b]));
  const bondsNow = new Map(now.model.bonds.map((b) => [b.id, b]));
  const structures = structuresOf(was.model);
  // (structures moved, turned or turned over - their atoms counted no further; and atoms moved each its own way)
  const how = { moved: 0, turned: 0, over: 0, atoms: 0 };
  const overAtoms = new Set<number>();
  // (what left a set or joined one, and moved, whichever way: said with the sets it was moved out of and into, its atoms counted no further)
  const rows = rowsChanged(was, now);
  const elsewhere = (id: number) => {
    const [p, q] = [atWas.get(id), atNow.get(id)];
    return !!p && !!q && (p.x !== q.x || p.y !== q.y);
  };
  const crossed = new Set(rows.flatMap((r) => [...r.lost, ...r.gained]).flatMap((m) => ("structure" in m ? m.structure.filter(elsewhere) : [])));
  let movedAcross = 0;
  for (const s of structures) {
    const kept = s.filter((id) => atNow.has(id));
    if (!kept.length) continue;
    const h = howMoved(
      kept.map((id) => atWas.get(id)!),
      kept.map((id) => atNow.get(id)!),
    );
    if (h === "atoms") how.atoms += kept.filter((id) => elsewhere(id) && !crossed.has(id)).length;
    else if (h !== "still") how[h]++;
    if (h === "over") for (const id of kept) overAtoms.add(id);
    if (h === "moved" && kept.some((id) => crossed.has(id))) movedAcross++;
  }
  // (what went: a structure whole, else its atoms; a bond between atoms that stay)
  const goneWhole = structures.filter((s) => s.every((id) => !atNow.has(id)));
  const goneAtoms = was.model.atoms.filter((a) => !atNow.has(a.id)).length - goneWhole.reduce((n, s) => n + s.length, 0);
  const goneBonds = was.model.bonds.filter((b) => !bondsNow.has(b.id) && atNow.has(b.a) && atNow.has(b.b)).length;
  // (what came: a structure of new atoms alone, else atoms added to one; a bond between atoms that were)
  const newStructures = structuresOf(now.model).filter((s) => s.every((id) => !atWas.has(id)));
  const newAtoms = now.model.atoms.filter((a) => !atWas.has(a.id)).length - newStructures.reduce((n, s) => n + s.length, 0);
  const newBonds = now.model.bonds.filter((b) => !bondsWas.has(b.id) && atWas.has(b.a) && atWas.has(b.b)).length;
  // (what reads otherwise in place: an atom's label - bold or not - charge or radical; a bond's order or how it is drawn - a structure turned over aside)
  const chem = (a: Page["model"]["atoms"][number]) => JSON.stringify([a.el, a.charge ?? 0, a.radical ?? null, a.isotope ?? null, a.hCount ?? null, a.abbrev ?? null, a.weight ?? null]);
  const changedAtoms = now.model.atoms.filter((a) => atWas.has(a.id) && !overAtoms.has(a.id) && chem(atWas.get(a.id)!) !== chem(a)).length;
  const bondChem = (b: Page["model"]["bonds"][number]) => JSON.stringify([orderSaid(b), b.stereo ?? "none", b.display ?? "plain", !!b.dative]);
  const changedBonds = now.model.bonds.filter((b) => bondsWas.has(b.id) && !overAtoms.has(b.a) && bondChem(bondsWas.get(b.id)!) !== bondChem(b)).length;
  const some = (n: number, one: string, many: string): Count[] => (n ? [[n, one, many]] : []);
  // (the rest of the page, by kind: gone, come, changed)
  const relationsBy = (rs: readonly { kind: string }[]) => Object.entries(RELATION_NOUN).flatMap(([k, [one, many]]) => some(rs.filter((r) => r.kind === k).length, one, many));
  const captionsBy = (cs: readonly { number?: true }[]) => [
    ...some(cs.filter((c) => c.number).length, "compound number", "compound numbers"),
    ...some(cs.filter((c) => !c.number).length, "words", "words"),
  ];
  const idsOf = (xs: readonly { id: number }[] | undefined) => new Set((xs ?? []).map((x) => x.id));
  // (each thing there before and after, as it was and as it is)
  const kept = <T extends { id: number }>(a: readonly T[] | undefined, b: readonly T[] | undefined) => {
    const by = new Map((a ?? []).map((x) => [x.id, x]));
    return (b ?? []).flatMap((x) => (by.has(x.id) ? [[by.get(x.id)!, x] as const] : []));
  };
  const gone = <T extends { id: number }>(a: readonly T[] | undefined, b: readonly T[] | undefined) => (a ?? []).filter((x) => !idsOf(b).has(x.id));
  const slideSteps = stepsLess(was, now);
  const removed = [
    ...some(goneWhole.length, "structure", "structures"),
    ...some(goneAtoms, "atom", "atoms"),
    ...some(goneBonds, "bond", "bonds"),
    ...some(gone(was.arrows, now.arrows).length, "arrow", "arrows"),
    ...some(gone(was.pluses, now.pluses).length, '"+"', '"+" signs'),
    ...relationsBy(gone(was.relations, now.relations)),
    ...captionsBy(gone(was.captions, now.captions)),
    ...some(gone(was.texts, now.texts).length, "text", "texts"),
    ...some(gone(was.steps, now.steps).length, "step", "steps"),
    ...some(gone(was.sets, now.sets).length, "set", "sets"),
    // (what a talk showed step by step, gone with what it was on: nothing on the page says it)
    ...some(slideSteps.gone, "slide's step", "slides' steps"),
  ];
  const put = [
    ...some(newStructures.length, "structure", "structures"),
    ...some(gone(now.arrows, was.arrows).length, "arrow", "arrows"),
    ...some(gone(now.pluses, was.pluses).length, '"+"', '"+" signs'),
    ...relationsBy(gone(now.relations, was.relations)),
    ...captionsBy(gone(now.captions, was.captions)),
    ...some(gone(now.texts, was.texts).length, "text", "texts"),
    ...some(gone(now.molecules3d, was.molecules3d).length, "3D structure", "3D structures"),
  ];
  // (a molecule in 3D's measurements, each new one - and its atoms put elsewhere, a value set in place)
  const molecules = kept(was.molecules3d, now.molecules3d);
  const measured = molecules.reduce((n, [p, q]) => n + (q.measures ?? []).filter((x) => !(p.measures ?? []).some((y) => y.id === x.id)).length, 0);
  const forming = (of: (typeof molecules)[number][0]) => new Set((of.forming ?? []).map((pair) => pair.join()));
  const [marked, unmarked] = [[0, 1], [1, 0]].map(([i, j]) => molecules.reduce((n, pair) => n + [...forming(pair[j])].filter((k) => !forming(pair[i]).has(k)).length, 0));
  const reshaped = molecules.filter(([p, q]) => p.atoms !== q.atoms || p.frames !== q.frames).length;
  const added = [
    ...some(newAtoms, "atom", "atoms"),
    ...some(newBonds, "bond", "bonds"),
    ...some(gone(now.steps, was.steps).length, "step", "steps"),
    ...some(gone(now.sets, was.sets).length, "set", "sets"),
    ...some(measured, "measurement", "measurements"),
    ...some(marked, "forming bond", "forming bonds"),
  ];
  const stepsWas = new Map((was.steps ?? []).map((s) => [s.id, s]));
  // (what is drawn in another colour, or highlighted otherwise - an atom, a bond, an arrow of any kind, words: a colour alone, never
  //  counted as changed besides)
  const differs = <T extends { id: number }>(a: readonly T[] | undefined, b: readonly T[] | undefined, of: (x: T) => unknown) => kept(a, b).filter(([p, q]) => JSON.stringify(of(p) ?? null) !== JSON.stringify(of(q) ?? null));
  const inkOf = (c: NonNullable<Page["captions"]>[number]) => (c.marks ?? []).map((m) => [m.from, m.to, m.color ?? null]).filter((m) => m[2] !== null);
  const coloured = [
    ...some(differs(was.model.atoms, now.model.atoms, (a) => a.color).length, "atom", "atoms"),
    ...some(differs(was.model.bonds, now.model.bonds, (b) => b.color).length, "bond", "bonds"),
    ...some(differs(was.arrows, now.arrows, (a) => a.color).length, "arrow", "arrows"),
    ...relationsBy(differs(was.relations, now.relations, (r) => r.color).map(([, r]) => r)),
    ...(differs(was.captions, now.captions, inkOf).some(([p, q]) => p.text === q.text) ? some(1, "words", "words") : []),
  ];
  const highlighted = [...some(differs(was.model.atoms, now.model.atoms, (a) => a.highlight).length, "atom", "atoms"), ...some(differs(was.model.bonds, now.model.bonds, (b) => b.highlight).length, "bond", "bonds")];
  // (an arrow's form - its kind, heads, lengths, dashes, line - an arrow between atoms' or an electron arrow's heads and dashes, and an orbital's
  //  kind, size and phases: never where it lies, how it bends or the way it points, a move's)
  const formOf = (a: NonNullable<Page["arrows"]>[number]) => [a.kind ?? null, a.heads ?? null, a.full ?? null, a.longer ?? null, a.dash ?? null, a.weight ?? null];
  const relationFormOf = (r: NonNullable<Page["relations"]>[number]) => [r.shape?.heads ?? null, r.shape?.head ?? null, r.shape?.dash ?? null, r.shape?.half ?? null, r.shape?.form ?? null, r.shape?.size ?? null, r.shape?.swapped ?? null];
  const changed = [
    ...some(changedAtoms, "atom", "atoms"),
    ...some(changedBonds, "bond", "bonds"),
    ...some(differs(was.arrows, now.arrows, formOf).length, "arrow", "arrows"),
    ...relationsBy(differs(was.relations, now.relations, relationFormOf).map(([, r]) => r)),
    ...((now.captions ?? []).some((c) => {
      const w = (was.captions ?? []).find((x) => x.id === c.id);
      return w && w.text !== c.text;
    })
      ? some(1, "words", "words")
      : []),
    ...some((now.steps ?? []).filter((s) => stepsWas.has(s.id) && JSON.stringify(stepsWas.get(s.id)!.options) !== JSON.stringify(s.options)).length, "step's options", "steps' options"),
    ...some(unmarked, "forming bond", "forming bonds"),
    ...some(reshaped, "3D structure's shape", "3D structures' shapes"),
    ...some(slideSteps.less, "slide's step", "slides' steps"),
  ];
  // (rows a set there was gained and lost - a structure, a molecule or a picture; a structure it held, though its atoms changed, is
  //  none: one moved whole said as moved out of the set, or into it; any other gained said with the set, as a set added is said, and any
  //  other lost, though still on the page, as taken out of it)
  const structureAt = new Map(rows.length ? structuresOf(now.model).flatMap((s, i) => s.map((id) => [id, i] as const)) : []);
  const movedRow = (m: Row) => ("structure" in m ? m.structure.filter((id) => crossed.has(id)).map((id) => structureAt.get(id)!)[0] : undefined);
  const isMoved = (m: Row) => movedRow(m) !== undefined;
  const onPage = (m: Row) => ("structure" in m ? m.structure.some((id) => atNow.has(id)) : idsOf("molecule" in m ? now.molecules3d : now.pictures).has("molecule" in m ? m.molecule : m.picture));
  const by = (which: "gained" | "lost", of: (m: Row) => boolean) => rows.map((r) => ({ set: r.set, rows: r[which].filter(of) })).filter((r) => r.rows.length);
  const [movedOut, movedIn] = [by("lost", isMoved), by("gained", isMoved)];
  const structuresIn = (rs: typeof movedOut) => new Set(rs.flatMap((r) => r.rows.map((m) => movedRow(m)!)));
  const [out, into] = [structuresIn(movedOut), structuresIn(movedIn)];
  const across = [...out].filter((s) => into.has(s)).length;
  const alone = how.moved - movedAcross;
  const setsOf = (rs: typeof movedOut, not: ReadonlySet<number>) => rs.filter((r) => r.rows.some((m) => !not.has(movedRow(m)!))).length;
  // (each a clause of its own: "moved a structure, moved another structure out of a set")
  let before = alone;
  const others = (n: number) => {
    const said = !before ? counted(n, "structure", "structures") : n === 1 ? "another structure" : `${n} other structures`;
    before += n;
    return said;
  };
  const wentOut = out.size > across ? [`moved ${others(out.size - across)} out of ${counted(setsOf(movedOut, into), "set", "sets")}`] : [];
  const wentIn = into.size > across ? [`moved ${others(into.size - across)} into ${counted(setsOf(movedIn, out), "set", "sets")}`] : [];
  const wentAcross = across ? [`moved ${others(across)} from one set to another`] : [];
  const grown = by("gained", (m) => !isMoved(m));
  const rowsAdded = grown.reduce((n, r) => n + r.rows.length, 0);
  const setsGrown = grown.length;
  const taken = by("lost", (m) => !isMoved(m) && onPage(m));
  const rowsTaken = taken.reduce((n, r) => n + r.rows.length, 0);
  // (a set left holding nothing, and whether a step runs on it)
  const emptied = rows.filter((r) => r.emptied).map((r) => r.set);
  const feeding = emptied.filter((id) => (now.wires ?? []).some((w) => w.from.set === id));
  const feeds = new Set((now.wires ?? []).filter((w) => feeding.includes(w.from.set)).map((w) => w.to.step)).size;
  // ("it" where the clause before it names that set alone)
  const it = emptied.length === 1 && wentOut.length > 0 && setsOf(movedOut, into) === 1 && movedOut.some((r) => r.set === emptied[0] && r.rows.some((m) => !into.has(movedRow(m)!)));
  const leftEmpty = !emptied.length
    ? []
    : [
        `left ${it ? "it" : counted(emptied.length, "set", "sets")} empty${
          feeding.length ? `, though ${feeds === 1 ? "a step runs" : `${feeds} steps run`} on ${emptied.length === 1 ? "it" : feeding.length === emptied.length ? "them" : feeding.length === 1 ? "one of them" : `${feeding.length} of them`}` : ""
        }`,
      ];
  // (what was shown otherwise, the view's: a molecule in 3D turned, or another of its frames shown)
  const turned3d = Object.keys(shown?.turns ?? {}).length;
  const framed3d = Object.keys(shown?.frames ?? {}).length;
  const wired = gone(now.wires, was.wires).length;
  // (a wire taken away between a set and a step that both stay: one gone with its step or its set is said with it)
  const stayed = (w: NonNullable<Page["wires"]>[number]) => idsOf(now.sets).has(w.from.set) && idsOf(now.steps).has(w.to.step);
  const unwired = gone(was.wires, now.wires).filter(stayed).length;
  // (a step's card, or a set's frame whole, put elsewhere: moved - a set's frame fitted to what it holds is not)
  const movedSteps = kept(was.steps, now.steps).filter(([p, q]) => p.x !== q.x || p.y !== q.y).length;
  const sameSize = (p: Frame, q: Frame) => Math.abs(p.x1 - p.x0 - (q.x1 - q.x0)) < 1e-9 && Math.abs(p.y1 - p.y0 - (q.y1 - q.y0)) < 1e-9;
  // (one that took something in on its way has another size: moved, where all it held and holds went one way, every side of its frame with it)
  const placeOf = (page: Page, m: Row): Pt | undefined =>
    "structure" in m ? page.model.atoms.find((a) => a.id === m.structure.find((id) => atWas.has(id) && atNow.has(id))) : "molecule" in m ? page.molecules3d?.find((x) => x.id === m.molecule)?.at : page.pictures?.find((x) => x.id === m.picture);
  const wentWhole = (p: SetOf, q: SetOf) => {
    if (!rows.some((r) => r.set === p.id && r.gained.length)) return false;
    const by = (p.members ?? []).flatMap((m) => {
      const [a, b] = [placeOf(was, m), placeOf(now, m)];
      return a && b ? [{ x: b.x - a.x, y: b.y - a.y }] : [];
    });
    if (!by.length || by.some((v) => Math.hypot(v.x - by[0].x, v.y - by[0].y) > 1e-6)) return false;
    const [{ x, y }] = by;
    return (Math.abs(x) > 1e-6 || Math.abs(y) > 1e-6) && (Math.abs(x) <= 1e-6 || (p.x0 !== q.x0 && p.x1 !== q.x1)) && (Math.abs(y) <= 1e-6 || (p.y0 !== q.y0 && p.y1 !== q.y1));
  };
  const movedSets = kept(was.sets, now.sets).filter(([p, q]) => ((p.x0 !== q.x0 || p.y0 !== q.y0) && sameSize(p, q)) || wentWhole(p, q)).length;
  // (what it says of a step's questions, or a set's: answers that wait to be kept, and questions it left open with why)
  const saidOf = proposedBetween(was, now).flatMap(({ keys, ...of }) => keys.map((key) => askerOf(now, of)!.proposed![key].choice != null));
  const [answersProposed, leftOpen] = [saidOf.filter(Boolean).length, saidOf.filter((x) => !x).length];
  return [
    ...(answersProposed ? [{ did: "proposed", to: some(answersProposed, "answer", "answers") }] : []),
    ...(leftOpen ? [`left ${counted(leftOpen, "question", "questions")} open`] : []),
    ...(changed.length ? [{ did: "changed", to: changed }] : []),
    ...(coloured.length ? [{ did: "coloured", to: coloured }] : []),
    ...(highlighted.length ? [{ did: "highlighted", to: highlighted }] : []),
    ...(put.length ? [{ did: "put down", to: put }] : []),
    ...(added.length ? [{ did: "added", to: added }] : []),
    ...(rowsAdded ? [`added ${counted(rowsAdded, "row", "rows")} to ${counted(setsGrown, "set", "sets")}`] : []),
    ...(wired ? [`wired ${wired === 1 ? "a set to a step" : `${wired} sets to steps`}`] : []),
    ...(unwired ? [`unwired ${unwired === 1 ? "a set from a step" : `${unwired} sets from steps`}`] : []),
    ...(alone || movedSteps || movedSets ? [{ did: "moved", to: [...some(alone, "structure", "structures"), ...some(movedSteps, "step", "steps"), ...some(movedSets, "set", "sets")] }] : []),
    ...wentOut,
    ...(it ? leftEmpty : []),
    ...wentIn,
    ...wentAcross,
    ...(rowsTaken ? [`took ${counted(rowsTaken, "row", "rows")} out of ${counted(taken.length, "set", "sets")}`] : []),
    ...(how.atoms ? [{ did: "moved", to: some(how.atoms, "atom", "atoms") }] : []),
    ...(how.turned || turned3d ? [{ did: "turned", to: [...some(how.turned, "structure", "structures"), ...some(turned3d, "3D structure", "3D structures")] }] : []),
    ...(framed3d ? [`showed another frame of ${counted(framed3d, "3D structure", "3D structures")}`] : []),
    ...(how.over ? [{ did: "turned", to: some(how.over, "structure", "structures"), after: " over" }] : []),
    ...(removed.length ? [{ did: "removed", to: removed }] : []),
    ...(it ? [] : leftEmpty),
  ];
}
