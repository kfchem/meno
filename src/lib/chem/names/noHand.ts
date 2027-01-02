/**
 * Whether a compound has nothing in it that could make a hand, so that the sign of a rotation before its name says what cannot be (P-91.2.1): "(+)-butane". Only what is sure counts:
 * no atom with groups that may all differ, no axis, no helix, no large ring, no metal; or every centre stated, and the whole its own mirror image.
 */
import { identity, symmetryOrbits, type IdentityInput } from "../identity";
import { smallestRings } from "../perception/rings";

/** The elements whose atoms, with up to four bonds, have a shape that is sure; an atom of another with a bond may be a centre of more. */
const SHAPE_KNOWN = new Set(["H", "B", "C", "N", "O", "F", "Si", "P", "S", "Cl", "Se", "Br", "I"]);
/** Rings so large that the way one stands in space may be a hand, and rings fused so many that they may wind. */
const [LARGE, WINDING] = [8, 5];

/** The mirror image: every centre the other way, the double bonds as they are. */
export const mirrored = (m: IdentityInput): IdentityInput => ({ ...m, atoms: m.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });

export function hasNoHand(m: IdentityInput): boolean {
  if (m.axes?.length || m.shaped?.length || m.groups?.length || m.arrangements?.length) return false;
  const near = m.atoms.map((): { to: number; order: number }[] => []);
  for (const b of m.bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  if (m.atoms.some((a, i) => near[i].length && (!SHAPE_KNOWN.has(a.el) || near[i].length > 4))) return false;
  const rings = smallestRings(m.atoms.length, m.bonds.map((b) => [b.a, b.b] as const));
  if (rings.length >= WINDING || rings.some((r) => r.length >= LARGE)) return false;
  const around = m.atoms.map((_, i) => rings.filter((r) => r.includes(i)));
  const flat = m.atoms.map((_, i) => near[i].some((n) => n.order !== 1));
  // (an allene or a longer row of double bonds, and two flat parts on one bond whose neighbours may hold them out of one plane)
  if (near.some((n) => n.filter((x) => x.order === 2).length > 1)) return false;
  const crowded = (i: number, but: number) => near[i].filter((n) => n.to !== but && near[n.to].length > 2).length;
  if (m.bonds.some((b) => b.order === 1 && flat[b.a] && flat[b.b] && !rings.some((r) => r.includes(b.a) && r.includes(b.b)) && crowded(b.a, b.b) + crowded(b.b, b.a) > 1)) return false;
  const { orbit } = symmetryOrbits({ atoms: m.atoms.map(({ tetra: _, ...a }) => a), bonds: m.bonds.map(({ stereo: _, ...b }) => b) });
  /** An atom that may be a centre: three or four groups, no two of them alike but in a ring, where the ways round it may differ. */
  const centre = (i: number): boolean => {
    const { el, hs = 0 } = m.atoms[i];
    const n = near[i].length;
    if (flat[i] && !["S", "Se", "P"].includes(el)) return false;
    if (n + hs < 3 || hs > 1 || (n < 3 && el !== "P" && el !== "S" && el !== "Se")) return false;
    if (el === "N" && n === 3 && around[i].length < 2) return false;
    return around[i].length > 0 || new Set(near[i].map((x) => orbit[x.to])).size === n;
  };
  const centres = m.atoms.flatMap((a, i) => (a.tetra || centre(i) ? [i] : []));
  return !centres.length || (centres.every((i) => m.atoms[i].tetra) && identity(mirrored(m)).text === identity(m).text);
}
