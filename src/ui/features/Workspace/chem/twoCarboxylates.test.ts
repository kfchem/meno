/**
 * Two metals held by two carboxylates (docs/LAYOUT-2D.md, section 7): the dimers of palladacycles, [Rh(OAc)(cod)]2 and their like - each
 * carboxylate on both metals, by one O each, whether typed or written out - and one drawing on every way to it: the metals left and right,
 * a carboxylate above and one below, each metal's own ligands outside, the second's the first's turned half round.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedArriving } from "./namedArriving";
import { cleanUp } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { labelsDrawnOut } from "./identityOf";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const STYLE = STYLE_PRESETS[0].style;
/** Two metals, each written by `m` with its own ligands (its ring 1 is the ligand's, a second metal's 3), held by two RCO2. */
const held = (m: (ring: number) => string, r = "C"): string => `${m(1).replace("]", "]2")}OC(${r})=O->${m(3)}OC(${r})=O->2`;
/** The same written from one of the carboxylates on, that one's C=O first. */
const other = (m: (ring: number) => string, r = "C"): string => `C8(${r})=O->${m(1)}OC(${r})=O->${m(3)}O8`;

const TOL = "c5ccccc5C";
const ppy = (n: number) => `[Pd]${n}(c5ccccc5-c5ccccn->${n}5)`;
const dmba = (n: number) => `[Pd]${n}(c5ccccc5CN->${n}(C)C)`;
const beller = (n: number) => `[Pd]${n}(Cc5ccccc5P->${n}(${TOL})${TOL})`;
const carbonyls = () => "[Rh](<-[C-]#[O+])(<-[C-]#[O+])";
const [CF3, TBU] = ["C(F)(F)F", "C(C)(C)C"];

// (by hand: the formula, and what each metal has besides the two O: by element, sorted. `cleaned`: where Clean up's drawing is another than
// the one put down - a CF3 written by its name, as Clean up writes every CF3 - it is only the same each time)
const compounds: { of: string; smiles?: string; also?: string; typed?: string; formula: string; own: string; cleaned?: "otherwise" }[] = [
  { of: "[Pd(OAc)(ppy)]2", smiles: held(ppy), also: other(ppy), typed: "[Pd(OAc)(ppy)]2", formula: "C26H22N2O4Pd2", own: "C N" },
  { of: "[Pd(OPiv)(ppy)]2", smiles: held(ppy, TBU), also: other(ppy, TBU), typed: "[Pd(OPiv)(ppy)]2", formula: "C32H34N2O4Pd2", own: "C N" },
  { of: "the dimer of cyclopalladated dimethylbenzylamine", smiles: held(dmba), also: other(dmba), formula: "C22H30N2O4Pd2", own: "C N" },
  { of: "its trifluoroacetate", smiles: held(dmba, CF3), also: other(dmba, CF3), formula: "C22H24F6N2O4Pd2", own: "C N", cleaned: "otherwise" },
  { of: "the dimer of cyclopalladated tris(o-tolyl)phosphine", smiles: held(beller), also: other(beller), formula: "C46H46O4P2Pd2", own: "C P" },
  { of: "[Rh(OAc)(CO)2]2", smiles: held(carbonyls), also: other(carbonyls), typed: "[Rh(OAc)(CO)2]2", formula: "C8H6O8Rh2", own: "C C" },
  { of: "[Rh(OAc)(cod)]2", typed: "[Rh(OAc)(cod)]2", formula: "C20H30O4Rh2", own: "* *" },
  { of: "[Pd(OAc)(allyl)]2", typed: "[Pd(OAc)(allyl)]2", formula: "C10H16O4Pd2", own: "*" },
];
const METALS = new Set(["Pd", "Rh"]);

type At = { x: number; y: number };
const off = (p: At, q: At) => Math.hypot(p.x - q.x, p.y - q.y) / L;
const near = (m: Model, id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));

/** How far the two drawings are from one another at most, in bond lengths, each about its own middle, atom for atom of one element. */
function apart(p: Model, q: Model): number {
  const about = (m: Model) => {
    const c = { x: m.atoms.reduce((t, a) => t + a.x, 0) / m.atoms.length, y: m.atoms.reduce((t, a) => t + a.y, 0) / m.atoms.length };
    return m.atoms.map((a) => ({ el: a.el, x: a.x - c.x, y: a.y - c.y }));
  };
  const [a, b] = [about(p), about(q)];
  if (a.length !== b.length) return Infinity;
  return Math.max(...a.map((x) => Math.min(...b.filter((y) => y.el === x.el).map((y) => off(x, y)))));
}

