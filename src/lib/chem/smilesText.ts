/**
 * A SMILES's text read into its marks, the first of the reader's three steps (./smiles `readSmiles`): one walk over the characters,
 * every atom, bond symbol, ring number, parenthesis and dot kept with its place (OpenSMILES, *Formal Grammar*). What one mark alone
 * says is wrong is found here - a bracket not closed, a symbol that is no element, a mark SMILES does not have - and the walk stops
 * at it: the marks before it are given with it, so that a fault in how they are put together, before it in the text, is the one said
 * (./smilesGraph). Nothing here is any program's.
 */
import { elementOf } from "./elements";
import type { SmilesAtom } from "./smiles";
import { blockPlace, type BlockPlace } from "./smilesBlock";
import { MOST_CHARACTERS, SmilesError, character, type Place } from "./smilesError";

/** A stereo mark as written in a bracket: its class (none for a bare @ or @@) and its number (1 for @, 2 for @@). */
export type WrittenMark = Place & { class: StereoClass | null; number: number; written: string };
/** The stereo classes of OpenSMILES (*Other Chiral Configurations*): tetrahedral, allenal, square planar, trigonal bipyramidal, octahedral. */
export type StereoClass = "TH" | "AL" | "SP" | "TB" | "OH";
/** The numbers each class has (*Formal Grammar*, `chiral`): TH and AL 1-2, SP 1-3, TB 1-20, OH 1-30. */
export const CLASS_NUMBERS: Record<StereoClass, number> = { TH: 2, AL: 2, SP: 3, TB: 20, OH: 30 };

/** A bond's symbol: OpenSMILES's (`$` a quadruple bond) and Meno's lent bond, `->` lent by the atom before it, `<-` by the one after. */
export type BondSymbol = "-" | "=" | "#" | "$" | ":" | "/" | "\\" | "->" | "<-";

export type TextMark =
  | (Place & { kind: "atom"; atom: SmilesAtom; bracket: boolean; text: string; mark?: WrittenMark })
  | (Place & { kind: "bond"; symbol: BondSymbol })
  | (Place & { kind: "ring"; number: number; label: string })
  | (Place & { kind: "(" | ")" | "." });

/** What follows a space in the text: refused, as typed text is (SO-Q4, A), or ignored, as the specification's *Parsing Termination* says. */
export type AfterSpace = "refuse" | "ignore";

/** The organic subset written plainly (*Organic Subset*), two letters first. */
const ORGANIC = ["Cl", "Br", "B", "C", "N", "O", "P", "S", "F", "I"];
const AROMATIC = new Set(["b", "c", "n", "o", "p", "s"]);
/**
 * The atoms written aromatic, in lowercase, in brackets: the specification's `b c n o p s se as` (*Atomic Symbol*), and Meno's one
 * addition beyond it, a tellurophene's or a telluropyrylium's `te`, given its double bonds as `se` is (./perception/kekule).
 */
const AROMATIC_IN_BRACKETS = new Set(["b", "c", "n", "o", "p", "s", "se", "as", "te"]);
const BONDS = new Set(["-", "=", "#", "$", ":", "/", "\\"]);

const isDigit = (c: string | undefined): boolean => c != null && c >= "0" && c <= "9";
const isUpper = (c: string | undefined): boolean => c != null && c >= "A" && c <= "Z";
const isLower = (c: string | undefined): boolean => c != null && c >= "a" && c <= "z";
const isSpace = (c: string | undefined): boolean => c === " " || c === "\t" || c === "\n" || c === "\r";
/** A space, a tab or a line break, named as what it is: "a tab". */
const spaceSaid = (c: string): string => (c === "\t" ? "a tab" : c === " " ? "a space" : "a line break");
const isElement = (symbol: string): boolean => elementOf(symbol) != null;

