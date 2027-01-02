/**
 * Names of two words, the second saying what is made from the compound of the first: the oxime and the hydrazones of a ketone or an aldehyde
 * (P-68.3.1), an oxide (P-62.5, P-63.5), its places given or not ("thiane 1,1-dioxide"), the anhydride of an acid or of two (P-65.7), an ester after its acid ("acetic acid ethyl ester") or
 * after its alcohol ("ethane-1,2-diol diacetate"), the ring a boronic acid makes with a diol ("phenylboronic acid pinacol ester"), an acetal (P-66.6.5.1.1), a hydrate (P-14.8.2). The compound is read by its own name, then changed; where
 * it has no one place for the change, the reading stops.
 */
import { ketalsAt, placedEstersAt, type Ketals } from "./ketals";
import { steroidSaid } from "./steroidNames";
import { STEROIDS_ONLY } from "./table/stereoparents";
import { alkaloidSaid } from "./alkaloids";
import { ACIDS_SAID, ALCOHOLS_ACIDS, ALKYL_CARBONATE, GAMMA_LACTONE, ON_ALCOHOL } from "./table/ketals";
import { cipLabels } from "../cip";
import { dianhydrideSaid, dihalideOf, dihalideSaid, sameLetters } from "./acylPairs";
import { identity, symmetryOrbits, type IdentityInput } from "../identity";
import { NotBuilt, type Piece } from "./build";
import { benzenes } from "./rings";
import * as say from "./refusals";
import { beside, structureOf } from "./salts";
import { fragmentOf, type Row } from "./table";
import { DIACYL } from "./table/acylWords";
import { ACID_SIDES, AMIDE_OF, ENDS_IN_ACID, GREEK_LETTERS, HALIDE_OF, ON_GROUPS, TWO_SIDED } from "./table/amino";
import { ALCOHOL, ANHYDRIDE, ANHYDRIDES, ENDS_TODAY, ESTER, HALF_HYDRATES, HYDRATE, HYDROXAMIC, isAcetal, MADE_WITH, MONOHYDRATE, N_OXIDE, OXIDE, PINACOL_ESTER } from "./table/everyday";
import { MENTHANE_KETONES } from "./table/naturalNames";
import { textOf, Words } from "./words";

type Stop = { said: string; at: number; to: number };
type Read = { ways: IdentityInput[] } | { stopped: Stop };

