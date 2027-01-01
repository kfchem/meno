/**
 * What a key does to a question (`typing`: in a field of the page's): Tab goes to the other answer, the highlight with it;
 * Enter gives the highlighted one; Escape lets the question go. None for any other.
 */
export function askPress(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "isComposing">, picked: "plain" | "main", typing: boolean): "plain" | "main" | "enter" | "letGo" | null {
  if (e.key === "Tab" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) return picked === "main" ? "plain" : "main";
  if (e.key === "Enter" && !typing && !e.isComposing) return "enter";
  return e.key === "Escape" ? "letGo" : null;
}
