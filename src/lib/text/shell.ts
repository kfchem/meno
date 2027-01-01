/**
 * A shell script coloured (docs/PDF.md, *A shell script*), by a small
 * reader of Meno's own: comments, strings and here-documents, variables,
 * numbers, the shell's reserved words where a command begins, the names
 * functions are defined by - and the lines a queue reads (`#SBATCH`,
 * `#PBS`, `#$`), told apart from comments. It reads a line at a time,
 * carrying what a line leaves open to the next, and only as far as it is
 * asked. It colours and no more: nothing is marked as wrong.
 */
import type { Span } from "./colouring";
import { isNumber } from "./tones";

/** What a line is read in: the script or `$( … )`, `( … )` as `sub`; arithmetic; a string of each kind. */
type Ctx = "sub" | "arith" | "sq" | "ansi" | "dq";

/** A here-document asked for: its closing word, whether tabs before that are left out (`<<-`), and whether `$` is read in it. */
type Doc = { word: string; dash: boolean; expands: boolean };

/** What a line leaves for the next. */
export type ShellState = {
  stack: Ctx[];
  docs: Doc[];
  /** Whether the next word stands where a command does. */
  cmd: boolean;
  /** `for`, `case`, `select`: 1 before what they are of, 2 where `in` may follow; `function`: 3, before the name. */
  want: 0 | 1 | 2 | 3;
  /** Whether no command has been yet: the queue reads its `#SBATCH` and `#PBS` lines only there. */
  head: boolean;
};

export const SHELL_START: ShellState = { stack: [], docs: [], cmd: true, want: 0, head: true };

/** The shell's reserved words, and the built-ins set as they are. */
const KEYWORDS = new Set("if then else elif fi for while until do done case esac function select in time coproc export local readonly declare typeset unset return exit break continue ! { } [[ ]]".split(" "));
/** Those after which a command begins again. */
const THEN_COMMAND = new Set("if then else elif while until do time coproc ! {".split(" "));

/** Where a word ends. */
const BREAKS = " \t;|&()<>";