const near = (m: IdentityInput, i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
const all = (m: IdentityInput, is: (i: number) => boolean) => m.atoms.flatMap((_, i) => (is(i) ? [i] : []));
const added = (m: IdentityInput, atoms: IdentityInput["atoms"], bonds: IdentityInput["bonds"]): IdentityInput => ({ ...m, atoms: [...m.atoms, ...atoms], bonds: [...m.bonds, ...bonds] });
const only = <T>(list: T[]): T | null => (list.length === 1 ? list[0] : null);

/** The oxygen of the one ketone or aldehyde. */
const carbonyl = (m: IdentityInput) => only(carbonyls(m));
/** The oxygens of its ketones and aldehydes. */
const carbonyls = (m: IdentityInput) =>
  all(m, (i) => m.atoms[i].el === "O" && near(m, i).some((n) => n.order === 2 && m.atoms[n.to].el === "C" && near(m, n.to).every((x) => x.to === i || (m.atoms[x.to].el === "C" && x.order === 1))));

/** The oxygen of a ketone or an aldehyde given up for the nitrogen of `row`. */
function onCarbonyl(m: IdentityInput, row: Row): IdentityInput | null {
  const o = carbonyl(m);
  if (o == null) return null;
  const f = fragmentOf(row);
  const first = f.joins[0].atom;
  const at = (i: number) => (i === first ? o : m.atoms.length + (i < first ? i : i - 1));
  const made = f.atoms.map(({ el, h, charge }) => ({ el, hs: h, ...(charge ? { charge } : {}) }));
  return { ...m, atoms: [...m.atoms.map((a, i) => (i === o ? made[first] : a)), ...made.filter((_, i) => i !== first)], bonds: [...m.bonds, ...f.bonds.map((b) => ({ a: at(b.a), b: at(b.b), order: b.order }))] };
}

/** A name with an older end, read as it is said today; a hydroxamic acid, by its amide. Null where the name has no such end. */
function saidToday(name: string, read: (text: string) => Read): Read | null {
  const stopped = (r: Read): Read => ("stopped" in r ? { stopped: { said: r.stopped.said, at: 0, to: name.length } } : r);
  for (const [end, ...today] of ENDS_TODAY) {
    const at = name.search(new RegExp(`${end}$`, "i"));
    if (at < 1) continue;
    const reads = today.map((t) => read(name.slice(0, at) + t));
    return stopped(reads.find((r) => "ways" in r) ?? reads[0]);
  }
  for (const [end, amide] of HYDROXAMIC) {
    const at = name.search(new RegExp(`${end}$`, "i"));
    if (at < 1) continue;
    const base = read(name.slice(0, at) + amide);
    if ("stopped" in base) return stopped(base);
    // (a group said without "N-" is the acid's first: "phenylacetohydroxamic acid")
    const free = (m: IdentityInput) => m.atoms.some((a) => a.el === "N" && a.hs === 2);
    const ways = [...base.ways.filter(free), ...base.ways.filter((m) => !free(m))].flatMap((m) => {
      const n = only(all(m, (i) => m.atoms[i].el === "N" && !!m.atoms[i].hs && near(m, i).some((x) => near(m, x.to).some((y) => y.order === 2 && m.atoms[y.to].el === "O"))));
      return n == null ? [] : [added({ ...m, atoms: m.atoms.map((a, i) => (i === n ? { ...a, hs: a.hs! - 1 } : a)) }, [{ el: "O", hs: 1 }], [{ a: n, b: m.atoms.length, order: 1 }])];
    });
    return ways.length ? { ways: once(ways) } : { stopped: { said: say.noDerivative(name.slice(at), name.slice(0, at)), at, to: name.length } };
  }
  return null;
}

/** The structures of an acid's two OH each on an N, "butanedioyl", "(benzene-1,4-dicarbonyl)", or of another group of two ends, as its name stands before "bis(hydroxylamine)" (P-68.3.1.1.1.2). */
function onTwoOxygens(group: string, read: (text: string) => Read): IdentityInput[] {
  const bare = /^[([{](.+)[)\]}]$/.exec(group)?.[1] ?? group;
  const end = DIACYL.find(([, acyl]) => bare.toLowerCase().endsWith(acyl));
  const made = read(end ? `${bare.slice(0, -end[1].length)}${end[0]}` : `O,O'-${group}bis(hydroxylamine)`);
  if ("stopped" in made) return [];
  if (!end) return made.ways;
  return made.ways.flatMap((m) => {
    const on = acidic(m);
    return on.length !== 2 ? [] : [added({ ...m, atoms: m.atoms.map((a, i) => (on.includes(i) ? { ...a, hs: 0 } : a)) }, on.map(() => ({ el: "N", hs: 2 })), on.map((a, k) => ({ a, b: m.atoms.length + k, order: 1 })))];
  });
}

/**
 * Two oximes: both of one compound, "butane-2,3-dione dioxime", "pentane-2,4-dione bis(O-phenyloxime)" (P-68.3.1.1.2), or of two alike on one group,
 * "propan-2-one O,O'-butanedioyldioxime", as in "O,O'-(ethane-1,2-diyl)bis(hydroxylamine)" (P-68.3.1.1.1.2).
 */
function twoOximes(name: string, read: (text: string) => Read): Read | null {
  const said = /^(.+) (?:dioxime|bis(?:\((\S+) ?oxime\)|\[(\S+) ?oxime\]|\{(\S+) ?oxime\})|O,O['\u2032]-(\S+)dioxime)$/i.exec(name);
  if (!said) return null;
  const [, of, , , , across] = said;
  const each = said[2] ?? said[3] ?? said[4];
  const whole = read(of);
  const base = "stopped" in whole && across ? read(/^(?:di|bis)\((.+)\)$/i.exec(of)?.[1] ?? of.replace(/^di/i, "")) : whole;
  if ("stopped" in base) return null;
  const { of: amine, on } = MADE_WITH.oxime;
  const one = across ? null : read(each ? `${each.startsWith(on) ? "" : on}${each}${amine}` : amine);
  const reagents = !one ? onTwoOxygens(across, read) : "stopped" in one ? [] : one.ways;
  const ways = base.ways.flatMap((m) => reagents.flatMap((r) => {
    const free = all(r, (i) => r.atoms[i].el === "N" && r.atoms[i].hs === 2 && near(r, i).every((x) => r.atoms[x.to].el === "O"));
    const oxos = carbonyls(m);
    const size = r.atoms.length;
    if (across ? free.length !== 2 || oxos.length !== 1 : free.length !== 1 || oxos.length !== 2) return [];
    // (the later oxygen first, so that the places of the other atoms to come stay)
    return [across
      ? condensed(condensed(beside([r, m, m]), [free[1], size + m.atoms.length + oxos[0]]), [free[0], size + oxos[0]])
      : condensed(condensed(beside([r, r, m]), [size + free[0], 2 * size + oxos[1]]), [free[0], 2 * size + oxos[0]])];
  }));
  return ways.length ? { ways: once(ways) } : null;
}

/** An oxime or a hydrazone with groups of its own, by what the ketone or the aldehyde is condensed with: "acetone O-methyloxime" is of O-methylhydroxylamine. */
function withGroups(name: string, read: (text: string) => Read): Read | null {
  const end = Object.keys(MADE_WITH).find((w) => name.toLowerCase().endsWith(w));
  if (!end) return null;
  const { of, on } = MADE_WITH[end];
  for (let k = name.indexOf(" "); k > 0; k = name.indexOf(" ", k + 1)) {
    const groups = name.slice(k + 1, -end.length).trim();
    if (!groups) break;
    const whole = read(name.slice(0, k));
    // ("(E)-benzaldehyde O-methyloxime": the letter is the bond's that is made)
    const front = "stopped" in whole ? bondMade(name.slice(0, k), read) : null;
    const base = front ?? whole;
    if ("stopped" in base) continue;
    const reagent = read(`${on && !groups.startsWith(on) ? on : ""}${groups}${of}`);
    if ("stopped" in reagent) continue;
    const ways = base.ways.flatMap((m) =>
      reagent.ways.flatMap((r) => {
        const [o, n] = [carbonyl(m), only(all(r, (i) => r.atoms[i].el === "N" && r.atoms[i].hs === 2 && near(r, i).every((x) => r.atoms[x.to].el !== "C")))];
        const made = o == null || n == null ? null : condensed(beside([m, r]), [m.atoms.length + n, o]);
        return (front && made ? onMadeBond(made, front.label) : made) ?? [];
      }),
    );
    if (ways.length) return { ways: once(ways) };
  }
  return null;
}

/** The letter in front of an oxime's or a hydrazone's name, of the double bond made: "(E)-butanal oxime", "(1Z)-ethanal oxime" (P-68.3.1.1.2, P-93.4.2.1). */
const MADE_BOND = /^\((\d*)([EZ])\)-(.+)$/;
/**
 * ... where its number, if it has one, is the ketone's or the aldehyde's: the one the name gives it ("(2E)-butan-2-one", "(2E)-2-butanone"), and where it gives none, 1 or the one
 * its own numbering has: 2 for butanone and camphor, 4 for flavanone. The numbering is asked with a mark of isotope at that place (P-82.2): it has to come to the carbon of the oxygen,
 * and at no lower place, as the numbering has the ketone lowest (P-14.4 (c)).
 */
function bondMade(text: string, read: (name: string) => Read): { ways: IdentityInput[]; label: string } | null {
  const [, place, label, of] = MADE_BOND.exec(text) ?? [];
  const base = of ? read(of) : null;
  if (!base || "stopped" in base) return null;
  if (!place) return { ways: base.ways, label };
  const unmarked = (m: IdentityInput): IdentityInput => ({ ...m, atoms: m.atoms.map(({ isotope: _, ...a }) => a) });
  /** The compounds whose ketone has the place `n`. */
  const at = (n: number): string[] => {
    const marked = read(of.replace(/^(?:\([^()]*[RS]\)-)?/, `$&(${n}-13C)-`));
    return "stopped" in marked ? [] : marked.ways.flatMap((m) => (all(m, (i) => m.atoms[i].isotope === 13 && carbonyls(m).some((o) => near(m, o)[0].to === i)).length ? [identity(unmarked(m)).text] : []));
  };
  const n = +place;
  const said = /-(\d+)-one$/.exec(of)?.[1] ?? /(?:^|[^\d,])(\d+)-[a-z]+one$/.exec(of)?.[1];
  const given = said != null && (/-\d+-one$/.test(of) || at(+said).length > 0);
  if (given ? n === +said : n === 1 || MENTHANE_KETONES.some(([word, its]) => its === place && of.endsWith(word))) return { ways: base.ways, label };
  if (given || n > base.ways[0].atoms.length) return null;
  const here = at(n);
  const lower = here.length ? Array.from({ length: n - 1 }, (_, k) => at(k + 1)).flat() : [];
  const ways = base.ways.filter((m) => { const x = identity(m).text; return here.includes(x) && !lower.includes(x); });
  return ways.length ? { ways, label } : null;
}
function onMadeBond(m: IdentityInput, label: string): IdentityInput | null {
  const at = m.bonds.findIndex((b) => b.order === 2 && !b.stereo && [b.a, b.b].some((i) => m.atoms[i].el === "N" && near(m, i).length === 2) && [b.a, b.b].some((i) => m.atoms[i].el === "C"));
  const k = m.bonds[at];
  if (!k) return null;
  const beyond = (i: number, other: number) => near(m, i).find((x) => x.to !== other)?.to;
  const [p, q] = [beyond(k.a, k.b), beyond(k.b, k.a)];
  if (p == null || q == null) return null;
  const made = [true, false].map((cis): IdentityInput => ({ ...m, bonds: m.bonds.map((b, i) => (i === at ? { ...b, stereo: { refs: [p, q], cis } } : b)) }));
  return made.find((x) => {
    const r = cipLabels(x, { centres: [], bonds: [at] }).bonds.get(at);
    return !!r && "label" in r && r.label === label;
  }) ?? null;
}

/** A centre whose lone pair has become a bond: the letter said was the whole compound's, which the other ligands' order makes another arrangement. */
function withLetterOf(before: IdentityInput, at: number, m: IdentityInput): IdentityInput {
  const said = before.atoms[at].tetra;
  if (!said) return m;
  const label = (x: IdentityInput) => cipLabels(x, { centres: [at], bonds: [] }).centres.get(at);
  const hand = (volume: 1 | -1): IdentityInput => ({ ...m, atoms: m.atoms.map((a, i) => (i === at ? { ...a, tetra: { neighbours: near(m, at).map((n) => n.to), volume } } : a)) });
  const was = label(before);
  const same = ([1, -1] as const).map(hand).find((x) => { const now = label(x); return was && now && "label" in was && "label" in now && was.label === now.label; });
  return same ?? { ...m, atoms: m.atoms.map(({ tetra, ...a }, i) => (i === at || !tetra ? a : { ...a, tetra })) };
}

/** Oxygen on the one atom that can have it, phosphorus, arsenic or nitrogen with three groups, a nitrile's nitrogen or a ring's sulfur, or across the one double bond of carbon that is no benzene's. */
function oxide(m: IdentityInput): IdentityInput | null {
  const open = all(m, (i) => /^(N|P|S|As|Se)$/.test(m.atoms[i].el) && !m.atoms[i].charge && near(m, i).length <= 3 && near(m, i).every((n) => n.order === 1));
  const p = only(open);
  // (a diazene whose halves are alike: either nitrogen gives the one compound, P-68.3.1.3.3.1; with a letter for its double bond, which the oxygen turns, it is not read)
  const azo = m.bonds.flatMap((b, i) => (b.order === 2 && [b.a, b.b].every((x) => m.atoms[x].el === "N" && !m.atoms[x].charge && near(m, x).length === 2) ? [i] : []));
  if (p == null && azo.length === 1 && !("label" in (cipLabels(m).bonds.get(azo[0]) ?? {}))) {
    const { a, b } = m.bonds[azo[0]];
    const { orbit } = symmetryOrbits(m);
    return orbit[a] !== orbit[b] ? null : added({ ...m, atoms: m.atoms.map((x, i) => (i === a ? { ...x, charge: 1 } : x)) }, [{ el: "O", hs: 0, charge: -1 }], [{ a, b: m.atoms.length, order: 1 }]);
  }
  // (a ring with nitrogen in it is aromatic as benzene is, and no double bond of it takes the oxygen)
  const rings = benzenes(m.atoms.map((a) => (a.el === "N" && !a.charge ? "C" : a.el)), m.bonds as { a: number; b: number; order: number }[]);
  const double = m.bonds.flatMap((b, i) => (b.order > 1 && m.atoms[b.a].el === "C" && m.atoms[b.b].el === "C" && !rings.some((r) => r.includes(b.a) && r.includes(b.b)) ? [i] : []));
  if (p != null) {
    const { el, hs } = m.atoms[p];
    const unsure = all(m, (i) => i !== p && m.atoms[i].el === "N").length > 0;
    // (two groups and a hydrogen on phosphorus: "diphenylphosphine oxide", P-74.2.1.4)
    if (hs && !(el === "P" && hs === 1)) return null;
    if (el === "P" || el === "As") return withLetterOf(m, p, added(m, [{ el: "O", hs: 0 }], [{ a: p, b: m.atoms.length, order: 2 }]));
    if (el === "N") return unsure || double.length ? null : onNitrogen(m);
    // (a ring's sulfur, with the double bonds beside it: "thiophene oxide")
    const beside = near(m, p).map((n) => n.to);
    const own = el === "S" && !unsure && beside.length === 2 && beside.every((i) => m.atoms[i].el === "C") && m.bonds.length >= m.atoms.length && double.every((i) => beside.includes(m.bonds[i].a) || beside.includes(m.bonds[i].b));
    return own ? added(m, [{ el: "O", hs: 0 }], [{ a: p, b: m.atoms.length, order: 2 }]) : null;
  }
  const nitrile = only(all(m, (i) => m.atoms[i].el === "N"));
  if (!open.length && !double.length && nitrile != null && near(m, nitrile).length === 1 && near(m, nitrile)[0].order === 3)
    return added({ ...m, atoms: m.atoms.map((a, i) => (i === nitrile ? { ...a, charge: 1 } : a)) }, [{ el: "O", hs: 0, charge: -1 }], [{ a: nitrile, b: m.atoms.length, order: 1 }]);
  // (the one nitrogen of an aromatic ring: "pyridine oxide", "quinoline oxide", P-62.5)
  const free = only(all(m, (i) => m.atoms[i].el === "N" && !m.atoms[i].charge && !near(m, i).some((n) => near(m, n.to).some((x) => x.order === 2 && m.atoms[x.to].el === "O"))));
  if (free != null && near(m, free).length === 2 && rings.some((r) => r.includes(free))) return onNitrogen(m);
  const k = only(double);
  if (open.length || k == null || m.bonds[k].order !== 2 || m.bonds[k].stereo) return null;
  const { a, b } = m.bonds[k];
  const o = m.atoms.length;
  return added({ ...m, bonds: m.bonds.map((x, i) => (i === k ? { a, b, order: 1 } : x)) }, [{ el: "O", hs: 0 }], [{ a, b: o, order: 1 }, { a: b, b: o, order: 1 }]);
}

/** Oxygen on the one nitrogen that has three bonds to other atoms: an amine's, or a ring's. */
function onNitrogen(m: IdentityInput): IdentityInput | null {
  const n = only(all(m, (i) => m.atoms[i].el === "N" && !m.atoms[i].charge && !m.atoms[i].hs && near(m, i).every((x) => x.order < 3 && !near(m, x.to).some((y) => y.to !== i && y.order === 2 && m.atoms[y.to].el !== "C"))));
  if (n == null) return null;
  return added({ ...m, atoms: m.atoms.map((a, i) => (i === n ? { ...a, charge: 1 } : a)) }, [{ el: "O", hs: 0, charge: -1 }], [{ a: n, b: m.atoms.length, order: 1 }]);
}

/** The oxygens of an oxide by the places before the word, and where that stands in the name. */
export type Oxygens = { locants: string[]; at: number; to: number };

/** "1,1-dioxide", the last word of a name. */
function oxygensAt(words: Words, at: number, before: string): Oxygens | { stopped: Stop } | null {
  const [places, to] = [words.locants(at), words.text.low.length];
  if (!places || places.added.length || !places.locants.every((l) => /^\d/.test(l))) return null;
  const n = [{ n: 1, end: places.end }, ...words.times(places.end)].find((t) => words.at(t.end, "derivative").some((f) => f.row === OXIDE && f.end === to))?.n;
  if (!n) return null;
  return n === places.locants.length ? { locants: places.locants, at, to } : { stopped: { said: say.groupsForPlaces(n, places.locants.length, before), at, to } };
}

/**
 * The oxygens on the places given: one or two on sulfur or selenium with two bonds (P-63.6), one on phosphorus with three, one on a nitrogen without
 * hydrogen that has three bonds and is no amide's (P-62.5). Any other place cannot take it.
 */
export function oxidized(p: Piece, { locants, at, to }: Oxygens, name: string): Piece {
  const [atoms, bonds] = [p.atoms.map((a) => ({ ...a })), p.bonds.slice()];
  const of = (i: number) => p.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  for (const l of new Set(locants)) {
    const i = p.places.get(l);
    if (i == null) throw new NotBuilt(say.noPlace(l, name), at, to);
    const [n, atom, on] = [locants.filter((x) => x === l).length, atoms[i], of(i)];
    const single = on.every((b) => b.order === 1);
    const chalcogen = /^(S|Se)$/.test(atom.el) && n <= 2 && on.length === 2 && single;
    const phosphorus = atom.el === "P" && n === 1 && on.length === 3 && single;
    const nitrogen = atom.el === "N" && n === 1 && on.reduce((sum, b) => sum + b.order, 0) === 3 && on.every((b) => b.order < 3) && (!single || !on.some((b) => of(b.to).some((x) => x.order === 2 && p.atoms[x.to].el !== "C")));
    if (atom.h || atom.charge || !(chalcogen || phosphorus || nitrogen)) throw new NotBuilt(say.noOxide(l, name), at, to);
    if (nitrogen) atom.charge = 1;
    for (let k = 0; k < n; k++) bonds.push({ a: i, b: atoms.push({ el: "O", h: 0, charge: nitrogen ? -1 : 0 }) - 1, order: nitrogen ? 1 : 2 });
  }
  return { ...p, atoms, bonds };
}

/** The hydroxy groups of the carboxylic and sulfonic acids in it. */
export const acidic = (m: IdentityInput) => all(m, (i) => m.atoms[i].el === "O" && m.atoms[i].hs === 1 && near(m, i).some((n) => /^[CS]$/.test(m.atoms[n.to].el) && near(m, n.to).some((x) => x.order === 2 && m.atoms[x.to].el === "O")));

/**
 * The hydroxy group an anhydride is made with (P-65.7.2, P-65.7.3): a carboxylic or sulfonic acid's, and where there is none that of its kin with S, Se or Te for
 * the =O, of cyanic acid, or of an acid of phosphorus. What holds the two acyl groups is said by the class name, so that of a thioic acid is its O-acid's.
 */
const forAnhydride = (m: IdentityInput): number[] => {
  const own = acidic(m);
  return own.length ? own : all(m, (i) => m.atoms[i].el === "O" && m.atoms[i].hs === 1 && near(m, i).some(({ to }) => m.atoms[to].el === "P" || (/^(?:C|S|Se|Te)$/.test(m.atoms[to].el) && near(m, to).some((x) => (x.order === 2 && /^(?:O|S|Se|Te)$/.test(m.atoms[x.to].el)) || (x.order === 3 && m.atoms[x.to].el === "N")))));
};

/** Whether a compound is a base only: a nitrogen that is not an amide's, a nitro group's or a nitrile's, and no hydroxy group an acid could be on or that is an acid's. */
export const onlyBase = (m: IdentityInput): boolean =>
  !m.atoms.some((a, i) => a.charge || (a.el === "O" && !!a.hs) || (a.el === "S" && !!a.hs) || (a.el === "N" && near(m, i).some((n) => n.order === 3))) &&
  m.atoms.some((a, i) => a.el === "N" && !near(m, i).some((n) => /^[NOS]$/.test(m.atoms[n.to].el) || near(m, n.to).some((x) => x.order === 2 && /^[OS]$/.test(m.atoms[x.to].el))));

/** Two hydroxy groups less one water: the oxygen of the first stays. */
export function condensed(m: IdentityInput, [kept, lost]: number[]): IdentityInput {
  const at = (i: number): number => (i < 0 ? i : i === lost ? at(kept) : i > lost ? i - 1 : i);
  return {
    ...m,
    atoms: m.atoms.flatMap((a, i) => (i === lost ? [] : [{ ...a, ...(i === kept ? { hs: 0 } : {}), ...(a.tetra ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) } } : {}) }])),
    bonds: m.bonds.map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })),
    ...(m.groups ? { groups: m.groups.map((g) => ({ ...g, atoms: g.atoms.map(at) })) } : {}),
  };
}