/**
 * The marks of `text` in order, and the first fault one mark alone shows, where there is one (the marks then end before it). The
 * SMILES ends at a space, tab or line end (*Parsing Termination*); one written after spaces at the start is read from there. With
 * `blocks`, for a caller that keeps what it says, the block between bars after the SMILES is part of what is written, given by its place
 * (`block`, ./smilesBlock); what follows it is refused or ignored as anything after a space is.
 */
export function smilesText(text: string, after: AfterSpace, blocks = false): { marks: TextMark[]; fault: SmilesError | null; block?: BlockPlace } {
  const marks: TextMark[] = [];
  if (text.length > MOST_CHARACTERS)
    return { marks, fault: new SmilesError("too-long", `it is longer than ${MOST_CHARACTERS.toLocaleString("en-US")} characters`, { at: MOST_CHARACTERS, length: text.length - MOST_CHARACTERS }) };
  let i = 0;
  while (isSpace(text[i])) i++;
  const stop = (fault: SmilesError) => ({ marks, fault });
  const block = blocks ? blockPlace(text) : null;
  while (i < text.length) {
    const c = text[i];
    if (isSpace(c)) {
      const more = after === "refuse" ? afterFault(text, i, block) : null;
      if (more) return stop(more);
      break;
    }
    if (c === "(" || c === ")" || c === ".") {
      marks.push({ kind: c, at: i, length: 1 });
      i++;
      continue;
    }
    const two = text.slice(i, i + 2);
    if (two === "->" || two === "<-") {
      marks.push({ kind: "bond", symbol: two, at: i, length: 2 });
      i += 2;
      continue;
    }
    if (BONDS.has(c)) {
      marks.push({ kind: "bond", symbol: c as BondSymbol, at: i, length: 1 });
      i++;
      continue;
    }
    if (isDigit(c)) {
      marks.push({ kind: "ring", number: Number(c), label: c, at: i, length: 1 });
      i++;
      continue;
    }
    if (c === "%") {
      if (isDigit(text[i + 1]) && isDigit(text[i + 2])) {
        marks.push({ kind: "ring", number: Number(text.slice(i + 1, i + 3)), label: text.slice(i, i + 3), at: i, length: 3 });
        i += 3;
        continue;
      }
      return stop(new SmilesError("ring-percent", "% is followed by two digits: %12", { at: i, length: isDigit(text[i + 1]) ? 2 : 1 }));
    }
    if (c === "[") {
      let j = i + 1;
      while (j < text.length && text[j] !== "]" && text[j] !== "[" && !isSpace(text[j])) j++;
      // (a space inside a bracket closed after it: the space is the fault, in typed text; else the SMILES ends there, its [ not closed)
      if (isSpace(text[j]) && after === "refuse" && text.indexOf("]", j) > 0 && !text.slice(j, text.indexOf("]", j)).includes("["))
        return stop(new SmilesError("space", `there is ${spaceSaid(text[j])} after ${character(j - 1)}; a SMILES has none`, { at: j, length: 1 }));
      if (text[j] !== "]") return stop(new SmilesError("bracket-open", "a [ is not closed", { at: i, length: j - i }));
      if (j === i + 1) return stop(new SmilesError("bracket-empty", "[] names no atom", { at: i, length: 2 }));
      const read = bracketAtom(text, i, j);
      if (read instanceof SmilesError) return stop(read);
      marks.push(read);
      i = j + 1;
      continue;
    }
    if (c === "]") return stop(new SmilesError("bracket-close", "a ] closes no [", { at: i, length: 1 }));
    if (c === "*") {
      marks.push({ kind: "atom", atom: { el: "*" }, bracket: false, text: "*", at: i, length: 1 });
      i++;
      continue;
    }
    const organic = ORGANIC.find((s) => text.startsWith(s, i));
    if (organic) {
      marks.push({ kind: "atom", atom: { el: organic }, bracket: false, text: organic, at: i, length: organic.length });
      i += organic.length;
      continue;
    }
    if (AROMATIC.has(c)) {
      marks.push({ kind: "atom", atom: { el: c.toUpperCase(), aromatic: true }, bracket: false, text: c, at: i, length: 1 });
      i++;
      continue;
    }
    return stop(bareFault(text, i, marks[marks.length - 1]));
  }
  return { marks, fault: null, ...(block ? { block } : {}) };
}

