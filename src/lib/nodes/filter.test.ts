import { describe, expect, it } from "vitest";
import { conditionText, conditionsIn, conditionsText, filter, settled } from "./filter";
import { namesIn } from "./names";
import type { Property } from "../entry";
import { entry, quantity } from "./testEntries";

const rel = (kcal: number) => quantity(kcal, "kcal/mol");
const set = [
  entry("a", { "relative energy": rel(0), imaginary: quantity(0, "none"), label: quantity(1, "none") }),
  entry("b", { "relative energy": rel(2.5), imaginary: quantity(1, "none") }),
  entry("c", { "relative energy": rel(4) }),
  entry("d", {}),
];
const ids = (es: { id: string }[]) => es.map((e) => e.id);

describe("Filter", () => {
  it("keeps those that meet every condition, the rest set aside saying why, the counts adding up", () => {
    const out = filter(set, { conditions: [{ property: "relative energy", compare: "≤", value: 3, unit: "kcal/mol" }], match: "all" });
    if (!out.ok) throw new Error(out.said);
    expect(ids(out.exits.kept)).toEqual(["a", "b"]);
    expect(out.exits.rest.map((e) => [e.id, e.status])).toEqual([
      ["c", { aside: "not relative energy ≤ 3 kcal/mol (4 kcal/mol)" }],
      ["d", { aside: "it has no relative energy" }],
    ]);
    expect(out.exits.kept.length + out.exits.rest.length).toBe(set.length);
    expect(out.said).toBe("2 of 4 entries kept · rest 2 (1: not relative energy ≤ 3 kcal/mol; 1: it has no relative energy)");
  });

  it("counts those set aside on its line by the condition they did not meet, each value said on its own entry", () => {
    const g = (nll: number, mw: number) => ({ nll: quantity(nll, "none"), mw: quantity(mw, "g/mol") });
    const many = [entry("a", g(30, 300)), entry("b", g(45, 300)), entry("c", g(56, 310)), entry("d", g(49, 552)), entry("e", g(62, 628)), entry("f", g(20, 725)), entry("g", g(44, 320))];
    const out = filter(many, {
      conditions: [
        { property: "nll", compare: "<", value: 40 },
        { property: "mw", compare: "≤", value: 500, unit: "g/mol" },
      ],
      match: "all",
    });
    if (!out.ok) throw new Error(out.said);
    // (one group for each set of conditions not met - most first - not one for each value)
    expect(out.said).toBe("1 of 7 entries kept · rest 6 (3: not nll < 40; 2: not nll < 40; not mw ≤ 500 g/mol; 1: not mw ≤ 500 g/mol)");
    expect(out.exits.rest.map((e) => [e.id, e.status])).toEqual([
      ["b", { aside: "not nll < 40 (45)" }],
      ["c", { aside: "not nll < 40 (56)" }],
      ["d", { aside: "not nll < 40 (49); not mw ≤ 500 g/mol (552 g/mol)" }],
      ["e", { aside: "not nll < 40 (62); not mw ≤ 500 g/mol (628 g/mol)" }],
      ["f", { aside: "not mw ≤ 500 g/mol (725 g/mol)" }],
      ["g", { aside: "not nll < 40 (44)" }],
    ]);
  });

  it("counts those set aside by a property against another of their own by the condition, the two values on each entry", () => {
    const ab = (a: number, b: number) => ({ a: quantity(a, "none"), b: quantity(b, "none") });
    const pairs = [entry("p", ab(1, 2)), entry("q", ab(3, 2)), entry("r", ab(5, 4)), entry("s", ab(9, 1))];
    const out = filter(pairs, { conditions: [{ property: "a", compare: "<", its: "b" }], match: "all" });
    if (!out.ok) throw new Error(out.said);
    expect(out.said).toBe("1 of 4 entries kept · rest 3 (3: not a < its b)");
    expect(out.exits.rest.map((e) => [e.id, e.status])).toEqual([
      ["q", { aside: "not a < its b (3 and 2)" }],
      ["r", { aside: "not a < its b (5 and 4)" }],
      ["s", { aside: "not a < its b (9 and 1)" }],
    ]);
  });

  it("counts those set aside by a text as it is, its value with it: a text is a kind, not an entry's own number", () => {
    const text = (v: string): Property => ({ ...quantity(0, "none"), value: v });
    const kinds = [entry("a", { route: text("found") }), entry("b", { route: text("lost") }), entry("c", { route: text("lost") }), entry("d", { route: text("open") })];
    const out = filter(kinds, { conditions: [{ property: "route", compare: "=", value: "found" }], match: "all" });
    if (!out.ok) throw new Error(out.said);
    expect(out.said).toBe("1 of 4 entries kept · rest 3 (2: not route = found (lost); 1: not route = found (open))");
  });

  it("compares in the condition's unit: 1 kcal/mol is 4.184 kJ/mol exactly (the thermochemical calorie)", () => {
    // (1 cal = 4.184 J exactly: the thermochemical calorie, as NIST SP 811, B.8, has it)
    const one = [entry("x", { e: rel(1) })];
    const at = (compare: "<" | "≤" | "=", kJ: number) => {
      const out = filter(one, { conditions: [{ property: "e", compare, value: kJ, unit: "kJ/mol" }], match: "all" });
      return out.ok ? out.exits.kept.length : -1;
    };
    expect(at("=", 4.184)).toBe(1);
    expect(at("≤", 4.184)).toBe(1);
    expect(at("<", 4.184)).toBe(0);
    expect(at("<", 4.185)).toBe(1);
  });

  it("never compares across dimensions, or a count with an energy: it says so instead", () => {
    const out = filter([entry("x", { e: quantity(300, "K") }), entry("y", { e: quantity(2, "none") })], { conditions: [{ property: "e", compare: "<", value: 3, unit: "kcal/mol" }], match: "all" });
    if (!out.ok) throw new Error(out.said);
    expect(out.exits.rest.map((e) => e.status)).toEqual([{ aside: "its e is in K, which does not convert to kcal/mol" }, { aside: "its e has no unit, where one in kcal/mol is asked for" }]);
  });

  it("keeps those that meet any condition, where asked; one with no value for one of them can still meet another", () => {
    const out = filter(set, {
      conditions: [
        { property: "imaginary", compare: "=", value: 1, unit: "none" },
        { property: "label", compare: "=", value: 1, unit: "none" },
      ],
      match: "any",
    });
    if (!out.ok) throw new Error(out.said);
    expect(ids(out.exits.kept)).toEqual(["a", "b"]);
    expect(out.exits.rest.find((e) => e.id === "c")!.status).toEqual({ aside: "it has no imaginary; it has no label" });
  });

  it("compares a text or true/false by = and ≠ alone, and refuses a condition it cannot ask", () => {
    const named = [entry("x", { name: quantity(0, "none") }), entry("y", {})];
    named[0].properties.name = { value: "start", unit: "none", status: "computed" };
    const out = filter(named, { conditions: [{ property: "name", compare: "=", value: "start" }], match: "all" });
    expect(out.ok && ids(out.exits.kept)).toEqual(["x"]);
    expect(filter(named, { conditions: [{ property: "name", compare: "<", value: "s" }], match: "all" })).toEqual({ ok: false, said: "name < s: a text or true/false is compared by = or ≠ alone" });
    expect(filter(named, { conditions: [], match: "all" })).toEqual({ ok: false, said: "No conditions yet" });
  });

  it("does not read a property that failed as a value", () => {
    const x = entry("x", {});
    x.properties.e = { value: 0, unit: "kcal/mol", status: { failed: "SCF not converged" } };
    const out = filter([x], { conditions: [{ property: "e", compare: "≤", value: 3, unit: "kcal/mol" }], match: "all" });
    expect(out.ok && out.exits.rest[0].status).toEqual({ aside: "its e failed: SCF not converged" });
  });
});

