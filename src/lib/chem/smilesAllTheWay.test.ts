/**
 * Known answers taken all the way through the app: a SMILES typed, drawn, cleaned up with the key, copied as SMILES and read again is
 * the compound it was typed as, every configuration kept, and the same with its atoms written in other orders. Each answer is known
 * without Meno - from a published structure, a rule, or symmetry worked out by hand - and says so where it stands.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { shuffled } from "../layout/testdata/shuffled";
import { measured } from "../../testing/timeouts";
import { createWorkspaceDocument } from "../../ui/features/Workspace/document";
import { connectStoreToDocument, createEditorStore } from "../../ui/features/Workspace/store";
import type { Model } from "../../ui/features/Workspace/store/types";
import { identityInputOf } from "../../ui/features/Workspace/chem/identityOf";
import { cleanUp } from "../../ui/features/Workspace/chem/cleanUp";
import { drawnWritten } from "../../ui/features/Workspace/chem/drawnSmiles";
import { nextFree } from "../../ui/features/Workspace/chem/pieces";
import { smilesDrawing } from "../../ui/features/Workspace/chem/fromSmiles";
import { withoutStereoOpen } from "../../ui/features/Workspace/chem/openSaid";
import { editorLayoutOptions, layoutBonds } from "../../ui/features/Workspace/layoutOptions";
import { cipOf } from "./cip/testdata/cipFrom";
import { identityText, type IdentityInput } from "./identity";
import { readSmiles, SmilesError, writeSmiles } from "./smiles";
import { layoutMolecule } from "./layout2d";
import { styleOf } from "./style";

/** How many other orders of its atoms each structure is written in. */
const ORDERS = 24;
const style = styleOf(createWorkspaceDocument().getState().style);
const compound = (smiles: string) => identityText(smilesInput(smiles) as unknown as IdentityInput);

/** `smiles` written with its atoms in another order, the `k`th: each centre and double bond as it is. */
function reordered(smiles: string, k: number): string {
  const g = shuffled(smilesInput(smiles), k * 7919);
  return writeSmiles(
    g.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.tetra ? { tetra: { neighbours: [...a.tetra.neighbours], volume: a.tetra.volume } } : {}) })),
    g.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order, ...(b.stereo ? { cisTrans: { refs: [b.stereo.refs[0], b.stereo.refs[1]] as [number, number], cis: b.stereo.cis } } : {}) })),
    0,
  );
}

/**
 * `smiles` written by hand's rules, not by the app's writer, in the `k`th of its atoms' orders: from an atom, along its bonds, each at
 * random. A centre is @ where the atoms after the first it names run anticlockwise seen from that one (OpenSMILES, *Tetrahedral
 * Centers*), a lone pair standing where an H would, right after the atom before; and a centre with a lone pair neither begins the text
 * nor closes a ring at itself, which readers take in two ways. No double bond's cis or trans.
 */
