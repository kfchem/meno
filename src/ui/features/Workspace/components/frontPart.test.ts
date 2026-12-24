/**
 * What is in front under the pointer on molecules in 3D (./frontPart): what
 * is drawn there and nothing else - each kind of thing a PDB entry's picture
 * holds, each at a place whose answer is known from where it was put, and a
 * whole grid of places against a count of its own of every ball, stick and
 * triangle drawn. All of it without WebGL: no picture is needed.
 */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { bondRadiusOf, STYLE_3D, type Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D, Turn3D } from "../store/types";
import { bondLines, heightOf, linesOf, lookOf, poseOf, RIBBON_REACH, seenOnPage, solidOf, WORLD_PER_ANGSTROM } from "../utils/molecule3d";
import { ribbonMesh } from "../utils/ribbon";
import { frontOf, frontPart, isBefore } from "./frontPart";

const A = WORLD_PER_ANGSTROM;
const down = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, 1000), new THREE.Vector3(0, 0, -1));
/** Half a turn about x: what was behind is in front, what was up is down. */
const OVER: Turn3D = [1, 0, 0, 0];

const chainAtoms = 4;
const RES = 5;
/** Named atoms of the entry below. */
const at = { ca: (k: number) => chainAtoms * k, o: (k: number) => chainAtoms * k + 1, cb: (k: number) => chainAtoms * k + 2, cg: (k: number) => chainAtoms * k + 3, behind: 20, before: 21, ion: 22, water: 23 };

/**
 * A made-up PDB entry: a helix of five residues along x, its band flat to
 * the viewer - 1.6 A wide in y, 0.3 A thick - its side chains down in y, a
 * two-atom ligand whose one atom stands 3 A behind the band at residue 1
 * and the other 3 A before it at residue 3 - each 0.9 A along from the
 * backbone atom, whose own ball is drawn that near a ligand -, an ion and a
 * water off to the side.
 */
function entry(extra: Partial<Molecule3D> = {}): Molecule3D {
  const atoms: Molecule3D["atoms"] = [];
  const names: string[] = [];
  const residueOf: number[] = [];
  const put = (el: string, name: string, residue: number, x: number, y: number, z: number) => {
    atoms.push({ el, x, y, z });
    names.push(name);
    residueOf.push(residue);
  };
  for (let k = 0; k < RES; k++) {
    put("C", "CA", k, 3.8 * k, 0, 0);
    put("O", "O", k, 3.8 * k, 1.2, 0);
    put("C", "CB", k, 3.8 * k, -1.5, 0);
    put("C", "CG", k, 3.8 * k, -3, 0);
  }
  put("C", "C1", RES, 4.7, 0, -3);
  put("O", "O1", RES, 10.5, 0, 3);
  put("Zn", "ZN", RES + 1, 0, 7, 0);
  put("O", "O", RES + 2, 15.2, 7, 0);
  const residue = (name: string, seq: number, more = {}) => ({ name, chain: "A", seq, iCode: "", standard: false, ...more });
  return {
    id: 1,
    at: { x: 0, y: 0 },
    atoms,
    bonds: Array.from({ length: RES }, (_, k) => [
      { a1: at.ca(k), a2: at.o(k), order: 1 },
      { a1: at.ca(k), a2: at.cb(k), order: 1 },
      { a1: at.cb(k), a2: at.cg(k), order: 1 },
    ]).flat(),
    biopolymer: {
      names,
      residueOf,
      residues: [...Array.from({ length: RES }, (_, k) => residue("LEU", k + 1, { standard: true })), residue("LIG", 101), residue("ZN", 102), residue("HOH", 201, { water: true as const })],
      structure: [...Array.from({ length: RES }, () => "helix" as const), null, null, null],
    },
    ...extra,
  };
}

/** Where on the page a molecule's atom stands, `dx`, `dy` ångströms from its middle. */
function placeOf(m: Molecule3D, i: number, turn?: Turn3D, dx = 0, dy = 0, style: Style3D = STYLE_3D): [number, number] {
  const p = seenOnPage(poseOf(m, solidOf(m, style), lookOf(m), turn))[i];
  return [p.x + dx * A, p.y + dy * A];
}
const pressed = (m: Molecule3D, [x, y]: [number, number], turn?: Turn3D, style: Style3D = STYLE_3D) => {
  const p = frontPart(m, style, { turn }, down(x, y));
  return p && { atom: p.atom, bond: p.bond, residue: p.residue, ...(p.near ? { near: true } : {}) };
};