/** What is wrong after a SMILES that ends at the space at `i`, and the block after it where it has one: anything there, where text after a space is refused. */
export function afterFault(text: string, i: number, block: BlockPlace | null): SmilesError | null {
  const from = block ? block.end : i;
  if (!/[^ \t\n\r]/.test(text.slice(from))) return null;
  return new SmilesError("space", block ? `there is more after the | at ${character(from - 1)}` : `there is ${spaceSaid(text[i])} after ${character(i - 1)}; a SMILES has none`, { at: from, length: 1 });
}

/**
 * Why the letter or sign at `i`, written plainly, is no atom: an element that is written in brackets - two letters, Na or Hg, or the
 * capital of an organic atom read before it and this letter, as Na's N and a (`last`) - an H, a D or a T, or no element at all.
 */
function bareFault(text: string, i: number, last: TextMark | undefined): SmilesError {
  const c = text[i];
  const at = { at: i, length: 1 };
  const brackets = (symbol: string, place: Place) => new SmilesError("needs-brackets", `${symbol} is written in brackets: [${symbol}]`, place);
  if (isLower(c)) {
    const pair = text[i - 1] + c;
    if (last?.kind === "atom" && !last.bracket && last.length === 1 && last.at === i - 1 && isUpper(text[i - 1]) && isElement(pair)) return brackets(pair, { at: i - 1, length: 2 });
    return new SmilesError("not-element", `${c} is not an element`, at);
  }
  if (isUpper(c)) {
    const own = isLower(text[i + 1]) && isElement(c + text[i + 1]) ? c + text[i + 1] : null;
    if (own) return brackets(own, { at: i, length: 2 });
    if (c === "H") return new SmilesError("bare-H", "H is left out of a SMILES, or written in brackets with its atom: CCO, or [CH3]", at);
    if (c === "D" || c === "T") return new SmilesError("D-or-T", `${c} is written [${c === "D" ? 2 : 3}H]`, at);
    if (isElement(c)) return brackets(c, at);
    return new SmilesError("not-element", `${c} is not an element`, at);
  }
  return new SmilesError("not-element", `the ${c} at ${character(i)} is not part of a SMILES`, at);
}

/**
 * A bracket atom, `text` from `open` (its "[") to `close` (its "]"): [isotope] symbol [mark] [H count] [charge] [:class], each as
 * *Formal Grammar* writes it - or the first fault in it.
 */
