import { useEffect, useReducer, useRef } from "react";
import { EASE, EASE_LEAVE, eased, frameStep } from "../../../theme/motion";
import { fading, presenceAt, presentAt, type Present } from "./presence";

/**
 * What WebGL draws on the page coming and going as its HTML did
 * (`meno-fade-in`, `meno-fade-out`), over Meno's base time and easing
 * (./presence): each of `items` faded in as it comes - those there as the
 * page is first drawn there at once (`comeIn`: faded in as well, for a
 * part drawn only once what it shows has come) - and each gone kept as it
 * last was while it fades out, frame by frame while any fades. Each with
 * how present it is now, and whether it is going.
 */
export function useFaded<T>(items: readonly T[], keyOf: (item: T) => string, comeIn = false): { key: string; item: T; opacity: number; leaving: boolean }[] {
  const was = useRef<Map<string, Present<{ key: string; item: T }>> | null>(null);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const now = performance.now();
  const present = presentAt(
    was.current ?? new Map(),
    items.map((item) => ({ key: keyOf(item), item })),
    now,
    was.current == null && !comeIn,
  );
  was.current = present;
  const still = fading(present, now);
  useEffect(() => {
    if (!still) return;
    const id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  });
  return [...present.values()].map((p) => ({ key: p.item.key, item: p.item.item, opacity: presenceAt(p, now), leaving: p.gone != null }));
}

/** A value `ms` milliseconds a step nearer `to` from `at`, `rate` a whole unit in `ms`. */
export function stepToward(at: number, to: number, dtMs: number, ms: number): number {
  const k = dtMs / ms;
  return at < to ? Math.min(to, at + k) : Math.max(to, at - k);
}

/**
 * Values by key eased toward `targets` frame by frame - a whole unit in `ms`,
 * as CSS eases a colour (a port lit, pointed at) - each a key's first value
 * as it comes; none eased while each is where it is going.
 */
export function useEasedValues(targets: ReadonlyMap<string, number>, ms = 150): ReadonlyMap<string, number> {
  const now = useRef(new Map<string, number>());
  const last = useRef<number | null>(null);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const t = performance.now();
  const dt = last.current == null ? 0 : frameStep((t - last.current) / 1000) * 1000;
  last.current = t;
  let moving = false;
  const out = new Map<string, number>();
  for (const [key, to] of targets) {
    const at = now.current.get(key);
    const v = at == null ? to : stepToward(at, to, dt, ms);
    if (v !== to) moving = true;
    out.set(key, v);
  }
  now.current = out;
  useEffect(() => {
    if (!moving) {
      last.current = null;
      return;
    }
    const id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  });
  return out;
}

/** A look's value (0..1, moving linearly toward `to`) as it is drawn: coming with `EASE`, going with `EASE_LEAVE` as a highlight does (docs/LOOK.md), so it arrives softly either way. */
export function lookShaped(x: number, to: 0 | 1): number {
  return to === 1 ? eased(EASE, x) : 1 - eased(EASE_LEAVE, 1 - x);
}