describe("conditions as typed", () => {
  it("reads a property, a comparison and a value - a number with its unit, true or false, or a text - one to a line or after a semicolon", () => {
    expect(conditionsIn("nll < 30; energy <= -76.4 Eh\nrelative energy ≤ 3 kcal/mol\nshift >= 2.5 cm⁻¹ ; aromatic = true; name != \"water\"")).toEqual({
      conditions: [
        { property: "nll", compare: "<", value: 30, unit: "none" },
        { property: "energy", compare: "≤", value: -76.4, unit: "Eh" },
        { property: "relative energy", compare: "≤", value: 3, unit: "kcal/mol" },
        { property: "shift", compare: "≥", value: 2.5, unit: "cm-1" },
        { property: "aromatic", compare: "=", value: true },
        { property: "name", compare: "≠", value: "water" },
      ],
    });
    // (a minus sign as typeset, and nothing between the lines)
    expect(conditionsIn("  ;\n e ≥ −1.5e-2 eV ;")).toEqual({ conditions: [{ property: "e", compare: "≥", value: -0.015, unit: "eV" }] });
  });

  it("says why of the first that does not read", () => {
    expect(conditionsIn("nll 30")).toEqual({ why: '"nll 30" compares nothing: it takes a property, then < ≤ > ≥ = or ≠, then a value' });
    expect(conditionsIn("< 30")).toEqual({ why: '"< 30" names no property' });
    expect(conditionsIn("mw < 500 furlongs")).toEqual({ why: '"mw < 500 furlongs": furlongs is no unit Meno knows' });
    // (one Meno knows, by its name or as it is written: g/mol, Å2 or Å²)
    expect(conditionsIn("mw < 500 g/mol; tpsa < 90 Å²")).toEqual({ conditions: [{ property: "mw", compare: "<", value: 500, unit: "g/mol" }, { property: "tpsa", compare: "<", value: 90, unit: "Å2" }] });
    expect(conditionsIn("nll <")).toEqual({ why: '"nll <" has nothing to compare with' });
  });

  it("filters as read: what comes in kept by the conditions typed", () => {
    const typed = conditionsIn("relative energy <= 3 kcal/mol; imaginary = 0");
    if ("why" in typed) throw new Error(typed.why);
    const out = filter(set, { conditions: typed.conditions, match: "all" });
    expect(out.ok && ids(out.exits.kept)).toEqual(["a"]);
  });

  it("reads a semicolon or a line inside double quotes as the text's, and refuses a quote not closed", () => {
    expect(conditionsIn('name = "a;b"; nll < 3')).toEqual({
      conditions: [
        { property: "name", compare: "=", value: "a;b" },
        { property: "nll", compare: "<", value: 3, unit: "none" },
      ],
    });
    expect(conditionsIn('name = "a; nll < 3')).toEqual({ why: "A quote is opened and not closed" });
  });

  it("reads a comparison whole: =<, =>, <==, ≥≥ or ! are none, and are refused, never read as = and a text", () => {
    for (const op of ["=<", "=>", "<==", "≥≥", "!"]) expect(conditionsIn(`x ${op} 3`)).toEqual({ why: `"x ${op} 3": ${op} is no comparison - it takes < ≤ > ≥ = or ≠ (or <= >= !=)` });
    expect(conditionsIn("x == 3")).toEqual({ conditions: [{ property: "x", compare: "=", value: 3, unit: "none" }] });
  });
});

