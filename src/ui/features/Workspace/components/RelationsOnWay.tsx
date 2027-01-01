import * as THREE from "three";
import { useEffect, useMemo } from "react";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { endBase, pushMeasures, type PushShape } from "../../../../lib/chem/pushArrow";
import type { Ref } from "../../../../lib/chem/reference";
import { relationAtoms, type Relation } from "../../../../lib/chem/relation";
import { linkMeasures } from "../../../../lib/chem/relationArrow";
import { COLORS } from "../../../theme/colors";
import { thingKeys } from "../presenting/slideSteps";
import { keysOf, type Round } from "../presenting/talkMotion";
import { useEditor } from "../store";
import { useDrawingStyle } from "../useDrawingStyle";
import { standsAt, standsStrong, type Becoming } from "../utils/becoming";
import { linkShapes } from "../utils/links";
import { orbitalShapes } from "../utils/orbitals";
import { carriedTo, pushShapes } from "../utils/pushes";
import { refPageOf } from "../utils/relations";
import { arrowsGeometry } from "./arrowsInk";
import { useDrawnLayout } from "./drawnLayoutContext";
import { LobesStill } from "./Lobes2D";

type P = { x: number; y: number };
type Side = "a" | "b";
/** One that stands on one of the two: which, and the structures it stands on, by their keys. */
type Standing = { r: Relation; side: Side; keys: readonly string[] };
type Props = { way: Becoming; a: string; b: string; from?: P; to?: P; t: number; u: number; round: Round };

/**
 * What stands on a structure on its way to being another and is none of its drawing (docs/PRESENTING.md, *One thing becoming another*):
 * its arrows between atoms, its electron-pushing arrows and its orbitals, `t` of the way with its atoms `u` of theirs. As the page lays
 * them, and going along with their atoms: the first's (`a`) go as what it alone has, the second's (`b`) come so - each as much there as
 * the page says besides (`round`), a step of its own or the structure at its other end coming or going meanwhile. Of several that
 * become one together (`a` a key of them all), one between two of them goes with both. `from`, `to`: where
 * the drawing of each is laid from, the middles of their slides. Nothing of it takes the pointer.
 */
export default function RelationsOnWay(props: Props) {
  const { a, b } = props;
  const relations = useEditor((s) => s.relations);
  const model = useEditor((s) => s.model);
  const standing = useMemo((): Standing[] => {
    if (!relations.length) return [];
    const [keyOf, page] = [thingKeys(model), refPageOf(model)];
    return relations.flatMap((r) => {
      const keys = [...new Set((relationAtoms(r, page) ?? []).map((structure) => keyOf({ structure })))];
      // (one on both is there with neither: the other of the two is not)
      const first = keysOf(a).some((k) => keys.includes(k));
      return first === keys.includes(b) ? [] : [{ r, side: first ? "a" : "b", keys }];
    });
  }, [relations, model, a, b]);
  return standing.length ? <Standing2D {...props} standing={standing} /> : null;
}

/** How strong one is on the way: none, where it is drawn with another on its way, or stands on what the page has not at the same time. */
function strongAt({ r, side, keys }: Standing, { way, a, b, t, round }: Props): number {
  const key = `relation:${r.id}`;
  // (on its way itself, it is drawn so)
  if (round.on.some((x) => x.a === key || x.b === key)) return 0;
  // (drawn between two: one moved whole is there itself, as much as the page says)
  const pair = (k: string) => round.on.find((x) => x.way !== "mixed" && (keysOf(x.a).includes(k) || x.b === k));
  const own = keysOf(side === "a" ? a : b);
  // (between two on their way, drawn once: with the one it stands on first)
  if (!own.includes(keys.find(pair) ?? own[0])) return 0;
  if (keys.some((k) => !own.includes(k) && pair(k) && !keysOf(side === "a" ? pair(k)!.a : pair(k)!.b).includes(k))) return 0;
  return standsStrong(way, side, t) * round.there([key, ...keys.filter((k) => !own.includes(k) && !pair(k))]);
}

