import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { TAU, follow } from "../../../theme/motion";
import { BAND_OF_DISC, clickSpread, DISC_OF_BOND, DRAW_BACK_MS, SELECTION_DEPTH, SELECTION_SHADE, SPREAD_MS } from "./selectionShade";
import type { Bond, Model } from "../store/types";
import { roomFor, selectedParts, type ShadedPart } from "./selectionParts";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
import { bondIn, shadeAlone } from "./hoverBand";

/** A part of the drawing shaded as selected, how far into view, and where it was last. */
type Part = ShadedPart & { level: number };

const white = new THREE.Color("#ffffff");
const shade = new THREE.Color(SELECTION_SHADE);
const tint = new THREE.Color();
const place = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();
const spot = new THREE.Vector3();
const upright = new THREE.Vector3(0, 0, 1);

/** A bond's shade selected without its atoms: its own mesh, its shape's key, and where its bond was last found in the drawing. */
type Alone = { mesh: THREE.Mesh; key: string; found: { in: DrawnLayout; at: ReturnType<typeof bondIn> } | null };

/** A mesh of a shade alone, none of it picked. */
function aloneShade(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ depthWrite: false, toneMapped: false }));
  mesh.renderOrder = -2;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh;
}

/** A shade alone taken out of `group` and of `alone`, and let go. */
function dropAlone(group: THREE.Group | null, alone: Map<string, Alone>, k: string, a: Alone) {
  group?.remove(a.mesh);
  a.mesh.geometry.dispose();
  (a.mesh.material as THREE.Material).dispose();
  alone.delete(k);
}

/** An instanced mesh of `room` shadings of `geometry`, each its own colour, none of them picked. */
function shadings(geometry: THREE.BufferGeometry, room: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ depthWrite: false, toneMapped: false }), room);
  // (each instance's colour there before the material is first made, which reads it only then)
  mesh.setColorAt(0, white);
  mesh.count = 0;
  mesh.renderOrder = -2;
  // (under all the drawing, never in the way of a press)
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh;
}

/**
 * What is selected of the drawing, shaded under it: a disc under each atom,
 * a band under each bond - a bond selected without its atoms, in the shape
 * of its highlight under the pointer (hoverBand `bondBand`), in the
 * selection's colour. Each part comes into view and goes out of it
 * rather than appear and vanish (TAU.quick), the page's white going over
 * to the shade, so that where parts overlap it stays even. A drawing of
 * tens of thousands of atoms selected whole is two meshes, its parts
 * instances of them, coloured as they come and go without drawing the
 * canvas's components again.
 */
