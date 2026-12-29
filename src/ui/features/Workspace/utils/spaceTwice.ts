/**
 * Space pressed twice on the page, quickly: Quick Add's field for a SMILES
 * or a name, opened in the middle of the view (docs/EDITOR-2D.md, *Quick
 * Add*). What counts as twice is decided here, from the keys and presses
 * alone; whether the page has the keys is the hook's (hooks/useSpaceTwice).
 */

/**
 * How soon the second press must follow the first, in ms, from one key-down
 * to the next. A chosen value, with no source but habit: about what a
 * double-click allows by default on the desktops Meno runs on, so a quick
 * pair is easy and two presses a moment apart are not one.
 */
export const TWICE_MS = 400;

/** What was heard since the last press that could begin a pair: its time, and whether its key has come up since. None, where nothing has. */
export type Twice = { at: number; up: boolean } | null;

/** A key going down or up, or a press of the pointer - what the pair is read from. */
export type Heard =
  | { kind: "down"; key: string; repeat: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; at: number }
  | { kind: "up"; key: string }
  | { kind: "pointer" };

/**
 * What has the keys when it is not the page: a field or anything typed in
 * (words on the page are typed through a text area, or an element marked
 * `data-text-field`), a button, a link or a choice - Space presses them
 * (ui/controls/keys) - and whatever takes the focus of its own, a reader
 * that pages by Space among them (TextEditor/MarkdownBody).
 */
const HAS_KEYS = "input, textarea, select, button, a[href], [contenteditable], [tabindex], [data-text-field], [role=button], [role=textbox], [role=menu], [role=menuitem], [role=dialog], [role=radio], [role=checkbox], [role=switch], [role=option], [role=slider]";

/** What is marked as the page itself, where that is an element with the focus and not the window's body (an element of a site's page). */
export const PAGE_ITSELF = "data-page-itself";

/** Whether the page itself has the keys - the window, its body, or the canvas - not anything a key would go into (`HAS_KEYS`). */
export function pageHasKeys(target: unknown): boolean {
  const el = target as { closest?: (selector: string) => unknown } | null | undefined;
  if (!el || typeof el.closest !== "function") return true;
  const at = el.closest(HAS_KEYS) as Partial<Element> | null | undefined;
  return !at || !!at.hasAttribute?.(PAGE_ITSELF);
}

const isSpace = (key: string) => key === " " || key === "Spacebar";

/**
 * What `heard` makes of the pair begun (`was`): whether it is the second
 * press - a key-down of Space with no key held with it, its first's key
 * gone up between, within `TWICE_MS` of the first - and what is kept for
 * the next. A held key's repeats are no presses and change nothing; any
 * other key, a modifier held, or a press of the pointer starts over.
 */
export function heardTwice(was: Twice, heard: Heard): { twice: boolean; next: Twice } {
  if (heard.kind === "pointer") return { twice: false, next: null };
  if (heard.kind === "up") return { twice: false, next: was && isSpace(heard.key) ? { ...was, up: true } : was };
  if (!isSpace(heard.key) || heard.ctrlKey || heard.metaKey || heard.altKey || heard.shiftKey) return { twice: false, next: null };
  if (heard.repeat) return { twice: false, next: was };
  if (was && was.up && heard.at - was.at <= TWICE_MS) return { twice: true, next: null };
  return { twice: false, next: { at: heard.at, up: false } };
}
