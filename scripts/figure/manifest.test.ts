import { readFileSync } from "node:fs";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../src/lib/chem/style";
import { DEFAULT_STYLE_3D_CHOICE, LOOK_3D_PRESETS } from "../../src/lib/chem/style3d";
import { DEFAULT_APP_SETTINGS, PICTURE_DPIS } from "../../src/lib/settings/appSettings";
import { buildDocument, checked as documentChecked } from "../document/build";
import documentV1 from "../document/manifest-v1.schema.json";
import { drawFigures } from "./draw/figures";
import { chain, HYDROXIDE_AND_FORMALDEHYDE, PROPANOL_H } from "./draw/fixtures";
import drawV1 from "./draw/manifest-v1.schema.json";
import { faultsOf, heldTo, manifestIn, type Path, type Schema } from "./manifest";
import stillV1 from "./still/manifest-v1.schema.json";
import { checked as stillChecked, readManifest } from "./still/still";

// Version 1 of the three manifests, as it is promised (docs/MANIFESTS.md). Each has here a manifest that uses every field there is,
// and every field once wrong, with the words it is refused in. A field of version 1 is never taken out or given another meaning, so a
// line below is never taken out or loosened either; a field added gets a line of its own, which the first test asks for.

const files: Record<string, string> = {
  "a.mol": chain("a", 3),
  "h.mol": PROPANOL_H,
  "add.mol": HYDROXIDE_AND_FORMALDEHYDE,
  "two.sdf": `${chain("first", 3)}$$$$\n${chain("second", 4)}$$$$\n`,
  "intro.md": "# Aim\n",
  "w.xyz": "3\nE = -76.400000 Eh\nO 0 0 0\nH 0.96 0 0\nH -0.24 0.93 0\n3\nE = -76.300000 Eh\nO 0 0 0\nH 0.97 0 0\nH -0.24 0.94 0\n",
};
const read = (path: string) => {
  if (!(path in files)) throw new Error("no such file");
  return files[path];
};

const drawFull = {
  $schema: "manifest-v1.schema.json",
  version: 1,
  style: "acs1996",
  out: "figures",
  figures: [
    { name: "table", style: "meno", columns: 2, items: [{ file: "a.mol", id: "1a", value: 85, highlight: { atoms: [1], bonds: [2], color: "#ff8800" } }, { file: "two.sdf", record: 2, id: 2, value: ["72 %", 1.5], keepLayout: true, highlight: [{ atoms: [1], color: "#0066cc" }, { bonds: [3], color: "#ff8800" }, { atoms: [4] }] }] },
    { name: "row", items: [{ file: "a.mol", arrowAfter: { over: "H2", under: "rt" } }, { file: "a.mol" }] },
    {
      name: "arrows",
      items: [
        { file: "h.mol", keepLayout: true, links: [{ from: { atom: 4, h: true }, to: { atom: 1 }, heads: "to", head: "filled", dash: true, side: "left", color: "#0066cc" }, { from: { atom: 1 }, to: { atom: 4, h: true } }] },
        { file: "add.mol", keepLayout: true, electrons: [{ from: { atom: 1, h: false }, to: { gap: [1, 2] } }, { from: { bond: 1 }, to: { atom: 3, h: false }, half: true, color: "#cc0000" }, { from: { gap: [1, 2] }, to: { bond: 1 } }] },
      ],
    },
  ],
};
const stillFull = {
  $schema: "manifest-v1.schema.json",
  version: 1,
  out: "pictures",
  notes: true,
  style: "outlined",
  figures: [{ name: "ts1", xyz: "w.xyz", frame: 2, distances: [[2, 3]], noStick: [[1, 2]], numbers: [1, 3], style: "licorice", hydrogens: false, view: [1, 2, 3], notes: false, dpi: 300 }],
};
const documentFull = {
  $schema: "manifest-v1.schema.json",
  version: 1,
  title: "Two chains",
  out: "report.meno",
  style: "rsc",
  width: 60.5,
  entries: [{ text: "intro.md", name: "Aim" }, { structure: "two.sdf", id: "1", record: 2, keepLayout: true }, { break: true }, { molecule3d: "w.xyz", name: "water", conformers: true }],
};

