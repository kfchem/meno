/**
 * A figure's structures read off the thread the drawing runs on
 * (structuresWorker.ts): never on it - reading one takes up to seconds - and
 * in two workers, so that the one read for the pointer on a figure is never
 * kept waiting behind those read in the background, a whole PDF's, one after
 * another (`urgent` or not), each by the one rule such workers go by
 * (lib/work/keptWorker) - a figure its worker did not read in the time, or
 * was lost at, not read again, as the pointer over it would ask at every
 * move. Where there are no workers - tests - it is read here.
 */
import { figureRead, type FigurePngJob, type FigureStructures } from "./structuresRead";
import { pngPixels } from "./pictures";
import { keptWorker } from "../../../../lib/work/keptWorker";

/** The longest one figure may take, in ms: reading one takes up to seconds. */
const MOST_MS = 60_000;
const lane = () => keptWorker<{ job: FigurePngJob }, { read: FigureStructures }>(() => new Worker(new URL("./structuresWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS });
const lanes = { urgent: lane(), background: lane() };

/** A figure's structures, read in a worker - the urgent one for a figure the pointer is on, the other for those read ahead. */
export function figureReadOff(job: FigurePngJob, urgent: boolean): Promise<FigureStructures> {
  if (typeof Worker === "undefined") {
    const { picture, ...rest } = job;
    if (!picture) return Promise.resolve().then(() => figureRead(rest));
    const { png, ...p } = picture;
    return pngPixels(new Uint8Array(png)).then((px) => figureRead({ ...rest, picture: { ...p, width: px.width, height: px.height, data: px.data.buffer as ArrayBuffer } }));
  }
  // (the bytes the reader gave, and a picture's PNG, go over as they are: no copy)
  const transfer = [...(job.drawn instanceof ArrayBuffer ? [job.drawn] : []), ...(job.picture ? [job.picture.png] : [])];
  const key = `${job.sha256}:${job.page}:${job.k}${job.picture ? ":picture" : ""}`;
  return lanes[urgent ? "urgent" : "background"].ask({ job }, { key, transfer }).then((a) => a.read);
}
