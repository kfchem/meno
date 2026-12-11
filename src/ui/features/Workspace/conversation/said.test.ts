import { describe, expect, it } from "vitest";
import { answerLine, callJson, callSaid, exchangeRows, foundRows, heardParagraphs } from "./said";
import { NO_ROOM } from "./change";

describe("what a tool call did, as the exchange says it", () => {
  it("says what it is on the page - never a tool's name, its arguments or an id", () => {
    expect(callSaid({ tool: "list" })).toBe("Listed what lies in the frame");
    expect(callSaid({ tool: "read", args: { id: "structure:27" } })).toBe("Read a structure in the frame");
    expect(callSaid({ tool: "search", args: { smiles: "c1ccccc1", how: "holds" } })).toBe("Looked for structures holding c1ccccc1");
    expect(callSaid({ tool: "put_structure", args: { smiles: "CCOC(C)=O" } })).toBe("Put down CCOC(C)=O");
    expect(callSaid({ tool: "put_arrow" })).toBe("Put down an arrow");
    expect(callSaid({ tool: "run" })).toBe("Asked for something Meno does not do");
    expect(callSaid({ tool: "change", args: { id: "bond:8", drawn: "hashed wedge", narrow: "atom:1" } })).toBe("Drew a bond as a hashed wedge");
    expect(callSaid({ tool: "change", args: { id: "bond:8", drawn: "plain" } })).toBe("Drew a bond as a plain line");
    expect(callSaid({ tool: "change", args: { id: "atom:3", label: "NH2" } })).toBe("Labelled an atom NH2");
    expect(callSaid({ tool: "change", args: { id: "bond:8", drawn: "toString" } })).toBe("Changed a drawing where it is");
    expect(callSaid({ tool: "change", args: { id: "bond:8", order: "double" } })).toBe("Made a bond double");
    expect(callSaid({ tool: "change", args: { id: "bond:8", order: 3 } })).toBe("Made a bond triple");
    expect(callSaid({ tool: "change", args: { id: "bond:8", order: 1.5 } })).toBe("Changed a drawing where it is");
    for (const t of ["list", "read", "search", "put_structure", "put_arrow", "put_plus", "put_text", "add_step", "wire", "set_options", "change"]) expect(callSaid({ tool: t, args: { id: "step:3" } })).not.toMatch(/_|:\d/);
  });
});

describe("the exchange's rows", () => {
  it("pairs each call with its own answer, in their order - the model's words before them", () => {
    const rows = exchangeRows([
      { by: "person", text: "Draw it", at: 1 },
      { by: "model", text: "", calls: [{ tool: "put_arrow" }, { tool: "put_structure", args: { smiles: "CCO" } }], at: 2 },
      { by: "tool", tool: "put_arrow", ok: true, answer: { id: "arrow:1" }, at: 3 },
      { by: "tool", tool: "put_structure", ok: false, answer: "Meno does not read it", at: 4 },
      { by: "model", text: "There.", at: 5 },
    ]);
    expect(rows.map((r) => (r.kind === "call" ? `${callSaid(r.call)} · ${r.answer ? answerLine(r.answer) : "-"}` : r.said.by))).toEqual(["person", "Put down an arrow · Done", "Put down CCO · Meno does not read it", "model"]);
  });

  it("says why a piece was not put down where the frame has no room - as any refusal, its reason", () => {
    expect(answerLine({ by: "tool", tool: "put_structure", ok: false, answer: NO_ROOM, at: 1 })).toBe(NO_ROOM);
  });

});

