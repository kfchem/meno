import { afterEach, describe, expect, it } from "vitest";
import type { FigureDrawn } from "../../../../lib/figure/drawn";
import { readStructures } from "../../../../lib/io/structures";
import type { Box, PageObject } from "../../../../lib/pdf/figures";
import type { PageText } from "../../../../lib/pdf/text";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import { createWorkspaceDocument } from "../document";
import { exportedDrawn, propertiesSaid } from "../fileActions";
import { structureFileText } from "../exportMade";
import { connectStoreToDocument, storeOf } from "../store";
import type { Model } from "../store/types";
import { placedRecord, setMembers, structureInputOf } from "../workflow/entries";
import { findSet } from "../workflow/flow";
import { forgetIndex, indexPlaces, labelsRead } from "./compoundIndex";
import { compoundItems, compoundTitle } from "./compoundItems";
import { compoundRows, mentionedOn, rowNumbers, rowPages, type CompoundRow } from "./compoundSet";
import { compoundSetAdded, compoundSetOf, compoundsFilled } from "./compoundSetPage";
import { chosenDrawn } from "./compoundsExported";
import { drawnFromSmiles } from "./smilesDrawn";
import { figureRead } from "./structuresRead";
import { rowCheck } from "./rowCheck";
import pdf from "./fixtures/compound-set-pages.json";

/**
 * Rows chosen in the table of a PDF's compounds sent on: written as an SD
 * file and put on the page as a set of their own. The PDF is the one of
 * compoundSetPdf.test.ts - three pages made from Meno's own drawings, its
 * words invented: "1" drawn on pages 1 and 2, "2" on page 1, two different
 * structures both "3" (pages 2 and 3), "4a" and "4b" of one generic drawing,
 * "5a" and "5b" of another (page 3). What the file says is read back twice:
 * by Meno's own reader, and by the small one below, which knows only the
 * columns of a V2000 record and nothing of Meno.
 */
const sha = pdf.sha256;

async function rowsOfPdf(): Promise<CompoundRow[]> {
  const structures = new Map<string, { model: Model; box: Box }>();
  const named: ReturnType<typeof mentionedOn> = [];
  pdf.pages.forEach((p, page) => {
    const text: PageText = { codes: Uint32Array.from(p.text.codes), boxes: Float32Array.from(p.text.boxes), bold: Uint8Array.from(p.text.bold) };
    const figures = p.figures as Box[];
    figures.forEach((figure, k) => {
      const read = figureRead({ objects: p.objects as PageObject[], text, figures: [...figures], k, drawn: p.drawn[k] as unknown as FigureDrawn, sha256: sha, page });
      for (const s of read.structures) if ("model" in s.read) structures.set(`${page}:${figure.join(",")}:${s.key}`, { model: s.read.model, box: s.box });
      labelsRead(sha, page, figure, read.labels);
    });
    named.push(...mentionedOn(sha, page, text));
  });
  await identitiesAsked([...structures.values()].map((s) => structureInputOf(s.model).input));
  const readOf = (place: ReturnType<typeof indexPlaces>[number]["place"]) => {
    const s = structures.get(`${place.page}:${place.figure.join(",")}:${place.key}`);
    if (!s) return null;
    const a = structureInputOf(s.model);
    const found = identityKnown(a.input);
    return { ...s, identity: found?.complete && !a.unread.length ? found.text : null };
  };
  return compoundRows(sha, indexPlaces(sha), readOf, true, () => named).rows;
}

/** A workspace with the PDF on it and its set holding these rows. */
function workspaceOf(rows: readonly CompoundRow[]) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const page = [595, 842] as [number, number];
  store.getState().addPdfs([{ name: "schemes.pdf", sha256: sha, pages: [page, page, page] }], { x: 0, y: 0 });
  const id = doc.getState().nextWorkflowId ?? 1;
  doc.edit("compounds as a set", (d) => compoundsFilled(compoundSetAdded(d, { x: 60, y: 0 }, { name: "schemes.pdf", sha256: sha }), id, rows));
  const st = () => store.getState();
  const set = () => findSet(doc.getState(), id)!;
  // (the rows by their places among the set's structures, as the table gives them)
  const rowsAt = (at: readonly number[]) => {
    const { structures, records } = setMembers(doc.getState(), set());
    return at.map((k) => ({ ids: structures[k], record: records[k] }));
  };
  const sdOf = (at: readonly number[]) => structureFileText(exportedDrawn(st(), chosenDrawn(st(), set(), rowsAt(at))), "/x/compounds.sdf");
  return { doc, st, set, rowsAt, sdOf };
}

