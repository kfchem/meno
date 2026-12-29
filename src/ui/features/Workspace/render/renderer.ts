/**
 * What the page asks of rendering without the part itself (../parts/renders): which plugin renders, and of a render's job - a render's own
 * or a step's - what its scene is called, how far it is, and how that is said.
 */
import { pluginsFilling, type PythonPlugin } from "../../../../lib/calc/catalog";
import { useReaders } from "../../../../lib/calc/workers";
import { useAppSettings } from "../../../../lib/settings/appSettings";

/** The plugin that renders: the one chosen in Settings among those added, else the first added. */
export function renderer(): PythonPlugin | undefined {
  const added = useReaders.getState().state;
  const can = pluginsFilling("render").filter((p) => added[p.id] === "added");
  const chosen = useAppSettings.getState().plugins.roles.render;
  return can.find((p) => p.id === chosen) ?? can[0];
}

/** What the scene Meno writes is called in a render's job's folder. */
export const SCENE = "scene.gltf";

/** "progress 12/240": how far a job is, as its log says it last. */
export function progressOf(text: string): { done: number; total: number } | null {
  let found: { done: number; total: number } | null = null;
  // (a line ends with \n, \r\n or a lone \r - as some systems' pipes and a program's own redraws leave it)
  for (const m of text.matchAll(/(?:^|[\r\n])progress (\d+)\/(\d+)[ \t]*(?=[\r\n]|$)/g)) {
    const done = Number(m[1]);
    const total = Number(m[2]);
    if (total > 0 && done <= total) found = { done, total };
  }
  return found;
}

/**
 * What a render running says of how far it is, in Meno's own words and never
 * a line of its program's: a picture, that it is rendering and, where its
 * program says how far, the percent; a film of `frames` frames, the frame it
 * is on of how many, and the percent. `progress` is hundredths of the whole
 * (a job's own `done` of `total`), not frames.
 */
export function renderWords(film: boolean, frames: number | undefined, progress: { done: number; total: number } | null | undefined): string {
  if (!progress || !(progress.total > 0)) return "Rendering\u2026";
  const share = Math.min(1, Math.max(0, progress.done / progress.total));
  const percent = Math.round(100 * share);
  if (!film || !frames || frames < 2) return `Rendering ${percent}%\u2026`;
  return `Frame ${Math.min(frames, Math.floor(share * frames) + 1)} of ${frames} \u00b7 ${percent}%\u2026`;
}
