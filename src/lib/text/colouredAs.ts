/**
 * What a text is coloured as (docs/PDF.md, *A text*), by its name and what it holds: told without the grammars that colour it
 * (./colouring), so that a file is known for a text where none of them is there.
 */
import { grammarText } from "../plugins/known";
import { folded, holdsMark } from "../plugins/declared";
import { extensionOf, kindOf, kinds, textKinds, type Kind, type PluginGrammar, type TextKind } from "../io/kinds";

/** What a grammar of Lezer's reads. */
export type Read = "python" | "json" | "xml" | "markdown";

/** The names a shell or job script goes by: coloured as one, and offered by Open (ui/views/openFile). */
export const SHELL_NAMES: ReadonlySet<string> = new Set([".sh", ".bash", ".slurm", ".pbs", ".sge"]);

/** What a text's first line, `#!`, says reads it: a shell, Python - or none Meno colours. */
function shebang(text: string): "shell" | "python" | null {
  const m = /^#![ \t]*(\S+)([^\r\n]*)/.exec(text);
  if (!m) return null;
  const named = (path: string) => path.slice(path.lastIndexOf("/") + 1);
  let program = named(m[1]);
  // (`env`: the first word after it that is no setting of its own)
  if (program === "env") program = named(m[2].split(/\s+/).find((w) => w && !w.startsWith("-") && !w.includes("=")) ?? "");
  return /^(sh|bash|zsh|ksh|dash|ash)$/.test(program) ? "shell" : /^python[\d.]*$/.test(program) ? "python" : null;
}

/** What Lezer's grammars read, by the names their files go by. */
const READ: Record<string, Read | undefined> = { ".py": "python", ".json": "json", ".xml": "xml", ".md": "markdown", ".markdown": "markdown" };

/** How far into a text its lines are looked at, for what a kind of text's lines begin with. */
const HEAD = 4096;

/**
 * What a text is coloured as: what a grammar of Lezer's reads, where its name says it is
 * Python, JSON or XML; a shell script, where its name says it is one;
 * else by the grammar of the kind it is told to be,
 * where a plugin added brings one - by what it holds (lib/io/kinds), as a
 * file is; or, a kind of text a plugin knows by name, by its name and what
 * its first lines begin with; else by what its first line, `#!`, says reads
 * it; else nothing.
 */
export function colouredAs(name: string, text: string, among: readonly Kind[] = kinds(), texts: readonly TextKind[] = textKinds()): Read | "shell" | PluginGrammar | null {
  const ext = extensionOf(name);
  const read = READ[ext];
  if (read) return read;
  if (SHELL_NAMES.has(ext)) return "shell";
  const kind = kindOf(name, text, among);
  if (kind?.grammar) return kind.grammar;
  const head = folded(text.slice(0, HEAD).replace(/\r\n?/g, "\n"));
  const known = ext ? texts.find((k) => k.extensions.includes(ext) && (!k.marks.length || k.marks.some((m) => holdsMark(head, m)))) : undefined;
  return known ? known.grammar : shebang(text);
}

/** Whether a text is coloured: a plugin's grammar, only where there is one to read. */
export function isColoured(name: string, text: string): boolean {
  const as = colouredAs(name, text);
  return !!as && (typeof as === "string" || grammarText(as.plugin, as.decl.file) != null);
}
