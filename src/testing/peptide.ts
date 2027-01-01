import { NOMINAL_BOND_LENGTH } from "../lib/chem/acs";
import * as ownMath from "../lib/ownMath";
import type { Atom, Bond, Model } from "../ui/features/Workspace/store/types";

/**
 * A peptide of `n` alanines drawn as a peptide is: its backbone a level zig-zag from the N at its left to the acid at its right, each
 * methyl wedged at its alpha carbon, each O on its carbon's other side. A long structure to turn and move in a test: five atoms and five
 * bonds a residue, and the acid's O; of each residue's bonds, two - to the methyl and to the carbonyl's C - have no label at either end.
 */
export function peptide(n: number): Model {
  const L = NOMINAL_BOND_LENGTH;
  const atoms: Atom[] = [];
  const bonds: Bond[] = [];
  let id = 1;
  // (a corner of the zig-zag, up and down in turns, and what hangs from it straight out)
  const corner = (k: number) => ({ x: k * L * ownMath.cos(Math.PI / 6), y: (k % 2) * (L / 2) });
  const out = (k: number) => ({ x: corner(k).x, y: corner(k).y + (k % 2 ? L : -L) });
  const add = (el: string, at: { x: number; y: number }): number => (atoms.push({ id, el, ...at, r: 0.9 }), id++);
  const join = (a: number, b: number, more: Partial<Bond> = {}): void => void bonds.push({ id: id++, a, b, order: 1, ...more } as Bond);
  let last: number | null = null;
  for (let r = 0; r < n; r++) {
    const k = 3 * r;
    const [N, CA, C] = [add("N", corner(k)), add("C", corner(k + 1)), add("C", corner(k + 2))];
    if (last != null) join(last, N);
    join(N, CA);
    join(CA, C);
    join(CA, add("C", out(k + 1)), { stereo: "up" });
    join(C, add("O", out(k + 2)), { order: 2 });
    last = C;
  }
  join(last!, add("O", corner(3 * n)));
  return { atoms, bonds };
}

/** `model` turned by `angle` (radians) about `about`, nothing else of it changed; to the same digits on every machine (lib/ownMath). */
export function turned(model: Model, angle: number, about = { x: 0, y: 0 }): Model {
  const [c, s] = [ownMath.cos(angle), ownMath.sin(angle)];
  const at = (p: { x: number; y: number }) => ({ x: about.x + (p.x - about.x) * c - (p.y - about.y) * s, y: about.y + (p.x - about.x) * s + (p.y - about.y) * c });
  return { atoms: model.atoms.map((a) => ({ ...a, ...at(a) })), bonds: model.bonds };
}
