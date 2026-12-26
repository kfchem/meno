import { describe, expect, it } from "vitest";
import { atomParities } from "./ctfileParity";
import { writeMolfile, type WriterModel } from "./molWriter";

// The atom stereo parity a CTfile carries (BIOVIA, "CTfile Formats", Appendix A, *Stereo Notes*), against the text's own definition worked
// here in space, apart from the reader: the atoms round the centre numbered in increasing atom number, a hydrogen the highest; seen with
// atom 4 behind the plane of 1, 2 and 3, clockwise is 1, counterclockwise 2.

type P = { x: number; y: number; z: number };
const sub = (p: P, q: P): P => ({ x: p.x - q.x, y: p.y - q.y, z: p.z - q.z });
const cross = (p: P, q: P): P => ({ x: p.y * q.z - p.z * q.y, y: p.z * q.x - p.x * q.z, z: p.x * q.y - p.y * q.x });
const dot = (p: P, q: P) => p.x * q.x + p.y * q.y + p.z * q.z;
const unit = (p: P): P => {
  const l = Math.hypot(p.x, p.y, p.z) || 1;
  return { x: p.x / l, y: p.y / l, z: p.z / l };
};

/** The parity by the text's definition: each neighbour where the drawing puts it, lifted toward the viewer on a wedge and away on hashes
 *  narrow at the centre; an H not drawn opposite the three drawn. */
function byTheText(m: WriterModel, centre: number): 1 | 2 {
  const at = new Map(m.atoms.map((a, i) => [a.id, { a, i }]));
  const c = at.get(centre)!.a;
  const groups = m.bonds
    .filter((b) => b.a === centre || b.b === centre)
    .map((b) => {
      const n = b.a === centre ? b.b : b.a;
      const lift = (b.stereo === "up" || b.stereo === "down") && (b.narrow ?? centre) === centre ? (b.stereo === "up" ? 0.8 : -0.8) : 0;
      const p = at.get(n)!.a;
      return { rank: p.el === "H" ? Infinity : at.get(n)!.i, v: unit({ x: p.x - c.x, y: p.y - c.y, z: lift }) };
    });
  if (groups.length === 3) {
    const s = groups.reduce((t, g) => ({ x: t.x + g.v.x, y: t.y + g.v.y, z: t.z + g.v.z }), { x: 0, y: 0, z: 0 });
    groups.push({ rank: Infinity, v: unit({ x: -s.x, y: -s.y, z: -s.z }) });
  }
  const [v1, v2, v3, v4] = groups.sort((g, h) => g.rank - h.rank).map((g) => g.v);
  // (the plane's normal by the right hand from 1 to 2 to 3: pointing toward 4 - away from the viewer - where 1, 2, 3 turn clockwise)
  return dot(cross(sub(v2, v1), sub(v3, v1)), v4) > 0 ? 1 : 2;
}

/** A centre (id 1) with groups at the given angles, each its element, the bond `wedged` (by its place) a wedge or hashes narrow at the
 *  centre; ids from 2 in the order given, so atom numbers follow it. */
function centreWith(groups: readonly { el: string; deg: number }[], wedged: number, stereo: "up" | "down"): WriterModel {
  const atoms = [{ id: 1, el: "C", x: 0, y: 0 }, ...groups.map((g, k) => ({ id: k + 2, el: g.el, x: Math.cos((g.deg * Math.PI) / 180), y: Math.sin((g.deg * Math.PI) / 180) }))];
  const bonds = groups.map((_, k) => ({ a: 1, b: k + 2, order: 1 as const, ...(k === wedged ? { stereo, narrow: 1 } : {}) }));
  return { atoms, bonds };
}