/** The lactone of its one carboxylic acid with the one hydroxy group on the third carbon from it, or null. */
function gammaLactone(m: IdentityInput): IdentityInput | null {
  const [acid, more] = acidic(m);
  if (acid == null || more != null) return null;
  const next = (from: number[], not: number[]) => from.flatMap((i) => near(m, i).filter((n) => m.atoms[n.to].el === "C" && !not.includes(n.to)).map((n) => n.to));
  const own = near(m, acid).map((n) => n.to);
  const first = next(own, own);
  const second = next(first, [...own, ...first]);
  const third = next(second, [...first, ...second]);
  const on = [...new Set(third.flatMap((i) => near(m, i).filter((n) => m.atoms[n.to].el === "O" && m.atoms[n.to].hs === 1).map((n) => n.to)))];
  return m.atoms[own[0]].el === "C" && on.length === 1 ? condensed(m, [on[0], acid]) : null;
}
const OF_ACID = new RegExp(`^(.+ acid),? ${GAMMA_LACTONE}$`, "i");

/** An anhydride within one acid of two: a ring of five or six, its double bond with both groups on one side. */
function within(m: IdentityInput): IdentityInput | null {
  const [p, q, more] = acidic(m);
  if (q == null || more != null) return null;
  const from = new Map<number, number>([[p, -1]]);
  for (const at of from.keys()) for (const { to } of near(m, at)) if (!from.has(to)) from.set(to, at);
  const ring: number[] = [];
  for (let x = q; x !== p; x = from.get(x)!) ring.push(x);
  const inRing = (b: IdentityInput["bonds"][number]) => ring.includes(b.a) && ring.includes(b.b);
  if (ring.length < 5 || ring.length > 6 || m.bonds.some((b) => inRing(b) && b.stereo && b.stereo.refs.every((r) => ring.includes(r)) !== b.stereo.cis)) return null;
  const made = condensed(m, [p, q]);
  // (in so small a ring there is no other way to stand, and nothing to say)
  return { ...made, bonds: made.bonds.map((b, i) => (b.stereo && inRing(m.bonds[i]) ? { a: b.a, b: b.b, order: b.order } : b)) };
}