describe("Filter, on what cannot be compared", () => {
  it("sets aside a number that is not finite - NaN, an infinity - saying so, whatever the comparison", () => {
    const odd = [entry("n", { x: quantity(NaN, "none") }), entry("i", { x: quantity(Infinity, "none") }), entry("f", { x: quantity(2, "none") })];
    for (const compare of ["≠", "≥", "<"] as const) {
      const out = filter(odd, { conditions: [{ property: "x", compare, value: compare === "<" ? 5 : 1, unit: "none" }], match: "all" });
      if (!out.ok) throw new Error(out.said);
      expect([ids(out.exits.kept), out.exits.rest.map((e) => e.status)]).toEqual([["f"], [{ aside: "its x is not a finite number" }, { aside: "its x is not a finite number" }]]);
    }
  });

  it("says, where any is met, of those kept how many had a condition it could not ask - no value, another unit or kind - never passing over it", () => {
    const two = [entry("a", { nll: quantity(10, "none"), gap: quantity(2, "eV") }), entry("b", { nll: quantity(15, "none") }), entry("c", { nll: quantity(50, "none") })];
    const out = filter(two, { conditions: [{ property: "nll", compare: "<", value: 20, unit: "none" }, { property: "gap", compare: ">", value: 1, unit: "K" }], match: "any" });
    if (!out.ok) throw new Error(out.said);
    expect(ids(out.exits.kept)).toEqual(["a", "b"]);
    expect(out.said).toBe(
      "2 of 3 entries kept · 2 of them with a condition not asked (1: its gap is in eV, which does not convert to K; 1: it has no gap) · rest 1 (1: not nll < 20; it has no gap)",
    );
    // (all met, nothing more to say)
    const met = filter(two.slice(0, 2), { conditions: [{ property: "nll", compare: "<", value: 20, unit: "none" }], match: "any" });
    expect(met.ok && met.said).toBe("2 of 2 entries kept");
  });
});