describe("what is in front under the pointer, in a PDB entry drawn as ribbons", () => {
  const m = entry();

  it("is the band, where a ligand's ball is behind it: its residue's backbone atom, not the ball - and the ball, once it is in front", () => {
    expect(solidOf(m, STYLE_3D).radii.primary[at.behind]).toBeGreaterThan(0);
    expect(pressed(m, placeOf(m, at.behind))).toEqual({ atom: at.ca(1), bond: null, residue: 1 });
    expect(pressed(m, placeOf(m, at.behind, OVER), OVER)).toEqual({ atom: at.behind, bond: null, residue: null });
  });

  it("is the ligand's ball, where it is before the band or beside it, whatever backbone atom that is not drawn is near", () => {
    expect(pressed(m, placeOf(m, at.before))).toEqual({ atom: at.before, bond: null, residue: null });
    expect(pressed(m, placeOf(m, at.before, OVER), OVER)).toEqual({ atom: at.ca(3), bond: null, residue: 3 });
    // (a ball lower than the backbone atom, 1.2 Å beside it - within its easy reach - where no band is: the ball)
    const low = entry();
    low.atoms[at.behind] = { ...low.atoms[at.behind], x: 4.4, y: 1 };
    expect(pressed(low, placeOf(low, at.behind, undefined, 0, 0.1))).toEqual({ atom: at.behind, bond: null, residue: null });
  });

  it("is an ion's ball; and of a water, which ribbons leave out, nothing - until every atom is drawn", () => {
    expect(pressed(m, placeOf(m, at.ion))).toEqual({ atom: at.ion, bond: null, residue: null });
    expect(pressed(m, placeOf(m, at.water))).toBeNull();
    const all = entry({ look: "secondary" });
    expect(pressed(all, placeOf(all, at.water))).toEqual({ atom: at.water, bond: null, residue: null });
    expect(pressed(all, placeOf(all, at.ca(1)))).toEqual({ atom: at.ca(1), bond: null, residue: null });
  });

  it("is the atom itself where its atoms are shown with the ribbon and it stands out of the band; the band's residue, where it does not", () => {
    const both = entry({ chainsDrawn: { primary: { atoms: "shown" } } });
    // (the backbone oxygen, 1.2 Å off the line, past the band's edge at 0.8; the alpha carbon's ball, larger than the band is thick)
    expect(pressed(both, placeOf(both, at.o(2), undefined, 0, 0.1))).toEqual({ atom: at.o(2), bond: null, residue: null });
    expect(pressed(both, placeOf(both, at.ca(2)))).toEqual({ atom: at.ca(2), bond: null, residue: null });
    expect(pressed(both, placeOf(both, at.ca(2), undefined, 1.2, 0.6))).toMatchObject({ bond: null, residue: 2 });
    // its ribbon hidden: nothing there but the atoms
    const atoms = entry({ chainsDrawn: { primary: { ribbon: false, atoms: "shown" } } });
    expect(pressed(atoms, placeOf(atoms, at.ca(2), undefined, 1.2, 0.6))?.residue ?? null).toBeNull();
    // its atoms hidden: the ligand and the ion still, no side chain
    const bare = entry({ chainsDrawn: { primary: { atoms: "hidden" } } });
    expect(pressed(bare, placeOf(bare, at.ion))).toEqual({ atom: at.ion, bond: null, residue: null });
    expect(pressed(bare, placeOf(bare, at.cg(1)))).toBeNull();
  });

  it("is a side chain's ball or stick, where it is drawn - about what is bound - and nothing where it is not", () => {
    // (residue 1's, 3.1 Å from the ligand: drawn; residue 0's, 5.6 Å away: not)
    const [near, far] = [1, 0];
    expect(pressed(m, placeOf(m, at.cb(near)))).toEqual({ atom: at.cb(near), bond: null, residue: null });
    expect(pressed(m, placeOf(m, at.cb(near), undefined, 0, -0.75))).toEqual({ atom: null, bond: 3 * near + 2, residue: null });
    expect(pressed(m, placeOf(m, at.cb(far)))).toBeNull();
    expect(pressed(m, placeOf(m, at.cb(far), undefined, 0, -0.75))).toBeNull();
  });

  it("is a residue whose ribbon is near, by its backbone atom, within 1.3 Å of it - only where nothing at all is drawn", () => {
    // (above residue 2: the band ends 0.8 Å up)
    expect(pressed(m, placeOf(m, at.ca(2), undefined, 0, 0.7))).toEqual({ atom: at.ca(2), bond: null, residue: 2 });
    expect(pressed(m, placeOf(m, at.ca(2), undefined, 0, RIBBON_REACH - 0.05))).toEqual({ atom: at.ca(2), bond: null, residue: 2, near: true });
    expect(pressed(m, placeOf(m, at.ca(2), undefined, 0, RIBBON_REACH + 0.05))).toBeNull();
    // (a ball of another molecule there, far behind: the ball, whichever was placed last)
    const [x, y] = placeOf(m, at.ca(2), undefined, 0, RIBBON_REACH - 0.05);
    const ball: Molecule3D = { id: 2, at: { x, y, z: -20 }, atoms: [{ el: "Na", x: 0, y: 0, z: 0 }], bonds: [] };
    for (const both of [[m, ball], [ball, m]]) expect(frontOf(both, STYLE_3D, () => ({}), down(x, y))?.molecule.id).toBe(2);
  });
});