const once = (ways: IdentityInput[]) => [...new Map(ways.map((w) => [identity(w).text, w])).values()];

/** A name on a steroid's parent, or on another whose numbers the kept names on it have too. */
export const A_STEROID = new RegExp(STEROIDS_ONLY, "i");
/** What a name of two such words is of, or null where the last word is no such word. `read`: the name of a compound, with its structures; `placed`: with oxygens on places of its parent. */
export function derivedRead(name: string, read: (text: string) => Read, placed: (text: string, oxygens: Oxygens | Ketals) => Read): Read | null {
  const lactoneOf = OF_ACID.exec(name)?.[1];
  if (lactoneOf && A_STEROID.test(lactoneOf)) {
    const of = read(lactoneOf);
    if ("stopped" in of) return of;
    const ways = of.ways.map(gammaLactone);
    return ways.every((w) => w) ? { ways: once(ways as IdentityInput[]) } : { stopped: { said: say.noLactone(name), at: lactoneOf.length, to: name.length } };
  }
  const ketals = ketalsAt(name);
  const steroid = ketals && steroidSaid(ketals.of);
  if (steroid && typeof steroid !== "string") return { stopped: { said: say.hydroxyThere(steroid.taken, steroid.of), at: 0, to: name.length } };
  if (ketals && (steroid || A_STEROID.test(ketals.of))) return placed(steroid && steroid !== "unclear" ? steroid : ketals.of, ketals.ketals);
  const esters = ketals ? null : placedEstersAt(name);
  if (esters && A_STEROID.test(esters.of)) {
    const acid = read(esters.acid);
    const [way, other] = "stopped" in acid ? [] : acid.ways;
    const lost = way && !other && !way.atoms.some((a) => a.tetra) ? only(acidic(way)) : null;
    if (lost != null) return placed(esters.of, { places: esters.places, n: esters.places.length, acid: way, lost, at: esters.at, to: name.length });
  }
  const today = saidToday(name, read);
  if (today) return today;
  const halides = dihalideSaid(name);
  const diacid = halides && read(halides.acid);
  if (diacid && "ways" in diacid) {
    const ways = diacid.ways.flatMap((m) => dihalideOf(m, halides!.words));
    if (ways.length) return { ways: once(ways) };
  }
  const chain = dianhydrideSaid(name)?.map(read);
  if (chain?.every((r) => "ways" in r)) {
    const [starts, middles, ends] = chain.map((r) => (r as { ways: IdentityInput[] }).ways);
    // (the name does not say which group of the middle acid is beside which end: each way round)
    const ways = middles.flatMap((m) => { const on = acidic(m); return on.length === 2 ? starts.flatMap((p) => ends.flatMap((q) => [on, [on[1], on[0]]].flatMap(([a, b]) => { const one = joined(m, p, ANHYDRIDE, a); return (one && joined(one, q, ANHYDRIDE, b)) ?? []; }))) : []; });
    if (ways.length) return { ways: once(ways) };
  }
  const text = textOf(name);
  const last = text.as.lastIndexOf(" ") + 1;
  // (a word of the table that has two words itself is that: "Boc anhydride")
  if (!last || new Words(text).at(0, "functional").some((f) => f.end === name.length)) return null;
  const inorganic = onAlcohol(name, read);
  if (inorganic) return inorganic;
  const ofAmine = amideRead(name, last, read);
  if (ofAmine) return ofAmine;
  // ("4-tert-butyl L-aspartate": the group's place is on the acid, as in "L-aspartic acid 4-tert-butyl ester")
  if (TWO_SIDED.test(name) && sidesOf(name.slice(0, last - 1))) {
    const r = derivedRead(`${name.slice(last).replace(/ate$/i, "ic acid")} ${name.slice(0, last)}${ESTER.word}`, read, placed);
    return r && "stopped" in r ? { stopped: { ...r.stopped, at: 0, to: name.length } } : r;
  }
  const words = new Words(text);
  const row = words.at(last, "derivative").find((f) => f.end === name.length)?.row;
  const before = name.slice(0, last - 1);
  if (text.low.endsWith(PINACOL_ESTER.ends)) return derivedRead(`${name.slice(0, -PINACOL_ESTER.ends.length)}${PINACOL_ESTER.acid}${PINACOL_ESTER.ends.replace(/\S+$/, ESTER.word)}`, read, placed);
  const own = row ? null : (twoOximes(name, read) ?? withGroups(name, read));
  if (own) return own;
  const oxygens = row ? null : oxygensAt(words, last, before);
  if (oxygens) return "stopped" in oxygens ? oxygens : placed(before, oxygens);
  if (!row || row === HYDRATE) return numbered(words, last, before, read);
  if (row === MONOHYDRATE) return hydrated(read(before), 1);
  const half = HALF_HYDRATES.find((h) => h.row === row);
  if (half) return hydrated(read(before), half.water, 2);
  const stopped = (r: { stopped: Stop }, from = 0): Read => ({ stopped: { said: r.stopped.said, at: Math.min(r.stopped.at + from, last - 1), to: Math.min(r.stopped.to + from, last - 1) } });
  const none: Read = { stopped: { said: say.noDerivative(name.slice(last), before), at: last, to: name.length } };
  const given = (ways: (IdentityInput | null)[]): Read => {
    const made = ways.filter((w): w is IdentityInput => !!w);
    return made.length ? { ways: once(made) } : none;
  };
  // (an R or S said before the acid is the whole compound's, or the acid's own: where the two are not one letter, neither is taken)
  const asSaid = (acid: IdentityInput, made: IdentityInput | null) => (made && /\([^()]*[RS][^()]*\)-/.test(before) && !sameLetters(made, acid, acid.atoms.map((_, i) => i)) ? null : made);
  if (row === ESTER || isAcetal(row)) {
    // (the alcohol's group is the last word or words before it: "tert-butyl", "9H-fluoren-9-ylmethyl")
    for (let k = before.indexOf(" "); k > 0; k = before.indexOf(" ", k + 1)) {
      const base = read(before.slice(0, k).replace(/,$/, ""));
      if ("stopped" in base) continue;
      const group = before.slice(k + 1);
      const diol = row === ESTER ? read(group) : null;
      const rings = diol && !("stopped" in diol) ? base.ways.flatMap((m) => diol.ways.flatMap((d) => cyclicEster(m, d) ?? [])) : [];
      if (rings.length) return given(rings);
      const sides = row === ESTER ? sidesOf(group) : null;
      const groups = sides?.map((s) => read(`${s.group} ${ALCOHOL}`)) ?? [];
      const onSides =
        sides && groups.every((g) => "ways" in g && g.ways.length === 1)
          ? (acids: IdentityInput[]): Read => given(acids.map((m) => asSaid(m, sides.reduce<IdentityInput | null>((made, s, i) => made && onSide(made, sideOf(m, s.place), (groups[i] as { ways: IdentityInput[] }).ways[0]), m))))
          : null;
      for (const t of [{ n: 1, end: 0 }, ...new Words(textOf(group)).times(0)]) {
        const alcohol = read(`${group.slice(t.end)} ${ALCOHOL}`);
        if ("stopped" in alcohol) continue;
        const whole = () => given(base.ways.flatMap((m) => alcohol.ways.map((a) => (row === ESTER ? asSaid(m, esterOf(m, a, t.n)) : acetalOf(m, a, t.n)))));
        if (!(sides && t.n === 1 && sameOne(alcohol, groups[0]))) return whole();
        // (the place may be the acid's, "4-tert-butyl", or the group's own, "1-methylethyl": the acid's where it has such a place)
        const side = onSides?.(base.ways);
        return !side || "stopped" in side ? whole() : side;
      }
      if (onSides) return onSides(base.ways);
    }
    return none;
  }
  if (!ANHYDRIDES.includes(row)) {
    const base = read(before);
    const front = "stopped" in base && row.structure?.startsWith("*=N") ? bondMade(before, read) : null;
    if (front) return given(front.ways.map((m) => onCarbonyl(m, row)).map((m) => m && onMadeBond(m, front.label)));
    // ("acetone O-methyl oxime": the groups stand as a word of their own)
    if ("stopped" in base) return withGroups(name, read) ?? stopped(base);
    return given(base.ways.map((m) => (row === OXIDE ? oxide(m) : row === N_OXIDE ? onNitrogen(m) : onCarbonyl(m, row))));
  }
  const acid = (word: string) => read(`${word} acid`);
  const one = acid(before);
  if (!("stopped" in one)) return given(one.ways.map((m) => (forAnhydride(m).length === 1 ? joined(m, m, row) : row === ANHYDRIDE ? within(m) : null)));
  for (let k = before.indexOf(" "); k > 0; k = before.indexOf(" ", k + 1)) {
    const [p, q] = [acid(before.slice(0, k)), acid(before.slice(k + 1))];
    if (!("stopped" in p) && !("stopped" in q)) return given(p.ways.flatMap((m) => q.ways.map((n) => joined(m, n, row))));
  }
  return stopped(one);
}

