/**
 * Talks clicked through at random - on, back, to a slide by its number, ended in the middle, at any moment of what is under way -: the
 * shares of the pictures a page is a mix of add up to one, nothing is there or gone from one frame to the next, and the page rests with
 * what the talk's place says is there (docs/PRESENTING.md, *Steps*, *One thing becoming another*; ./talkFades, ./talkMotion).
 */
import { expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, Slide, SlideStep, Thing } from "../store/types";
import { thingsAway } from "./talk";
import { talkFadesOf } from "./talkFades";
import type { Kept, Mix, Way } from "./talkMotion";
import "../../../../testing/slidesThere";

vi.mock("../components/pictureTextures", () => ({ playFilm: () => {}, restartFilm: () => {}, filmPlaying: () => null }));

const FRAME_MS = 4;
const KINDS = ["structure", "caption", "shape", "picture", "plus"] as const;
const keyOf = (t: Thing) => ("structure" in t ? `structure:${t.structure}` : `${t.thing}:${t.id}`);

/** The same numbers each time. */
function dice(seed: number) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return { rnd, pick: <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)] };
}

/** Three slides of six things each, up to three steps on each - a morph of one into another, or one that comes or goes -, come to by a move or a fade. */
function page({ rnd, pick }: ReturnType<typeof dice>) {
  const atoms: object[] = [], captions: object[] = [], shapes: object[] = [], pictures: object[] = [], pluses: object[] = [];
  const on = [0, 1, 2].map((s) =>
    Array.from({ length: 6 }, (_, i): Thing => {
      const id = 1 + s * 6 + i;
      const x = s * 50 - 12 + i * 4;
      const kind = pick(KINDS);
      if (kind === "structure") {
        atoms.push({ id, el: "N", x, y: 0, r: 0.3 });
        return { structure: id };
      }
      if (kind === "caption") captions.push({ id, text: `w${id}`, x, y: 0 });
      if (kind === "shape") shapes.push({ id, kind: "rect", x0: x - 1, y0: -1, x1: x + 1, y1: 1 });
      if (kind === "picture") pictures.push({ id, x, y: 0, w: 2, h: 2, sha256: "a", media: "image/png" });
      if (kind === "plus") pluses.push({ id, x, y: 0 });
      return { thing: kind, id };
    }),
  );
  let stepId = 1;
  const slides = on.map((things, s) => {
    const free = [...things].sort(() => rnd() - 0.5);
    const steps: SlideStep[] = [];
    const n = Math.floor(rnd() * 4);
    for (let i = 0; i < n && free.length > 1; i++) {
      const base = { id: stepId++, start: i ? pick(["click", "with", "after"] as const) : ("click" as const), seconds: pick([0.3, 0.5, 1]) };
      const things = [free.pop()!];
      steps.push(rnd() < 0.6 ? { ...base, motion: "morph", things, into: free.pop()! } : { ...base, motion: pick(["in", "out"] as const), things });
    }
    return { id: s + 1, x: s * 50, y: 0, w: 32, h: 18, ...(steps.length ? { steps } : {}), ...(s && rnd() < 0.5 ? { change: { fade: pick([0.4, 1]) } } : {}) } as Slide;
  });
  return { has: { model: { atoms, bonds: [] }, captions, shapes, pictures, pluses, slides, nextId: 100, nextSlideId: 4 }, keys: on.flat().map(keyOf) };
}

