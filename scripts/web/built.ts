/** The elements for a page that is not Meno's (vite.web.config.ts), built for a check: its modules, and what each imports as it loads - those of the parts built apart, what edits and what copies, read from their files. */
import { join } from "node:path";
import { build, parseAst, type Rolldown } from "vite";
import type { Built } from "./parts";

/** The files the module `code`, in `folder`, imports as it loads. */
const importedBy = (code: string, folder: string): string[] =>
  parseAst(code).body.flatMap((said) => ("source" in said && said.source?.value.startsWith("./") ? [`${folder}/${said.source.value.slice(2)}`] : []));

export async function builtModules(root: string, outDir: string): Promise<Built[]> {
  const { output } = (await build({ configFile: join(root, "vite.web.config.ts"), root, logLevel: "error", build: { outDir } })) as Rolldown.RolldownOutput;
  return output.flatMap((o) => {
    if (o.type === "chunk") return [{ fileName: o.fileName, imports: o.imports }];
    const apart = /^(editing|copying)\/[^/]+\.js$/.exec(o.fileName)?.[1];
    return apart ? [{ fileName: o.fileName, imports: importedBy(typeof o.source === "string" ? o.source : new TextDecoder().decode(o.source), apart) }] : [];
  });
}
