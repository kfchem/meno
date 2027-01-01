import { useEffect, useState } from "react";
import type { NamesOfDrawn } from "./chem/namesOfDrawn";

/** What Copy as name would write, asked as the menu that offers it opens (`of`; none: not offered) and let go of as it closes; null until it is known, or where it could not be worked out - the item then says so once it is pressed. */
export function useNameOfDrawn(of: ((signal: AbortSignal) => Promise<NamesOfDrawn>) | undefined): NamesOfDrawn | null {
  const [found, setFound] = useState<NamesOfDrawn | null>(null);
  useEffect(() => {
    setFound(null);
    if (!of) return;
    const left = new AbortController();
    of(left.signal).then((n) => !left.signal.aborted && setFound(n), () => {});
    return () => left.abort();
  }, [of]);
  return found;
}
