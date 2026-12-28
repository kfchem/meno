/**
 * What of the page is not drawn just now, as a talk is given (docs/PRESENTING.md, *Steps*): a structure or another thing a step has
 * not brought yet, or has taken away. Each of the page's drawings hears of it as it changes, and hides what it draws of them at once -
 * in the middle of a frame, as the page is drawn with one thing and then without it (./TalkPage) - with nothing of React's; the page
 * itself, and what is made of it, hears nothing. One on its way to being another is drawn where it is on that way, by the same word:
 * moved, sized and turned whole (`placed`), by the drawing it has on the page.
 */
import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { relationAtoms, type Relation } from "../../../../lib/chem/relation";
import { useEditorStoreIfAny } from "../store";
import type { EditorState, Model } from "../store/types";
import { refPageOf } from "../utils/relations";
import { thingGroupsOf } from "../utils/thingWays";
import { structureNames } from "./slideSteps";
import type { OnItsWay } from "./moleculesBetween";
import { sameAway, type Away } from "./talkMotion";

/** The things not there, asked as a drawing needs: by a thing's key (a "+": `plus:3`), or a structure's by any of its atoms. */
export type AwayNow = {
  /** Whether anything is not there; and all of it, by its keys. */
  any: boolean;
  keys: Away;
  has: (key: string) => boolean;
  atom: (id: number) => boolean;
  /** Whether what joins or is of these atoms is not there: any of their structures is not - but one drawn on its way to being another, whose such things are there still. */
  anyOf: (atoms: Iterable<number>) => boolean;
  /** Where a thing on its way is drawn, by its key: how it is moved from its place on the page. None, there. */
  placed: Placed;
  /** Where what joins or is of these atoms is drawn: with their structure, where that is on its way and they are all its own. */
  placedOf: (atoms: Iterable<number>) => THREE.Matrix4 | undefined;
  /** Each atom's structure, by its lowest atom; and those not there. */
  named: (id: number) => number;
  structures: ReadonlySet<number>;
  /** What the page is drawn by just now, where that is not its own view: the slide left, as it was seen. */
  by: THREE.OrthographicCamera | null;
  /** Whether it is not about to be drawn so, only left so between one drawing of it and the next. */
  resting: boolean;
};

const STRUCTURE = "structure:";

/** What is drawn elsewhere than it lies, by its key, and how it is moved there: a map of the page's own points. */
export type Placed = ReadonlyMap<string, THREE.Matrix4>;
const NOWHERE_ELSE: Placed = new Map();
const NONE: ReadonlySet<string> = new Set();