const pasted = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, STYLE));
const drawn = (c: (typeof compounds)[number]) => (c.smiles ? pasted(c.smiles) : namedArriving(c.typed!, STYLE));

/** `model` on a page, cleaned up `times` times. */
async function cleaned(model: Model, times: number): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  for (let k = 0; k < times; k++) {
    const m = store.getState().model;
    const sel = { atoms: new Set(m.atoms.map((a) => a.id)), bonds: new Set(m.bonds.map((b) => b.id)) };
    store.getState().setSel(sel);
    await cleanUp(store, [...sel.atoms], CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  }
  return store.getState().model;
}

/** The two metals, the left first, and the two carboxylates, the upper first: each its C, its O on the left metal and on the right, and what it carries. */
function parts(m: Model) {
  const atom = new Map(m.atoms.map((a) => [a.id, a]));
  const metals = m.atoms.filter((a) => METALS.has(a.el)).sort((p, q) => p.x - q.x);
  const two = m.atoms
    .flatMap((c) => {
      const os = near(m, c.id).filter((o) => atom.get(o)!.el === "O" && near(m, o).some((x) => METALS.has(atom.get(x)!.el)));
      if (c.el !== "C" || os.length !== 2) return [];
      const on = (o: number) => near(m, o).filter((x) => METALS.has(atom.get(x)!.el));
      const [left, right] = on(os[0])[0] === metals[0].id ? os : [os[1], os[0]];
      return [{ c, left: atom.get(left)!, right: atom.get(right)!, on: [on(left), on(right)], r: atom.get(near(m, c.id).find((x) => !os.includes(x))!)! }];
    })
    .sort((p, q) => q.c.y - p.c.y);
  return { atom, metals, two };
}