function bracketAtom(text: string, open: number, close: number): TextMark | SmilesError {
  const whole = text.slice(open, close + 1);
  const place = { at: open, length: close + 1 - open };
  const inside = (why = "after the element come its H, its charge, then a colon and a number") => new SmilesError("bracket-inside", `${whole} is not written as an atom is: ${why}`, place);
  let k = open + 1;
  const digits = (most: number) => {
    let j = k;
    while (j < close && isDigit(text[j]) && j - k < most) j++;
    return j;
  };
  const atom: SmilesAtom = { el: "" };
  // its mass number: at most three digits (*Isotopes*); 0 is one, an isotope of mass 0
  const isotopeEnd = digits(Infinity);
  if (isotopeEnd > k) {
    if (isotopeEnd - k > 3) return inside("its mass number has at most three digits");
    atom.isotope = Number(text.slice(k, isotopeEnd));
    k = isotopeEnd;
  }
  // its element: "*", one of the 118 by its symbol, or one written aromatic
  const c = text[k];
  let symbol: string;
  if (c === "*") symbol = "*";
  else if (isUpper(c)) {
    symbol = isLower(text[k + 1]) ? text.slice(k, k + 2) : c;
    if (!isElement(symbol)) {
      if (symbol === "D" || symbol === "T") return new SmilesError("D-or-T", `${symbol} is written [${symbol === "D" ? 2 : 3}H]`, { at: k, length: 1 });
      // (named whole, every letter that follows it - [Uuo], an old placeholder name - none of which can come after an element)
      let end = k + 1;
      while (isLower(text[end])) end++;
      return new SmilesError("not-element", `${text.slice(k, end)} is not an element`, { at: k, length: end - k });
    }
  } else if (isLower(c)) {
    const run = isLower(text[k + 1]) ? text.slice(k, k + 2) : c;
    if (!AROMATIC_IN_BRACKETS.has(run)) {
      // (an element written in lowercase that a SMILES does not write aromatic - [si], [ge] - is told which are)
      const cap = run[0].toUpperCase() + run.slice(1);
      let end = k + 1;
      while (isLower(text[end])) end++;
      const letters = isElement(cap) ? run : text.slice(k, end);
      const why = isElement(cap) ? `${run} is not written aromatic: only b, c, n, o, p, s, se, as and te are, so write [${cap}] with its bonds` : `${letters} is not an element`;
      return new SmilesError("not-element", why, { at: k, length: letters.length });
    }
    symbol = run;
  } else return new SmilesError("bracket-inside", `${whole} names no element`, place);
  const aromatic = isLower(symbol[0]);
  atom.el = aromatic ? symbol[0].toUpperCase() + symbol.slice(1) : symbol;
  if (aromatic) atom.aromatic = true;
  k += symbol.length;
  // its stereo mark (*Chirality*): @, @@, or @ and a class and its number
  let mark: WrittenMark | undefined;
  if (text[k] === "@") {
    const from = k;
    let at = 1;
    while (text[k + at] === "@") at++;
    const unknown = (length: number) => new SmilesError("mark-unknown", `${whole} has a mark SMILES does not have`, { at: from, length });
    if (at > 2) return unknown(at);
    k += at;
    const cls = text.slice(k, k + 2);
    if (at === 1 && /^(TH|AL|SP|TB|OH)$/.test(cls)) {
      k += 2;
      const end = digits(2);
      const n = Number(text.slice(k, end));
      if (end === k || n < 1 || n > CLASS_NUMBERS[cls as StereoClass]) return unknown(end - from);
      k = end;
      mark = { class: cls as StereoClass, number: n, written: text.slice(from, k), at: from, length: k - from };
    } else if (isUpper(text[k]) && isUpper(text[k + 1]) && text[k] !== "H") return unknown(k + 2 - from);
    else mark = { class: null, number: at, written: text.slice(from, k), at: from, length: k - from };
  }
  // its H count (*Hydrogens*): H, or H and one digit - none on an H itself, which is written as an atom of its own
  if (text[k] === "H") {
    if (atom.el === "H") return inside("an H bonded to an H is written as an atom of its own, [H][H]");
    k++;
    const end = digits(1);
    atom.hs = end > k ? Number(text[k]) : 1;
    k = end;
  } else atom.hs = 0;
  // its charge (*Charge*): + or -, with up to two digits, or ++ or -- (2); from -15 to +15
  if (text[k] === "+" || text[k] === "-") {
    const sign = text[k] === "+" ? 1 : -1;
    const from = k;
    k++;
    let q: number;
    if (text[k] === text[from]) {
      q = 2;
      k++;
    } else {
      const end = digits(2);
      q = end > k ? Number(text.slice(k, end)) : 1;
      k = end;
    }
    if (q > 15) return new SmilesError("charge-range", `${whole} has a charge past 15`, { at: from, length: k - from });
    if (q) atom.charge = sign * q;
  }
  // its class (*Atom Class*): a colon and a number, leading zeros as any; at most eight digits
  if (text[k] === ":") {
    k++;
    const end = digits(Infinity);
    if (end === k) return inside();
    if (end - k > 8) return inside("the number after its colon has at most eight digits");
    atom.cls = Number(text.slice(k, end));
    k = end;
  }
  if (k !== close) return inside();
  return { kind: "atom", atom, bracket: true, text: whole, ...(mark ? { mark } : {}), ...place };
}
