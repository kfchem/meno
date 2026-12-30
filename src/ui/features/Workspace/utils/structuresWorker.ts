/**
 * A figure's structures read in a worker of its own (structuresOff.ts): one
 * figure a message - a picture's PNG decoded here - answered by its id; and
 * one asked for as a structure (askedOff.ts).
 */
import { askedRead, figureRead, type AskedJob, type FigurePngJob } from "./structuresRead";
import { pixelsOfPng } from "./pngPixels";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number } & ({ job: FigurePngJob } | { asked: AskedJob })>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = async (e) => {
  const { id } = e.data;
  try {
    if ("asked" in e.data) return void scope.postMessage({ id, ok: true, read: askedRead(e.data.asked) });
    const { picture, ...rest } = e.data.job;
    const decoded = picture ? (({ png, ...p }) => pixelsOfPng(png).then((px) => ({ ...p, ...px })))(picture) : null;
    scope.postMessage({ id, ok: true, read: figureRead({ ...rest, ...(decoded ? { picture: await decoded } : {}) }) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