describe("Filter, a property against another of the same entry", () => {
  const word = (value: string): Property => ({ value, unit: "none", status: "computed" });
  // (saddle points, each made for a product, and where its path came down: F28 keeps one whose last end is the product it was made for)
  const saddles = [
    entry("s1", { "last end": word("b"), product: word("b") }),
    entry("s2", { "last end": word("c"), product: word("b") }),
    entry("s3", { product: word("b") }),
    entry("s4", { "last end": word("b") }),
  ];

  it("reads \"its\" and a property as that property of the same entry; a quoted \"its …\" or a bare word stays a text", () => {
    expect(conditionsIn("last end = its product")).toEqual({ conditions: [{ property: "last end", compare: "=", its: "product" }] });
    expect(conditionsIn('last end = "its product"')).toEqual({ conditions: [{ property: "last end", compare: "=", value: "its product" }] });
    expect(conditionsIn("state = finished")).toEqual({ conditions: [{ property: "state", compare: "=", value: "finished" }] });
    expect(conditionText({ property: "last end", compare: "≠", its: "product" })).toBe("last end ≠ its product");
  });

  it("keeps the saddle whose last end is the product it was made for - not one that came down elsewhere, nor one with either missing, each saying which", () => {
    const out = filter(saddles, { conditions: [{ property: "last end", compare: "=", its: "product" }], match: "all" });
    if (!out.ok) throw new Error(out.said);
    expect(ids(out.exits.kept)).toEqual(["s1"]);
    expect(out.exits.rest.map((e) => [e.id, e.status])).toEqual([
      ["s2", { aside: "not last end = its product (c and b)" }],
      ["s3", { aside: "it has no last end" }],
      ["s4", { aside: "it has no product" }],
    ]);
    const other = filter(saddles, { conditions: [{ property: "last end", compare: "≠", its: "product" }], match: "all" });
    expect(other.ok && ids(other.exits.kept)).toEqual(["s2"]);
  });

  it("compares numbers in the first one's unit, the other converted - equal within a part in 10¹² - and never across dimensions", () => {
    const es = [
      entry("eq", { a: quantity(1, "kcal/mol"), b: quantity(4.184, "kJ/mol") }),
      entry("lt", { a: quantity(1, "kcal/mol"), b: quantity(4.2, "kJ/mol") }),
      entry("dim", { a: quantity(1, "kcal/mol"), b: quantity(1, "Å") }),
    ];
    const at = (compare: "=" | "<") => filter(es, { conditions: [{ property: "a", compare, its: "b" }], match: "all" });
    const eq = at("=");
    if (!eq.ok) throw new Error(eq.said);
    expect(ids(eq.exits.kept)).toEqual(["eq"]);
    expect(eq.exits.rest.map((e) => e.status)).toEqual([{ aside: "not a = its b (1 kcal/mol and 4.2 kJ/mol)" }, { aside: "its b is in Å, which does not convert to kcal/mol" }]);
    const lt = at("<");
    expect(lt.ok && ids(lt.exits.kept)).toEqual(["lt"]);
  });

  it("compares a text with a text only, and by = and ≠ alone", () => {
    const es = [entry("x", { a: word("b"), n: quantity(2, "none") })];
    const kind = filter(es, { conditions: [{ property: "a", compare: "=", its: "n" }], match: "all" });
    expect(kind.ok && kind.exits.rest[0].status).toEqual({ aside: "its a is a text and its n a number" });
    const order = filter(es, { conditions: [{ property: "a", compare: "<", its: "a" }], match: "all" });
    expect(order.ok && order.exits.rest[0].status).toEqual({ aside: "a < its a: a text or true/false is compared by = or ≠ alone" });
  });
});

