/**
 * A group joined to the end atom of a chain goes on in the chain's zigzag, at its right end as at its left, whichever way the bond to it leaves:
 * the group's own chain - an OMe's methyl, a CO2Me's O with its methyl, not its =O - on the other side of the new bond from the chain it is on.
 * The group is laid out on from its bond one way round; where its chain would turn back instead, it is turned over about that bond.
 */
import type { AbbreviationStructure } from "../../../../lib/chem/molecule";
import type { Model } from "../store/types";
import * as ownMath from "../../../../lib/ownMath";

type P = { x: number; y: number };

/** Where the chain before the end atom `end` comes from, as seen from it: its one neighbour but `joined`. Null where it has none, or is no end. */
export function chainBefore(model: Model, end: P & { id: number }, joined: number): P | null {
  const beside = model.bonds.flatMap((b) => (b.a === end.id && b.b !== joined ? [b.b] : b.b === end.id && b.a !== joined ? [b.a] : []));
  const before = beside.length === 1 ? model.atoms.find((a) => a.id === beside[0]) : undefined;
  return before ? { x: before.x - end.x, y: before.y - end.y } : null;
}

/** `s`, laid out about the atom it is attached by on from the bond that goes along `out`, turned over about that bond where its chain would lie on the side of `before`. As it is where neither way is the zigzag. */
export function onInZigzag(s: AbbreviationStructure, out: P, before: P | null): AbbreviationStructure {
  const head = s.attach[0] ?? 0;
  const next = before ? chainFrom(s, head) : null;
  // (in perspective it is seen from one side: never turned over)
  if (next == null || !before || s.atoms.some((a) => a.z != null || a.stereoCentre != null)) return s;
  const length = ownMath.hypot(out.x, out.y) || 1;
  const u = { x: out.x / length, y: out.y / length };
  const side = (p: P) => u.x * p.y - u.y * p.x;
  const at = s.atoms[head];
  const [mine, chain] = [side({ x: s.atoms[next].x - at.x, y: s.atoms[next].y - at.y }), side(before)];
  // (straight on, or a chain straight in: no zigzag)
  if (Math.abs(mine) < 0.1 || Math.abs(chain) < 0.1 || mine * chain < 0) return s;
  const over = <T extends P>(p: T): T => {
    const along = (p.x - at.x) * u.x + (p.y - at.y) * u.y;
    return { ...p, x: 2 * (at.x + along * u.x) - p.x, y: 2 * (at.y + along * u.y) - p.y };
  };
  // (turned over about a line in the page, what stood up from it goes down: the same configuration)
  const turned = { up: "down", down: "up" } as const;
  return { ...s, atoms: s.atoms.map(over), bonds: s.bonds.map((b) => (b.stereo === "up" || b.stereo === "down" ? { ...b, stereo: turned[b.stereo] } : b)) };
}

/**
 * The atom a group's own chain goes on to from `head`: its one neighbour, or the one with the longest chain behind it - a CO2Me's O with its
 * methyl - and of two as long the carbon, an acetyl's methyl. Null where none leads: a CF3, an NMe2, a ring.
 */
function chainFrom(s: AbbreviationStructure, head: number): number | null {
  const beside = (k: number) => s.bonds.flatMap((b) => (b.a1 === k ? [b.a2] : b.a2 === k ? [b.a1] : [])).filter((x) => s.atoms[x].el !== "H" && s.atoms[x].el !== "*");
  const ways = beside(head).map((k) => {
    const seen = new Set([head, k]);
    let far = 0;
    for (let ring = [k]; ring.length; far++) {
      ring = ring.flatMap(beside).filter((x) => !seen.has(x) && seen.add(x));
    }
    return { k, far, carbon: s.atoms[k].el === "C" ? 1 : 0, round: beside(head).some((x) => x !== k && seen.has(x)) };
  });
  if (!ways.length || ways.some((w) => w.round)) return null;
  ways.sort((p, q) => q.far - p.far || q.carbon - p.carbon);
  return ways.length > 1 && ways[0].far === ways[1].far && ways[0].carbon === ways[1].carbon ? null : ways[0].k;
}
