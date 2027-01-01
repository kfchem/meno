import type { NameRead } from "./read";
import { WHERE_UNREAD } from "./table/olderSpellings";
import { UNDERSTOOD } from "./table/understood";

/** What a name stands for where a word of it has its places understood; `others`: the name as it stands is read too. */
export function understood(name: string): { names: string[]; others: boolean } | null {
  const row = UNDERSTOOD.find((u) => u.at.test(name));
  // (a hyphen stands between a group and a number, and none begins a name or follows a bracket or a hyphen)
  return row ? { names: row.as.map((as) => name.replace(row.at, as).replace(/(^|[([-])-(?=\d)/g, "$1")), others: !!row.others } : null;
}

/** A name that is not read as it stands, read with a word of it written as the rules write it today; null where none of those is read. */
export function otherwise(name: string, read: (name: string) => NameRead): NameRead | null {
  for (const row of WHERE_UNREAD) {
    if (!row.at.test(name)) continue;
    const as = read(name.replace(row.at, row.as[0]));
    if (!("stopped" in as)) return as;
  }
  return null;
}
