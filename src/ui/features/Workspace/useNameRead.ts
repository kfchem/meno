import { useEffect, useMemo, useRef, useState } from "react";
import type { NameShown } from "./chem/namesAnswered";
import { MOST_NAMED } from "./chem/nameLookup";
import { mayBeName } from "./chem/namesTyped";
import { namesRead } from "./chem/patternOff";
import { nameReadings, type FieldRead, type NameReading } from "./quickAddSmiles";

/** How long the keys rest, in ms, before what is typed is read as a name: as long as before a pattern is looked for (./usePatternFound). */
const REST_MS = 120;
const NONE: NameReading[] = [];

/**
 * The field's text read as a name by Meno, off the page's thread (./chem/patternOff `namesRead`), once the keys have rested: only what
 * nothing else there reads (`read`), and only what may be a name. `rows`: a row for each compound it is the name of, the first `MOST_NAMED`. `seen`: the rows shown, and how many `more` there are - while `looking`, those of the text before, so that the card does not open and shut from key to key. `stopped`: why it was
 * not read, where a part of it was - a text none of which is a name's is left to what else is said of it. `looking`, while the text has no
 * answer yet; `whenRead`: Enter pressed before it had - done with the rows then, none where it was not read. A text typed since drops it.
 */
export function useNameRead(text: string, read: FieldRead, on: boolean) {
  const [at, setAt] = useState<{ text: string; read: NameShown | null } | null>(null);
  const take = useRef<((rows: NameReading[]) => void) | null>(null);
  const look = on && !read.refused && !read.beside && read.readings.every((r) => r.as === "words") && mayBeName(text);
  useEffect(() => {
    take.current = null;
    if (!look) return setAt(null);
    const left = new AbortController();
    const answered = (r: NameShown | null) => {
      if (left.signal.aborted) return;
      setAt({ text, read: r });
      take.current?.(nameReadings(text, r));
      take.current = null;
    };
    const rest = setTimeout(() => void namesRead([text.trim()], left.signal, MOST_NAMED).then(([r]) => answered(r), () => answered(null)), REST_MS);
    return () => {
      clearTimeout(rest);
      left.abort();
    };
  }, [text, look]);
  const now = look && at?.text === text ? at.read : null;
  const looking = look && at?.text !== text;
  const all = useMemo(() => (look && at ? nameReadings(at.text, at.read) : []), [look, at]);
  const seen = useMemo(() => ({ rows: all.slice(0, MOST_NAMED), more: Math.max(0, all.length - MOST_NAMED) }), [all]);
  return {
    rows: looking ? NONE : seen.rows,
    seen,
    stopped: now && "stopped" in now && now.stopped.at > 0 ? now.stopped.said : null,
    looking,
    whenRead: (then: (rows: NameReading[]) => void) => void (take.current = then),
  };
}