function respelled(smiles: string, k: number): string {
  const g = smilesInput(smiles);
  let state = k * 2654435761;
  const below = (n: number) => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 1) >>> 0;
    return state % n;
  };
  const mixed = <T>(xs: readonly T[]): T[] => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = below(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const alone = (i: number) => g.atoms[i].tetra?.neighbours.length === 3;
  for (let tries = 0; tries < 1000; tries++) {
    const next = g.atoms.map((_, i) => mixed(g.bonds.flatMap((b, at) => (b.a === i ? [{ to: b.b, at, order: b.order }] : b.b === i ? [{ to: b.a, at, order: b.order }] : []))));
    const first = below(g.atoms.length);
    const before = new Map<number, number>([[first, -1]]);
    const along = new Set<number>();
    const go = (u: number) => {
      for (const e of next[u])
        if (!before.has(e.to)) {
          before.set(e.to, u);
          along.add(e.at);
          go(e.to);
        }
    };
    go(first);
    const closing = [...g.bonds.keys()].filter((at) => !along.has(at));
    if (alone(first) || closing.some((at) => alone(g.bonds[at].a) || alone(g.bonds[at].b))) continue;
    const digit = (at: number) => `${closing.indexOf(at) + 1}`.replace(/^(..)$/, "%$1");
    const sign = (order: number) => (order === 2 ? "=" : order === 3 ? "#" : "");
    const spelled = (u: number): string => {
      const { el, hs = 0, charge = 0, tetra } = g.atoms[u];
      const rings = next[u].filter((e) => !along.has(e.at));
      const after = next[u].filter((e) => along.has(e.at) && before.get(e.to) === u);
      let mark = "";
      if (tetra) {
        const lead = before.get(u)! < 0 ? [] : [before.get(u)!];
        const named = [...lead, ...(hs || alone(u) ? [-1] : []), ...rings.map((e) => e.to), ...after.map((e) => e.to)];
        const given = [...tetra.neighbours, ...(alone(u) ? [-1] : [])].map((n) => named.indexOf(n));
        const swaps = given.reduce((n, p, i) => n + given.slice(i + 1).filter((q) => q < p).length, 0);
        mark = (tetra.volume > 0) === (swaps % 2 === 0) ? "@" : "@@";
      }
      const h = hs ? (hs > 1 ? `H${hs}` : "H") : "";
      const atom = `[${el}${mark}${h}${charge ? (charge > 0 ? "+" : "-") : ""}]`;
      const tail = after.map((e) => sign(e.order) + spelled(e.to));
      return atom + rings.map((e) => sign(e.order) + digit(e.at)).join("") + tail.map((t, i) => (i < tail.length - 1 ? `(${t})` : t)).join("");
    };
    return spelled(first);
  }
  throw new Error(`${smiles} has no such order`);
}
const reorderings = (smiles: string, n = ORDERS) => Array.from({ length: n }, (_, k) => reordered(smiles, k + 1));

/** `model` after the Clean-up key, nothing selected. */
async function tidied(model: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: nextFree(model) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, null);
  return store.getState().model;
}

/** What a SMILES typed becomes: as it is put down and as the key leaves it, each drawing and the SMILES copied from it. */
async function typed(smiles: string) {
  const put = withoutStereoOpen(await smilesDrawing(smiles, style)) as Model;
  const clean = await tidied(put);
  return [put, clean].map((model) => ({ model, copied: drawnWritten(model) }));
}

/** Of `texts`, each a SMILES of the compound `smiles`: those that come back from the page as another, or with stereo left out. */
async function changed(smiles: string, texts: readonly string[]): Promise<string[]> {
  const is = compound(smiles);
  const out: string[] = [];
  for (const text of texts)
    for (const { copied } of await typed(text)) if (copied.left || compound(copied.smiles) !== is) out.push(`${text} -> ${copied.smiles}`);
  return out;
}

/** How many of a drawing's labels write an unpaired electron's dot. */
const dotsDrawn = (model: Model) =>
  layoutMolecule(model.atoms, layoutBonds(model.bonds, new Map(model.atoms.map((a, i) => [a.id, i]))), editorLayoutOptions(style), 30).texts.flatMap((t) => t.runs ?? []).filter((r) => r.mark === "radical").length;

