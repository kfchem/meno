/**
 * What of the page is not drawn just now, as a talk is given (docs/PRESENTING.md, *Steps*): a structure or another thing a step has
 * not brought yet, or has taken away. Each of the page's drawings hears of it as it changes, and hides what it draws of them at once -
 * in the middle of a frame, as the page is drawn with one thing and then without it (./TalkPage) - with nothing of React's; the page
 * itself, and what is made of it, hears nothing.
 */
import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from "react";
import type * as THREE from "three";
import { relationAtoms, type Relation } from "../../../../lib/chem/relation";
import { useEditorStoreIfAny } from "../store";
import type { EditorState, Model } from "../store/types";
import { refPageOf } from "../utils/relations";
import { structureNames } from "./slideSteps";
import { sameAway, type Away } from "./talkMotion";

/** The things not there, asked as a drawing needs: by a thing's key (a "+": `plus:3`), or a structure's by any of its atoms. */
export type AwayNow = {
  /** Whether anything is not there; and all of it, by its keys. */
  any: boolean;
  keys: Away;
  has: (key: string) => boolean;
  atom: (id: number) => boolean;
  /** Whether what joins or is of these atoms is not there: any of their structures is not. */
  anyOf: (atoms: Iterable<number>) => boolean;
  /** Each atom's structure, by its lowest atom; and those not there. */
  named: (id: number) => number;
  structures: ReadonlySet<number>;
};

const STRUCTURE = "structure:";

export class TalkAway {
  private away: Away = [];
  private readonly hooks = new Set<(now: AwayNow) => void>();
  private read: AwayNow | null = null;
  private of: unknown = null;
  /** Each atom's structure, of the drawing it was worked out for: once, however often what is not there changes. */
  private names: { of: unknown; named: (id: number) => number } | null = null;

  constructor(private readonly state: () => Pick<EditorState, "model">) {}

  /** What is not there now. */
  get now(): AwayNow {
    const { model } = this.state();
    if (this.read && this.of === model) return this.read;
    this.of = model;
    const keys = new Set(this.away);
    const structures = new Set(this.away.filter((k) => k.startsWith(STRUCTURE)).map((k) => Number(k.slice(STRUCTURE.length))));
    if (structures.size && this.names?.of !== model) {
      const names = structureNames(model);
      this.names = { of: model, named: (id) => names.get(id) ?? id };
    }
    const named = this.names?.named ?? ((id: number) => id);
    const atom = (id: number) => structures.size > 0 && structures.has(named(id));
    return (this.read = {
      any: keys.size > 0,
      keys: this.away,
      has: (key) => keys.has(key),
      atom,
      anyOf: (atoms) => structures.size > 0 && [...atoms].some(atom),
      named,
      structures,
    });
  }

  /** These things not there from now on, and each drawing told: at once. */
  put(away: Away): void {
    if (sameAway(away, this.away)) return;
    this.away = away;
    this.read = null;
    for (const hook of [...this.hooks]) hook(this.now);
  }

  on(hook: (now: AwayNow) => void): () => void {
    this.hooks.add(hook);
    return () => void this.hooks.delete(hook);
  }
}

const aways = new WeakMap<object, TalkAway>();

/** A workspace's, by its store. */
export function talkAwayOf(store: { getState: () => EditorState }): TalkAway {
  let away = aways.get(store);
  if (!away) aways.set(store, (away = new TalkAway(() => store.getState())));
  return away;
}

/** Set round a drawing that is none of the page's own things - one of them on its way to being another (components/Becoming2D) -: nothing of it is ever away. */
export const NeverAway = createContext(false);

/** What is not there of the workspace drawn in, where there is one. */
export function useTalkAway(): TalkAway | null {
  const store = useEditorStoreIfAny();
  const never = useContext(NeverAway);
  return store && !never ? talkAwayOf(store) : null;
}

/** The molecules not there, as one word: for what is worked out from all of them together. */
export const moleculesAway = (now: AwayNow): string => now.keys.filter((k) => k.startsWith("molecule:")).join();

/**
 * `apply`, called with what is not there as it changes, and again after each time this is drawn anew while anything is not there: it
 * hides what this draws of it, and shows the rest. Never, for what is drawn with no workspace - Settings' previews -, where no talk is.
 */
export function useAway(apply: (now: AwayNow) => void): void {
  const away = useTalkAway();
  const latest = useRef(apply);
  latest.current = apply;
  useLayoutEffect(() => {
    if (away?.now.any) latest.current(away.now);
  });
  useLayoutEffect(() => away?.on((now) => latest.current(now)), [away]);
}

/** Whether an arrow between atoms, or an orbital, is not there in a talk: itself, or a structure it is drawn on. */
export const relationAway = (now: AwayNow, r: Relation, model: Model): boolean => now.any && (now.has(`relation:${r.id}`) || now.anyOf(relationAtoms(r, refPageOf(model)) ?? []));

/** For the group a drawing holds what is `away` in: not drawn while it says so of what is not there in a talk. */
export function useAwayRef(away: (now: AwayNow) => boolean): RefObject<THREE.Group | null> {
  const group = useRef<THREE.Group>(null);
  useAway((now) => {
    if (group.current) group.current.visible = !away(now);
  });
  return group;
}

/** For the group of one thing a step can name - `plus:3`, by its kind and its id -: not drawn while it is not there in a talk. */
export const useThingRef = (thing: string) => useAwayRef((now) => now.has(thing));
