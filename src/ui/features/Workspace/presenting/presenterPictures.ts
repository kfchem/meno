/**
 * What the pictures of a talk's slides are made with in the app, for whoever gives it (./talkPictures): as a print frame's page is
 * (./usePrintFrame `pageDeps`), but at the size they are seen at - each image no wider than a screen's part, and made so once.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { toBase64 } from "../../../../lib/clipboard";
import { boxPicture } from "../../../../lib/pdf/reader";
import { HELD } from "../../../presenter/talk";
import { pointOfStyle } from "../restyle";
import type { EditorState, PictureItem, Slide } from "../store/types";
import type { PageDeps } from "./printPage";
import { picturesHeldOpen } from "../utils/pictureRenderer";
import { slideDrawing } from "./slidesPdf";
import { pageDeps } from "./usePrintFrame";

/** How many pixels across the largest of these pictures is, and its images. */
export const SEEN_PX = 1400;
const IMAGE_PX = 1100;

type Image = { bytes: Uint8Array; media: string };

const bytesOf = async (canvas: HTMLCanvasElement, media: string): Promise<Uint8Array | null> => {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, media, 0.86));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
};

/** An image no larger than it is seen; itself, where it is not, or cannot be read. */
async function smaller(image: Image): Promise<Image> {
  try {
    const bitmap = await createImageBitmap(new Blob([image.bytes as BlobPart], { type: image.media }));
    const scale = IMAGE_PX / Math.max(bitmap.width, bitmap.height);
    if (scale > 0.95) {
      bitmap.close();
      return image;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return image;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    // (one that may be seen through stays so)
    const media = image.media === "image/jpeg" ? "image/jpeg" : "image/png";
    const bytes = await bytesOf(canvas, media);
    return bytes ? { bytes, media } : image;
  } catch {
    return image;
  }
}

/** The images of one talk's pictures: each made small once, and named once; and the canvas its molecules in 3D are drawn on, kept as large for as long as the talk is given to a presenter's view (`open`, `close`). */
export class TalkImages {
  private shut: (() => void) | null = null;

  open(): void {
    this.shut ??= picturesHeldOpen(SEEN_PX);
  }

  close(): void {
    this.shut?.();
    this.shut = null;
  }

  private readonly made = new Map<string, Promise<Image | null>>();
  private readonly names = new Map<Uint8Array, string>();

  once(key: string, make: () => Promise<Image | null>): Promise<Image | null> {
    const had = this.made.get(key);
    if (had) return had;
    const making = make().then((x) => x && smaller(x));
    this.made.set(key, making);
    // (one that could not be made is tried again)
    making.catch(() => this.made.delete(key));
    return making;
  }

  /** The name of an image: `say` told it and what it is the first time. */
  name(bytes: Uint8Array, media: string, say: (name: string, url: string) => void): string {
    const had = this.names.get(bytes);
    if (had) return had;
    const name = `${HELD}${this.names.size}`;
    this.names.set(bytes, name);
    say(name, `data:${media};base64,${toBase64(bytes)}`);
    return name;
  }
}

export function presenterDeps(st: EditorState, slide: Slide, style: DrawingStyle, images: TalkImages, say: (name: string, url: string) => void): PageDeps {
  const page = pageDeps(st, style, []);
  // (what is in space, as fine as the slide is seen)
  const dpi = Math.min(300, Math.max(72, (SEEN_PX * 72) / Math.max(1, slide.w / pointOfStyle(st.docStyle))));
  return {
    drawing: (part) => slideDrawing(st, style)(part, dpi),
    // (looked at, not printed)
    allowed: async () => "full",
    pdfPage: async (sha256, n, size) => {
      const made = await images.once(`${sha256} ${n}`, async () => ({ bytes: (await boxPicture(sha256, n, [0, 0, size[0], size[1]], (IMAGE_PX * 72) / Math.max(...size))).png, media: "image/png" }));
      return made!.bytes;
    },
    // (a film's frame is another each time)
    picture: async (p: PictureItem) => {
      if (p.media !== "video/mp4") return images.once(p.sha256, () => page.picture(p));
      const frame = await page.picture(p);
      return frame && smaller(frame);
    },
    hold: (bytes, media) => images.name(bytes, media, say),
  };
}

/** A picture of the page as it was seen, as an address; none, where it could not be made. */
export async function seenUrl(canvas: HTMLCanvasElement | null): Promise<string | null> {
  const bytes = canvas && (await bytesOf(canvas, "image/jpeg"));
  return bytes ? `data:image/jpeg;base64,${toBase64(bytes)}` : null;
}
