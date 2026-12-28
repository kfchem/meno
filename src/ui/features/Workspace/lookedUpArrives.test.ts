// A name looked up from Quick Add arrives where it was asked for, whatever has closed Quick Add since but Escape (docs/EDITOR-2D.md,
// *Quick Add*): the look-up stubbed - nothing goes out - and Quick Add's closing driven as the window hands it on (./quickAddLeave).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";
import { quickAddLeaves } from "./quickAddLeave";
import { quickAddAsk, quickAddClosed, sendLookUp, type LookUpUnderWay } from "./quickAddSmiles";
import { putDownFound } from "./utils/quickAddSmiles";
import type { Answer, NameFound, NamedStructure } from "./chem/nameLookup";
import type { EditorState, Model } from "./store/types";

const SERVICE = "Names plugin";
const ASKED = { where: `at ${SERVICE}`, purposes: ["lookup:names@names.example.org"] };
/** A second plugin that looks names up, asked beside it. */
const OTHER = "Other names";

/** Aspirin as a look-up stub gives it back. */
const aspirin: NamedStructure = {
  id: "ID 1",
  page: "https://names.example.org/1",
  title: "aspirin",
  smiles: "CC(=O)Oc1ccccc1C(=O)O",
  formula: "C9H8O4",
  charge: 0,
  centres: { defined: 0, undefined: 0 },
  doubleBonds: { defined: 0, undefined: 0 },
  parts: 1,
};

/** What Meno draws for it, made up here: three atoms in a row - no plugin run. */
const drawn = (): Model => ({
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: 1.3, y: 0.75, r: 0.9, el: "C" },
    { id: 3, x: 2.6, y: 0, r: 0.9, el: "O" },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ],
});

/** An event as the window hands it on. */
const event = (type: string, key?: string) => ({ type, target: {}, key, preventDefault: vi.fn(), stopPropagation: vi.fn() }) as unknown as Event & KeyboardEvent;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const said: string[] = [];
  const field: Answer[][] = [];
  const goingOn: LookUpUnderWay[] = [];
  /**
   * Quick Add opened at `at` on the page, and `name` looked up from its field: its answer to be given (`answer`), and Quick Add's
   * closing heard as QuickAdd hears it - a press elsewhere (`press`), a turn of the wheel (`wheel`), Escape (`escape`).
   */
  const lookUp = (at: { x: number; y: number }, name = "aspirin") => {
    st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 } });
    const asked = st().quickAdd as NonNullable<EditorState["quickAdd"]>;
    const ask = quickAddAsk();
    const leaves = quickAddLeaves(
      () => false,
      (by) => {
        quickAddClosed(ask, by, (under) => goingOn.push(under));
        st().setQuickAdd(null);
      },
      () => false,
    );
    let answer!: (answers: Answer[]) => void;
    let signal!: AbortSignal;
    const sent = sendLookUp(name, ASKED, (s) => ((signal = s), new Promise<Answer[]>((r) => (answer = r))), ask, () => true, {
      inField: (answers) => void field.push(answers),
      draw: ({ f }) => void putDownFound(store, asked, drawn(), `Add ${f.title} (${f.id})`, () => ask.cancelled),
      say: (words) => said.push(words),
    });
    return {
      asked,
      ask,
      /** Whether its plugins were told to let it go. */
      letGo: () => signal.aborted,
      press: () => leaves.outside(event("pointerdown")),
      wheel: () => leaves.outside(event("wheel")),
      escape: () => leaves.key(event("keydown", "Escape")),
      answer: async (found: NameFound) => {
        answer([{ by: { id: "names", name: SERVICE }, found }]);
        await sent;
      },
      /** The answers of the plugin and of a second one beside it, in that order. */
      answers: async (found: NameFound, other: NameFound) => {
        answer([
          { by: { id: "names", name: SERVICE }, found },
          { by: { id: "other", name: OTHER }, found: other },
        ]);
        await sent;
      },
    };
  };
  return { doc, store, st, said, field, goingOn, lookUp };
}

