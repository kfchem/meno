/**
 * The plugins in place read (./manifest), and kept as those Meno knows of (./known): apart from what asks which they are, since a page that
 * is not Meno's fetches the reading only when a plugin is asked for (docs/ARCHITECTURE.md, *A part fetched when it is needed*).
 */
import { knownNow, type InstalledPlugin } from "./known";
import { acceptManifest, newerOf, type Manifest } from "./manifest";
import { ofPlugins } from "./ofPlugins";

/**
 * The plugins in place taken as those Meno knows of: each whose manifest Meno
 * takes, of the id and version its folder says - one that is not, left out.
 */
export function setInstalled(list: readonly InstalledPlugin[]): void {
  const taken: Manifest[] = [];
  const next = new Map<string, { version: string; dir: string; grammars: Record<string, string> }>();
  const newerNext = new Map<string, { name: string; version: string; why: string }>();
  for (const p of list) {
    let raw: unknown;
    try {
      raw = JSON.parse(p.manifest);
    } catch {
      continue;
    }
    // (a newer Meno's: not taken, and said to be so - never added half-read)
    const why = newerOf(raw);
    if (why) {
      const name = (raw as { name?: unknown }).name;
      newerNext.set(p.id, { name: typeof name === "string" && name.trim() ? name.trim().slice(0, 60) : p.id, version: p.version, why });
      continue;
    }
    const m = acceptManifest(raw);
    if (!m || m.id !== p.id || m.version !== p.version || next.has(m.id)) continue;
    taken.push(m);
    next.set(m.id, { version: m.version, dir: p.dir, grammars: p.grammars });
  }
  knownNow(taken.sort((a, b) => a.id.localeCompare(b.id)), next, newerNext);
}

/** The plugins in place taken anew from Meno's backend (installed.rs `plugins_installed`). */
export async function refreshPlugins(): Promise<void> {
  setInstalled(await ofPlugins((p) => p.inPlace()));
}
