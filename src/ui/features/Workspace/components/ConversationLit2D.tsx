import { useEditor } from "../store";
import SelectionShade2D from "./SelectionShade2D";
import { useConversationLit } from "./conversationLit";
import { useLitShade } from "./litShade";

/** Where it lies: under the selection's shade (`SELECTION_DEPTH`), so that what is selected shows over it, and over a ring's fill. */
const LIT_DEPTH = { disc: -0.047, band: -0.048 } as const;

/**
 * What a conversation changed in place of the drawing - a bond drawn anew,
 * an atom's label - lit under it while its changes wait to be kept or
 * discarded (docs/CONVERSATIONS.md, *Changed in place*): shaded as what
 * is selected is - the one look for what is picked (docs/LOOK.md,
 * *Highlights*) - under the selection's own. Each part comes into view and
 * goes, eased, as the selection's do, and with its structure where that
 * grows, goes or is on its way somewhere; none once *Keep* or *Discard* is
 * pressed.
 */
export default function ConversationLit2D() {
  const model = useEditor((s) => s.model);
  const lit = useConversationLit();
  const { shown, atoms, bonds, ...drawn } = useLitShade(model, lit);
  return <SelectionShade2D shown={shown} atoms={atoms} bonds={bonds} depth={LIT_DEPTH} {...drawn} />;
}
