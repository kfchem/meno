import { describe, expect, it } from "vitest";
import { notLet } from "./turn";
import { answerLine, callJson, callLine, callSaid, exchangeRows, foundRows, heardParagraphs, NOT_DONE, refusalSaid, SAID } from "./said";
import { NO_ROOM } from "./change";

describe("what a tool call did, as the exchange says it", () => {
  it("says what it is on the page - never a tool's name, its arguments or an id", () => {
    expect(callSaid({ tool: "list" })).toBe("Listed what lies in the frame");
    expect(callSaid({ tool: "read", args: { id: "structure:27" } })).toBe("Read a structure in the frame");
    expect(callSaid({ tool: "search", args: { smiles: "c1ccccc1", how: "holds" } })).toBe("Looked for structures holding c1ccccc1");
    expect(callSaid({ tool: "search", args: { smarts: "[NH]C=O", how: "matches" } })).toBe("Looked for structures with the pattern [NH]C=O");
    expect(callSaid({ tool: "put", args: { what: "structure", smiles: "CCOC(C)=O" } })).toBe("Put down CCOC(C)=O");
    expect(callSaid({ tool: "put", args: { what: "arrow" } })).toBe("Put down an arrow");
    expect(callSaid({ tool: "put", args: { what: "plus" } })).toBe('Put down a "+"');
    expect(callSaid({ tool: "put", args: { what: "text", name: "Notes", text: "..." } })).toBe("Put down a text, Notes");
    expect(callSaid({ tool: "put", args: { what: "step", kind: "Energy window", by: "meno" } })).toBe("Added a step: Energy window");
    expect(callSaid({ tool: "put", args: { what: "wire", from: "set:3", to: "step:7" } })).toBe("Wired a set to a step");
    expect(callSaid({ tool: "put", args: { what: "toString" } })).toBe("Asked for something Meno does not do");
    expect(callSaid({ tool: "put" })).toBe("Asked for something Meno does not do");
    expect(callSaid({ tool: "run" })).toBe("Asked for something Meno does not do");
    expect(callSaid({ tool: "toString" })).toBe("Asked for something Meno does not do");
    // (a session outside Meno, of its own place here)
    expect(callSaid({ tool: "joined" })).toBe("Asked what it may do here");
    const set = (args: Record<string, unknown>) => callSaid({ tool: "change", args: { command: "set", ...args } });
    expect(set({ id: "bond:8", drawn: "hashed wedge", narrow: "atom:1" })).toBe("Drew a bond as a hashed wedge");
    expect(set({ id: "bond:8", drawn: "plain" })).toBe("Drew a bond as a plain line");
    expect(set({ id: "atom:3", label: "NH2" })).toBe("Labelled an atom NH2");
    expect(set({ id: "bond:8", drawn: "toString" })).toBe("Changed a thing where it is");
    expect(set({ id: "bond:8", order: "double" })).toBe("Made a bond double");
    expect(set({ id: "bond:8", order: 3 })).toBe("Changed a thing where it is");
    expect(set({ id: "atom:3", charge: 1 })).toBe("Gave an atom a charge of +1");
    expect(set({ id: "atom:3", charge: -2 })).toBe("Gave an atom a charge of -2");
    expect(set({ id: "atom:3", charge: 0 })).toBe("Took an atom's charge away");
    expect(set({ id: "atom:3", radical: true })).toBe("Gave an atom an unpaired electron");
    expect(set({ id: "atom:3", radical: false })).toBe("Took an atom's unpaired electron away");
    expect(set({ id: "step:3", options: { window: 7 } })).toBe("Set a step's options");
    // (a group or a ring grown: what grew, on an atom or a bond - a ring by its size, typed in either width)
    const grow = (args: Record<string, unknown>) => callSaid({ tool: "change", args: { command: "grow", ...args } });
    expect(grow({ id: "atom:3", group: "Ph" })).toBe("Joined Ph to an atom");
    expect(grow({ id: "atom:3", group: "6" })).toBe("Joined a ring of 6 to an atom");
    expect(grow({ id: "bond:8", group: "\uff16" })).toBe("Fused a ring of 6 on a bond");
    expect(grow({ id: "atom:3", group: "spiro 5" })).toBe("Drew a ring of 5 through an atom");
    expect(grow({ id: "atom:3" })).toBe("Grew a group");
    // (a mark's: its colour, its highlight, an arrow's form, words written anew)
    expect(set({ id: "atom:11", colour: "#1f5fbf" })).toBe("Coloured an atom");
    expect(set({ id: "structure:1", colour: "none" })).toBe("Took the structure's colour away");
    expect(set({ id: "caption:4", colour: "#c0392b" })).toBe("Coloured words");
    expect(set({ id: "bond:7", highlight: "#ffe082" })).toBe("Highlighted a bond");
    expect(set({ id: "atom:2", bold: true })).toBe("Set the atom's label bold");
    expect(set({ id: "structure:2", bold: false })).toBe("Set the structure's labels regular");
    expect(set({ id: "arrow:2", kind: "equilibrium" })).toBe("Made an arrow an equilibrium arrow");
    expect(set({ id: "arrow:2", kind: "no reaction" })).toBe("Made an arrow a no-reaction arrow");
    expect(set({ id: "arrow:2", kind: "dipole" })).toBe("Made an arrow a dipole arrow");
    expect(set({ id: "arrow:2", lengths: "forward longer" })).toBe("Changed the lengths of an equilibrium's lines");
    expect(set({ id: "arrow:2", kind: "toString" })).toBe("Changed a thing where it is");
    expect(set({ id: "arrow:2", line: "thick" })).toBe("Made an arrow's line thick");
    expect(set({ id: "relation:5", heads: "at the second end" })).toBe("Changed an arrow's heads");
    expect(set({ id: "relation:5", head: "fishhook" })).toBe("Gave an arrow a fishhook");
    expect(set({ id: "relation:5", dash: true })).toBe("Dashed an arrow's line");
    expect(set({ id: "caption:4", text: "LDA, THF" })).toBe("Wrote the words anew: LDA, THF");
    expect(callSaid({ tool: "put", args: { what: "arrow between atoms", from: "atom:3", to: "atom:7" } })).toBe("Drew an arrow between atoms");
    expect(callSaid({ tool: "put", args: { what: "electron arrow", from: "bond:5", to: "atom:3", head: "fishhook" } })).toBe("Drew an electron arrow, a fishhook");
    expect(callSaid({ tool: "put", args: { what: "orbital", orbital: "p", on: "atom:3" } })).toBe("Drew a p orbital");
    expect(callSaid({ tool: "put", args: { what: "orbital", orbital: "sp3", at: { x: 1, y: 2 } } })).toBe("Drew an sp3 orbital");
    expect(callSaid({ tool: "put", args: { what: "words", text: "attack", at: { x: 1, y: 2 } } })).toBe("Wrote words: attack");
    expect(callSaid({ tool: "change", args: { command: "number", id: "arrow:2" } })).toBe("Numbered the compounds");
    expect(callSaid({ tool: "change", args: { command: "rewrite", id: "structure:1", smiles: "[CH3:1][CH2:2][O:3]C(C)=O" } })).toBe("Rewrote a structure");
    expect(callSaid({ tool: "change", args: { command: "redraw" } })).toBe("Asked for something Meno does not do");
    // (what a delete, a move or a turn took, counted by what each thing is)
    const change = (args: Record<string, unknown>) => callSaid({ tool: "change", args });
    expect(change({ command: "delete", ids: ["atom:3", "atom:4", "relation:2"] })).toBe("Deleted 2 atoms and an arrow");
    expect(change({ command: "delete", ids: ["structure:1", "plus:1", "caption:3"] })).toBe('Deleted a structure, a "+" and a set of words');
    expect(change({ command: "delete", ids: "atom:3" })).toBe("Deleted things in the frame");
    expect(change({ command: "move", ids: ["structure:1"], by: { x: 1, y: 0 } })).toBe("Moved a structure");
    expect(change({ command: "move", places: { "atom:3": { x: 1, y: 0 }, "atom:4": { x: 2, y: 0 } } })).toBe("Moved 2 atoms");
    expect(change({ command: "turn", id: "structure:1", angle: 90 })).toBe("Turned a structure by 90 degrees");
    expect(change({ command: "turn", id: "structure:1", over: "left to right" })).toBe("Turned a structure over, left to right");
    expect(change({ command: "turn", id: "structure:1", over: "inside out" })).toBe("Turned a structure");
    expect(change({ command: "layer", ids: ["caption:4", "structure:1"], to: "front" })).toBe("Brought a set of words and a structure to the front");
    expect(change({ command: "layer", ids: ["picture:4"], to: "back" })).toBe("Sent a picture to the back");
    // (every entry of the table said without a tool's name, an argument's or a thing's)
    const calls: [string, Record<string, unknown>][] = [
      ["list", {}],
      ["read", { id: "step:3" }],
      ["search", { smiles: "C", how: "same" }],
      ["look", { names: true }],
      ["ask", { id: "structure:3", question: "Which?" }],
      ...["structure", "arrow", "plus", "text", "step", "wire", "arrow between atoms", "electron arrow", "orbital", "words"].map((what): [string, Record<string, unknown>] => ["put", { what, id: "step:3" }]),
      ["change", { command: "set", id: "step:3", order: "double" }],
      ["change", { command: "delete", ids: ["step:3", "atom:3"] }],
      ["change", { command: "move", ids: ["step:3"], by: { x: 1, y: 0 } }],
      ["change", { command: "turn", id: "step:3", angle: 30 }],
      ["change", { command: "number", id: "arrow:3" }],
      ...["colour", "highlight", "bold", "kind", "heads", "head", "line", "dash", "text"].map((k): [string, Record<string, unknown>] => ["change", { command: "set", id: "arrow:3", [k]: "none" }]),
    ];
    for (const [tool, args] of calls) expect(callSaid({ tool, args })).not.toMatch(/_|:\d|"what"|"command"/);
  });
});

