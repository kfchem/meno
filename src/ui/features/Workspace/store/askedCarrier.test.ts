/**
 * *Check structures* asked which atom carries an H on an aromatic ring that
 * its file does not place (workflow/carriersAsked): each compound it may be
 * once, as drawings; nothing where it is one compound whichever does.
 */
import { describe, expect, it } from "vitest";
import type { Option } from "../../../../lib/options";
import { drawnSmiles } from "../chem/drawnSmiles";
import { createWorkspaceDocument } from "../document";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawnOf, processFileContent } from "../utils/io";
import { askedAs, waitingAt, wordsForAll, wordsOf } from "../workflow/asked";
import { answersOn } from "../workflow/answerOn";
import { carrierOpen } from "../workflow/carriersAsked";
import { CARRIER, CHECK_OPTIONS } from "../workflow/checkStructures";
import { setMembers } from "../workflow/entries";
import { inputKey, resultOf } from "../workflow/flow";
import { connectStoreToDocument, createEditorStore } from ".";
import type { Model, WorkflowStep } from "./types";
import "../../../../testing/runsThere";

/** A MOL block by hand: its atoms by element, on a circle, and its bonds from 1: "1-2" single, "1=2" double, "1:2" aromatic, as a file gives a ring without saying which N has the H, "1^2" a wedge. */
const block = (els: string, bonds: string): string => {
  const atoms = els.split(" ");
  const order = { "-": [1, 0], "=": [2, 0], ":": [4, 0], "^": [1, 1] } as Record<string, number[]>;
  const lines = bonds.split(" ").map((b) => [...b.split(/[-=:^]/).map(Number), ...order[b.match(/[-=:^]/)![0]]]);
  const n = (v: number) => String(v).padStart(3);
  const round = 0.24 * atoms.length;
  return [
    "", "  Meno          2D", "", `${n(atoms.length)}${n(lines.length)}  0  0  0  0  0  0  0  0999 V2000`,
    ...atoms.map((el, i) => `${[Math.cos, Math.sin].map((f) => (round * f((2 * Math.PI * i) / atoms.length)).toFixed(4).padStart(10)).join("")}    0.0000 ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...lines.map((l) => `${l.map(n).join("")}  0  0  0`), "M  END",
  ].join("\n");
};
const FIVE = "1:2 2:3 3:4 4:5 5:1";
/** Two rings sharing the bond 4-9, the five-membered one 1 2 3 4 9. */
const NINE = "1:2 2:3 3:4 4:5 5:6 6:7 7:8 8:9 9:1 4:9";
const HISTIDINE = ["N C N C C C C N C O O", `${FIVE} 4-6 6-7 7^8 7-9 9=10 9-11`] as const;
const read = async (els: string, bonds: string): Promise<Model> => drawnOf(await processFileContent("a.mol", block(els, bonds)));
const openOf = async (m: Model) => {
  const open = await carrierOpen(m);
  if (open === "too many") throw new Error(open);
  return open;
};

describe("an H on an aromatic ring that a file does not place", () => {
  it("each compound it may be is drawn on the card where the structure lies, the other atoms and bonds as they are", async () => {
    const m = await read("N N C C C C", `${FIVE} 3-6`);
    const { open } = (await openOf(m))!;
    const on = await answersOn(m, open, () => Promise.reject(new Error("laid out anew")));
    expect([...on.keys()]).toEqual(open.choices);
    const places = (x: Model) => x.atoms.map((a) => [a.id, a.el, a.x, a.y]);
    for (const drawn of on.values()) expect(places(drawn)).toEqual(places(m));
    expect(new Set([...on.values()].map((d) => JSON.stringify(d.bonds.map((b) => b.order)))).size).toBe(2);
  });

  it("is asked about once for each compound it may be, and not at all where it is one whichever atom carries it", async () => {
    // (how many compounds, by hand: the two N of imidazole, of pyrazole and of benzimidazole are alike; N1 and N3 of 1,2,3-triazole are, its N2 not; N1 and N2 of 1,2,4-triazole, its N4 not)
    const known: [name: string, els: string, bonds: string, compounds: number][] = [
      ["imidazole", "N C N C C", FIVE, 0],
      ["pyrazole", "N N C C C", FIVE, 0],
      ["benzimidazole", "N C N C C C C C C", NINE, 0],
      ["pyrrole", "N C C C C", FIVE, 0],
      ["pyridine", "N C C C C C", "1:2 2:3 3:4 4:5 5:6 6:1", 0],
      ["3,5-dimethylpyrazole", "N N C C C C C", `${FIVE} 3-6 5-7`, 0],
      ["4-methylimidazole", "N C N C C C", `${FIVE} 4-6`, 2],
      ["3-methylpyrazole", "N N C C C C", `${FIVE} 3-6`, 2],
      ["5-methylbenzimidazole", "N C N C C C C C C C", `${NINE} 6-10`, 2],
      ["histidine", ...HISTIDINE, 2],
      ["1,2,3-triazole", "N N N C C", FIVE, 2],
      ["4-methyl-1,2,3-triazole", "N N N C C C", `${FIVE} 4-6`, 3],
      ["1,2,4-triazole", "N N C N C", FIVE, 2],
      ["tetrazole", "N N N N C", FIVE, 2],
      ["indazole", "N N C C C C C C C", NINE, 2],
      ["purine", "N C N C C N C N C", NINE, 4],
      // (2 of one ring by 2 of the other, the two that have one of each alike)
      ["4,4'-biimidazole", "N C N C C N C N C C", `${FIVE} 6:7 7:8 8:9 9:10 10:6 4-9`, 3],
    ];
    for (const [name, els, bonds, compounds] of known) expect((await openOf(await read(els, bonds)))?.open.choices.length ?? 0, name).toBe(compounds);
  });

  it("is drawn on each in turn, the rest of the drawing as it is, and asked about no more once it is settled", async () => {
    const his = await read(...HISTIDINE);
    const { open, drawn } = (await openOf(his))!;
    expect(open).toMatchObject({ kind: "carrier", said: "an H on an aromatic ring's N: on which one, the file does not say", atoms: [0, 2] });
    const doubles = (m: Model, places: readonly number[]) => places.map((i) => m.bonds.filter((b) => (b.a === m.atoms[i].id || b.b === m.atoms[i].id) && b.order === 2).length);
    const forms = [...drawn.values()];
    expect(forms.map((m) => doubles(m, [0, 2])).sort()).toEqual([[0, 1], [1, 0]]);
    for (const m of forms) {
      // (each carbon of the ring with its one double bond, the acid's C=O and the wedge as they were)
      expect(doubles(m, [1, 3, 4, 8])).toEqual([1, 1, 1, 1]);
      expect(m.atoms.map((a) => [a.id, a.x, a.y])).toEqual(his.atoms.map((a) => [a.id, a.x, a.y]));
      expect(m.bonds.filter((b) => b.stereo === "up")).toHaveLength(1);
      expect(await openOf(m)).toBeNull();
    }
    expect(open.choices.every((s) => s.includes("@"))).toBe(true);
    // (a methyl drawn on the N with the H: the chemist has said)
    const id = Math.max(...his.atoms.map((a) => a.id), ...his.bonds.map((b) => b.id));
    const on = his.atoms.find((a) => a.unsure)!;
    expect(await openOf({ atoms: [...his.atoms, { id: id + 1, el: "C", x: 9, y: 9, r: 0.9 }], bonds: [...his.bonds, { id: id + 2, a: on.id, b: id + 1, order: 1 }] })).toBeNull();
  });

  it("two of a porphine's four N carry an H: opposite or side by side, two compounds", async () => {
    // (a pyrrole, its N first, and the CH after it, four times)
    const ring = [0, 6, 12, 18].map((k) => `${k + 1}:${k + 2} ${k + 2}:${k + 3} ${k + 3}:${k + 4} ${k + 4}:${k + 5} ${k + 5}:${k + 1} ${k + 5}:${k + 6} ${k + 6}:${((k + 7) % 24) + 1}`);
    const { open } = (await openOf(await read(Array<string>(4).fill("N C C C C C").join(" "), ring.join(" "))))!;
    expect([open.choices.length, open.atoms]).toEqual([2, [0, 6, 12, 18]]);
  });

  it("waits at the step set to ask, the others going on; answered, it goes on drawn so, saying who chose; saved, undone", async () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    // (4-methylimidazole, imidazole, toluene, each put down after the last, on ids of the page's own)
    const files = [["N C N C C C", `${FIVE} 4-6`], ["N C N C C", FIVE], ["C C C C C C C", "1:2 2:3 3:4 4:5 5:6 6:1 1-7"]];
    for (const [k, [els, bonds]] of files.entries()) {
      const m = await read(els, bonds);
      st().pasteModel({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x + 20 * k - 60 })) });
    }
    // (each marked atom's others, by element: of its own structure, not another's)
    const others = (m: Model) => m.atoms.flatMap((a) => (a.unsure?.or ? [a.unsure.or.map((id) => m.atoms.find((x) => x.id === id && Math.abs(x.x - a.x) < 5)?.el)] : []));
    expect(others(doc.getState().model)).toEqual([["N"], ["N"]]);
    const step = st().addStep("check-structures", "meno", 0, 0);
    st().connect({ set: st().addSet({ x0: -90, y0: -50, x1: -10, y1: 50 }) }, step);
    const now = () => doc.getState().steps!.find((s) => s.id === step)!;
    const held = (exit?: string) => setMembers(doc.getState(), resultOf(doc.getState(), step, exit)!);
    // (as it comes: kept as drawn, nothing asked; a run made before it could be asked is one of the same)
    await st().runStep(step);
    expect([now().ran!.said, now().ran!.asked]).toEqual(["3 of 3 kept", undefined]);
    const options = CHECK_OPTIONS as Option[];
    const [added] = options.splice(options.findIndex((o) => o.id === CARRIER), 1);
    try {
      const { [CARRIER]: _carrier, ...before } = now().options!;
      expect(inputKey(doc.getState(), { ...now(), options: before }, "meno")).toBe(now().ran!.input);
    } finally {
      options.push(added);
    }
    st().updateStep(step, { options: { ...now().options, [CARRIER]: "ask" } });
    await st().runStep(step);
    expect([now().ran!.said, held().structures.length]).toEqual(["2 kept \u00b7 1 to answer", 2]);
    const [q] = now().ran!.asked!;
    expect([q.kind, askedAs([q]), wordsOf(q), wordsForAll([q, q])]).toEqual(["carrier", "Which atom carries the H?", [["aside", "Set aside"]], [["aside", "Set aside"]]]);
    expect(waitingAt(doc.getState(), now()).waiting.map((w) => [w.place, w.question.choices.length])).toEqual([[0, 2]]);
    const { model } = doc.getState();
    const first = () => {
      const ids = new Set(held().structures[0]);
      const { atoms, bonds } = doc.getState().model;
      return drawnSmiles({ atoms: atoms.filter((a) => ids.has(a.id)), bonds: bonds.filter((b) => ids.has(b.a)) });
    };
    for (const choice of q.choices) {
      st().answerQuestions(step, [{ key: q.key, choice }]);
      expect(readWorkspace(workspaceText(st()))!.workflow!.steps.find((s) => s.id === step)).toMatchObject({ ran: { asked: [q] }, answers: { [q.key]: { choice } } });
      await st().runStep(step);
      expect([now().ran!.said, now().ran!.asked]).toEqual(["3 of 3 kept", undefined]);
      expect(first()).toBe(choice);
      expect(held().records.map((r) => r?.properties?.carrier_chosen?.value)).toEqual([`${choice}, chosen by you`, undefined, undefined]);
      // (the drawing that came in is not changed)
      expect(doc.getState().model.atoms.filter((a) => a.x < -10)).toEqual(model.atoms.filter((a) => a.x < -10));
      doc.undo();
      doc.undo();
      expect(now().ran!.asked).toEqual([q]);
    }
    st().answerQuestions(step, [{ key: q.key, choice: "aside" }]);
    await st().runStep(step);
    expect(now().ran!.said).toBe("2 of 3 kept \u00b7 1 set aside (1: H not placed)");
    // (what could carry it is kept by a file, by the atoms it opens with)
    const other = createWorkspaceDocument();
    const reopened = createEditorStore(other);
    connectStoreToDocument(reopened, other);
    reopened.getState().openWorkspace(readWorkspace(workspaceText(st()))!, true);
    expect(others(other.getState().model).slice(0, 2)).toEqual([["N"], ["N"]]);
    doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: 40, y: 40, holds: [step] } as WorkflowStep] }));
    await st().runStep(step);
    expect(now().ran).toMatchObject({ ok: false, said: "Inside a Repeat it cannot ask: choose Keep as drawn" });
  });
});
