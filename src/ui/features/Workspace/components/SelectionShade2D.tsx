import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { BAND_OF_DISC, clickSpread, DISC_OF_BOND, DRAW_BACK_MS, END_OF_DISC, SELECTION_DEPTH, SELECTION_SHADE, SPREAD_MS } from "./selectionShade";
import type { Model } from "../store/types";
import { FIRST_STRENGTH } from "../utils/appear";
import type { Goes } from "./drawnLayoutContext";
import { roomFor, selectedParts, type ShadedPart } from "./selectionParts";
import { UNDER_INK } from "../pageGl/levels";
import { useNoPaper } from "../pageParts";
import { cutOut } from "./cutOut";
import { levelStep, restingAt, type Level } from "./ringTiming";
import { HOLD_SPREAD_MS } from "./held";
import { spreadLevel, type HoldSpread } from "./holdSpread";

/** A part of the drawing shaded as selected, how far into view, and where it was last. */
type Part = ShadedPart & { seen: Level; /** Selected by a long press: at what share of the way its shade reaches it, until it is whole. */ from?: number; /** Of atoms deleted, drawn back into what is left: those it stands by, how strong it was as they went, and where. */ back?: { by: number[]; level: number } };

const white = new THREE.Color("#ffffff");
const shade = new THREE.Color(SELECTION_SHADE);
const tint = new THREE.Color();
const place = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();
const spot = new THREE.Vector3();
const upright = new THREE.Vector3(0, 0, 1);