describe("an atom one H short of its valence, typed in brackets", () => {
  // (OpenSMILES, *Atoms*: a bracket atom has the hydrogens written in it and no others, so [Br] is a bromine atom, one electron
  //  unpaired - HBr is Br or [BrH] - and [CH3] a methyl radical)
  it.each([
    ["[Br]", "Br"],
    ["[Cl]", "Cl"],
    ["[OH]", "O"],
    ["[CH3]", "C"],
    ["C[CH2]", "C"],
    ["CC(C)(C)[O]", "O"],
    ["CC1(C)CCCC(C)(C)N1[O]", "O"],
  ])("%s is drawn with one dot, on its %s, and copied as it was typed", { timeout: measured(400) }, async (smiles, el) => {
    for (const { model, copied } of await typed(smiles)) {
      expect(model.atoms.flatMap((a) => (a.radical ? [[a.el, a.radical]] : []))).toEqual([[el, "doublet"]]);
      expect(dotsDrawn(model)).toBe(1);
      expect(compound(copied.smiles)).toBe(compound(smiles));
      expect(copied.left).toBe(false);
    }
  });

  it("the same molecule with its H written has no dot, and is another structure", { timeout: measured(400) }, async () => {
    for (const [radical, whole] of [["[Br]", "Br"], ["[CH3]", "C"], ["CC1(C)CCCC(C)(C)N1[O]", "CC1(C)CCCC(C)(C)N1O"]]) {
      for (const { model } of await typed(whole)) expect(dotsDrawn(model), whole).toBe(0);
      expect(compound(radical)).not.toBe(compound(whole));
    }
  });

  it("keeps its dot on the same atom however the text orders its atoms", { timeout: measured(3_000) }, async () => {
    const tempo = "CC1(C)CCCC(C)(C)N1[O]";
    for (const text of reorderings(tempo))
      for (const { model, copied } of await typed(text)) {
        expect(model.atoms.flatMap((a) => (a.radical ? [[a.el, a.radical]] : [])), text).toEqual([["O", "doublet"]]);
        expect(compound(copied.smiles), text).toBe(compound(tempo));
      }
  });
});

/** A ring's texts: begun at each atom, written each way round, and with its two ends as branches of the atom it begins at. */
function ringTexts(ring: readonly string[]): string[] {
  const n = ring.length;
  const out = new Set<string>();
  for (let i = 0; i < n; i++)
    for (const d of [1, -1]) {
      const at = (k: number) => ring[(((i + d * k) % n) + n) % n];
      const run = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => at(from + k));
      out.add(`${at(0)}1${run(1, n - 1).join("")}1`);
      for (let k = 1; k < n - 1; k++) out.add(`${at(0)}(${run(1, k).join("")}1)${run(k + 1, n - 1).reverse().join("")}1`);
    }
  return [...out];
}

describe("a five-membered aromatic ring with an [nH+]", () => {
  // (by hand: an N+ has four bonds, and [nH+] spends two on its ring and one on its H, so it needs the double bond of an aromatic atom,
  //  as each of the four CH does. Five atoms round a ring, each in exactly one double bond, is an odd number set in pairs: there is no
  //  way to draw it. Pyrrole's [nH] needs none, which leaves four; pyridinium's ring has six atoms)
  const RING = ["c", "c", "[nH+]", "c", "c"];

  it("is refused wherever the text begins, saying which ring, and nothing is drawn", { timeout: measured(400) }, async () => {
    const texts = ringTexts(RING);
    expect(texts).toContain("c1c[nH+]cc1");
    expect(texts.length).toBeGreaterThanOrEqual(20);
    for (const text of texts) {
      let said: unknown;
      try {
        readSmiles(text);
      } catch (e) {
        said = e;
      }
      expect(said, text).toBeInstanceOf(SmilesError);
      expect((said as SmilesError).code, text).toBe("ring-cannot-alternate");
      await expect(smilesDrawing(text, style), text).rejects.toMatchObject({ name: "SmilesNotRead" });
    }
  });

  it("is read where it can be drawn: pyrrole, pyridinium, and pyrrole's two protonated forms", () => {
    const doubles = (smiles: string) => readSmiles(smiles).orders.filter((o) => o === 2).length;
    for (const text of ringTexts(["c", "c", "[nH]", "c", "c"])) expect(compound(text), text).toBe(compound("C1=CNC=C1"));
    for (const text of ringTexts(["c", "c", "[nH+]", "c", "c", "c"])) expect(compound(text), text).toBe(compound("C1=CC=[NH+]C=C1"));
    expect(doubles("c1cc[nH]c1")).toBe(2);
    expect(doubles("c1cc[nH+]cc1")).toBe(3);
    // (protonated on its N, 1H-pyrrol-1-ium, and on the C beside it, 2H-pyrrol-1-ium: written with their double bonds, two compounds)
    expect(readSmiles("C1=CC=C[NH2+]1").hydrogens).toEqual([1, 1, 1, 1, 2]);
    expect(readSmiles("C1C=CC=[NH+]1").hydrogens).toEqual([2, 1, 1, 1, 1]);
    expect(compound("C1=CC=C[NH2+]1")).not.toBe(compound("C1C=CC=[NH+]1"));
  });
});

