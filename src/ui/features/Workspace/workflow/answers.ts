/** The answers in words of a question about electrons in no bond (workflow/asked), and who chose an answer: apart, for they are read by workflow/kinds' own options and by the worker too. */
export const PAIR = "paired";
export const RADICAL = "radical";
/** That of a row of a PDF's compounds: as the figure has it (./rowsAsked). */
export const CHECKED = "checked";

/** Who chose an answer, as what came of it says it. */
export const chosenBy = (a: { by?: "conversation" }): string => (a.by ? "chosen in a conversation, kept by you" : "chosen by you");