describe("what is in front under the pointer, in any molecule", () => {
  /** A bond across the page at z = 2, and an atom 2 Å under its middle. */
  const crossed = (z: number): Molecule3D => ({
    id: 1,
    at: { x: 3, y: -2 },
    atoms: [
      { el: "C", x: -1.5, y: 0, z },
      { el: "C", x: 1.5, y: 0, z },
      { el: "C", x: 0, y: 0, z: 0 },
    ],
    bonds: [{ a1: 0, a2: 1, order: 1 }],
  });

  it("is the stick that passes before a ball, and the ball that stands before a stick", () => {
    expect(pressed(crossed(2), placeOf(crossed(2), 2))).toEqual({ atom: null, bond: 0, residue: null });
    expect(pressed(crossed(-2), placeOf(crossed(-2), 2))).toEqual({ atom: 2, bond: null, residue: null });
  });

  it("is an atom at the joint its sticks make, where a look draws sticks alone, however they lean toward the viewer", () => {
    const sticks: Style3D = { ...STYLE_3D, primary: { ...STYLE_3D.primary, atoms: "sticks", bondRadius: 0.16 } };
    const m: Molecule3D = { id: 1, at: { x: 0, y: 0 }, atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 1.2, y: 0, z: 0.9 }], bonds: [{ a1: 0, a2: 1, order: 1 }] };
    expect(pressed(m, placeOf(m, 0, undefined, 0, 0, sticks), undefined, sticks)).toEqual({ atom: 0, bond: null, residue: null });
    expect(pressed(m, placeOf(m, 1, undefined, 0, 0, sticks), undefined, sticks)).toEqual({ atom: 1, bond: null, residue: null });
    expect(pressed(m, placeOf(m, 0, undefined, 0.6, 0, sticks), undefined, sticks)).toEqual({ atom: null, bond: 0, residue: null });
  });

  it("takes a ball by its own edge and no further", () => {
    const m: Molecule3D = { id: 1, at: { x: 0, y: 0 }, atoms: [{ el: "Na", x: 0, y: 0, z: 0 }], bonds: [] };
    const r = solidOf(m, STYLE_3D).radii.primary[0] / A;
    expect(pressed(m, placeOf(m, 0, undefined, r * 0.99))?.atom).toBe(0);
    expect(pressed(m, placeOf(m, 0, undefined, r * 1.01))).toBeNull();
  });

  it("is no bond, but nothing behind either, on a stick from a metal to a ring's centre", () => {
    const ring = Array.from({ length: 5 }, (_, i) => ({ el: "C", x: 1.2 * Math.cos((2 * Math.PI * i) / 5), y: 1.2 * Math.sin((2 * Math.PI * i) / 5), z: 0 }));
    const m: Molecule3D = { id: 1, at: { x: 0, y: 0 }, atoms: [{ el: "Fe", x: 3, y: 0, z: 0 }, ...ring, { el: "C", x: 1.7, y: 0, z: -4 }], bonds: [], centres: [{ metal: 0, atoms: [1, 2, 3, 4, 5] }] };
    expect(pressed(m, placeOf(m, 6))).toEqual({ atom: null, bond: null, residue: null });
  });

  it("is a bond the frame shown has, by the molecule's own number for it, and none it has not", () => {
    // (two carbons 1.5 Å apart, then 4 Å apart, their bonds found by distance)
    const m: Molecule3D = { id: 1, at: { x: 0, y: 0 }, atoms: [{ el: "C", x: -0.75, y: 0, z: 0 }, { el: "C", x: 0.75, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], bondsFrom: "distance", frames: [[-2, 0, 0, 2, 0, 0]] };
    expect(frontPart(m, STYLE_3D, { frame: 0 }, down(0, 0))?.bond).toBe(0);
    expect(frontPart(m, STYLE_3D, { frame: 1 }, down(0, 0))).toBeNull();
  });

  it("is, of molecules one before the other, the one that stands nearer the viewer, whichever was placed last - at one height, the last placed", () => {
    const one = (id: number, z?: number): Molecule3D => ({ id, at: { x: 0, y: 0, ...(z != null ? { z } : {}) }, atoms: [{ el: "C", x: 0, y: 0, z: 0 }], bonds: [] });
    const front = (ms: Molecule3D[]) => frontOf(ms, STYLE_3D, () => ({}), down(0, 0))?.molecule.id;
    expect(front([one(1, 30), one(2, 5)])).toBe(1);
    expect(front([one(1, 5), one(2, 30)])).toBe(2);
    expect(front([one(1, 5), one(2, 5)])).toBe(2);
    expect(frontOf([one(1, 5)], STYLE_3D, () => ({}), down(40, 0))).toBeNull();
    const part = { atom: 0, bond: null, residue: null };
    expect(isBefore({ ...part, distance: 9 }, { ...part, distance: 1, near: true })).toBe(true);
  });

  it("follows a molecule turned, moved, or shown in its other look, asked at the same place", () => {
    const m = entry();
    const p = placeOf(m, at.behind);
    expect(pressed(m, p)?.atom).toBe(at.ca(1));
    expect(pressed({ ...m, look: "secondary" }, p)?.atom).toBe(at.ca(1));
    expect(pressed({ ...m, look: "secondary" }, p)?.residue).toBeNull();
    expect(pressed({ ...m, at: { x: 500, y: 0 } }, p)).toBeNull();
    // (moved up the page by 2 Å: its band is off the place, farther than its easy reach)
    expect(pressed(m, p)?.residue).toBe(1);
    expect(pressed({ ...m, at: { x: 0, y: 2 * A } }, p)).toBeNull();
    expect(pressed(m, p)).toEqual({ atom: at.ca(1), bond: null, residue: 1 });
  });
});

