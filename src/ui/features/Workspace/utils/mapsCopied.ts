/**
 * Atom maps on a copy (docs/ATOM-MAPPING.md, *A mapped reaction copied*): a map goes with a copy that holds every drawn atom of it - and
 * its arrow, where it is an arrow's - and is then a map of the copy (utils/drawnLink `mapRelinked`). Of a map that does not go whole, the
 * copy has nothing: neither the map nor the numbers and reacting centres it put on what was copied, which with no map behind them
 * nothing would ever take off again. A number no map of the page put there - a file's, or one written by hand - goes with its atom.
 */
import { mapAtoms, mapMarks, mapShows, mapStanding } from "../chem/atomMap";
import { molecules3dOf, pageMaps, type PageMapAt } from "../chem/structureMaps";
import type { Arrow, Drawn, Model, Molecule3D } from "../store/types";
import type { StructureMap } from "../chem/structureMaps";

/**
 * What maps that do not go whole with a part of the page put on it: the arrows whose map stays behind, the drawn atoms whose number does,
 * each bond's reacting centre as the maps that go have it, and the molecules in 3D, by their place among those carried, whose numbers do.
 * The part shows them still - a picture of it, or its file, is of the page as it is seen - and what is copied of it has them not
 * (`withoutMapsLeft`).
 */
export type MapsLeft = { arrows: ReadonlySet<number>; atoms: ReadonlySet<number>; centres: ReadonlyMap<number, number | undefined>; molecules3d: ReadonlySet<number> };

type Page = { model: Model; arrows: readonly Arrow[]; structureMaps?: readonly StructureMap[]; molecules3d?: readonly Molecule3D[] };

/** The part `part` of the page as a copy takes it, its molecules in 3D those of `ids3d` in the page's order: with the maps between structures that go whole with it, and what the others put on it told (`MapsLeft`). */
export function withMapsTaken(part: Drawn, page: Page, ids3d: readonly number[]): Drawn {
  const maps = pageMaps(page);
  if (!maps.length) return part;
  const drawn = new Set(part.atoms.map((a) => a.id));
  const arrows = new Set((part.arrows ?? []).map((a) => a.id));
  const goes = ({ map, key }: PageMapAt) => ("structureMap" in key || arrows.has(key.arrow)) && [...mapAtoms(map)].every((id) => drawn.has(id));
  const whole = maps.filter(goes);
  const structureMaps = whole.flatMap(({ map, key }) => ("structureMap" in key ? [{ id: key.structureMap, map }] : []));
  // (only a map shown, of the drawing as it is, has put anything on it: document `mapsWritten`)
  const shows = (m: PageMapAt) => m.map.shown && mapShows(mapStanding({ atomMap: m.map, kind: m.kind, heads: m.heads }, page.model));
  const staying = maps.filter((m) => !whole.includes(m) && shows(m));
  const going = whole.filter(shows);
  const kept = new Set(going.flatMap((m) => [...mapAtoms(m.map)]));
  const held = new Set(staying.flatMap((m) => [...mapAtoms(m.map)]).filter((id) => drawn.has(id)));
  const centresKept = new Map(staying.length ? going.flatMap((m) => [...mapMarks(m.map, page.model).centres]) : []);
  const molecules = (page.molecules3d ?? []).filter((m) => ids3d.includes(m.id));
  const kept3d = molecules3dOf(going, molecules, page.model);
  const held3d = molecules3dOf(staying, molecules, page.model);
  const left: MapsLeft = {
    arrows: new Set(maps.flatMap((m) => ("arrow" in m.key && arrows.has(m.key.arrow) && !whole.includes(m) ? [m.key.arrow] : []))),
    atoms: new Set([...held].filter((id) => !kept.has(id))),
    centres: new Map(part.bonds.flatMap((b) => (held.has(b.a) && held.has(b.b) && b.reactingCentre !== centresKept.get(b.id) ? [[b.id, centresKept.get(b.id)] as const] : []))),
    molecules3d: new Set(molecules.flatMap((m, k) => (held3d.has(m.id) && !kept3d.has(m.id) ? [k] : []))),
  };
  return {
    ...part,
    ...(structureMaps.length ? { structureMaps } : {}),
    ...(left.arrows.size || left.atoms.size || left.centres.size || left.molecules3d.size ? { mapsLeft: left } : {}),
  };
}

/** `x` showing no atom-map number: the kind it shows let go, where that is the map's. */
const noKind = <T extends { numberShown?: string }>(x: T): T => {
  if (x.numberShown !== "map") return x;
  const { numberShown: _shown, ...rest } = x;
  return rest as T;
};

/** What a copy holds of `part`: nothing of the maps that did not go whole with it (`MapsLeft`). */
export function withoutMapsLeft(part: Drawn): Drawn {
  const { mapsLeft: left, ...rest } = part;
  if (!left) return part;
  return {
    ...rest,
    atoms: rest.atoms.map((a) => {
      if (!left.atoms.has(a.id)) return a;
      const { map: _map, ...bare } = a;
      return noKind(bare);
    }),
    bonds: rest.bonds.map((b) => {
      if (!left.centres.has(b.id)) return b;
      const { reactingCentre: _was, ...bare } = b;
      const c = left.centres.get(b.id);
      return c ? { ...bare, reactingCentre: c } : bare;
    }),
    ...(rest.arrows
      ? {
          arrows: rest.arrows.map((a) => {
            if (!left.arrows.has(a.id)) return a;
            const { atomMap: _map, ...bare } = a;
            return bare;
          }),
        }
      : {}),
    ...(rest.molecules3d
      ? {
          molecules3d: rest.molecules3d.map((m, k) => {
            if (!left.molecules3d.has(k)) return m;
            const { mapFrames: _frames, atomNumbers, ...bare } = m;
            return {
              ...bare,
              ...(atomNumbers && atomNumbers.kind !== "map" ? { atomNumbers } : {}),
              atoms: m.atoms.map(({ map: _map, ...a }) => a),
            };
          }),
        }
      : {}),
  };
}
