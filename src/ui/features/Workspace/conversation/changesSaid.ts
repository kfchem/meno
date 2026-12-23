import type { WorkspaceDocument } from "../document";
import type { Shown3D } from "./change";
import { rowsChanged } from "./setRows";
import { kindInfo } from "../workflow/kinds";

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
export function discardedSaid(result: "dropped" | "running" | "since" | "none"): string | null {
  return result === "running" ? "A step it added is running: stop it first." : result === "since" ? "The page has changed since: undo is yours, step by step." : null;
}

/** A page as the turn's changes are told from: what of it they are counted in. */
type Page = Pick<WorkspaceDocument, "model" | "arrows" | "pluses" | "relations" | "captions" | "texts" | "steps" | "sets" | "wires"> & Partial<Pick<WorkspaceDocument, "molecules3d">>;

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

/** A row of a set, as the page keeps it. */
type Row = NonNullable<NonNullable<Page["sets"]>[number]["members"]>[number];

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
  const turn = fit(false);
  if (turn.off < 1e-3) return Math.abs(turn.th) < 1e-3 ? "moved" : "turned";
  return fit(true).off < 1e-3 ? "over" : "atoms";
}

/** "an atom", "3 atoms": a count and its noun, as the card says it. */
const counted = (n: number, one: string, many: string) => (n === 1 ? `${/^[aeiou]/.test(one) ? "an" : "a"} ${one}` : `${n} ${many}`);

/** Parts said as one list: "2 atoms, a bond and an arrow". */
const listed = (parts: readonly string[]) => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

const RELATION_NOUN: Record<string, readonly [string, string]> = { link: ["arrow between atoms", "arrows between atoms"], electrons: ["electron arrow", "electron arrows"] };

/**
 * What a turn's changes did to the page, as its card's waiting line counts them - what each thing is, never how it was made, never
 * which by name (docs/CONVERSATIONS.md, *Keep and Discard*): "Removed 3 atoms and an arrow between atoms, as one undo step."
 * `was` is the page before its first change, `now` after its last; `shown`, the molecules in 3D they turned or showed another frame of.
 */
