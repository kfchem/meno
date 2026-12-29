/** The elements for a page that is not Meno's (vite.web.config.ts), built for a check: its modules, and what each imports as it loads - and the parts built apart, what edits and what copies, by their files alone. */
import { join, posix } from "node:path";
import { build, parseAst, type Rolldown } from "vite";
import type { Built } from "./parts";

/** What a file built apart imports as it loads, read in it: the build it is of tells only its text. */
const importsOf = (file: string, text: string): string[] =>
  parseAst(text).body.flatMap((n) => ((n.type === "ImportDeclaration" || n.type === "ExportNamedDeclaration" || n.type === "ExportAllDeclaration") && n.source?.value.startsWith(".") ? [posix.join(posix.dirname(file), n.source.value)] : []));

export async function builtModules(root: string, outDir: string): Promise<Built[]> {
  const { output } = (await build({ configFile: join(root, "vite.web.config.ts"), root, logLevel: "error", build: { outDir } })) as Rolldown.RolldownOutput;
  return output.flatMap((o) => (o.type === "chunk" ? [{ fileName: o.fileName, imports: o.imports }] : /^(editing|copying)\/[^/]+\.js$/.test(o.fileName) ? [{ fileName: o.fileName, imports: importsOf(o.fileName, String(o.source)) }] : []));
}