describe("what is in front, against every ball, stick and triangle drawn, one by one", () => {
  /** What stands highest at a point of the page, by a count of its own: each ball's cap, each stick's (a capped cylinder's highest point there), each triangle of the ribbon's mesh. */
  function highest(m: Molecule3D, turn: Turn3D): (x: number, y: number) => string {
    const solid = solidOf(m, STYLE_3D);
    const look = lookOf(m);
    const q = new THREE.Quaternion(...turn);
    const o = new THREE.Vector3(m.at.x, m.at.y, heightOf(m, solid, look));
    const put = (v: THREE.Vector3) => v.clone().applyQuaternion(q).add(o);
    const places = solid.frames[0];
    const balls = m.atoms.map((_, i) => ({ p: put(new THREE.Vector3().fromArray(places, 3 * i)), r: solid.radii[look][i] }));
    const R = bondRadiusOf(STYLE_3D[look]) * A;
    const lineBond = m.bonds.flatMap((b, i) => Array.from({ length: linesOf(b.order) }, () => i));
    const sticks = (R > 0 ? bondLines(m, places, R) : []).map((l, k) => ({ a: put(l.a), b: put(l.b), r: l.r, bond: lineBond[k] })).filter((s) => balls[m.bonds[s.bond].a1].r > 0 && balls[m.bonds[s.bond].a2].r > 0);
    const mesh = solid.ribbons[look] ? ribbonMesh(places, solid.bands[look].runs, m.biopolymer!, "structure", 1, A, solid.bands[look].through) : null;
    const corner = (i: number) => put(new THREE.Vector3().fromArray(mesh!.positions, 3 * i));
    const triangles = mesh ? Array.from({ length: mesh.indices.length / 3 }, (_, f) => ({ t: [0, 1, 2].map((k) => corner(mesh.indices[3 * f + k])), residue: mesh.residues[mesh.indices[3 * f]] })) : [];
    return (x, y) => {
      let z = -Infinity;
      let what = "nothing";
      const take = (h: number, w: string) => {
        if (h > z) [z, what] = [h, w];
      };
      balls.forEach(({ p, r }, i) => {
        const rest = r * r - (x - p.x) ** 2 - (y - p.y) ** 2;
        if (r > 0 && rest >= 0) take(p.z + Math.sqrt(rest), `atom ${i}`);
      });
      for (const { a, b, r, bond } of sticks) {
        // (up the line at x, y: within the wall between two heights, and between the caps between two more)
        const u = b.clone().sub(a).normalize();
        const [px, py] = [x - a.x, y - a.y];
        const flat = px * u.x + py * u.y;
        const [k2, k1, k0] = [1 - u.z * u.z, -2 * flat * u.z, px * px + py * py - flat * flat - r * r];
        const disc = k1 * k1 - 4 * k2 * k0;
        if (disc < 0) continue;
        const wall = [(-k1 - Math.sqrt(disc)) / (2 * k2), (-k1 + Math.sqrt(disc)) / (2 * k2)];
        const caps = [-flat / u.z, (a.distanceTo(b) - flat) / u.z].sort((p, s) => p - s);
        const top = Math.min(wall[1], caps[1]);
        if (top >= Math.max(wall[0], caps[0])) take(a.z + top, `bond ${bond}`);
      }
      for (const { t: [a, b, c], residue } of triangles) {
        const d = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
        const v = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / d;
        const w = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / d;
        if (v >= 0 && w >= 0 && v + w <= 1) take(a.z + v * (b.z - a.z) + w * (c.z - a.z), `residue ${residue}`);
      }
      return what;
    };
  }

  it.each([
    ["ribbons", undefined],
    ["every atom", "secondary" as const],
    ["ribbons with every atom", undefined, { primary: { atoms: "shown" as const } }],
    ["a ribbon through the backbone atom of one residue shown", undefined, { primary: { atoms: "hidden" as const, residues: { shown: [2] } } }],
    ["a ribbon over every atom", "secondary" as const, { secondary: { ribbon: true } }],
  ])("is the same at each of 3 600 places, turned three ways: %s", (_, look, chainsDrawn?: Molecule3D["chainsDrawn"]) => {
    const line = entry({ ...(look ? { look } : {}), ...(chainsDrawn ? { chainsDrawn } : {}) });
    // (the middle residue out of line with the others, so that a ribbon through its atom is another than one smoothly past it)
    const m = { ...line, atoms: line.atoms.map((p, i) => (line.biopolymer!.residueOf[i] === 2 ? { ...p, z: p.z + 1.5 } : p)) };
    const seen = new Set<string>();
    for (const turn of [new THREE.Euler(0.2, 0.3, 0.1), new THREE.Euler(2, 0.4, 1), new THREE.Euler(-1.2, 2.5, 0.7)].map((e) => new THREE.Quaternion().setFromEuler(e).toArray() as Turn3D)) {
      const by = highest(m, turn);
      const reach = solidOf(m, STYLE_3D).reach[lookOf(m)];
      let other = 0;
      for (let i = 0; i < 60; i++)
        for (let j = 0; j < 60; j++) {
          const [x, y] = [(((i + 0.5) / 60) * 2 - 1) * reach, (((j + 0.5) / 60) * 2 - 1) * reach];
          const p = frontPart(m, STYLE_3D, { turn }, down(x, y));
          const said = !p || p.near ? "nothing" : p.residue != null ? `residue ${p.residue}` : p.atom != null ? `atom ${p.atom}` : `bond ${p.bond}`;
          seen.add(said.split(" ")[0]);
          if (said !== by(x, y)) other++;
        }
      expect(other).toBe(0);
    }
    // (in balls as large as the atoms themselves no bond shows; the band does, between the backbone atoms)
    expect([...seen].sort()).toEqual(["atom", ...(look ? [] : ["bond"]), "nothing", ...(look && !chainsDrawn ? [] : ["residue"])]);
  });
});
