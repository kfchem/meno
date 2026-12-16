/**
 * A PDF's compounds as a set, put by a conversation (docs/CONVERSATIONS.md, *A PDF's compounds as a set*): as the person's *Compounds
 * as a set* puts them (utils/compoundSetFill) - each row the structure its figures number, drawn as it was read, with its sources - but
 * of the numbers the conversation names, as `read` gives them: from what Meno holds of the PDF now, nothing more of it read for them.
 * Put whole at once, as one step (store `putCompounds`): in the set of that PDF's compounds where there is one, else in one made where
 * the person's goes - beside the PDF, where that lies in the frame; else in the clear room in the frame nearest the PDF. It does not
 * open the set in the column, nor go on filling it as the PDF is read: the column and what is read next are the person's.
 */
import { pdfRoom } from "../../../../lib/pdf/layout";
import type { WorkspaceDocument } from "../document";
import type { PdfItem } from "../store/types";
import { rowNumbers, type CompoundRow } from "../utils/compoundSet";
import { compoundRowsNow, compoundSetPlace } from "../utils/compoundRowsNow";
import { numbersRead, type LabelPlace } from "../utils/compoundIndex";
import { familyOf } from "../utils/pageStructures";
import { compoundsFilled, compoundSetAdded, compoundSetOf, compoundsName } from "../utils/compoundSetPage";
import { findSet } from "../workflow/flow";
import { frameOf, NO_ROOM, type Changed, type PageCalls, type Planned } from "./change";
import { boxesIn, roomIn, within } from "./figure";
import { inScope, nameRead, seenId, type Scope } from "./scope";
import { NO_SUCH } from "./tools";

type Box = { x0: number; y0: number; x1: number; y1: number };

export const COMPOUNDS_EXAMPLE = '{"what": "compounds as a set", "of": "pdf:2", "numbers": ["1", "4a"]}';

/** What putting a PDF's compounds will do: the rows of the numbers named, and where a set made for them goes; the numbers named whose structures could not be read. */
export type CompoundsPlan = { pdf: number; rows: CompoundRow[]; at: { x: number; y: number }; unread: string[] };

/** Whether a row is of number `n`: a number it is set by, or - a family's member its text names, under the family's drawing - the family's number. */
const rowOf = (r: CompoundRow, n: string) => r.sources.some((s) => s.label === n || (!!s.named && !!s.label && familyOf(s.label) === n));

/** The rows of the numbers `asked` (./compoundSet `compoundRows`), in their order: a number names the rows it is set by - and, of a family, the members its text names. */
export const rowsNamed = (rows: readonly CompoundRow[], asked: readonly string[]): CompoundRow[] => rows.filter((r) => asked.some((n) => rowOf(r, n)));

/** Two places of numbers in the order `read` gives a PDF's compounds (./tools `compoundsRead`): by page, then by figure, top down and left to right. */
const inReadOrder = (u: LabelPlace, v: LabelPlace) => u.page - v.page || u.figure[1] - v.figure[1] || u.figure[0] - v.figure[0];

/** A set's frame as a box, its corners in either order. */
const boxOfSet = (b: { x0: number; y0: number; x1: number; y1: number }): Box => ({ x0: Math.min(b.x0, b.x1), x1: Math.max(b.x0, b.x1), y0: Math.min(b.y0, b.y1), y1: Math.max(b.y0, b.y1) });

/**
 * Putting PDF `of`'s compounds numbered `numbers` planned: the PDF in scope, each number one Meno holds of it now - as `read` gives them
 * - and the rows they are on, worked out as the person's set works them out (utils/compoundRowsNow); where a set made
 * for them goes. Refused, saying why: a name not in scope, what is not a PDF, a number named twice or one Meno does not hold, none of
 * them read as a structure, the set of its compounds outside the frame or holding them already, and no room in the frame.
 */