/** `n` of water beside as many of the compound or salt as `per` says. */
const hydrated = (base: Read, n: number, per = 1): Read => ("stopped" in base ? base : { ways: base.ways.map((m) => beside([...Array.from({ length: per }, () => m), ...Array.from({ length: n }, () => structureOf(HYDRATE))])) });

/** "Pentahydrate" after a compound or a salt, and "diacetate" after an alcohol of two hydroxy groups; anything else with a number there is not of this kind. */
function numbered(words: Words, last: number, before: string, read: (text: string) => Read): Read | null {
  const end = words.text.low.length;
  for (const t of words.times(last)) {
    const is = (...kinds: Row["kind"][]) => words.at(t.end, ...kinds).find((f) => f.end === end && !f.row.onRing)?.row;
    const acid = is("functional", "ester");
    if (is("derivative") === HYDRATE) return hydrated(read(before), t.n);
    if (!acid?.ester || acid.amino || acid.marks) continue;
    const base = read(before);
    if ("stopped" in base) return null;
    const ways = base.ways.flatMap((m) => esterified(m, structureOf(acid), t.n) ?? []);
    return ways.length ? { ways: once(ways) } : null;
  }
  return null;
}

export const alcoholic = (m: IdentityInput) => all(m, (i) => m.atoms[i].el === "O" && m.atoms[i].hs === 1 && near(m, i).some((n) => m.atoms[n.to].el === "C") && !acidic(m).includes(i));