describe("a condition's words, typed again", () => {
  /** What typed text reads as, or a test that fails saying why it does not. */
  const read = (text: string) => {
    const r = conditionsIn(text);
    if ("why" in r) throw new Error(`${text}: ${r.why}`);
    return r.conditions;
  };

  it("puts a text in quotes where it would read as something else without them, and leaves any other bare", () => {
    // (a semicolon ends a condition; "its " names a property; 3 is a number, 3-pentanone no unit; true is no text; nothing is nothing to compare with)
    for (const value of ["a;b", "its own", "3", "3-pentanone", "-1", "true", "false", "", " a", "a ", "one\ntwo", '"a"']) {
      expect(conditionText({ property: "name", compare: "=", value }), JSON.stringify(value)).toBe(`name = "${value}"`);
    }
    for (const value of ["finished", "not converged", "its", "itself", "trueness", "N,N-dimethylformamide", 'the "a" form', "a < b", "R1"]) {
      expect(conditionText({ property: "name", compare: "≠", value }), JSON.stringify(value)).toBe(`name ≠ ${value}`);
    }
  });

  it("is the condition it was, for 200 of them: typed, read, written and read again", () => {
    const texts = ["finished", "a;b", "its own", "its", "3", "3-pentanone", "1e5", "-2 kcal/mol", "true", "false", "", " ", " a ", "one\ntwo", '"a"', 'the "a" form', "a = b", "=", "≤ 3", ";", ";;", "its a;b", "α-pinene"];
    const typed: string[] = [];
    // (each text by = and by ≠, of two properties: 92)
    for (const property of ["name", "last end"]) for (const op of ["=", "!="]) for (const t of texts) typed.push(`${property} ${op} "${t}"`);
    // (numbers, each by the six comparisons, with a unit and without: 84)
    for (const op of ["<", "<=", ">", ">=", "=", "!="])
      for (const v of ["0", "-1e-3", "−1.5", ".5", "1e21", "1e-9", "298.15"]) typed.push(`x ${op} ${v}`, `energy ${op} ${v} kcal/mol`);
    // (true and false, another property of the entry, texts typed bare, quotes in the property's own name: 24)
    for (const op of ["=", "!="])
      typed.push(`aromatic ${op} true`, `aromatic ${op} false`, `last end ${op} its product`, `last end ${op} its   made_from.nll`, `state ${op} finished`, `state ${op} not converged`, `state ${op} its`, `a "b;c" d ${op} e`, `a "b;c" d ${op} "e;f"`, `a"b ${op} c"d`, `x ${op} its "a;b"`, `x ${op} "a" or "b"`);
    expect(typed.length).toBe(200);
    for (const text of typed) {
      const once = read(text);
      expect(once.length, text).toBe(1);
      expect(read(conditionText(once[0])), text).toEqual(once);
    }
    // (and all of them in one text, a condition to a line)
    const all = typed.flatMap(read);
    expect(read(all.map(conditionText).join("\n"))).toEqual(all);
    expect(read(all.map(conditionText).join("; "))).toEqual(all);
  });

  it("writes bare a text no typing gives: an odd number of double quotes in it, or a semicolon inside its own", () => {
    for (const value of ['a 3" pipe', '"a;b"']) {
      expect(conditionText({ property: "name", compare: "=", value })).toBe(`name = ${value}`);
      // (nor would quotes round it read as it)
      const quoted = conditionsIn(`name = "${value}"`);
      expect("why" in quoted).toBe(true);
    }
  });

  it("reads the sentence a card writes of several, joined by \"and\" or \"or\" - and a comma, a semicolon or a line between them", () => {
    const two = read("logp <= 2; tpsa < 50 \u00c52");
    expect(conditionsText(two, "all")).toBe("logp \u2264 2 and tpsa < 50 \u00c5\u00b2");
    for (const typed of [conditionsText(two, "all"), "logp <= 2, tpsa < 50 A^2", "logp <= 2,tpsa < 50 A2", "logp <= 2 AND tpsa < 50 Ang^2", "logp <= 2, and tpsa < 50 angstrom^2", "logp <= 2\ntpsa < 50 \u212b\u00b2"]) expect(read(typed), typed).toEqual(two);
    expect(conditionsIn(conditionsText(two, "any"), "any")).toEqual({ conditions: two });
    // (texts among them, holding what would join two, and a name with "and" in it after a number)
    const texts = read('name = salt and pepper; state = "a, b < 3"; last end = its product; x < 2; donors and acceptors > 3; made = "3 and x"; aromatic = true');
    expect(texts).toHaveLength(7);
    expect(conditionsText(texts, "all")).toBe('name = salt and pepper and state = "a, b < 3" and last end = its product and x < 2 and donors and acceptors > 3 and made = "3 and x" and aromatic = true');
    expect(read(conditionsText(texts, "all"))).toEqual(texts);
    // (after a text, where a name would be cut in two: by semicolons, which read as themselves)
    const cut = read("name = salt; donors and acceptors > 3");
    expect(conditionsText(cut, "all")).toBe("name = salt; donors and acceptors > 3");
    expect(read(conditionsText(cut, "all"))).toEqual(cut);
    // (a comma between two digits is a number's, as some write them: no unit, never cut into two)
    expect(conditionsIn("logp < 0,5 and tpsa < 50")).toEqual({ why: '"logp < 0,5": ,5 is no unit Meno knows' });
  });

  it("never takes \"or\" for all, nor \"and\" for any: says where that is chosen", () => {
    expect(conditionsIn("a < 1 or b < 2", "all")).toEqual({ why: '"or" joins conditions of which any is to be met: choose Any is met under Kept where' });
    expect(conditionsIn("a < 1 and b < 2", "any")).toEqual({ why: '"and" joins conditions that are all to be met: choose All are met under Kept where' });
    expect(conditionsIn("a < 1, b < 2", "any")).toEqual({ conditions: read("a < 1; b < 2") });
    expect(conditionsIn("name = one or two", "all")).toEqual({ conditions: [{ property: "name", compare: "=", value: "one or two" }] });
  });

  it("reads a name whatever its capitals, or as a chemist writes it, and a number without a unit in the property's own - each said so", () => {
    const es = [entry("a", { logp: quantity(1.2, "none"), tpsa: quantity(20.23, "\u00c52"), hbd: quantity(1, "none") }), entry("b", { logp: quantity(3, "none"), tpsa: quantity(61.82, "\u00c52"), hbd: quantity(0, "none") })];
    const as = settled(read("logP <= 2; TPSA < 50; H-bond donors >= 1"), namesIn(es));
    if ("why" in as) throw new Error(as.why);
    expect(as.conditions.map((c) => [c.property, conditionText(c)])).toEqual([["logp", "logP \u2264 2"], ["tpsa", "TPSA < 50 \u00c5\u00b2"], ["hbd", "H-bond donors \u2265 1"]]);
    const out = filter(es, { conditions: read("logP <= 2; tpsa < 50"), match: "all" });
    if (!out.ok) throw new Error(out.said);
    expect(out.exits.kept.map((e) => e.id)).toEqual(["a"]);
    expect(out.exits.rest[0].status).toEqual({ aside: "not logP \u2264 2 (3); not tpsa < 50 \u00c5\u00b2 (61.82 \u00c5\u00b2)" });
    // (two that differ by their capitals alone: neither is guessed; one written as it is, is that one)
    const both = namesIn([entry("a", { x: quantity(1, "none"), X: quantity(2, "none"), Yy: quantity(1, "Eh") }), entry("b", { Yy: quantity(1, "kcal/mol") })]);
    expect(settled(read("X < 3"), both)).toEqual({ conditions: read("X < 3") });
    expect(settled(read("yy < 3 Eh; Yy = its YY"), both)).toEqual({ conditions: [{ ...read("Yy < 3 Eh")[0], as: "yy" }, { property: "Yy", compare: "=", its: "Yy", itsAs: "YY" }] });
    const xs = namesIn([entry("a", { xX: quantity(1, "none"), Xx: quantity(2, "none") })]);
    expect(settled(read("xx < 3"), xs)).toEqual({ why: '"xx" may be xX or Xx: write it as one of them is' });
    // (in two units: which one the number is in is not guessed)
    expect(settled(read("Yy < 3"), both)).toEqual({ why: "Yy < 3: Yy comes in Eh and in kcal/mol. Say which unit 3 is in" });
  });

  it("refuses a name none of the entries has, with those there are - but for one that says something where none has it", () => {
    const es = [entry("a", { logp: quantity(1, "none"), hbd: quantity(1, "none") }), entry("b", { mw: quantity(46, "g/mol") })];
    expect(filter(es, { conditions: read("logD < 2"), match: "all" })).toEqual({ ok: false, said: 'No entry has "logD". They have logP, H-bond donors, MW' });
    expect(filter(es, { conditions: read("logp = its logD"), match: "all" })).toMatchObject({ ok: false });
    // (the step's own example with no Descriptors before it: which step gives what it lacks)
    const ranked = [entry("c", { energy: quantity(0, "kcal/mol") })];
    expect(filter(ranked, { conditions: read("MW < 500 and logP < 5"), match: "all" })).toEqual({ ok: false, said: 'No entry has "MW": the Descriptors step gives it. They have energy' });
    expect(settled(read("H-bond donors < 5"), namesIn(ranked))).toEqual({ why: 'No entry has "H-bond donors": the Descriptors step gives it. They have energy' });
    expect(filter(es, { conditions: read("imaginary.second < 50 cm-1"), match: "all", sometimes: ["imaginary.second"] })).toMatchObject({ ok: true, said: "0 of 2 entries kept \u00b7 rest 2 (2: it has no imaginary.second)" });
    const many = entry("c", Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`p${i}`, quantity(i, "none")])));
    expect(settled(read("q < 1"), namesIn([many]))).toEqual({ why: `No entry has "q". They have ${Array.from({ length: 12 }, (_, i) => `p${i}`).join(", ")} and 3 more` });
  });

  it("says of an entry set aside the condition as it can be typed", () => {
    const out = filter([entry("s1", { name: { value: "a", unit: "none", status: "computed" } })], { conditions: read('name = "a;b"'), match: "all" });
    if (!out.ok) throw new Error(out.said);
    expect(out.exits.rest[0].status).toEqual({ aside: 'not name = "a;b" (a)' });
  });
});
