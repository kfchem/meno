/**
 * How the words of a name stand together (P-16, P-29, P-31.1, P-33, P-65.6.3): every way the kinds of its words allow, as trees. The places of
 * locants are those of 2013 - before the part they belong to - and the older one, before the parent's name, which is only read.
 */
import { AS_PHENYLS } from "./table/fused";
import { LACTAMS_AND_PROSTANES } from "./table/lactamsAndProstanes";
import { DEHYDRO, NATURAL_PARENTS } from "./table/naturalParents";
import { AROMATIC_NAMES } from "./table/aromaticNames";
import { CAROTENE } from "./table/carotenes";
import { LIGNAN } from "./table/lignans";
import { ON_ANY_PARENT, ONE_PLACE, ONE_PLACE_FOR_RING, PERFLUORO, RING_ENDS } from "./table/others";
import { SIDES_IN_ROW } from "./table/stereo";
import { BRIDGES, DIOXY, STEREOPARENTS } from "./table/stereoparents";
import { fragmentOf, structuresOf, type Row } from "./table";
import { THIO_BEFORE_OXO, THIO_CHAIN, THIO_CYANO, THIO_WORDS, AZO_WORD } from "./table/everyday";
import { FREE_VALENCES, PARENTS } from "./table/parents";
import type { Cage } from "./cages";
import type { Isotope } from "./isotopes";
import { beforeParent, stereoparentOf, withSides } from "./stereoparents";
import { BridgedFused } from "./bridgedFused";
import { Fusions } from "./fusion";
import { Spiros } from "./spiroFused";
import type { Hand, Words } from "./words";

/** An ending and where it is: `locants` null where none are given. */
export type Ending = { row: Row; n: number; locants: string[] | null; /** Hydrogen added with it (P-14.7.2). */ added?: string[]; /** The isotopes said right before it, its own atoms': "ethan(2H)ol" (P-82.2.1). */ isotopes?: Isotope[] };
/** A chain or ring by its size, with the atoms in it that are not carbon, or a row with a structure. `ending`: a ring named by table 2.5. */
export type Base = One | { rings: number; /** Null where every place of the ring is alike: "biphenyl". */ junctions: [string, string][] | null; of: One; hydrogens?: string[] };
type One = { size: number; ring: boolean; atoms: Ending[]; /** A chain or ring without carbon: of like atoms, or of two elements in turn. */ hydride?: "like" | "turn"; ending?: Row; /** The bonds of a bridged ring. */ cage?: Cage } | { row: Row; isomer?: string };
export type Core = {
  from: number;
  to: number;
  base: Base;
  /** L, D or both, of an amino acid (P-103.1.3.1). */
  hand?: Hand;
  /** Indicated hydrogen (P-14.7.1). */
  hydrogens?: string[];
  /** The bonding numbers that are not the usual ones, each with its place in the ring (P-14.1.3). */
  high?: [string, number][];
  unsaturated: Ending[];
  /** A charge of the parent's own atoms, named before its suffix or free valence (P-73.5.3.1, P-73.6, P-74.1.2), a negative one before a free valence alone ("pyrrol-1-id-2-yl", P-72.6). */
  ium?: Ending;
  /** Its suffix, its free valence, or neither: a parent as it is. */
  end: Ending | null;
  /** The isotopes said right before it: its own atoms' (P-82.2.1). */
  isotopes?: Isotope[];
  /** Its last vowel is left out before a bracket: "[1,1'-bi(cyclohexan)]-1-ol". */
  cut?: true;
  /** The free valence is on the saturated parent's whole name ("propanyl"): its place is not said by the form (P-29.2 (2)). */
  onWhole?: true;
};
/** The side of a steroid, said where a hand is. */
const SIDE = /^(?:alpha|beta|xi|[\u03b1\u03b2\u03be])$/;
const PLACE = "\\d+[a-z]?'*(?:-?(?:alpha|beta)|[\u03b1\u03b2])?";
const PAIRS = new RegExp(`(${PLACE},${PLACE}:${PLACE},${PLACE})-(?:bis|di)`, "y");
const STEROID_AFTER = new RegExp([...STEREOPARENTS, ...NATURAL_PARENTS, ...LACTAMS_AND_PROSTANES].map((r) => r.word).join("|"));
/** ... and what joins two places of a flavonoid or a lignan too, as their class documents have it ("3',4'-methylenedioxyflavone"). */
const ON_AROMATIC = Object.keys(BRIDGES).filter((w) => BRIDGES[w] === "*OCO*");
const AROMATIC_AFTER = new RegExp([...AROMATIC_NAMES.map((r) => r.word.replace(/\(e\)$/, "")), LIGNAN].join("|"));
const joinedBefore = (word: string, rest: string) => STEROID_AFTER.test(rest) || (ON_AROMATIC.includes(word) && AROMATIC_AFTER.test(rest)) || (BRIDGES[word] === "*O*" && rest.includes(CAROTENE));
/** A group of one place, and what ends it: only so does what stands before it, places and all, belong to it as in brackets ("2-naphthalenyloxy)"). */
const wordAfter = (words: readonly string[]) => new RegExp(`^(?:${words.join("|")})(?:[)\\]} ]|$)`);
const ONE_PLACE_AFTER = wordAfter(ONE_PLACE);
const RING_AFTER = wordAfter(ONE_PLACE_FOR_RING);
export type Item = { /** It stands before the "perfluoro" of its parent, and keeps its hydrogens. */ beforePerfluoro?: true; /** A "phenyl" that begins a word of the parent's as well. */ held?: boolean; /** The number before an ester's group may be that group's own: "2-chloroethyl". */ either?: true; from: number; to: number; locants: string[] | null; n: number; group: Group | "acid hydrogen"; /** What joins two places, or one more bond between them: its word. */ bridge?: string; /** ... of a parent that is no steroid, flavonoid or lignan. */ anyParent?: true; /** An acyl word right after another group, and whether the two stand in the order of their letters (P-14.5). */ close?: { ordered: boolean }; /** Said to be on the parent's nitrogen, and only tried on the group after it. */ apart?: boolean; /** As `close`, of any other word without brackets or a place. */ strung?: { ordered: boolean } };
export type Hydro = { from: number; to: number; locants: string[] | null; n: number };
export type Stereo = { word: string } | { label: string; locant: string };
export type Group = { /** "perfluoro" in it, and where: fluorine for every hydrogen on carbon of what stands after it. */ perfluoro?: number; stereo: Stereo[]; items: Item[]; core: Core; /** Said before its groups, of them and of the parent. */ isotopes?: Isotope[]; /** Its group stands right before it without brackets: "row" where it is a word that stands alone too, and can be meant to hold it. */ loose?: "bracket" | "acyl" | "row"; hydro?: Hydro[] };
/** `free`: the acid groups that no group is named for have lost their hydrogen: an anion. */
/** What joins like parents: a word of the table or a group with several free valences, and what each of those has at its end: "ethane-1,2-diylbis(oxy)". */
export type Centre = { from: number; to: number; of: Joint; /** What is on each of its ends, from the centre outwards: "oxy" and "ethane-2,1-diyl" of "bis(oxyethane-2,1-diyl)". */ arms?: { of: Joint[]; n: number }[] };
/** A word or a group that joins two parts or more. */
export type Joint = Group | { row: Row; isomer?: string };
/** A word for an acid's esters that loses every hydrogen in a salt (P-67.1.3.2): "phosphate" and "sulfate". "Phosphite" is read with one hydrogen kept, on P and on O. */
const partial = (row: Row) => row.rule === "P-67.1.3.2" && !row.fewer?.some((s) => s.includes("[PH]"));
/** One anion of several on one alcohol's group: how often, and at which of the group's places. */
export type Anion = { n: number; locants: string[] | null; group: Group };

/** `many`: `name` is there as often as the centre asks, joined to it at `locants`, or, of an ester, by its acid's oxygen; `mixed`: acids that differ on the centre. */
export type Whole = { groups: Item[]; name: Group; free?: true; mixed?: { centre: Centre; anions: readonly Anion[] }; many?: { centre: Centre; n: number; locants: string[] | null; /** Said before the whole: each parent's own letters have as many primes as its place. */ stereo?: Stereo[]; ester?: true; /** The acid's hydrogens the name says stay. */ hydrogens?: number } };

