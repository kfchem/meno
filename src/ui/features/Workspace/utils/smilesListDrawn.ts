/**
 * The lines of a list of SMILES (./smilesList), as structures to be put on the page: each laid out in turn as one SMILES pasted is, through
 * the one door (chem/fromSmiles `smilesArriving`), with its name in its record; and what is said of them once they are there - those left
 * out, what a drawing does not show, and the stereo they leave open, counted together, with the structures that leave it.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { arrowEnds } from "../../../../lib/chem/reactionScheme";
import type { DrawingStyle } from "../../../../lib/chem/style";
import type { Property } from "../../../../lib/entry";
import { drawnBox } from "../../../../utils/importers";
import { smilesArriving } from "../chem/cleaningAsked";
import { OPEN_NOT_TOLD, smilesSaid, withoutStereoOpen, type Arrived, type Opens, type OpenTold, type StereoOpen } from "../chem/openSaid";
import { drawnHashesAsked } from "../workflow/entries";
import type { Drawn, DrawnModel, Model } from "../store/types";
import { editorLayoutOptions } from "../layoutOptions";
import { movedBy, numberedApart } from "./renumbered";
import type { ListedSmiles } from "./smilesList";

export type ListDrawn = {
  /** Those laid out, in the list's order. */
  drawn: DrawnModel[];
  /** Where a line of the list is a reaction: all of them as they go on the page, one under another, each name before its line - no set, which holds structures and no arrow. */
  rows?: Drawn;
  /** What is said of them as they go down: none where there is nothing to say. */
  said: (open?: OpenTold) => string;
  /** What they leave open, their atoms told by their places among all of theirs. */
  opens: Opens;
};

/** What a drawn structure's name is in its record. */
const named = (name: string): Property => ({ value: name, unit: "none", label: true, status: "computed" });

/** What a line is called where something is said of it. */
const called = (row: ListedSmiles): string => row.name || row.smiles;

/** How many lines what is said names. */
const NAMED = 3;
const listOf = (all: readonly string[]): string => {
  const names = all.slice(0, NAMED);
  if (all.length > NAMED) names.push(`${all.length - NAMED} more`);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
};
const namesOf = (rows: readonly ListedSmiles[]): string => listOf(rows.map(called));

/**
 * Which of several structures (`came`, in the set's order) what is said of the stereo they leave open is about, before it: each by its
 * name, one without by its place in the set, as the set's table numbers it. None of one alone. Counted anew of an edited drawing, it is
 * told of the centres alone (`at`): with a double bond or an axis open beside them, none is named rather than some.
 */
function openOf(open: OpenTold | undefined, came: readonly { row: ListedSmiles; arrived: Pick<Arrived, "atoms"> }[]): string {
  if (!open || open === OPEN_NOT_TOLD || came.length < 2) return "";
  let first = 0;
  const from = came.map(({ arrived }) => (first += arrived.atoms.length) - arrived.atoms.length);
  const of = open.of ?? (open.bonds || open.axes || open.ends ? [] : [...new Set((open.at ?? []).map((i) => from.filter((f) => f <= i).length - 1))]);
  if (!of.length) return "";
  // (none of them with a name: "structures 1 and 3")
  const nameless = of.length > 1 && of.every((k) => !came[k].row.name);
  return `${nameless ? `structures ${listOf(of.map((k) => String(k + 1)))}` : listOf(of.map((k) => came[k].row.name || `structure ${k + 1}`))}: `;
}

