/**
 * Names of two words, the second saying what is made from the compound of the first: the oxime and the hydrazones of a ketone or an aldehyde
 * (P-68.3.1), an oxide (P-62.5, P-63.5), the anhydride of an acid or of two (P-65.7). The compound is read by its own name, then changed; where
 * it has no one place for the change, the reading stops.
 */
import { identity, type IdentityInput } from "../identity";
import { benzenes } from "./rings";
import * as say from "./refusals";
import { beside } from "./salts";
import { fragmentOf, type Row } from "./table";
import { ANHYDRIDE, N_OXIDE, OXIDE } from "./table/everyday";
import { textOf, Words } from "./words";

type Stop = { said: string; at: number; to: number };
type Read = { ways: IdentityInput[] } | { stopped: Stop };

const near = (m: IdentityInput, i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
const all = (m: IdentityInput, is: (i: number) => boolean) => m.atoms.flatMap((_, i) => (is(i) ? [i] : []));
const added = (m: IdentityInput, atoms: IdentityInput["atoms"], bonds: IdentityInput["bonds"]): IdentityInput => ({ ...m, atoms: [...m.atoms, ...atoms], bonds: [...m.bonds, ...bonds] });
const only = <T>(list: T[]): T | null => (list.length === 1 ? list[0] : null);

/** The oxygen of a ketone or an aldehyde given up for the nitrogen of `row`. */
function onCarbonyl(m: IdentityInput, row: Row): IdentityInput | null {
  const o = only(all(m, (i) => m.atoms[i].el === "O" && near(m, i).some((n) => n.order === 2 && m.atoms[n.to].el === "C" && near(m, n.to).every((x) => x.to === i || (m.atoms[x.to].el === "C" && x.order === 1)))));
  if (o == null) return null;
  const f = fragmentOf(row);
  const first = f.joins[0].atom;
  const at = (i: number) => (i === first ? o : m.atoms.length + (i < first ? i : i - 1));
  const made = f.atoms.map(({ el, h, charge }) => ({ el, hs: h, ...(charge ? { charge } : {}) }));
  return { ...m, atoms: [...m.atoms.map((a, i) => (i === o ? made[first] : a)), ...made.filter((_, i) => i !== first)], bonds: [...m.bonds, ...f.bonds.map((b) => ({ a: at(b.a), b: at(b.b), order: b.order }))] };
}

/** Oxygen on the one phosphorus with three groups, or across the one double bond of carbon that is no benzene's. */
function oxide(m: IdentityInput): IdentityInput | null {
  const open = all(m, (i) => /^(N|P|S|As|Se)$/.test(m.atoms[i].el) && !m.atoms[i].charge && near(m, i).length <= 3 && near(m, i).every((n) => n.order === 1));
  const p = only(open);
  if (p != null) return m.atoms[p].el === "P" && !m.atoms[p].hs ? added(m, [{ el: "O", hs: 0 }], [{ a: p, b: m.atoms.length, order: 2 }]) : null;
  const rings = benzenes(m.atoms.map((a) => a.el), m.bonds as { a: number; b: number; order: number }[]);
  const k = only(m.bonds.flatMap((b, i) => (b.order > 1 && m.atoms[b.a].el === "C" && m.atoms[b.b].el === "C" && !rings.some((r) => r.includes(b.a) && r.includes(b.b)) ? [i] : [])));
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

/** The hydroxy groups of the carboxylic and sulfonic acids in it. */
const acidic = (m: IdentityInput) => all(m, (i) => m.atoms[i].el === "O" && m.atoms[i].hs === 1 && near(m, i).some((n) => /^[CS]$/.test(m.atoms[n.to].el) && near(m, n.to).some((x) => x.order === 2 && m.atoms[x.to].el === "O")));

/** Two hydroxy groups less one water: the oxygen of the first stays. */
function condensed(m: IdentityInput, [kept, lost]: number[]): IdentityInput {
  const at = (i: number): number => (i < 0 ? i : i === lost ? at(kept) : i > lost ? i - 1 : i);
  return {
    ...m,
    atoms: m.atoms.flatMap((a, i) => (i === lost ? [] : [{ ...a, ...(i === kept ? { hs: 0 } : {}), ...(a.tetra ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) } } : {}) }])),
    bonds: m.bonds.map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })),
    ...(m.groups ? { groups: m.groups.map((g) => ({ ...g, atoms: g.atoms.map(at) })) } : {}),
  };
}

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

/** What a name of two such words is of, or null where the last word is no such word. `read`: the name of a compound, with its structures. */
export function derivedRead(name: string, read: (text: string) => Read): Read | null {
  const text = textOf(name);
  const last = text.as.lastIndexOf(" ") + 1;
  const row = last ? new Words(text).at(last, "derivative").find((f) => f.end === name.length)?.row : undefined;
  if (!row) return null;
  const before = name.slice(0, last - 1);
  const stopped = (r: { stopped: Stop }, from = 0): Read => ({ stopped: { said: r.stopped.said, at: Math.min(r.stopped.at + from, last - 1), to: Math.min(r.stopped.to + from, last - 1) } });
  const none: Read = { stopped: { said: say.noDerivative(name.slice(last), before), at: last, to: name.length } };
  const given = (ways: (IdentityInput | null)[]): Read => {
    const made = ways.filter((w): w is IdentityInput => !!w);
    return made.length ? { ways: once(made) } : none;
  };
  if (row !== ANHYDRIDE) {
    const base = read(before);
    if ("stopped" in base) return stopped(base);
    return given(base.ways.map((m) => (row === OXIDE ? oxide(m) : row === N_OXIDE ? onNitrogen(m) : onCarbonyl(m, row))));
  }
  const acid = (word: string) => read(`${word} acid`);
  const one = acid(before);
  if (!("stopped" in one)) return given(one.ways.map((m) => (acidic(m).length === 1 ? joined(m, m) : within(m))));
  for (let k = before.indexOf(" "); k > 0; k = before.indexOf(" ", k + 1)) {
    const [p, q] = [acid(before.slice(0, k)), acid(before.slice(k + 1))];
    if (!("stopped" in p) && !("stopped" in q)) return given(p.ways.flatMap((m) => q.ways.map((n) => joined(m, n))));
  }
  return stopped(one);
}

function joined(m: IdentityInput, n: IdentityInput): IdentityInput | null {
  const [p, q] = [only(acidic(m)), only(acidic(n))];
  return p == null || q == null ? null : condensed(beside([m, n]), [p, m.atoms.length + q]);
}