describe("a three-membered ring's N, written with @ or @@", () => {
  // (by hand: an amine's N turns over in an instant, so its hand is no configuration. In a three-membered ring turning over is
  //  slower - its flat halfway form strains the ring - and an O, an N or a halogen on it or beside it in the ring makes it slower yet:
  //  N-chloro, N-alkoxy and N-amino aziridines, oxaziridines and diaziridines are kept as isomers at room temperature; a plain N-alkyl
  //  aziridine is not. docs/EDITOR-2D.md, *Centres by a lone pair*)
  // (1-chloro-2-methylaziridine: a centre at C and one at N, neither fixing the other, and no symmetry - the methyl and the Cl on one side
  //  of the ring or on both, each with its mirror image: four)
  const FOUR = ["C[C@H]1[N@](Cl)C1", "C[C@H]1[N@@](Cl)C1", "C[C@@H]1[N@](Cl)C1", "C[C@@H]1[N@@](Cl)C1"];
  const KEPT: [string, string][] = [
    ["an N-chloro aziridine, cis or trans", FOUR[0]],
    ["its other", FOUR[1]],
    ["an N-chloro aziridine whose N is its one centre", "C1[N@](Cl)C1(C)C"],
    ["an N-methoxy aziridine", "C[C@H]1[N@](OC)C1"],
    ["an N-amino aziridine", "C[C@H]1[N@](N)C1"],
    ["an oxaziridine", "CC1(C)[N@](C(C)(C)C)O1"],
    ["an oxaziridine with a centre at C too", "C[C@H]1[N@](C(C)(C)C)O1"],
    ["an aziridinium, its N of four groups", "C[C@H]1[N@+](C)(CC)C1"],
  ];
  /** The configured N of a structure as read or as drawn. */
  const ofN = (g: IdentityInput) => g.atoms.filter((a) => a.el === "N" && a.tetra).length;
  const seenIn = (model: Model) => identityInputOf(model).input;

  it("1-chloro-2-methylaziridine has four stereoisomers, two pairs of mirror images", () => {
    expect(new Set(FOUR.map(compound)).size).toBe(4);
    expect(new Set(FOUR.map((s) => cipOf(s).map((x) => x.split(":")[1]).join(""))).size).toBe(4);
    const mirror = (smiles: string) => smiles.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));
    for (const s of FOUR) expect(FOUR.map(compound)).toContain(compound(mirror(s)));
    for (const s of FOUR) expect(compound(mirror(s))).not.toBe(compound(s));
  });

  it("1-chloro-2,2-dimethylaziridine, its N the one centre, is S written C1[N@](Cl)C1(C)C, and R with @@", () => {
    // (by hand: Cl, then the C with two methyls, then the CH2, the lone pair last. From the CH2 the lone pair, Cl and CMe2 run
    //  anticlockwise; so from the lone pair Cl, CMe2 and CH2 run clockwise, and from across it anticlockwise: S)
    expect(cipOf("C1[N@](Cl)C1(C)C")).toEqual(["N1:S"]);
    expect(cipOf("C1[N@@](Cl)C1(C)C")).toEqual(["N1:R"]);
  });

  it.each(KEPT)("%s, typed, is drawn with its N's configuration, cleaned up with it, and copied as typed", { timeout: measured(400) }, async (_, smiles) => {
    for (const { model, copied } of await typed(smiles)) {
      expect(ofN(seenIn(model))).toBe(1);
      expect(identityText(seenIn(model))).toBe(compound(smiles));
      expect(compound(copied.smiles)).toBe(compound(smiles));
      expect(copied.left).toBe(false);
    }
  });

  it("is drawn the same compound from its text in any order, before and after the key", { timeout: measured(6_000) }, async () => {
    for (const [, smiles] of KEPT)
      for (let k = 1; k <= ORDERS; k++) {
        const text = respelled(smiles, k);
        expect(compound(text), text).toBe(compound(smiles));
        for (const { model, copied } of await typed(text)) {
          expect(identityText(seenIn(model)), text).toBe(compound(smiles));
          expect(copied.left, text).toBe(false);
          expect(compound(copied.smiles), text).toBe(compound(smiles));
        }
      }
  });

  it("a plain N-alkyl aziridine's is refused with the reason and the place, never dropped unsaid, and nothing is drawn", { timeout: measured(400) }, async () => {
    for (const smiles of ["C[C@H]1[N@](C)C1", "C1[N@@](C)C1C", "C1[N@](C(C)C)C1C"]) {
      const at = smiles.indexOf("[N@");
      await expect(smilesDrawing(smiles, style), smiles).rejects.toMatchObject({ name: "SmilesNotRead", at, message: expect.stringMatching(/its lone pair turns it over at room temperature/) });
    }
  });

  it("a plain N-alkyl aziridine without one is one compound a hand of its carbon, in any order", { timeout: measured(2_000) }, async () => {
    const [r, s] = ["C[C@H]1N(C)C1", "C[C@@H]1N(C)C1"];
    expect(compound(r)).not.toBe(compound(s));
    for (let k = 1; k <= ORDERS; k++) expect(await changed(r, [respelled(r, k)])).toEqual([]);
    for (const { model } of await typed(r)) expect(ofN(seenIn(model))).toBe(0);
  });
});