describe("what a call found, unfolded", () => {
  const tool = (t: string, answer: unknown, ok = true) => ({ by: "tool" as const, tool: t, ok, answer, at: 1 });

  it("says it in Meno's words, a row each - what each thing is, what was read, what was found - never the call as JSON or an id", () => {
    expect(foundRows(tool("list", { things: [{ id: "structure:1", kind: "structure", line: "a structure drawn: CCO" }, { id: "plus:2", kind: "plus", line: 'a "+"' }], more: 3 }))).toEqual(["a structure drawn: CCO", 'a "+"', "and 3 more"]);
    // (a structure read: its name, its atoms' and bonds' names and the SMILES's order never shown - counted, or the model's alone)
    const structure = {
      ref: "structure:1",
      smiles: "CC(O)/C=C/C",
      smilesOrder: ["atom:2", "atom:1", "atom:3"],
      atoms: [{ ref: "atom:1" }, { ref: "atom:2" }, { ref: "atom:3" }],
      bonds: [{ ref: "bond:7" }, { ref: "bond:8" }],
      notInSmiles: ["atom:1"],
    };
    expect(foundRows(tool("read", structure))).toEqual(["SMILES CC(O)/C=C/C", "3 atoms", "2 bonds", "Not written in the SMILES: the stereo at one place"]);
    expect(foundRows(tool("read", { formula: "C2H6O", name: "ethanol", atoms: [{}], frames: 1, energies: { values: [-1, -2], unit: "hartree" } }))).toEqual(["Formula: C2H6O", "Name: ethanol", "one atom", "2 energies, in hartree"]);
    expect(foundRows(tool("read", { ref: "set:3", name: "Esters", rows: ["structure:1", "structure:9", "picture:2"] }))).toEqual(["Name: Esters", "In the frame: 2 structures, one picture"]);
    expect(foundRows(tool("read", { ref: "set:3", rows: [] }))).toEqual(["None in the frame"]);
    // (a PDF read: its compounds counted by number - a number drawn twice, once - and how much of it they are from)
    const sha = "b".repeat(64);
    const compounds = [{ number: "12", figure: `pdf:${sha}/1/0,0,9,9` }, { number: "12", figure: `pdf:${sha}/3/0,0,9,9` }, { number: "13", figure: `pdf:${sha}/3/0,0,9,9` }];
    expect(foundRows(tool("read", { ref: "pdf:1", name: "paper.pdf", pages: 4, compounds, compoundsFrom: "the figures read so far" }))).toEqual(["Name: paper.pdf", "2 compounds", "From the figures read so far"]);
    expect(foundRows(tool("search", { found: ["structure:1", "structure:4"], couldNotTell: ["structure:9"], notLookedAt: 2 }))).toEqual(["2 structures found", "Could not tell for one structure", "2 things not looked at"]);
    expect(foundRows(tool("search", { found: ["molecule:7"] }))).toEqual(["One molecule found"]);
    // (a step read: what a reader is told of it; a field no reader is told of, never shown by its name)
    expect(foundRows(tool("read", { kind: "Conformers", by: "meno", options: { count: 10, seed: 1 }, ran: "done", running: true, internalKey: "x", nested: { a: 1 } }))).toEqual(["Kind: Conformers", "By: meno", "Options: count 10, seed 1", "Ran: done", "Running"]);
    // (a piece put down: nothing more than its line)
    expect(foundRows(tool("put_arrow", { id: "arrow:1" }))).toEqual([]);
    // (refused: its why is its line, nothing below it)
    expect(foundRows(tool("put_structure", "There is no room", false))).toEqual([]);
    for (const rows of [foundRows(tool("list", { things: [{ id: "structure:1", line: "a structure drawn: CCO" }] })), foundRows(tool("read", { atoms: [], smiles: "C" })), foundRows(tool("read", structure)), foundRows(tool("read", { ref: "pdf:1", compounds }))]) {
      expect(rows.join(" ")).not.toMatch(/[{}[\]"]|structure:\d|atom:\d|bond:\d|pdf:/);
    }
  });

  it("copies the call and what came of it as JSON, on asking", () => {
    expect(JSON.parse(callJson({ tool: "read", args: { id: "structure:1" } }, tool("read", { smiles: "CCO" })))).toEqual({ call: { tool: "read", args: { id: "structure:1" } }, answer: { ok: true, answer: { smiles: "CCO" } } });
    expect(JSON.parse(callJson({ tool: "list" }))).toEqual({ call: { tool: "list" } });
  });
});

describe("a reply's words so far, by paragraph", () => {
  it("parts them after each blank line, the blank line kept with the paragraph it ends: together, the words as they came", () => {
    const text = "Methanol lies inside.\n\n- one\n- two\n\nThat is all";
    expect(heardParagraphs(text)).toEqual(["Methanol lies inside.\n\n", "- one\n- two\n\n", "That is all"]);
    expect(heardParagraphs(text).join("")).toBe(text);
    // (as more comes, the paragraphs before the last are as they were)
    expect(heardParagraphs(`${text} of it.`).slice(0, 2)).toEqual(heardParagraphs(text).slice(0, 2));
  });
});
