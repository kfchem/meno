/**
 * The parent of a lignan at a place of a name, "7,9'-epoxylign-7-ene", "3,3'-neolignane", with the places its two units are joined at, what joins
 * them more, its double bonds and its lactone (./table/lignans). Each is one row with the document's numbers, so that groups, endings and hands
 * go on it as on any other parent.
 */
import { beforeVowel, type Found, type Row } from "./table";
import { JOINED_ALONE, LACTONE, LIGNAN, LIGNAN_RULES, MORE_JOINED, NEO, ONE_LESS, OXYNEO } from "./table/lignans";

const P = "[1-9]'?";
const JOINS = Object.keys(MORE_JOINED).join("|");
const PARENT = new RegExp(
  `((?:${P},${P}(?::${P},${P})*-(?:di)?(?:${JOINS})-?)*)(?:(9|9'|9,9'-di)-?${ONE_LESS}-?)?(?:(${P}),(${P})-(${OXYNEO}|${NEO}))?${LIGNAN}(?:an|a?-(${P}(?:,${P})*)-(?:di|tri)?en)(?:o-(${P}),(${P})-${LACTONE})?`, "y");
const RING = ["1", "2", "3", "4", "5", "6"];

type Joined = { a: string; b: string; by: "" | "O" };
type Parts = { joined: Joined[]; double: readonly string[]; lost: readonly string[]; acid: string | null };

/** The row of a parent, or null where a place has no room for what the name puts on it. */
function rowOf(word: string, rule: string, { joined, double, lost, acid }: Parts): Row | null {
  const on = new Map<string, { closed: string; branch: string; extra: string[] }>();
  const at = (l: string) => on.get(l) ?? on.set(l, { closed: "", branch: "", extra: [] }).get(l)!;
  const used = new Map<string, number>();
  const taken = (l: string, n: number) => used.set(l, (used.get(l) ?? 0) + n);
  joined.forEach(({ a, b, by }, k) => {
    const mark = `%${10 + k}`;
    if (by) at(a).extra.push("");
    at(a)[by ? "branch" : "closed"] += by ? `(${by}${mark})` : mark;
    at(b).closed += mark;
    for (const l of [a, b]) taken(l, 1);
  });
  if (acid) {
    at(acid).branch += "(=O)";
    at(acid).extra.push("");
    taken(acid, 2);
  }
  const next = (l: string) => `${Number(l[0]) + 1}${l.slice(1)}`;
  if (double.some((l) => !/^[78]/.test(l))) return null;
  for (const l of double) [l, next(l)].forEach((x) => taken(x, 1));
  const room = (l: string) => (l[0] === "1" ? 0 : l[0] === "9" ? 3 : /[78]/.test(l[0]) ? 2 : 1);
  if ([...used].some(([l, n]) => n > room(l) || lost.includes(l)) || joined.some(({ a, b }) => a === b)) return null;
  const locants: string[] = [];
  const atom = (l: string, ring = "") => {
    const { closed, branch, extra } = on.get(l) ?? { closed: "", branch: "", extra: [] };
    locants.push(l, ...extra);
    return `C${ring}${closed}${branch}`;
  };
  const unit = (prime: string, ring: string) => {
    const [first, ...rest] = RING.map((n) => n + prime);
    const head = atom(first, ring);
    const chain = `(${["7", "8", "9"].map((n) => n + prime).filter((l) => !lost.includes(l)).map((l) => `${double.includes(`${Number(l[0]) - 1}${prime}`) ? "=" : ""}${atom(l)}`).join("")})`;
    return `${head}${chain}${rest.map((l, k) => `${k % 2 ? "" : "="}${atom(l, k === rest.length - 1 ? ring : "")}`).join("")}`;
  };
  const structure = `${unit("", "1")}.${unit("'", "2")}`;
  return { word, kind: "parent", structure, locants, rule, status: "read", source: "calculated" };
}

/** The parents of the words read last, the oldest let go first: a word holds its places, so that there is no end of them. */
const rows = new Map<string, Row | null>();
const ROWS_KEPT = 256;

/** The lignan's parent that begins at `place`, whole and with its last "e" left out. */
export function lignanAt(low: string, place: number): Found[] {
  PARENT.lastIndex = place;
  const m = low.includes(LIGNAN, place) ? PARENT.exec(low) : null;
  if (!m) return [];
  const [word, more, less, a, b, kind, double, acid, oxygen] = m;
  if (!rows.has(word)) {
    const by = (w: string) => MORE_JOINED[w as keyof typeof MORE_JOINED];
    const joined: Joined[] = [{ a: a ?? JOINED_ALONE[0], b: b ?? JOINED_ALONE[1], by: kind === OXYNEO ? "O" : "" }];
    for (const [, places, w] of more.matchAll(new RegExp(`([\\d',:]+)-(?:di)?(${JOINS})`, "g"))) for (const two of places.split(":")) joined.push({ a: two.split(",")[0], b: two.split(",")[1], by: by(w) });
    if (acid) joined.push({ a: acid, b: oxygen, by: "O" });
    const lost = less ? less.replace("-di", "").split(",") : [];
    rows.set(word, rowOf(word, kind === OXYNEO ? LIGNAN_RULES.oxyneo : kind ? LIGNAN_RULES.neo : LIGNAN_RULES.parent, { joined, double: double?.split(",") ?? [], lost, acid: acid ?? null }));
    if (rows.size > ROWS_KEPT) rows.delete(rows.keys().next().value!);
  }
  const row = rows.get(word);
  if (!row) return [];
  const end = place + word.length;
  if (acid) return [{ row, end, elided: false }];
  if (low[end] === "e") return [{ row, end: end + 1, elided: false }];
  return beforeVowel(low, end) ? [{ row, end, elided: true }] : [];
}
