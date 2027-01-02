export type TabId = string;

export type TabMeta = {
  id: TabId;
  label: string;
  icon?: string;
  dirty?: boolean;
};

export type TabKind =
  | "settings"
  | "workspace"
  /** A file opened as Meno starts, still being read: its tab, named for it, till what it holds takes its place (ui/views/arriving). */
  | "arriving";

export type TabContentBase = {
  kind: TabKind;
  data?: unknown;
};

export type TabInstance = {
  meta: TabMeta;
  content: TabContentBase;
};

export type State = {
  tabOrder: TabId[];
  mountOrder: TabId[]; // stable internal rendering order (never changes on reorder)
  tabsById: Record<TabId, TabInstance>;
  activeId: TabId | null;
};

export type Action =
  | { type: "ADD_TAB"; tab: TabInstance }
  | { type: "CLOSE_TAB"; id: TabId }
  /** `tab` in `id`'s place in the tab bar, which goes. */
  | { type: "REPLACE_TAB"; id: TabId; tab: TabInstance }
  | { type: "SELECT_TAB"; id: TabId }
  | { type: "REORDER"; order: TabId[] }
  | { type: "SET_CONTENT"; id: TabId; content: TabContentBase }
  | { type: "PATCH_DATA"; id: TabId; patch: unknown }
  | { type: "RENAME_TAB"; id: TabId; label: string }
  | { type: "SET_DIRTY"; id: TabId; dirty: boolean };
