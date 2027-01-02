/**
 * A PDF's compounds as a set, put by a conversation (docs/CONVERSATIONS.md, *A PDF's compounds as a set*): as the person's *Compounds
 * as a set* puts them (utils/compoundSetFill) - each row the structure its figures number, drawn as it was read, with its sources - but
 * of the numbers the conversation names, as `read` gives them. The PDF's pages are read for their numbers first, as the person's menu
 * reads them (`readAwhile`), and the call answers from what Meno holds of it once they have been, or once it has waited long enough.
 * Put whole at once, as one step (store `putCompounds`): in the set of that PDF's compounds where there is one, else in one made where
 * the person's goes - beside the PDF, where that lies in the frame; else in the clear room in the frame nearest the PDF. It does not
 * open the set in the column, nor go on filling it as the PDF is read: the column and what is read next are the person's.
 */
import { pdfRoom } from "../../../../lib/pdf/layout";
import type { WorkspaceDocument } from "../document";
import type { PdfItem } from "../store/types";
import { rowNumbers, type CompoundRow } from "../utils/compoundSet";
import { compoundRowsIn, compoundSetPlace, readCompounds } from "../utils/compoundRowsNow";
import { analyzedPercent, indexGoing, indexLeft, indexPlaces, indexProgress, indexStopped, numbersRead } from "../utils/compoundIndex";
import { familyOf } from "../utils/compoundWords";
import { compoundsFilled, compoundSetAdded, compoundSetOf, compoundsThere } from "../utils/compoundSetPage";
import { findSet } from "../workflow/flow";
import { frameOf, no, NO_ROOM, onPdf, type Changed, type PageCalls, type Planned } from "./change";
import { boxesIn, roomIn, within } from "./figure";
import { inScope, nameRead, seenId, type Scope } from "./scope";
import { NO_SUCH } from "./tools";

type Box = { x0: number; y0: number; x1: number; y1: number };

export const COMPOUNDS_EXAMPLE = '{"what": "compounds as a set", "of": "pdf:2", "numbers": ["1", "4a"]}';

/** How long a call waits for a PDF's pages to be read for their numbers before it answers from what Meno holds of it: chosen, not measured. */
export const READING_WAIT_MS = 30_000;

/**
 * PDF `p`'s pages read for their compounds' numbers, as the person's *Compounds as a set* reads them (utils/compoundRowsNow
 * `readCompounds`) - none read again that has been - and waited for till every page has been gone through, or `READING_WAIT_MS` has
 * passed: whether it is still being read. Its reading goes on after, as the person's does. One
 * the person stopped is not begun again for a call: that is theirs to do.
 */
export async function readAwhile(p: Pick<PdfItem, "sha256" | "name" | "pages">): Promise<boolean> {
  if (indexStopped(p.sha256)) return false;
  let stop: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<void>((go) => {
    stop = setTimeout(go, READING_WAIT_MS);
  });
  try {
    await Promise.race([readCompounds(p.sha256, p.name, p.pages.length), waited]);
  } finally {
    clearTimeout(stop);
  }
  return indexGoing(p.sha256) && !indexStopped(p.sha256);
}

/** What putting a PDF's compounds will do: the rows of the numbers named, and where a set made for them goes; the numbers named whose structures could not be read. */
export type CompoundsPlan = { pdf: number; rows: CompoundRow[]; at: { x: number; y: number }; unread: string[] };

/** Whether a row is of number `n`: a number it is set by, or - a family's member its text names, under the family's drawing - the family's number. */
const rowOf = (r: CompoundRow, n: string) => r.sources.some((s) => s.label === n || (!!s.named && s.named !== s.at && !!s.label && familyOf(s.label) === n));

/** The rows of the numbers `asked` (./compoundSet `compoundRows`), in their order: a number names the rows it is set by - and, of a family, the members its text names. */
export const rowsNamed = (rows: readonly CompoundRow[], asked: readonly string[]): CompoundRow[] => rows.filter((r) => asked.some((n) => rowOf(r, n)));

/** A set's frame as a box, its corners in either order. */
const boxOfSet = (b: { x0: number; y0: number; x1: number; y1: number }): Box => ({ x0: Math.min(b.x0, b.x1), x1: Math.max(b.x0, b.x1), y0: Math.min(b.y0, b.y1), y1: Math.max(b.y0, b.y1) });

/**
 * Putting PDF `of`'s compounds numbered `numbers` planned: the PDF in scope, its pages read for their numbers (`readAwhile`), each
 * number one Meno holds of it then - as `read` gives them - and the rows they are on, worked out as the person's set works them out
 * (utils/compoundRowsNow); where a set made for them goes. Refused, saying why: a name not in scope, what is not a PDF, a number named
 * twice, one Meno does not hold - while the PDF is still being read, said so - none of them read as a structure, the set of its
 * compounds outside the frame or holding them already, and no room in the frame.
 */
