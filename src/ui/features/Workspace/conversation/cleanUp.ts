/**
 * A conversation's `clean_up` (docs/CONVERSATIONS.md, *To clean up*): structures in its frame drawn anew by Meno's rules, as the
 * person's Clean-up draws them - by the very call the Clean-up key and *Clean up with options* run (chem/cleanUp `cleanUp`, through the
 * one door, `drawnAfresh`), with the options a run of *Clean up with options* takes, read from the one table
 * (lib/chem/cleanUpOptions `optionsRead`): so an option added there reaches a conversation as it reaches the screen, nothing here
 * changed.
 *
 * Named whole (`structure:12`), or by atoms and bonds: a structure named by two or more of its atoms or bonds, less than all of it once
 * its ring systems are taken whole, is cleaned up by that part alone, as the Clean-up key cleans it up with that selection
 * (`partSelected`); by one atom or bond, whole. The screen offers its options only for whole structures (`rowsFor`, `whole`), and only
 * those that change anything there (`cleanUpRowsAt`): an option set otherwise than its first choice is refused for a part, and where
 * it changes nothing - "chairs" where no structure holds a sugar ring - as the screen never offers it.
 *
 * First a plan: Clean-up run on the page as it is, its one page call kept and not made - off the drawing's thread, as the person's is.
 * What it puts on is made ready then too, in turns (store `relayoutAhead`), as the person's is, and what the answer reads of the
 * structures with it, as they are and as they will be: a page of many does not stand still. Then that call (store `relayout`), at once, in
 * the turn's change set.
 */