export default function SelectionShade2D({
  shown,
  atoms,
  color,
  bonds,
  click,
  depth = SELECTION_DEPTH,
}: {
  shown: Model;
  atoms: ReadonlySet<number>;
  bonds: ReadonlySet<number>;
  /** Its shade, where it is not the selection's: a structure pointed at, at half its strength (`POINTED_SHADE`). */
  color?: string;
  /** The atom a click selected last (the store's `clickShade`): its shade spreading, or drawing back. */
  click?: { atomId: number; at: number; fresh: boolean; back: boolean } | null;
  /** Where its discs and bands lie, where it is another's: under the selection's (`SELECTION_DEPTH`), over a ring's fill (-0.05). */
  depth?: { disc: number; band: number };
}) {
  const clicked = useRef(click);
  clicked.current = click;
  const own = useMemo(() => (color ? new THREE.Color(color) : shade), [color]);
  /** The key of the atom whose shade spreads or draws back now, and how far: none once it is there. */
  const spreading = (): { key: string; f: number; back: boolean } | null => {
    const c = clicked.current;
    if (!c || !c.fresh) return null;
    const t = performance.now() - c.at;
    if (t >= (c.back ? DRAW_BACK_MS : SPREAD_MS)) return null;
    return { key: `a${c.atomId}`, f: clickSpread(t, c.back), back: c.back };
  };
  const invalidate = useThree((s) => s.invalidate);
  const parts = useRef(new Map<string, Part>());
  const chosen = useRef(new Set<string>());
  const r = DISC_OF_BOND * NOMINAL_BOND_LENGTH;
  const disc = useMemo(() => new THREE.CircleGeometry(r, 32), [r]);
  const band = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const meshes = useRef<{ discs: THREE.InstancedMesh; bands: THREE.InstancedMesh } | null>(null);
  const group = useRef<THREE.Group>(null!);
  // (a bond selected without its atoms: shaped as its highlight is, where the drawing draws it)
  const drawn = useDrawnLayout();
  const laid = useRef({ drawn, shown });
  laid.current = { drawn, shown };
  const alone = useRef(new Map<string, Alone>());

  // each part as it is now, and where it stands; those let go kept till they are out of view
  const now = useMemo(() => selectedParts(shown, atoms, bonds), [shown, atoms, bonds]);
  useEffect(() => {
    for (const [k, p] of now) parts.current.set(k, { ...parts.current.get(k), level: parts.current.get(k)?.level ?? 0, ...p });
    chosen.current = new Set(now.keys());
    paint();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, drawn, invalidate]);

  /** The instances written from the parts: where each stands, and its colour as far as it is in view. */
  const paint = () => {
    let discs = 0;
    let bands = 0;
    for (const e of parts.current.values()) e.atom ? discs++ : bands++;
    let m = meshes.current;
    if (!m || m.discs.instanceMatrix.count < discs || m.bands.instanceMatrix.count < bands) {
      if (m) for (const mesh of [m.discs, m.bands]) {
        group.current?.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
      m = { discs: shadings(disc, roomFor(discs)), bands: shadings(band, roomFor(bands)) };
      meshes.current = m;
      group.current?.add(m.discs, m.bands);
    }
    let i = 0;
    let j = 0;
    const s = spreading();
    let byId: Map<number, Bond> | null = null;
    for (const [k, e] of parts.current) {
      // (a clicked atom's: whole in colour, spreading from it, or drawing back into it)
      const f = s && s.key === k ? s.f : null;
      tint.copy(white).lerp(own, f != null ? 1 : e.level);
      if (e.atom) {
        m.discs.setMatrixAt(i, f != null ? place.makeScale(f, f, 1).setPosition(e.atom.x, e.atom.y, depth.disc) : place.makeTranslation(e.atom.x, e.atom.y, depth.disc));
        m.discs.setColorAt(i++, tint);
      } else if (e.bond?.alone != null) {
        const { drawn: d, shown: m } = laid.current;
        byId ??= new Map(m.bonds.map((b) => [b.id, b]));
        const bond = byId.get(e.bond.alone);
        let a = alone.current.get(k);
        if (!a) {
          a = { mesh: aloneShade(), key: "", found: null };
          alone.current.set(k, a);
          group.current?.add(a.mesh);
        }
        if (a.found?.in !== d) a.found = { in: d, at: bondIn(d, bond) };
        const shape = bond ? shadeAlone(d, m.bonds, bond, a.found.at) : null;
        if (shape && shape.key !== a.key) {
          a.key = shape.key;
          a.mesh.geometry.dispose();
          a.mesh.geometry = new THREE.ShapeGeometry(shape.outlines().map((o) => new THREE.Shape(o.map((pt) => new THREE.Vector2(pt.x, pt.y)))));
        }
        a.mesh.position.z = depth.band;
        a.mesh.visible = !!shape;
        (a.mesh.material as THREE.MeshBasicMaterial).color.copy(tint);
      } else if (e.bond) {
        const { p, q } = e.bond;
        turn.setFromAxisAngle(upright, Math.atan2(q.y - p.y, q.x - p.x));
        spot.set((p.x + q.x) / 2, (p.y + q.y) / 2, depth.band);
        size.set(Math.hypot(q.x - p.x, q.y - p.y), r * BAND_OF_DISC, 1);
        m.bands.setMatrixAt(j, place.compose(spot, turn, size));
        m.bands.setColorAt(j++, tint);
      }
    }
    for (const [mesh, count] of [[m.discs, i], [m.bands, j]] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    // (a shade alone gone out of view: its mesh with it)
    for (const [k, a] of alone.current) if (!parts.current.has(k)) dropAlone(group.current, alone.current, k, a);
  };

  useEffect(() => {
    const g = group.current;
    const shapes = alone.current;
    if (meshes.current && g) g.add(meshes.current.discs, meshes.current.bands);
    for (const a of shapes.values()) g?.add(a.mesh);
    return () => {
      for (const [k, a] of shapes) dropAlone(g, shapes, k, a);
      const m = meshes.current;
      if (!m) return;
      for (const mesh of [m.discs, m.bands]) {
        g?.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
      meshes.current = null;
    };
  }, []);
  useEffect(() => () => disc.dispose(), [disc]);
  useEffect(() => () => band.dispose(), [band]);

  useFrame((_, dt) => {
    const d = Math.min(dt, 1 / 20);
    const s = spreading();
    let moving = !!s;
    for (const [k, e] of parts.current) {
      // (spread, or drawn back: there at once)
      if (s?.key === k) {
        e.level = s.back ? 0 : 1;
        continue;
      }
      const to = chosen.current.has(k) ? 1 : 0;
      if (e.level !== to) {
        const n = follow(e.level, to, d, TAU.quick);
        e.level = Math.abs(n - to) < 0.01 ? to : n;
        moving = true;
      }
      if (e.level === 0 && to === 0) parts.current.delete(k);
    }
    if (moving) {
      paint();
      invalidate();
    }
  });

  return <group ref={group} />;
}