export async function planCompounds(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>, boxes?: () => Box[]): Promise<Planned<CompoundsPlan>> {
  const named = nameRead(String(args.of), COMPOUNDS_EXAMPLE);
  if (!named) return { ok: false, why: NO_SUCH };
  if ("why" in named) return { ok: false, why: named.why };
  if (named.kind !== "pdf") return { ok: false, why: `A set of compounds is made of a PDF's compounds. Name the PDF as list names it: ${COMPOUNDS_EXAMPLE}` };
  const seen = inScope(page, scope);
  const pdf = seen.pdf.includes(named.id) ? (page.pdfs ?? []).find((p) => p.id === named.id) : undefined;
  if (!pdf) return { ok: false, why: NO_SUCH };
  const asked = (args.numbers as unknown[]).map((n) => String(n).trim());
  if (new Set(asked).size !== asked.length) return { ok: false, why: `Name each number once: ${COMPOUNDS_EXAMPLE}` };
  // (its pages read for their numbers first, as the person's Compounds as a set reads them - for a while, then what is held)
  const reading = await readAwhile(pdf);
  // (deleted from the page meanwhile, and open nowhere else: analyzed no further, and not there to be asked of)
  if (indexLeft(pdf.sha256)) return { ok: false, why: NO_SUCH };
  const held = numbersRead(pdf.sha256);
  const not = asked.filter((n) => !held.has(n));
  if (not.length) {
    const numbers = not.map((n) => `"${n}"`).join(", ");
    const so = indexProgress(pdf.sha256);
    if (indexStopped(pdf.sha256)) {
      return { ok: false, why: `The person stopped the analysis of the PDF${so ? ` at ${analyzedPercent(so)} %` : ""}, and Meno has found no compound numbered ${numbers} in what was analyzed: only they can go on with it, by Compounds as a set in the PDF's right-click menu` };
    }
    if (reading) {
      return { ok: false, why: `Meno is still analyzing the PDF${so ? ` (${analyzedPercent(so)} % so far)` : ""} and has found no compound numbered ${numbers} in it yet: read it again shortly for the numbers it holds` };
    }
    // (the first numbers in the order `read` gives them, the PDF's: ./tools `compoundsRead`)
    const some = [...new Set(indexPlaces(pdf.sha256).map((p) => p.label))].slice(0, 3);
    return {
      ok: false,
      why: `The PDF has no compound numbered ${numbers} as Meno holds its compounds now: ${held.size ? `it holds such numbers as ${some.map((n) => `"${n}"`).join(", ")}` : "Meno found no numbered compound in it"}`,
    };
  }
  // (as the set they go in has them: one filled from other PDFs too - a paper's supporting information - joined with those)
  const had = compoundSetOf(page, pdf.sha256);
  const { rows, unread } = await compoundRowsIn(page, had, pdf);
  const mine = rowsNamed(rows, asked);
  // (a number whose structure could not be read, on no row put: said with the answer, as the person's set says it in its head)
  const notRead = asked.filter((n) => !mine.some((r) => rowOf(r, n)) && unread.some((u) => u.label === n));
  if (!mine.length) return { ok: false, why: `None of those compounds' structures could be read from the PDF: nothing was put` };
  // (the set of its compounds there is: theirs to go in - where it lies in the frame, and where they are not in it already)
  if (had != null && !seen.set.includes(had)) return { ok: false, why: `The set of the PDF's compounds lies outside the frame, and they go in it: ask the person to bring it into the frame` };
  if (had != null && compoundsThere(page, had, mine)) return no("Those compounds are in the PDF's set already: nothing was changed", "Read the set", `{"id": "${seenId("set", had)}"}`);
  const at = placeOf(page, scope, pdf, mine, boxes?.() ?? boxesIn(page));
  if (!at) return { ok: false, why: NO_ROOM };
  return { ok: true, plan: { pdf: pdf.id, rows: mine, at, unread: notRead } };
}

/**
 * Where a set made for `rows` goes, its top left: where the person's goes (utils/compoundRowsNow `compoundSetPlace`) where it lies in
 * the frame as filled and on no PDF; else the clear room in the frame nearest the PDF (./figure `roomIn`); else none. Where a set of
 * that PDF's compounds is, they go in that one, and this place is not used - none, where that one would grow onto a PDF.
 */
function placeOf(page: WorkspaceDocument, scope: Scope, pdf: PdfItem, rows: CompoundRow[], taken: Box[]): { x: number; y: number } | null {
  const at = compoundSetPlace(taken, pdf);
  const had = compoundSetOf(page, pdf.sha256);
  if (had != null) {
    // (its set there grows by the rows: not onto a PDF it does not lie on already)
    const [was, grown] = [page, compoundsFilled(page, had, rows, { again: true })].map((d) => findSet(d, had));
    return was && grown && !onPdf(page, boxOfSet(was)) && onPdf(page, boxOfSet(grown)) ? null : at;
  }
  const id = page.nextWorkflowId ?? 1;
  const set = findSet(compoundsFilled(compoundSetAdded(page, at, pdf), id, rows), id);
  if (!set) return at;
  const there = boxOfSet(set);
  const frame = frameOf(page, scope);
  if (within(there, frame) && !onPdf(page, there)) return at;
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