export async function planCompounds(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>, boxes?: () => Box[]): Promise<Planned<CompoundsPlan>> {
  const named = nameRead(String(args.of));
  if (!named) return { ok: false, why: NO_SUCH };
  if ("why" in named) return { ok: false, why: `${named.why}: ${COMPOUNDS_EXAMPLE}` };
  if (named.kind !== "pdf") return { ok: false, why: `A set of compounds is made of a PDF's compounds: name the PDF as list names it, ${COMPOUNDS_EXAMPLE}` };
  const seen = inScope(page, scope);
  const pdf = seen.pdf.includes(named.id) ? (page.pdfs ?? []).find((p) => p.id === named.id) : undefined;
  if (!pdf) return { ok: false, why: NO_SUCH };
  const name = seenId("pdf", pdf.id);
  const asked = (args.numbers as unknown[]).map((n) => String(n).trim());
  if (new Set(asked).size !== asked.length) return { ok: false, why: `Name each number once: ${COMPOUNDS_EXAMPLE}` };
  const held = numbersRead(pdf.sha256);
  const not = asked.filter((n) => !held.has(n));
  if (not.length) {
    // (the first numbers in the order read gives them: by page, then figure, top down and left to right)
    const first = (ps: readonly LabelPlace[]) => [...ps].sort(inReadOrder)[0];
    const some = [...held].sort(([a, pa], [b, pb]) => inReadOrder(first(pa), first(pb)) || a.localeCompare(b)).slice(0, 3);
    return {
      ok: false,
      why: `${name} has no compound numbered ${not.map((n) => `"${n}"`).join(", ")} as Meno holds its compounds now: read gives the numbers it holds, ${held.size ? `such as ${some.map(([n]) => `"${n}"`).join(", ")}` : "none yet - Meno finds a PDF's numbers once it is open and the pointer has been over its words: ask the person to open it"}`,
    };
  }
  const { rows, unread } = await compoundRowsNow(pdf.sha256, pdf.pages.length);
  const mine = rowsNamed(rows, asked);
  // (a number whose structure could not be read, on no row put: said with the answer, as the person's set says it in its head)
  const notRead = asked.filter((n) => !mine.some((r) => rowOf(r, n)) && unread.some((u) => u.label === n));
  if (!mine.length) return { ok: false, why: `None of those compounds' structures could be read from ${name}: nothing was put` };
  // (the set of its compounds there is: theirs to go in - where it lies in the frame, and where they are not in it already)
  const had = compoundSetOf(page, pdf.sha256);
  if (had != null && !seen.set.includes(had)) return { ok: false, why: `The set of ${name}'s compounds lies outside the frame, and they go in it: ask the person to bring it into the frame` };
  if (had != null && compoundsFilled(page, had, mine, new Set()) === page) return { ok: false, why: `Those compounds are in ${seenId("set", had)} already: nothing was changed` };
  const at = placeOf(page, scope, pdf, mine, boxes?.() ?? boxesIn(page));
  if (!at) return { ok: false, why: NO_ROOM };
  return { ok: true, plan: { pdf: pdf.id, rows: mine, at, unread: notRead } };
}

/**
 * Where a set made for `rows` goes, its top left: where the person's goes (utils/compoundRowsNow `compoundSetPlace`) where it lies in
 * the frame as filled; else the clear room in the frame nearest the PDF (./figure `roomIn`); else none. Where a set of that PDF's
 * compounds is, they go in that one, and this place is not used.
 */
function placeOf(page: WorkspaceDocument, scope: Scope, pdf: PdfItem, rows: CompoundRow[], taken: Box[]): { x: number; y: number } | null {
  const at = compoundSetPlace(taken, pdf);
  if (compoundSetOf(page, pdf.sha256) != null) return at;
  const id = page.nextWorkflowId ?? 1;
  const set = findSet(compoundsFilled(compoundSetAdded(page, at, compoundsName(pdf.name)), id, rows, new Set()), id);
  if (!set) return at;
  const there = boxOfSet(set);
  const frame = frameOf(page, scope);
  if (within(there, frame)) return at;
  const room = pdfRoom(pdf);
  const best = roomIn(there.x1 - there.x0, there.y1 - there.y0, { x: (room.x0 + room.x1) / 2, y: (room.y0 + room.y1) / 2 }, frame, taken);
  return best && { x: at.x + best.x0 - there.x0, y: at.y + best.y0 - there.y0 };
}

/**
 * The compounds put as the person's are (store `putCompounds`): the set's name, the PDF's, and each row put by its structure's name
 * and its numbers - with the numbers named whose structures could not be read. The rows put lit.
 */
export function makeCompounds(d: () => WorkspaceDocument, calls: PageCalls, p: CompoundsPlan): Changed {
  const before = d();
  const first = before.nextId;
  const id = calls.putCompounds(p.pdf, p.rows, p.at);
  if (id == null) return { ok: false, why: "Those compounds are in its set already: nothing was changed" };
  const after = d();
  const had = new Set((findSet(before, id)?.members ?? []).flatMap((m) => ("structure" in m ? [m.structure.join()] : [])));
  const put = (findSet(after, id)?.members ?? []).flatMap((m) => ("structure" in m && !had.has(m.structure.join()) ? [m] : []));
  const atoms = after.model.atoms.filter((a) => a.id >= first).map((a) => a.id);
  const mine = new Set(atoms);
  const bonds = after.model.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)).map((b) => b.id);
  return {
    ok: true,
    value: {
      set: seenId("set", id),
      of: seenId("pdf", p.pdf),
      compounds: put.map((m) => ({ structure: seenId("structure", Math.min(...m.structure)), numbers: rowNumbers(m.record?.sources ?? []) })),
      ...(p.unread.length ? { unread: p.unread } : {}),
    },
    lit: { atoms, bonds },
  };
}