type Read = { title: string; atoms: { el: string; x: number; y: number; charge: number; mass: number }[]; bonds: { a: number; b: number; type: number; stereo: number }[]; items: Record<string, string> };

/** An SD file's V2000 records by their columns alone. */
function sdRead(text: string): Read[] {
  const files = text.split("$$$$\n");
  expect(files.pop()).toBe("");
  return files.map((file) => {
    const lines = file.split("\n");
    const count = (line: string, from: number) => Number(line.slice(from, from + 3));
    expect(lines[3].slice(33, 39)).toBe(" V2000");
    const [na, nb] = [count(lines[3], 0), count(lines[3], 3)];
    const atoms = lines.slice(4, 4 + na).map((l) => ({ el: l.slice(31, 34).trim(), x: Number(l.slice(0, 10)), y: Number(l.slice(10, 20)), charge: 0, mass: 0 }));
    const bonds = lines.slice(4 + na, 4 + na + nb).map((l) => ({ a: count(l, 0) - 1, b: count(l, 3) - 1, type: count(l, 6), stereo: count(l, 9) }));
    const end = lines.indexOf("M  END");
    for (const l of lines.slice(4 + na + nb, end)) {
      const what = l.slice(3, 6);
      if (what === "CHG" || what === "ISO") for (let k = 0; k < count(l, 6); k++) atoms[Number(l.slice(9 + 8 * k, 13 + 8 * k)) - 1][what === "CHG" ? "charge" : "mass"] = Number(l.slice(13 + 8 * k, 17 + 8 * k));
    }
    const items: Record<string, string> = {};
    for (let k = end + 1; k < lines.length; k++) {
      const name = /^> .*<(.*)>/.exec(lines[k])?.[1];
      if (name == null) continue;
      const said: string[] = [];
      while (lines[++k]) said.push(lines[k]);
      items[name] = said.join("\n");
    }
    return { title: lines[0], atoms, bonds, items };
  });
}

/** Each record against the structure on the page it was written from: atom by atom, bond by bond. */
function expectAsDrawn(model: Model, rows: readonly { ids: readonly number[] }[], records: readonly Read[]) {
  expect(records).toHaveLength(rows.length);
  rows.forEach(({ ids }, k) => {
    const own = new Set(ids);
    const atoms = model.atoms.filter((a) => own.has(a.id));
    const bonds = model.bonds.filter((b) => own.has(b.a) && own.has(b.b));
    const r = records[k];
    expect(r.atoms.map((a) => [a.el, a.charge, a.mass])).toEqual(atoms.map((a) => [a.el, a.charge ?? 0, a.isotope ?? 0]));
    // (every distance from the first atom, as drawn: one scale for all, a bond of the file's 1.5 long)
    const { a, b } = r.bonds[0];
    const drawnBond = (() => {
      const [p, q] = [atoms[a], atoms[b]];
      return Math.hypot(p.x - q.x, p.y - q.y);
    })();
    const scale = Math.hypot(r.atoms[a].x - r.atoms[b].x, r.atoms[a].y - r.atoms[b].y) / drawnBond;
    r.atoms.forEach((p, i) => {
      expect(p.x - r.atoms[0].x).toBeCloseTo((atoms[i].x - atoms[0].x) * scale, 2);
      expect(p.y - r.atoms[0].y).toBeCloseTo((atoms[i].y - atoms[0].y) * scale, 2);
    });
    // (a bond by its two atoms, a wedge from its narrow end)
    const at = new Map(atoms.map((p, i) => [p.id, i]));
    const said = (x: number, y: number, type: number, stereo: number) => (stereo ? `${x}>${y} ${type} ${stereo}` : `${Math.min(x, y)}-${Math.max(x, y)} ${type}`);
    const STEREO: Record<string, number> = { up: 1, down: 6, wavy: 4 };
    const drawn = bonds.map((d) => {
      const narrow = d.narrow ?? d.a;
      return said(at.get(narrow)!, at.get(narrow === d.a ? d.b : d.a)!, d.order, STEREO[d.stereo ?? ""] ?? 0);
    });
    expect(r.bonds.map((d) => said(d.a, d.b, d.type, d.stereo)).sort()).toEqual(drawn.sort());
  });
}