/** What ends a core makes of it: something attached to another, an acid that needs its groups named, or a compound. */
export const roleOf = (c: Core): "substituent" | "ester" | "compound" | "cation" | "anion" => {
  const ion = c.end ? c.end.row.ion : "row" in c.base ? c.base.row.ion : undefined;
  if (ion) return ion;
  const kind = c.end?.row.kind ?? ("row" in c.base ? c.base.row.kind : "saturated");
  if (!c.end && "row" in c.base && (c.base.row.ester || kind === "class")) return "ester";
  return kind === "valence" || kind === "prefix" || kind === "acyl" ? "substituent" : kind === "ester" ? "ester" : "compound";
};

export const MOST_TREES = 400;
const MOST_STEPS = 60_000;
export class OverBudget extends Error {}

type At<T> = { end: number } & T;

export class Grammar {
  /** The farthest place any reading has come to. */
  far = 0;
  private steps = 0;
  /** Rings fused by name, and why one that is begun is not read. */
  readonly fusions = new Fusions(() => this.words, (at) => this.atoms(at), fitsRing);
  readonly bridged = new BridgedFused(() => this.words, (at) => this.fusions.system(at));
  readonly spiros = new Spiros(() => this.words, (at) => this.cores(at, false));
  private readonly groupsAt = new Map<number, At<{ group: Group }>[]>();
  private readonly itemsAt = new Map<number, At<{ item: Item }>[]>();
  constructor(private readonly words: Words) {}

  private get low() {
    return this.words.text.low;
  }

  private reach(end: number) {
    if (++this.steps > MOST_STEPS) throw new OverBudget();
    if (end > this.far) this.far = end;
  }

  whole(): Whole[] {
    const end = this.low.length;
    const named = this.group(0).filter((g) => g.end === end && roleOf(g.group.core) === "compound");
    const out = [...named.map((g) => ({ groups: [], name: g.group })), ...this.esters(0, [])];
    if (out.length) return out;
    const alike = this.multiplied("compound");
    return alike.length ? alike : this.centres(0).flatMap(({ centre, end: to }) => (this.low[to] === " " ? this.anions(centre, to + 1, []) : []));
  }

  /** The anions of an ester of one alcohol, each a word of its own, with the places of the alcohol's group or without (P-65.6.3.3.3.2, method (1)): "propane-1,2,3-triyl 1,2-diacetate 3-propanoate". */
  private anions(centre: Centre, at: number, before: readonly Anion[]): Whole[] {
    const list = this.words.locants(at);
    return [...(list ? [{ locants: list.locants, from: list.end }] : []), { locants: null, from: at }].flatMap(({ locants, from }) =>
      [{ n: 1, end: from }, ...this.words.times(from)].flatMap((t) => {
        if (locants && locants.length !== t.n) return [];
        const open = this.low[t.end] === "(" && !this.words.marks(t.end) ? 1 : 0;
        this.reach(t.end + open);
        return this.group(t.end + open).flatMap((g): Whole[] => {
          const to = g.end + open;
          if (roleOf(g.group.core) !== "ester" || (open && this.low[g.end] !== ")")) return [];
          const anions = [...before, { n: t.n, locants, group: g.group }];
          if (this.low[to] === " ") return this.anions(centre, to + 1, anions);
          return to === this.low.length && before.length ? [{ groups: [], name: g.group, mixed: { centre, anions } }] : [];
        });
      }),
    );
  }

