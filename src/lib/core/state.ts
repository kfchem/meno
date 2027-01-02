import type { State, Action } from "./types";

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "ADD_TAB": {
      const t = action.tab;
      return {
        ...state,
        tabOrder: [...state.tabOrder, t.meta.id],
        mountOrder: [...state.mountOrder, t.meta.id],
        tabsById: { ...state.tabsById, [t.meta.id]: t },
        activeId: t.meta.id,
      };
    }
    case "CLOSE_TAB": {
      const id = action.id;
      const idx = state.tabOrder.indexOf(id);
      if (idx < 0) return state;
      const order = state.tabOrder.filter((x) => x !== id);
      const morder = state.mountOrder.filter((x) => x !== id);
      const { [id]: _, ...rest } = state.tabsById;
      const next =
        state.activeId === id
          ? order[idx] ?? order[idx - 1] ?? null
          : state.activeId;
      return {
        ...state,
        tabOrder: order,
        mountOrder: morder,
        tabsById: rest,
        activeId: next,
      };
    }
    case "REPLACE_TAB": {
      const { id, tab: t } = action;
      if (!state.tabsById[id]) return state;
      const swap = (ids: string[]) => ids.map((x) => (x === id ? t.meta.id : x));
      const { [id]: _, ...rest } = state.tabsById;
      return {
        ...state,
        tabOrder: swap(state.tabOrder),
        mountOrder: swap(state.mountOrder),
        tabsById: { ...rest, [t.meta.id]: t },
        activeId: t.meta.id,
      };
    }
    // (only a tab that is open: one closed or put in another's place since it was asked for - by a save, an open - left
    // the window with no page in front, and nothing said)
    case "SELECT_TAB":
      return action.id in state.tabsById ? { ...state, activeId: action.id } : state;
    // (every open tab kept in the bar, once: an order taken before one was added or put in another's place - a drag
    // under way as a file opened - left that one out of the bar, open but never to be chosen; those it does not name
    // come after, as they were)
    case "REORDER": {
      const named = [...new Set(action.order)].filter((id) => id in state.tabsById);
      const rest = state.tabOrder.filter((id) => !named.includes(id));
      return { ...state, tabOrder: [...named, ...rest] };
    }
    case "SET_CONTENT": {
      if (!state.tabsById[action.id]) return state;
      const t = state.tabsById[action.id];
      if (!t) return state;
      return {
        ...state,
        tabsById: {
          ...state.tabsById,
          [action.id]: { ...t, content: action.content },
        },
      };
    }
    case "PATCH_DATA": {
      if (!state.tabsById[action.id]) return state;
      const t = state.tabsById[action.id];
      if (!t) return state;
      const data = { ...(t.content.data as any), ...(action.patch as any) };
      return {
        ...state,
        tabsById: {
          ...state.tabsById,
          [action.id]: { ...t, content: { ...t.content, data } },
        },
      };
    }
    // removed PATCH_VIEWSTATE: view-specific ephemeral state should live locally in views for now
    case "RENAME_TAB": {
      const t = state.tabsById[action.id];
      if (!t) return state;
      return {
        ...state,
        tabsById: {
          ...state.tabsById,
          [action.id]: { ...t, meta: { ...t.meta, label: action.label } },
        },
      };
    }
    case "SET_DIRTY": {
      if (!state.tabsById[action.id]) return state;
      const t = state.tabsById[action.id];
      // (unchanged, the same state: a document tells its tab at every change - every frame of a drag - and a new
      // state each time drew the app, its tabs and every canvas again)
      if (!t || !!t.meta.dirty === action.dirty) return state;
      return {
        ...state,
        tabsById: {
          ...state.tabsById,
          [action.id]: { ...t, meta: { ...t.meta, dirty: action.dirty } },
        },
      };
    }
    default:
      return state;
  }
}

/** The tabs as Meno starts: one, an empty workspace's - or, started by a file, that file's, `arriving` its name (ui/views/arriving). */
export const createInitialState = (arriving?: string): State => {
  const a = crypto.randomUUID();
  return {
    tabOrder: [a],
    mountOrder: [a],
    tabsById: {
      [a]: {
        meta: { id: a, label: arriving ?? "Workspace" },
        content: { kind: arriving == null ? "workspace" : "arriving", data: {} },
      },
    },
    activeId: a,
  };
};
