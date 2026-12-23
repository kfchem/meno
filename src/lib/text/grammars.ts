/**
 * A plugin's grammar made into a parser (lib/plugins/manifest
 * `GrammarDecl`; docs/PLUGINS.md): once, as it is first wanted. It is data -
 * a grammar in Lezer's form - and made into tables: a tokenizer that reads
 * each letter once, a parser that never goes back, so that no text can
 * hold the page up as a pattern could. No code is taken from it: a grammar
 * asking for any (`@external`, `@context`) is refused. It is tried first in
 * a worker, given `GRAMMAR_MS`, so that one that would take too long to make
 * is let go there; then, where that took no time to notice (`HERE_MOST_MS`),
 * made here, where Lezer's parsers are used.
 */
import type { LRParser } from "@lezer/lr";
import { keptWorker } from "../work/keptWorker";

/** How long a grammar may take to be made into tables, in ms. */
export const GRAMMAR_MS = 5000;

/** The most a grammar may have taken to be made, in ms, to be made on the page: a plugin's, of some hundreds of letters, takes a few. */
export const HERE_MOST_MS = 50;

/** Whether a grammar asks for code: an external tokenizer, specializer, prop source or context. */
export const asksForCode = (grammar: string): boolean => /@(external|context)\b/.test(grammar);

const made = new Map<string, Promise<LRParser | null>>();

/** A grammar's parser - or none, where it asks for code, does not read as a grammar, or takes too long to make: that one tried again where it is wanted a while after (lib/work/keptWorker `AGAIN_MS`). */
export function grammarParser(grammar: string): Promise<LRParser | null> {
  let p = made.get(grammar);
  if (!p) {
    p = make(grammar);
    made.set(grammar, p);
  }
  return p;
}

async function make(grammar: string): Promise<LRParser | null> {
  if (asksForCode(grammar)) return null;
  if (typeof Worker !== "undefined" && !(await madeApart(grammar))) {
    if (worker.givenUp(grammar)) made.delete(grammar);
    return null;
  }
  try {
    const { buildParser } = await import("@lezer/generator");
    return buildParser(grammar);
  } catch {
    return null;
  }
}

const worker = keptWorker<{ grammar: string; enough: number }, { ms: number }>(() => new Worker(new URL("./grammarWorker.ts", import.meta.url), { type: "module" }), {
  most: GRAMMAR_MS,
  rest: 0,
});

/** The grammar made into tables in a worker, within `GRAMMAR_MS`: whether it was, and in no more than `HERE_MOST_MS`. */
const madeApart = (grammar: string): Promise<boolean> =>
  worker.ask({ grammar, enough: HERE_MOST_MS }, { key: grammar }).then(
    (a) => a.ms <= HERE_MOST_MS,
    () => false,
  );