  /** Like parents, or like ester groups, about one centre (P-15.3.2.1, P-65.6.3): "4,4'-oxydianiline", "ethane-1,2-diyl diacetate". */
  private multiplied(role: "compound" | "cation" | "anion"): Whole[] {
    // ("rac-(2R,2'R)-": the word is said of the whole)
    const [word] = this.words.at(0, "stereo");
    const marks = this.words.marks(word?.end ?? 0);
    // (the sides of a steroid are said within a parent's own name only)
    const stereo = marks && !marks.marks.some((m) => SIDE.test(m.label)) ? [...(word ? [{ word: word.row.word.slice(0, -1) }] : []), ...marks.marks] : undefined;
    const list = this.words.locants(stereo ? marks!.end : 0);
    if (list) this.reach(list.end);
    // (without places before the centre the letters are the centre's own: "(1R,2R)-cyclohexane-1,2-diyl diacetate")
    return [...(list ? [{ locants: list.locants, from: list.end, stereo }] : []), { locants: null, from: 0, stereo: undefined }].flatMap(({ locants, from, stereo }) =>
      this.centres(from).flatMap(({ centre, end }) => {
        const ester = this.low[end] === " ";
        if (ester && locants) return [];
        return this.words.times(ester || this.low[end] === "-" ? end + 1 : end).flatMap((times) => {
          // (older print has a hyphen before the parent's own places or its bracket: "thiobis-(2-aminopropanoic acid)")
          const t = /^-[\d(]/.test(this.low.slice(times.end, times.end + 2)) ? { ...times, end: times.end + 1 } : times;
          const open = this.low[t.end] === "(" ? 1 : 0;
          this.reach(t.end + open);
          // ("bis(hydrogen sulfate)": each acid keeps the hydrogens that are said, P-67.1.3.2)
          if (ester && open)
            for (const m of [{ n: 1, end: t.end + open }, ...this.words.times(t.end + open)])
              for (const h of this.words.at(m.end, "acid hydrogen")) {
                if (this.low[h.end] !== " ") continue;
                const acids = this.group(h.end + 1).filter((g) => roleOf(g.group.core) === "ester" && this.low[g.end] === ")" && g.end + 1 === this.low.length);
                if (acids.length) return acids.map((g): Whole => ({ groups: [], name: g.group, many: { centre, n: t.n, locants, stereo, ester: true, hydrogens: m.n } }));
              }
          return this.group(t.end + open).flatMap((g): Whole[] => {
            const is = roleOf(g.group.core);
            const free = !ester && role === "anion" && is === "ester";
            if ((is !== (ester ? "ester" : role) && !free) || (open && this.low[g.end] !== ")") || g.end + open !== this.low.length) return [];
            this.reach(g.end + open);
            return [{ groups: [], name: g.group, ...(free ? { free } : {}), many: { centre, n: t.n, locants, stereo, ...(ester ? { ester: true as const } : {}) } }];
          });
        });
      }),
    );
  }

  private centres(at: number): At<{ centre: Centre }>[] {
    // (a bracket that is no sign of configuration: about the centre, or about a group on it, as in "(carboxymethyl)imino")
    const first: At<{ centre: Centre }>[] = [
      ...(this.low[at] === "(" && !this.words.marks(at) ? this.centres(at + 1).flatMap((c) => (this.low[c.end] === ")" ? [{ ...c, end: c.end + 1 }] : [])) : []),
      ...this.joints(at).map((c) => ({ end: c.end, centre: { from: at, to: c.end, of: c.joint } })),
    ];
    const out: At<{ centre: Centre }>[] = [];
    // (a centre with its arms can be the centre of more: "{[oxybis(ethane-2,1-diyl)]bis(oxy)}")
    for (let now = first; now.length; now = now.flatMap(({ centre, end }) => this.words.times(end).flatMap((t) => this.strand(t.end).map((s) => ({ end: s.end, centre: { ...centre, to: s.end, arms: [...(centre.arms ?? []), { of: s.joints, n: t.n }] } })))).filter((c) => c.centre.arms!.length <= MOST_JOINTS)) out.push(...now);
    return out;
  }

  /** One word or group that joins parts, with no bracket about it. */
  private joints(at: number): At<{ joint: Joint }>[] {
    const which = this.words.isomer(at);
    const out: At<{ joint: Joint }>[] = [
      ...this.words.at(at, "centre").flatMap((f) => (f.row.isomers ? [] : [{ end: f.end, joint: { row: f.row } }])),
      ...(which ? this.words.at(which.end, "centre").flatMap((f) => (f.row.isomers?.[which.key] ? [{ end: f.end, joint: { row: f.row, isomer: which.key } }] : [])) : []),
      ...this.group(at).flatMap((g) => (severalFree(g.group.core) || twiceFree(g.group.core) ? [{ end: g.end, joint: g.group }] : [])),
    ];
    for (const c of out) this.reach(c.end);
    return out;
  }

  /** What is on each end of a centre (P-15.3.1.2.2): "oxy", "(ethane-2,1-diyl)", "[oxy(2-oxoethane-2,1-diyl)]"; each part in brackets or not. */
  private strand(at: number, left = MOST_JOINTS): At<{ joints: Joint[] }>[] {
    if (!left) return [];
    const first: At<{ joints: Joint[] }>[] = [
      ...(this.low[at] === "(" && !this.words.marks(at) ? this.strand(at + 1, left).flatMap((s) => (this.low[s.end] === ")" ? [{ ...s, end: s.end + 1 }] : [])) : []),
      ...this.joints(at).map((c) => ({ end: c.end, joints: [c.joint] })),
    ];
    for (const s of first) this.reach(s.end);
    // ("ethene-2,1-diyl-4,1-phenylene": the next has its own places after a hyphen)
    return first.flatMap((s) => [s, ...this.strand(this.low[s.end] === "-" ? s.end + 1 : s.end, left - s.joints.length).map((next) => ({ end: next.end, joints: [...s.joints, ...next.joints] }))]);
  }

  /** An ion of a salt (P-65.6.2, P-73, P-77.1): the whole text is its name. */
  ion(charge: "cation" | "anion"): Whole[] {
    const named = this.group(0).filter((g) => g.end === this.low.length && (roleOf(g.group.core) === charge || (charge === "cation" && !!g.group.core.ium && roleOf(g.group.core) === "compound"))).map((g): Whole => ({ groups: [], name: g.group }));
    const out = charge === "cation" ? [...named, ...this.esters(0, []).filter((w) => w.name.core.ium)] : [...named, ...this.esters(0, [], true).filter((w) => !("row" in w.name.core.base && w.name.core.base.row.kind === "class" && !(w.groups.length && partial(w.name.core.base.row)))).map((w): Whole => ({ ...w, free: true }))];
    return out.length ? out : this.multiplied(charge);
  }

  /** The groups of an ester, each a word of its own, then the acid (P-65.6.3.2.1). */
  private esters(at: number, groups: Item[], free = false): Whole[] {
    const out: Whole[] = [];
    // (the groups of an ester all have their places or none has: in "2-chloroethyl ethyl benzene-1,2-dicarboxylate" the 2 is the chlorine's)
    const mixed = groups.some((g) => g.either) && groups.some((g) => !g.locants && g.group !== "acid hydrogen");
    if ((groups.length || free) && !mixed)
      for (const g of this.group(at)) if (g.end === this.low.length && roleOf(g.group.core) === "ester") out.push({ groups, name: g.group });
    for (const t of groups.length || free ? [{ n: 1, end: at }, ...this.words.times(at)] : [])
      for (const h of this.words.at(t.end, "acid hydrogen"))
        if (this.low[h.end] === " ") out.push(...this.esters(h.end + 1, [...groups, { from: at, to: h.end, locants: null, n: t.n, group: "acid hydrogen" }], free));
    const whole = this.group(at);
    for (const { item, end } of this.item(at))
      if (this.low[end] === " ") out.push(...this.esters(end + 1, [...groups, item.locants && whole.some((g) => g.end === end && g.group.items.length) ? { ...item, either: true } : item], free));
    for (const { group, end } of whole)
      if (this.low[end] === " " && roleOf(group.core) === "substituent" && (group.items.length || group.stereo.length || this.words.locants(at) || this.words.said(at).length))
        out.push(...this.esters(end + 1, [...groups, { from: at, to: end, locants: null, n: 1, group }], free));
    return out;
  }

  /** Configuration, groups, and what they are on. */
  group(at: number): At<{ group: Group }>[] {
    const known = this.groupsAt.get(at);
    if (known) return known;
    const out: At<{ group: Group }>[] = [];
    this.groupsAt.set(at, out);
    if (this.low.startsWith(PERFLUORO, at)) {
      const from = at + PERFLUORO.length + (this.low[at + PERFLUORO.length] === "-" ? 1 : 0);
      this.reach(from);
      // (not before a group without a place: "perfluorohexyloctane" has its fluorine on the hexyl, "perfluoromethylcyclohexane" on all of it)
      for (const g of this.group(from)) if (!g.group.items.some((i) => !i.locants)) out.push({ end: g.end, group: { ...g.group, perfluoro: at } });
    }
    const marks = this.words.marks(at);
    if (marks) {
      this.reach(marks.end);
      for (const g of this.group(marks.end)) out.push({ end: g.end, group: signed(g.group, marks.marks) });
    }
    // (a sign that says the hand of the name after it is that name's: ./cores)
    for (const w of this.words.said(at).length ? [] : this.words.at(at, "stereo")) {
      this.reach(w.end);
      for (const g of this.group(w.end)) out.push({ end: g.end, group: { ...g.group, stereo: [{ word: w.row.word.slice(0, -1) }, ...g.group.stereo] } });
    }
    const sides = SIDES_IN_ROW.exec(this.low.slice(at));
    if (sides) for (const g of this.group(at + sides[0].length + 1)) out.push({ end: g.end, group: { ...g.group, stereo: [...sides[0].split(",").map((word) => ({ word })), ...g.group.stereo] } });
    const heavy = this.words.isotopes(at);
    if (heavy) for (const g of this.group(heavy.end)) if (g.group.items.length && !g.group.isotopes && !g.group.stereo.length) out.push({ end: g.end, group: { ...g.group, isotopes: heavy.isotopes } });
    for (const { hydro, end } of this.hydro(at))
      for (const g of this.group(this.low[end] === "-" ? end + 1 : end)) if (!g.group.stereo.length) out.push({ end: g.end, group: { ...g.group, hydro: [hydro, ...(g.group.hydro ?? [])] } });
    for (const c of this.cores(at, true)) if (!needsGroup(c.core)) out.push({ end: c.end, group: { stereo: [], items: [], core: c.core } });
    for (const { item, end } of this.item(at))
      for (const next of this.low[end] === "-" ? [end + 1] : [end]) {
        for (const c of needy(this.cores(next, false))) if (next === end) out.push({ end: c.end, group: { stereo: [], items: [item], core: c.core } });
        for (const g of this.group(next)) {
          // (the configuration stands before the whole of a name, P-91.2.1.1, never between its groups and its parent)
          if (g.group.stereo.length) continue;
          const [first, ...rest] = g.group.items;
          if (next === end && first?.from === end && item.n === 1 && this.united(item, first.to)) continue;
          // ("dimethylallyl" too, where no places say that its methyls are others)
          if (next === end && !item.locants && [first?.from === end ? first.to : -1, g.end].some((to) => this.words.at(at, "prefix").some((w) => w.row.united && w.end === to))) continue;
          if (next === end && first?.from === end && item.n === 1 && !first.locants && first.n === 1 && oxyImino(item, first)) continue;
          const close = next === end && first?.from === end && this.low[end] !== "(" && first.group !== "acid hydrogen" && (acylWord(first.group.core) || onSulfur(first.group));
          const strung = !close && next === end && first?.from === end && !first.bridge && !first.locants && first.n === 1 && this.low[end] !== "(";
          const how = close || strung ? { ordered: this.letters(item) <= this.letters(first) } : null;
          out.push({ end: g.end, group: { ...g.group, items: how ? [item, { ...first, ...(close ? { close: how } : { strung: how }) }, ...rest] : [item, ...g.group.items] } });
          if (out.length > MOST_TREES) throw new OverBudget();
        }
      }
    return out;
  }

  /** Whether a group and the one right after it, which ends at `to`, are one word of the table. */
  private united({ group }: Item, to: number): boolean {
    return group !== "acid hydrogen" && this.words.at(group.core.from, "prefix").some((w) => w.row.united && w.end === to);
  }

  /** What a group is put in order by: its name from the first letter that counts (P-14.5.1, P-14.5.2). */
  private letters({ from, to, group }: Item): string {
    const simple = group !== "acid hydrogen" && !group.items.length;
    return this.low.slice(simple ? group.core.from : from, to).replace(/^(?:[^a-z]|(?:n|o|m|p|sec|tert)['\d]*[-,])+/, "");
  }

  private hydro(at: number): At<{ hydro: Hydro }>[] {
    const list = this.words.locants(at);
    const from = list ? list.end : at;
    return [{ n: 1, end: from }, ...this.words.times(from)].flatMap((t) =>
      this.words.at(t.end, "hydrogenation").flatMap((f) => {
        this.reach(f.end);
        return list && list.locants.length !== t.n ? [] : [{ end: f.end, hydro: { from: at, to: f.end, locants: list ? list.locants : null, n: t.n } }];
      }),
    );
  }

  /** Atoms named for a ring or chain in place of carbon: a list of locants, then as many atoms; then, after a hyphen, more (P-22.2.2.1.2, P-22.2.3.1). */
  private atoms(at: number, list: { locants: string[]; high?: [string, number][]; end: number } | null = this.words.locants(at) ?? this.words.bonding(at)): At<{ atoms: Ending[]; high?: [string, number][] }>[] {
    const out: At<{ atoms: Ending[]; high?: [string, number][] }>[] = [];
    const high = list?.high;
    const more = (from: number, atoms: Ending[], left: string[] | null) => {
      for (const t of [{ value: 1, end: from }, ...this.words.numerals(from).filter((n) => n.value > 1)])
        for (const f of this.words.at(t.end, "atom")) {
          if (left && left.length < t.value) continue;
          this.reach(f.end);
          const now = [...atoms, { row: f.row, n: t.value, locants: left ? left.slice(0, t.value) : null }];
          const rest = left ? left.slice(t.value) : null;
          if (!rest?.length) {
            out.push({ end: f.end, atoms: now, ...(high ? { high } : {}) });
            if (rest && this.low[f.end] === "-") for (const next of this.atoms(f.end + 1)) if (next.atoms[0].locants) out.push({ end: next.end, atoms: [...now, ...next.atoms], ...(high || next.high ? { high: [...(high ?? []), ...(next.high ?? [])] } : {}) });
          }
          if (!left || rest!.length) more(f.end, now, rest);
        }
    };
    more(list ? list.end : at, [], list ? list.locants : null);
    return out;
  }

  /** One substituent, or several alike, with where they are. */
  private item(at: number): At<{ item: Item }>[] {
    const known = this.itemsAt.get(at);
    if (known) return known;
    const out: At<{ item: Item }>[] = [];
    this.itemsAt.set(at, out);
    const list = this.words.locants(at);
    // ("3,3:17,17-bis(ethylenedioxy)", "6beta,7beta:15beta,16beta-dimethylene": one after the other)
    PAIRS.lastIndex = at;
    const pairs = PAIRS.exec(this.low);
    if (pairs) {
      const word = Object.keys(BRIDGES).find((w) => this.low.startsWith(w, PAIRS.lastIndex));
      const from = PAIRS.lastIndex + (word?.length ?? 0);
      const own = !!word && joinedBefore(word, this.low.slice(from));
      if (word && (own || DIOXY.includes(word))) {
        const end = from + (this.low[from] === "-" ? 1 : 0);
        this.reach(end);
        out.push({ end, item: { from: at, to: end, locants: pairs[1].split(/[,:]/).map(withSides), n: 2, bridge: word, ...(own ? {} : { anyParent: true as const }), group: "acid hydrogen" } });
      }
    }
    // ("n-butyl" is a group too, not only a place on nitrogen; and some words begin with a place of their own: "2-naphthoyl")
    const unbranched = this.words.text.as.startsWith("n-", at) || (!!list && this.words.at(at, "prefix").length > 0);
    // ("2-naphthalenyloxy)", "1,3-benzodioxol-5-ylmethyl)": the places before the word are its own where what it stands on has one place only;
    // and "2-naphthyl" has its own before anything else, whose word asks for one: "2-naphthylmyristate")
    if (list && !unbranched)
      for (const c of this.cores(at, true)) {
        const after = this.low.slice(c.end);
        const ring = "row" in c.core.base ? c.core.base.row : null;
        if (roleOf(c.core) === "substituent" && !needsGroup(c.core) && (ONE_PLACE_AFTER.test(after) || (ring && RING_AFTER.test(after)) || (ring?.attached && /^[a-z]/.test(after) && RING_ENDS[ring.word]?.includes(list.locants.join()))))
          out.push({ end: c.end, item: { from: at, to: c.end, locants: null, n: 1, group: { stereo: [], items: [], core: c.core } } });
      }
    for (const { locants, from } of [...(list ? [{ locants: list.locants, from: list.end }] : []), ...(!list || unbranched ? [{ locants: null, from: at }] : [])]) {
      this.reach(from);
      // ("5,6alpha-epoxy", "9,19-cyclo": of a steroid's own atoms only)
      if (locants)
        for (const word of [...Object.keys(BRIDGES), ...Object.keys(DEHYDRO)]) {
          if (locants.length !== (DEHYDRO[word] ?? 2) || !this.low.startsWith(word, from)) continue;
          const own = joinedBefore(word, this.low.slice(from));
          if (!own && !ON_ANY_PARENT.includes(word) && !DIOXY.includes(word)) continue;
          const end = from + word.length + (this.low[from + word.length] === "-" ? 1 : 0);
          this.reach(end);
          out.push({ end, item: { from: at, to: end, locants, n: 2, bridge: word, ...(own ? {} : { anyParent: true as const }), group: "acid hydrogen" } });
        }
      for (const t of [{ n: 1, end: from }, ...this.words.times(from)]) {
        if (t.end > from) this.reach(t.end);
        // (a hyphen parts the number from a word that begins in italics: "di-tert-butyl")
        for (const start of t.end > from && this.low[t.end] === "-" ? [t.end + 1] : [t.end])
          for (const b of this.body(start)) out.push({ end: b.end, item: { from: at, to: b.end, locants, n: t.n, group: b.group } });
      }
      // ("2-hydroxyethyl(trimethyl)azanium", "tert-butyl(dimethyl)silanol": a word with its number, in brackets where the brackets say nothing else)
      if (this.low[from] === "(" && !this.words.marks(from))
        for (const t of this.words.times(from + 1))
          for (const b of this.body(t.end)) {
            if (this.low[b.end] !== ")" || b.group.items.length || b.group.stereo.length || this.body(from).some((w) => w.end === b.end + 1)) continue;
            this.reach(b.end + 1);
            out.push({ end: b.end + 1, item: { from: at, to: b.end + 1, locants, n: t.n, group: b.group } });
          }
    }
    // (a group written without its brackets, P-16.5.1.1: what stands right before another group is taken as on it too. On an acyl word that is
    // how the name is used, "chloroacetyl", and no fault of it)
    for (let i = 0; i < out.length; i++) {
      const { item, end } = out[i];
      if (item.bridge) continue;
      // (two places said one after the other before "phenyl" are both the ring's: "3-methoxy-4-hydroxyphenylpyruvic acid")
      if (onRing(item) && this.low[end] === "-")
        for (const next of this.item(end + 1)) {
          const { group } = next.item;
          if (next.item.held || next.item.locants || group === "acid hydrogen" || !rowOnPhenyl(group) || !group.items.length || !group.items.every(onRing)) continue;
          if (group.items.some((x) => x.locants!.some((l) => item.locants!.includes(l)))) continue;
          out.push({ end: next.end, item: { from: at, to: next.end, locants: null, n: 1, group: { ...group, items: [item, ...group.items] } } });
        }
      for (const c of this.cores(end, false)) {
        if (roleOf(c.core) !== "substituent") continue;
        // ("phenylthiourea" is phenyl on thiourea; only an alkyl group on thioacetamide's carbon would have made that chain longer, P-44.3)
        const own = needsGroup(c.core) ? THIO_WORDS.exec(this.low.slice(end))?.[0] : undefined;
        if (own && !(THIO_CHAIN.test(own) && item.group !== "acid hydrogen" && isAlkyl(item.group.core) && !item.locants?.some((l) => /^N/.test(l)))) continue;
        if (needsGroup(c.core) && item.group !== "acid hydrogen" && THIO_BEFORE_OXO.test(this.low.slice(end)) && (!heldByCarbon(item.group) || THIO_CYANO.test(this.low.slice(at, end)))) continue;
        // ("phenylazo" is a group held by its carbon and then N=N: "aminoazobenzene" and "methylazobenzene" are azobenzenes, P-68.3.1.3.2.2)
        if (needsGroup(c.core) && ORGANYL_AZO.test((c.core.base as { row: Row }).row.structure ?? "") && (!heldByCarbon(item.group) || (AZO_WORD.test(this.low.slice(c.end - 3)) && isAlkyl((item.group as Group).core)))) continue;
        // (where the ring is in the parent's own word, "phenylethylamine" and "phenylalanine", the places are that word's)
        const held = isPhenyl(c.core) && this.words.at(end, "functional").length > 0;
        const on = (inner: Item, locants: string[] | null) =>
          out.push({ end: c.end, item: { from: at, to: c.end, locants, n: 1, ...(held ? { held } : {}), group: { stereo: [], items: [inner], core: c.core, ...(needsGroup(c.core) && !locants ? {} : { loose: needsGroup(c.core) || (locants && acylWord(c.core)) ? ("bracket" as const) : acylWord(c.core) ? ("acyl" as const) : ("row" as const) }) } } });
        if (!item.locants || !needsGroup(c.core)) on(item, null);
        // ("S-methylsulfonimidoyl": the group is on the sulfur, said since the nitrogen could have one too, P-65.3.2.2.2)
        else if (item.n === 1 && item.locants[0] === "S" && "row" in c.core.base && SULFONIMIDOYL.test(c.core.base.row.structure ?? "")) on({ ...item, locants: null }, null);
        // (but an alkyl group, or one in brackets of its own, said to be on nitrogen is not meant for the group after it: "N-methylphenylacetamide")
        if (item.locants) on({ ...item, locants: null, ...(item.group !== "acid hydrogen" && (isAlkyl(item.group.core) || this.low[item.to - 1] === ")") && item.locants.some((l) => /^N/.test(l)) ? { apart: true } : {}) }, item.locants);
        if (out.length > MOST_TREES) throw new OverBudget();
      }
    }
    return out;
  }

  private body(at: number): At<{ group: Group }>[] {
    if (this.low[at] === "(" && !this.words.isotopes(at)) {
      this.reach(at + 1);
      return this.group(at + 1).flatMap((g) => {
        if (this.low[g.end] !== ")" || roleOf(g.group.core) !== "substituent") return [];
        this.reach(g.end + 1);
        return [{ end: g.end + 1, group: g.group }];
      });
    }
    return this.cores(at, false).flatMap((c) => (roleOf(c.core) === "substituent" && !needsGroup(c.core) ? [{ end: c.end, group: { stereo: [], items: [], core: c.core } }] : []));
  }

  /** Whether the ring now read is one of a row of like rings. */
  private inRow = false;
  /** Whether a word without its last vowel may end here: before a bracket, or the place of an ending where it is a ring of a row, "2,2'-bipyridin-6-yl". */
  private cutAt(end: number): boolean {
    return this.low[end] === ")" || (this.inRow && this.low[end] === "-");
  }

  /** A parent with its endings; `lead`: locants may stand before it (the place they had in 1979). */
  private cores(at: number, lead: boolean): At<{ core: Core }>[] {
    const out: At<{ core: Core }>[] = [];
    const heavy = this.words.isotopes(at);
    if (heavy) {
      this.reach(heavy.end);
      for (const c of this.cores(heavy.end, lead)) if (!c.core.isotopes) out.push({ end: c.end, core: { ...c.core, from: at, isotopes: heavy.isotopes } });
      return out;
    }
    const before = lead ? this.words.locants(at) : null;
    const indicated = this.words.hydrogens(at);
    if (indicated) {
      this.reach(indicated.end);
      for (const c of this.cores(indicated.end, lead)) if (canHaveHydro(c.core.base) && !c.core.hydrogens) out.push({ end: c.end, core: { ...c.core, from: at, hydrogens: indicated.locants } });
    }
    for (const f of this.words.said(at)) {
      this.reach(f.end);
      out.push({ end: f.end, core: { from: at, to: f.end, base: { row: f.row }, unsaturated: [], end: null } });
    }
    const hand = this.words.hand(at);
    if (hand) {
      this.reach(hand.end);
      // ("L-(2-2H)alanine": behind the hand, as in biochemical use, P-82.4.2)
      const own = this.words.isotopes(hand.end);
      for (const f of this.words.at(own ? own.end : hand.end, "functional", "prefix"))
        if (f.row.amino && !f.elided && f.row.structure!.includes("@")) out.push({ end: f.end, core: { from: at, to: f.end, base: { row: f.row }, hand: hand.hand, ...(own ? { isotopes: own.isotopes } : {}), unsaturated: [], end: null } });
    }
    out.push(...this.assemblies(at));
    // ("1\u03bb6,2-benzothiazole": a bonding number stands at its atom's place, P-25.6)
    const raised = this.words.bonding(at);
    const which = this.words.isomer(at) ?? (raised && { key: raised.locants.join(), end: raised.end, high: raised.high });
    if (which)
      for (const f of this.words.at(which.end, "parent", "functional", "prefix")) {
        if (!f.row.isomers?.[which.key] || ("high" in which && !f.row.fused)) continue;
        this.reach(f.end);
        const core: Core = { from: at, to: f.end, base: { row: f.row, isomer: which.key }, ...("high" in which ? { high: which.high } : {}), unsaturated: [], end: null };
        if (f.row.fused) out.push(...this.ended(core, f.end, !f.elided));
        else if (!f.elided) out.push({ end: f.end, core });
      }
    // (a side before a steroid's parent is its own atom's, never its ending's: "5alpha-pregnanol" does not have its OH on 5)
    const sided = before?.locants.some((l) => /[\u03b1\u03b2\u03be]$/.test(l));
    if (before) for (const c of this.cores(before.end, false)) if (!(sided && "cage" in c.core.base && c.core.base.cage?.parent)) out.push(...led(c, before, at));
    for (const f of this.words.at(at, "prefix")) {
      if (f.row.handed) continue;
      this.reach(f.end);
      out.push({ end: f.end, core: { from: at, to: f.end, base: { row: f.row }, unsaturated: [], end: null } });
    }
    for (const f of this.words.at(at, "functional", "class")) {
      if (f.row.handed) continue;
      this.reach(f.end);
      const core: Core = { from: at, to: f.end, base: { row: f.row }, unsaturated: [], end: null };
      if (!f.elided) out.push({ end: f.end, core });
      // ("hydrazinecarboxamide": its N is the amide's, P-68.3.1.2.4)
      if (!f.elided && CHARGED_CHAIN.test(f.row.structure ?? "")) out.push(...this.ended({ ...core, base: { row: { ...f.row, also: undefined } } }, f.end, true).flatMap((c) => (c.core.end ? [{ ...c, core: { ...c.core, end: { ...c.core.end, locants: c.core.end.locants ?? (c.core.end.n === 1 ? ["1"] : null) } } }] : [])));
      // ("hydrazinium", "hydrazin-1-ium-2-sulfonate": a chain with a charge, P-73.1.1.2)
      else if (CHARGED_CHAIN.test(f.row.structure ?? "")) for (const e of this.ending(f.end, "ion")) if (onParent(e.ending)) out.push({ end: e.end, core: { ...core, to: e.end, end: e.ending } }, ...this.ended({ ...core, to: e.end, ium: e.ending }, e.end, false));
    }
    const kept = this.words.at(at, "parent");
    for (const f of kept) {
      this.reach(f.end);
      if (f.row.attached) {
        out.push({ end: f.end, core: { from: at, to: f.end, base: { row: f.row }, unsaturated: [], end: { row: FREE, n: 1, locants: null } } });
        continue;
      }
      const core: Core = { from: at, to: f.end, base: { row: f.row }, unsaturated: [], end: null };
      if (f.elided && this.cutAt(f.end)) out.push({ end: f.end, core: { ...core, cut: true } });
      out.push(...this.ended(core, f.end, !f.elided));
    }
    const mixed = this.atoms(at);
    const spiros = [...this.spiros.at(at), ...mixed.filter((m) => !m.high).flatMap((m) => this.spiros.replaced(m.end, m.atoms))];
    for (const { row, end, whole, hydrogens } of [...this.fusions.at(at).map((f) => ({ ...f, hydrogens: undefined })), ...spiros.map((f) => ({ ...f, hydrogens: undefined })), ...this.bridged.at(at)]) {
      this.reach(end);
      const core: Core = { from: at, to: end, base: { row }, unsaturated: [], end: null, ...(hydrogens ? { hydrogens } : {}) };
      if (!whole && this.cutAt(end)) out.push({ end, core: { ...core, cut: true } });
      out.push(...this.ended(core, end, whole));
      // (a double bond of a part that is named without any: "spirobi[bicyclo[2.2.1]heptan]-5-ene", P-31.2.3.3.3)
      if (row.rule === "P-24.5.1" && row.holds?.length) for (const f of this.ending(end, "unsaturated")) out.push(...this.ended({ ...core, to: f.end, unsaturated: [f.ending] }, f.end, this.low[f.end - 1] === "e"));
    }
    const high = this.words.bonding(at);
    // ("1\u03bb6-thiolane": a word that has no need of places has those of such atoms only)
    if (high && high.high.length === high.locants.length)
      for (const c of this.cores(high.end, false)) if (("row" in c.core.base || ("size" in c.core.base && c.core.base.ending)) && !c.core.high && !c.core.hydrogens) out.push({ end: c.end, core: { ...c.core, from: at, high: high.high } });
    // ("\u03bb5-phosphane", "\u03bb6-sulfanylidene": one atom has no place, P-21.1.2.1)
    const alone = this.words.bondingAlone(at);
    if (alone && !kept.length)
      for (const c of this.cores(alone.end, false))
        if ("row" in c.core.base && ONE_ATOM.test(c.core.base.row.structure ?? "") && !c.core.high) out.push({ end: c.end, core: { ...c.core, from: at, high: [["", alone.value]] } });
    const unplaced = this.words.hydrides(at, false).length > 0;
    for (const { atoms, high, end } of mixed)
      for (const f of this.words.at(end, "heteroring")) {
        // (a ring that has a name of its own has that name for the isomer meant without locants: "oxazole")
        if (!fitsRing(f.row, atoms) || (!atoms[0].locants && (kept.some((k) => k.end === f.end) || (unplaced && f.row.word === "an(e)")))) continue;
        this.reach(f.end);
        const core: Core = { from: at, to: f.end, base: { size: f.row.value!, ring: true, atoms, ending: f.row }, ...(high ? { high } : {}), unsaturated: [], end: null };
        if (f.elided && this.cutAt(f.end)) out.push({ end: f.end, core: { ...core, cut: true } });
        out.push(...this.ended(core, f.end, !f.elided));
      }
    for (const start of [{ atoms: [] as Ending[], end: at, high: undefined }, ...mixed]) out.push(...this.carbons(at, start.end, start.atoms, start.high));
    // ("n-hexane", "n-butanol": the chain without a branch, held or with its one group at its end; only read)
    if (this.words.text.as.startsWith("n-", at))
      for (const { core, end } of this.carbons(at, at + 2, [])) {
        if (!("size" in core.base) || core.base.ring || core.base.size < 3 || core.unsaturated.length || (core.end && (core.end.locants || core.end.n > 1))) continue;
        out.push({ end, core: core.end ? { ...core, end: { ...core.end, locants: ["1"] } } : core });
      }
    return out;
  }

  /**
   * Two to six like rings in a row (P-28): where they are joined, how many, and the ring by its name or, in older names, its group's
   * ("bipyridyl", P-28.2.1 (2)); in brackets before an ending, or beside none.
   */
  private assemblies(at: number): At<{ core: Core }>[] {
    const inRow = (from: number) => {
      const before = this.inRow;
      this.inRow = true;
      const found = this.cores(from, false);
      this.inRow = before;
      return found;
    };
    const open = this.low[at] === "(" ? at + 1 : at;
    const indicated = open > at ? this.words.hydrogens(open) : null;
    const from = indicated ? indicated.end : open;
    const list = this.words.junctions(from);
    return this.words.at(list ? list.end : from, "assembly").flatMap((many) => {
      if (list ? list.pairs.length !== many.row.value! - 1 : many.row.value !== 2) return [];
      this.reach(many.end);
      // (a name that begins with a number has a hyphen before it: "2,2'-bi-1,3-thiazole")
      const inner = this.low[many.end] === "(" || this.low[many.end] === "-" ? many.end + 1 : many.end;
      const closes = this.low[many.end] === "(" ? 1 : 0;
      return inRow(inner).flatMap(({ core, end }) => {
        const { base } = core;
        const ring = !("rings" in base) && ("row" in base ? (base.row.kind === "parent" || base.row.kind === "prefix") && ringed(base.row, base.isomer) : base.ring && !base.cage);
        const group = core.end && core.end.row.kind === "valence" && !core.end.row.structure && core.end.n === 1 && !core.end.locants;
        // ("2,2'-bi-1H-benzimidazole": the hydrogen said with the ring's name is on each of them)
        const own = core.hydrogens && !indicated && list && many.row.value === 2 ? [0, 1].flatMap((k) => core.hydrogens!.map((l) => l + "'".repeat(k))) : null;
        if (!ring || core.unsaturated.length || (core.hydrogens && !own) || (core.end && !group) || (closes && this.low[end] !== ")")) return [];
        // (without places only where there is one way: the six of benzene are alike)
        if (!list && !("row" in base && base.row.structure === "*C1=CC=CC=C1")) return [];
        const made = end + closes;
        // (rings named as "ylidene" are joined by a double bond: "1,1'-bi(cyclopentylidene)", P-28.2.1; "ylidyne" joins none)
        const double = !!core.end && core.end.row.value === 2;
        if (core.end && (core.end.row.value! > 2 || (double && (many.row.value !== 2 || !closes)))) return [];
        const now: Core = { from: at, to: made, base: { rings: many.row.value!, junctions: list ? list.pairs : null, ...(double ? { double: true as const } : {}), of: base as One }, unsaturated: [], end: null, ...(indicated ? { hydrogens: indicated.locants } : own ? { hydrogens: own } : {}) };
        if (open === at) return this.ended(now, made, !core.cut);
        return this.low[made] === ")" ? this.ended({ ...now, to: made + 1 }, made + 1, !core.cut) : [];
      });
    });
  }

  /** A chain or ring by its length, from `start`, the atoms in it that are not carbon named before. */
  private carbons(at: number, start: number, atoms: Ending[], high?: [string, number][]): At<{ core: Core }>[] {
    const out: At<{ core: Core }>[] = [];
    const ring = this.words.at(start, "ring")[0];
    if (ring) this.reach(ring.end);
    for (const f of this.words.at(start, "cage")) this.reach(f.end);
    const shapes: { end: number; cage?: Cage }[] = [{ end: ring ? ring.end : start }, ...this.words.cages(start)];
    const lead = atoms.length ? null : beforeParent(this.low, start);
    const steroids = (lead ? this.words.at(lead.end, "stereoparent") : []).flatMap((f) => {
      const { carba } = f.row.lactam ?? {};
      const parent = stereoparentOf(f.row.stereoparent!, [...lead!.changes, ...(carba ? [{ at: carba, el: "C" }] : [])]);
      return parent ? [{ s: { size: parent.els.length, end: f.end }, cage: { size: parent.els.length, bonds: parent.bonds, parent, faces: lead!.faces } as Cage, tail: f.row.tail, own: f.row }] : [];
    });
    const named = atoms.length ? [] : this.words.skeletons(start).map(({ cage, end }) => ({ s: { size: cage.size, end }, cage, tail: undefined, own: undefined }));
    // (a ring of two elements in turn that has a word of its own in use is that one: "cyclotriphosphazene")
    const hydrides = atoms.length || (ring && this.words.at(start, "functional").length) ? [] : this.words.hydrides(shapes[0].end, !!ring).map(({ rows, like, end }) => ({
      s: { size: rows.length, end },
      cage: undefined,
      tail: undefined,
      own: undefined,
      of: { hydride: like ? ("like" as const) : ("turn" as const), atoms: [...new Set(rows)].map((row) => ({ row, n: rows.filter((r) => r === row).length, locants: rows.flatMap((r, i) => (r === row ? [String(i + 1)] : [])) })) },
    }));
    for (const { s, cage, tail, own, of } of [...hydrides, ...[...steroids, ...named, ...shapes.flatMap((x) => this.words.stems(x.end).map((s) => ({ s, cage: x.cage, tail: undefined, own: undefined })))].map((x) => ({ ...x, of: undefined }))]) {
      this.reach(s.end);
      // (the descriptor's numbers and the chain's name say one number of atoms, P-23.2.6.1.4)
      if (cage && cage.size !== s.size) continue;
      const core: Core = { from: at, to: s.end, base: { size: s.size, ring: !!ring || !!cage, atoms, ...(cage ? { cage } : {}), ...of }, ...(high ? { high } : {}), unsaturated: [], end: null, ...(cage ? { onWhole: true as const } : {}) };
      // ("cardanolide", "bufa-20,22-dienolide": the lactone's word is after the ending; "spirostan" has no last e)
      const ended = (c: Core, end: number, whole: boolean) => {
        if (!tail) return this.ended(c, end, whole);
        return this.low.startsWith(tail, end) ? [{ end: end + tail.length, core: { ...c, to: end + tail.length } }] : [];
      };
      // ("penam", "3-cephem": whole words, the double bond in them)
      if (own?.lactam) {
        const { double } = own.lactam;
        out.push(...this.ended({ ...core, onWhole: true, unsaturated: double ? [{ row: ENE, n: 1, locants: [double] }] : [] }, s.end, true));
        continue;
      }
      const before = out.length;
      // ("ergoline-8-carboxylic acid", "strychnidin-10-one"; "morphinan" has no e to lose, before "ol" and "diol" alike)
      if (tail === "e") out.push(...(this.low[s.end] === "e" ? this.ended({ ...core, to: s.end + 1, onWhole: true }, s.end + 1, true) : this.ended({ ...core, onWhole: true }, s.end, false)));
      if (tail === "" && /^an(?![a-z])/.test(this.low.slice(s.end))) for (const whole of [true, false]) out.push(...this.ended({ ...core, to: s.end + 2, onWhole: true }, s.end + 2, whole));
      if (tail === "" && /^an(?![a-z])/.test(this.low.slice(s.end))) out.push({ end: s.end + 2, core: { ...core, to: s.end + 2, onWhole: true } });
      // ("methylium" is contracted as "methyl" is, P-73.2.2.1.1)
      for (const v of cage?.parent || of ? [] : [...this.words.at(s.end, "valence"), ...this.words.at(s.end, "ion").filter((f) => f.row.value === 0)]) {
        // (only the four smallest chains are contracted with oxygen, P-63.2.2.2; "octadecoxy" is only read, and can be no other group)
        if (v.row.structure && (ring || cage || atoms.length)) continue;
        this.reach(v.end);
        out.push({ end: v.end, core: { ...core, to: v.end, end: { row: v.row, n: 1, locants: null } } });
      }
      // ("bicyclo[2.2.1]hept-2-yl", "1,4,7-triazacyclododec-9-yl", "pent-2-yl": the older form, "ane" left out before a place too; only read)
      for (const e of of ? [] : this.ending(s.end, "valence")) if (e.ending.locants && !e.ending.row.structure) out.push({ end: e.end, core: { ...core, to: e.end, end: e.ending } });
      for (const a of this.words.at(s.end, "saturated")) {
        this.reach(a.end);
        // ("[1,1'-bi(cyclohexan)]-1-ol": the vowel left out is the ending's beyond the bracket)
        if (a.elided && this.cutAt(a.end)) out.push({ end: a.end, core: { ...core, to: a.end, cut: true } });
        out.push(...ended({ ...core, to: a.end, onWhole: true }, a.end, !a.elided));
      }
      const from = [s.end, ...this.words.at(s.end, "joiner").map((j) => j.end)];
      for (const first of from.flatMap((p) => this.ending(p, "unsaturated"))) {
        const one = { ...core, to: first.end, unsaturated: [first.ending] };
        out.push(...ended(one, first.end, this.low[first.end - 1] === "e"));
        // ("prop-2-enoxy", "hex-1-enoxy": only read)
        if (!ring && !cage && !atoms.length) for (const v of this.words.at(first.end, "valence")) if (v.row.structure) out.push({ end: v.end, core: { ...one, to: v.end, end: { row: v.row, n: 1, locants: null } } });
        if (first.ending.row.value !== 2) continue;
        for (const second of this.ending(first.end, "unsaturated"))
          if (second.ending.row.value === 3) out.push(...this.ended({ ...one, to: second.end, unsaturated: [first.ending, second.ending] }, second.end, this.low[second.end - 1] === "e"));
      }
      // ("prostanoic acid", "prost-5-enoate")
      if (own?.acidAt) for (const o of out.slice(before)) if (o.core.end?.row.at === "end" && !o.core.end.locants && o.core.end.n === 1) o.core = { ...o.core, end: { ...o.core.end, locants: [own.acidAt] } };
    }
    return out;
  }

  /** A parent as it stands (`whole`: its last vowel is there), and with each suffix or free valence that follows it. */
  private ended(core: Core, at: number, whole: boolean): At<{ core: Core }>[] {
    const phenyls = "row" in core.base && AS_PHENYLS.test(core.base.row.word);
    const out = this.ending(at, "suffix", "ester", "valence", "acyl", "ion").flatMap((e) => (e.ending.row.kind === "valence" && (e.ending.row.structure || (phenyls && e.ending.row.value === 1 && !e.ending.locants)) ? [] : [{ end: e.end, core: { ...core, to: e.end, end: e.ending } }]));
    const charged = core.ium || !CHARGED.test(this.low) ? [] : this.ending(at, "ion").flatMap((e) => {
      const more = onParent(e.ending) || hydronGone(e.ending) ? this.ended({ ...core, to: e.end, ium: e.ending }, e.end, false) : [];
      return onParent(e.ending) ? more : more.filter((m) => m.core.end?.row.kind === "valence");
    });
    return [...(whole ? [{ end: at, core }] : []), ...out, ...charged];
  }

  /** An ending with isotopes of its own, "ethan(2H)ol", and several alike, "cyclohexane-1,1-di[(14C)carboxylic acid]" (P-82.2.1, P-82.2.2.2). */
  private heavyEnding(from: number, locants: string[] | null, kinds: Row["kind"][]): At<{ ending: Ending }>[] {
    return [{ n: 1, end: from }, ...this.words.times(from).flatMap((t) => (this.low[t.end] === "(" ? [{ n: t.n, end: t.end + 1 }] : []))].flatMap(({ n, end }) => {
      const heavy = this.words.isotopes(end);
      if (!heavy || heavy.isotopes.some((i) => i.locants.length) || (locants && locants.length !== n)) return [];
      return this.words.at(heavy.end, ...kinds).flatMap((f) => {
        this.reach(f.end);
        if (!f.row.structure || (n > 1 && this.low[f.end] !== ")")) return [];
        return [{ end: n > 1 ? f.end + 1 : f.end, ending: { row: f.row, n, locants, isotopes: heavy.isotopes } }];
      });
    });
  }

  private ending(at: number, ...kinds: Row["kind"][]): At<{ ending: Ending }>[] {
    const list = this.low[at] === "-" ? this.words.locants(at + 1) : null;
    if (list) this.reach(list.end);
    const from = list ? list.end : at;
    const heavy = this.heavyEnding(from, list?.locants ?? null, kinds);
    if (heavy.length) return heavy;
    return [{ n: 1, end: from }, ...this.words.times(from)].flatMap((t) =>
      // (the number of an ion's ending has brackets after it: "bis(aminium)", P-73.1.2.1, and that of one which "di" makes another: "bis(thioic acid)", P-65.1.5.1; one that begins with a number of its own has them alone too: "hexane(dithioic acid)", P-13.2.2.2)
      [...this.words.at(t.end, ...kinds).filter((f) => t.n === 1 || (!this.words.at(from, ...kinds).some((w) => w.end === f.end) && !(f.row.apart && /-acid$/.test(f.row.word)))), ...(this.low[t.end] === "(" ? this.words.at(t.end + 1, "ion", ...kinds).filter((f) => (t.n > 1 ? f.row.kind === "ion" || f.row.apart : f.row.enclosed)).flatMap((f) => (this.low[f.end] === ")" ? [{ ...f, end: f.end + 1 }] : [])) : [])].flatMap((f) => {
        this.reach(f.end);
        return (f.row.only && f.row.only !== t.n) || (list && list.locants.length !== t.n) ? [] : [{ end: f.end, ending: { row: f.row, n: t.n, locants: list ? list.locants : null, ...(list?.added.length ? { added: list.added } : {}) } }];
      }),
    );
  }
}

/** Whether an ending puts a positive charge on an atom of the parent: "ium", "ylium"; and a name with more after one. */
export const onParent = ({ row }: Ending): boolean => row.kind === "ion" && !row.structure && row.value !== -1;
/** ... and a negative one, a hydron gone from an atom of the parent: "ide". */
export const hydronGone = ({ row }: Ending): boolean => row.kind === "ion" && !row.structure && row.value === -1;
const CHARGED_CHAIN = /^NN$/;
/** One atom that is not carbon, a parent or a group. */
const ONE_ATOM = /^\*?=?(?:[NPSOBI]|Cl|Br|\[(?!C\b|CH)[A-Z][a-z]?(?:H\d?)?\])$/;
const CHARGED = /ium(?![\s)]|$)|-id(?=-\d)/;

/** Whether a row is a ring to join to others like it: not a word of several compounds without which one ("tolyl", "xylenol"). */
function ringed(row: Row, isomer?: string): boolean {
  // (of its isomers there may be one alone: "benzimidazole")
  const only = row.structure || isomer || row.skeleton || row.late ? [] : structuresOf(row);
  if (!row.structure && !isomer && !row.skeleton && only.length !== 1) return false;
  const f = fragmentOf(row, isomer ? row.isomers![isomer] : only[0]);
  return f.bonds.length >= f.atoms.length;
}

const ENE = PARENTS.find((r) => r.kind === "unsaturated" && r.value === 2)!;
const FREE = FREE_VALENCES.find((r) => r.value === 1 && !r.structure)!;
const canHaveHydro = (b: Base): boolean => ("rings" in b ? true : "row" in b ? !!b.row.mancude : !!b.ending && !b.ending.full);

/** Whether a ring's ending is the one for the atoms named before it (table 2.5); a ring of six with one nitrogen or oxygen is never named so (P-22.2.2.1.1). */
function fitsRing(ending: Row, atoms: Ending[]): boolean {
  const els = atoms.map((a) => fragmentOf(a.row).atoms[0].el);
  const nitrogen = els.includes("N") ? (els.every((e) => e === "N") ? "alone" : "some") : "none";
  const asked = ending.nitrogen;
  if (asked === "alone" ? nitrogen !== "alone" : asked === "not alone" ? nitrogen === "alone" : asked === "some" ? nitrogen === "none" : asked === "none" && nitrogen !== "none") return false;
  if (ending.last && !ending.last.includes(els[els.length - 1])) return false;
  // ("borazine" is the ring of three borons and three nitrogens; a ring with one of each has its nitrogen said first, P-22.2.2.1.3)
  if (ending.value === 6 && !ending.full && els.join() === "B,N" && atoms.every((a) => a.n === 1 && !a.locants)) return false;
  return !(ending.value === 6 && !ending.full && atoms.length === 1 && atoms[0].n === 1 && /^[NO]$/.test(els[0]));
}

/** Two or more free valences, each for a single bond: "ethane-1,2-diyl". */
/** The most words and groups in a row on one end of a centre: "iminobenzene-3,1-diylcarbonylimino(4-methylbenzene-3,1-diyl)carbonylimino" has six. */
const MOST_JOINTS = 8;
const severalFree = (c: Core): boolean => !!c.end && c.end.row.kind === "valence" && c.end.row.value === 1 && !c.end.row.structure && c.end.n > 1;
/** One carbon or nitrogen with two free valences, named as if both went to one atom: "(phenylmethylene)", "(1-methylethylidene)", "(ethylimino)". Between like parents each holds one of them (P-15.3.1.2.1.2). */
const twiceFree = ({ base, end }: Core): boolean => (end ? end.row.kind === "valence" && end.row.value === 2 && !end.row.structure && end.n === 1 : "row" in base && /^\*=[CN](?!#)/.test(base.row.structure ?? ""));
/** Whether a word is an acyl group's, a kept one or one made by its ending; not the group held by the nitrogen of its amide. */
/** A group by an open chain of carbon and hydrogen, whatever is on it: "methyl", "isopropyl", "allyl". */
export const isAlkyl = ({ base, end }: Core): boolean => (!end || (end.row.kind === "valence" && !end.row.structure)) && ("size" in base ? !base.ring && !base.atoms.length : "row" in base && /^\*C[C()=#/\\]*$/.test((base.isomer ? base.row.isomers![base.isomer] : base.row.structure) ?? ""));
/** "phenyl" by itself, and a group on places that are its own. */
export const isPhenyl = ({ base, end }: Core): boolean => !end && "row" in base && base.row.structure === "*C1=CC=CC=C1";
/** Phenyl, or a group that ends in one: what stands before "benzyl", "benzylidene", "phenoxy", "anilino" and "benzoyl" has its places on that ring (P-29.6.2.1). */
const endsInPhenyl = ({ base, end }: Core): boolean => !end && "row" in base && /^\*(?:=?C|C\(=O\)|[ON])?C1=CC=CC=C1$/.test(base.row.structure ?? "");
export const rowOnPhenyl = ({ core, loose }: Group): boolean => (loose === "row" || loose === "acyl") && endsInPhenyl(core);
export const onRing = ({ locants, bridge }: Item): boolean => !!locants?.length && !bridge && locants.every((l) => /^[2-6]$/.test(l));
export const acylWord = ({ base, end }: Core): boolean => (end ? end.row.kind === "acyl" && !/(?:^|[^=])N/.test(end.row.structure!) : "row" in base && !!base.row.acyl);
/** Whether a group is a chain's on a sulfonyl or sulfinyl group: what stands right before "methylsulfonyl" is on its carbon, as before an acyl word. */
const onSulfur = ({ core, items }: Group): boolean => "row" in core.base && needsGroup(core) && /^\*S\(?=O/.test(core.base.row.structure ?? "") && items.length === 1 && items[0].group !== "acid hydrogen" && "size" in items[0].group.core.base && !items[0].group.core.base.ring && !items[0].group.items.length;
/** "Methoxyimino", "hydroxyimino", "aminooxyimino": one group, =N-O-R (P-68.3.1.1.2), never one group and "imino" beside each other. */
const oxyImino = (item: Item, next: Item): boolean =>
  item.group !== "acid hydrogen" && next.group !== "acid hydrogen" && !next.group.items.length && "row" in next.group.core.base && !next.group.core.end && next.group.core.base.row.structure === "*=N" && onOxygen(item.group.core);
const onOxygen = ({ base, end }: Core): boolean => /^\*O(?!O)/.test((end ? end.row.structure : "row" in base ? base.row.structure : "") ?? "");
/**
 * The configuration said before a name. Where its places are none of the word at the end, and that word has one group only, they are that group's:
 * "(9Z)-octadec-9-enoyloxy", the older way to write "[(9Z)-octadec-9-enoyl]oxy" (P-91.2.1.1).
 */
function signed(group: Group, marks: Stereo[]): Group {
  const { core, items } = group;
  const row = "row" in core.base && !core.end ? core.base.row : null;
  const [one] = items;
  const within = row?.kind === "prefix" && items.length === 1 && one.n === 1 && one.group !== "acid hydrogen" && !one.group.stereo.length && /^\*(O|S|N|C=O)$/.test(row.structure ?? "");
  if (!within || !marks.length || marks.some((m) => "word" in m || !m.locant || row.locants?.includes(m.locant))) return { ...group, stereo: [...marks, ...group.stereo] };
  return { ...group, items: [{ ...one, group: { ...(one.group as Group), stereo: marks } }] };
}
const ORGANYL_AZO = /^\*N=N$/;
const SULFONIMIDOYL = /^\*S\(=O\)=N$/;
const heldByCarbon = (group: Item["group"]): boolean => typeof group !== "string" && (!("row" in group.core.base) || !/^\*=?(?:[^C=]|Cl)/.test(group.core.base.row.structure ?? ""));
const needsGroup = (c: Core): boolean => "row" in c.base && !!c.base.row.needs;
const needy = (cores: At<{ core: Core }>[]) => cores.filter((c) => needsGroup(c.core));

/** Locants before the parent belong to the first of its endings that has none, and the hydrogen added beside them: "2(1H)-quinolinone". */
function led({ core, end }: At<{ core: Core }>, { locants, added }: { locants: string[]; added: string[] }, from: number): At<{ core: Core }>[] {
  const fits = (e: Ending) => !e.locants && e.n === locants.length;
  const k = core.unsaturated.findIndex((e) => !e.locants);
  if (k >= 0) {
    if (!fits(core.unsaturated[k])) return [];
    return [{ end, core: { ...core, from, unsaturated: core.unsaturated.map((e, i) => (i === k ? { ...e, locants } : e)) } }];
  }
  return core.end && fits(core.end) ? [{ end, core: { ...core, from, end: { ...core.end, locants, ...(added.length ? { added } : {}) } } }] : [];
}
