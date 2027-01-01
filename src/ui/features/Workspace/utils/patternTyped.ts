/** What Quick Add's field does with a pattern typed in it (../quickAddPattern): looked for on the page, off its thread (chem/patternOff); what it matches selected on Enter, as by hand. */
import { patternFound } from "../chem/patternOff";
import type { PatternTyped } from "../quickAddPattern";
import type { EditorState } from "../store/types";
import { roomOf } from "./partOf3d";

type Box = { x0: number; y0: number; x1: number; y1: number };
const round = (boxes: readonly Box[]): Box => ({
  x0: Math.min(...boxes.map((b) => b.x0)),
  y0: Math.min(...boxes.map((b) => b.y0)),
  x1: Math.max(...boxes.map((b) => b.x1)),
  y1: Math.max(...boxes.map((b) => b.y1)),
});

/** For the Quick Add it is typed in (`asked`); undefined, where a wire's step is asked for. */
export function patternTyped(store: { getState(): EditorState }, asked: NonNullable<EditorState["quickAdd"]>): PatternTyped | undefined {
  if (asked.wire) return undefined;
  return {
    find: (text, signal) => patternFound(text.trim(), store.getState(), signal),
    // (selected in the place of what was, and brought into view where it is not seen whole; what has gone from the page meanwhile is left out)
    draw: ({ pick }) => {
      const st = store.getState();
      st.setQuickAdd(null);
      if (pick.of === "drawn") {
        const [atoms, bonds] = [new Set(pick.atoms), new Set(pick.bonds)];
        const there = st.model.atoms.filter((a) => atoms.has(a.id));
        if (!there.length) return;
        st.clearSel();
        st.setSel({ atoms: new Set(there.map((a) => a.id)), bonds: new Set(st.model.bonds.filter((b) => bonds.has(b.id)).map((b) => b.id)) }, null);
        st.requestShow(round(there.map((a) => ({ x0: a.x, y0: a.y, x1: a.x, y1: a.y }))));
        return;
      }
      const ids = new Set(pick.of === "atoms3d" ? [pick.id] : pick.ids);
      const there = st.molecules3d.filter((m) => ids.has(m.id));
      if (!there.length) return;
      if (pick.of === "atoms3d") st.chooseAtoms3d(pick.id, pick.atoms);
      else st.selectMolecules3d(ids);
      const room = (m: (typeof there)[number]) => roomOf(m, pick.of === "atoms3d" ? pick.atoms : m.atoms.map((_, i) => i), st.turns3d[m.id], st.frames3d[m.id] ?? 0);
      st.requestShow(round(there.map(room)));
    },
  };
}
