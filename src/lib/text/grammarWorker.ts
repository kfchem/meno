/**
 * A plugin's grammar tried, apart from the page (lib/text/grammars): made
 * into tables here first, so that one that would take too long is let go
 * with its worker, holding nothing up. Answered with how long it took - the
 * least of a few tries, the first of which reads the generator in too, and
 * any of which a busy machine may hold, until one took no more than `enough`.
 */
import { buildParser } from "@lezer/generator";

const TRIES = 3;

self.onmessage = (e: MessageEvent<{ id: number; grammar: string; enough: number }>) => {
  const { id, grammar, enough } = e.data;
  try {
    let ms = Infinity;
    for (let k = 0; k < TRIES && ms > enough; k++) {
      const from = performance.now();
      buildParser(grammar);
      ms = Math.min(ms, performance.now() - from);
    }
    self.postMessage({ id, ok: true, ms });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
