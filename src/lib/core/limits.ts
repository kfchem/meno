import type { State, TabKind } from "./types";

/**
 * How many workspaces are open at once: views are budgeted by the canvases
 * they mount. All workspaces are drawn with one renderer (Workspace's
 * utils/pageRenderer), so what each open one costs is its page kept ready,
 * not a WebGL context.
 */
export const CANVASES_PER_KIND: Partial<Record<TabKind, number>> = {
  workspace: 1,
};

export const MAX_CANVASES = 16;

export function canvasCost(kind: TabKind | string | undefined): number {
  return kind ? (CANVASES_PER_KIND[kind as TabKind] ?? 0) : 0;
}

export function countCanvases(state: State): number {
  return state.tabOrder.reduce(
    (n, id) => n + canvasCost(state.tabsById[id]?.content.kind),
    0,
  );
}

/**
 * Whether a tab of `kind` fits in the budget. `replacingTabId` is the tab that
 * would be converted (its current canvases are freed by the change).
 */
export function canOpenKind(
  state: State,
  kind: TabKind | string,
  replacingTabId?: string,
): boolean {
  const freed = replacingTabId
    ? canvasCost(state.tabsById[replacingTabId]?.content.kind)
    : 0;
  return countCanvases(state) - freed + canvasCost(kind) <= MAX_CANVASES;
}

export const TOO_MANY_CANVASES = `Too many workspaces are open (at most ${MAX_CANVASES}). Close one first.`;