import { readRef, refText } from "../../../../lib/chem/reference";
import { CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS, optionsForm, optionsRead, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { stepsHolding } from "../chem/alikeAcross";
import { mappedSteps } from "../chem/mappedSteps";
import { cleanUp, type CleanUpPage } from "../chem/cleanUp";
import { fragmentsHolding } from "../chem/pieces";
import { CleanUpRefused, failureSaid, NotAllAsAsked } from "../chem/cleanUpSaid";
import { partSelected } from "../chem/partSelected";
import { cleanUpRowsAt } from "../chem/cleanUpRows";
import { listSaid } from "../chem/nameLookup";
import type { LaidAnew, WorkspaceDocument } from "../document";
import type { Bond, Model } from "../store/types";
import { labelTextOf } from "../utils/labelTyping";
import { no, readsOtherwise, type Changed, type PageCalls, type Planned, type ReadNow } from "./change";
import { notThere, readingOf, readsOf } from "./deleteMoveTurn";
import { inScope, structureHolding, type InScope, type Scope } from "./scope";

/** Calls that work: what a refusal ends with. */
export const CLEAN_UP_EXAMPLE = '{"command": "clean_up", "ids": ["structure:12"]}';
const OPTIONS_EXAMPLE = '{"command": "clean_up", "ids": ["structure:12"], "options": {"labels": "drawnOut"}}';

/** The options, as a conversation is told them: each by its name, what it is for and what each of its values draws (`optionsForm`). */
export const CLEAN_UP_OPTIONS_SAID = (() => {
  const form = optionsForm();
  return `${form.description} ${Object.entries(form.properties)
    .map(([k, f]) => `"${k}" - ${f.description}`)
    .join(" ")}`;
})();

/** The options' names, as a list says them: "labels", "chairs". */
export const CLEAN_UP_FIELDS = CLEAN_UP_ROWS.map((r) => `"${r.field}"`).join(", ");

/**
 * What `clean_up` will do, planned: the one page call Clean-up ends in, as it would make it, whole (`laid`); the atoms of every
 * structure it lays out, and of those it lays out by a part; whether every label was asked to be drawn out; and what it left as
 * drawn, in its own words.
 */
export type CleanUpPlan = { laid: LaidAnew; atoms: number[]; byPart: number[]; drawnOut: boolean; left?: { said: string; atoms: readonly number[] }; ready?: Ready };

/** The structures cleaned up, read as they are drawn on the page planned on (`on`) and as they are on the page made ready (`out`): what the answer tells apart. */
type Ready = { on: Model; before: ReadNow; out: Model; after: ReadNow };

/** A Clean-up's words without the full stop that ends them: a refusal's first sentence. */
const sentence = (said: string) => said.replace(/\.$/, "");

/** A Clean-up of `atoms` that moved nothing and left some as drawn, refused: what it left, and why, and that the rest is drawn so already - by name, for the model alone. */
function nothingMoved(s: InScope, atoms: readonly number[], left: NonNullable<CleanUpPlan["left"]>): { ok: false; why: string } {
  const [asked, unlaid] = [new Set(atoms), new Set(left.atoms)];
  const drawn = [...s.structureAtoms].filter(([, ids]) => ids.some((id) => asked.has(id)) && !ids.some((id) => unlaid.has(id))).map(([id]) => id).sort((x, y) => x - y).map((id) => refText({ structure: id }));
  const said = sentence(left.said);
  return drawn.length ? { ok: false, why: `${said}. The rest is drawn so already. That is ${listSaid(drawn)}: ${CLEAN_UP_EXAMPLE}` } : { ok: false, why: `${said}: ${CLEAN_UP_EXAMPLE}` };
}

/**
 * `clean_up` planned: each name in scope - a structure, or atoms and bonds of one - and the options read from the table; then Clean-up
 * run as the person's own is, on the page as it is (`expanded`: what *Expand abbreviation* has just drawn out, kept drawn out, as the
 * key keeps it), its page call kept, nothing changed - and made ready, where it moves many atoms (`ahead`: chem/cleanUp). Refused where a name is not in scope, an option is not one of the table's or
 * changes nothing for what is cleaned up, or nothing would be laid out.
 */
export async function planCleanUp(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>, expanded: () => ReadonlySet<number>, ahead?: PageCalls["relayoutAhead"]): Promise<Planned<CleanUpPlan>> {
  const read = optionsRead(args.options);
  if (!read.ok) return no(read.why, "", OPTIONS_EXAMPLE);
  const options: CleanUpOptions = read.options;
  const s = inScope(page, scope);
  const whole = new Set<number>();
  const atoms = new Set<number>();
  const bonds = new Set<number>();
  for (const name of new Set(args.ids as string[])) {
    const got = readRef(name);
    if ("problem" in got) return no("That is not a name Meno gives", `${name}: ${got.problem}`, CLEAN_UP_EXAMPLE);
    const r = got.ref;
    if ("structure" in r) {
      if (!s.structureAtoms.has(r.structure)) return notThere(name, CLEAN_UP_EXAMPLE);
      for (const a of s.structureAtoms.get(r.structure)!) whole.add(a);
    } else if ("atom" in r && !r.h) {
      if (structureHolding(s, r.atom) === undefined) return notThere(name, CLEAN_UP_EXAMPLE);
      atoms.add(r.atom);
    } else if ("bond" in r) {
      const b = page.model.bonds.find((x) => x.id === r.bond);
      if (!b || structureHolding(s, b.a) === undefined || structureHolding(s, b.b) === undefined) return notThere(name, CLEAN_UP_EXAMPLE);
      // (a bond selected holds only itself, as the person's does)
      bonds.add(b.id);
    } else return no("Only structures, or their atoms and bonds, are cleaned up", `${name} is not one`, CLEAN_UP_EXAMPLE);
  }
  // (what the Clean-up key is given with that selection: the atoms named, a structure named whole by all its atoms - so it is cleaned up
  //  whole - and the bonds named; each structure it holds only some of cleaned up by its part, as the key cleans it up - chem/cleanUp)
  const part = { atoms: [...whole, ...atoms], bonds: [...bonds] };
  const ends = page.model.bonds.filter((b) => bonds.has(b.id)).map((b) => b.a);
  const around = [...whole, ...atoms, ...ends];
  const structures = fragmentsHolding(page.model, around, false);
  const byPart = structures.filter((f) => !!partSelected(page.model, f, part.atoms, part.bonds));
  // (an option set otherwise than its first choice, only where the screen offers it: for whole structures, where it changes anything)
  const set = CLEAN_UP_ROWS.filter((r) => options[r.field] !== CLEAN_UP_DEFAULTS[r.field]);
  if (set.length && byPart.length) {
    return no("Options are for whole structures: a part is cleaned up alone, as Clean up this part does", 'Name the structure to clean it up whole with them, or leave "options" out', OPTIONS_EXAMPLE);
  }
  const offered = new Set<string>(cleanUpRowsAt(page.model, around, {}, page).map((r) => r.field));
  const idle = set.find((r) => !offered.has(r.field));
  if (idle) return no(`Clean-up's "${idle.field}" is for ${idle.says}: none of these structures holds any`, `Leave "${idle.field}" out`, CLEAN_UP_EXAMPLE);
  // (drawn alike across the arrow, every structure of the reaction is cleaned up with them - one outside the frame refused as any change
  //  reaching past it is: conversation/reach)
  const reaction = options.reaction === "alike" ? stepsHolding(mappedSteps(page.model, page.arrows, page.pluses, page.cycles), structures.flatMap((f) => [...f])).flatMap((st) => [...st.before, ...st.after].flat()) : [];
  // (Clean-up itself, as the person's runs: on the page as it is, its one page call kept to be made in the change set)
  let kept: LaidAnew | null = null;
  let ready: Ready | undefined;
  // (every structure cleaned up - and, drawn alike across the arrow, every one of the reaction, with them)
  const all = [...new Set([...structures.flatMap((f) => [...f]), ...(reaction.length ? fragmentsHolding(page.model, reaction, false).flatMap((f) => [...f]) : [])])];
  const onPage: CleanUpPage = {
    getState: () => ({
      model: page.model,
      nextId: page.nextId,
      justExpanded: expanded,
      docStyle: page.style,
      arrows: page.arrows,
      pluses: page.pluses,
      captions: page.captions ?? [],
      relations: page.relations ?? [],
      structureMaps: page.structureMaps ?? [],
      ringFills: page.ringFills ?? {},
      aromaticRings: page.aromaticRings,
      relayout: (laid) => {
        kept = laid;
      },
      ...(ahead
        ? {
            relayoutAhead: function* (laid) {
              const out = yield* ahead(laid);
              if (out) ready = { on: page.model, before: yield* readingOf(page, s, all), out: out.model, after: yield* readingOf(out, inScope(out, scope), standing(page.model, out.model, all)) };
            },
          }
        : {}),
    }),
  };
  let left: CleanUpPlan["left"];
  try {
    await cleanUp(onPage, around, options, byPart.length ? { part } : {});
  } catch (e) {
    // (what could not be drawn alike, or a group left drawn out, was cleaned up all the same: said, its structures named as cleaned)
    if (e instanceof NotAllAsAsked) left = { said: e.message, atoms: [] };
    else if (!(e instanceof CleanUpRefused)) return no(sentence(failureSaid(e) ?? "The structure changed while it was being cleaned up, so nothing was moved"), "", CLEAN_UP_EXAMPLE);
    else left = { said: e.message, atoms: e.atoms };
  }
  const made = kept as LaidAnew | null;
  if (!made) {
    if (left) return nothingMoved(s, structures.flatMap((f) => [...f]), left);
    return structures.some((f) => page.model.bonds.some((b) => f.has(b.a) && f.has(b.b)))
      ? no("It is drawn so already: nothing was moved", "", CLEAN_UP_EXAMPLE)
      : no("There is nothing to clean up: an atom alone is drawn as it is", "", CLEAN_UP_EXAMPLE);
  }
  return { ok: true, plan: { laid: made, atoms: all, byPart: byPart.flatMap((f) => [...f]), drawnOut: options.labels === "drawnOut", ...(left ? { left } : {}), ...(ready ? { ready } : {}) } };
}

/** Of `atoms`, those still in `after`, and with them every atom it has that `before` had not. */
const standing = (before: Model, after: Model, atoms: readonly number[]): number[] => {
  const [was, there] = [new Set(before.atoms.map((a) => a.id)), new Set(after.atoms.map((a) => a.id))];
  return [...atoms.filter((id) => there.has(id)), ...after.atoms.flatMap((a) => (was.has(a.id) ? [] : [a.id]))];
};

/**
 * `clean_up` made: the one page call Clean-up ends in (store `relayout`), as it was planned - in the change set; every structure it
 * changed lit. Its answer: what it cleaned up, by its name now - and of those, what it cleaned up by a part; what was drawn so already,
 * nothing of it changed (`unchanged`); the atoms it added (those of a label drawn out, an H drawn to carry a wedge) and took away (a
 * group written by its name, an H no longer drawn); where every label was asked to be drawn out, those Clean-up could not draw out,
 * still written, each as a read gives it; what it left as drawn, in its own words; and what reads otherwise: the labels drawn out and
 * written, and nothing else.
 */
export function makeCleanUp(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: CleanUpPlan): Changed {
  const before = d();
  const readBefore = p.ready?.on === before.model ? p.ready.before : readsOf(before, inScope(before, scope), p.atoms);
  calls.relayout(p.laid);
  const after = d();
  const s = inScope(after, scope);
  if (after.model === before.model) return p.left ? nothingMoved(s, p.atoms, p.left) : { ok: false, why: "It is drawn so already: nothing was moved" };
  const there = new Set(after.model.atoms.map((a) => a.id));
  const was = new Set(before.model.atoms.map((a) => a.id));
  const unlaid = new Set(p.left?.atoms ?? []);
  const kept = p.atoms.filter((id) => there.has(id));
  const added = after.model.atoms.filter((a) => !was.has(a.id)).map((a) => a.id);
  const deleted = p.atoms.filter((id) => !there.has(id));
  const named = (ids: readonly number[]) => [...new Set(ids.flatMap((id) => (there.has(id) && !unlaid.has(id) ? [structureHolding(s, id)] : [])).filter((x): x is number => x !== undefined))].sort((x, y) => x - y).map((id) => refText({ structure: id }));
  const gone = new Set(deleted.map((id) => refText({ atom: id })));
  const reads = readsOtherwise(readBefore, p.ready?.out === after.model ? p.ready.after : readsOf(after, s, standing(before.model, after.model, p.atoms)), { gone: (ref) => gone.has(ref) });
  const changed = structuresChanged(before.model, after.model, s);
  const parts = named(p.byPart.filter((id) => changed.has(id)));
  // (a structure may hold none of the atoms it had: a methyl on the label OBz, written CO2Me on a phenyl drawn out)
  const cleaned = named([...p.atoms, ...added].filter((id) => changed.has(id)));
  const unchanged = named(p.atoms.filter((id) => !changed.has(id)));
  const stay = p.drawnOut ? after.model.atoms.filter((a) => a.el !== "*" && (a.abbrev || !isElementSymbol(a.el)) && named([a.id]).some((x) => cleaned.includes(x) || unchanged.includes(x))) : [];
  const lit = new Set([...kept, ...added].filter((id) => !unlaid.has(id) && changed.has(id)));
  return {
    ok: true,
    value: {
      cleaned,
      ...(unchanged.length ? { unchanged } : {}),
      ...(parts.length ? { parts } : {}),
      ...(added.length ? { added: added.map((id) => refText({ atom: id })) } : {}),
      ...(deleted.length ? { deleted: [...gone] } : {}),
      ...(stay.length ? { labelsLeft: Object.fromEntries(stay.map((a) => [refText({ atom: a.id }), labelTextOf(a)])) } : {}),
      ...(p.left ? { left: p.left.said } : {}),
      ...reads,
    },
    lit: { atoms: [...lit], bonds: after.model.bonds.filter((b) => lit.has(b.a) && lit.has(b.b)).map((b) => b.id) },
  };
}

/** The atoms of every structure of `after` (`s`) in which an atom, a bond or a look is other than it was, or one was added. (What it takes away leaves such a mark: the label an atom is written as, the wedge an H no longer carries.) */
function structuresChanged(before: Model, after: Model, s: InScope): Set<number> {
  const other = (x: object | undefined, y: object | undefined) => x !== y && JSON.stringify(x) !== JSON.stringify(y);
  const [atoms, bonds] = [new Map(before.atoms.map((a) => [a.id, a])), new Map(before.bonds.map((b) => [b.id, b]))];
  const ends = (b: Bond) => [b.a, b.b, ...(b.endpoints ?? [])];
  const touched = new Set([
    ...after.atoms.flatMap((a) => (other(a, atoms.get(a.id)) ? [a.id] : [])),
    ...after.bonds.flatMap((b) => (other(b, bonds.get(b.id)) ? ends(b) : [])),
  ]);
  return new Set([...s.structureAtoms].flatMap(([, ids]) => (ids.some((id) => touched.has(id)) ? ids : [])));
}