function Standing2D({ standing, ...props }: Props & { standing: readonly Standing[] }) {
  const { way, from, to, u } = props;
  const relations = useEditor((s) => s.relations);
  const model = useEditor((s) => s.model);
  const { atoms, layout, opts } = useDrawnLayout();
  const style = useDrawingStyle();
  const m = useMemo(() => ({ m: pushMeasures(style, NOMINAL_BOND_LENGTH), lm: linkMeasures(style, NOMINAL_BOND_LENGTH) }), [style]);
  // (as the page lays them, each clear of those laid before it: all of them laid, and these taken)
  const laid = useMemo(() => {
    const of = new Map(standing.map((x) => [x.r.id, x]));
    const arrows = [...pushShapes(relations, atoms, model.bonds, layout, opts, opts.fontPx, m.m), ...linkShapes(relations, atoms, model.bonds, layout, opts, opts.fontPx, m.lm)];
    return {
      arrows: arrows.flatMap((x) => (of.has(x.push.id) ? [{ of: of.get(x.push.id)!, shape: x.shape, ends: [endBase(x.from), endBase(x.to)] as const }] : [])),
      orbitals: orbitalShapes(standing.map((x) => x.r), atoms, model.bonds, layout, opts, opts.fontPx, NOMINAL_BOND_LENGTH).map((d) => ({ of: of.get(d.orbital.id)!, d })),
    };
  }, [standing, relations, atoms, model, layout, opts, m]);
  const page = useMemo(() => refPageOf(model), [model]);
  const stands = useMemo(() => ({ a: standsAt(way, "a", u), b: standsAt(way, "b", u) }), [way, u]);
  /** Where a point of the page that stands on `e` is by now: with that one's atoms or, on another structure, where it was. */
  const goneTo = (side: Side, e: Ref, p: P): { at: P; turn: number } => {
    const mid = (side === "a" ? from : to) ?? { x: 0, y: 0 };
    const q = { x: p.x - mid.x, y: p.y - mid.y };
    return stands[side](relationAtoms({ ends: [e] }, page) ?? [], q) ?? { at: q, turn: 0 };
  };
  const ink = opts.bondColor ?? COLORS.bond;
  return (
    <>
      {laid.arrows.map(({ of, shape, ends }) => (
        <ArrowAt
          key={of.r.id}
          of={of.r}
          shape={carriedTo(shape, ends, [goneTo(of.side, of.r.ends[0], ends[0]).at, goneTo(of.side, of.r.ends[1], ends[1]).at])}
          measures={m}
          color={of.r.color ?? (of.r.kind === "link" ? (style.linkArrowColor ?? ink) : ink)}
          strength={strongAt(of, props)}
        />
      ))}
      {laid.orbitals.map(({ of, d }, i) => {
        const { at, turn } = goneTo(of.side, of.r.ends[0], d.about);
        const there = strongAt(of, props);
        return (
          <group key={of.r.id} name={`orbital-${of.r.id}-on-its-way`} position={[at.x, at.y, i * 1e-5]} rotation={[0, 0, turn]} visible={there > 0}>
            <group position={[-d.about.x, -d.about.y, 0]}>
              <LobesStill drawn={[d]} ink={ink} width={opts.lineWidthPx} there={there} />
            </group>
          </group>
        );
      })}
    </>
  );
}

function ArrowAt({ of, shape, measures, color, strength }: { of: Relation; shape: PushShape; measures: Parameters<typeof arrowsGeometry>[1]; color: string; strength: number }) {
  const { start, c1, c2, end, dots } = shape;
  const key = [start, c1, c2, end, ...dots.map((d) => d.c)].map((p) => `${p.x},${p.y}`).join(" ");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key: the shape, by where it is
  const geometry = useMemo(() => arrowsGeometry([{ push: of, shape }], measures), [of, key, measures]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh name={`arrow-${of.id}-on-its-way`} geometry={geometry} renderOrder={21} frustumCulled={false} raycast={() => {}} visible={strength > 0}>
      <meshBasicMaterial color={color} opacity={strength} toneMapped={false} depthTest={false} depthWrite={false} transparent side={THREE.DoubleSide} />
    </mesh>
  );
}
