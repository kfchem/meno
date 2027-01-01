/** The page changed in the middle of a talk's morph (docs/PRESENTING.md, *One thing becoming another*): what is on its way is there all the while, and goes over into the page as it is now. */
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, Thing } from "../store/types";

vi.mock("../components/pictureTextures", () => ({ playFilm: () => {}, restartFilm: () => {}, filmPlaying: () => null }));
import { morphsNear, type Morph } from "./morphs";
import { talkFadesOf } from "./talkFades";
import { Turn, TalkTurns } from "./talkTurns";
import { TalkWays } from "./talkWays";
import "../../../../testing/slidesThere";

/** The second, by its key. */
const B = "structure:3";

/** A slide on which ethane becomes methanol by a click, in a second, and what ./TalkMorphs does of it: `at` a moment, how strongly the one between the two is seen, how far it is, and how strongly the second itself is there, and where. `more`: what becomes it together with the ethane. */
function talk(...more: Thing[]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const atom = (id: number, el: string, x: number) => ({ id, el, x, y: 0, r: 0.3 });
  const steps = [{ id: 1, motion: "morph" as const, things: [{ structure: 1 } as Thing, ...more], into: { structure: 3 } as Thing, start: "click" as const, seconds: 1 }];
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: [atom(1, "C", 0), atom(2, "C", 1), atom(3, "C", 6), atom(4, "O", 7), atom(5, "N", -5)], bonds: [{ id: 1, a: 1, b: 2, order: 1 as const }, { id: 2, a: 3, b: 4, order: 1 as const }] },
    slides: [{ id: 1, x: 0, y: 0, w: 32, h: 18, steps }] as never,
    nextSlideId: 2,
  }));
  const [fades, turns, ways] = [talkFadesOf(store), new TalkTurns(), new TalkWays<{ into: number }>()];
  const away = { hasJoined: () => false, put: () => {}, rest: () => {} } as never;
  const camera = new THREE.OrthographicCamera();
  fades.turner = { ready: (a, b) => turns.ready(a, b, away), setOut: (its, round) => turns.setOut(its, camera, round), view: () => ({ x: 0, y: 0, zoom: 1, black: null }) };
  const st = (): EditorState => store.getState();
  // (as the component is drawn, and what it does after)
  let drawn: { m: Morph; made: { into: number }; turn: Turn; off: () => void }[] = [];
  const draw = (now: number) => {
    ways.page([st().model, st().pluses], (m) => turns.isOn(m.a, m.b));
    const all = st().presenting ? [...morphsNear(st(), st().presenting!), ...drawn.map((d) => d.m).filter((m) => turns.isOn(m.a, m.b))] : [];
    const wanted = all.filter((m, i) => ways.made(m) && all.findIndex((x) => x.key === m.key) === i);
    drawn = drawn.filter((d) => wanted.some((m) => m.key === d.m.key && ways.made(m) === d.made) || void d.off());
    for (const m of wanted) {
      if (drawn.some((d) => d.m.key === m.key)) continue;
      const turn = new Turn(m.a, m.b, "one", () => null, null);
      turn.isReady = true;
      turn.drawn = new THREE.Group();
      drawn.push({ m, made: ways.made(m)!, turn, off: turns.add(turn) });
    }
    fades.changed(ways.changed(st()), now);
    if (!fades.moving) for (const m of st().presenting ? morphsNear(st(), st().presenting!) : []) if (!ways.has(m)) ways.put(st(), m, { into: st().model.atoms.find((a) => a.id === 4)!.x });
  };
  const at = (now: number) => {
    draw(now);
    const mix = fades.seen(now);
    turns.show(fades.turned(now), fades.round(now));
    const r = (x: number) => Math.round(x * 100) / 100;
    const between = mix.reduce((s, part) => {
      turns.put(part, camera, away);
      return s + (drawn.some((d) => d.turn.drawn!.visible) ? part.share : 0);
    }, 0);
    return { between: r(between), at: r(fades.turned(now)[0]?.at ?? -1), it: r(mix.reduce((s, x) => s + (x.away.includes(B) ? 0 : x.share), 0)), into: drawn[0]?.made.into };
  };
  const edit = (f: (m: EditorState["model"]) => EditorState["model"]) => doc.edit("page", (d) => ({ ...d, model: f(d.model) }));
  // (the talk begun and at rest, its pair ready, then the click)
  st().present(0);
  for (const t of [0, 400, 401, 402]) at(t);
  st().presentOn();
  return { at, edit, moved: (id: number, x: number) => edit((m) => ({ ...m, atoms: m.atoms.map((a) => (a.id === id ? { ...a, x } : a)) })) };
}

describe("a page changed while one thing becomes another in a talk", () => {
  it("something else of it changed: the one on its way goes on to its end, as it set out", () => {
    const e = talk();
    expect([e.at(1000), e.at(1500)]).toEqual([{ between: 1, at: 0, it: 0, into: 7 }, { between: 1, at: 0.5, it: 0, into: 7 }]);
    e.moved(5, -8);
    expect([e.at(1500), e.at(1750), e.at(1990)]).toEqual([0.5, 0.75, 0.99].map((at) => ({ between: 1, at, it: 0, into: 7 })));
    expect(e.at(2001)).toMatchObject({ between: 0, it: 1 });
  });

  it("changed as the click comes, before anything of it is seen: it sets out all the same", () => {
    const e = talk();
    e.moved(5, -8);
    expect([e.at(1000), e.at(1500)]).toEqual([0, 0.5].map((at) => ({ between: 1, at, it: 0, into: 7 })));
  });

  it("what it becomes changed: it goes on, fading, as the page as it is now comes in where it is, in a quarter of a second - never nothing", () => {
    const e = talk();
    e.at(1000);
    e.at(1500);
    e.moved(4, 7.5);
    const seen = [1500, 1550, 1625, 1700, 1750].map(e.at);
    expect(seen[0]).toEqual({ between: 1, at: 0.5, it: 0, into: 7 });
    for (const [k, x] of seen.entries()) {
      expect(x.between + x.it).toBeCloseTo(1, 1);
      if (k) expect(x.it).toBeGreaterThan(seen[k - 1].it);
    }
    expect(seen[2]).toMatchObject({ between: 0.5, it: 0.5, into: 7 });
    expect(seen[4]).toMatchObject({ between: 0, it: 1 });
  });

  it("another of those that become it together changed: the same", () => {
    const e = talk({ structure: 5 });
    e.at(1000);
    expect(e.at(1500)).toEqual({ between: 1, at: 0.5, it: 0, into: 7 });
    e.moved(5, -8);
    expect([1500, 1625, 1750].map(e.at)).toMatchObject([{ between: 1, it: 0 }, { between: 0.5, it: 0.5 }, { between: 0, it: 1 }]);
  });

  it("changed again and again on its way: it still ends as the first change has it, and the next time it goes by what is there now", () => {
    const e = talk();
    e.at(1000);
    e.at(1500);
    for (const k of [1, 2, 3, 4]) {
      e.moved(4, 7 + k / 10);
      e.at(1500 + k * 50);
    }
    // (a quarter of a second from the first change, seen at 1550)
    expect(e.at(1801)).toMatchObject({ between: 0, it: 1 });
    e.at(1810);
    expect(e.at(1811).into).toBe(7.4);
  });
});
