import { useEditor } from "../store";
import SelectionShade2D from "./SelectionShade2D";
import { useConversationLit } from "./conversationLit";

/** Where it lies: under the selection's shade (`SELECTION_DEPTH`), so that what is selected shows over it, and over a ring's fill. */
const LIT_DEPTH = { disc: -0.047, band: -0.048 } as const;

/**
 * What a conversation changed in place of the drawing - a bond drawn anew,
 * an atom's label - lit under it while its changes wait to be kept or
 * discarded (docs/CONVERSATIONS.md, *Changed in place*): shaded as what
 * is selected is - the one look for what is picked (docs/LOOK.md,
 * *Highlights*) - under the selection's own. Each part comes into view and
 * goes, eased, as the selection's do; none once *Keep* or *Discard* is
 * pressed.
 */
export default function ConversationLit2D() {
  const model = useEditor((s) => s.model);
  const lit = useConversationLit();
  return <SelectionShade2D shown={model} atoms={lit.atoms} bonds={lit.bonds} depth={LIT_DEPTH} />;
}
