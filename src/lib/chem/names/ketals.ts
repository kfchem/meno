/** Ketals and the lactone of a steroid said after its name: "androst-4-ene-3,17-dione 17-(ethylene ketal)", "... cyclic 16,17-acetal with acetone" (P-66.6.5.1.1). */
import type { IdentityInput } from "../identity";
import { ACID_OF, CARBOLACTONE, CYCLIC, HOW_MANY, KETALS, KETAL_WORDS, ON_DIOLS, PLACED_ESTERS, TWICE, WITH } from "./table/ketals";
import { NotBuilt, type Piece } from "./build";
import * as say from "./refusals";

/** `places` is null where the name gives none. */
export type Ketals = { places: string[] | null; n: number; at: number; to: number } & ({ alcohol: string } | { onto: string } | { lactone: true } | { acid: IdentityInput; lost: number });

const LIST = "(\\d+(?:,\\d+)*)-";
const OF_KETONE = new RegExp(`^(.+?),? (?:${CYCLIC} )?(?:${LIST})?\\(?(${TWICE}\\()?(${Object.keys(KETALS).join("|")}) ${KETAL_WORDS}\\)?$`, "i");
const OF_DIOL = new RegExp(`^(.+?),? ${CYCLIC} (\\d+,\\d+)-${KETAL_WORDS} ${WITH} (${Object.keys(ON_DIOLS).join("|")})$`, "i");
const LACTONE = new RegExp(`^(.+)-(\\d+,\\d+)-${CARBOLACTONE}$`, "i");

const ESTERS = new RegExp(`^(.+?),? ${PLACED_ESTERS}$`, "i");
/** An acid said to be on hydroxy groups of a steroid, by their places: its name, for the reader to read. */
export function placedEstersAt(name: string): { of: string; acid: string; places: string[]; at: number } | null {
  const m = ESTERS.exec(name);
  const places = m?.[2].split(",") ?? [];
  return m && places.length === (HOW_MANY[m[3]?.toLowerCase()] ?? 1) && new Set(places).size === places.length ? { of: m[1], acid: (m[4] ?? m[5]) + ACID_OF, places, at: m[1].length } : null;
}

export function ketalsAt(name: string): { of: string; ketals: Ketals } | null {
  const l = LACTONE.exec(name);
  if (l) return { of: l[1], ketals: { places: l[2].split(","), n: 1, lactone: true, at: l[1].length, to: name.length } };
  const m = OF_KETONE.exec(name);
  const d = m ? null : OF_DIOL.exec(name);
  const of = (m ?? d)?.[1];
  if (!of) return null;
  const tail = name.slice(of.length);
  if (tail.split("(").length !== tail.split(")").length) return null;
  const where = { at: of.length, to: name.length };
  return { of, ketals: m ? { places: m[2]?.split(",") ?? null, n: m[3] ? 2 : 1, alcohol: m[4].toLowerCase(), ...where } : { places: d![2].split(","), n: 1, onto: d![3].toLowerCase(), ...where } };
}

/** The ketal on the places said, or on the ketones there are where that is their number. */
export function ketalized(p: Piece, k: Ketals, name: string): Piece {
  const [atoms, bonds] = [p.atoms.map((a) => ({ ...a })), p.bonds.map((b) => ({ ...b }))];
  const stop = (): never => { throw new NotBuilt("lactone" in k ? say.noLactoneThere(name) : "acid" in k ? say.noEsterThere(name) : say.noKetal(name), Math.min(k.at, name.length - 1), name.length); };
  const near = (i: number) => p.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  // (an R or S beside the ketal could be another letter with it: not read)
  if (!p.steroids?.length || p.marks.some((m) => /^[RSrs]$/.test(m.label))) stop();
  const put = (from: number, els: string[]) => els.reduce((last, el) => { const i = atoms.push({ el, charge: 0, h: 2 }) - 1; bonds.push({ a: last, b: i, order: 1 }); return i; }, from);
  const at = k.places?.map((l) => p.places.get(l) ?? stop());
  if ("lactone" in k) {
    const [a, b] = at!;
    // (a ring of five: the carbon on the one place, the oxygen on the other, one atom between them)
    if (a === b || near(a).some((n) => n.to === b) || !near(a).some((n) => near(n.to).some((x) => x.to === b)) || !atoms[a].h || !atoms[b].h) return stop();
    for (const x of [a, b]) atoms[x].h--;
    const c = put(a, ["C"]);
    atoms[c].h = atoms[put(c, ["O"])].h = 0;
    bonds[bonds.length - 1].order = 2;
    const o = put(c, ["O"]);
    atoms[o].h = 0;
    bonds.push({ a: o, b, order: 1 });
    return { ...p, atoms, bonds };
  }
  const hydroxy = (i: number) => near(i).filter((n) => atoms[n.to].el === "O" && atoms[n.to].h === 1).map((n) => n.to);
  if ("acid" in k) {
    for (const i of at!) {
      const [o, more] = hydroxy(i);
      if (o == null || more != null) stop();
      const from = atoms.length;
      // (the acid without the oxygen it loses, which stays in the list as the alcohol's own)
      const to = (x: number) => (x === k.lost ? o : from + x - (x > k.lost ? 1 : 0));
      atoms.push(...k.acid.atoms.filter((_, x) => x !== k.lost).map((x) => ({ el: x.el, charge: x.charge ?? 0, h: x.hs ?? 0, ...(x.isotope ? { isotope: x.isotope } : {}) })));
      bonds.push(...k.acid.bonds.map((b) => ({ a: to(b.a), b: to(b.b), order: b.order })));
      atoms[o].h = 0;
    }
    return { ...p, atoms, bonds };
  }
  if ("onto" in k) {
    const [a, b] = at!;
    const oxygens = [a, b].map(hydroxy);
    if (oxygens.some((o) => o.length !== 1) || a === b || !near(a).some((n) => n.to === b || near(n.to).some((x) => x.to === b))) stop();
    const [[o], [q]] = oxygens;
    atoms[o].h = atoms[q].h = 0;
    const c = put(o, ["C"]);
    bonds.push({ a: c, b: q, order: 1 });
    for (const n of ON_DIOLS[k.onto]) { atoms[c].h--; atoms[put(c, Array.from({ length: n }, () => "C"))].h = 3; }
    return { ...p, atoms, bonds };
  }
  const oxo = (i: number) => (atoms[i].el === "C" && near(i).filter((n) => atoms[n.to].el === "C").length === 2 ? near(i).find((n) => n.order === 2 && atoms[n.to].el === "O")?.to : undefined);
  const ketones = at ?? p.atoms.flatMap((_, i) => (oxo(i) == null ? [] : [i]));
  if (ketones.length !== k.n || new Set(ketones).size !== k.n) stop();
  for (const c of ketones) {
    const o = oxo(c) ?? stop();
    bonds.find((b) => (b.a === c && b.b === o) || (b.b === c && b.a === o))!.order = 1;
    const { carbons, ring } = KETALS[k.alcohol];
    if (ring) { const q = put(put(o, carbons), ["O"]); atoms[q].h = 0; bonds.push({ a: q, b: c, order: 1 }); }
    else { const q = put(c, ["O"]); atoms[q].h = 0; for (const x of [o, q]) atoms[put(x, carbons)].h = 3; }
  }
  return { ...p, atoms, bonds };
}