/** The acid on every hydroxy group of an alcohol, which has as many as are named. */
export function esterified(m: IdentityInput, acid: IdentityInput, n: number): IdentityInput | null {
  const lost = only(acidic(acid));
  if (lost == null || alcoholic(m).length !== n) return null;
  return alcoholic(m).reduceRight((made, o) => condensed(beside([made, acid]), [o, made.atoms.length + lost]), m);
}

/**
 * Sulfuric or phosphoric acid on the hydroxy groups of an alcohol or phenol, each of which has one: null where the numbers are not the same, and
 * where there is a nitrogen without "=O" beside it, as the name can be that of a salt ("2-aminoethanol sulfate").
 */
function onAlcohol(name: string, read: (text: string) => Read): Read | null {
  const half = ALKYL_CARBONATE.exec(name);
  if (half) {
    // (an alkaloid's name is read by what it stands for)
    const [of, acid] = [read(alkaloidSaid(half[1]) ?? half[1]), read(`${half[2]} hydrogen carbonate`)];
    const ways = "stopped" in of || "stopped" in acid ? [] : of.ways.flatMap((m) => esterified(m, acid.ways[0], 1) ?? []);
    return ways.length ? { ways } : null;
  }
  const m = ON_ALCOHOL.exec(name);
  if (!m) return null;
  const [of, acid] = [read(m[1]), read(ALCOHOLS_ACIDS[m[3].toLowerCase()])];
  if ("stopped" in of || "stopped" in acid) return null;
  const [way] = acid.ways;
  const lost = way.atoms.findIndex((a) => a.el === "O" && a.hs === 1);
  const n = ACIDS_SAID[m[2]?.toLowerCase()] ?? 1;
  const bases = of.ways.some((w) => w.atoms.some((a, i) => a.el === "N" && !a.charge && !near(w, i).some((b) => near(w, b.to).some((c) => c.order === 2 && w.atoms[c.to].el === "O"))));
  if (bases || of.ways.some((w) => alcoholic(w).length !== n)) return null;
  return { ways: of.ways.map((w) => alcoholic(w).reduceRight((made, o) => condensed(beside([made, way]), [o, made.atoms.length + lost]), w)) };
}