/** Each of `rows` laid out in `style`; one that cannot be is left out, and said. Let go of with `signal`: null. */
export async function smilesListDrawn(rows: readonly ListedSmiles[], style: DrawingStyle, signal: AbortSignal): Promise<ListDrawn | null> {
  const came: { row: ListedSmiles; arrived: Arrived }[] = [];
  const left: ListedSmiles[] = [];
  for (const row of rows) {
    if (signal.aborted) return null;
    try {
      came.push({ row, arrived: await smilesArriving(row.smiles, style, "ignore", signal) });
    } catch (e) {
      if (signal.aborted) return null;
      console.warn("a structure of the list pasted is left out", e);
      left.push(row);
    }
  }
  const drawn = came.map(({ row, arrived }): DrawnModel => ({ ...withoutStereoOpen(arrived), ...(row.name ? { record: { properties: { name: named(row.name) } } } : {}) }));
  // (what each is, worked out off the page's thread before its record asks it: workflow/entries `placedRecord`)
  for (const m of drawn) if (m.record) await drawnHashesAsked(m, [m.atoms.map((a) => a.id)]);
  if (signal.aborted) return null;
  // (what is said of each, the same words once with the lines they are of)
  const about = new Map<string, ListedSmiles[]>();
  for (const { row, arrived } of came) {
    const said = smilesSaid(arrived);
    if (said) about.set(said, [...(about.get(said) ?? []), row]);
  }
  const laid = came.some(({ arrived }) => arrived.arrows?.length) ? inRows(came, style) : undefined;
  return {
    drawn,
    ...(laid ? { rows: laid } : {}),
    opens: opensOfAll(came.map((c) => c.arrived)),
    said: (open) =>
      [
        ...(left.length ? [`${namesOf(left)} could not be laid out, and ${left.length === 1 ? "was" : "were"} left out.`] : []),
        ...[...about].map(([said, of]) => `${namesOf(of)}: ${said}`),
        openOf(open, came) + smilesSaid({ stereoOpen: open }),
      ]
        .filter(Boolean)
        .join(" "),
  };
}

/** How far apart the rows of a list with a reaction in it are, and a name from its row: in bonds. */
const ROW_GAP_BONDS = 2;

/** A list with a reaction in it, as it goes on the page: each line's structure or scheme a row, one under another, their left ends in line, each one's name as words before it, at its arrow's height. */
function inRows(came: readonly { row: ListedSmiles; arrived: Arrived }[], style: DrawingStyle): Drawn {
  const gap = ROW_GAP_BONDS * NOMINAL_BOND_LENGTH;
  const opts = editorLayoutOptions(style);
  const models: Model[] = [];
  const arrows: NonNullable<Drawn["arrows"]> = [];
  const pluses: NonNullable<Drawn["pluses"]> = [];
  const captions: NonNullable<Drawn["captions"]> = [];
  let top = 0;
  for (const { row, arrived } of came) {
    const ends = (arrived.arrows ?? []).flatMap((a) => Object.values(arrowEnds(a)));
    const ink = drawnBox(arrived);
    const box = { x0: Math.min(ink.minX, ...ends.map((p) => p.x)), y0: Math.min(ink.minY, ...ends.map((p) => p.y)), y1: Math.max(ink.maxY, ...ends.map((p) => p.y)) };
    const [dx, dy] = [-box.x0, top - box.y1];
    const moved = <T extends { x: number; y: number }>(t: T): T => ({ ...t, x: t.x + dx, y: t.y + dy });
    models.push(movedBy({ atoms: arrived.atoms, bonds: arrived.bonds }, dx, dy));
    for (const a of arrived.arrows ?? []) arrows.push({ ...moved(a), id: arrows.length + 1 });
    for (const p of arrived.pluses ?? []) pluses.push({ ...moved(p), id: pluses.length + 1 });
    if (row.name) {
      const y = arrived.arrows?.length ? arrived.arrows[0].y : (box.y0 + box.y1) / 2;
      const { halfW } = wordsSet({ text: row.name, x: 0, y: 0 }, opts, labelSetOf(opts));
      captions.push({ id: captions.length + 1, x: -gap - halfW, y: y + dy, text: row.name });
    }
    top -= box.y1 - box.y0 + gap;
  }
  return { ...numberedApart(models), arrows, ...(pluses.length ? { pluses } : {}), ...(captions.length ? { captions } : {}) };
}

/** What several structures leave open, worked out one after another and counted together; not told only where nothing is known to be open and one of them could not be told. */
export function opensOfAll(all: readonly Pick<Arrived, "atoms" | "opens">[]): Opens {
  return async (stop) => {
    const sum: Required<StereoOpen> = { centres: 0, bonds: 0, axes: 0, ends: 0, at: [], of: [] };
    let untold = false;
    let first = 0;
    for (const [k, { atoms, opens }] of all.entries()) {
      const open = await opens?.(stop);
      if (stop?.aborted) return undefined;
      if (open === OPEN_NOT_TOLD) untold = true;
      else if (open) {
        for (const kind of ["centres", "bonds", "axes", "ends"] as const) sum[kind] += open[kind] ?? 0;
        sum.of = [...sum.of, k];
        sum.at = [...sum.at, ...(open.at ?? []).map((i) => first + i)];
      }
      first += atoms.length;
    }
    return sum.centres || sum.bonds || sum.axes || sum.ends ? sum : untold ? OPEN_NOT_TOLD : undefined;
  };
}