export class TalkAway {
  private away: Away = [];
  private placed: Placed = NOWHERE_ELSE;
  /** The structures not there themselves whose own - a mark, a ring's circle - are. */
  private stand: ReadonlySet<string> = NONE;
  private by: THREE.OrthographicCamera | null = null;
  private resting = false;
  /** How a molecule goes to where it is on its way to being another, by its key, asked as it is drawn (./TalkMorphs, components/Molecule3DView); none, while nothing is on its way. */
  onTheirWay: ((key: string) => OnItsWay | null) | null = null;
  private readonly hooks = new Set<(now: AwayNow) => void>();
  private readonly joined = new Set<() => Iterable<number>>();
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
    const goes = [...this.placed.keys()].some((k) => k.startsWith(STRUCTURE));
    if ((structures.size || goes) && this.names?.of !== model) this.name(model);
    const named = this.names?.named ?? ((id: number) => id);
    const atom = (id: number) => structures.size > 0 && structures.has(named(id));
    const bare = new Set([...structures].filter((x) => !this.stand.has(STRUCTURE + x)));
    return (this.read = {
      any: keys.size > 0 || this.placed.size > 0,
      keys: this.away,
      has: (key) => keys.has(key),
      atom,
      anyOf: (atoms) => bare.size > 0 && [...atoms].some((id) => bare.has(named(id))),
      placed: this.placed,
      placedOf: (atoms) => {
        if (!this.placed.size) return undefined;
        const of = new Set([...atoms].map(named));
        return of.size === 1 ? this.placed.get(STRUCTURE + [...of][0]) : undefined;
      },
      named,
      structures,
      by: this.by,
      resting: this.resting,
    });
  }

  /** These things not there from now on, these `placed` elsewhere, and what is of those that `stand` there still, as the page is drawn `by` a view that is not its own; and each drawing told: at once. */
  put(away: Away, placed: Placed = NOWHERE_ELSE, stand: ReadonlySet<string> = NONE, by: THREE.OrthographicCamera | null = null): void {
    if (!placed.size && !this.placed.size && !stand.size && !this.stand.size && !by && !this.by && !this.resting && sameAway(away, this.away)) return;
    this.tell(away, placed, stand, by, false);
  }

  /** Everything there where it lies again, until the page is drawn next. */
  rest(): void {
    if (this.placed.size || this.stand.size || this.by) this.tell(this.away, NOWHERE_ELSE, NONE, null, true);
  }

  private tell(away: Away, placed: Placed, stand: ReadonlySet<string>, by: THREE.OrthographicCamera | null, resting: boolean): void {
    this.away = away;
    this.placed = placed;
    this.stand = stand;
    this.by = by;
    this.resting = resting;
    this.read = null;
    for (const hook of [...this.hooks]) hook(this.now);
  }

  /** One more thing of the page joined to the structures of some atoms - a mark by them, their ring's circle -, asked for its atoms; and let go of again. */
  join(atoms: () => Iterable<number>): () => void {
    this.joined.add(atoms);
    return () => void this.joined.delete(atoms);
  }

  /** Whether anything on the page is joined to one of these structures, by their keys. */
  hasJoined(keys: readonly string[]): boolean {
    if (!this.joined.size) return false;
    const { model } = this.state();
    if (this.names?.of !== model) this.name(model);
    return [...this.joined].some((atoms) => [...atoms()].some((id) => keys.includes(STRUCTURE + this.names!.named(id))));
  }

  private name(model: EditorState["model"]): void {
    const names = structureNames(model);
    this.names = { of: model, named: (id) => names.get(id) ?? id };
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

const MOLECULE = "molecule:";
/** The molecules not there, where those on their way are, and what they are drawn by where that is not the page's own view, as one word: for what is worked out from all of them together. */
export const moleculesAway = (now: AwayNow): string =>
  [
    ...now.keys.filter((k) => k.startsWith(MOLECULE)),
    ...[...now.placed].flatMap(([k, at]) => (k.startsWith(MOLECULE) ? [`${k}@${at.elements.join(" ")}`] : [])),
    ...(now.by ? [`by ${now.by.position.x} ${now.by.position.y} ${now.by.zoom}`] : []),
  ].join();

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

/** For a group a drawing holds something in: not drawn while `away` says so of what is not there in a talk, and drawn where `at` has it while it is on its way to being another. */
function useAwayRef(away: (now: AwayNow) => boolean, at: (now: AwayNow) => THREE.Matrix4 | undefined): RefObject<THREE.Group | null> {
  const group = useRef<THREE.Group>(null);
  useAway((now) => {
    if (!group.current) return;
    group.current.visible = !away(now);
    putPlaced(group.current, now.placed.size ? at(now) : undefined);
  });
  return group;
}

/** For the group of what is joined to the structures of `atoms`, a mark by them or their ring's circle: not there while one of them is not, and going with the one it is of. */
export function useJoinedRef(atoms: () => Iterable<number>): RefObject<THREE.Group | null> {
  const away = useTalkAway();
  const latest = useRef(atoms);
  latest.current = atoms;
  useLayoutEffect(() => away?.join(() => latest.current()), [away]);
  return useAwayRef(
    (now) => now.structures.size > 0 && now.anyOf(atoms()),
    (now) => now.placedOf(atoms()),
  );
}

const atomsOn = (r: Relation, model: Model): Iterable<number> => relationAtoms(r, refPageOf(model)) ?? [];

/**
 * Whether an arrow between atoms, or an orbital, is not where it lies in a talk: itself not there, or a structure it is drawn on - or
 * one drawn between that and another, with which its own go (components/RelationsOnWay). On its way itself, it is there whatever its
 * structures do; and one whose structure is moved whole goes with that.
 */
export function relationAway(now: AwayNow, r: Relation, model: Model): boolean {
  const key = `relation:${r.id}`;
  if (!now.any || now.placed.has(key)) return false;
  if (now.has(key)) return true;
  const gone = (id: number) => now.structures.has(now.named(id)) && !now.placed.has(STRUCTURE + now.named(id));
  return now.structures.size > 0 && [...atomsOn(r, model)].some(gone);
}

/** For the group of an arrow between atoms, or of an orbital, on the page: not there while it is `relationAway`, and drawn where it is while it, or the structure it is on, is on its way to being another. Of none (`r` null), always there. */
export function useRelationRef(r: Relation | null, model: Model): RefObject<THREE.Group | null> {
  return useAwayRef(
    (now) => !!r && relationAway(now, r, model),
    (now) => (r ? (now.placed.get(`relation:${r.id}`) ?? now.placedOf(atomsOn(r, model))) : undefined),
  );
}

/** A thing's own group put where the thing is drawn (`now.placed`) - moved from where it lies -, or back there. */
export function putPlaced(group: THREE.Object3D, at: THREE.Matrix4 | undefined): void {
  if (!at && group.matrixAutoUpdate) return;
  group.matrixAutoUpdate = !at;
  group.updateMatrix();
  if (at) group.matrix.premultiply(at);
  group.matrixWorldNeedsUpdate = true;
}

/** For the group of one thing a step can name - `plus:3`, by its kind and its id -: not drawn while it is not there in a talk, and drawn where it is while it is on its way to being another, or to where it was put. */
export function useThingRef(thing: string): RefObject<THREE.Group | null> {
  const store = useEditorStoreIfAny();
  const never = useContext(NeverAway);
  const groups = store && !never ? thingGroupsOf(store) : null;
  const group = useAwayRef((now) => now.has(thing), (now) => now.placed.get(thing));
  // (and, moved by an undo or an edit with no hand on it, on its way to where it lies: components/ThingWays2D. In a talk the talk has it)
  const put = useRef(() => {});
  put.current = () => {
    if (!group.current || (store && talkAwayOf(store).now.placed.size)) return;
    const off = groups?.of(thing);
    putPlaced(group.current, off && new THREE.Matrix4().makeTranslation(off.x, off.y, 0));
  };
  useLayoutEffect(() => {
    if (groups?.of(thing)) put.current();
  });
  useLayoutEffect(() => groups?.on(thing, () => put.current()), [groups, thing]);
  return group;
}