/** The same records as Meno reads them. */
function menoRead(text: string): Read[] {
  const { model, records, recordsLeftOut, itemsNotTaken } = readStructures("sdf", "compounds.sdf", text);
  expect([recordsLeftOut ?? [], itemsNotTaken ?? []]).toEqual([[], []]);
  const STEREO: Record<string, number> = { up: 1, down: 6, wavy: 4 };
  return (records ?? [{ atoms: model.atoms.map((a) => a.id) }]).map((r) => {
    const own = new Set(r.atoms);
    const atoms = model.atoms.filter((a) => own.has(a.id));
    const at = new Map(atoms.map((a, i) => [a.id, i]));
    return {
      title: ("title" in r && r.title) || "",
      atoms: atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, charge: a.charge ?? 0, mass: a.isotope ?? 0 })),
      bonds: model.bonds.filter((b) => own.has(b.a)).map((b) => {
        const narrow = b.narrow ?? b.a;
        return { a: at.get(narrow)!, b: at.get(narrow === b.a ? b.b : b.a)!, type: b.order, stereo: STEREO[b.stereo ?? ""] ?? 0 };
      }),
      items: {},
    };
  });
}

afterEach(() => forgetIndex(sha));

describe("an SD file written from rows of a PDF's compounds", () => {
  it("holds those chosen, in the table's order, each as it is drawn, read back atom by atom", async () => {
    const { st, rowsAt, sdOf } = workspaceOf(await rowsOfPdf());
    const chosen = [4, 0, 2];
    const text = sdOf(chosen);
    const records = sdRead(text);
    expectAsDrawn(st().model, rowsAt(chosen), records);
    expectAsDrawn(st().model, rowsAt(chosen), menoRead(text));
    expect(records.map((r) => r.title)).toEqual(["4a", "1", "3"]);
    expect(menoRead(text).map((r) => r.title)).toEqual(["4a", "1", "3"]);
    // (the atoms counted by hand: the family's biphenyl carbaldehyde with its R, the ketone, 4-methoxybenzoic acid)
    expect(records.map((r) => r.atoms.length)).toEqual([15, 11, 11]);
  });

  it("says of each its number, the pages that draw it, the PDF and why it is to check", async () => {
    const { sdOf } = workspaceOf(await rowsOfPdf());
    const records = sdRead(sdOf([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(records.map((r) => [r.items.Number, r.items.Pages, r.items.PDF])).toEqual([
      ["1", "1, 2", "schemes.pdf"],
      ["2", "1", "schemes.pdf"],
      ["3", "2", "schemes.pdf"],
      ["3", "3", "schemes.pdf"],
      ["4a", "3", "schemes.pdf"],
      ["4b", "3", "schemes.pdf"],
      ["5a", "3", "schemes.pdf"],
      ["5b", "3", "schemes.pdf"],
    ]);
    // (the ketone, sure of all: no such item; the two 3s, by their number)
    expect(records[0].items).not.toHaveProperty("To check");
    expect(records[2].items["To check"]).toContain("3 also numbers a different structure (p. 3)");
    expect(records.slice(1).every((r) => r.items["To check"])).toBe(true);
  });

  it("writes a property of a compound's own under one of those names apart from it, and says so", async () => {
    const { st, set, rowsAt } = workspaceOf(await rowsOfPdf());
    const [first, second] = rowsAt([0, 1]);
    const Pages = { value: "twelve", unit: "none" as const, status: "computed" as const };
    const drawn = exportedDrawn(st(), chosenDrawn(st(), set(), [{ ...first, record: { ...first.record, properties: { Pages } } }, second]));
    const [one, two] = sdRead(structureFileText(drawn, "/x/compounds.sdf"));
    expect([one.items.Pages, one.items["Pages (property)"]]).toEqual(["1, 2", "twelve"]);
    expect(two.items).not.toHaveProperty("Pages (property)");
    expect(propertiesSaid(drawn)).toEqual(['1 property written as "Pages (property)": its name is one of Meno\'s own items.']);
  });

  it("keeps wedges, charges and mass numbers, and titles a compound with no number by its page", async () => {
    const row = (smiles: string, page: number, label?: string): CompoundRow => ({ model: drawnFromSmiles(smiles), sources: [{ at: `pdf:${sha}/${page}/10,20,30,40`, ...(label ? { label } : {}) }] }) as CompoundRow;
    // (L-alanine as its zwitterion; a deuterated acetone; (R)-1-phenylethanol, with no number)
    const { st, rowsAt, sdOf } = workspaceOf([row("C[C@H]([NH3+])C(=O)[O-]", 1, "7"), row("[2H]C([2H])([2H])C(C)=O", 1, "8"), row("C[C@@H](O)c1ccccc1", 2)]);
    const text = sdOf([2, 0, 1]);
    const records = sdRead(text);
    expectAsDrawn(st().model, rowsAt([2, 0, 1]), records);
    expectAsDrawn(st().model, rowsAt([2, 0, 1]), menoRead(text));
    expect(records[1].atoms.map((a) => a.charge).filter(Boolean).sort()).toEqual([-1, 1]);
    expect(records[2].atoms.filter((a) => a.mass === 2)).toHaveLength(3);
    expect(records.slice(0, 2).map((r) => r.bonds.filter((b) => b.stereo).length)).toEqual([1, 1]);
    expect(records.map((r) => r.title)).toEqual(["no number, p. 2", "7", "8"]);
    expect(records[0].items).not.toHaveProperty("Number");
  });
});

describe("what an SD file says of a compound", () => {
  const at = (pdf: string, page: number) => `pdf:${pdf}/${page}/1,2,3,4`;
  const [a, b] = ["a".repeat(64), "b".repeat(64)];

  it("gives a line for each PDF that draws it, and names one no longer on the page as that", () => {
    const sources = [{ at: at(a, 1), label: "1" }, { at: at(b, 5), label: "12" }, { at: at(a, 3), label: "1'" }];
    expect(Object.fromEntries(compoundItems(sources, { [a]: "one.pdf", [b]: "two.pdf" }))).toEqual({ Number: "1, 12, 1'", Pages: "1, 3\n5", PDF: "one.pdf\ntwo.pdf" });
    expect(Object.fromEntries(compoundItems(sources, { [a]: "one.pdf" })).PDF).toBe("one.pdf\na PDF no longer on the page");
    expect(Object.fromEntries(compoundItems(sources))).not.toHaveProperty("PDF");
  });

  it("titles it with its numbers, or says it has none and where it is drawn", () => {
    expect(compoundTitle([{ at: at(a, 1), label: "1" }, { at: at(a, 3), label: "1'" }])).toBe("1, 1'");
    expect(compoundTitle([{ at: at(a, 3) }])).toBe("no number, p. 3");
  });
});

describe("rows of a PDF's compounds put on the page", () => {
  it("are a set of their own in the table's order, each drawn as it was with its number, pages and why it is to check; one step to undo", async () => {
    const { doc, st, set, rowsAt } = workspaceOf(await rowsOfPdf());
    const before = doc.getState();
    // (each with a lasting id, as one a step gave has: a copy is another structure, and takes none of them)
    const chosen = rowsAt([4, 0, 2]).map((c, k) => ({ ...c, record: placedRecord(c.record!, before.model, c.ids, () => `lasting ${k}`) }));
    const id = st().placeChosen(set(), chosen, "From schemes.pdf")!;
    const made = findSet(doc.getState(), id)!;
    expect(made.name).toBe("From schemes.pdf");
    const held = setMembers(doc.getState(), made);
    expect(held.records.map((r) => [rowNumbers(r!.sources!).join(","), rowPages(r!.sources!).join(",")])).toEqual([["4a", "3"], ["1", "1,2"], ["3", "2"]]);
    // (copies: atoms of their own, the same drawings, moved)
    const all = chosen.flatMap((c) => c.ids);
    expect(held.structures.flat().some((a) => all.includes(a))).toBe(false);
    const lasting = chosen.map((c) => c.record.id);
    expect(lasting.every(Boolean)).toBe(true);
    expect(held.records.filter((r) => r?.id && lasting.includes(r.id))).toEqual([]);
    const { model } = doc.getState();
    held.structures.forEach((ids, k) => {
      const [now, was] = [ids, chosen[k].ids].map((of) => of.map((a) => model.atoms.find((x) => x.id === a)!));
      expect(now.map((a) => a.el)).toEqual(was.map((a) => a.el));
      now.forEach((a, i) => {
        expect(a.x - now[0].x).toBeCloseTo(was[i].x - was[0].x, 9);
        expect(a.y - now[0].y).toBeCloseTo(was[i].y - was[0].y, 9);
      });
      const orders = (of: readonly number[]) => model.bonds.filter((b) => of.includes(b.a)).map((b) => `${of.indexOf(b.a)}-${of.indexOf(b.b)} ${b.order}`).sort();
      expect(orders(ids)).toEqual(orders(chosen[k].ids));
      expect(rowCheck(model, ids, held.records[k]!.sources!)).toBe(rowCheck(model, chosen[k].ids, chosen[k].record!.sources!));
    });
    // (the PDF's own set is still the PDF's, and as it was)
    expect(compoundSetOf(doc.getState(), sha)).toBe(set().id);
    expect(set().members).toEqual(before.sets!.find((b) => b.id === set().id)!.members);
    // (clear of the set they are from)
    expect(made.x0 >= set().x1 || made.x1 <= set().x0 || made.y0 >= set().y1 || made.y1 <= set().y0).toBe(true);
    // (each at a place of its own in the set's frame, none over another)
    const boxes = held.structures.map((ids) => {
      const [xs, ys] = [ids.map((a) => model.atoms.find((x) => x.id === a)!.x), ids.map((a) => model.atoms.find((x) => x.id === a)!.y)];
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    });
    for (const [k, p] of boxes.entries()) {
      expect(p[0] > made.x0 && p[1] > made.y0 && p[2] < made.x1 && p[3] < made.y1).toBe(true);
      for (const q of boxes.slice(k + 1)) expect(p[2] < q[0] || q[2] < p[0] || p[3] < q[1] || q[3] < p[1]).toBe(true);
    }
    // (nor is it ever taken for the PDF's: that one gone, the PDF has none)
    expect(compoundSetOf({ ...doc.getState(), sets: doc.getState().sets!.filter((b) => b.id !== set().id) }, sha)).toBeNull();
    doc.undo();
    expect(doc.getState().sets).toEqual(before.sets);
    expect(doc.getState().model.atoms).toHaveLength(before.model.atoms.length);
    doc.redo();
    expect(setMembers(doc.getState(), findSet(doc.getState(), id)!).structures).toHaveLength(3);
  });

  it("are as they stand on the page: a configuration kept names their own atoms, a charge moved by hand stays by its atom", async () => {
    const row = (smiles: string, page: number, label: string): CompoundRow => ({ key: label, model: drawnFromSmiles(smiles), sources: [{ at: `pdf:${sha}/${page}/10,20,30,40`, label }] });
    const { doc, st, set, rowsAt } = workspaceOf([row("CC(C)=O", 1, "1"), row("C[C@H]([NH3+])C(=O)[O-]", 1, "7"), row("C[C@@H](O)c1ccccc1", 2, "8")]);
    const bonded = (m: Model, a: number) => m.bonds.filter((b) => b.a === a || b.b === a).map((b) => (b.a === a ? b.b : b.a));
    const centre = (m: Model, a: number) => bonded(m, a).length === 3 && m.bonds.some((b) => (b.a === a || b.b === a) && b.stereo);
    doc.edit("edited", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (centre(d.model, a.id) ? { ...a, config: { set: { neighbours: bonded(d.model, a.id), sense: 1 as const } } } : a.charge ? { ...a, chargeAt: { x: 0.8, y: 0.2 } } : a)) } }));
    const id = st().placeChosen(set(), rowsAt([2, 1]), "From schemes.pdf")!;
    const { model } = doc.getState();
    const put = setMembers(doc.getState(), findSet(doc.getState(), id)!).structures.map((ids) => model.atoms.filter((a) => ids.includes(a.id)));
    for (const atoms of put) {
      const kept = atoms.filter((a) => a.config);
      expect(kept).toHaveLength(1);
      expect(kept[0].config).toEqual({ set: { neighbours: bonded(model, kept[0].id), sense: 1 } });
    }
    expect(put[1].filter((a) => a.charge).map((a) => a.chargeAt)).toEqual([{ x: 0.8, y: 0.2 }, { x: 0.8, y: 0.2 }]);
  });

  it("makes no set where none is chosen", async () => {
    const { doc, st, set } = workspaceOf(await rowsOfPdf());
    const before = doc.getState();
    expect(st().placeChosen(set(), [], "From schemes.pdf")).toBeUndefined();
    expect(doc.getState()).toBe(before);
  });
});
