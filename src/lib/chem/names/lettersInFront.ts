/**
 * Letters of the configuration in front of a name without their places: "(E,E)-hexa-2,4-dienal", "trans,trans-2,4-hexadienal", "(Z)-ethyl 3-chloroacrylate".
 * They are read where the structure has as many places as there are letters (P-91.2.1.1 asks for the places; names in general use leave them out).
 * "(R,S)-", "(R/S)-" and "(RS)-" on one centre are the racemate; on two that are not alike they may be that or a letter for each, and are refused.
 */
import type { NameRead } from "./read";
import * as say from "./refusals";

/** A place a letter can be said of: its atoms, one of a centre, two of a double bond. */
type Spot = { atoms: number[] };

/**
 * Which of `spots` each of `letters` is for: any where the letters are one and the same, in the order of the locants where they differ; null where there are
 * not as many, or where a place has no number of the parent to stand in an order by.
 */
export function inRow<S extends Spot>(letters: readonly string[], spots: readonly S[], locants: ReadonlyMap<string, number>): S[] | null {
  if (letters.length !== spots.length) return null;
  if (letters.every((l) => l === letters[0])) return [...spots];
  const numbers = (atom: number) => [...locants].flatMap(([l, a]) => (a === atom && /^\d+[a-z]?$/.test(l) ? [l] : []));
  const placed = spots.map((spot) => ({ spot, own: spot.atoms.map(numbers) }));
  if (placed.some(({ own }) => own.some((n) => n.length !== 1))) return null;
  const key = (own: string[][]) => own.map(([l]) => parseInt(l, 10) + (/[a-z]$/.test(l) ? (l.charCodeAt(l.length - 1) - 96) / 100 : 0)).sort((a, b) => a - b)[0];
  return placed.sort((a, b) => key(a.own) - key(b.own)).map(({ spot }) => spot);
}

const SMALL = /^\((?:\d+[a-z]?)?[rsez](?:,(?:\d+[a-z]?)?[rsez])*\)-/;
/** ... without their brackets: not S, which is the sulfur a group is on. */
const BARE = /^([EZR](?:,[EZR])*)-(?=[^ ]{3})/;
/** R and S for one centre, as a racemate is written in general use; "RS" by P-93.1.3. */
const BOTH = /\((?:R, ?S|R\/S|RS)\)-/gi;
/** Before the first word of an ester that has more words. */
const BEFORE_ESTER = /^(\((?:RS|[RSEZ](?:,[RSEZ])*)\)-)([^ ]+yl) ([^( ][^ ]*[ai]te)$/;
/** ... of both its acid groups: "(S)-dimethyl malate". */
const SEVERAL_GROUPS = /^(?:di|bis|tri)/;
const LETTERS = ["R", "S", "E", "Z", "RS"];

/** A name that is not read as it stands, with its letters as they are meant; null where it has none such, or is not read so either. */
export function lettersMeant(typed: string, stopped: string, read: (text: string) => NameRead): NameRead | null {
  const name = typed.trim();
  const written = name.replace(SMALL, (m) => m.replace(/[rsez](?=[,)])/g, (l) => l.toUpperCase())).replace(BARE, "($1)-");
  let [said, as] = [stopped, name];
  for (const way of [written, written.replace(BOTH, "(RS)-")]) {
    if (way === as) continue;
    const r = read(way);
    if (!("stopped" in r)) return r;
    if (r.stopped.said === say.racemicOrEach) return { stopped: { said: r.stopped.said, at: 0, to: typed.length } };
    [said, as] = [r.stopped.said, way];
  }
  // (the group has no place for it, so it is the acid's: "(E)-ethyl 3-chloroacrylate")
  const before = BEFORE_ESTER.exec(as);
  const ester = before && (SEVERAL_GROUPS.test(before[2]) || LETTERS.some((l) => said === say.notACentre(l, ""))) ? before : null;
  const r = ester && read(`${ester[2]} ${ester[1]}${ester[3]}`);
  return r && !("stopped" in r) ? r : null;
}
