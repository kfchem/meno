/**
 * The ways of a talk's pairs, each worked out once for the page as it is (./TalkMorphs): the page changed, all are worked out anew - but
 * one on its way is drawn on as it set out, for what it is drawn by to be there till it is done (docs/PRESENTING.md, *One thing becoming
 * another*). Where one of its own two changed, it is told as such: the talk then goes over into the page as it is now (./talkFades
 * `changed`). Pure: it reads a page, and changes nothing.
 */
import { shallow } from "zustand/shallow";
import type { EditorState, Thing } from "../store/types";
import { partOfStructure, type Morph } from "./morphs";
import { placeOf } from "./placing";
import { ON_PAGE } from "./stepThings";

type Way<W> = { m: Morph; made: W | null; of: readonly unknown[] };

const alike = (a: unknown, b: unknown): boolean => a === b || (typeof a === "object" && typeof b === "object" && !!a && !!b && shallow(a, b));

/** What a pair's two are on the page - each of several that become one together too -: a structure's atoms and bonds; anything else, as it lies there. */
export function twoAsTheyAre(st: EditorState, { from, others, into }: Pick<Morph, "from" | "others" | "into">): readonly unknown[] {
  const own = (t: Thing): readonly unknown[] => {
    if (!("structure" in t)) {
      const all: readonly { id: number }[] = t.thing === "relation" ? st.relations : ON_PAGE[t.thing](st);
      return [all.find((x) => x.id === t.id), placeOf(st, t)];
    }
    const part = partOfStructure(st.model, t.structure);
    return part ? [...part.atoms, ...part.bonds] : [];
  };
  return [...[from, ...(others ?? [])].flatMap(own), null, ...own(into)];
}
export class TalkWays<W> {
  private of: readonly unknown[] = [];
  private by = new Map<string, Way<W>>();
  private onWay = new Map<string, Way<W>>();

  /** The page and its style by now (`of`, what the ways are made from): another, and every way is to be worked out anew, but those on their way (`isOn`). */
  page(of: readonly unknown[], isOn: (m: Morph) => boolean): void {
    for (const [key, w] of this.onWay) if (!isOn(w.m)) this.onWay.delete(key);
    if (shallow(this.of, of)) return;
    this.of = of;
    for (const [key, w] of this.by) if (w.made && isOn(w.m)) this.onWay.set(key, w);
    this.by = new Map();
  }
  has(m: Morph): boolean {
    return this.by.has(m.key);
  }
  put(st: EditorState, m: Morph, made: W | null): void {
    this.by.set(m.key, { m, made, of: twoAsTheyAre(st, m) });
  }
  /** How a pair is drawn on its way: as it set out, while it is; none, where it is not ready, or fades. */
  made(m: Morph): W | null {
    return (this.onWay.get(m.key) ?? this.by.get(m.key))?.made ?? null;
  }
  /** Those on their way whose two the page has otherwise by now than as they set out. */
  changed(st: EditorState): Morph[] {
    return [...this.onWay.values()].filter((w) => !alikeAll(w.of, twoAsTheyAre(st, w.m))).map((w) => w.m);
  }
}
const alikeAll = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((x, i) => alike(x, b[i]));
