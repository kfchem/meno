import { UNDERSTOOD } from "./table/understood";

/** What a name stands for where a word of it has its places understood; `others`: the name as it stands is read too. */
export function understood(name: string): { names: string[]; others: boolean } | null {
  const row = UNDERSTOOD.find((u) => u.at.test(name));
  // (a hyphen stands between a group and a number, and none begins a name or follows a bracket or a hyphen)
  return row ? { names: row.as.map((as) => name.replace(row.at, as).replace(/(^|[([-])-(?=\d)/g, "$1")), others: !!row.others } : null;
}
