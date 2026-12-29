/**
 * The window's own layers over its tabs. What the chemist opens over a canvas
 * - its menus, cards and questions (./OverCanvas) - lies over the window's
 * notices and what is under way (../CornerStack), and under a question asked
 * of the whole window. The boxes that ask one (ConfirmDiscard, NameDialog)
 * stand at 100 where they are not in a layer.
 */
export const OVER_CANVAS_LAYER = 95;

/**
 * A question asked over the whole window - may it use the network
 * (ui/network/ConsentDialog) - in a layer of the window's own, above what
 * is opened over a canvas: Quick Add, open behind a question asked from it,
 * lies under the question's dimming, never over its words.
 */
export const QUESTION_LAYER = 110;
