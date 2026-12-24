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