/** Talks from these seeds clicked through, a click in as many frames as `often` says: what jumped, and what was wrong. */
function clickedThrough(seed: number, frames: number, often: number) {
  const by = dice(seed);
  const { rnd, pick } = by;
  let [clicks, turned, wrong, uneven] = [0, 0, 0, 0];
  const jumps: string[] = [];
  for (let k = 0; k < 80; k++) {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const { has, keys } = page(by);
    doc.edit("page", (d) => ({ ...d, ...has }) as never);
    const fades = talkFadesOf(store);
    // (as ./talkTurns `ready` says: one drawing between two of a kind, else each of the two itself)
    const ready = (a: string, b: string): Way => (a.split(":")[0] !== b.split(":")[0] || a.startsWith("p") ? "mixed" : a.startsWith("s") && rnd() < 0.3 ? "both" : "drawn");
    fades.turner = { ready, setOut: () => {}, view: () => ({ x: 0, y: 0, zoom: 1, black: null }) };
    const kept = new Map<Kept, Map<string, number>>();
    /** How much of each thing is there: one drawn between two counts for each of them, as near as it is to it. */
    const there = (mix: Mix) => {
      const all = new Map(keys.map((key) => [key, 0]));
      for (const part of mix) {
        for (const key of keys) {
          const t = part.kept ? undefined : part.turned?.find((x) => x.way !== "mixed" && (x.a === key || x.b === key));
          const own = part.kept ? kept.get(part.kept)!.get(key)! : part.away.includes(key) ? 0 : 1;
          all.set(key, all.get(key)! + part.share * (t ? (t.a === key ? 1 - t.at : t.at) : own));
        }
      }
      return all;
    };
    let now = 1000;
    fades.keeper = (as) => void kept.set(as, there(fades.seen(now)));
    store.getState().present(0);
    let was: Map<string, number> | null = null;
    let last = "begun";
    for (let f = 0; f < frames; f++) {
      const mix = fades.seen((now += FRAME_MS));
      if (mix.some((p) => p.turned?.length)) turned++;
      if (Math.abs(mix.reduce((s, p) => s + p.share, 0) - 1) > 1e-6) uneven++;
      const is = there(mix);
      // (the shortest way there is, 0.1 s: a frame of it is a tenth at the most)
      if (was) for (const key of keys) if (Math.abs(is.get(key)! - was.get(key)!) > 0.13) jumps.push(`talk ${k}, frame ${f}, ${key}: ${was.get(key)!.toFixed(2)} to ${is.get(key)!.toFixed(2)}, ${last}`);
      was = is;
      const s: EditorState = store.getState();
      if (!s.presenting) break;
      if (!fades.moving && JSON.stringify([...mix[0].away].sort()) !== JSON.stringify(thingsAway(s, s.presenting))) wrong++;
      if (rnd() >= often) continue;
      clicks++;
      const r = rnd();
      last = r < 0.62 ? "on" : r < 0.88 ? "back" : r < 0.97 ? "to a slide" : "ended";
      if (r < 0.62) fades.goOn(now);
      else if (r < 0.88) s.presentBack();
      else if (r < 0.97) s.presentAt(Math.floor(rnd() * 3));
      else s.endPresenting();
      const p = store.getState().presenting;
      if (p && p.at !== s.presenting.at && rnd() < 0.8) fades.flies(pick([300, 900]));
    }
  }
  return { jumps, wrong, uneven, clicks, turned };
}

it("random talks: nothing is there or gone at once, and each rests as it should", () => {
  const { jumps, wrong, uneven, clicks, turned } = clickedThrough(11, 900, 0.012);
  expect({ jumps: jumps.slice(0, 5), wrong, uneven }).toEqual({ jumps: [], wrong: 0, uneven: 0 });
  // (and there was something to see)
  expect([clicks > 500, turned > 5000]).toEqual([true, true]);
}, 60_000);

// (each of these had something there or gone at once while a pair's share was counted over pictures it is not in, or while one half on its way was taken for one on it)
it.each([1002, 1005, 1011, 1013, 1015, 1019])("nor do they as they are clicked through in haste: %i", (seed) => {
  const { jumps, wrong, uneven, clicks, turned } = clickedThrough(seed, 500, 0.04);
  expect({ jumps: jumps.slice(0, 5), wrong, uneven }).toEqual({ jumps: [], wrong: 0, uneven: 0 });
  expect([clicks > 1000, turned > 5000]).toEqual([true, true]);
}, 60_000);