describe("the exchange's rows", () => {
  it("pairs each call with its own answer, in their order - the model's words before them", () => {
    const rows = exchangeRows([
      { by: "person", text: "Draw it", at: 1 },
      { by: "model", text: "", calls: [{ tool: "put", args: { what: "arrow" } }, { tool: "put", args: { what: "structure", smiles: "CCO" } }], at: 2 },
      { by: "tool", tool: "put", ok: true, answer: { id: "arrow:1" }, at: 3 },
      { by: "tool", tool: "put", ok: false, answer: "Meno does not read it", at: 4 },
      { by: "model", text: "There.", at: 5 },
    ]);
    expect(rows.map((r) => (r.kind === "call" ? callLine(r.call, r.answer) : r.said.by))).toEqual(["person", "Put down an arrow · Done", "Not done: Meno does not read it", "model"]);
  });

  it("says the page, never a frame, of a conversation of the whole page - and the frame of one that has a frame", () => {
    const things = { by: "tool" as const, tool: "list", ok: true, answer: { things: [{ id: "structure:1" }, { id: "plus:2" }] }, at: 1 };
    const one = { ...things, answer: { things: [{ id: "structure:1" }] } };
    const set = (rows: string[]) => ({ by: "tool" as const, tool: "read", ok: true, answer: { ref: "set:3", rows }, at: 1 });
    const both = (line: (page?: boolean) => unknown) => [line(), line(true)];
    expect(both((page) => callLine({ tool: "list" }, things, page))).toEqual(["Listed what lies in the frame · 2 things in the frame", "Listed what lies on the page · 2 things on the page"]);
    expect(both((page) => answerLine(one, page))).toEqual(["One thing in the frame", "One thing on the page"]);
    expect(both((page) => callLine({ tool: "read", args: { id: "structure:27", as: "molfile" } }, undefined, page))).toEqual(["Read a structure in the frame as a molfile", "Read a structure on the page as a molfile"]);
    expect(both((page) => callLine({ tool: "look", args: { names: true } }, undefined, page))).toEqual(["Looked at the frame, each atom named", "Looked at the page, each atom named"]);
    expect(both((page) => callLine({ tool: "look", args: { id: "arrow:2" } }, undefined, page))).toEqual(["Looked at an arrow in the frame", "Looked at an arrow on the page"]);
    // (an orbital, which its answer tells from an arrow)
    const orbital = { by: "tool" as const, tool: "read", ok: true, answer: { kind: "orbital" }, at: 1 };
    expect(both((page) => callLine({ tool: "read", args: { id: "relation:6" } }, orbital, page))).toEqual([expect.stringMatching(/^Read an orbital in the frame · /), expect.stringMatching(/^Read an orbital on the page · /)]);
    for (const [command, did] of [["delete", "Deleted"], ["move", "Moved"]]) expect(both((page) => callLine({ tool: "change", args: { command } }, undefined, page))).toEqual([`${did} things in the frame`, `${did} things on the page`]);
    expect(both((page) => foundRows(set(["structure:1", "structure:9"]), page))).toEqual([["In the frame: 2 structures"], ["On the page: 2 structures"]]);
    expect(both((page) => foundRows(set([]), page))).toEqual([["None in the frame"], ["None on the page"]]);
    // (every entry of the table, asked for with nothing said)
    for (const [name, said] of Object.entries(SAID)) expect(said({}, undefined, true), name).not.toMatch(/frame/);
  });

  it("says why a piece was not put down where the frame has no room - as any refusal, not done and its reason", () => {
    expect(answerLine({ by: "tool", tool: "put", ok: false, answer: NO_ROOM, at: 1 })).toBe(`Not done: ${NO_ROOM}`);
  });

  it("says a refused call was not done, and why - never what it would have done, which reads as done", () => {
    const call = { tool: "change", args: { command: "set", id: "atom:3", charge: 1 } };
    const refused = { by: "tool" as const, tool: "change", ok: false, answer: 'Ph is a group: its H\'s and charge are written in its label. Write the label anew: {"command": "set", "id": "atom:1", "label": "..."}', at: 1 };
    expect(callLine(call, refused)).toBe("Not done: Ph is a group: its H's and charge are written in its label");
    expect(callLine(call, refused)).not.toContain(callSaid(call));
    // (made, it says what it did and what came of it; still waiting, what it does)
    expect(callLine(call, { ...refused, ok: true, answer: { id: "atom:3" } })).toBe("Gave an atom a charge of +1 · Done");
    expect(callLine(call)).toBe("Gave an atom a charge of +1");
    // (a refusal with no words of its own, or none past the call that works: not done, nothing more)
    expect(callLine(call, { ...refused, answer: { why: 1 } })).toBe(NOT_DONE);
    expect(callLine(call, { ...refused, answer: '{"command": "set"}' })).toBe(NOT_DONE);
  });

  it("says of a move what moved, and that the rest did not", () => {
    const call = { tool: "change", args: { command: "move", ids: ["atom:5", "step:7"], by: { x: 1, y: 0 } } };
    const moved = { by: "tool" as const, tool: "change", ok: true, answer: { moved: ["step:7"], notMoved: ["atom:5"], by: { x: 1, y: 0 } }, at: 1 };
    expect(callLine(call, moved)).toBe("Moved a step · Could not be moved: an atom");
    expect(callLine(call, { ...moved, answer: { moved: ["atom:5", "step:7"], by: { x: 1, y: 0 } } })).toBe("Moved an atom and a step · Done");
  });
});

