/**
 * A PDB entry of a bit of everything, written by hand, for what is done with
 * an entry's parts: as its file has it (`mixedPdb`), and as Meno's own reader
 * gives it (`mixedEntry`).
 *
 * Chain A, five residues along x at y 0, one of them with an insertion code;
 * chain H, three at y 30, two of them numbered as two of A's; chain B, two
 * nucleotides at y 60. A ligand of two atoms by A's second residue, another
 * of the same name by H's; a zinc ion by A's last; two waters of A - one of
 * them numbered as A's first residue - and one of H.
 */
import { readStructures } from "../lib/io/structures";
import type { Molecule3D } from "../ui/features/Workspace/store/types";

type Of = { name: string; chain: string; seq: number; iCode?: string };

const line = (record: "ATOM" | "HETATM", serial: number, name: string, el: string, of: Of, x: number, y: number, z: number): string => {
  const columns = Array(80).fill(" ");
  const put = (from: number, s: string) => [...s].forEach((c, i) => (columns[from - 1 + i] = c));
  put(1, record);
  put(7, String(serial).padStart(5));
  put(el.length > 1 ? 13 : 14, name);
  put(18, of.name.padStart(3));
  put(22, of.chain);
  put(23, String(of.seq).padStart(4));
  put(27, of.iCode ?? " ");
  put(31, x.toFixed(3).padStart(8));
  put(39, y.toFixed(3).padStart(8));
  put(47, z.toFixed(3).padStart(8));
  put(77, el.padStart(2));
  return columns.join("");
};

/** Its atoms' lines, every one `dz` further up. */
function lines(dz: number): string[] {
  const out: string[] = [];
  const add = (record: "ATOM" | "HETATM", name: string, el: string, of: Of, x: number, y: number) => out.push(line(record, out.length + 1, name, el, of, x, y, dz));
  const residue = (of: Of, x: number, y: number) => {
    add("ATOM", "N", "N", of, x - 1.4, y);
    add("ATOM", "CA", "C", of, x, y);
    add("ATOM", "CB", "C", of, x, y + 1.5);
  };
  residue({ name: "HIS", chain: "A", seq: 57 }, 0, 0);
  residue({ name: "GLY", chain: "A", seq: 58 }, 3.8, 0);
  residue({ name: "SER", chain: "A", seq: 100 }, 7.6, 0);
  residue({ name: "TYR", chain: "A", seq: 100, iCode: "A" }, 11.4, 0);
  residue({ name: "ASP", chain: "A", seq: 102 }, 15.2, 0);
  residue({ name: "LEU", chain: "H", seq: 57 }, 0, 30);
  residue({ name: "VAL", chain: "H", seq: 58 }, 3.8, 30);
  residue({ name: "LYS", chain: "H", seq: 59 }, 7.6, 30);
  for (const [k, name] of ["DA", "DT"].entries()) {
    add("ATOM", "P", "P", { name, chain: "B", seq: k + 1 }, 6.5 * k, 60);
    add("ATOM", "C1'", "C", { name, chain: "B", seq: k + 1 }, 6.5 * k, 62);
  }
  for (const [chain, y] of [["A", 5], ["H", 35]] as const) {
    add("HETATM", "C1", "C", { name: "STI", chain, seq: 201 }, 3.8, y);
    add("HETATM", "C2", "C", { name: "STI", chain, seq: 201 }, 3.8, y + 1.4);
  }
  add("HETATM", "ZN", "ZN", { name: "ZN", chain: "A", seq: 202 }, 15.2, -2.6);
  add("HETATM", "O", "O", { name: "HOH", chain: "A", seq: 301 }, 1.6, 4);
  add("HETATM", "O", "O", { name: "HOH", chain: "A", seq: 57 }, 30, 0);
  add("HETATM", "O", "O", { name: "HOH", chain: "H", seq: 301 }, 3.8, 40);
  return out;
}

/** The entry's file; of `models`, each half an ångström above the one before it. */
export const mixedPdb = (models = 1): string =>
  (models === 1 ? lines(0) : Array.from({ length: models }, (_, k) => [`MODEL     ${String(k + 1).padStart(4)}`, ...lines(0.5 * k), "ENDMDL"]).flat()).join("\n");

/** The entry on the page, as Meno's own reader gives it: its models the frames of one molecule. */
export function mixedEntry(more: Partial<Molecule3D> = {}, models = 1): Molecule3D {
  const [read] = readStructures("pdb", "mixed.pdb", mixedPdb(models)).molecules3d!;
  return { id: 1, at: { x: 0, y: 0 }, ...read, ...more } as Molecule3D;
}