describe("atom stereo parity, as the CTfile text defines it", () => {
  it("agrees with the text's definition worked in space: bromochlorofluoromethane both hands, its H left out and drawn, in each atom order", () => {
    const sets = [
      [{ el: "F", deg: 90 }, { el: "Cl", deg: 210 }, { el: "Br", deg: 330 }],
      [{ el: "Br", deg: 90 }, { el: "F", deg: 210 }, { el: "Cl", deg: 330 }],
      [{ el: "Cl", deg: 90 }, { el: "Br", deg: 210 }, { el: "F", deg: 330 }],
      [{ el: "F", deg: 90 }, { el: "Cl", deg: 180 }, { el: "Br", deg: 300 }, { el: "H", deg: 0 }],
      [{ el: "H", deg: 90 }, { el: "F", deg: 180 }, { el: "Cl", deg: 300 }, { el: "Br", deg: 20 }],
    ];
    const seen = new Set<number>();
    for (const groups of sets) {
      for (let w = 0; w < groups.length; w++) {
        for (const stereo of ["up", "down"] as const) {
          const m = centreWith(groups, w, stereo);
          const p = atomParities(m).get(1);
          if (p == null) continue;
          expect(p, `${groups.map((g) => g.el).join(",")} ${stereo} on ${groups[w].el}`).toBe(byTheText(m, 1));
          seen.add(p);
        }
      }
    }
    expect([...seen].sort()).toEqual([1, 2]);
  });

  it("is 3 at a centre on a wavy bond, and none where no configuration is stated", () => {
    const wavy: WriterModel = { atoms: centreWith([{ el: "F", deg: 90 }, { el: "Cl", deg: 210 }, { el: "Br", deg: 330 }], 0, "up").atoms, bonds: centreWith([{ el: "F", deg: 90 }, { el: "Cl", deg: 210 }, { el: "Br", deg: 330 }], 0, "up").bonds.map((b, k) => (k === 0 ? { ...b, stereo: "wavy" as const } : b)) };
    expect(atomParities(wavy).get(1)).toBe(3);
    const plain: WriterModel = { ...wavy, bonds: wavy.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })) };
    expect(atomParities(plain).size).toBe(0);
  });

  it("is that of the centre, not of an atom hydrogen bonds bring as many lines to, the end a wedge is narrow at not said", () => {
    const m = centreWith([{ el: "O", deg: 90 }, { el: "Cl", deg: 210 }, { el: "Br", deg: 330 }], 0, "up");
    const o = m.atoms.find((a) => a.el === "O")!;
    // (the wedge written from its O, which has two waters held to it: three lines there as at the centre)
    const turned = m.bonds.map((b) => (b.stereo ? { ...b, a: o.id, b: 1, narrow: undefined } : b));
    const waters = [90, 91].map((id, k) => ({ ...o, id, x: o.x + k * 2 - 1, y: o.y + 1 }));
    const held = waters.map((w) => ({ a: o.id, b: w.id, order: 1 as const, hydrogen: true }));
    expect(atomParities({ ...m, atoms: [...m.atoms, ...waters], bonds: [...turned, ...held] })).toEqual(atomParities(m));
    expect(atomParities(m).get(1)).toBeDefined();
  });

  it("is written in the atom block: V2000's sss, the third field after the symbol, and V3000's CFG", () => {
    const m = centreWith([{ el: "F", deg: 90 }, { el: "Cl", deg: 210 }, { el: "Br", deg: 330 }], 0, "up");
    const p = atomParities(m).get(1)!;
    const v2000 = writeMolfile(m, { version: "V2000" });
    const line = v2000.split("\n").find((l) => / C {3}/.test(l.slice(30, 35)))!;
    // (xxxxx.xxxx three times, a space, the symbol in 3, dd in 2, ccc in 3, then sss: characters 40 to 42)
    expect(Number(line.slice(39, 42))).toBe(p);
    const others = v2000.split("\n").filter((l) => /^ +-?\d+\.\d{4} +-?\d+\.\d{4} +-?\d+\.\d{4} (F|Cl|Br)/.test(l));
    expect(others.map((l) => Number(l.slice(39, 42)))).toEqual([0, 0, 0]);
    const v3000 = writeMolfile(m, { version: "V3000" });
    expect(v3000.split("\n").filter((l) => / CFG=/.test(l) && /^M {2}V30 \d+ [A-Z][a-z]? /.test(l) && !/^M {2}V30 \d+ \d+ \d+ \d+/.test(l))).toEqual([expect.stringMatching(new RegExp(`^M  V30 1 C .* CFG=${p}$`))]);
  });
});

type Drawn = { el: string; on: number; deg: number; order?: 1 | 2; stereo?: "up" | "down" | "wavy"; closes?: number };
/** A structure drawn atom by atom: each atom after the first placed at `deg` from the atom it is bonded to (`on`, by id), ids from 1 in
 *  the order given, so that atom numbers follow it; a bond's stereo narrow at `on`; `closes` a ring by a single bond to that atom. */
function drawn(centre: string, rest: readonly Drawn[]): WriterModel {
  const atoms: WriterModel["atoms"] = [{ id: 1, el: centre, x: 0, y: 0 }];
  const bonds: WriterModel["bonds"] = [];
  for (const r of rest) {
    const from = atoms[r.on - 1];
    const id = atoms.length + 1;
    atoms.push({ id, el: r.el, x: from.x + Math.cos((r.deg * Math.PI) / 180), y: from.y + Math.sin((r.deg * Math.PI) / 180) });
    bonds.push({ a: r.on, b: id, order: r.order ?? 1, ...(r.stereo ? { stereo: r.stereo, narrow: r.on } : {}) });
    if (r.closes) bonds.push({ a: id, b: r.closes, order: 1 });
  }
  return { atoms, bonds };
}

/** A phenyl ring on its ipso carbon `ipso` (by id), bonded to it along `deg`; its five other carbons added after, from id `from`. */
function phenyl(ipso: number, deg: number, from: number): Drawn[] {
  return [0, 1, 2, 3, 4].map((k) => ({ el: "C", on: k ? from + k - 1 : ipso, deg: deg + 60 - 60 * k, order: (k % 2 ? 1 : 2) as 1 | 2, ...(k === 4 ? { closes: ipso } : {}) }));
}