/** One line read from `state`: its parts coloured, in order and apart, and what it leaves. */
export function shellLine(line: string, state: ShellState): { spans: Span[]; state: ShellState } {
  const spans: Span[] = [];
  const paint = (from: number, to: number, tone: Span["tone"]) => {
    if (to <= from) return;
    const last = spans[spans.length - 1];
    if (last && last.tone === tone && last.to === from) last.to = to;
    else spans.push({ from, to, tone });
  };
  const s: ShellState = { ...state, stack: [...state.stack], docs: [...state.docs] };

  // a here-document's line: all a string, up to the word that closes it
  if (s.docs.length) {
    const doc = s.docs[0];
    const bare = doc.dash ? line.replace(/^\t+/, "") : line;
    if (bare === doc.word) {
      paint(0, line.length, "string");
      s.docs.shift();
    } else if (!doc.expands) paint(0, line.length, "string");
    else {
      let from = 0;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "\\") i++;
        else if (line[i] === "$") {
          const end = variableEnd(line, i);
          if (end == null) continue;
          paint(from, i, "string");
          paint(i, end, "property");
          from = end;
          i = end - 1;
        }
      }
      paint(from, line.length, "string");
    }
    return { spans, state: s };
  }

  // a line the queue reads
  if (!s.stack.length) {
    const directive = /^#(SBATCH|PBS)(?=\s|$)/.exec(line) ?? /^#\$(?=\s*-|\s*$)/.exec(line);
    if (directive && (s.head || directive[0] === "#$")) {
      paint(0, directive[0].length, "landmark");
      const note = /\s#/.exec(line.slice(directive[0].length));
      const end = note ? directive[0].length + note.index + 1 : line.length;
      paint(directive[0].length, end, "property");
      paint(end, line.length, "comment");
      return { spans, state: s };
    }
  }

  let continued = false;
  let fresh = true; // (at a word's start)
  let i = 0;
  while (i < line.length) {
    const top = s.stack[s.stack.length - 1];
    const c = line[i];
    if (top === "sq" || top === "ansi") {
      let j = i;
      while (j < line.length && line[j] !== "'") j += top === "ansi" && line[j] === "\\" ? 2 : 1;
      if (j < line.length) {
        s.stack.pop();
        j++;
      }
      paint(i, Math.min(j, line.length), "string");
      i = j;
      fresh = false;
      continue;
    }
    if (top === "dq") {
      let j = i;
      while (j < line.length && line[j] !== '"' && line[j] !== "`" && !(line[j] === "$" && (line[j + 1] === "(" || variableEnd(line, j) != null))) j += line[j] === "\\" ? 2 : 1;
      paint(i, Math.min(j, line.length), "string");
      i = j;
      if (i >= line.length) break;
      if (line[i] === '"') {
        paint(i, i + 1, "string");
        s.stack.pop();
        i++;
      } else if (line[i] === "`") {
        paint(i, i + 1, "string");
        i++;
      } else if (line[i + 1] === "(") {
        const arith = line[i + 2] === "(";
        s.stack.push(arith ? "arith" : "sub");
        s.cmd = !arith;
        i += arith ? 3 : 2;
        fresh = true;
      } else {
        const end = variableEnd(line, i)!;
        paint(i, end, "property");
        i = end;
      }
      fresh = i > 0 && line[i - 1] === "(";
      continue;
    }

    // the script, a substitution or arithmetic
    if (c === " " || c === "\t") {
      fresh = true;
      i++;
      continue;
    }
    if (c === "#" && fresh && top !== "arith") {
      paint(i, line.length, "comment");
      break;
    }
    if (c === "\\") {
      if (i === line.length - 1) continued = true;
      else {
        s.cmd = false;
        fresh = false;
      }
      i += 2;
      continue;
    }
    s.head = false;
    if (c === "'" || c === '"') {
      s.stack.push(c === "'" ? "sq" : "dq");
      paint(i, i + 1, "string");
      s.cmd = false;
      s.want = s.want === 1 ? 2 : 0;
      fresh = false;
      i++;
      continue;
    }
    if (c === "$") {
      const next = line[i + 1];
      if (next === "(") {
        const arith = line[i + 2] === "(";
        s.stack.push(arith ? "arith" : "sub");
        s.cmd = !arith;
        fresh = true;
        i += arith ? 3 : 2;
        continue;
      }
      if (next === "'") {
        s.stack.push("ansi");
        paint(i, i + 2, "string");
        i += 2;
      } else {
        const end = variableEnd(line, i);
        if (end != null) paint(i, end, "property");
        i = end ?? i + 1;
      }
      s.cmd = false;
      s.want = s.want === 1 ? 2 : 0;
      fresh = false;
      continue;
    }
    if (top === "arith") {
      if (c === ")" && line[i + 1] === ")") {
        s.stack.pop();
        s.cmd = false;
        fresh = false;
        i += 2;
        continue;
      }
      const word = /^(?:\w|\.)+/.exec(line.slice(i));
      if (word && isNumber(word[0])) paint(i, i + word[0].length, "number");
      i += word ? word[0].length : 1;
      continue;
    }
    if (c === "<" && line[i + 1] === "<" && line[i + 2] !== "<") {
      const m = /^<<(-?)[ \t]*(?:'([^']*)'|"([^"]*)"|(\\?)([^\s;|&()<>'"\\]+))/.exec(line.slice(i));
      if (m) {
        const word = m[2] ?? m[3] ?? m[5];
        s.docs.push({ word, dash: m[1] === "-", expands: m[5] != null && !m[4] });
        const at = i + m[0].length;
        // (the closing word, with its quotes or its backslash)
        paint(at - word.length - (m[5] != null ? m[4].length : 2), at, "string");
        i = at;
        fresh = false;
        continue;
      }
    }
    if (c === "<" || c === ">") {
      // (a redirection, `>&2` and `<<<` with it: no command begins after it)
      while (line[i] === "<" || line[i] === ">" || line[i] === "&") i++;
      fresh = true;
      continue;
    }
    if (c === "&" && line[i + 1] === ">") {
      i++;
      continue;
    }
    if (c === "(") {
      if (line[i + 1] === "(") {
        s.stack.push("arith");
        i += 2;
      } else {
        s.stack.push("sub");
        s.cmd = true;
        i++;
      }
      fresh = true;
      continue;
    }
    if (c === ")") {
      // (a substitution closed; else a `case` pattern's end, a command after it)
      if (top === "sub") {
        s.stack.pop();
        s.cmd = false;
        fresh = false;
      } else {
        s.cmd = true;
        fresh = true;
      }
      i++;
      continue;
    }
    if (c === ";" || c === "|" || c === "&" || c === "`") {
      s.cmd = true;
      s.want = 0;
      fresh = true;
      i++;
      continue;
    }

    // a word
    let j = i;
    while (j < line.length && !BREAKS.includes(line[j]) && !"'\"$\\`".includes(line[j])) j++;
    const word = line.slice(i, j);
    const whole = fresh && (j >= line.length || BREAKS.includes(line[j]));
    const assigned = fresh ? /^([A-Za-z_]\w*)(\[[^\]]*\])?\+?=/.exec(word) : null;
    const defines = whole && s.cmd && /^[ \t]*\([ \t]*\)/.exec(line.slice(j));
    if (s.want === 3) {
      paint(i, j, "name");
      s.want = 0;
      s.cmd = true;
      j += /^[ \t]*(\([ \t]*\))?/.exec(line.slice(j))![0].length;
    } else if (defines) {
      paint(i, j, "name");
      s.cmd = true;
      j += defines[0].length;
    } else if (s.want === 2 && word === "in" && whole) {
      paint(i, j, "keyword");
      s.want = 0;
      s.cmd = false;
    } else if (whole && word === "]]") {
      paint(i, j, "keyword");
      s.cmd = false;
    } else if (whole && s.cmd && s.want === 0 && KEYWORDS.has(word)) {
      paint(i, j, "keyword");
      if (word === "for" || word === "case" || word === "select") s.want = 1;
      else if (word === "function") s.want = 3;
      s.cmd = THEN_COMMAND.has(word);
    } else if (assigned) {
      // (a setting before a command: the command still to come)
      const value = word.slice(assigned[0].length);
      if (whole && isNumber(value)) paint(i + assigned[0].length, j, "number");
    } else {
      if (whole && isNumber(word)) paint(i, j, "number");
      s.want = s.want === 1 ? 2 : 0;
      s.cmd = false;
    }
    fresh = false;
    i = j;
  }

  // (the line's end ends a command, unless it goes on)
  if (!continued && (!s.stack.length || s.stack[s.stack.length - 1] === "sub")) {
    s.cmd = true;
    if (s.want !== 2) s.want = 0;
  }
  return { spans, state: s };
}

/** Where the variable beginning with the `$` at `i` ends: `$name`, `$1`, `$?`, `${…}` - none, where it begins none. */
function variableEnd(line: string, i: number): number | null {
  const next = line[i + 1];
  if (next === "{") {
    let deep = 0;
    for (let j = i + 1; j < line.length; j++) {
      if (line[j] === "{") deep++;
      else if (line[j] === "}" && !--deep) return j + 1;
    }
    return line.length;
  }
  const name = /^(?:[A-Za-z_]\w*|[0-9?#@*!$-])/.exec(line.slice(i + 1));
  return name ? i + 1 + name[0].length : null;
}
