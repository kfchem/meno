/**
 * Conversations' door (./registry): what the page mounts of them, and what its store asks of a turn. A conversation's record - put down,
 * moved, selected, deleted, saved - is the document's, and the page's without it (conversation/ops, saved, selected).
 */
import AskCard2D from "../components/AskCard2D";
import ConversationGone2D from "../components/ConversationGone2D";
import ConversationLit2D from "../components/ConversationLit2D";
import { structureBox } from "../conversation/ask";
import { connectionFor } from "../conversation/connections";
import ConversationBody from "../conversation/ConversationBody";
import ConversationFrames from "../conversation/ConversationFrames";
import { joinedThere, registerOutside } from "../conversation/outside";
import { COLUMN_TAB } from "../conversation/tabs";
import { takenBack } from "../conversation/takenBack";
import { runTurn, scopeOf } from "../conversation/turn";
import { askedAnew, changedOver, onPageYet, shownOf } from "../conversation/waiting";

export const conversations = {
  /** On the page: the frames with their cards, a question put to the person, what a turn changed lit, and what it deleted faint. */
  Frames: ConversationFrames,
  Ask: AskCard2D,
  Lit: ConversationLit2D,
  Gone: ConversationGone2D,
  /** In the column: its tab, and the exchange read there. */
  COLUMN_TAB,
  Body: ConversationBody,
  registerOutside,
  joinedThere,
  connectionFor,
  runTurn,
  scopeOf,
  structureBox,
  takenBack,
  askedAnew,
  changedOver,
  onPageYet,
  shownOf,
};
