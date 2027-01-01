/**
 * The presenter's view (docs/PRESENTING.md, *The presenter's view*): what the audience sees, large; what the next click brings; the
 * slide's notes; which slide and which step of it; the time, and how long the talk has gone on. Shown on the presenter's own screen
 * (src/presenter.tsx); its notes and the next picture also over the slide itself while S is held, with one screen
 * (Workspace/presenting/HeldNotes). Dark, for a room that is.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import type { PresentAct } from "../features/Workspace/presenting/slides";
import { DURATION, EASE } from "../theme/motion";
import { timeGone, withImages, type SlidePicture, type View } from "./talk";

const reduced = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A layer of a slide's picture: its drawing in a tree of its own, so that the names inside one are not another's. */
function layerOf(picture: SlidePicture, images: View["images"]): HTMLElement {
  const layer = document.createElement("div");
  Object.assign(layer.style, { position: "absolute", inset: "0" });
  if (picture.img) {
    const img = document.createElement("img");
    img.src = picture.img;
    img.alt = "";
    Object.assign(img.style, { width: "100%", height: "100%", objectFit: "contain" });
    layer.append(img);
  } else if (picture.svg) layer.attachShadow({ mode: "open" }).innerHTML = withImages(picture.svg, images);
  return layer;
}

/** A slide's picture as large as its place lets it be, going over to the next as it changes. */
export function SlideImage({ picture, images, aspect, label, children }: { picture: SlidePicture | undefined; images: View["images"]; aspect: number; label: string; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef<SlidePicture | null>(null);
  // (one not made yet: the last stays until it is)
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !picture || shown.current === picture) return;
    const under = [...el.children];
    const layer = layerOf(picture, images);
    el.append(layer);
    const first = shown.current === null;
    shown.current = picture;
    const go = () => under.forEach((x) => x.remove());
    if (first || reduced() || typeof layer.animate !== "function") return go();
    layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DURATION.base * 1000, easing: `cubic-bezier(${EASE.join(",")})` }).onfinish = go;
  }, [picture, images]);
  return (
    <div className="h-full w-full overflow-hidden [container-type:size]">
      <div role="img" aria-label={label} className="relative overflow-hidden bg-white" style={{ aspectRatio: String(aspect), width: `min(100cqw, calc(100cqh * ${aspect}))` }}>
        <div ref={box} className="absolute inset-0" />
        {children}
      </div>
    </div>
  );
}

const lacksSaid = (p: SlidePicture | undefined): string | null =>
  !p ? null : !p.svg && !p.img ? "This slide could not be drawn here." : p.lacks.length ? `Not drawn here: ${p.lacks.join(", ")}.` : null;

/** What the next click brings. */
export function NextSlide({ view }: { view: View }) {
  const { now, pictures, images } = view;
  const picture = now?.next ? pictures[now.next] : undefined;
  const said = lacksSaid(picture);
  return (
    <section aria-label="Next" className="flex min-h-0 flex-col gap-1">
      <h2 className="text-sm text-white/60">{now && now.next === null ? "Next: the end of the talk" : "Next"}</h2>
      <div className={clsx("min-h-0 flex-1 transition-opacity duration-150 ease-meno", now?.next === null && "opacity-0")}>
        <SlideImage picture={picture} images={images} aspect={now?.aspect[1] ?? 16 / 9} label="What the next click brings" />
      </div>
      {said && <p className="text-xs text-white/60">{said}</p>}
    </section>
  );
}

/** The slide's notes, from their first line as each slide comes. */
export function Notes({ view }: { view: View }) {
  const { now } = view;
  const field = useRef<HTMLDivElement>(null);
  const at = now?.slide[0];
  useEffect(() => {
    if (field.current) field.current.scrollTop = 0;
  }, [at]);
  return (
    <section aria-label="Notes" className="flex min-h-0 flex-1 flex-col gap-1">
      <h2 className="text-sm text-white/60">{now && !now.notes ? "No notes on this slide" : "Notes"}</h2>
      <div ref={field} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words text-xl leading-relaxed text-white outline-none select-text">
        {now?.notes}
      </div>
    </section>
  );
}

