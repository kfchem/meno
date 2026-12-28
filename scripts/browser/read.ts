/** What the check reads and counts (smoke.ts), worked out without a page, to be tested. */

/** How many bonds there are of each order from 1 up. */
export function orderCounts(bonds: readonly { order: number }[]): number[] {
  const orders: number[] = [];
  for (const { order } of bonds) orders[order - 1] = (orders[order - 1] ?? 0) + 1;
  return Array.from(orders, (n) => n ?? 0);
}

type Said = { type?: string; args?: { value?: unknown; description?: string }[]; exceptionDetails?: { text?: string; exception?: { description?: string } }; entry?: { level?: string; text?: string; url?: string } };

/**
 * An error the page's console says, from a DevTools event: an exception
 * thrown, `console.error` or a failed `console.assert`, or an error of the
 * browser's own log (a file not found among them). Empty where the event is
 * no error.
 */
export function consoleError(kind: "exception" | "console" | "log", params: unknown): string {
  const p = params as Said;
  if (kind === "exception") return `exception: ${p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? "unknown"}`;
  if (kind === "console")
    return p.type === "error" || p.type === "assert" ? `console.${p.type}: ${(p.args ?? []).map((a) => a.description ?? String(a.value)).join(" ")}` : "";
  return p.entry?.level === "error" ? `browser: ${p.entry.text ?? ""} ${p.entry.url ?? ""}`.trim() : "";
}

/** One element's values as the browser worked them out, by property, and which element it is (page/parts.tsx). */
type Values = { of: string; values: Record<string, string> };

/** Each value that is not the same in `there` as in `here`, said with its element and both; one line where the elements themselves are not the same. */
export function differing(here: readonly Values[], there: readonly Values[]): string[] {
  if (here.map((e) => e.of).join("\n") !== there.map((e) => e.of).join("\n")) return [`not the same elements: ${here.length} and ${there.length}`];
  return here.flatMap(({ of, values }, i) => {
    const other = there[i].values;
    return [...new Set([...Object.keys(values), ...Object.keys(other)])].filter((name) => values[name] !== other[name]).map((name) => `${of}: ${name} is ${values[name]}, and ${other[name]}`);
  });
}