describe("a ring of 36 atoms and more", () => {
  /** How many of a structure's centres and double bonds the CIP rules call each letter. */
  const letters = (smiles: string) => {
    const said = cipOf(smiles).map((x) => x.split(":")[1]);
    return Object.fromEntries(["R", "S", "E", "Z"].map((l) => [l, said.filter((x) => x === l).length]).filter(([, n]) => n));
  };
  /** Residues, each written from its N or O to its C=O, joined head to tail into one ring. */
  const ringOf = (residues: readonly string[]) => residues.join("").replace(/^(.)/, "$11").replace(/C\(=O\)$/, "C1=O");
  const mirror = (smiles: string) => smiles.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));
  const alanines = (n: number, mark: string) => ringOf(Array.from({ length: n }, () => `N[C${mark}H](C)C(=O)`));
  // (valinomycin: D-valine, L-lactic acid, L-valine, D-2-hydroxyisovaleric acid, three times round, amides and esters in turn: 36 atoms.
  //  D-valine and D-2-hydroxyisovaleric acid are R, L-valine and L-lactic acid S)
  const VALINOMYCIN = ringOf(Array.from({ length: 3 }, () => ["N[C@H](C(C)C)C(=O)", "O[C@@H](C)C(=O)", "N[C@@H](C(C)C)C(=O)", "O[C@H](C(C)C)C(=O)"]).flat());
  // (amphotericin B, a ring of 38: 1R,3S,5R,6R,9R,11R,15S,16R,17R,18S,33R,35S,36R,37S in its ring, 2R,3S,4S,5S,6R in its sugar - eleven R
  //  and eight S - and its seven double bonds, 19 to 31, all E)
  const AMPHOTERICIN =
    "C[C@H]1/C=C/C=C/C=C/C=C/C=C/C=C/C=C/[C@@H](C[C@H]2[C@@H]([C@H](C[C@](O2)(C[C@H](C[C@H]([C@@H](CC[C@H](C[C@H](CC(=O)O[C@H]([C@@H]([C@@H]1O)C)C)O)O)O)O)O)O)O)C(=O)O)O[C@H]3[C@H]([C@H]([C@@H]([C@H](O3)C)O)N)O";
  const lactone = (n: number, mark: string) => `C[C${mark}H]1${"C".repeat(n - 3)}C(=O)O1`;
  const diol = (a: string, b: string) => `O[C${a}H]1${"C".repeat(34)}[C${b}H]1O`;
  const alkene = (b: string) => `C1/C=C${b}${"C".repeat(33)}1`;

  it("the texts are the compounds they are named for", { timeout: measured(3_000) }, () => {
    const g = readSmiles(VALINOMYCIN);
    const count = (el: string) => g.atoms.filter((a) => a.el === el).length;
    // (C54H90N6O18)
    expect([count("C"), g.hydrogens.reduce((p, q) => p + q, 0), count("N"), count("O")]).toEqual([54, 90, 6, 18]);
    expect(letters(VALINOMYCIN)).toEqual({ R: 6, S: 6 });
    expect(letters(AMPHOTERICIN)).toEqual({ R: 11, S: 8, E: 7 });
    expect(letters(alanines(12, "@@"))).toEqual({ S: 12 });
    // (by hand, at the lactone's centre: O, then the chain, then the methyl; C[C@H]1...O1 names the methyl, H, O, chain, anticlockwise
    //  from the methyl; from the H, O to chain to methyl is then clockwise, and from across it anticlockwise: S)
    expect(letters(lactone(36, "@"))).toEqual({ S: 1 });
    expect(letters(lactone(36, "@@"))).toEqual({ R: 1 });
  });

  it("a 1,2-diol of a ring of 36 has three stereoisomers: trans and its mirror image, and cis, which is its own", { timeout: measured(400) }, () => {
    const all = [diol("@", "@"), diol("@@", "@@"), diol("@", "@@"), diol("@@", "@")];
    expect(new Set(all.map(compound)).size).toBe(3);
    // (which two are the one compound: the meso, R at one carbon and S at the other)
    const meso = all.filter((s) => compound(s) === compound(mirror(s)));
    expect(meso).toHaveLength(2);
    for (const s of meso) expect(letters(s)).toEqual({ R: 1, S: 1 });
  });

  // (name, text, its mirror image or other isomer, and in how many other orders it is read, and drawn: valinomycin, whose three like
  //  thirds take longest to tell apart, in fewer)
  const RINGS: [string, string, string, number, number][] = [
    ["valinomycin", VALINOMYCIN, mirror(VALINOMYCIN), 5, 1],
    ["amphotericin B", AMPHOTERICIN, mirror(AMPHOTERICIN), ORDERS, 2],
    ["cyclo(L-Ala)12", alanines(12, "@@"), alanines(12, "@"), ORDERS, 2],
    ["cyclo(L-Ala)13", alanines(13, "@@"), alanines(13, "@"), ORDERS, 2],
    ["a lactone of 36", lactone(36, "@"), lactone(36, "@@"), ORDERS, 3],
    ["a lactone of 40", lactone(40, "@"), lactone(40, "@@"), ORDERS, 3],
    ["a trans-1,2-diol of 36", diol("@", "@@"), diol("@@", "@"), ORDERS, 3],
    ["an E alkene of 36", alkene("/"), alkene("\\"), ORDERS, 3],
  ];
  it.each(RINGS)("%s is one compound in every order of its text, and not its mirror image or other isomer", { timeout: measured(5_000) }, (_, smiles, other, orders) => {
    expect(compound(other)).not.toBe(compound(smiles));
    for (const text of reorderings(smiles, orders)) expect(compound(text), text).toBe(compound(smiles));
  });
  // (each drawing laid out twice, once put down and once by the key: a few orders each)
  it.each(RINGS)("%s, typed, drawn, cleaned up, copied and read again, keeps every configuration", { timeout: measured(5_000) }, async (_, smiles, _other, _orders, drawings) => {
    expect(await changed(smiles, [smiles, ...reorderings(smiles, drawings)])).toEqual([]);
  });
});
