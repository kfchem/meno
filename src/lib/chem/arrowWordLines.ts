/**
 * Where the words over a reaction arrow may go on to another line, and
 * where they do in the room they have (docs/EDITOR-2D.md, *Text*): after a
 * comma, or at a space - never within a formula or a name (1,4-dioxane),
 * between a number and what it counts (0 °C, 1.2 equiv, 10 mol %, 2 h) or in
 * a range (0 to 25 °C), and within a bracket only where the bracket is wider
 * than the room. Words that name steps, "1) NaH, THF; 2) MeI", go on before a
 * step first, and within one only where it is wider than the room by itself.
 * A line the person typed stays a line. Pure: no DOM.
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
/** One at the beginning of a word, with what it is and, close up to it, the first of its step: 1), (a), 2)MeI. */
const STEP_SIGN = /^\(?(?:(\d{1,2})|([a-z])|([ivx]{1,4}))(?:[.)]$|\)(?=\S))/;
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];
/** A locant, or a letter as one: what stands before a comma within a name (1,4-, N,N-, 2',3'-). */
const LOCANT = /^[([{]*(\d{1,2}[a-z]?|[A-Zα-ω])['′″]*$/u;

/** Words kept on one line, and what a line begun with them breaks: a bracket's content, and whether what is before them ends with a comma or the like - and whether a step begins with them. */
type Unit = { from: number; to: number; inBracket: boolean; afterComma: boolean; step: boolean };

/**
 * Which of a line's words begin a step: those with a step's sign that go on
 * from one to the next, the first of them 1, a or i - and one at the line's
 * beginning, or after a comma or a semicolon.
 */
function stepsAt(words: readonly { text: string }[]): boolean[] {
  /** The number each word's sign says, as a number, a letter and a Roman one: none, where it says none so. */
  const says = words.map(({ text }) => {
    const m = STEP_SIGN.exec(text);
    const own = m?.[2] ?? m?.[3] ?? "";
    return m ? [m[1] ? Number(m[1]) : 0, own.length === 1 ? own.charCodeAt(0) - 96 : 0, ROMAN.indexOf(own) + 1] : null;
  });
  const out = words.map(({ text }, i) => STEP.test(text) && (i === 0 || /[,;]$/.test(words[i - 1].text)));
  for (const kind of [0, 1, 2]) {
    let run: number[] = [];
    says.forEach((s, i) => {
      if (s && s[kind] === run.length + 1) run.push(i);
    });
    if (run.length < 2) run = [];
    for (const i of run) out[i] = true;
  }
  return out;
}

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
  const steps = stepsAt(words);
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
        (STEP.test(before) && steps[i - 1])) &&
      !steps[i];
    // (a comma with no space after it: between two things, not within a name, a number or a bracket)
    const cuts = [0];
    for (let k = 1; k < w.text.length; k++)
      if (w.text[k - 1] === "," && !inside[w.from + k - 1] && !LOCANT.test(w.text.slice(cuts[cuts.length - 1], k - 1))) cuts.push(k);
    cuts.forEach((c, k) => {
      const to = at + w.from + (cuts[k + 1] ?? w.text.length);
      if (k === 0 && kept) out[out.length - 1].to = to;
      else out.push({ from: at + w.from + c, to, inBracket: k === 0 && inside[w.from], afterComma: k > 0 || (before != null && /[,;]$/.test(before)), step: k === 0 && steps[i] });
    });
  });
  return out;
}

/**
 * Where the lines of `text` begin in a room `room` wide - each line but the
 * typed ones - given how wide a part of it is set (`wide`, from and up to a
 * place): none where every typed line fits. The fewest breaks within a
 * bracket, then the fewest lines with the end of a step and the beginning of
 * another on them that has a break within it, then the fewest lines, then the
 * fewest breaks not after a comma, then each line as full as it can be, from
 * the first - but no last word left on a line alone where it need not be
 * (`withCompany`). Words kept together that are wider than the room have a
 * line of their own. `goesOn`: the later half of the lines go on under the
 * arrow, where the last of three or fewer stands by itself, and may be one
 * word: a solvent under its reagents.
 */
export function wordBreaks(text: string, room: number, wide: (from: number, to: number) => number, goesOn = false): number[] {
  const set: { units: Unit[]; begins: number[] }[] = [];
  let at = 0;
  for (const line of text.split("\n")) {
    const units = wordUnits(line, at);
    at += line.length + 1;
    set.push({ units, begins: [0] });
    if (units.length < 2 || wide(units[0].from, units[units.length - 1].to) <= room) continue;
    // (from the last: what is left from each unit on set best, and where its first line ends)
    const cost = new Array<number>(units.length + 1).fill(0);
    const ends = new Array<number>(units.length).fill(0);
    for (let i = units.length - 1; i >= 0; i--) {
      cost[i] = Infinity;
      // (whether a step begins within the line, and whether the line begins within one)
      let begins = false;
      const within = i > 0 && !units[i].step;
      for (let j = i + 1; j <= units.length; j++) {
        if (j > i + 1 && wide(units[i].from, units[j - 1].to) > room) break;
        if (j > i + 1 && units[j - 1].step) begins = true;
        const u = units[j] as Unit | undefined;
        const mixed = begins && (within || (u != null && !u.step));
        const c = cost[j] + 1e3 + (mixed ? 1e5 : 0) + (u ? (u.inBracket ? 1e8 : 0) + (u.afterComma ? 0 : 1) : 0);
        if (c <= cost[i]) [cost[i], ends[i]] = [c, j];
      }
    }
    for (let i = ends[0]; i < units.length; i = ends[i]) set[set.length - 1].begins.push(i);
  }
  const byItself = goesOn && set.reduce((n, l) => n + l.begins.length, 0) <= 3;
  return set.flatMap(({ units, begins }, k) => withCompany(units, begins, wide, byItself && k === set.length - 1).slice(1).map((i) => units[i].from));
}

/**
 * Lines beginning with the units `begins`, where the last of the words - or
 * of a step, the next one beginning a line of its own - stands alone on its
 * line ("1) KMnO4, NaOH, H2O," and "reflux;"): the word before it taken over
 * to it from the line above, one of the same step, where the wider of the two
 * is the narrower for it and the line ends no worse. As many lines as before,
 * none wider than the widest was. `byItself`: the last line is let be.
 */
function withCompany(units: readonly Unit[], begins: readonly number[], wide: (from: number, to: number) => number, byItself: boolean): number[] {
  const out = begins.slice();
  const across = (i: number, j: number) => wide(units[i].from, units[j - 1].to);
  for (let k = 1; k < out.length - (byItself ? 1 : 0); k++) {
    const [above, at, end] = [out[k - 1], out[k], out[k + 1] ?? units.length];
    const [u, before] = [units[at], units[at - 1]];
    if (end - at !== 1 || at - above < 2 || u.step || (end < units.length && !units[end].step)) continue;
    if (before.step || before.inBracket || (u.afterComma && !before.afterComma)) continue;
    if (Math.max(across(above, at - 1), across(at - 1, end)) < across(above, at) - 1e-9) out[k] = at - 1;
  }
  return out;
}