/** The alcohol's group on every acid group, which are as many as are named. */
function esterOf(m: IdentityInput, alcohol: IdentityInput, n: number): IdentityInput | null {
  const lost = only(alcoholic(alcohol));
  if (lost == null || acidic(m).length !== n) return null;
  return acidic(m).reduceRight((made, o) => condensed(beside([made, alcohol]), [o, made.atoms.length + lost]), m);
}

/** The places of the carboxyl groups of an amino acid that has two, each before the group that is on it: "4-tert-butyl", "gamma-benzyl"; null where a word has none. */
function sidesOf(text: string): { place: string; group: string }[] | null {
  const all = text.split(" ").map((w) => SIDE.exec(w));
  return all.length <= 2 && all.every((m) => m) ? all.map((m) => ({ place: lettered(m![1]), group: m![2] })) : null;
}
const lettered = (place: string) => GREEK_LETTERS[place.toLowerCase()] ?? place;
/** Whether a number says nothing of the group it stands before: "1-methyl", never "1-naphthyl" or "4-methylbenzyl". The number is then the acid's. */
const sameOne = (whole: Read, bare: Read): boolean => "ways" in whole && "ways" in bare && [...whole.ways, ...bare.ways].every((w) => identity(w).text === identity(bare.ways[0]).text);
const SIDE = new RegExp(`^(\\d|${Object.keys(GREEK_LETTERS).join("|")}|[${Object.values(GREEK_LETTERS).join("")}])-(.+)$`, "i");

/** The OH of the carboxyl group at a place of an amino acid that has two: 1 is beside the carbon with the nitrogen, and the other is counted from it (P-103.1.2). */
function sideOf(m: IdentityInput, place: string): number | null {
  const [carbon, acids] = [(o: number) => near(m, o)[0].to, acidic(m).filter((o) => m.atoms[near(m, o)[0].to].el === "C")];
  const centre = (o: number) => near(m, carbon(o)).map((n) => n.to).find((c) => m.atoms[c].el === "C" && near(m, c).some((n) => m.atoms[n.to].el === "N"));
  const first = only(acids.filter((o) => centre(o) != null));
  const other = only(acids.filter((o) => o !== first));
  if (first == null || other == null) return null;
  const far = new Map<number, number>([[carbon(first), 1]]);
  for (const [at, n] of far) for (const { to } of near(m, at)) if (!far.has(to) && m.atoms[to].el === "C") far.set(to, n + 1);
  const number = String(far.get(carbon(other)));
  const letters = Object.values(ACID_SIDES).find((s) => Object.values(s).includes(number));
  const at = letters?.[place] ?? place;
  return letters && at === "1" ? first : letters && at === number ? other : null;
}

/** The alcohol's group on the acid group whose OH is `oh`: the atoms of `m` keep their places. */
function onSide(m: IdentityInput, oh: number | null, alcohol: IdentityInput): IdentityInput | null {
  const lost = only(alcoholic(alcohol));
  return oh == null || lost == null || m.atoms[oh].hs !== 1 ? null : condensed(beside([m, alcohol]), [oh, m.atoms.length + lost]);
}

const AMMONIA: IdentityInput = { atoms: [{ el: "N", hs: 3 }], bonds: [] };
/** "L-leucine 4-nitroanilide", "L-glutamic acid gamma-(4-nitroanilide)": the amide of an amino acid or a peptide with the amine the last word names; null for any other name. */
function amideRead(name: string, last: number, read: (text: string) => Read): Read | null {
  const [before, word] = [name.slice(0, last - 1).replace(/,$/, ""), name.slice(last)];
  if (/ acid$/i.test(before)) {
    const ofAll = ofWholeAcid(before, word, read);
    if (ofAll) return ofAll;
  }
  if (!ENDS_IN_ACID.test(before)) return null;
  const amine = (text: string): Read | null => {
    const said = text.replace(/^\((.*)\)$/, "$1");
    const end = AMIDE_OF.find(([e]) => said.toLowerCase().endsWith(e));
    if (!end) return null;
    const group = said.slice(0, -end[0].length);
    return group || end[2] !== "ammonia" ? read(group + end[1]) : { ways: [AMMONIA] };
  };
  // (a number is the amine's own where it can be: "4-nitroanilide")
  const side = SIDE.exec(word);
  const own = amine(word);
  const bare = side && amine(side[2]);
  // (of a hydrazide "2-" is the hydrazine's: "2-phenylhydrazide")
  const hydrazide = AMIDE_OF.some(([e, , of]) => of === "two nitrogens" && word.toLowerCase().replace(/\)$/, "").endsWith(e));
  const placed = bare && (!own || "stopped" in own || (!hydrazide && sameOne(own, bare))) ? side : null;
  const made = placed ? bare : own;
  if (!made || "stopped" in made || (placed && made.ways.length > 1)) return null;
  const base = read(before);
  if ("stopped" in base) return base;
  const ways = base.ways.flatMap((m) => made.ways.flatMap((a) => amideOf(m, placed ? sideOf(m, lettered(placed[1])) : only(acidic(m)), a, hydrazide ? hydrazideOn(a, !placed && /\d/.test(word)) : undefined) ?? []));
  return ways.length ? { ways: once(ways) } : { stopped: { said: say.noDerivative(word, before), at: last, to: name.length } };
}

