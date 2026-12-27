/**
 * An arrow and the words over it taken from each other (docs/EDITOR-2D.md,
 * *An arrow and the words over it are two things*): what is done to the one
 * changes neither the look of it nor that of the other. An arrow is as long
 * as it was drawn, for its words, and those lie in the lines they were laid
 * in by it (`Caption.stands`), where they stood - until they are put over an
 * arrow anew, or stand over theirs again just as it lays them.
 */
import type { LayoutOptions } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Arrow, Caption, WordsStand } from "../store/types";
import { pageAsLaid, type ArrowWordsPage, type Laid } from "./arrowWords";

/** How a caption lies, `laid` over its arrow, from its own place. */
function standOf(c: Caption, laid: Laid): WordsStand {
  const [x, y] = [laid.x - c.x, laid.y - c.y];
  const breaks = [...(laid.breaks ?? [])];
  return laid.apart && laid.parts ? { breaks, over: laid.apart.over, parts: laid.parts.map((b) => ({ x: x + (b.x0 + b.x1) / 2, y: y + (b.y0 + b.y1) / 2 })) } : { breaks, parts: [{ x, y }] };
}

/** Whether words stand as they were typed, where they are kept. */
const asKept = (s: WordsStand) => !s.breaks.length && s.over == null && s.parts.every((p) => Math.hypot(p.x, p.y) < 1e-9);

/** A caption without how it stands. */
export function laidByItself<C extends Caption>(c: C): C {
  if (!c.stands) return c;
  const { stands: _stands, ...rest } = c;
  return rest as C;
}

/** Words over no arrow, which stand as they were typed: nothing to say of it. */
const plainly = <C extends Caption>(c: C): C => (c.stands && c.arrow == null && asKept(c.stands) ? laidByItself(c) : c);

/**
 * `page` with those of the captions `words` that their arrow lays standing by
 * themselves, as they lie, and that arrow as long as it is drawn: nothing on
 * it looks other than it did. The very page, where none is.
 */
export function withWordsStanding<P extends ArrowWordsPage>(page: P, words: ReadonlySet<number>, opts: LayoutOptions): P {
  const captions = page.captions ?? [];
  const parted = captions.filter((c) => words.has(c.id) && c.arrow != null && !c.stands);
  if (!parted.length) return page;
  const drawn = pageAsLaid(page, opts);
  const lies = new Map(drawn.captions.map((c) => [c.id, c]));
  const lines = new Map(drawn.arrows.map((a) => [a.id, a]));
  const [of, own] = [new Set(parted.map((c) => c.arrow)), new Set(parted)];
  return {
    ...page,
    arrows: page.arrows.map((a) => (of.has(a.id) ? (lines.get(a.id) ?? a) : a)),
    captions: captions.map((c) => (own.has(c) ? { ...c, stands: standOf(c, lies.get(c.id)!) } : c)),
  };
}

/**
 * `page` with those of the captions `words` that stand by themselves laid by
 * their arrow again, where it lays all of them just as they stand and is no
 * longer or shorter for it; those over no arrow that stand as they were typed,
 * plain words. The very page, where there are none.
 */
export function withWordsLaidAgain<P extends ArrowWordsPage>(page: P, words: ReadonlySet<number>, opts: LayoutOptions): P {
  const captions = page.captions ?? [];
  const those = captions.filter((c) => words.has(c.id) && c.stands);
  if (!those.length) return page;
  const by = new Set(those.map((c) => c.arrow).filter((a) => a != null));
  let again = new Set<number>();
  if (by.size) {
    const now = pageAsLaid(page, opts);
    const then = pageAsLaid({ ...page, captions: captions.map((c) => (words.has(c.id) && c.arrow != null ? laidByItself(c) : c)) }, opts);
    const near = (p: number, q: number) => Math.abs(p - q) < 1e-6 * NOMINAL_BOND_LENGTH;
    const [arrows, lies] = [new Map(then.arrows.map((a) => [a.id, a])), new Map(then.captions.map((c) => [c.id, c]))];
    const sameArrow = (a: Arrow) => {
      const b = arrows.get(a.id)!;
      return near(a.x, b.x) && near(a.y, b.y) && near(a.length, b.length);
    };
    const same = (c: Laid) => {
      const l = lies.get(c.id)!;
      return near(c.x, l.x) && near(c.y, l.y) && (c.breaks ?? []).join() === (l.breaks ?? []).join() && c.apart?.over === l.apart?.over && near(c.apart?.y ?? 0, l.apart?.y ?? 0);
    };
    const held = new Set(now.arrows.filter((a) => by.has(a.id) && sameArrow(a) && now.captions.every((c) => c.arrow !== a.id || same(c))).map((a) => a.id));
    again = new Set(those.filter((c) => c.arrow != null && held.has(c.arrow)).map((c) => c.id));
  }
  const next = captions.map((c) => (again.has(c.id) ? laidByItself(c) : words.has(c.id) ? plainly(c) : c));
  return next.some((c, i) => c !== captions[i]) ? { ...page, captions: next } : page;
}

