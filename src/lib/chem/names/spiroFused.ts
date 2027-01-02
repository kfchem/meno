/**
 * Rings that share one atom, at least one of them a ring system with a name of its own: "spiro[fluorene-9,9'-xanthene]" (P-24.5.1), two alike
 * "9,9'-spirobi[fluorene]" (P-24.3.1), and more of them one after the other or about one (P-24.6, P-24.7.1). Each ring is read as it is
 * alone; the later ones have primes. Double bonds are set when the whole is there (P-24.3.2): what a ring holds without one is `holds`. The
 * older forms give a ring its hydrogen in its own name too: "spiro[isobenzofuran-1(3H),9'-[9H]xanthene]".
 */
import type { Core } from "./grammar";
import * as say from "./refusals";
import { arrangements, bondsOf, HYDRO } from "./rings";
import { fragmentOf, rowOfFusion, structuresOf, type Row } from "./table";
import { SPIROBI } from "./table/fusion";
import { TABLE } from "./table/index";
import type { Words } from "./words";

/** A ring or a ring system by its places; `holds`: those without a double bond. */
type Part = { els: string[]; locants: string[]; bonds: { a: number; b: number }[]; holds: string[] };
type Found = { row: Row; end: number; whole: boolean };
type Ring = { part: Part; end: number; whole: boolean };
/** A spiro atom: its place in a ring that is there, and in the next one. */
type Joint = { on: string; of: string; holds: string[] };

const WORDS = TABLE.filter((r) => r.spiro);
const PLACE = "(\\d+[a-z]?)('*)(?:\\((\\d+[a-z]?'*)h\\))?";
const JOINT = new RegExp(`${PLACE},${PLACE}-`, "y");
const ALIKE_ALONE = new RegExp(SPIROBI, "y");
const OWN_HYDROGEN = /\((\d+[a-z]?)h\)-?/y;
const OWN_PLACES = /\((\d+(?:,\d+)*)\)/y;
const ALIKE = new RegExp(`${PLACE},${PLACE}-${SPIROBI}`, "y");

/** What two rings can share: an atom with four bonds, or N, P and As as a cation (P-73.3.1, P-73.4); that they have a charge is seen when the whole is put together. */
const SHARED: ReadonlySet<string> = new Set(["C", "Si", "Ge", "Sn", "Pb", "N", "P", "As"]);

const match = (re: RegExp, text: string, at: number) => ((re.lastIndex = at), re.exec(text));
const jointOf = (m: RegExpExecArray): Joint => ({ on: m[1] + m[2], of: m[4] + m[5], holds: [m[3], m[6]].filter(Boolean) });

export class Spiros {
  /** Why rings that are said to share an atom are not read, the first of them. */
  why: { said: string; at: number; to: number } | null = null;
  constructor(
    private readonly words: () => Words,
    private readonly cores: (at: number) => { end: number; core: Core }[],
  ) {}

  at(place: number): Found[] {
    const { low } = this.words().text;
    const alike = match(ALIKE, low, place);
    if (alike) {
      const from = place + alike[0].length;
      const closed = low[from] === "(";
      return this.rings(closed ? from + 1 : from).flatMap((r) => (closed && low[r.end] !== ")" ? [] : this.made(place, [r, r], [jointOf(alike)], closed ? r.end + 1 : r.end)));
    }
    const alone = match(ALIKE_ALONE, low, place);
    if (alone) {
      const from = place + alone[0].length;
      const closed = low[from] === "(";
      return this.rings(closed ? from + 1 : from).flatMap((r) => {
        const own = onlyPlace(r.part);
        return !own || (closed && low[r.end] !== ")") ? [] : this.made(place, [r, r], [{ on: own, of: `${own}'`, holds: [] }], closed ? r.end + 1 : r.end);
      });
    }
    return WORDS.filter((w) => low.startsWith(`${w.word}(`, place)).flatMap((w) => this.more(place, w.value!, this.rings(place + w.word.length + 1).map((r) => ({ rings: [r], joints: [] }))));
  }