/** "Benzoic acid hydrazide", "phthalic acid diamide", "4-cyanobenzoic acid chloride": made of as many acid groups as the word says, where the acid has no others. */
function ofWholeAcid(before: string, word: string, read: (text: string) => Read): Read | null {
  const many = ON_GROUPS.find(([said]) => said.test(word));
  const one = (many ? word.replace(many[0], "") : word).replace(/^\((.*)\)$/, "$1");
  const halogen = HALIDE_OF[one.toLowerCase()];
  const end = halogen ? undefined : AMIDE_OF.find(([e]) => one.toLowerCase().endsWith(e));
  if (!halogen && !end) return null;
  const group = end ? one.slice(0, -end[0].length) : "";
  const amine: Read = !end || (!group && end[2] === "ammonia") ? { ways: [AMMONIA] } : read(group + end[1]);
  const acid = read(before);
  if ("stopped" in amine || "stopped" in acid) return null;
  const ways = acid.ways.flatMap((m) => {
    const groups = acidic(m);
    if (groups.length !== (many?.[1] ?? 1)) return [];
    if (halogen) return [{ ...m, atoms: m.atoms.map((a, i) => (groups.includes(i) ? { el: halogen, hs: 0 } : a)) }];
    return amine.ways.flatMap((a) => groups.reduceRight<IdentityInput | null>((made, oh) => made && amideOf(made, oh, a, end?.[2] === "two nitrogens" ? hydrazideOn(a, /\d/.test(group)) : undefined), m) ?? []);
  });
  return ways.length ? { ways: once(ways) } : null;
}

/** The nitrogen of a hydrazine the acid is on: its first by the places said (P-66.3.1), and where none is said the one without a group. */
function hydrazideOn(m: IdentityInput, placed: boolean): number | null {
  const two = all(m, (i) => m.atoms[i].el === "N" && near(m, i).some((n) => m.atoms[n.to].el === "N"));
  const free = two.filter((i) => m.atoms[i].hs === 2);
  if (two.length !== 2) return null;
  return free.length === 2 || (!placed && free.length) ? free[0] : placed && m.atoms[two[0]].hs ? two[0] : null;
}

/** The amine's nitrogen in place of the OH of one acid group. */
function amideOf(m: IdentityInput, oh: number | null, amine: IdentityInput, by?: number | null): IdentityInput | null {
  const n = by !== undefined ? by : only(all(amine, (i) => amine.atoms[i].el === "N" && !!amine.atoms[i].hs && !amine.atoms[i].charge && near(amine, i).every((x) => x.order === 1 && !near(amine, x.to).some((y) => y.order === 2 && amine.atoms[y.to].el === "O"))));
  if (oh == null || n == null) return null;
  const made = condensed(beside([m, amine]), [oh, m.atoms.length + n]);
  return { ...made, atoms: made.atoms.map((a, i) => (i === oh ? { el: "N", hs: amine.atoms[n].hs! - 1 } : a)) };
}

/** The one boronic acid with both its oxygens on a 1,2- or 1,3-diol: a ring of five or six. */
function cyclicEster(m: IdentityInput, diol: IdentityInput): IdentityInput | null {
  const hydroxy = (i: number) => near(m, i).filter((n) => m.atoms[n.to].el === "O" && m.atoms[n.to].hs === 1).map((n) => n.to);
  const boron = only(all(m, (i) => m.atoms[i].el === "B" && !m.atoms[i].charge && near(m, i).length === 3 && hydroxy(i).length === 2));
  const [p, q, more] = alcoholic(diol);
  if (boron == null || q == null || more != null) return null;
  const [a, b] = [p, q].map((o) => near(diol, o)[0].to);
  if (!near(diol, a).some((n) => n.to === b || near(diol, n.to).some((x) => x.to === b))) return null;
  const [first, second] = hydroxy(boron);
  // (the later oxygen goes first, so that the place of the other stays)
  return condensed(condensed(beside([m, diol]), [second, m.atoms.length + q]), [first, m.atoms.length + p]);
}

/** Two of the alcohol in place of the oxygen of the one ketone or aldehyde. */
function acetalOf(m: IdentityInput, alcohol: IdentityInput, n: number): IdentityInput | null {
  const [o, lost] = [carbonyl(m), only(alcoholic(alcohol))];
  if (o == null || lost == null || n !== 2) return null;
  const c = near(m, o)[0].to;
  const single = { ...m, bonds: m.bonds.map((b) => (b.a === o || b.b === o ? { ...b, order: 1 } : b)) };
  const one = condensed(beside([single, alcohol]), [o, m.atoms.length + lost]);
  const both = beside([one, { ...alcohol, atoms: alcohol.atoms.map((a, i) => (i === lost ? { ...a, hs: 0 } : a)) }]);
  return added(both, [], [{ a: c, b: one.atoms.length + lost, order: 1 }]);
}

function joined(m: IdentityInput, n: IdentityInput, row: Row, p: number | null = only(forAnhydride(m))): IdentityInput | null {
  const q = only(forAnhydride(n));
  // (S and O between two acids: which is on which, letters before each would say, P-65.7.4)
  const [first, last] = [...row.structure!.matchAll(/[A-Z][a-z]?/g)].map((x) => x[0]);
  if (p == null || q == null || (last && first !== last && m !== n)) return null;
  const size = m.atoms.length;
  const one = condensed(beside([m, n]), [p, size + q]);
  const second = one.atoms.length;
  const theirs = (i: number) => i >= size;
  // (the second oxygen of a peroxyanhydride takes the first one's place on the second acid)
  const held = first === "O" ? one : { ...one, atoms: one.atoms.map((a, i) => (i === p ? { ...a, el: first } : a)) };
  const made = !last ? held : {
    ...held,
    atoms: [...held.atoms.map((a, i) => (theirs(i) && a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((x) => (x === p ? second : x)) } } : a)), { ...one.atoms[p], el: last }],
    bonds: [...one.bonds.map((b) => (b.a === p && theirs(b.b) ? { ...b, a: second } : b.b === p && theirs(b.a) ? { ...b, b: second } : b)), { a: p, b: second, order: 1 }],
  };
  // (the letters of a name are the whole compound's: where one would be another in the acid, the name is not read from it)
  const own = (i: number) => (i === q ? (last ? second : p) : size + i - (i > q ? 1 : 0));
  return sameLetters(made, m, m.atoms.map((_, i) => i)) && sameLetters(made, n, n.atoms.map((_, i) => own(i))) ? made : null;
}
