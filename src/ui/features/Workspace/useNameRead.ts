import { useEffect, useMemo, useRef, useState } from "react";
import type { NameRead } from "../../../lib/chem/names/read";
import { mayBeName } from "./chem/namesTyped";
import { namesRead } from "./chem/patternOff";
import { nameReadings, type FieldRead, type NameReading } from "./quickAddSmiles";

/** How long the keys rest, in ms, before what is typed is read as a name: as long as before a pattern is looked for (./usePatternFound). */
const REST_MS = 120;

/**
 * The field's text read as a name by Meno, off the page's thread (./chem/patternOff `namesRead`), once the keys have rested: only what
 * nothing else there reads (`read`), and only what may be a name. `rows`: a row for each compound it is the name of. `stopped`: why it was
 * not read, where a part of it was - a text none of which is a name's is left to what else is said of it. `looking`, while the text has no
 * answer yet; `whenRead`: Enter pressed before it had - done with the rows then, none where it was not read. A text typed since drops it.
 */
export function useNameRead(text: string, read: FieldRead, on: boolean) {
  const [at, setAt] = useState<{ text: string; read: NameRead | null } | null>(null);
  const take = useRef<((rows: NameReading[]) => void) | null>(null);
  const look = on && !read.refused && !read.beside && read.readings.every((r) => r.as === "words") && mayBeName(text);
  useEffect(() => {
    take.current = null;
    if (!look) return setAt(null);
    const left = new AbortController();
    const answered = (r: NameRead | null) => {
      if (left.signal.aborted) return;
      setAt({ text, read: r });
      take.current?.(nameReadings(text, r));
      take.current = null;
    };
    const rest = setTimeout(() => void namesRead([text.trim()], left.signal).then(([r]) => answered(r), () => answered(null)), REST_MS);
    return () => {
      clearTimeout(rest);
      left.abort();
    };
  }, [text, look]);
  const now = look && at?.text === text ? at.read : null;
  const rows = useMemo(() => nameReadings(text, now), [text, now]);
  return {
    rows,
    stopped: now && "stopped" in now && now.stopped.at > 0 ? now.stopped.said : null,
    looking: look && at?.text !== text,
    whenRead: (then: (rows: NameReading[]) => void) => void (take.current = then),
  };
}