describe("two metals held by two carboxylates", () => {
  it.each(compounds)("$of: each carboxylate on both metals, by one O each", async (c) => {
    for (const m of [await drawn(c), ...(c.typed ? [await namedArriving(c.typed, STYLE)] : [])]) {
      const { atom, metals, two } = parts(m);
      expect(partFormula(labelsDrawnOut(m))).toBe(c.formula);
      expect(metals).toHaveLength(2);
      expect(two).toHaveLength(2);
      for (const { on } of two) expect(on).toEqual([[metals[0].id], [metals[1].id]]);
      const inside = new Set(two.flatMap((f) => [f.left.id, f.right.id]));
      for (const a of metals) expect(near(m, a.id).filter((x) => !inside.has(x)).map((x) => atom.get(x)!.el).sort().join(" ")).toBe(c.own);
      expect(m.atoms.filter((a) => METALS.has(a.el) || inside.has(a.id)).every((a) => !a.charge)).toBe(true);
    }
  }, measured(1_550));

  it.each(compounds)("$of: the metals left and right, a carboxylate above and one below, nothing on anything else", async (c) => {
    const m = await drawn(c);
    const { atom, metals, two } = parts(m);
    const [left, right] = metals;
    const middle = { x: (left.x + right.x) / 2, y: left.y };
    expect(Math.abs(left.y - right.y) / L).toBeLessThan(1e-6);
    // the two carboxylates in the middle, what they carry straight out, and their O either side
    const [up, down] = two;
    expect(up.c.y > middle.y && down.c.y < middle.y).toBe(true);
    for (const [f, s] of [[up, 1], [down, -1]] as const) {
      expect(Math.abs(f.c.x - middle.x) / L).toBeLessThan(1e-6);
      expect(Math.abs(f.r.x - middle.x) / L).toBeLessThan(1e-6);
      expect(Math.sign(f.r.y - f.c.y)).toBe(s);
      expect(Math.abs(f.left.x - middle.x + (f.right.x - middle.x)) / L).toBeLessThan(1e-6);
    }
    // each metal's own ligands outside, the second's the first's turned half round
    const inside = new Set(two.flatMap((f) => [f.left.id, f.right.id]));
    const own = metals.map((a) => near(m, a.id).filter((x) => !inside.has(x)).map((x) => atom.get(x)!));
    own.forEach((ls, k) => expect(Math.sign(ls.reduce((t, l) => t + l.x - metals[k].x, 0))).toBe(k ? 1 : -1));
    // (level with their metal, but a phosphorus' two aryls: turned out of the carboxylate's way)
    own.forEach((ls, k) => {
      const tilt = Math.abs(ls.reduce((t, l) => t + (l.y - metals[k].y) / off(l, metals[k]), 0)) / L;
      if (c.own === "C P") expect(tilt).toBeGreaterThan(0.3);
      else if (c.own !== "* *") expect(tilt).toBeLessThan(0.05);
    });
    // (a tub seen from one side on both is mirrored, not turned; an allyl stands as far out as its metal's label needs, further by the d of a Pd)
    if (!c.own.includes("*")) for (const l of own[0]) expect(Math.min(...own[1].filter((x) => x.el === l.el).map((x) => off(x, { x: 2 * middle.x - l.x, y: 2 * middle.y - l.y })))).toBeLessThan(0.02);
    // a metal's carbon beside the O of the carboxylate's single bond, its N or P beside the C=O's
    const doubled = (f: (typeof two)[number], o: { id: number }) => m.bonds.some((b) => b.order === 2 && [b.a, b.b].includes(f.c.id) && [b.a, b.b].includes(o.id));
    expect([doubled(up, up.left), doubled(up, up.right), doubled(down, down.left), doubled(down, down.right)]).toEqual([false, true, true, false]);
    if (/^C [NP]$/.test(c.own)) expect(own[0].find((x) => x.el === "C")!.y).toBeGreaterThan(own[0].find((x) => x.el !== "C")!.y);
    // no wedge, no hash, no wavy bond, no H drawn
    expect(m.bonds.filter((b) => b.stereo && b.stereo !== "none")).toEqual([]);
    expect(m.atoms.filter((a) => a.el === "H")).toEqual([]);
    // no atom of one ligand on another's, and no label on a bond that is not its own
    const ligand = new Map<number, number>();
    for (const a of m.atoms) {
      if (METALS.has(a.el) || ligand.has(a.id)) continue;
      const todo = [a.id];
      while (todo.length) {
        const u = todo.pop()!;
        if (ligand.has(u) || METALS.has(atom.get(u)!.el)) continue;
        ligand.set(u, a.id);
        todo.push(...near(m, u));
      }
    }
    const real = m.atoms.filter((a) => a.el !== "*");
    for (const a of real) for (const b of real) if (a.id < b.id && ligand.get(a.id) !== ligand.get(b.id) && !near(m, a.id).includes(b.id)) expect(off(a, b), `${a.el}${a.id} ${b.el}${b.id}`).toBeGreaterThan(0.6);
    for (const a of real.filter((x) => x.el !== "C"))
      for (const b of m.bonds) {
        const [p, q] = [atom.get(b.a)!, atom.get(b.b)!];
        if (p === a || q === a || p.el === "*" || q.el === "*") continue;
        const t = Math.max(0, Math.min(1, ((a.x - p.x) * (q.x - p.x) + (a.y - p.y) * (q.y - p.y)) / ((q.x - p.x) ** 2 + (q.y - p.y) ** 2)));
        expect(off(a, { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }), `${a.el}${a.id} on ${b.a}-${b.b}`).toBeGreaterThan(0.4);
      }
  });

  it.each(compounds)("$of: one drawing by its SMILES, typed, cleaned up, cleaned up again, and from its atoms pushed about", async (c) => {
    const m = await drawn(c);
    if (c.typed) expect(apart(await namedArriving(c.typed, STYLE), m), "typed").toBeLessThan(0.02);
    if (c.also) expect(apart(await pasted(c.also), m), "written otherwise").toBeLessThan(0.02);
    const once = await cleaned(m, 1);
    if (!c.cleaned) expect(apart(once, m), "cleaned up").toBeLessThan(0.02);
    expect(apart(await cleaned(m, 2), once), "again").toBeLessThan(0.02);
    // (each atom by 0.3 of a bond, which draws a C=O in the ring of eight cis or trans, as it falls: it is neither)
    const pushed = { ...m, atoms: m.atoms.map((a, i) => ({ ...a, x: a.x + 0.3 * L * Math.sin(7 * i), y: a.y + 0.3 * L * Math.cos(5 * i) })) };
    expect(apart(await cleaned(pushed, 1), once), "pushed about").toBeLessThan(0.02);
  }, 30000);
});