  /** The same with atoms in place of carbon before the whole, "3-thiaspiro[bicyclo[2.2.2]octane-2,9'-fluorene]" (P-24.3.4, P-24.5.2), each at a place of a ring that is named as a hydrocarbon. */
  replaced(place: number, atoms: readonly { row: Row; n: number; locants?: string[] | null }[]): Found[] {
    const { low, as } = this.words().text;
    const put = new Map(atoms.flatMap((a) => (a.locants ?? []).map((l) => [l, fragmentOf(a.row).atoms[0].el] as const)));
    if (!put.size || put.size !== atoms.reduce((n, a) => n + a.n, 0)) return [];
    return this.at(low[place] === "-" ? place + 1 : place).flatMap(({ row, end, whole }) => {
      const f = fragmentOf(row);
      const fits = [...put].every(([l, el]) => {
        const i = f.atoms.findIndex((a) => a.locant === l);
        return i >= 0 && f.atoms[i].el === "C" && row.holds!.includes(l) && f.bonds.filter((b) => b.a === i || b.b === i).length <= bondsOf(el);
      });
      if (!fits) return [];
      const skeleton = { ...f, atoms: f.atoms.map((a) => ({ ...a, el: put.get(a.locant) ?? a.el })) };
      return [{ row: rowOfFusion([...put].join() + as.slice(place, end), skeleton, { rule: "P-24.5.1", holds: row.holds!.filter((l) => bondsOf(put.get(l) ?? "C") > 2) }), end, whole }];
    });
  }

  /** The rings of a name in its brackets, one after the other, to the last of `n`. */
  private more(place: number, n: number, begun: { rings: Ring[]; joints: Joint[] }[]): Found[] {
    const { low } = this.words().text;
    return begun.flatMap(({ rings, joints }) => {
      const { end } = rings[rings.length - 1];
      if (rings.length === n) return low[end] === ")" ? this.made(place, rings, joints, end + 1) : [];
      const m = low[end] === "-" ? match(JOINT, low, end + 1) : null;
      return m ? this.more(place, n, this.rings(end + 1 + m[0].length).map((r) => ({ rings: [...rings, r], joints: [...joints, jointOf(m)] }))) : [];
    });
  }

  private rings(at: number): Ring[] {
    const { low } = this.words().text;
    const own = match(OWN_HYDROGEN, low, at);
    // (the places of a ring's own atoms are in brackets here, P-24.5.3)
    const places = match(OWN_PLACES, low, at);
    const inside = places ? this.cores(at + places[0].length).flatMap((c) => withPlaces(c, places[1])) : [];
    const plain = [...this.cores(at), ...inside].flatMap((c) => partsOf(c.core).map((part) => ({ part, end: c.end, whole: !c.core.cut })));
    // (hydrogen by pairs in the ring's own name, "2,3-dihydronaphthalene": those places hold no double bond, P-31.1.4.2.4)
    const by = this.words().locants(at);
    const pairs = by && !by.added.length ? this.words().numerals(by.end).filter((n) => n.value === by.locants.length && n.value % 2 === 0 && low.startsWith(HYDRO, n.end)) : [];
    for (const { end } of pairs) {
      const after = end + HYDRO.length;
      plain.push(...this.rings(low[after] === "-" ? after + 1 : after).flatMap((r) => (by!.locants.some((l) => r.part.holds.includes(l) || !r.part.locants.includes(l)) ? [] : [{ ...r, part: { ...r.part, holds: [...r.part.holds, ...by!.locants] } }])));
    }
    return own ? [...plain, ...this.rings(at + own[0].length).map((r) => ({ ...r, part: { ...r.part, holds: [...r.part.holds, own[1]] } }))] : plain;
  }

  /** The rings put together, the k-th with k primes at its places. */
  private made(place: number, rings: Ring[], joints: Joint[], end: number): Found[] {
    const name = this.words().text.as.slice(place, end);
    const whole: Part = { els: [], locants: [], bonds: [], holds: joints.flatMap((j) => j.holds) };
    for (const [k, { part }] of rings.entries()) {
      const primes = "'".repeat(k);
      const joint = k ? joints[k - 1] : null;
      const on = joint ? whole.locants.indexOf(joint.on) : -1;
      const of = joint ? part.locants.findIndex((l) => l + primes === joint.of) : -1;
      const near = (p: Part, i: number) => p.bonds.filter((b) => b.a === i || b.b === i).length;
      if (joint && (on < 0 || of < 0 || whole.els[on] !== part.els[of] || near(whole, on) + near(part, of) !== 4 || !SHARED.has(part.els[of]))) {
        this.why = this.why ?? { said: say.spiroUnfit(`${joint.on},${joint.of}`, name), at: place, to: end };
        return [];
      }
      const at = part.els.map((el, i) => (i === of ? on : whole.els.push(el) - 1));
      part.locants.forEach((l, i) => i !== of && whole.locants.push(l + primes));
      // (the spiro atom has its place in each ring: the one in the ring before is kept)
      whole.bonds.push(...part.bonds.map((b) => ({ a: at[b.a], b: at[b.b] })));
      whole.holds.push(...part.holds.map((l) => l + primes));
    }
    const holds = whole.holds.filter((l) => whole.locants.includes(l) && !joints.some((j) => j.on === l));
    const skeleton = { atoms: whole.els.map((el, i) => ({ el, charge: 0, h: 0, locant: whole.locants[i] })), bonds: whole.bonds.map((b) => ({ ...b, order: 1 })), joins: [] };
    return [{ row: rowOfFusion(name, skeleton, { rule: "P-24.5.1", holds }), end, whole: rings[rings.length - 1].whole }];
  }
}