/** An instanced mesh of `room` shadings of `geometry`, each its own colour, none of them picked. */
function shadings(geometry: THREE.BufferGeometry, room: number, cutTo: THREE.Color | null): THREE.InstancedMesh {
  const solid = new THREE.MeshBasicMaterial({ depthWrite: false, toneMapped: false, ...UNDER_INK });
  const mesh = new THREE.InstancedMesh(geometry, cutTo ? cutOut(solid, cutTo) : solid, room);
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
 * a band under each bond, ending round where its atom is not selected (a
 * disc as wide as the band there, `END_OF_DISC`). Each part comes into
 * view and goes out of it rather than appear and vanish (./ringTiming `levelStep`), the
 * page's white going over to the shade, so that where parts overlap it
 * stays even - and those of a structure put down selected, as it is drawn
 * and no other way. A drawing of tens of thousands of atoms selected whole is
 * two meshes, its parts instances of them, coloured as they come and go
 * without drawing the canvas's components again.
 */
export default function SelectionShade2D({
  shown,
  atoms,
  color,
  bonds,
  click,
  depth = SELECTION_DEPTH,
  sizes,
  gone,
  held,
  faded,
  goes,
  spread,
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
  /** The size, as a share of its own, of each atom of a structure on its way into view or out of it, by id (`DrawnLayout`'s `growing`): its shade as small. */
  sizes?: ReadonlyMap<number, number>;
  /** The atoms of those on their way out (`DrawnLayout`'s `leaving`): their shade goes with them, not after. */
  gone?: ReadonlySet<number>;
  /** The atoms of those put down and held till their letters are drawn (`DrawnLayout`'s `held`): no shade yet. */
  held?: ReadonlySet<number>;
  /** The atoms of those coming or going at their size, by their strength alone (`DrawnLayout`'s `faded`): their shade at its size too. */
  faded?: ReadonlySet<number>;
  /** The atoms deleted that draw back into what is left (`DrawnLayout`'s `goes`): their shade goes with them, at their pace. */
  goes?: Goes;
  /** What a long press took last (the store's `longPress`): its shade spreading from where it was pressed, what was shaded already left as it is. */
  spread?: HoldSpread | null;
}) {
  const clicked = useRef(click);
  clicked.current = click;
  // (the spread under way, and since when: the first frame drawn of it, so that a large drawing's shade begins at its beginning)
  const spreads = useRef<{ of: HoldSpread | null | undefined; began?: number; over: boolean }>({ of: spread, over: true });
  if (spreads.current.of !== spread) spreads.current = { of: spread, over: !spread };
  const noPaper = useNoPaper();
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
  const meshes = useRef<{ discs: THREE.InstancedMesh; bands: THREE.InstancedMesh; cutTo: THREE.Color | null } | null>(null);
  const group = useRef<THREE.Group>(null!);

  // each part as it is now, and where it stands; those let go kept till they are out of view
  const now = useMemo(() => selectedParts(shown, atoms, bonds, sizes, gone, held, faded), [shown, atoms, bonds, sizes, gone, held, faded]);
  const bondsWere = useRef(shown.bonds);
  // (written in the same commit as the layout they stand by, as the drawing's lines are: a frame drawn between would show the
  // shade where the structure was, and as large as it was)
  useLayoutEffect(() => {
    // (a part of a structure that has left the page is gone with it, at its last size, in the frame its lines go: not shown
    // again as it fades, nor a frame on its own)
    for (const [k, e] of parts.current) if (e.left && !now.has(k)) parts.current.delete(k);
    // (there from the first of a structure coming into view: with it, not on a fade of its own)
    const first = (p: ShadedPart) => (p.strength != null && p.strength <= FIRST_STRENGTH ? 1 : 0);
    // (a part a long press has just selected: none of it yet - the shade comes to it)
    const sp = spreads.current;
    if (sp.of && !sp.over) {
      const bonds = new Map(shown.bonds.map((b) => [b.id, b]));
      const at = (id: number) => sp.of!.from.get(id);
      for (const [k, p] of now) {
        if (parts.current.has(k)) continue;
        const b = p.bond ? bonds.get(parseInt(k.slice(1), 10)) : undefined;
        const [x, y] = b ? [at(b.a), at(b.b)] : [at(parseInt(k.slice(1), 10)), 0];
        if (x != null && y != null) parts.current.set(k, { ...p, seen: restingAt(0), from: Math.max(x, y) });
      }
    }
    for (const [k, p] of now) parts.current.set(k, { ...parts.current.get(k), seen: parts.current.get(k)?.seen ?? restingAt(first(p)), k: undefined, left: undefined, back: undefined, ...p });
    // (of atoms deleted, on their way into what is left: where they are drawn, as strong as there is way left - and gone as they are)
    const were = bondsWere.current;
    bondsWere.current = shown.bonds;
    for (const [k, e] of parts.current) {
      if (now.has(k)) continue;
      const id = parseInt(k.slice(1), 10);
      const bond = !e.back && goes && e.bond ? were.find((b) => b.id === id) : undefined;
      const back = e.back ?? { by: bond ? [bond.a, bond.b] : [id], level: e.seen.at };
      const its = goes ? back.by.map((a) => goes.at.get(a)) : [];
      if (!its.some(Boolean)) {
        if (e.back) parts.current.delete(k);
        continue;
      }
      const on = e.bond ? { bond: { p: its[0] ?? e.bond.p, q: its[1] ?? e.bond.q } } : e.end ? { end: its[0] } : { atom: its[0] };
      parts.current.set(k, { ...e, ...on, back, seen: restingAt(back.level * (1 - goes!.e)) });
    }
    chosen.current = new Set(now.keys());
    paint();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, goes, invalidate, noPaper]);

  /** The instances written from the parts: where each stands, and its colour as far as it is in view. */
  const paint = () => {
    let discs = 0;
    let bands = 0;
    for (const e of parts.current.values()) e.atom || e.end ? discs++ : bands++;
    let m = meshes.current;
    const cutTo = noPaper ? own : null;
    if (!m || m.cutTo !== cutTo || m.discs.instanceMatrix.count < discs || m.bands.instanceMatrix.count < bands) {
      if (m) for (const mesh of [m.discs, m.bands]) {
        group.current?.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
      m = { discs: shadings(disc, roomFor(discs), cutTo), bands: shadings(band, roomFor(bands), cutTo), cutTo };
      meshes.current = m;
      group.current?.add(m.discs, m.bands);
    }
    let i = 0;
    let j = 0;
    const s = spreading();
    for (const [k, e] of parts.current) {
      // (a clicked atom's: whole in colour, spreading from it, or drawing back into it)
      const f = s && s.key === k ? s.f : null;
      const z = e.k ?? 1;
      // (as strong as its structure is drawn, coming into view or leaving: the page's white over it as much - utils/appear `strengthOf`)
      tint.copy(white).lerp(own, (f != null ? 1 : e.seen.at) * (e.strength ?? 1));
      if (e.atom) {
        m.discs.setMatrixAt(i, f != null ? place.makeScale(f, f, 1).setPosition(e.atom.x, e.atom.y, depth.disc) : place.makeScale(z, z, 1).setPosition(e.atom.x, e.atom.y, depth.disc));
        m.discs.setColorAt(i++, tint);
      } else if (e.end) {
        // (a bond's round end: as wide as its band, and as deep)
        m.discs.setMatrixAt(i, place.makeScale(END_OF_DISC * z, END_OF_DISC * z, 1).setPosition(e.end.x, e.end.y, depth.band));
        m.discs.setColorAt(i++, tint);
      } else if (e.bond) {
        const { p, q } = e.bond;
        turn.setFromAxisAngle(upright, Math.atan2(q.y - p.y, q.x - p.x));
        spot.set((p.x + q.x) / 2, (p.y + q.y) / 2, depth.band);
        size.set(Math.hypot(q.x - p.x, q.y - p.y), r * BAND_OF_DISC * z, 1);
        m.bands.setMatrixAt(j, place.compose(spot, turn, size));
        m.bands.setColorAt(j++, tint);
      }
    }
    for (const [mesh, count] of [[m.discs, i], [m.bands, j]] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };

  useEffect(() => {
    const g = group.current;
    if (meshes.current && g) g.add(meshes.current.discs, meshes.current.bands);
    return () => {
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
    const s = spreading();
    let moving = !!s;
    const sp = spreads.current;
    const t = performance.now();
    if (!sp.over) sp.began ??= t;
    for (const [k, e] of parts.current) {
      // (spread, or drawn back: there at once)
      if (s?.key === k) {
        e.seen = restingAt(s.back ? 0 : 1);
        continue;
      }
      if (e.back) continue;
      const to = chosen.current.has(k) ? 1 : 0;
      if (e.from != null) {
        if (to && sp.of && !sp.over) {
          e.seen = restingAt(spreadLevel(sp.of, e.from, t - sp.began!));
          moving = true;
          continue;
        }
        e.from = undefined;
      }
      if (levelStep(e.seen, to, dt)) moving = true;
      if (e.seen.at === 0 && to === 0) parts.current.delete(k);
    }
    if (!sp.over && t - sp.began! >= HOLD_SPREAD_MS) sp.over = true;
    if (moving) {
      paint();
      invalidate();
    }
  });

  return <group ref={group} />;
}
