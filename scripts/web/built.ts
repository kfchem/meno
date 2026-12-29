/** The elements for a page that is not Meno's (vite.web.config.ts), built for a check: its modules, and what each imports as it loads - and the part that edits, built apart, by its files alone. */
import { join } from "node:path";
import { build, type Rolldown } from "vite";
import type { Built } from "./parts";

export async function builtModules(root: string, outDir: string): Promise<Built[]> {
  const { output } = (await build({ configFile: join(root, "vite.web.config.ts"), root, logLevel: "error", build: { outDir } })) as Rolldown.RolldownOutput;
  return output.flatMap((o) => (o.type === "chunk" ? [{ fileName: o.fileName, imports: o.imports }] : /^editing\/[^/]+\.js$/.test(o.fileName) ? [{ fileName: o.fileName, imports: [] }] : []));
}
