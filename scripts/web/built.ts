/** The elements for a page that is not Meno's (vite.web.config.ts), built for a check: its modules, and what each imports as it loads - those of the part built apart, what copies, too; read from their files. */
import { join, posix } from "node:path";
import { build, parseAst, type Rolldown } from "vite";
import { BUNDLED } from "./packaged";
import type { Built } from "./parts";

/** The files the module `code`, in `folder`, imports as it loads. */
const importedBy = (code: string, folder: string): string[] =>
  parseAst(code).body.flatMap((said) => ("source" in said && /^\.\.?\//.test(said.source?.value ?? "") ? [posix.join(folder, said.source!.value)] : []));

export async function builtModules(root: string, outDir: string): Promise<Built[]> {
  const { output } = (await build({ configFile: join(root, "vite.web.config.ts"), root, logLevel: "error", build: { outDir } })) as Rolldown.RolldownOutput;
  return output.flatMap((o) => {
    // (as its file says, not as the bundler reckoned before the parts were given its helper: vite.shared.ts)
    // (what a site's own build takes is never fetched as it is)
    if (!o.fileName.endsWith(".js") || o.fileName.startsWith(`${BUNDLED}/`)) return [];
    return [{ fileName: o.fileName, imports: importedBy(o.type === "chunk" ? o.code : typeof o.source === "string" ? o.source : new TextDecoder().decode(o.source), posix.dirname(o.fileName)) }];
  });
}
