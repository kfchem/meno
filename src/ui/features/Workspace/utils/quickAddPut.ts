import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { CYCLE_RADIUS } from "../../../../lib/chem/cycle";
import { CONVERSATION_FRAME } from "../conversation/ops";
import { onceThere } from "../parts/asked";
import { ROOM_MM } from "../presenting/columnFrame";
import { COLUMN_CHOICES, columnAt, FIRST_PAPER, frameOfPaper } from "../presenting/printFrames";
import { slideOfView, WIDE } from "../presenting/slides";
import { newmanDrawing } from "../projections/newman";
import type { QuickAddChoice } from "../QuickAdd";
import { pointOfStyle } from "../restyle";
import type { EditorStore } from "../store";
import { iconPlace, sheetPlace } from "./arrivalPlace";
import { putAndShown } from "./arrivalView";
import { centredAt } from "./copyPaste";
import type { Box } from "./extent";

type Pt = { x: number; y: number };

/**
 * What one of Quick Add's icons puts down, put on the page (docs/EDITOR-2D.md,
 * *Quick Add*): where Quick Add was opened, `asked` - or, that being in a
 * conversation's frame, in the room it has nearest (./arrivalPlace), and
 * where it was moved the view eases to it (./arrivalView); a slide and a
 * print's frame go outside it. `seen`: the view's box, which a slide is made of.
 */
export function putIcon(store: Pick<EditorStore, "getState">, what: QuickAddChoice, asked: Pt, seen: Box | null = null): void {
  const st = store.getState();
  const at = iconPlace(st, what, asked);
  const moved = (p: Pt, from: Pt) => p.x !== from.x || p.y !== from.y;
  const put = (down: () => unknown, away = moved(at, asked)) => void (away ? putAndShown(store, down) : down());
  const sheet = (s: Parameters<typeof st.addSlide>[0]) => {
    onceThere("presenting", store, () => {
      const placed = sheetPlace(store.getState(), s);
      put(() => st.addSlide(placed), moved(placed, s));
    }, JSON.stringify(s));
  };
  switch (what) {
    case "bond": {
      // (across at 30 degrees, as a chain from empty space begins)
      const dx = (Math.cos(Math.PI / 6) * NOMINAL_BOND_LENGTH) / 2;
      const dy = (Math.sin(Math.PI / 6) * NOMINAL_BOND_LENGTH) / 2;
      return put(() => st.addBondedPair({ x: at.x - dx, y: at.y - dy }, { x: at.x + dx, y: at.y + dy }));
    }
    // (the caret there, which the view follows as anything written is followed: components/writing)
    case "text":
      return st.setCaptionEdit({ id: null, at });
    case "arrow":
      return put(() => st.addArrow(at.x, at.y));
    case "plus":
      return put(() => st.addPlus(at.x, at.y));
    // (a catalytic cycle, a circle with nothing on it yet, about where Quick Add was opened, selected: lib/chem/cycle)
    case "cycle":
      return put(() => {
        const id = st.addCycle({ x: at.x, y: at.y, r: CYCLE_RADIUS * NOMINAL_BOND_LENGTH });
        if (id == null) return;
        st.clearSel();
        st.selectCycles([id]);
      });
    // (from the first atom or bond pressed, then on as from a menu)
    case "push":
      return st.setPushDraw({ from: null, half: false, pointer: null, to: null });
    // (an arrow between atoms likewise: from the first atom pressed)
    case "link":
      return st.setPushDraw({ from: null, half: false, pointer: null, to: null, link: true });
    // (the pen's card: writing with the mouse or the trackpad, until Done)
    case "pen":
      return st.setInkMode({ tool: "pen", color: null, width: 0 });
    // (a slide of what is seen: Quick Add only says when, not where)
    case "slide":
      return seen ? sheet(slideOfView(seen, WIDE)) : undefined;
    // (a print frame, A4 standing, its middle where Quick Add was opened: presenting/printFrames)
    case "print":
      return sheet(frameOfPaper({ size: FIRST_PAPER }, at, pointOfStyle(st.docStyle)));
    // (a journal's column, a single one and empty: its height what is then put in it asks for)
    case "column":
      return sheet(columnAt(COLUMN_CHOICES[0], at, ROOM_MM, pointOfStyle(st.docStyle)));
    // (a conversation's frame, empty, in free room nearest where Quick Add was opened: what lies inside it is what it sees, and
    //  the chemist puts things in - store/slices/conversationsSlice `freeFrame`. Not read in the column: a conversation is read
    //  there only when it is opened there, as a PDF is - a double-click on its tab or card, or *Read* on its menu)
    case "conversation": {
      const w = CONVERSATION_FRAME.w * NOMINAL_BOND_LENGTH;
      const h = CONVERSATION_FRAME.h * NOMINAL_BOND_LENGTH;
      return void st.addConversation({ x0: at.x - w / 2, y0: at.y - h / 2, x1: at.x + w / 2, y1: at.y + h / 2 });
    }
    // (a chair put down where Quick Add was opened, as drawn atoms and bonds that carry their depth; clicked again while it is as it was
    //  put down, the view from the other side)
    case "chair":
      return put(() => st.putChair(at));
    // (and a Haworth ring, a pyranose's of six; clicked again while it is as it was put down, a furanose's of five)
    case "haworth":
      return put(() => st.putHaworth(at));
    // (and a Newman pair: the two carbons at one place, the circle round it drawn by the page)
    case "newman":
      return put(() => st.pasteModel(centredAt(newmanDrawing({ at, firstId: 1, firstBondId: 1 }), at), "add Newman projection"));
  }
}
