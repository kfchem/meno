/** The enclosing marks of names: round, square and curly ones from the inside out, then round ones again (P-16.5.4). Here by itself, as the names of whole compounds and those of ions both ask it. */
import { SPIROBI } from "./table/fusion";

/** The brackets of a bridged skeleton's descriptor are a part of its word: "di(bicyclo[3.2.1]octan-3-yl)" (P-44.2.1.1); so are those of ring fusion, "(imidazo[1,2-a]pyridin-3-yl)methanol" (P-16.5.4.1.2). */
const SIDES = "(?:\\d[\\d',]*-)?[a-z]{1,4}'*(?:,[a-z]{1,4}'*)*|\\d[\\d',]*";
const DESCRIPTOR = new RegExp(`\\[(?:[\\d.,^]+|(?:${SIDES})(?::(?:${SIDES}))*)\\]`, "g");
const ASSEMBLED = /\[[\d^',:a-z]+-(?:bi|ter|quater|quinque|sexi)(?:\([a-z]+\)|[a-z\d,-])+\]/g;
const SPIRO = new RegExp(`(${SPIROBI.replace("bi", "(?:bi)?")})\\[([^[\\]]*)\\]`, "g");
/** In the brackets that come next outside those it has (P-16.5.4). */
export function bracketed(text: string): string {
  let deep = 0;
  let most = 0;
  // (the brackets of added hydrogen do not count, P-16.5.4)
  for (const c of text.replace(/\((?:\d+[a-z]?'*H,?)+\)/g, "").replace(ASSEMBLED, "").replace(DESCRIPTOR, "").replace(SPIRO, "$1$2")) {
    if (/[([{]/.test(c)) most = Math.max(most, ++deep);
    if (/[)\]}]/.test(c)) deep--;
  }
  const marks = ["()", "[]", "{}"][most % 3];
  return marks[0] + text + marks[1];
}