const TABLE = 'figure "table"';
const ITEM = 'figure "table", item 1 ("1a")';
const LINK = 'figure "arrows", item 1 (h.mol)';
const PUSHED = 'figure "arrows", item 2 (add.mol)';
const STYLES = '"meno", "acs1996", "rsc", "wiley", "nature" or "slides"';
const LOOKS = '"balls", "glossy", "outlined", "print", "pastel", "modelKit", "licorice" or "space"';
const COLOUR = "a colour written #rrggbb";
const LINK_END = 'an atom\'s number, {"atom": n}, or {"atom": n, "h": true} for the H\'s written in its label';
const PUSHED_END = 'an atom\'s number, {"atom": n}, {"bond": n}, or {"gap": [a, b]} for the gap between two atoms';
const COUNT = "a whole number from 1";

/** Each field, by its path in the full manifest; a wrong value of it; and what it is refused with. */
type Wrong = readonly [path: string, value: unknown, said: string];
const SCRIPTS: Record<string, { schema: Schema; full: object; check: (manifest: unknown) => unknown; wrong: readonly Wrong[] }> = {
  "draw-figures": {
    schema: drawV1 as Schema,
    full: drawFull,
    check: (m) => drawFigures(m, read),
    wrong: [
      ["$schema", 7, 'The manifest: "$schema" takes text, not 7.'],
      ["version", "1", 'The manifest: "version" takes 1, not "1".'],
      ["style", "fancy", `The manifest: "style" takes ${STYLES}, not "fancy".`],
      ["out", 5, `The manifest: "out" takes a folder's path, not 5.`],
      ["figures", {}, 'The manifest: "figures" takes a list of figures, not {}.'],
      ["figures.0.name", "a/b", 'figure "a/b": "name" takes a file name of letters, digits, "_", "-" and ".", not "a/b".'],
      ["figures.0.style", 3, `${TABLE}: "style" takes ${STYLES}, not 3.`],
      ["figures.0.columns", 0, `${TABLE}: "columns" takes ${COUNT}, not 0.`],
      ["figures.0.items", [], `${TABLE}: "items" takes a list of at least one item, not [].`],
      ["figures.0.items.0.file", "a.pdb", `${ITEM}: "file" takes the path of a .mol, .sdf or .rxn file, not "a.pdb".`],
      ["figures.0.items.0.id", ["1a"], 'figure "table", item 1 ("1a"): "id" takes text or a number, not ["1a"].'],
      ["figures.0.items.0.value", true, `${ITEM}: "value" takes text, a number, or a list of them, a line each, not true.`],
      ["figures.0.items.1.value", ["72 %", { b: 1 }], 'figure "table", item 2 ("2"): line 2 of "value" takes text or a number, not {"b":1}.'],
      ["figures.0.items.1.record", "2", `figure "table", item 2 ("2"): "record" takes ${COUNT}, not "2".`],
      ["figures.0.items.1.keepLayout", "yes", 'figure "table", item 2 ("2"): "keepLayout" takes true or false, not "yes".'],
      ["figures.0.items.0.highlight", "#ff0000", `${ITEM}: "highlight" takes an object of "atoms", "bonds" and "color", or a list of them, not "#ff0000".`],
      ["figures.0.items.1.highlight", [4], 'figure "table", item 2 ("2"): part 1 of "highlight" takes an object of "atoms", "bonds" and "color", not 4.'],
      ["figures.0.items.1.highlight.0.atoms", "1", `figure "table", item 2 ("2"): "atoms" of part 1 of "highlight" takes a list of atoms' numbers, not "1".`],
      ["figures.0.items.1.highlight.1.bonds", [0], `figure "table", item 2 ("2"): number 1 of "bonds" of part 2 of "highlight" takes ${COUNT}, not 0.`],
      ["figures.0.items.1.highlight.1.color", "orange", `figure "table", item 2 ("2"): "color" of part 2 of "highlight" takes ${COLOUR}, not "orange".`],
      ["figures.0.items.0.highlight.atoms", 4, `${ITEM}: "atoms" of "highlight" takes a list of atoms' numbers, not 4.`],
      ["figures.0.items.0.highlight.bonds", [1, 0], `${ITEM}: number 2 of "bonds" of "highlight" takes ${COUNT}, not 0.`],
      ["figures.0.items.0.highlight.color", "red", `${ITEM}: "color" of "highlight" takes ${COLOUR}, not "red".`],
      ["figures.1.items.0.arrowAfter", true, 'figure "row", item 1 (a.mol): "arrowAfter" takes an object of "over" and "under", not true.'],
      ["figures.1.items.0.arrowAfter.over", 25, 'figure "row", item 1 (a.mol): "over" of "arrowAfter" takes text, not 25.'],
      ["figures.1.items.0.arrowAfter.under", ["rt"], 'figure "row", item 1 (a.mol): "under" of "arrowAfter" takes text, not ["rt"].'],
      ["figures.2.items.0.links", { from: 1, to: 2 }, `${LINK}: "links" takes a list of arrows, not {"from":1,"to":2}.`],
      ["figures.2.items.0.links.0.from", { bond: 1 }, `${LINK}: "from" of arrow 1 of "links" takes ${LINK_END}, not {"bond":1}.`],
      ["figures.2.items.0.links.0.from.atom", "4", `${LINK}: "atom" of "from" of arrow 1 of "links" takes ${COUNT}, not "4".`],
      ["figures.2.items.0.links.0.from.h", 1, `${LINK}: "h" of "from" of arrow 1 of "links" takes true or false, not 1.`],
      ["figures.2.items.0.links.0.to", "C1", `${LINK}: "to" of arrow 1 of "links" takes ${LINK_END}, not "C1".`],
      ["figures.2.items.0.links.0.to.atom", 1.5, `${LINK}: "atom" of "to" of arrow 1 of "links" takes ${COUNT}, not 1.5.`],
      ["figures.2.items.0.links.1.to.h", "yes", `${LINK}: "h" of "to" of arrow 2 of "links" takes true or false, not "yes".`],
      ["figures.2.items.0.links.0.heads", "start", `${LINK}: "heads" of arrow 1 of "links" takes "both", "from", "to" or "none", not "start".`],
      ["figures.2.items.0.links.0.head", "solid", `${LINK}: "head" of arrow 1 of "links" takes "open" or "filled", not "solid".`],
      ["figures.2.items.0.links.0.dash", "dotted", `${LINK}: "dash" of arrow 1 of "links" takes true or false, not "dotted".`],
      ["figures.2.items.0.links.0.side", "up", `${LINK}: "side" of arrow 1 of "links" takes "left" or "right", not "up".`],
      ["figures.2.items.0.links.0.color", "#06c", `${LINK}: "color" of arrow 1 of "links" takes ${COLOUR}, not "#06c".`],
      ["figures.2.items.1.electrons", 1, `${PUSHED}: "electrons" takes a list of arrows, not 1.`],
      ["figures.2.items.1.electrons.0.from", { atom: 1, bond: 1 }, `${PUSHED}: "from" of arrow 1 of "electrons" takes ${PUSHED_END}, not {"atom":1,"bond":1}.`],
      ["figures.2.items.1.electrons.0.from.atom", 0, `${PUSHED}: "atom" of "from" of arrow 1 of "electrons" takes ${COUNT}, not 0.`],
      ["figures.2.items.1.electrons.0.from.h", true, `${PUSHED}: "h" of "from" of arrow 1 of "electrons" takes false, not true.`],
      ["figures.2.items.1.electrons.1.from.bond", [1, 2], `${PUSHED}: "bond" of "from" of arrow 2 of "electrons" takes ${COUNT}, not [1,2].`],
      ["figures.2.items.1.electrons.2.from.gap", [1], `${PUSHED}: "gap" of "from" of arrow 3 of "electrons" takes a list of two atoms' numbers, not [1].`],
      ["figures.2.items.1.electrons.0.to", {}, `${PUSHED}: "to" of arrow 1 of "electrons" takes ${PUSHED_END}, not {}.`],
      ["figures.2.items.1.electrons.0.to.gap", [1, "2"], `${PUSHED}: number 2 of "gap" of "to" of arrow 1 of "electrons" takes ${COUNT}, not "2".`],
      ["figures.2.items.1.electrons.1.to.atom", -3, `${PUSHED}: "atom" of "to" of arrow 2 of "electrons" takes ${COUNT}, not -3.`],
      ["figures.2.items.1.electrons.1.to.h", true, `${PUSHED}: "h" of "to" of arrow 2 of "electrons" takes false, not true.`],
      ["figures.2.items.1.electrons.2.to.bond", "1", `${PUSHED}: "bond" of "to" of arrow 3 of "electrons" takes ${COUNT}, not "1".`],
      ["figures.2.items.1.electrons.1.half", 0.5, `${PUSHED}: "half" of arrow 2 of "electrons" takes true or false, not 0.5.`],
      ["figures.2.items.1.electrons.1.color", 12, `${PUSHED}: "color" of arrow 2 of "electrons" takes ${COLOUR}, not 12.`],
    ],
  },
  still: {
    schema: stillV1 as Schema,
    full: stillFull,
    check: async (m) => stillChecked(m),
    wrong: [
      ["$schema", 7, 'The manifest: "$schema" takes text, not 7.'],
      ["version", 1.5, 'The manifest: "version" takes 1, not 1.5.'],
      ["out", "", `The manifest: "out" takes a folder's path, not "".`],
      ["notes", 0, 'The manifest: "notes" takes true or false, not 0.'],
      ["style", "sticks", `The manifest: "style" takes ${LOOKS}, not "sticks".`],
      ["figures", "ts1", 'The manifest: "figures" takes a list of figures, not "ts1".'],
      ["figures.0.name", "..", 'figure "..": "name" takes a file name, without a folder, not "..".'],
      ["figures.0.xyz", ["w.xyz"], 'figure "ts1": "xyz" takes the path of an XYZ file, not ["w.xyz"].'],
      ["figures.0.frame", 0, `figure "ts1": "frame" takes ${COUNT}, not 0.`],
      ["figures.0.distances", [[1, 2, 3]], `figure "ts1": pair 1 of "distances" takes two atoms' numbers, not [1,2,3].`],
      ["figures.0.noStick", [1, 2], `figure "ts1": pair 1 of "noStick" takes two atoms' numbers, not 1.\nfigure "ts1": pair 2 of "noStick" takes two atoms' numbers, not 2.`],
      ["figures.0.numbers", 3, `figure "ts1": "numbers" takes true for every atom, or a list of atoms' numbers, not 3.`],
      ["figures.0.numbers", [1, "H2"], `figure "ts1": number 2 of "numbers" takes ${COUNT}, not "H2".`],
      ["figures.0.style", "meno", `figure "ts1": "style" takes ${LOOKS}, not "meno".`],
      ["figures.0.hydrogens", "no", 'figure "ts1": "hydrogens" takes true or false, not "no".'],
      ["figures.0.view", [1], `figure "ts1": "view" takes a list of two or three atoms' numbers, not [1].`],
      ["figures.0.notes", "no", 'figure "ts1": "notes" takes true or false, not "no".'],
      ["figures.0.dpi", 72, 'figure "ts1": "dpi" takes 300, 600 or 1200, not 72.'],
    ],
  },
  "build-document": {
    schema: documentV1 as unknown as Schema,
    full: documentFull,
    check: async (m) => documentChecked(m),
    wrong: [
      ["$schema", 7, 'The manifest: "$schema" takes text, not 7.'],
      ["version", 0, 'The manifest: "version" takes 1, not 0.'],
      ["title", " ", 'The manifest: "title" takes the words over everything, not " ".'],
      ["out", "report.txt", 'The manifest: "out" takes the path of a .meno file, not "report.txt".'],
      ["style", "RSC", `The manifest: "style" takes ${STYLES}, not "RSC".`],
      ["width", 0, 'The manifest: "width" takes a number of bond lengths over 0, not 0.'],
      ["entries", [], 'The manifest: "entries" takes a list of at least one entry, not [].'],
      ["entries.0.text", "intro.txt", 'Entry 1 (intro.txt): "text" takes the path of a Markdown file (.md), not "intro.txt".'],
      ["entries.0.name", 1, 'Entry 1 (intro.md): "name" takes text, not 1.'],
      ["entries.1.structure", "a.pdb", 'Entry 2 (a.pdb): "structure" takes the path of a .mol, .sdf or .rxn file, not "a.pdb".'],
      ["entries.1.id", 1, 'Entry 2 (two.sdf): "id" takes text, not 1.'],
      ["entries.1.record", 0, `Entry 2 (two.sdf): "record" takes ${COUNT}, not 0.`],
      ["entries.1.keepLayout", 1, 'Entry 2 (two.sdf): "keepLayout" takes true or false, not 1.'],
      ["entries.2.break", false, 'Entry 3: "break" takes true, not false.'],
      ["entries.3.molecule3d", "w.pdb", 'Entry 4 (w.pdb): "molecule3d" takes the path of an .xyz file, not "w.pdb".'],
      ["entries.3.name", true, 'Entry 4 (w.xyz): "name" takes text, not true.'],
      ["entries.3.conformers", "yes", 'Entry 4 (w.xyz): "conformers" takes true or false, not "yes".'],
    ],
  },
};

