/**
 * The door (./registry) of what draws a workflow on the page (docs/WORKFLOWS.md, *How it looks*): its sets' frames, its steps' cards, the
 * wires and ports between them, what a step asks, and what a pointer does with each. A part of no name of its own (../pageParts): a
 * workflow is drawn on a page given without the steps too. The page keeps what a set, a step and a wire are, puts them down, moves,
 * copies and saves them, and has the port that makes a selection an input (components/SelectionPort2D).
 */
import Workflow2D from "../components/Workflow2D";
import { optionsNeed } from "../workflow/stepNeeds";

export const workflow = {
  /** On the page: all of it. */
  Drawn: Workflow2D,
  /** What a step still needs of its options, as its card would say it: the card of one put down needing something is opened. */
  optionsNeed,
};