/** Things taken from a page by themselves, or moved on it (`arrows`, `captions` of it): an arrow whose words are not among them, or some of them, as long as it is drawn; words whose arrow is not, as they stand - the others as they are kept. */
export function asTaken<A extends Arrow, C extends Caption>(page: ArrowWordsPage, arrows: readonly A[], captions: readonly C[], opts: LayoutOptions): { arrows: A[]; captions: C[] } {
  const [lines, words] = [new Set(arrows.map((a) => a.id)), new Set(captions.map((c) => c.id))];
  const parted = new Set((page.captions ?? []).filter((c) => c.arrow != null && !c.stands && lines.has(c.arrow) !== words.has(c.id)).map((c) => c.id));
  if (!parted.size) return { arrows: arrows.slice(), captions: captions.slice() };
  const now = withWordsStanding(page, parted, opts);
  const [drawn, stand] = [new Map(now.arrows.map((a) => [a.id, a])), new Map((now.captions ?? []).map((c) => [c.id, c.stands]))];
  return {
    // (their places and lengths, not all of them: what they are taken with may have been given to them since)
    arrows: arrows.map((a) => {
      const d = drawn.get(a.id);
      return d && page.arrows.some((p) => p.id === a.id && p !== d) ? { ...a, x: d.x, y: d.y, angle: d.angle, length: d.length, ...(d.corners ? { corners: d.corners } : {}), ...(d.branches ? { branches: d.branches } : {}) } : a;
    }),
    captions: captions.map((c) => (parted.has(c.id) && stand.get(c.id) && !asKept(stand.get(c.id)!) ? { ...c, stands: stand.get(c.id)! } : c)),
  };
}

/** How words stand once they are written anew, `now` for `was`: their lines begin with the words they began with, those before what changed and those after it. */
export function standsWritten(s: WordsStand, was: string, now: string): WordsStand {
  if (was === now) return s;
  let head = 0;
  while (head < Math.min(was.length, now.length) && was[head] === now[head]) head++;
  let tail = 0;
  while (tail < Math.min(was.length, now.length) - head && was[was.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  const breaks = s.breaks.flatMap((b) => (b <= head ? [b] : b >= was.length - tail ? [b + now.length - was.length] : []));
  return { ...s, breaks };
}

/** How words stand as a file or a copy says it, their text `text`: none, where it does not read. */
export function standsRead(v: unknown, text: string): { stands?: WordsStand } {
  const s = v as Partial<WordsStand> | null | undefined;
  if (!s || typeof s !== "object" || !Array.isArray(s.breaks) || !Array.isArray(s.parts)) return {};
  const breaks = s.breaks.filter((b) => Number.isInteger(b) && b > 0 && b < text.length).sort((p, q) => p - q);
  const parts = s.parts.filter((p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y)).map(({ x, y }) => ({ x, y }));
  const lines = breaks.length + text.split("\n").length;
  const two = Number.isInteger(s.over) && s.over! > 0 && s.over! < lines && parts.length === 2;
  if (parts.length !== s.parts.length || (!two && parts.length !== 1)) return {};
  return { stands: { breaks, ...(two ? { over: s.over } : {}), parts } };
}