/** The middle of the atoms' box. */
const middle = (atoms: readonly { x: number; y: number }[]) => ({
  x: (Math.min(...atoms.map((a) => a.x)) + Math.max(...atoms.map((a) => a.x))) / 2,
  y: (Math.min(...atoms.map((a) => a.y)) + Math.max(...atoms.map((a) => a.y))) / 2,
});

describe("a name looked up from Quick Add", () => {
  // (a press elsewhere is swallowed on the window: one made up for it)
  beforeEach(() => vi.stubGlobal("window", new EventTarget()));
  afterEach(() => vi.unstubAllGlobals());

  it("arrives after a press elsewhere closed Quick Add while it was looked up", async () => {
    const { st, said, field, lookUp } = editor();
    const q = lookUp({ x: 10, y: 5 });
    q.press();
    expect(st().quickAdd).toBeNull();
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(3);
    expect(middle(st().model.atoms).x).toBeCloseTo(10);
    expect(field).toEqual([]);
    expect(said).toEqual([]);
  });

  it("arrives where Quick Add was opened on the page, the view moved meanwhile - and does not move the view to it, put off into free room", async () => {
    const { st, lookUp } = editor();
    // (something at that place already: put down in the free room nearest, which, Quick Add open, would bring it into view)
    st().addAtom(10, 5, "N");
    const q = lookUp({ x: 10, y: 5 });
    // (the wheel zooms the view, and closes Quick Add)
    q.wheel();
    const shown = st().showRequest;
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(4);
    expect(q.asked.at).toEqual({ x: 10, y: 5 });
    expect(st().showRequest).toBe(shown);
  });

  it("adds nothing after Escape pressed while it was looked up, Quick Add still open", async () => {
    const { st, said, field, lookUp } = editor();
    const q = lookUp({ x: 10, y: 5 });
    q.escape();
    expect(st().quickAdd).toBeNull();
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(0);
    expect(field).toEqual([]);
    expect(said).toEqual([]);
  });

  it("is let go of at its plugins too by Escape, and never by a press elsewhere, which hands it to the page to say it goes on - once, till it has come", async () => {
    const { goingOn, lookUp } = editor();
    const a = lookUp({ x: 0, y: 0 });
    a.escape();
    expect(a.letGo()).toBe(true);
    expect(goingOn).toEqual([]);
    await a.answer({ none: true });
    const b = lookUp({ x: 0, y: 0 }, "caffeine");
    b.press();
    expect(b.letGo()).toBe(false);
    // (closing told twice - the press, then Quick Add fading: said once)
    quickAddClosed(b.ask, "elsewhere", (under) => goingOn.push(under));
    expect(goingOn.map((u) => [u.name, u.where, u.purposes])).toEqual([["caffeine", ASKED.where, ASKED.purposes]]);
    let over = false;
    void goingOn[0].done.then(() => (over = true));
    await Promise.resolve();
    expect(over).toBe(false);
    await b.answer({ found: [aspirin], more: 0 });
    expect(over).toBe(true);
    expect(b.ask.under).toBeNull();
  });

  it("one found while another could not be looked up, Quick Add closed since: not put down as if it were the only one - said on the page, with how many could not be", async () => {
    const { st, said, lookUp } = editor();
    const q = lookUp({ x: 0, y: 0 });
    q.press();
    await q.answer({ found: [aspirin], more: 0, unasked: [{ id: "ID 2", title: "aspirin" }] });
    expect(st().model.atoms).toHaveLength(0);
    expect(said).toEqual([`\u201caspirin\u201d was not added: ${SERVICE} has 1 compound by this name, and 1 more could not be looked up now; look it up again to choose one.`]);
    // (none left out, as a plugin that says so says it: put down as ever)
    const whole = lookUp({ x: 0, y: 0 });
    whole.press();
    await whole.answer({ found: [aspirin], more: 0, unasked: [] });
    expect(st().model.atoms).toHaveLength(3);
  });

  it("taken back on the page, Quick Add closed: let go of at its plugins, nothing added and nothing said", async () => {
    const { st, said, goingOn, lookUp } = editor();
    const q = lookUp({ x: 0, y: 0 });
    q.press();
    goingOn[0].stop();
    expect(q.letGo()).toBe(true);
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(0);
    expect(said).toEqual([]);
  });

  it("taken back on the page while what was found is still being drawn: the drawing is dropped too", async () => {
    const ask = quickAddAsk();
    let drawnNow!: () => void;
    const goingOn: LookUpUnderWay[] = [];
    const sent = sendLookUp("aspirin", ASKED, async () => [{ by: { id: "names", name: SERVICE }, found: { found: [aspirin], more: 0 } }], ask, () => true, {
      inField: () => {},
      draw: () => new Promise<void>((r) => (drawnNow = r)),
      say: () => {},
    });
    quickAddClosed(ask, "elsewhere", (under) => goingOn.push(under));
    await vi.waitFor(() => expect(drawnNow).toBeTypeOf("function"));
    expect(ask.cancelled).toBe(false);
    goingOn[0].stop();
    expect(ask.cancelled).toBe(true);
    drawnNow();
    await sent;
  });

  it("found and being laid out is let go of with its Quick Add - by Escape, by its look-up's Stop on the page - and goes on where it is only closed", () => {
    for (const [how, over] of [["escape", true], ["press", false], ["press, then Stop", true]] as const) {
      const { goingOn, lookUp } = editor();
      const q = lookUp({ x: 0, y: 0 });
      const drawing = (q.ask.drawing = new AbortController());
      if (how === "escape") q.escape();
      else q.press();
      if (how === "press, then Stop") goingOn[0].stop();
      expect(drawing.signal.aborted, how).toBe(over);
    }
  });

  it("taken back in the field, Quick Add open: nothing comes of it, and the next name sent from the same field does", async () => {
    const { field, goingOn, lookUp } = editor();
    const q = lookUp({ x: 0, y: 0 });
    q.ask.under!.stop();
    await q.answer({ found: [aspirin], more: 0 });
    expect(field).toEqual([]);
    expect(q.ask.cancelled).toBe(false);
    // (answered: nothing under way, so nothing goes on as Quick Add closes)
    q.press();
    expect(goingOn).toEqual([]);
  });

  it("adds nothing where the look-up fails after Quick Add closed, and says on the page what came instead", async () => {
    const { st, said, lookUp } = editor();
    const failed = lookUp({ x: 10, y: 5 });
    failed.press();
    await failed.answer({ error: `${SERVICE} could not look this name up.` });
    const none = lookUp({ x: 30, y: 5 });
    none.press();
    await none.answer({ none: true });
    const several = lookUp({ x: 50, y: 5 });
    several.press();
    await several.answer({ found: [aspirin, { ...aspirin, id: "ID 2" }], more: 1 });
    expect(st().model.atoms).toHaveLength(0);
    expect(said).toEqual([
      `“aspirin” was not added: ${SERVICE} could not look this name up.`,
      `“aspirin” was not added: ${SERVICE} has no compound by this name.`,
      `“aspirin” was not added: ${SERVICE} has 3 compounds by this name; look it up again to choose one.`,
    ]);
  });

  it("asked of two plugins, draws the one compound found among them all, and says what came instead in each one's name", async () => {
    const { st, said, lookUp } = editor();
    // (one found by one, none by the other: drawn)
    const one = lookUp({ x: 10, y: 5 });
    one.press();
    await one.answers({ none: true }, { found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(3);
    // (one each: two, to be chosen among only in the field)
    const two = lookUp({ x: 30, y: 5 });
    two.press();
    await two.answers({ found: [aspirin], more: 0 }, { found: [{ ...aspirin, id: "ID 9" }], more: 2 });
    // (none by either; none by one and an error of the other)
    const none = lookUp({ x: 50, y: 5 });
    none.press();
    await none.answers({ none: true }, { none: true });
    const failed = lookUp({ x: 70, y: 5 });
    failed.press();
    await failed.answers({ none: true }, { error: "The service is busy." });
    expect(st().model.atoms).toHaveLength(3);
    expect(said).toEqual([
      `“aspirin” was not added: ${SERVICE} and ${OTHER} have 4 compounds by this name; look it up again to choose one.`,
      `“aspirin” was not added: ${SERVICE} and ${OTHER} have no compound by this name.`,
      `“aspirin” was not added: ${SERVICE} has no compound by this name. ${OTHER}: The service is busy.`,
    ]);
  });

  it("two looked up one after another each arrive at their own place - the first not closing the Quick Add opened since", async () => {
    const { st, lookUp } = editor();
    const first = lookUp({ x: 0, y: 0 });
    first.press();
    const second = lookUp({ x: 40, y: -20 });
    await first.answer({ found: [aspirin], more: 0 });
    expect(st().quickAdd).toBe(second.asked);
    second.press();
    await second.answer({ found: [aspirin], more: 0 });
    const atoms = st().model.atoms;
    expect(atoms).toHaveLength(6);
    const a = middle(atoms.slice(0, 3));
    const b = middle(atoms.slice(3));
    expect([a.x, a.y]).toEqual([expect.closeTo(0), expect.closeTo(0)]);
    expect([b.x, b.y]).toEqual([expect.closeTo(40), expect.closeTo(-20)]);
  });

  it("is taken away by one undo step", async () => {
    const { doc, st, lookUp } = editor();
    const q = lookUp({ x: 10, y: 5 });
    q.press();
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(3);
    doc.undo();
    expect(st().model.atoms).toHaveLength(0);
  });
});

/** The atoms an arrival added: those not among `before`. */
const newIds = (atoms: readonly { id: number }[], before: readonly number[]) => atoms.map((a) => a.id).filter((id) => !before.includes(id));

describe("a name looked up from Quick Add, arriving after it closed", () => {
  beforeEach(() => vi.stubGlobal("window", new EventTarget()));
  afterEach(() => vi.unstubAllGlobals());

  it("is selected where nothing is selected as it comes", async () => {
    const { st, lookUp } = editor();
    const q = lookUp({ x: 10, y: 5 });
    q.press();
    await q.answer({ found: [aspirin], more: 0 });
    expect([...st().sel.atoms].sort()).toEqual(st().model.atoms.map((a) => a.id).sort());
  });

  it("leaves what the chemist has chosen since chosen, and comes unselected", async () => {
    const { st, lookUp } = editor();
    const n = st().addAtom(-20, 0, "N");
    const q = lookUp({ x: 10, y: 5 });
    q.press();
    st().selectAlone("atom", n);
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(4);
    expect([...st().sel.atoms]).toEqual([n]);
  });

  it("with Quick Add still open as it is drawn, is selected as before, whatever was selected", () => {
    const { store, st } = editor();
    const n = st().addAtom(-20, 0, "N");
    st().selectAlone("atom", n);
    st().setQuickAdd({ at: { x: 10, y: 5 }, x: 100, y: 100, within: { width: 800, height: 600 } });
    expect(putDownFound(store, st().quickAdd, drawn(), "Add aspirin (ID 1)", () => false)).toBe(true);
    expect([...st().sel.atoms].sort()).toEqual(newIds(st().model.atoms, [n]).sort());
  });

  it("waits for atoms being dragged: the drag ends as it would have, and undo takes back the arrival, then the drag, as two steps", async () => {
    const { doc, st, lookUp } = editor();
    const a = st().addAtom(0, 0, "N");
    const depth = doc.history().undoDepth;
    const q = lookUp({ x: 20, y: 0 });
    q.press();
    st().beginMoveDrag(a, { x: 0, y: 0 });
    st().moveAtoms([{ id: a, x: 1, y: 0 }], "drag-1");
    await q.answer({ found: [aspirin], more: 0 });
    // (held: nothing put down inside the drag, the drag going on)
    expect(st().model.atoms).toHaveLength(1);
    expect(st().moveDrag.active).toBe(true);
    st().moveAtoms([{ id: a, x: 2, y: 0 }], "drag-1");
    st().endMoveDrag();
    expect(st().model.atoms).toHaveLength(4);
    expect(doc.history().undoDepth).toBe(depth + 2);
    doc.undo();
    expect(st().model.atoms).toHaveLength(1);
    expect(st().model.atoms[0]).toMatchObject({ x: 2, y: 0 });
    doc.undo();
    expect(st().model.atoms[0]).toMatchObject({ x: 0, y: 0 });
  });

  it("waits for a drag let go of by Escape: everything back where it was, then the arrival", async () => {
    const { doc, st, lookUp } = editor();
    const a = st().addAtom(0, 0, "N");
    const depth = doc.history().undoDepth;
    const q = lookUp({ x: 20, y: 0 });
    q.press();
    st().beginMoveDrag(a, { x: 0, y: 0 });
    st().moveAtoms([{ id: a, x: 1, y: 0 }], "drag-1");
    await q.answer({ found: [aspirin], more: 0 });
    st().dropMoveAtoms("drag-1");
    st().endMoveDrag();
    expect(st().model.atoms.find((x) => x.id === a)).toMatchObject({ x: 0, y: 0 });
    expect(st().model.atoms).toHaveLength(4);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("waits for a bond being drawn, which is drawn whole, and comes after it as its own step", async () => {
    const { doc, st, lookUp } = editor();
    const a = st().addAtom(0, 0, "C");
    const depth = doc.history().undoDepth;
    const q = lookUp({ x: 20, y: 0 });
    q.press();
    st().startExtend(a, "bond");
    st().updateExtend(1.5, 0.3);
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(1);
    expect(st().extend.active).toBe(true);
    st().commitExtend();
    expect(st().model.atoms).toHaveLength(5);
    expect(doc.history().undoDepth).toBe(depth + 2);
    doc.undo();
    expect(st().model.atoms).toHaveLength(2);
  });

  it("waits for a label being typed, leaving it open with what was typed, and comes once it is kept", async () => {
    const { st, lookUp } = editor();
    const a = st().addAtom(0, 0, "C");
    const q = lookUp({ x: 20, y: 0 });
    q.press();
    st().beginLabelEdit(a);
    st().setLabelEditValue("O");
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(1);
    expect(st().labelEdit).toMatchObject({ active: true, atomId: a, value: "O" });
    st().commitLabelEdit();
    expect(st().model.atoms).toHaveLength(4);
    expect(st().model.atoms.find((x) => x.id === a)?.el).toBe("O");
  });

  it("waits for a box being pulled, and comes once it is let go", async () => {
    const { st, lookUp } = editor();
    const q = lookUp({ x: 20, y: 0 });
    q.press();
    st().setBoxSelect({ active: true, kind: "box", points: [{ x: -5, y: -5 }, { x: -1, y: -1 }] });
    await q.answer({ found: [aspirin], more: 0 });
    expect(st().model.atoms).toHaveLength(0);
    st().setBoxSelect({ active: false, kind: "box", points: [] });
    expect(st().model.atoms).toHaveLength(3);
  });

  it("is dropped, held for a gesture, where its workspace is closed before the gesture ends", () => {
    const { store, st } = editor();
    const a = st().addAtom(0, 0, "N");
    st().setQuickAdd({ at: { x: 20, y: 0 }, x: 100, y: 100, within: { width: 800, height: 600 } });
    const asked = st().quickAdd;
    st().setQuickAdd(null);
    let open = true;
    st().beginMoveDrag(a, { x: 0, y: 0 });
    expect(putDownFound(store, asked, drawn(), "Add aspirin (ID 1)", () => !open)).toBe(true);
    open = false;
    st().endMoveDrag();
    expect(st().model.atoms).toHaveLength(1);
  });
});
