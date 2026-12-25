/**
 * A picture read off the thread the drawing runs on (pictureWorker.ts):
 * never on it - decoding and tracing one takes up to seconds - by the one
 * rule such workers go by (lib/work/keptWorker). Where there are no workers -
 * tests - it is read here.
 */
import type { FigureRead } from "../../../../lib/figure/read";
import { pictureRead, type PicturePngJob } from "./tracedPicture";
import { pngPixels } from "./pictures";
import { keptWorker } from "../../../../lib/work/keptWorker";

/** The longest one picture may take, in ms: decoding and tracing one takes up to seconds. */
const MOST_MS = 60_000;
const worker = keptWorker<{ job: PicturePngJob }, { read: FigureRead | { none: string } }>(() => new Worker(new URL("./pictureWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS });

/** A picture read in a worker, from its PNG - decoded there: its figure, or why none. Its bytes go over as they are, no copy. */
export function pictureReadOff(job: PicturePngJob): Promise<FigureRead | { none: string }> {
  if (typeof Worker === "undefined")
    return pngPixels(new Uint8Array(job.png)).then((p) => {
      const { png: _png, ...rest } = job;
      return pictureRead({ ...rest, width: p.width, height: p.height, data: p.data.buffer as ArrayBuffer });
    });
  return worker.ask({ job }, { transfer: [job.png] }).then(
    (a) => a.read,
    (e: Error) => {
      throw new Error(`The picture could not be read: ${e.message}`);
    },
  );
}
