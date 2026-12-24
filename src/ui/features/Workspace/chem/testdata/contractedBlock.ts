/**
 * Molfiles with contracted groups, written by hand from a drawing's atoms and bonds, and a reader of a molfile's own numbers: neither uses
 * any of Meno's writers, readers or perception, so that what Meno reads and writes is held against something else.
 */
import type { Model } from "../../store/types";

/** A group of a file: its atoms by their places in the drawing, its label, and the atoms it names as attachment points, one for each way out (none: it names none). */
export type FileGroup = { inside: readonly number[]; label: string; points?: readonly number[] };

/** How a file lists what it lists: its bonds in the drawing's order or the other way, and each group's bonds out in that order, the other way, or not at all. */
export type Listing = { v3?: boolean; bonds?: "as drawn" | "back"; out?: "as drawn" | "back" | "none" };

const three = (n: number) => String(n).padStart(3);
const four = (n: number) => (Math.round(n * 1e4) / 1e4).toFixed(4);

/** `m` as a molfile (V2000, or V3000), the groups `groups` contracted in it. */
export function blockOf(m: Model, groups: readonly FileGroup[] = [], { v3 = false, bonds = "as drawn", out = "as drawn" }: Listing = {}): string {
  const place = new Map(m.atoms.map((a, i) => [a.id, i + 1]));
  const rows = (bonds === "back" ? [...m.bonds].reverse() : m.bonds).map((b) => {
    // (3: a double bond marked as of neither E nor Z)
    const wedge = b.stereo === "up" ? 1 : b.stereo === "down" ? 6 : b.order === 2 && b.stereo === "either" ? 3 : 0;
    const turned = b.order === 1 && !!wedge && b.narrow === b.b;
    return { a: place.get(turned ? b.b : b.a)!, b: place.get(turned ? b.a : b.b)!, order: b.order, wedge };
  });
  const held = groups.map((g) => {
    const inside = new Set(g.inside.map((i) => i + 1));
    const crossing = rows.flatMap((b, i) => (inside.has(b.a) !== inside.has(b.b) ? [i + 1] : []));
    if (out === "back") crossing.reverse();
    const used = new Set<number>();
    const points = (g.points ?? []).flatMap((p): [number, number][] => {
      const c = crossing.find((k) => !used.has(k) && (rows[k - 1].a === p + 1 || rows[k - 1].b === p + 1));
      if (c == null) return [];
      used.add(c);
      return [[p + 1, rows[c - 1].a === p + 1 ? rows[c - 1].b : rows[c - 1].a]];
    });
    return { label: g.label, inside: g.inside.map((i) => i + 1), crossing, points };
  });
  const names = ["Al", "Br", "Cx"];
  if (v3) {
    return [
      "",
      "  a drawing",
      "",
      "  0  0  0     0  0            999 V3000",
      "M  V30 BEGIN CTAB",
      `M  V30 COUNTS ${m.atoms.length} ${rows.length} ${held.length} 0 0`,
      "M  V30 BEGIN ATOM",
      ...m.atoms.map((a, i) => `M  V30 ${i + 1} ${a.el} ${four(a.x)} ${four(a.y)} 0 0`),
      "M  V30 END ATOM",
      "M  V30 BEGIN BOND",
      ...rows.map((b, i) => `M  V30 ${i + 1} ${b.order} ${b.a} ${b.b}${b.wedge ? ` CFG=${b.wedge === 1 ? 1 : b.wedge === 3 ? 2 : 3}` : ""}`),
      "M  V30 END BOND",
      ...(held.length ? ["M  V30 BEGIN SGROUP"] : []),
      ...held.map(
        (g, k) =>
          `M  V30 ${k + 1} SUP 0 ATOMS=(${g.inside.length} ${g.inside.join(" ")})${out === "none" ? "" : ` XBONDS=(${g.crossing.length} ${g.crossing.join(" ")})`} LABEL=${g.label}${g.points.map(([p, o], q) => ` SAP=(3 ${p} ${o} ${names[q]})`).join("")}`,
      ),
      ...(held.length ? ["M  V30 END SGROUP"] : []),
      "M  V30 END CTAB",
      "M  END",
      "",
    ].join("\n");
  }
  const text = ["", "  a drawing", "", `${three(m.atoms.length)}${three(rows.length)}  0  0  0  0  0  0  0  0999 V2000`];
  for (const a of m.atoms) text.push(`${four(a.x).padStart(10)}${four(a.y).padStart(10)}${"0.0000".padStart(10)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
  for (const b of rows) text.push(`${three(b.a)}${three(b.b)}${three(b.order)}${three(b.wedge)}`);
  if (held.length) text.push(`M  STY${three(held.length)}${held.map((_, k) => ` ${three(k + 1)} SUP`).join("")}`);
  held.forEach((g, k) => {
    text.push(`M  SAL ${three(k + 1)}${three(g.inside.length)}${g.inside.map((i) => ` ${three(i)}`).join("")}`);
    if (out !== "none") text.push(`M  SBL ${three(k + 1)}${three(g.crossing.length)}${g.crossing.map((i) => ` ${three(i)}`).join("")}`);
    text.push(`M  SMT ${three(k + 1)} ${g.label}`);
    if (g.points.length) text.push(`M  SAP ${three(k + 1)}${three(g.points.length)}${g.points.map(([p, o], q) => ` ${three(p)} ${three(o)} ${names[q]}`).join("")}`);
  });
  return [...text, "M  END", ""].join("\n");
}

/** A molfile's atoms, its bonds (0-based; `wedge` 1 up, -1 down, narrow at `a`; `neither`: a double one marked as of neither E nor Z), as its lines say them - every atom and bond, contracted groups' too, their brackets and names left aside. */
export type Block = { atoms: { el: string; x: number; y: number }[]; bonds: { a: number; b: number; order: number; wedge: number; neither: boolean }[] };

/** The first connection table of `text`, V2000 or V3000. */
export function numbersOf(text: string): Block {
  const lines = text.split(/\r?\n/);
  const v3 = lines.findIndex((l) => l.includes("BEGIN CTAB"));
  if (v3 >= 0) {
    const of = (what: string) => {
      const from = lines.findIndex((l, i) => i > v3 && l.includes(`BEGIN ${what}`));
      const to = lines.findIndex((l, i) => i > from && l.includes(`END ${what}`));
      return from < 0 ? [] : lines.slice(from + 1, to).map((l) => l.replace(/^M {2}V30 /, "").trim().split(/\s+/));
    };
    return {
      atoms: of("ATOM").map((f) => ({ el: f[1], x: Number(f[2]), y: Number(f[3]) })),
      bonds: of("BOND").map((f) => {
        const cfg = f.find((x) => x.startsWith("CFG="))?.slice(4);
        return { a: Number(f[2]) - 1, b: Number(f[3]) - 1, order: Number(f[1]), wedge: cfg === "1" ? 1 : cfg === "3" ? -1 : 0, neither: f[1] === "2" && cfg === "2" };
      }),
    };
  }
  const at = lines.findIndex((l) => l.includes("V2000"));
  const [na, nb] = [Number(lines[at].slice(0, 3)), Number(lines[at].slice(3, 6))];
  return {
    atoms: lines.slice(at + 1, at + 1 + na).map((l) => ({ el: l.slice(31, 34).trim(), x: Number(l.slice(0, 10)), y: Number(l.slice(10, 20)) })),
    bonds: lines.slice(at + 1 + na, at + 1 + na + nb).map((l) => {
      const w = Number(l.slice(9, 12));
      const order = Number(l.slice(6, 9));
      return { a: Number(l.slice(0, 3)) - 1, b: Number(l.slice(3, 6)) - 1, order, wedge: w === 1 ? 1 : w === 6 ? -1 : 0, neither: order === 2 && w === 3 };
    }),
  };
}

const NUMBER: Record<string, number> = { H: 1, C: 6, N: 7, O: 8, F: 9, S: 16, Cl: 17 };

/** The atoms at each step out from `from`'s neighbour `to` - a double bond's far end once more - each step's numbers, highest first: compared step by step, as R and S are given. */
function stepsOut(b: Block, from: number, to: number): string {
  const near = (i: number) => b.bonds.flatMap((x) => (x.a === i ? [{ i: x.b, order: x.order }] : x.b === i ? [{ i: x.a, order: x.order }] : []));
  let edge: { i: number; came: number; path: number[] }[] = [{ i: to, came: from, path: [from, to] }];
  const out: string[] = [String(NUMBER[b.atoms[to].el]).padStart(2, "0")];
  for (let step = 0; step < 7 && edge.length; step++) {
    const numbers: number[] = [];
    const next: typeof edge = [];
    for (const e of edge) {
      for (const n of near(e.i)) {
        const again = n.i !== e.came && e.path.includes(n.i);
        if (n.i !== e.came) numbers.push(NUMBER[b.atoms[n.i].el]);
        for (let k = 1; k < n.order; k++) numbers.push(NUMBER[b.atoms[n.i].el]);
        if (n.i !== e.came && !again) next.push({ i: n.i, came: e.i, path: [...e.path, n.i] });
      }
    }
    out.push(numbers.sort((p, q) => q - p).map((n) => String(n).padStart(2, "0")).join(""));
    edge = next;
  }
  return out.map((s) => s.padEnd(60, "0")).join("|");
}

/**
 * What a molfile says of configuration by its own numbers - R or S of each centre with a wedge narrow at it, E or Z of each double bond of
 * C and N with a neighbour at both ends, but one marked as of neither, or with both groups of an end to one side of it and neither of them
 * alone near its line - as one text, sorted: read from its coordinates and marks alone.
 */
export function saidByNumbers(text: string): string {
  const b = numbersOf(text);
  const near = (i: number) => b.bonds.flatMap((x) => (x.a === i ? [x.b] : x.b === i ? [x.a] : []));
  const ranked = (i: number, ns: number[]) => ns.map((n) => ({ n, key: stepsOut(b, i, n) })).sort((p, q) => (p.key < q.key ? 1 : p.key > q.key ? -1 : 0));
  const out: string[] = [];
  b.atoms.forEach((c, i) => {
    const wedges = b.bonds.filter((x) => x.wedge && x.a === i);
    const ns = near(i);
    if (!wedges.length || ns.length < 3) return;
    const order = ranked(i, ns);
    if (order.some((o, k) => k > 0 && o.key === order[k - 1].key)) return;
    // (each neighbour's depth: that of its wedge; three neighbours, the H behind or before them all)
    const at = order.slice(0, 3).map(({ n }) => [b.atoms[n].x - c.x, b.atoms[n].y - c.y, wedges.find((w) => w.b === n)?.wedge ?? 0]);
    const [u, v, w] = at;
    let volume = u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
    // (where the wedge is the fourth's, of the lowest number: the three others lie the other way of it)
    if (Math.abs(volume) < 1e-6 && order[3]) {
      const lowest = wedges.find((x) => x.b === order[3].n)?.wedge ?? 0;
      const turn = (p: number[], q: number[]) => p[0] * q[1] - p[1] * q[0];
      volume = -lowest * (turn(u, v) + turn(v, w) + turn(w, u));
    }
    out.push(Math.abs(volume) < 1e-3 ? "?" : volume > 0 ? "S" : "R");
  });
  for (const x of b.bonds) {
    if (x.order !== 2 || x.neither || ![x.a, x.b].every((i) => ["C", "N"].includes(b.atoms[i].el))) continue;
    const ends = [ranked(x.a, near(x.a).filter((n) => n !== x.b)), ranked(x.b, near(x.b).filter((n) => n !== x.a))];
    if (ends.some((e) => !e.length || (e.length > 1 && e[0].key === e[1].key))) continue;
    if (inRing(b, x.a, x.b)) continue;
    const [p, q] = [b.atoms[x.a], b.atoms[x.b]];
    // (how far to the side of the double bond's line the bond to `n` goes, of its length: the sine of the angle between them)
    const side = (from: { x: number; y: number }, n: number) => {
      const [ux, uy, vx, vy] = [q.x - p.x, q.y - p.y, b.atoms[n].x - from.x, b.atoms[n].y - from.y];
      return (ux * vy - uy * vx) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
    };
    // (an end's first group straight on from the bond: on the side its second is not; both to one side, the one within 20 degrees of the
    //  line and 10 nearer to it than the other is taken for the one across it, and else neither side is told)
    const sideAt = (from: { x: number; y: number }, [first, second]: { n: number }[]) => {
      const s = side(from, first.n);
      if (!second) return s;
      const t = side(from, second.n);
      if (Math.abs(s) < 0.05) return -t;
      if (Math.abs(t) < 0.05 || s > 0 !== t > 0) return s;
      const [f, g] = [s, t].map((x) => (Math.asin(Math.min(1, Math.abs(x))) * 180) / Math.PI);
      return Math.min(f, g) < 20 && Math.abs(f - g) >= 10 ? (f < g ? -t : s) : null;
    };
    const [s, t] = [sideAt(p, ends[0]), sideAt(q, ends[1])];
    if (s == null || t == null) continue;
    out.push(Math.min(Math.abs(s), Math.abs(t)) < 0.05 ? "?" : s > 0 === t > 0 ? "Z" : "E");
  }
  return out.sort().join(" ");
}

/** Whether the bond of `p` and `q` is of a ring. */
function inRing(b: Block, p: number, q: number): boolean {
  const seen = new Set([p]);
  const edge = [p];
  for (const i of edge) {
    for (const x of b.bonds) {
      const n = x.a === i ? x.b : x.b === i ? x.a : null;
      if (n == null || seen.has(n) || (i === p && n === q)) continue;
      if (n === q) return true;
      seen.add(n);
      edge.push(n);
    }
  }
  return false;
}

/** The constitution a molfile says by its own numbers, as one text: each atom with what is bonded to it, told apart as far as that reaches, sorted. */
export function bondedByNumbers(text: string): string {
  const b = numbersOf(text);
  let names = b.atoms.map((a) => a.el);
  for (let turn = 0; turn < 6; turn++) {
    const next = names.map((n, i) => `${n}(${b.bonds.flatMap((x) => (x.a === i ? [x.order + names[x.b]] : x.b === i ? [x.order + names[x.a]] : [])).sort().join(",")})`);
    // (each name shortened to its place among the names there are)
    const all = [...new Set(next)].sort();
    names = next.map((n) => `${b.atoms[next.indexOf(n)].el}${all.indexOf(n)}`);
    if (turn === 5) return `${all.join(";")} / ${names.sort().join(" ")}`;
  }
  return "";
}

/** The valences each element takes, lowest first: its hydrogens are what its bonds leave of the first that holds them. */
const TAKES: Record<string, number[]> = { B: [3], C: [4], Si: [4], N: [3], P: [3, 5], O: [2], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1] };

/** The elements of a row by their outer electrons: with a charge, an atom takes what the neutral one with as many electrons does (N+ as C, O- as F). */
const ROWS = [["B", "C", "N", "O", "F"], ["Al", "Si", "P", "S", "Cl"]];
const takes = (el: string, charge: number): number[] | undefined => {
  if (!charge) return TAKES[el];
  const row = ROWS.find((r) => r.includes(el));
  return row && TAKES[row[row.indexOf(el) - charge]];
};

/**
 * The formula a molfile says by its own numbers, in Hill order: each atom's hydrogens the valence the file gives it less its bonds, or, where
 * it gives none, what the first of its element's valences that holds them leaves (none for a metal's). A coordinate bond (V3000's 9, from
 * the donor to the metal) is a bond of the metal's and none of the donor's. Of several tables - a salt's ions in a reaction file, each its
 * own - the formula of them all.
 */
export function formulaByNumbers(text: string): string {
  const count = new Map<string, number>();
  for (const table of text.split(/^M {2}END\r?$/m)) if (/V2000|BEGIN CTAB/.test(table)) countInto(count, table);
  const first = count.has("C") ? ["C", "H"] : [];
  const rest = [...count.keys()].filter((el) => !first.includes(el)).sort();
  const order = [...first.filter((el) => count.has(el)), ...rest];
  return order.map((el) => `${el}${count.get(el)! > 1 ? count.get(el) : ""}`).join("");
}

/** The atoms of one table, its hydrogens among them, added to `count`. */
function countInto(count: Map<string, number>, text: string): void {
  const b = numbersOf(text);
  const lines = text.split(/\r?\n/);
  const v2 = lines.findIndex((l) => l.includes("V2000"));
  const given = b.atoms.map((_, i) => {
    if (v2 >= 0) return Number(lines[v2 + 1 + i].slice(48, 51)) || null;
    const said = lines.filter((l) => l.startsWith(`M  V30 ${i + 1} ${b.atoms[i].el} `)).map((l) => /\bVAL=(-?\d+)/.exec(l)?.[1])[0];
    return said ? Number(said) : null;
  });
  const charge = new Map<number, number>();
  for (const l of lines) {
    if (l.startsWith("M  CHG")) for (const [, i, q] of l.slice(9).matchAll(/(\d+)\s+(-?\d+)/g)) charge.set(Number(i) - 1, Number(q));
    const v3 = /^M {2}V30 (\d+) [A-Z*]\S* .*\bCHG=(-?\d+)/.exec(l);
    if (v3) charge.set(Number(v3[1]) - 1, Number(v3[2]));
  }
  const add = (el: string, n: number) => n && count.set(el, (count.get(el) ?? 0) + n);
  b.atoms.forEach((a, i) => {
    const bonds = b.bonds.reduce((t, x) => t + (x.order === 9 ? (x.b === i ? 1 : 0) : x.a === i || x.b === i ? x.order : 0), 0);
    add(a.el, 1);
    // (a valence written 15, or -1, is none at all)
    const valence = given[i] == null ? (takes(a.el, charge.get(i) ?? 0)?.find((v) => v >= bonds) ?? bonds) : given[i] === 15 || given[i] === -1 ? 0 : given[i]!;
    add("H", Math.max(0, valence - bonds));
  });
}