export function changesCounted(was: Page, now: Page, shown?: Shown3D): string {
  const atWas = new Map(was.model.atoms.map((a) => [a.id, a]));
  const atNow = new Map(now.model.atoms.map((a) => [a.id, a]));
  const bondsWas = new Map(was.model.bonds.map((b) => [b.id, b]));
  const bondsNow = new Map(now.model.bonds.map((b) => [b.id, b]));
  const structures = structuresOf(was.model);
  // (structures moved, turned or turned over - their atoms counted no further; and atoms moved each its own way)
  const how = { moved: 0, turned: 0, over: 0, atoms: 0 };
  const overAtoms = new Set<number>();
  // (each structure moved whole, by its atoms: said with the sets it was moved out of and into)
  const movedWhole = new Map<number, readonly number[]>();
  for (const s of structures) {
    const kept = s.filter((id) => atNow.has(id));
    if (!kept.length) continue;
    const h = howMoved(
      kept.map((id) => atWas.get(id)!),
      kept.map((id) => atNow.get(id)!),
    );
    if (h === "atoms") how.atoms += kept.filter((id) => atWas.get(id)!.x !== atNow.get(id)!.x || atWas.get(id)!.y !== atNow.get(id)!.y).length;
    else if (h !== "still") how[h]++;
    if (h === "over") for (const id of kept) overAtoms.add(id);
    if (h === "moved") for (const id of kept) movedWhole.set(id, s);
  }
  // (what went: a structure whole, else its atoms; a bond between atoms that stay)
  const goneWhole = structures.filter((s) => s.every((id) => !atNow.has(id)));
  const goneAtoms = was.model.atoms.filter((a) => !atNow.has(a.id)).length - goneWhole.reduce((n, s) => n + s.length, 0);
  const goneBonds = was.model.bonds.filter((b) => !bondsNow.has(b.id) && atNow.has(b.a) && atNow.has(b.b)).length;
  // (what came: a structure of new atoms alone, else atoms added to one; a bond between atoms that were)
  const newStructures = structuresOf(now.model).filter((s) => s.every((id) => !atWas.has(id)));
  const newAtoms = now.model.atoms.filter((a) => !atWas.has(a.id)).length - newStructures.reduce((n, s) => n + s.length, 0);
  const newBonds = now.model.bonds.filter((b) => !bondsWas.has(b.id) && atWas.has(b.a) && atWas.has(b.b)).length;
  // (what reads otherwise in place: an atom's label, charge or radical; a bond's order or how it is drawn - a structure turned over aside)
  const chem = (a: Page["model"]["atoms"][number]) => JSON.stringify([a.el, a.charge ?? 0, a.radical ?? null, a.isotope ?? null, a.hCount ?? null, a.abbrev ?? null]);
  const changedAtoms = now.model.atoms.filter((a) => atWas.has(a.id) && !overAtoms.has(a.id) && chem(atWas.get(a.id)!) !== chem(a)).length;
  const bondChem = (b: Page["model"]["bonds"][number]) => JSON.stringify([b.order, b.stereo ?? "none", b.display ?? "plain", !!b.dative]);
  const changedBonds = now.model.bonds.filter((b) => bondsWas.has(b.id) && !overAtoms.has(b.a) && bondChem(bondsWas.get(b.id)!) !== bondChem(b)).length;
  // (the rest of the page, by kind: gone, come, changed)
  const relationsBy = (rs: readonly { kind: string }[]) => Object.entries(RELATION_NOUN).flatMap(([k, [one, many]]) => (rs.filter((r) => r.kind === k).length ? [counted(rs.filter((r) => r.kind === k).length, one, many)] : []));
  const captionsBy = (cs: readonly { number?: true }[]) => [
    ...(cs.filter((c) => c.number).length ? [counted(cs.filter((c) => c.number).length, "compound number", "compound numbers")] : []),
    ...(cs.filter((c) => !c.number).length ? ["words"] : []),
  ];
  const idsOf = (xs: readonly { id: number }[] | undefined) => new Set((xs ?? []).map((x) => x.id));
  // (each thing there before and after, as it was and as it is)
  const kept = <T extends { id: number }>(a: readonly T[] | undefined, b: readonly T[] | undefined) => {
    const by = new Map((a ?? []).map((x) => [x.id, x]));
    return (b ?? []).flatMap((x) => (by.has(x.id) ? [[by.get(x.id)!, x] as const] : []));
  };
  const gone = <T extends { id: number }>(a: readonly T[] | undefined, b: readonly T[] | undefined) => (a ?? []).filter((x) => !idsOf(b).has(x.id));
  const some = (n: number, one: string, many: string) => (n ? [counted(n, one, many)] : []);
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
  const reshaped = molecules.filter(([p, q]) => p.atoms !== q.atoms || p.frames !== q.frames).length;
  const added = [
    ...some(newAtoms, "atom", "atoms"),
    ...some(newBonds, "bond", "bonds"),
    ...some(gone(now.steps, was.steps).length, "step", "steps"),
    ...some(gone(now.sets, was.sets).length, "set", "sets"),
    ...some(measured, "measurement", "measurements"),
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
    ...(differs(was.captions, now.captions, inkOf).some(([p, q]) => p.text === q.text) ? ["words"] : []),
  ];
  const highlighted = [...some(differs(was.model.atoms, now.model.atoms, (a) => a.highlight).length, "atom", "atoms"), ...some(differs(was.model.bonds, now.model.bonds, (b) => b.highlight).length, "bond", "bonds")];
  // (an arrow's form - its kind, heads, dashes, line - and an arrow between atoms' or an electron arrow's heads and dashes: never where
  //  it lies or how it bends, a move's)
  const formOf = (a: NonNullable<Page["arrows"]>[number]) => [a.kind ?? null, a.heads ?? null, a.full ?? null, a.dash ?? null, a.weight ?? null];
  const relationFormOf = (r: NonNullable<Page["relations"]>[number]) => [r.shape?.heads ?? null, r.shape?.head ?? null, r.shape?.dash ?? null, r.shape?.half ?? null];
  const changed = [
    ...some(changedAtoms, "atom", "atoms"),
    ...some(changedBonds, "bond", "bonds"),
    ...some(differs(was.arrows, now.arrows, formOf).length, "arrow", "arrows"),
    ...relationsBy(differs(was.relations, now.relations, relationFormOf).map(([, r]) => r)),
    ...((now.captions ?? []).some((c) => {
      const w = (was.captions ?? []).find((x) => x.id === c.id);
      return w && w.text !== c.text;
    })
      ? ["words"]
      : []),
    ...some((now.steps ?? []).filter((s) => stepsWas.has(s.id) && JSON.stringify(stepsWas.get(s.id)!.options) !== JSON.stringify(s.options)).length, "step's options", "steps' options"),
    ...some(reshaped, "3D structure's shape", "3D structures' shapes"),
  ];
  // (rows a set there was gained and lost - a structure, a molecule or a picture; a structure it held, though its atoms changed, is
  //  none: one moved whole said as moved out of the set, or into it; any other gained said with the set, as a set added is said, and any
  //  other lost, though still on the page, as taken out of it)
  const rows = rowsChanged(was, now);
  const movedRow = (m: Row) => ("structure" in m ? m.structure.map((id) => movedWhole.get(id)).find((s) => !!s) : undefined);
  const onPage = (m: Row) => ("structure" in m ? m.structure.some((id) => atNow.has(id)) : "molecule" in m && idsOf(now.molecules3d).has(m.molecule));
  const by = (which: "gained" | "lost", of: (m: Row) => boolean) => rows.map((r) => ({ set: r.set, rows: r[which].filter(of) })).filter((r) => r.rows.length);
  const [movedOut, movedIn] = [by("lost", (m) => !!movedRow(m)), by("gained", (m) => !!movedRow(m))];
  const structuresIn = (rs: typeof movedOut) => new Set(rs.flatMap((r) => r.rows.map((m) => movedRow(m)!)));
  const [out, into] = [structuresIn(movedOut), structuresIn(movedIn)];
  const across = [...out].filter((s) => into.has(s)).length;
  const alone = how.moved - out.size - into.size + across;
  const setsOf = (rs: typeof movedOut, not: ReadonlySet<readonly number[]>) => rs.filter((r) => r.rows.some((m) => !not.has(movedRow(m)!))).length;
  const betweenSets = [
    ...(out.size > across ? [`${counted(out.size - across, "structure", "structures")} out of ${counted(setsOf(movedOut, into), "set", "sets")}`] : []),
    ...(into.size > across ? [`${counted(into.size - across, "structure", "structures")} into ${counted(setsOf(movedIn, out), "set", "sets")}`] : []),
    ...(across ? [`${counted(across, "structure", "structures")} from one set to another`] : []),
  ];
  const grown = by("gained", (m) => !movedRow(m));
  const rowsAdded = grown.reduce((n, r) => n + r.rows.length, 0);
  const setsGrown = grown.length;
  const taken = by("lost", (m) => !movedRow(m) && onPage(m));
  const rowsTaken = taken.reduce((n, r) => n + r.rows.length, 0);
  // (a set left holding nothing, and whether a step runs on it)
  const emptied = rows.filter((r) => r.emptied).map((r) => r.set);
  const feeding = emptied.filter((id) => (now.wires ?? []).some((w) => w.from.set === id));
  const feeds = new Set((now.wires ?? []).filter((w) => feeding.includes(w.from.set)).map((w) => w.to.step)).size;
  // ("it" where the clause before named that set alone)
  const it = emptied.length === 1 && !across && !into.size && !taken.length && movedOut.length === 1 && movedOut[0].set === emptied[0];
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
  const movedSets = kept(was.sets, now.sets).filter(([p, q]) => (p.x0 !== q.x0 || p.y0 !== q.y0) && Math.abs(p.x1 - p.x0 - (q.x1 - q.x0)) < 1e-9 && Math.abs(p.y1 - p.y0 - (q.y1 - q.y0)) < 1e-9).length;
  const clauses = [
    ...(changed.length ? [`changed ${listed(changed)}`] : []),
    ...(coloured.length ? [`coloured ${listed(coloured)}`] : []),
    ...(highlighted.length ? [`highlighted ${listed(highlighted)}`] : []),
    ...(put.length ? [`put down ${listed(put)}`] : []),
    ...(added.length ? [`added ${listed(added)}`] : []),
    ...(rowsAdded ? [`added ${counted(rowsAdded, "row", "rows")} to ${counted(setsGrown, "set", "sets")}`] : []),
    ...(wired ? [`wired ${wired === 1 ? "a set to a step" : `${wired} sets to steps`}`] : []),
    ...(unwired ? [`unwired ${unwired === 1 ? "a set from a step" : `${unwired} sets from steps`}`] : []),
    ...(how.moved || movedSteps || movedSets ? [`moved ${listed([...some(alone, "structure", "structures"), ...some(movedSteps, "step", "steps"), ...some(movedSets, "set", "sets"), ...betweenSets])}`] : []),
    ...(rowsTaken ? [`took ${counted(rowsTaken, "row", "rows")} out of ${counted(taken.length, "set", "sets")}`] : []),
    ...(how.atoms ? [`moved ${counted(how.atoms, "atom", "atoms")}`] : []),
    ...(how.turned || turned3d ? [`turned ${listed([...some(how.turned, "structure", "structures"), ...some(turned3d, "3D structure", "3D structures")])}`] : []),
    ...(framed3d ? [`showed another frame of ${counted(framed3d, "3D structure", "3D structures")}`] : []),
    ...(how.over ? [`turned ${counted(how.over, "structure", "structures")} over`] : []),
    ...(removed.length ? [`removed ${listed(removed)}`] : []),
    ...leftEmpty,
  ];
  const said = clauses.length ? listed(clauses) : "changed the page";
  return `${said[0].toUpperCase()}${said.slice(1)}, as one undo step.`;
}