/**
 * The place two such rings share where a name gives none, "spirobifluorene": the one carbon between two atoms where rings
 * meet. Any other could be joined at more places than one.
 */
function onlyPlace(p: Part): string | null {
  const near = p.els.map((_, i) => p.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])));
  const free = p.locants.filter((_, i) => p.els[i] === "C" && near[i].length === 2 && near[i].every((n) => near[n].length > 2));
  return free.length === 1 ? free[0] : null;
}

/** A ring with the places of its atoms that stood before it. */
function withPlaces<C extends { core: Core }>(c: C, key: string): C[] {
  const { base } = c.core;
  if ("rings" in base) return [];
  if ("row" in base) return !base.isomer && base.row.isomers?.[key] ? [{ ...c, core: { ...c.core, base: { ...base, isomer: key } } }] : [];
  const at = key.split(",");
  if (base.atoms.some((a) => a.locants) || base.atoms.reduce((n, a) => n + a.n, 0) !== at.length) return [];
  let from = 0;
  const atoms = base.atoms.map((a) => ({ ...a, locants: at.slice(from, (from += a.n)) }));
  return [{ ...c, core: { ...c.core, base: { ...base, atoms } } }];
}

/** The two ends of a double bond by its place: "9(13)", or the lower alone where the other is the next (P-31.1.4.1). */
const doubledAt = (l: string, size: number) => /^(\d+)\((\d+)\)$/.exec(l)?.slice(1) ?? [l, String((Number(l) % size) + 1)];
const joins = (bonds: Part["bonds"], a: string, b: string) => bonds.some((x) => (x.a === Number(a) - 1 && x.b === Number(b) - 1) || (x.b === Number(a) - 1 && x.a === Number(b) - 1));

/** A ring by its name alone, nothing on it; a name that several rings have gives each. */
function partsOf(core: Core): Part[] {
  const { base } = core;
  if ("rings" in base || core.end || core.high || core.hand) return [];
  const stated = core.hydrogens ?? [];
  if ("row" in base) {
    const { row, isomer } = base;
    if (row.kind !== "parent" || row.attached || row.stereoparent) return [];
    return (isomer ? [row.isomers![isomer]] : row.mancude && row.structure ? [row.structure] : structuresOf(row)).flatMap((s) => {
      const f = fragmentOf(row, s);
      if (f.joins.length || f.atoms.some((a) => a.charge || !/^\d+[a-z]?(?:\^\d+)?$/.test(a.locant))) return [];
      const single = f.atoms.flatMap((a, i) => (f.bonds.some((b) => b.order !== 1 && (b.a === i || b.b === i)) ? [] : [a.locant]));
      return [{ els: f.atoms.map((a) => a.el), locants: f.atoms.map((a) => a.locant), bonds: f.bonds, holds: [...stated, ...(row.mancude ? (row.holds ?? []) : single)] }];
    });
  }
  const { size, atoms, ending, cage } = base;
  if (!(base.ring || cage) || cage?.parent) return [];
  const others = atoms.flatMap((a) => Array.from({ length: a.n }, () => fragmentOf(a.row).atoms[0].el));
  const places = atoms.flatMap((a) => a.locants ?? []).map(Number);
  let els = Array.from({ length: size }, () => "C");
  if (places.length) places.forEach((n, i) => (els[n - 1] = others[i]));
  else if (others.length) {
    const ways = cage ? [] : arrangements(size, others);
    if (ways.length !== 1) return [];
    els = ways[0];
  }
  if (els.length !== size || (places.length && places.length !== others.length)) return [];
  const locants = els.map((_, i) => String(i + 1));
  // (the double bonds of a ring that says each: "cyclohexa-2,5-diene"; the free atoms of a row pair one way only)
  if (core.unsaturated.some((e) => e.row.value !== 2 || (!e.locants && e.n > 1))) return [];
  const doubled = core.unsaturated.flatMap((e) => e.locants ?? ["1"]).flatMap((l) => doubledAt(l, size));
  if (new Set(doubled).size !== doubled.length || (cage && doubled.some((l, i) => i % 2 && !joins(cage.bonds, doubled[i - 1], l)))) return [];
  const full = !ending || ending.full;
  return [{ els, locants, bonds: cage ? cage.bonds : els.map((_, i) => ({ a: i, b: (i + 1) % size })), holds: [...stated, ...(full ? locants.filter((l) => !doubled.includes(l)) : [])] }];
}