type Json = Record<string, unknown>;
const parts = (path: string) => path.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p));
/** The manifest with the field at `path` set to `value`; undefined takes it away. */
function changed(manifest: object, path: Path, value: unknown): Json {
  const copy = structuredClone(manifest) as Json;
  let at: Json = copy;
  for (const p of path.slice(0, -1)) at = at[p] as Json;
  const last = path[path.length - 1];
  if (value === undefined) delete at[last];
  else at[last] = value;
  return copy;
}
/** A place in a manifest without which figure, item or entry it is of. */
const general = (path: Path) => path.map((p) => (typeof p === "number" ? "*" : p)).join(".");
/** Every field a schema has, by its path. */
function fieldsOf(schema: Schema): string[] {
  const out = new Set<string>();
  const walk = (given: Schema, path: Path) => {
    const s = given.$ref ? schema.definitions![given.$ref.replace("#/definitions/", "")] : given;
    s.anyOf?.forEach((f) => walk(f, path));
    if (s.items) walk(s.items, [...path, 0]);
    for (const [key, f] of Object.entries(s.properties ?? {})) {
      out.add(general([...path, key]));
      walk(f, [...path, key]);
    }
  };
  walk(schema, []);
  return [...out].sort();
}
/** Every field a manifest gives, by its path; and every object in it. */
function given(manifest: unknown): { fields: Path[]; objects: Path[] } {
  const fields: Path[] = [];
  const objects: Path[] = [];
  const walk = (v: unknown, path: Path) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i]));
    else if (typeof v === "object" && v !== null) {
      objects.push(path);
      for (const [key, x] of Object.entries(v)) {
        fields.push([...path, key]);
        walk(x, [...path, key]);
      }
    }
  };
  walk(manifest, []);
  return { fields, objects };
}
const refusal = async (check: (m: unknown) => unknown, manifest: unknown): Promise<string> => {
  try {
    await check(manifest);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("it was taken");
};

describe.each(Object.entries(SCRIPTS))("the manifest of %s", (script, { schema, full, check, wrong }) => {
  it("has here every field there is: once right, once wrong", () => {
    const fields = fieldsOf(schema);
    expect([...new Set(given(full).fields.map(general))].sort()).toEqual(fields);
    expect([...new Set(wrong.map(([path]) => general(parts(path))))].sort()).toEqual(fields);
  });

  it("is taken with every field right", async () => {
    expect(faultsOf(schema, full)).toEqual([]);
    await check(full);
  });

  it.each(wrong)("%s wrong is refused by name, saying what it takes", async (path, value, said) => {
    expect(await refusal(check, changed(full, parts(path), value))).toBe(said);
  });

  it("a field it does not know is refused by name wherever it stands, saying the fields there are", async () => {
    for (const path of given(full).objects) {
      const m = await refusal(check, changed(full, [...path, "colour"], "red"));
      expect(m).toMatch(/: "colour" is not a field( of .+| here); the fields are \w+(, \w+)*\.$/);
    }
  });

  it("a field it needs is missed by name", async () => {
    // (every needed field outside an end's own: an entry's or an end's is what tells which kind it is)
    const needed = script === "build-document" ? ["title", "entries"] : script === "still" ? ["out", "figures", "figures.0.name", "figures.0.xyz"] : ["figures", "figures.0.name", "figures.0.items", "figures.0.items.0.file", "figures.2.items.0.links.0.from", "figures.2.items.1.electrons.0.to"];
    for (const path of needed) {
      const last = JSON.stringify(parts(path).pop());
      for (const none of [undefined, null]) expect(await refusal(check, changed(full, parts(path), none))).toMatch(new RegExp(`: ${last}( of .+)? is missing; it takes .+\\.$`));
    }
  });

  it("null in a field it can do without is that field left out", () => {
    const needed = new Set(faultsOf(schema, changed(full, ["version"], undefined)).map((f) => general(f.path)));
    expect(needed.size).toBe(0);
    let tried = 0;
    for (const path of given(full).fields) {
      if (faultsOf(schema, changed(full, path, undefined)).length) continue;
      tried++;
      expect(faultsOf(schema, changed(full, path, null)), general(path)).toEqual([]);
    }
    expect(tried).toBeGreaterThan(5);
  });

  it("its version is read first: none is 1, a later one is said to be a newer Meno's", async () => {
    await check(changed(full, ["version"], undefined));
    await check(changed(full, ["version"], null));
    const later = { ...full, version: 2, figures: "written otherwise", entries: "written otherwise", colour: "red" };
    expect(await refusal(check, later)).toBe('The manifest: "version" takes 1, not 2. A newer Meno may read it.');
  });

  it("what is no manifest at all is refused in words", async () => {
    for (const none of [null, [], "figures", 3]) expect(await refusal(check, none)).toBe(`The manifest is to be ${schema.title}, not ${JSON.stringify(none)}.`);
  });

  it("every field stands in its README and in the manual's page, in each language", () => {
    const root = resolve(__dirname, "../..");
    const readme = { "draw-figures": "scripts/figure/draw/README.md", still: "scripts/figure/still/README.md", "build-document": "scripts/document/README.md" }[script]!;
    for (const page of [readme, "site/manual/pages/en/figures-from-files.md", "site/manual/pages/ja/figures-from-files.md"]) {
      const text = readFileSync(resolve(root, page), "utf8");
      // (within `code`, or in the README's own example)
      const example = /```json\n([^]*?)```/g;
      const code = [...text.matchAll(example), ...text.matchAll(/^ {4}(.*)$/gm), ...text.replace(example, "").matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).join("\n");
      const names = new Set(fieldsOf(schema).map((f) => f.split(".").pop()!));
      expect([...names].filter((n) => !new RegExp(`(^|[^\\w$])${n.replace("$", "\\$")}(?!\\w)`, "m").test(code)), page).toEqual([]);
    }
  });

  it("is written in the parts of JSON Schema the check reads, so that nothing is promised and not held", () => {
    const known = ["$schema", "title", "description", "$ref", "definitions", "type", "const", "enum", "pattern", "minLength", "minimum", "exclusiveMinimum", "properties", "required", "additionalProperties", "items", "minItems", "maxItems", "anyOf"];
    const walk = (s: Schema) => {
      expect(Object.keys(s).filter((k) => !known.includes(k))).toEqual([]);
      // (beside a $ref nothing else is read, in this form of JSON Schema)
      if (s.$ref) expect(Object.keys(s)).toEqual(["$ref"]);
      if (s.properties) expect(s.additionalProperties).toBe(false);
      for (const f of [...Object.values(s.properties ?? {}), ...Object.values(s.definitions ?? {}), ...(s.anyOf ?? []), ...(s.items ? [s.items] : [])]) walk(f);
    };
    walk(schema);
  });
});

describe("a manifest that says no version", () => {
  it("draws what version 1 draws, to the byte", async () => {
    const now = await drawFigures(drawFull, read);
    const before = await drawFigures(changed(drawFull, ["version"], undefined), read);
    expect(now).toHaveLength(3);
    expect(before.map((f) => f.svg)).toEqual(now.map((f) => f.svg));
    const words = async (m: unknown) => JSON.stringify((await buildDocument(m, read)).boxes);
    expect(await words(changed(documentFull, ["version"], undefined))).toBe(await words(documentFull));
  });

  it("to draw-figures: an unknown field is passed over, and said; one of an arrow tied to atoms refused as ever", async () => {
    const old = changed(drawFull, ["version"], undefined);
    const said: string[] = [];
    const drawn = await drawFigures(changed(old, ["figures", 0, "items", 0, "keeplayout"], true), read, (line) => said.push(line));
    expect(said).toEqual([`${ITEM}: "keeplayout" is not a field here; the fields are file, record, keepLayout, id, value, highlight, arrowAfter, links, electrons. It is passed over; a manifest with "version": 1 is refused for it.`]);
    expect(drawn[0].svg).toBe((await drawFigures(old, read))[0].svg);
    await expect(drawFigures(changed(old, ["figures", 2, "items", 0, "links", 0, "colour"], "red"), read)).rejects.toThrow(`${LINK}: "colour" is not a field of arrow 1 of "links"; the fields are from, to, heads, head, dash, side, color.`);
  });
});

describe("what a manifest's words stand for", () => {
  it("the styles are the app's list of styles, and the resolutions those Settings offers", () => {
    const styles = STYLE_PRESETS.map((p) => p.id);
    expect((drawV1 as Schema).definitions!.style.enum).toEqual(styles);
    expect((documentV1 as unknown as Schema).properties!.style.enum).toEqual(styles);
    expect((stillV1 as Schema).definitions!.figure.properties!.dpi.enum).toEqual([...PICTURE_DPIS]);
    expect((stillV1 as Schema).definitions!.style.enum).toEqual(LOOK_3D_PRESETS.map((p) => p.id));
    // (what the schemas say of a field left out)
    expect([styles[0], DEFAULT_APP_SETTINGS.pictures.dpi, DEFAULT_STYLE_3D_CHOICE.primary]).toEqual(["meno", 600, "balls"]);
  });
});

describe("several mistakes", () => {
  it("are said together, a line each; past ten, the rest counted", async () => {
    const m = { version: 1, figures: [{ name: "f", colour: 1, items: [{ file: "a.mol", columns: 2 }, { id: "2" }] }] };
    expect((await refusal((x) => drawFigures(x, read), m)).split("\n")).toEqual([
      'figure "f": "colour" is not a field here; the fields are name, style, columns, items.',
      'figure "f", item 1 (a.mol): "columns" is not a field here; the fields are file, record, keepLayout, id, value, highlight, arrowAfter, links, electrons.',
      'figure "f", item 2 ("2"): "file" is missing; it takes the path of a .mol, .sdf or .rxn file.',
    ]);
    const many = (await refusal((x) => stillChecked(x), { out: "p", figures: Array.from({ length: 14 }, () => 1) })).split("\n");
    expect(many).toHaveLength(11);
    expect(many[9]).toBe('figure 10 is to be an object with a "name" and an "xyz", not 1.');
    expect(many[10]).toBe("... and 4 more.");
  });
});

describe("a later version", () => {
  it("stands beside the first, each manifest held to its own", () => {
    const schemas: Record<number, Schema> = { 1: { type: "object", properties: { version: { const: 1 }, a: { type: "string" } }, additionalProperties: false }, 2: { type: "object", properties: { version: { const: 2 }, b: { type: "string" } }, additionalProperties: false } };
    const held = (m: unknown) => heldTo(schemas, m, { where: () => ({ said: "The manifest", length: 0 }), refused: (words) => new Error(words) });
    expect(held({ a: "x" })).toEqual({ a: "x" });
    expect(held({ version: 1, a: "x" })).toEqual({ version: 1, a: "x" });
    // (and a field of null is handed on as one not given, whatever reads it next)
    expect(Object.keys(held({ version: null, a: null }) as object)).toEqual([]);
    expect(held({ version: 2, b: "x" })).toEqual({ version: 2, b: "x" });
    expect(() => held({ version: 2, a: "x" })).toThrow('"a" is not a field here; the fields are version, b.');
    expect(() => held({ b: "x" })).toThrow('"b" is not a field here; the fields are version, a.');
    expect(() => held({ version: 3 })).toThrow('"version" takes 1 or 2, not 3. A newer Meno may read it.');
  });
});

describe("the manifest's file", () => {
  let dir = "";
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "meno-manifest-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it("that is not there, or is not JSON, is said in words; a mark at its beginning is no part of it", () => {
    const path = join(dir, "m.json");
    expect(() => manifestIn(path)).toThrow(`The manifest ${path} cannot be read (is it missing?).`);
    writeFileSync(path, '{ "out": "p", }');
    expect(() => manifestIn(path)).toThrow(`The manifest ${path} is not JSON: `);
    expect(() => readManifest(path)).toThrow(`The manifest ${path} is not JSON: `);
    writeFileSync(path, '\uFEFF{ "out": "p", "figures": [] }');
    expect(readManifest(path)).toEqual({ out: join(dir, "p"), figures: [] });
  });
});
