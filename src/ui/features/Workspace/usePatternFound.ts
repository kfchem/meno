import { useEffect, useRef, useState } from "react";
import { asPattern, patternReadings, type PatternReading, type PatternTyped } from "./quickAddPattern";
import type { PatternFound } from "./chem/patternPlaces";
import type { FieldRead } from "./quickAddSmiles";

/** How long the keys rest, in ms, before what is typed is looked for: nothing is begun for each letter of a pattern typed straight on. */
const REST_MS = 120;

/**
 * Where the field's text, as a pattern, is found on the page (./quickAddPattern): looked for once the keys have rested, the last text's
 * search left. `found`: what was found last, so that the rows stay from key to key; `looking`, while that is not yet the text's own.
 * `whenFound`: Enter pressed before it was - the rows it gives taken then.
 */
export function usePatternFound(text: string, read: FieldRead, typed: PatternTyped | undefined) {
  const [at, setAt] = useState<{ text: string; found: PatternFound } | null>(null);
  const take = useRef<((rows: PatternReading[]) => void) | null>(null);
  // (the page's own reader of it is made anew as the page is drawn: the last one is asked)
  const finder = useRef(typed);
  useEffect(() => {
    finder.current = typed;
  });
  const as = typed ? asPattern(text, read) : null;
  const look = !!as && "look" in as;
  useEffect(() => {
    take.current = null;
    if (!look) return setAt(null);
    const left = new AbortController();
    const rest = setTimeout(() => {
      finder.current?.find(text, left.signal).then(
        (found) => {
          if (left.signal.aborted) return;
          setAt({ text, found });
          const rows = patternReadings(text, found);
          if (rows.length) take.current?.(rows);
          take.current = null;
        },
        // (left for another text, or not done in its time: nothing is offered)
        () => {},
      );
    }, REST_MS);
    return () => {
      clearTimeout(rest);
      left.abort();
    };
  }, [text, look]);
  return { found: look ? (at?.found ?? null) : null, looking: look && at?.text !== text, plain: !!as && "look" in as && as.plain, whenFound: (then: (rows: PatternReading[]) => void) => void (take.current = then) };
}