const clockSaid = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** The time, and how long the talk has gone on: from its beginning, or from where it was last started again. */
function Times({ began }: { began: number }) {
  const [now, setNow] = useState(Date.now);
  const [from, setFrom] = useState(began);
  useEffect(() => setFrom(began), [began]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="flex items-baseline gap-5 tabular-nums">
      <button
        type="button"
        title="Start the time again"
        aria-label="Start the time again"
        onClick={() => {
          setFrom(Date.now());
          setNow(Date.now());
        }}
        className="rounded-md px-2 py-0.5 text-2xl font-medium text-white hover:bg-white/15"
      >
        <span role="timer" aria-label="Time gone">{timeGone(now - from)}</span>
      </button>
      <span aria-label="The time" className="text-2xl text-white/60">{clockSaid(now)}</span>
    </div>
  );
}

/** Two screens, each going to the other's place. */
function SwapIcon() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7h13M13 4l3 3-3 3M17 13H4M7 10l-3 3 3 3" />
    </svg>
  );
}

function Go({ children, onClick, wide }: { children: ReactNode; onClick: () => void; wide?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={clsx("h-9 rounded-md bg-white/10 px-4 text-sm text-white hover:bg-white/20", wide && "min-w-28")}>
      {children}
    </button>
  );
}

/** The view, on a screen of the presenter's own; `ask`: what a button asks of the talk. */
export function PresenterView({ view, ask }: { view: View; ask: (act: NonNullable<PresentAct>) => void }) {
  const { now, pictures, images } = view;
  const [n, of] = now?.slide ?? [0, 0];
  const [k, steps] = now?.step ?? [0, 0];
  const picture = now ? pictures[now.now] : undefined;
  const said = lacksSaid(picture);
  if (!now) return <div className="h-full bg-gh-black" />;
  return (
    // (the middle of the top edge left empty: a screen's camera may be there)
    <main className="grid h-full select-none grid-rows-[auto_minmax(0,1fr)_auto] gap-3 bg-gh-black p-4 text-white meno-fade-in">
      <header className="flex items-baseline justify-between">
        <p aria-live="polite" className="flex items-baseline gap-4 text-2xl tabular-nums">
          <span>{`Slide ${n} of ${of}`}</span>
          {steps > 0 && <span className="text-white/60">{`Step ${k} of ${steps}`}</span>}
        </p>
        <Times began={now.began} />
      </header>
      <div className="grid min-h-0 grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] gap-4">
        <section aria-label="Now" className="flex min-h-0 flex-col gap-1">
          <h2 className="text-sm text-white/60">Now</h2>
          {/* (a click on it goes on, as one on the slide itself) */}
          <div onClick={() => ask({ go: "next" })} className="min-h-0 flex-1">
            <SlideImage picture={picture} images={images} aspect={now.aspect[0]} label="What is seen now">
              <div
                aria-hidden={!now.screen}
                className={clsx("absolute inset-0 grid place-items-center transition-opacity duration-300 ease-meno", now.screen ? "opacity-90" : "opacity-0", now.screen === "white" ? "bg-white text-gh-black" : "bg-black text-white")}
              >
                {now.screen && <span className="text-xl">{now.screen === "white" ? "The screen is white" : "The screen is black"}</span>}
              </div>
            </SlideImage>
          </div>
          {said && <p className="text-xs text-white/60">{said}</p>}
        </section>
        <div className="flex min-h-0 flex-col gap-4">
          <div className="h-[38%] min-h-0 [&>section]:h-full">
            <NextSlide view={view} />
          </div>
          <Notes view={view} />
        </div>
      </div>
      <footer className="flex items-center gap-2">
        <Go wide onClick={() => ask({ go: "previous" })}>Back</Go>
        <Go wide onClick={() => ask({ go: "next" })}>Next</Go>
        <span className="flex-1" />
        <button type="button" title="Swap the screens (X)" aria-label="Swap the screens" onClick={() => ask({ swap: true })} className="grid h-9 w-9 place-items-center rounded-md text-white/80 hover:bg-white/15 hover:text-white">
          <SwapIcon />
        </button>
        <Go onClick={() => ask({ end: true })}>End the talk</Go>
      </footer>
    </main>
  );
}
