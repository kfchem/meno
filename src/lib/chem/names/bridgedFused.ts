/**
 * Bridges on a fused system: "1,4-methanonaphthalene", "9,10-[1,2]benzenoanthracene", "3,5-(epoxymethano)furo[3,4-b]pyran" (P-25.4). The
 * system is read as it is alone and keeps its numbers; the atoms of the bridges go on from its highest one (P-25.4.4). What the name says of
 * hydrogen is of the whole, as in any ring with as many double bonds as it can have. A bridge on a bridge and one held at three places are not read.
 */
import * as say from "./refusals";
import { bondsOf } from "./rings";
import { rowOfFusion, type Row } from "./table";
import { BENZENO, EPOXY, FUSED_BRIDGES } from "./table/fusion";
import type { Words } from "./words";

type Ring = { part: { els: string[]; locants: string[]; bonds: { a: number; b: number }[] }; end: number; whole: boolean };
/** A piece of a bridge, its first atom toward the first place and atom `out` toward the second; `held`: no double bond in it. */
type Piece = { els: readonly string[]; out: number; ring: boolean; held: boolean };
type Bridge = { word: string; pieces: Piece[]; places: [string, string] };

const PAIR = "\\d+[a-z]?,\\d+[a-z]?";
const PLACES = new RegExp(`(${PAIR}(?::${PAIR})*)-`, "y");
const HYDROGEN = /(\d+[a-z]?)h-/y;
const BY_RING = new RegExp(`\\(1,([234])\\)${BENZENO}`, "y");

const match = (re: RegExp, text: string, at: number) => ((re.lastIndex = at), re.exec(text));
const size = (l: string) => parseInt(l, 10) * 32 + (/[a-z]$/.test(l) ? l.charCodeAt(l.length - 1) - 96 : 0);

export class BridgedFused {
  /** Why rings that are said to have a bridge are not read, the first of them. */
  why: { said: string; at: number; to: number } | null = null;
  constructor(
    private readonly words: () => Words,
    private readonly rings: (at: number) => Ring[],
  ) {}

  /** Every bridged fused system at a place; `hydrogens`: those said between the bridges and the system, "4,7-methano-1H-indene". */
  at(place: number): { row: Row; end: number; whole: boolean; hydrogens?: string[] }[] {
    const { low, as } = this.words().text;
    return this.bridges(place).flatMap(({ bridges, end }) => {
      const own = match(HYDROGEN, low, end);
      return this.rings(own ? end + own[0].length : end).flatMap((r) => {
        const name = as.slice(place, r.end);
        const made = bridged(r.part, bridges);
        if (!made) {
          if (!this.why || (r.whole && r.end > this.why.to)) this.why = { said: say.bridgeUnfit(name), at: place, to: r.end };
          return [];
        }
        const skeleton = { atoms: made.els.map((el, i) => ({ el, charge: 0, h: 0, locant: made.locants[i] })), bonds: made.bonds.map((b) => ({ ...b, order: 1 })), joins: [] };
        return [{ row: rowOfFusion(name, skeleton, { rule: "P-25.4.3", bridge: made.held, epoxy: bridges.flatMap((b) => (b.word === EPOXY ? b.places : [])) }), end: r.end, whole: r.whole, ...(own ? { hydrogens: [own[1]] } : {}) }];
      });
    });
  }

  /** One bridge after the other, each word with its places (P-25.4.3.1). */
  private bridges(at: number): { bridges: Bridge[]; end: number }[] {
    const { low } = this.words().text;
    const places = match(PLACES, low, at);
    if (!places) return [];
    const pairs = places[1].split(":").map((p) => p.split(",") as [string, string]);
    const from = at + places[0].length;
    const starts = pairs.length === 1 ? [from] : this.words().times(from).filter((t) => t.n === pairs.length).map((t) => t.end);
    return starts.flatMap((s) => this.word(s).map((w) => ({ ...w, s }))).flatMap(({ pieces, end, s }) => {
      const next = low[end] === "-" ? end + 1 : end;
      const here = pairs.map((p) => ({ word: low.slice(s, end), pieces, places: p }));
      return [{ bridges: here, end: next }, ...this.bridges(next).map((more) => ({ ...more, bridges: [...here, ...more.bridges] }))];
    });
  }

