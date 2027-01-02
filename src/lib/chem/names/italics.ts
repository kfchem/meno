/**
 * How a name is set (docs/EDITOR-2D.md, *Text*): which of its letters are in italics, and where a line of it may begin. Pure, of the name
 * alone; beside ./write, whose names they are. The words in italics are the table's (./table/stereo `ITALIC`).
 */
import type { WordsMark } from "../captions";
import { ITALIC } from "./table/stereo";

type Span = { from: number; to: number };

/** Letters for a configuration, each after its locant or none, whole in round brackets: (2R,3S), (E), (3aR,7aS), (1r,4r) (P-16.6.4). */
const DESCRIPTORS = /\((?:\d+[a-z]?(?:\^\d+)?'*)?[RSEZMPrs]\*?(?:,(?:\d+[a-z]?(?:\^\d+)?'*)?[RSEZMPrs]\*?)*\)/g;
/** An element's symbol for a locant, with its primes or number: N,N-, O-, N'- (P-16.6.2). */
const ELEMENT = /(?<![\p{L}\d'])(?:As|Se|Te|Si|Ge|Sn|Pb|Sb|Bi|[NOSPBC])(?='*\d*'*[,-])/gu;
/** Indicated or added hydrogen: 1H-, 2(1H)- (P-16.6.3). */
const HYDROGEN = /(?<=\d[a-z]?'*)H(?=[-,)\]])/g;
/** Where two rings are fused, in square brackets: [2,3-b], [1,2-b:4,5-b'], [de] (P-16.6.1). */
const FUSION = /\[(?:(?:\d+[a-z]?'*,)*\d+[a-z]?'*-)?[a-z]{1,8}'*(?:[,:](?:(?:\d+[a-z]?'*,)*\d+[a-z]?'*-)?[a-z]{1,8}'*)*\]/g;
const WORDS = new RegExp(`(?<!\\p{L})(?:${ITALIC.map((w) => w.word).join("|")})(?=-)`, "gu");

const all = (text: string, of: RegExp): { at: number; said: string }[] => [...text.matchAll(of)].map((m) => ({ at: m.index ?? 0, said: m[0] }));

/** The letters of the name `name` set in italics, apart and in order. */
export function nameItalics(name: string): WordsMark[] {
  const spans: Span[] = [
    ...[ELEMENT, HYDROGEN, WORDS].flatMap((of) => all(name, of).map(({ at, said }) => ({ from: at, to: at + said.length }))),
    // (in the brackets, the letters alone: a locant's own, 3a, stands upright)
    ...all(name, DESCRIPTORS).flatMap(({ at, said }) => all(said, /[RSEZMPrs](?=[*,)])/g).map((l) => ({ from: at + l.at, to: at + l.at + 1 }))),
    ...all(name, FUSION).flatMap(({ at, said }) => all(said, /(?<![\da-z])[a-z]+/g).map((l) => ({ from: at + l.at, to: at + l.at + l.said.length }))),
  ];
  return spans.sort((p, q) => p.from - q.from).map((s) => ({ ...s, italic: true as const }));
}

/** Where a line of the name `name` may begin besides after a space: after a hyphen it has, after a comma between locants, between a closing and an opening bracket. */
export function nameLineStarts(name: string): number[] {
  const starts: number[] = [];
  for (let k = 1; k < name.length; k++) {
    const [was, next] = [name[k - 1], name[k]];
    if ((was === "-" && k > 1) || (was === "," && next !== " ") || (/[)\]}]/.test(was) && /[([{]/.test(next))) starts.push(k);
  }
  return starts;
}