describe("atom stereo parity, worked out by hand from the CTfile's definition, at the centres and hydrogens the core reads", () => {
  // The definition, in our words: number the four atoms round the centre by their place in the atom block, lowest first, a hydrogen
  // (drawn or not) last; look at the centre from the side where atom 4 is behind the plane of atoms 1, 2 and 3; 1, 2, 3 turning
  // clockwise is parity 1, counterclockwise 2. A centre at an either (wavy) bond is 3, whatever its atoms.

  it("a carbon centre both ways round: bromochlorofluoromethane, F on a wedge, then on hashes", () => {
    // C is atom 1; F (2) straight up, Cl (3) lower left, Br (4) lower right; the H is not drawn. Numbered round the centre: F 1, Cl 2,
    // Br 3, H 4. F on a wedge comes toward the viewer, so the H points away: seen from the front, H is behind, and F (top) to Cl
    // (lower left) to Br (lower right) turns counterclockwise - parity 2. F on hashes goes away, the H comes toward the viewer: the
    // centre is seen from behind the paper, where the same turn is clockwise - parity 1.
    const groups = (stereo: "up" | "down") => drawn("C", [{ el: "F", on: 1, deg: 90, stereo }, { el: "Cl", on: 1, deg: 210 }, { el: "Br", on: 1, deg: 330 }]);
    expect(atomParities(groups("up")).get(1)).toBe(2);
    expect(atomParities(groups("down")).get(1)).toBe(1);
  });

  it("a P(V) centre whose fourth group is its H: methyl phenylphosphinate, H-P(=O)(OMe)Ph, both ways round", () => {
    // P is atom 1: =O (2) up, the ester O (3) lower left, the phenyl's ipso C (4) lower right, the methyl and the ring after. P has
    // four bonds to O, O and C (orders summing to 4): as P(V) it carries one H, so it is a centre of four groups - the H the fourth.
    // Numbered: =O 1, OMe 2, C 3, H 4. The ester O on a wedge comes toward the viewer, the H goes away: from the front, top to lower
    // left to lower right turns counterclockwise - parity 2; on hashes, seen from behind, clockwise - parity 1.
    const ester = (stereo: "up" | "down") =>
      drawn("P", [{ el: "O", on: 1, deg: 90, order: 2 }, { el: "O", on: 1, deg: 210, stereo }, { el: "C", on: 1, deg: 330 }, { el: "C", on: 3, deg: 270 }, ...phenyl(4, 330, 6)]);
    expect(atomParities(ester("up")).get(1)).toBe(2);
    expect(atomParities(ester("down")).get(1)).toBe(1);
  });

  it("is 3 at a sulfoxide's S and a phosphine's P on a wavy bond: each a centre by its lone pair", () => {
    // Methyl phenyl sulfoxide, the wavy bond from S to the methyl: the S keeps its lone pair, so it is a stereocentre whose
    // configuration the wavy bond leaves open - an either bond, parity 3.
    const sulfoxide = drawn("S", [{ el: "C", on: 1, deg: 90, stereo: "wavy" }, { el: "O", on: 1, deg: 330, order: 2 }, { el: "C", on: 1, deg: 210 }, ...phenyl(4, 210, 5)]);
    expect(atomParities(sulfoxide).get(1)).toBe(3);
    // Ethyl methyl phenyl phosphine, the wavy bond from P to the methyl: the same - parity 3.
    const phosphine = drawn("P", [{ el: "C", on: 1, deg: 90, stereo: "wavy" }, { el: "C", on: 1, deg: 330 }, { el: "C", on: 3, deg: 30 }, { el: "C", on: 1, deg: 210 }, ...phenyl(5, 210, 6)]);
    expect(atomParities(phosphine).get(1)).toBe(3);
  });

  it("writes none where the text numbers no four atoms or there is no centre", () => {
    // The phosphine with a wedge: three atoms round the P and a lone pair - the text numbers four atoms, so no parity is written.
    const phosphine = drawn("P", [{ el: "C", on: 1, deg: 90, stereo: "up" }, { el: "C", on: 1, deg: 330 }, { el: "C", on: 3, deg: 30 }, { el: "C", on: 1, deg: 210 }, ...phenyl(5, 210, 6)]);
    expect(atomParities(phosphine).size).toBe(0);
    // Ethyl methyl phenyl amine on a wavy bond: its N turns inside out, no centre.
    const amine = drawn("N", [{ el: "C", on: 1, deg: 90, stereo: "wavy" }, { el: "C", on: 1, deg: 330 }, { el: "C", on: 3, deg: 30 }, { el: "C", on: 1, deg: 210 }, ...phenyl(5, 210, 6)]);
    expect(atomParities(amine).size).toBe(0);
    // Chlorofluoromethane with one of its two H drawn, the Cl on a wavy bond: two H on the carbon, no centre.
    const ch2 = drawn("C", [{ el: "Cl", on: 1, deg: 90, stereo: "wavy" }, { el: "F", on: 1, deg: 210 }, { el: "H", on: 1, deg: 330 }]);
    expect(atomParities(ch2).size).toBe(0);
  });
});
