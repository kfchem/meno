/**
 * What a change did to the rows of the sets there before it (docs/CONVERSATIONS.md, *To delete, move and turn*): a structure moved clear
 * out of a set's frame is no longer its row, one moved into it is, and a step that takes the set runs on what it holds then. Seen on the
 * page as it is dragged; after a conversation's change it is said, to the model by name and on the card by count.
 */
import type { WorkspaceDocument } from "../document";
import type { Member, WorkflowSet } from "../store/types";
import { structuresOf } from "../workflow/entries";

/**
 * A set's rows gained and lost: `lost` also where what the row held is gone from the page, and each piece of a structure cut that is on
 * the page yet out of the set, the rest its row still; `emptied`, it held a row before and holds none now.
 */
export type RowsChanged = { set: number; gained: Member[]; lost: Member[]; emptied: boolean };

/** What of a row says it is the same one: any atom of its structure, or its molecule in 3D or picture. */
const keysOf = (m: Member): string[] => ("structure" in m ? m.structure.map((id) => `s${id}`) : ["molecule" in m ? `m${m.molecule}` : `p${m.picture}`]);

/** Whether a set keeps what it holds in itself, off the page (workflow/held). */
const keepsItself = (b: WorkflowSet) => !!(b.collection?.length || b.drawnCollection?.length);

/**
 * Each set there before and after whose rows are not the same ones: a structure held still, though its atoms changed, is the same row -
 * and what a set holds off the page now, or on it again, never left it.
 */
export function rowsChanged(was: Pick<WorkspaceDocument, "sets" | "model">, now: Pick<WorkspaceDocument, "sets" | "model">): RowsChanged[] {
  const before = new Map((was.sets ?? []).map((b) => [b.id, b]));
  let drawn: number[][] | undefined;
  return (now.sets ?? []).flatMap((b) => {
    const p = before.get(b.id);
    if (!p || p.members === b.members || keepsItself(p) !== keepsItself(b)) return [];
    const [had, has] = [p.members ?? [], b.members ?? []];
    const [hadKeys, hasKeys] = [new Set(had.flatMap(keysOf)), new Set(has.flatMap(keysOf))];
    const gained = has.filter((m) => !keysOf(m).some((k) => hadKeys.has(k)));
    const lost = had.flatMap((m): Member[] => {
      if (!("structure" in m)) return hasKeys.has(keysOf(m)[0]) ? [] : [m];
      const out = new Set(m.structure.filter((id) => !hasKeys.has(`s${id}`)));
      if (!out.size) return [];
      drawn ??= structuresOf(now.model);
      const pieces = drawn.filter((s) => s.some((id) => out.has(id)) && !s.some((id) => hasKeys.has(`s${id}`))).map((s) => s.filter((id) => out.has(id)));
      if (pieces.length) return pieces.map((structure) => ({ ...m, structure }));
      return out.size === m.structure.length ? [m] : [];
    });
    return gained.length || lost.length ? [{ set: b.id, gained, lost, emptied: had.length > 0 && !has.length && !keepsItself(b) }] : [];
  });
}
