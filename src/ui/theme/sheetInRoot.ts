/**
 * Meno's look (App.css) in a root that is not the document's: an element of a
 * site's page keeps its inside in one of its own (a shadow root), and the
 * sheet is given to that root rather than to the page (docs/ARCHITECTURE.md,
 * *The two style sheets*). What the sheet writes on `:root` it writes on
 * `:host` as well. One thing does not come along by itself: a browser takes a
 * property a sheet registers (`@property`) from the document's own sheets
 * alone, so that in such a root the framework's own - a border's style, a
 * ring's and a shadow's layers - would be without the value each starts from,
 * and a bordered part without its border. And one thing would come in: a rem
 * is as large as the letters of the page's own first element, a site's as it
 * likes them, where Meno's window has the browser's 16 px.
 */

/** What is read of a sheet's rule: a registered property's name and the value it starts from, none on any other rule. */
type Rule = { name?: string; initialValue?: string | null; inherits?: boolean };

/**
 * The rule that gives each property `rules` registers its first value on
 * everything in a root of its own, and on the element that holds the root;
 * empty where none is registered. Set on each, none is taken from what it is
 * in, as registered; and in the framework's first layer, where its own rule
 * for browsers that register none stands, so that every other rule wins over
 * it. The document holds no `:host`, and the rule is not for its sheet: `*`
 * there would be the page's.
 */
export function firstValues(rules: Iterable<Rule>): string {
  const values = [...rules].filter((r) => r.name?.startsWith("--") && r.inherits === false).map((r) => `${r.name}:${r.initialValue ?? "initial"}`);
  return values.length ? `@layer properties{:host,*,::before,::after,::backdrop{${values.join(";")}}}` : "";
}

/** What of a sheet's text is no size, passed over whole: what is said, quoted or fetched, and every name - a class's holds the size it gives, `max-w-\[18rem\]`. Else a size in rem. */
const NAMES_OR_REM = /\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|url\([^"')]*\)|(?:--|-?[a-z_]|\\.)(?:[\w-]|\\.)*|(\d*\.?\d+)rem\b/gi;

/** `css` with its sizes in rem written in the pixels they are in Meno's window, 16 to each: no site's page has a say in them. */
export const sizedAsInWindow = (css: string): string => css.replace(NAMES_OR_REM, (all, rem?: string) => (rem === undefined ? all : `${+(Number(rem) * 16).toFixed(4)}px`));

/** A sheet of Meno's look, made to be adopted by a root that is not the document's (`adoptedStyleSheets`), one for as many as there are; `css` is App.css as built. */
export function sheetInRoot(css: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(sizedAsInWindow(css));
  const first = firstValues(sheet.cssRules as Iterable<Rule>);
  if (first) sheet.insertRule(first, sheet.cssRules.length);
  return sheet;
}
