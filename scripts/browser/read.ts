/** What the check reads (smoke.ts), worked out without a page, to be tested. */

/** A molfile's atoms, and how many of its bonds are of each order from 1 up; nothing where there is no molfile. */
export function molfileCounts(mol: string | null): { atoms: number; orders: number[] } {
  if (!mol) return { atoms: 0, orders: [] };
  const lines = mol.split(/\r?\n/);
  const atoms = Number(lines[3].slice(0, 3));
  const bonds = Number(lines[3].slice(3, 6));
  const orders: number[] = [];
  for (const line of lines.slice(4 + atoms, 4 + atoms + bonds)) {
    const order = Number(line.slice(6, 9));
    orders[order - 1] = (orders[order - 1] ?? 0) + 1;
  }
  return { atoms, orders: Array.from(orders, (n) => n ?? 0) };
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
