/**
 * What the window a talk is given in and the presenter's view say to each other (docs/PRESENTING.md, *The presenter's view*). The first
 * holds the talk: it tells where the talk is and sends pictures of its slides; the second shows them, and sends back what its keys and
 * buttons ask for - done once each, by the first alone.
 */
import type { PresentAct } from "../features/Workspace/presenting/slides";

/** Where the talk is, as its presenter reads it. */
export type TalkNow = {
  /** The slide shown and how many there are; and how many of its clicks are done, of how many. */
  slide: [number, number];
  step: [number, number];
  notes: string;
  /** What is seen now, and what the next click brings, by the pictures' keys - null at the talk's end -; and the proportions of each, width over height. */
  now: string;
  next: string | null;
  aspect: [number, number];
  /** The screen made black or white. */
  screen: "black" | "white" | null;
  /** When the talk began, in ms since 1970. */
  began: number;
};

/** A picture of a slide: a drawing, its images by the names they were sent under (`HELD`), or an image of the page itself - or none, where it could not be made -; and what lies on the slide that it does not show. */
export type SlidePicture = { svg?: string; img?: string; lacks: string[] };

/** What the presenter's view is told; `talk` names the talk. */
export type Told =
  | { is: "now"; talk: string; now: TalkNow }
  | { is: "image"; talk: string; name: string; url: string }
  | { is: "picture"; talk: string; key: string; picture: SlidePicture };

/** What it says: that it is there, and has been told nothing yet; or what it is asked for, each numbered higher than the last. */
export type Asked = { is: "here" } | { is: "act"; talk: string; n: number; act: NonNullable<PresentAct> };

/** What the presenter's view shows: of one talk. */
export type View = { talk: string | null; now: TalkNow | null; pictures: Readonly<Record<string, SlidePicture>>; images: Readonly<Record<string, string>> };

export const NOTHING_TOLD: View = { talk: null, now: null, pictures: {}, images: {} };

/** The view, told one more thing: another talk's begins it anew. */
export function told(view: View, t: Told): View {
  const v = view.talk === t.talk ? view : { ...NOTHING_TOLD, talk: t.talk };
  if (t.is === "now") return { ...v, now: t.now };
  if (t.is === "image") return { ...v, images: { ...v.images, [t.name]: t.url } };
  return { ...v, pictures: { ...v.pictures, [t.key]: t.picture } };
}

/** What an image is called in the drawings it is in, sent once however many they are. */
export const HELD = "held:";

/** A drawing with the images it names put in it. */
export const withImages = (svg: string, images: View["images"]): string => svg.replace(/href="(held:\d+)"/g, (was, name: string) => (images[name] ? `href="${images[name]}"` : was));

/** The acts of one talk as they come from the presenter's view, each once: `null` for one of another talk, or that was heard. */
export function actsHeard(talk: string): (a: Asked) => NonNullable<PresentAct> | null {
  let last = 0;
  return (a) => {
    if (a.is !== "act" || a.talk !== talk || a.n <= last) return null;
    last = a.n;
    return a.act;
  };
}

/** A length of time as a clock has it: 4:05, 1:02:09. */
export function timeGone(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