  /** The word of a bridge, or several in brackets that make one (P-25.4.2.3). */
  private word(at: number): { pieces: Piece[]; end: number }[] {
    const { low } = this.words().text;
    const inside = low[at] === "(" ? this.row(at + 1).flatMap(({ pieces, end }) => (low[end] === ")" ? [{ pieces, end: end + 1 }] : [])) : [];
    return [...this.piece(at, false).map(({ piece, end }) => ({ pieces: [piece], end })), ...inside];
  }

  private row(at: number): { pieces: Piece[]; end: number }[] {
    return this.piece(at, true).flatMap(({ piece, end }) => [{ pieces: [piece], end }, ...this.row(end).map((r) => ({ pieces: [piece, ...r.pieces], end: r.end }))]);
  }

  private piece(at: number, inside: boolean): { piece: Piece; end: number }[] {
    const { low } = this.words().text;
    const ring = match(BY_RING, low, at);
    if (ring) return [{ piece: { els: Array.from({ length: 6 }, () => "C"), out: Number(ring[1]) - 1, ring: true, held: false }, end: at + ring[0].length }];
    return FUSED_BRIDGES.filter((b) => (inside || !b.inside) && low.startsWith(b.word, at)).map((b) => ({ piece: { els: b.els, out: b.els.length - 1, ring: false, held: !b.free }, end: at + b.word.length }));
  }
}

/** The system with its bridges, or null where they do not fit it. `held`: the atoms of the bridges that have no double bond. */
function bridged(part: Ring["part"], bridges: readonly Bridge[]): (Ring["part"] & { held: string[] }) | null {
  const els = part.els.slice();
  const locants = part.locants.slice();
  const bonds = part.bonds.map(({ a, b }) => ({ a, b }));
  const held: string[] = [];
  let next = Math.max(...locants.map((l) => parseInt(l, 10))) + 1;
  // (the one at the highest place first, then by its other place, P-25.4.5.2; at the same two as the name cites them, P-25.4.5.3)
  const high = ({ places }: Bridge) => places.map(size).sort((a, b) => b - a);
  const order = bridges.slice().sort((p, q) => high(q)[0] - high(p)[0] || high(q)[1] - high(p)[1]);
  for (const { pieces, places } of order) {
    const ends = places.map((l) => part.locants.indexOf(l));
    if (ends[0] < 0 || ends[1] < 0 || ends[0] === ends[1]) return null;
    // (numbered from the end at the higher place, piece by piece, P-25.4.4)
    const back = size(places[1]) > size(places[0]);
    let last = ends[back ? 1 : 0];
    for (const { els: own, out, ring, held: single } of back ? pieces.slice().reverse() : pieces) {
      // (a ring from the atom that is held there by the shorter way to the other, P-25.4.4.1)
      const n = own.length;
      const way = own.map((_, k) => (back ? (out - k + n) % n : k));
      const first = els.length;
      for (const i of way) {
        els.push(own[i]);
        locants.push(String(next++));
        if (single && bondsOf(own[i]) > 2) held.push(locants[locants.length - 1]);
      }
      for (let k = 1; k < n; k++) bonds.push({ a: first + k - 1, b: first + k });
      if (ring) bonds.push({ a: first + n - 1, b: first });
      bonds.push({ a: last, b: first });
      last = first + out;
    }
    bonds.push({ a: last, b: ends[back ? 0 : 1] });
  }
  const fits = els.every((el, i) => bonds.filter((b) => b.a === i || b.b === i).length <= bondsOf(el));
  return fits ? { els, locants, bonds, held } : null;
}
