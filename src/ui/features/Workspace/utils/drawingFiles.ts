/**
 * A file whose reader, a plugin's, gives a drawing (lib/io/kinds
 * `Kind.drawing`), read for the page: what it gave, held to what a drawing
 * may be (lib/io/drawingGiven), read by the record's own reader as a copy
 * is - so that it is put down as a copy is, in the workspace's style, laid
 * out as the file has it - and what of the file is not on the page as it
 * was there said once, in the corner; what is drawn as something near it,
 * by the mark of the thing it is, too (./nearlyRead).
 */
import type { Dropped, NotCarried } from "../../../../lib/io/drawingGiven";
import type { Kind } from "../../../../lib/io/kinds";
import { reading } from "../../../../lib/calc/reading";
import { useNotices } from "../../../notices";
import type { Drawn } from "../store/types";
import { atomAs } from "./atomAs";
import { readRecord } from "./copyPaste";
import { H_CHOSEN_SAID } from "./fileDrawn";
import { nearlyPut } from "./nearlyRead";
import { leftOutList, leftOutSaid, leftTogether, type LeftOut } from "./readNotes";

/** What file `name` holds - `held`, its text, or its bytes where its kind is bytes - as its reader's drawing: what is not on the page as the file has it said, on the page of the workspace it is read for (`on`, its store: ./io `processFileContent`). */
export async function drawingOfFile(name: string, held: string | Uint8Array, kind: Kind, on?: object): Promise<Drawn> {
  const { record, dropped, notCarried, chosen, starts } = await reading().drawing(name, held, kind);
  const read = readRecord(JSON.stringify(record));
  if (!read) throw new Error(`${name || "The file"} could not be read.`);
  const { leftOut, ...drawn } = read;
  // (an H the file does not place, put where another atom could have carried it: said on the atom, as of any file - ./fileDrawn)
  for (const { atom, or } of chosen) {
    const a = drawn.atoms.find((x) => x.id === atom);
    if (a) a.unsure = { said: [H_CHOSEN_SAID], as: atomAs(a, drawn.bonds), ...(or.length ? { or } : {}) };
  }
  const said = notAsInFile(name || "the file", dropped, notCarried, leftOut);
  if (said) useNotices.on(on).getState().show({ id: `left-out ${name}`, ...said });
  // (and what is drawn as something near it, on the things it is of: said by their mark till they are changed - ./nearlyRead)
  const marked = nearlyPut(drawn, notCarried.list, name || "the file");
  return starts.length ? { ...marked, starts } : marked;
}

/** How many things are named before the rest are counted. */
const NAMED = 5;
const and = (parts: readonly string[]) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
const counted = (n: number, one: string, several: string) => (n > 0 ? [`${n} ${n === 1 ? one : several}`] : []);
/** The first of `parts`, and how many more there are, `more` besides. */
const firstOf = (parts: readonly string[], more = 0) => and([...parts.slice(0, NAMED), ...counted(parts.length - Math.min(parts.length, NAMED) + more, "more", "more")]);

/**
 * What is said of a file whose drawing is not all the file holds: what was
 * left out - by the reader, whose names those are, and by Meno, of what the
 * reader gave - what is drawn as something near it, and what the file held
 * damaged. Null where nothing was.
 */
export function notAsInFile(name: string, dropped: Dropped, notCarried: { list: readonly NotCarried[]; more: number }, unread?: LeftOut): { title: string; text: string } | null {
  const { arrows, pluses, captions, shapes, inks, relations, curvedArrows, groups } = dropped.things;
  const { earlier, ...left } = leftTogether(unread, { arrow: arrows ?? 0, plus: pluses ?? 0, caption: captions ?? 0, shape: shapes ?? 0, ink: inks ?? 0, push: relations ?? 0 });
  const list = leftOutList(left);
  const of = (how: NotCarried["how"]) => notCarried.list.filter((n) => n.how === how);
  const out = [
    ...of("left-out").map((n) => `${n.count} ${n.what}`),
    ...(list ? [list] : []),
    ...counted(curvedArrows ?? 0, "curved arrow", "curved arrows"),
    ...counted(groups ?? 0, "group that brackets stand for", "groups that brackets stand for"),
    ...counted(dropped.details, "detail of the drawing", "details of the drawing"),
    ...counted(dropped.foreign, "thing no drawing holds", "things no drawing holds"),
  ];
  const near = of("nearly").map((n) => `${n.count} ${n.what}${n.as ? ` as ${n.as}` : ""}`);
  const damaged = of("damaged").map((n) => `${n.count} ${n.what}`);
  const said = [
    ...(out.length || notCarried.more ? [`Left out: ${firstOf(out, notCarried.more)}.`] : []),
    ...(near.length ? [`Drawn as the nearest there is: ${firstOf(near)}.`] : []),
    ...(damaged.length ? [`Damaged in the file, and left out: ${firstOf(damaged)}.`] : []),
  ];
  const old = leftOutSaid(earlier ? { earlier } : null);
  if (!said.length && !old) return null;
  return {
    title: out.length || notCarried.more || damaged.length ? "Part of the file left out" : "Part of the file drawn otherwise",
    text: [...said, ...(old ? [old] : []), `The rest of ${name} opened.`].join(" "),
  };
}
