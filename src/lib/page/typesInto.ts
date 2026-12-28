/**
 * Whether what has the keys (a host's `active`), or what a key went to, is
 * typed into - a field, a text area, words edited in place - and so the key
 * is no command (docs/ARCHITECTURE.md, *Where a page hears its keys*).
 *
 * The one place it is asked. A place that counts more as typing - a list, or
 * an element that words on the page are typed through - says so beside it; the
 * shortcuts ask in their own words, which take a tag in small letters too
 * (lib/doc/shortcuts `isTextTarget`).
 */
export function typesInto(target: unknown): boolean {
  const t = target as { tagName?: unknown; isContentEditable?: unknown } | null | undefined;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || !!t.isContentEditable);
}