describe("a refusal, as the person reads it", () => {
  it("says what was wrong, and leaves the call that works to the model", () => {
    expect(refusalSaid('Ph is a group: its H\'s and charge are written in its label. Write the label anew: {"command": "set", "id": "atom:1", "label": "..."}')).toBe(
      "Ph is a group: its H's and charge are written in its label",
    );
    expect(refusalSaid('"charge" is a whole number from -15 to 15: {"command": "set", "id": "atom:3", "charge": -1}')).toBe('"charge" is a whole number from -15 to 15');
    expect(refusalSaid('It takes no "at": only "what", "smiles", as {"what": "structure", "smiles": "CCO"}')).toBe('It takes no "at": only "what", "smiles"');
    expect(refusalSaid('Give its arguments as an object: {"id": "structure:12"}')).toBe("Give its arguments as an object");
    // (as an older workspace saved it)
    expect(refusalSaid('Give atom:9\'s label, as the person types one: {"id": "atom:9", "label": "OH"}')).toBe("Give atom:9's label, as the person types one");
    // (the switch that lets it change the page: said to the person as theirs to turn on, never of "the person")
    expect(answerLine({ by: "tool", tool: "put", answer: notLet("propose", { read: true, propose: false }), ok: false, at: 1 })).toBe('Not done: "May propose changes there" is off. Double-click this conversation\'s card or tab to turn it on');
    // (none to leave out: as it is)
    expect(refusalSaid("There is no such object")).toBe("There is no such object");
    // (what is quoted is no form and no sentence's end)
    expect(refusalSaid('Meno reads "{x}. y" as neither an element nor a group it knows: {"id": "atom:9", "label": "OH"}')).toBe('Meno reads "{x}. y" as neither an element nor a group it knows');
    expect(refusalSaid('"wayRound" is one of "standard", "asItLies", or {"bond": "bond:7"}')).toBe('"wayRound" is one of "standard", "asItLies"');
    expect(answerLine({ by: "tool", tool: "change", answer: '"radical" is true or false: {"command": "set", "id": "atom:3", "radical": true}', ok: false, at: 1 })).toBe('Not done: "radical" is true or false');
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
    expect(foundRows(tool("read", { ref: "pdf:1", name: "paper.pdf", pages: 4, compounds, compoundsFrom: "the figures analyzed so far" }))).toEqual(["Name: paper.pdf", "2 compounds", "From the figures analyzed so far"]);
    expect(foundRows(tool("search", { found: ["structure:1", "structure:4"], couldNotTell: ["structure:9"], notLookedAt: 2 }))).toEqual(["2 structures found", "Could not tell for one structure", "2 things not looked at"]);
    expect(foundRows(tool("search", { found: ["molecule:7"] }))).toEqual(["One molecule found"]);
    // (a step read: what a reader is told of it; a field no reader is told of, never shown by its name)
    expect(foundRows(tool("read", { kind: "Conformers", by: "meno", options: { count: 10, seed: 1 }, ran: "done", running: true, internalKey: "x", nested: { a: 1 } }))).toEqual(["Kind: Conformers", "By: meno", "Options: count 10, seed 1", "Ran: done", "Running"]);
    // (what a delete took with it, what is left, and what reads otherwise: counted and read, never by name)
    const deleted = {
      deleted: ["atom:22", "structure:1"],
      alsoDeleted: ["atom:21", "atom:23"],
      removed: [{ id: "relation:4", kind: "arrow between atoms", ends: ["atom:5", "atom:6"] }, { id: "caption:1", words: "1", number: true, of: "structure:1" }, "an arrow to an atom outside the frame went with it"],
      retied: [{ id: "caption:2", words: "2", of: "atom:9" }],
      left: [{ id: "structure:9", smiles: "CC", was: "structure:7" }],
      centres: { "atom:9": "none" },
    };
    expect(foundRows(tool("change", deleted))).toEqual([
      "With it: 2 atoms left with no bond",
      "Went with it: an arrow between atoms, a compound number, an arrow to an atom outside the frame",
      "Words now stand by another atom of their structure",
      "Left: SMILES CC",
      "A centre now reads none",
    ]);
    expect(foundRows(tool("change", { moved: ["atom:2"], centres: { "atom:1": "S" }, hydrogens: { "atom:4": "pro-S", "atom:5": "pro-R" } }))).toEqual(["A centre now reads S", "2 H's now read pro-S, pro-R"]);
    expect(foundRows(tool("change", { turned: "structure:1", angle: 90 }))).toEqual([]);
    // (a rewrite: its SMILES now and what reads otherwise - its mapped SMILES and the names of what it added, never; split, each piece)
    const rewrote = { id: "structure:1", smiles: "C[C@H](O)/C=C/C", mappedSmiles: "[CH3:2][C@H:1]([OH:3])/[CH:4]=[CH:5]/[CH3:6]", added: ["atom:100"], marked: ["atom:1"], centres: { "atom:1": "S" } };
    expect(foundRows(tool("change", rewrote))).toEqual(["SMILES C[C@H](O)/C=C/C", "A centre now reads S"]);
    const split = { was: "structure:1", pieces: [{ id: "structure:1", smiles: "CC", mappedSmiles: "[CH3:1][CH3:2]" }, { id: "structure:5", smiles: "O", mappedSmiles: "[OH2:5]" }], deleted: ["atom:3"] };
    expect(foundRows(tool("change", split))).toEqual(["Now in two: SMILES CC; SMILES O"]);
    expect([...foundRows(tool("change", rewrote)), ...foundRows(tool("change", split))].join(" ")).not.toMatch(/[{}"]|structure:\d|atom:\d|:\d+\]/);
    expect(foundRows(tool("change", deleted)).join(" ")).not.toMatch(/[{}[\]"]|structure:\d|atom:\d|relation:\d|caption:\d/);
    // (a workflow's step deleted: the sets and wire that went with it, counted, never by name; a procedure put down: what is the person's to set)
    expect(foundRows(tool("change", { deleted: ["step:7"], removed: ["set:8", "set:9", "wire:12"] }))).toEqual(["Went with it: 2 sets, a wire"]);
    expect(foundRows(tool("put", { put: "Screen", steps: [{ id: "step:20", kind: "Filter" }], sets: ["set:19", "set:21", "set:22"], leftToPerson: [{ step: "step:20", options: ["Conditions"] }] }))).toEqual(["Left for you to set: Conditions"]);
    expect(foundRows(tool("read", { ref: "step:7", kind: "Filter", by: "meno", box: { x0: 1, y0: 2, x1: 3, y1: 4 }, inputs: [{ port: "in", name: "In", wires: [{ id: "wire:12", from: "set:8" }] }], exits: [{ exit: "out", name: "Filtered", set: "set:9" }] }))).toEqual(["Kind: Filter", "By: meno"]);
    // (a piece put down: nothing more than its line)
    expect(foundRows(tool("put", { id: "arrow:1" }))).toEqual([]);
    // (refused: its why is its line, nothing below it)
    expect(foundRows(tool("put", "There is no room", false))).toEqual([]);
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
