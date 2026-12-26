/**
 * Where the words over a reaction arrow may go on to another line, and
 * where they do in the room they have (docs/EDITOR-2D.md, *Text*): after a
 * comma, or at a space - never within a formula or a name (1,4-dioxane),
 * between a number and what it counts (0 °C, 1.2 equiv, 10 mol %, 2 h) or in
 * a range (0 to 25 °C), and within a bracket only where the bracket is wider
 * than the room. A line the person typed stays a line. Pure: no DOM.
 */

/** A number as conditions have them - signed, a range, a ratio, about or below one - after a bracket that opens with it. */
const NUMBER = /^[([{]*[~≈<>≤≥±]?[−-]?\d+([.,]\d+)?([–:/-][−-]?\d+([.,]\d+)?)*$/u;
/** What follows a number and is no unit of it: what goes on to something else. */
const GOES_ON = new Set(["to", "then", "and", "or", "in", "at", "for", "with", "of", "on", "by", "from", "under", "over", "until", "via"]);
/** Between two numbers, a range or a product of the two. */
const BETWEEN = new Set(["to", "–", "-", "−", "×", "x", ":", "/", "±"]);
/** Written before what it says something of. */
const BEFORE = new Set(["pH", "ca.", "ca", "approx.", "~", "≈", "<", ">", "≤", "≥", "±", "=", "·", "•", "⋅"]);
/** Written after what it says something of. */
const AFTER = new Set(["%", "=", "·", "•", "⋅"]);
/** A step's number or letter, where a step begins: 1), (a), ii. */
const STEP = /^\(?(\d{1,2}|[a-z]|[ivx]{1,4})[.)]$/;
/** A locant, or a letter as one: what stands before a comma within a name (1,4-, N,N-, 2',3'-). */
const LOCANT = /^[([{]*(\d{1,2}[a-z]?|[A-Zα-ω])['′″]*$/u;

/** Words kept on one line, and what a line begun with them breaks: a bracket's content, and whether what is before them ends with a comma or the like. */
type Unit = { from: number; to: number; inBracket: boolean; afterComma: boolean };

/** For each place in `line`, whether it is within a bracket that is closed. */
function bracketed(line: string): boolean[] {
  const within = new Array<number>(line.length + 1).fill(0);
  const open: number[] = [];
  [...Array(line.length).keys()].forEach((i) => {
    if ("([{".includes(line[i])) open.push(i);
    else if (")]}".includes(line[i]) && open.length) {
      const from = open.pop()!;
      within[from + 1]++;
      within[i + 1]--;
    }
  });
  let depth = 0;
  return within.map((d) => (depth += d) > 0);
}

/** A typed line's words as they are kept together on a line, each with where it lies in the text (`at`, where the line begins). */
export function wordUnits(line: string, at = 0): Unit[] {
  const inside = bracketed(line);
  const words = [...line.matchAll(/\S+/g)].map((m) => ({ text: m[0], from: m.index }));
  const out: Unit[] = [];
  words.forEach((w, i) => {
    const before = words[i - 1]?.text;
    const next = words[i + 1]?.text;
    const own = w.text.replace(/[.,;:)\]}]+$/u, "");
    const kept =
      before != null &&
      ((NUMBER.test(before) && ((/^[\p{L}%°º℃℉µμΩÅ‰]/u.test(own) && !GOES_ON.has(own)) || (BETWEEN.has(w.text) && next != null && NUMBER.test(next.replace(/[.,;:)\]}]+$/u, ""))))) ||
        (i > 1 && BETWEEN.has(before) && NUMBER.test(words[i - 2].text) && NUMBER.test(own)) ||
        BEFORE.has(before) ||
        AFTER.has(own) ||
        (STEP.test(before) && (i === 1 || /[,;]$/.test(words[i - 2].text))));
    // (a comma with no space after it: between two things, not within a name, a number or a bracket)
    const cuts = [0];
    for (let k = 1; k < w.text.length; k++)
      if (w.text[k - 1] === "," && !inside[w.from + k - 1] && !LOCANT.test(w.text.slice(cuts[cuts.length - 1], k - 1))) cuts.push(k);
    cuts.forEach((c, k) => {
      const to = at + w.from + (cuts[k + 1] ?? w.text.length);
      if (k === 0 && kept) out[out.length - 1].to = to;
      else out.push({ from: at + w.from + c, to, inBracket: k === 0 && inside[w.from], afterComma: k > 0 || (before != null && /[,;]$/.test(before)) });
    });
  });
  return out;
}

/**
 * Where the lines of `text` begin in a room `room` wide - each line but the
 * typed ones - given how wide a part of it is set (`wide`, from and up to a
 * place): none where every typed line fits. The fewest breaks within a
 * bracket, then the fewest lines, then the fewest breaks not after a comma,
 * then each line as full as it can be, from the first. Words kept together
 * that are wider than the room have a line of their own.
 */
export function wordBreaks(text: string, room: number, wide: (from: number, to: number) => number): number[] {
  const out: number[] = [];
  let at = 0;
  for (const line of text.split("\n")) {
    const units = wordUnits(line, at);
    at += line.length + 1;
    if (units.length < 2 || wide(units[0].from, units[units.length - 1].to) <= room) continue;
    // (from the last: what is left from each unit on set best, and where its first line ends)
    const cost = new Array<number>(units.length + 1).fill(0);
    const ends = new Array<number>(units.length).fill(0);
    for (let i = units.length - 1; i >= 0; i--) {
      cost[i] = Infinity;
      for (let j = i + 1; j <= units.length; j++) {
        if (j > i + 1 && wide(units[i].from, units[j - 1].to) > room) break;
        const u = units[j] as Unit | undefined;
        const c = cost[j] + 1e3 + (u ? (u.inBracket ? 1e6 : 0) + (u.afterComma ? 0 : 1) : 0);
        if (c <= cost[i]) [cost[i], ends[i]] = [c, j];
      }
    }
    for (let i = ends[0]; i < units.length; i = ends[i]) out.push(units[i].from);
  }
  return out;
}
