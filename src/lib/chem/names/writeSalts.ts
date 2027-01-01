/**
 * The name of a salt (P-65.6.2, P-77.1). An organic ion is named as the neutral compound it comes from, its ending changed for the ion's
 * (the rows of ./table/ions), and that name stands only where it is read back as the ion.
 */
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import * as say from "./refusals";
import { chargeOf, structureOf } from "./salts";
import { TABLE } from "./table/index";
import type { Row } from "./table";

type Draft = (input: IdentityInput, fourOnN?: boolean) => { name: string; sure: boolean } | { none: string };
type Named = { word: string; row?: Row; sure: boolean };

const full = (w: string) => w.replace(/\((\w)\)/g, "$1");
const neutral = (s = "") => s.replace(/\[O-\]/g, "O").replace(/\[S-\]/g, "S").replace(/\[NH3\+\]/g, "N");
const SALT = TABLE.filter((r) => r.kind === "salt" && r.status !== "read");
const HALIDES = TABLE.filter((r) => r.kind === "hydrohalide");
/** The word of each neutral ending or parent, and the ion's: the rows that differ by a hydron only. */
const ENDINGS = TABLE.filter((r) => r.status === "preferred" && (r.kind === "ester" || r.ester || (r.ion && r.kind !== "salt" && r.structure))).flatMap((to) =>
  TABLE.filter((from) => (from.kind === "suffix" || from.kind === "functional") && from !== to && !from.ester && !from.ion && from.structure === neutral(to.structure)).map((from) => ({ from: full(from.word), to })),
).sort((p, q) => q.from.length - p.from.length);
const PROBE = (charge: number) => SALT.find((r) => chargeOf(structureOf(r)) === charge)!.word;
const HYDRON = TABLE.find((r) => r.kind === "ion" && !r.structure)!;

function partsOf(m: IdentityInput): IdentityInput[] {
  const of = m.atoms.map(() => -1);
  const parts: number[][] = [];
  m.atoms.forEach((_, i) => {
    if (of[i] >= 0) return;
    const seen = new Set([i]);
    for (const x of seen) for (const b of m.bonds) if (b.a === x || b.b === x) seen.add(b.a === x ? b.b : b.a);
    for (const x of seen) of[x] = parts.length;
    parts.push([...seen].sort((a, b) => a - b));
  });
  return parts.map((atoms, k) => {
    const at = (x: number) => (x < 0 ? x : atoms.indexOf(x));
    return {
      atoms: atoms.map((x) => { const a = m.atoms[x]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) } } : a; }),
      bonds: m.bonds.filter((b) => of[b.a] === k).map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })),
    };
  });
}

/** An ion's name, and whether it is the preferred one. `reads`: whether a name is that of this ion. */
function ionNamed(m: IdentityInput, draft: Draft, reads: (word: string) => boolean): Named | null {
  const same = identity(m).text;
  const row = SALT.find((r) => identity(structureOf(r)).text === same) ?? TABLE.find((r) => r.ion && r.kind === "functional" && r.status === "preferred" && identity(structureOf(r)).text === same);
  if (row) return { word: row.word, row, sure: row.status === "preferred" };
  const held = m.atoms.map((a, i) => !!a.charge && !m.bonds.some((b) => (b.a === i && m.atoms[b.b].charge) || (b.b === i && m.atoms[b.a].charge)));
  const four = m.atoms.some((a, i) => held[i] && a.charge === 1 && !a.hs);
  const made = draft({ ...m, atoms: m.atoms.map((a, i) => (held[i] ? { ...a, charge: 0, hs: Math.max(0, (a.hs ?? 0) - a.charge!) } : a)) }, four);
  if ("none" in made) return null;
  for (const { from, to } of ENDINGS) {
    if (!made.name.endsWith(from)) continue;
    const word = made.name.slice(0, -from.length) + full(to.word);
    // (an alkoxide of a short chain with groups has a second way, and several such endings are written with brackets: neither is settled here)
    if (reads(word)) return { word, sure: made.sure && !four && (to.kind !== "ion" || m.atoms.filter((a) => a.el === "N" || a.el === "O" || a.el === "S").length === 1 && to.structure !== "*[O-]") };
  }
  for (let k = 1; chargeOf(m) === 1 && k <= m.atoms.length; k++) {
    const word = `${made.name.replace(/e$/, "")}-${k}-${HYDRON.word}`;
    if (reads(word)) return { word, sure: made.sure && !four && m.atoms.filter((a) => a.el === "N").length === 1 };
  }
  return null;
}

export function saltWritten(m: IdentityInput, draft: Draft, times: (n: number, grouped: boolean) => string): { name: string; sure: boolean } | { none: string } {
  if (m.groups?.length) return { none: say.noConfiguration };
  const kinds = new Map<string, { m: IdentityInput; n: number }>();
  for (const p of partsOf(m)) {
    const key = identity(p).text;
    kinds.set(key, { m: p, n: (kinds.get(key)?.n ?? 0) + 1 });
  }
  const all = [...kinds].map(([key, k]) => ({ ...k, key, charge: chargeOf(k.m) }));
  if (!all.some((k) => k.m.atoms.some((a) => a.el === "C"))) return { none: say.noSeveral };
  if (all.length === 2 && all.every((k) => !k.charge)) {
    const acid = all.flatMap((k) => HALIDES.filter((r) => identity(structureOf(r)).text === k.key).map((r) => ({ k, r })))[0];
    const base = all.find((k) => k !== acid?.k)!;
    const made = acid && base.n === 1 && base.m.atoms.some((a) => a.el === "N") ? draft(base.m) : null;
    return made && !("none" in made) ? { name: `${made.name} ${times(acid!.k.n, false)}${acid!.r.word}`, sure: false } : { none: say.noSeveral };
  }
  const plus = all.filter((k) => k.charge > 0);
  const minus = all.filter((k) => k.charge < 0);
  if (minus.length !== 1 || plus.length + 1 !== all.length || chargeOf(m)) return { none: say.noSeveral };
  const named = all.map((k) => {
    // (read beside a simple ion of the other sign: as many as cancel it)
    const reads = (word: string) => {
      const [c, a] = k.charge > 0 ? [word, PROBE(-1)] : [PROBE(1), word];
      const r = readName(`${c} ${a}`);
      return "readings" in r && r.readings.length === 1 && partsOf(r.readings[0].input).some((p) => identity(p).text === k.key);
    };
    return { k, ion: ionNamed(k.m, draft, reads) };
  });
  if (named.some((x) => !x.ion)) return { none: say.noIons };
  const said = named.map(({ k, ion }) => {
    const plain = ion!.row ? !ion!.row.apart : TABLE.some((r) => r.ester && full(r.word) === ion!.word);
    return { charge: k.charge, word: ion!.word, text: k.n === 1 ? ion!.word : plain ? times(k.n, false) + ion!.word : `${times(k.n, true)}(${ion!.word})`, sure: ion!.sure && (k.n === 1 || plain) };
  });
  const letters = (w: string) => w.replace(/[^a-z]/g, "");
  const cations = said.filter((s) => s.charge > 0).sort((p, q) => (letters(p.word) < letters(q.word) ? -1 : 1));
  return { name: [...cations, ...said.filter((s) => s.charge < 0)].map((s) => s.text).join(" "), sure: said.every((s) => s.sure) };
}
