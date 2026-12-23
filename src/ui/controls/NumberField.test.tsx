import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { Option } from "../../lib/options";
import OptionRows, { numberFieldOf } from "../options/OptionRows";
import OptionsForm from "../options/OptionsForm";
import NumberField from "./NumberField";
import { askedFocus, escapeTakes, numberDraft, numberField, numberFollowed, rangeOf, rangeSaid, setAsItGoes, shown, typedNumber, type NumberDraft, type NumberEvent, type NumberRange } from "./number";

// Vitest runs in Node, with no page to mount on: the field's keys as the
// steps they make (number.ts), and the forms as the server's renderer writes them.

/** The field after each of `events`, from `value`. */
function after(value: number, events: NumberEvent[], range: NumberRange = { min: 1, max: 100 }): NumberDraft {
  return events.reduce((d, e) => numberField(d, e, range), numberDraft(value));
}

describe("a number that may be left unset", () => {
  const range = { min: 1, max: 16, whole: true, unsettable: true };
  it("is unset by emptying the field: no number, not the last good one", () => {
    const d = after(4, [{ kind: "typed", text: "" }, { kind: "commit" }], range);
    expect(d.text).toBe("");
    expect(Number.isNaN(d.value)).toBe(true);
    expect(d.refused).toBe(false);
  });
  it("is set by typing a number over the empty field, and otherwise keeps to its range", () => {
    expect(after(NaN, [{ kind: "typed", text: "8" }, { kind: "commit" }], range)).toEqual({ text: "8", value: 8, refused: false });
    expect(after(NaN, [{ kind: "typed", text: "99" }, { kind: "commit" }], range).refused).toBe(true);
  });
  it("is set by an arrow key from empty, from its least", () => {
    expect(after(NaN, [{ kind: "step", by: 1 }], range).value).toBe(2);
  });
  it("is told to the card as it goes while being emptied", () => {
    expect(Number.isNaN(setAsItGoes({ text: "", value: 4, refused: false }, true, range)!)).toBe(true);
  });
  it("goes back to the last good number for a field that may not be unset", () => {
    expect(after(4, [{ kind: "typed", text: "" }, { kind: "commit" }], { min: 1, max: 16, whole: true })).toEqual({ text: "4", value: 4, refused: true });
  });
});

describe("a number followed as it is typed", () => {
  const range = { min: 0.1, max: 8, step: 0.05, unsettable: true };
  /** What is told at each of `events`, from `value`, and the field after them. */
  const told = (value: number, events: NumberEvent[]) => {
    let d = numberDraft(value);
    const says = events.map((e) => {
      const { next, told: t } = numberFollowed(d, e, range);
      d = next;
      return t;
    });
    return { says, d };
  };
  const typed = (text: string): NumberEvent => ({ kind: "typed", text });

  it("tells at every key what Enter would set, and what it stands for while that is nothing it takes", () => {
    expect(told(0.6, ["", "0", "0.", "0.8", "0.85", "0.85x"].map(typed)).says).toEqual([NaN, 0.6, 0.6, 0.8, 0.85, 0.6]);
    expect(told(NaN, ["9", "", "2"].map(typed)).says).toEqual([NaN, NaN, 2]);
  });
  it("stands for what it did until Enter: Escape tells that again, and an arrow key's step is typed too", () => {
    const back = told(0.6, [typed("1.2"), { kind: "step", by: 1 }, { kind: "step", by: 1 }, { kind: "escape" }]);
    expect(back.says).toEqual([1.2, 1.25, 1.3, 0.6]);
    expect(back.d).toEqual({ text: "0.6", value: 0.6, refused: false });
    const kept = told(0.6, [typed("1.2"), { kind: "step", by: -1 }, { kind: "commit" }]);
    expect(kept.says).toEqual([1.2, 1.15, null]);
    expect(kept.d).toEqual({ text: "1.15", value: 1.15, refused: false });
  });
});

describe("a number's row, as its field is given it", () => {
  const o = { id: "cores", label: "Cores", type: "number", default: 6 } as Extract<Option, { type: "number" }>;
  it("passes on that it may be unset, and what an empty field shows, only for the ids given", () => {
    expect(numberFieldOf(o, { cores: NaN }, ["cores"])).toMatchObject({ unsettable: true, placeholder: "6" });
    expect(Number.isNaN(numberFieldOf(o, { cores: NaN }, ["cores"]).value)).toBe(true);
    expect(numberFieldOf(o, { cores: 4 }, ["cores"]).value).toBe(4);
    expect(numberFieldOf(o, {}, [])).toEqual({ value: 6, unsettable: false, placeholder: undefined });
  });
});

describe("an unset number's field", () => {
  it("leaves Escape to close what the field is in while it shows nothing, and takes back what was typed over it", () => {
    // (the field shows nothing of NaN: no text differs from it)
    expect(shown(NaN)).toBe("");
    expect(escapeTakes("", NaN)).toBe(false);
    expect(escapeTakes("8", NaN)).toBe(true);
    // (a set number: as before)
    expect(escapeTakes("4", 4)).toBe(false);
    expect(escapeTakes("", 4)).toBe(true);
    expect(escapeTakes("5", 4)).toBe(true);
  });
  it("is handed its range whole by the field, the flag too", () => {
    expect(rangeOf({ min: 1, max: 9, step: 1, whole: true, unsettable: true })).toEqual({ min: 1, max: 9, step: 1, whole: true, unsettable: true });
    expect(rangeOf({}).unsettable).toBeUndefined();
  });
  it("takes a field of spaces alone as emptied", () => {
    expect(Number.isNaN(after(4, [{ kind: "typed", text: "   " }, { kind: "commit" }], { min: 1, unsettable: true }).value)).toBe(true);
  });
});

describe("Meno's own number field", () => {
  it("holds what is typed, nothing too: the first digit of 25 taken out and 3 typed gives 35", () => {
    const typed = after(25, [
      { kind: "typed", text: "5" },
      { kind: "typed", text: "" },
    ]);
    expect(typed.text).toBe("");
    expect(typed.value).toBe(25);
    const set = after(25, [
      { kind: "typed", text: "5" },
      { kind: "typed", text: "" },
      { kind: "typed", text: "35" },
      { kind: "commit" },
    ]);
    expect(set).toEqual({ text: "35", value: 35, refused: false });
  });

  it("goes back to the last good number where what is typed is none it takes, on leaving it: nothing, a minus, one out of range", () => {
    for (const text of ["", "-", "abc", "0", "101"]) expect(after(25, [{ kind: "typed", text }, { kind: "commit" }])).toEqual({ text: "25", value: 25, refused: true });
    // (left as it was: nothing refused)
    expect(after(25, [{ kind: "commit" }]).refused).toBe(false);
  });

  it("reads a true minus and a comma; Escape takes back what was typed; the arrows step within the range", () => {
    expect(after(0, [{ kind: "typed", text: "−2,5" }, { kind: "commit" }], {}).value).toBe(-2.5);
    expect(after(25, [{ kind: "typed", text: "3" }, { kind: "escape" }])).toEqual({ text: "25", value: 25, refused: false });
    expect(after(100, [{ kind: "step", by: 1 }]).value).toBe(100);
    expect(after(0.2, [{ kind: "step", by: 1 }], { step: 0.1 }).value).toBe(0.3);
    expect(after(25, [{ kind: "typed", text: "30" }, { kind: "step", by: -1 }]).value).toBe(29);
  });

  it("steps a number with places of its own by the step, keeping them, where the option says no step (1 is taken)", () => {
    expect(after(0.25, [{ kind: "step", by: 1 }], {}).value).toBe(1.25);
    expect(after(2.5, [{ kind: "step", by: 1 }], {}).value).toBe(3.5);
    expect(after(2.5, [{ kind: "step", by: -1 }], {}).value).toBe(1.5);
    expect(after(0, [{ kind: "typed", text: "0.125" }, { kind: "step", by: 1 }], {}).value).toBe(1.125);
  });

  it("sets what was typed as it goes while typed in (its card closed), as leaving it would - and nothing where nothing was typed, or nothing it takes", () => {
    expect(setAsItGoes({ text: "35", value: 25, refused: false }, true, { min: 1 })).toBe(35);
    expect(setAsItGoes({ text: "35", value: 25, refused: false }, false, { min: 1 })).toBeNull();
    expect(setAsItGoes({ text: "25", value: 25, refused: false }, true, { min: 1 })).toBeNull();
    expect(setAsItGoes({ text: "", value: 25, refused: false }, true, { min: 1 })).toBeNull();
  });

  it("reads only a number as typed: no thousands' comma, no 0x or 0b, no word; an exponent and a decimal comma are read", () => {
    for (const t of ["1,000", "0x10", "0b11", "Infinity", "1 2", "1..2", "e3", ".", "-"]) expect(typedNumber(t), t).toBeNaN();
    expect(typedNumber("1e3")).toBe(1000);
    expect(typedNumber("2,5")).toBe(2.5);
    expect(typedNumber(" \u22123.5 ")).toBe(-3.5);
    expect(typedNumber(".5")).toBe(0.5);
    // (refused, it goes back as any number it does not take does)
    expect(after(25, [{ kind: "typed", text: "1,000" }, { kind: "commit" }], {})).toEqual({ text: "25", value: 25, refused: true });
  });

  it("shows nothing for no number - never NaN - and steps from the least it takes", () => {
    expect(numberDraft(NaN).text).toBe("");
    expect(after(NaN, [{ kind: "commit" }], {}).refused).toBe(false);
    expect(after(NaN, [{ kind: "step", by: 1 }], { min: 4 }).value).toBe(5);
  });

  it("says what it takes", () => {
    expect(rangeSaid({ min: 1, max: 100 })).toBe("From 1 to 100");
    expect(rangeSaid({ min: 0 })).toBe("At least 0");
    expect(rangeSaid({})).toBe("");
    expect(rangeSaid({ min: 1, max: 5000, whole: true })).toBe("A whole number from 1 to 5000");
    expect(rangeSaid({ min: 0, whole: true })).toBe("A whole number, at least 0");
    expect(rangeSaid({ max: 5, whole: true })).toBe("A whole number, at most 5");
    expect(rangeSaid({ whole: true })).toBe("A whole number");
  });

  it("leaves a number that is not whole as it was: Settings' memory jobs may use, in half gigabytes", () => {
    // (as JobSettings gives it: from 0.5 GB, in steps of 0.5, not whole)
    const memory: NumberRange = { min: 0.5, max: 16, step: 0.5 };
    expect(after(12, [{ kind: "typed", text: "2.5" }, { kind: "commit" }], memory)).toEqual({ text: "2.5", value: 2.5, refused: false });
    expect(after(2.5, [{ kind: "step", by: 1 }], memory).value).toBe(3);
    expect(after(12, [{ kind: "typed", text: "2.75" }, { kind: "step", by: 1 }], memory).value).toBe(3.25);
    expect(rangeSaid(memory)).toBe("From 0.5 to 16");
  });

  it("takes a whole number alone where it is one, refusing one with a fraction as one out of range - never cutting it", () => {
    const whole: NumberRange = { min: 1, max: 5000, step: 1, whole: true };
    for (const text of ["12.5", "0.5", "12,5"]) expect(after(200, [{ kind: "typed", text }, { kind: "commit" }], whole)).toEqual({ text: "200", value: 200, refused: true });
    expect(after(200, [{ kind: "typed", text: "12" }, { kind: "commit" }], whole).value).toBe(12);
    expect(after(200, [{ kind: "typed", text: "1e3" }, { kind: "commit" }], whole).value).toBe(1000);
    // (nothing set as it goes from one it does not take)
    expect(setAsItGoes({ text: "12.5", value: 200, refused: false }, true, whole)).toBeNull();
    // (an arrow from one typed with a fraction: the whole number on its side)
    expect(after(200, [{ kind: "typed", text: "12.5" }, { kind: "step", by: 1 }], whole).value).toBe(13);
    expect(after(200, [{ kind: "typed", text: "12.5" }, { kind: "step", by: -1 }], whole).value).toBe(12);
    expect(after(2000, [{ kind: "step", by: 1 }], { min: 10, max: 100000, step: 10, whole: true }).value).toBe(2010);
    // (onto its grid - its least, and each step from it - from one typed off it)
    const steps10: NumberRange = { min: 10, max: 100000, step: 10, whole: true };
    expect(after(2000, [{ kind: "typed", text: "2005.5" }, { kind: "step", by: 1 }], steps10).value).toBe(2010);
    expect(after(2000, [{ kind: "typed", text: "2005.5" }, { kind: "step", by: -1 }], steps10).value).toBe(2000);
    expect(after(2000, [{ kind: "typed", text: "2005" }, { kind: "step", by: 1 }], steps10).value).toBe(2010);
    // (a grid from its least, not from nought: 5, 15, 25 ...)
    const from5: NumberRange = { min: 5, max: 100, step: 10, whole: true };
    expect(after(25, [{ kind: "typed", text: "12.5" }, { kind: "step", by: 1 }], from5).value).toBe(15);
    expect(after(25, [{ kind: "typed", text: "12.5" }, { kind: "step", by: -1 }], from5).value).toBe(5);
    expect(after(2000, [{ kind: "typed", text: "2000" }, { kind: "step", by: -1 }], steps10).value).toBe(1990);
    // (a field that takes fractions keeps them: a temperature)
    expect(after(298, [{ kind: "typed", text: "298.15" }, { kind: "commit" }], { min: 1, step: 1 }).value).toBe(298.15);
  });
});

describe("a number among a role's options", () => {
  const options: Option[] = [{ id: "t", label: "Temperature", type: "number", default: 298.15, min: 0, unit: "K" }];

  it("is Meno's number field in a card and in Settings, never the browser's (no steppers, no refusing an empty field)", () => {
    for (const html of [renderToString(<OptionsForm options={options} values={{ t: 25 }} onChange={() => {}} />), renderToString(<OptionRows options={options} values={{ t: 25 }} onChange={() => {}} />)]) {
      expect(html).not.toContain('type="number"');
      expect(html).toContain('inputMode="decimal"');
      expect(html).toContain('value="25"');
      expect(html).toContain('title="At least 0"');
    }
  });

  it("says a whole number where its option takes one alone", () => {
    const count: Option[] = [{ id: "count", label: "How many", type: "number", default: 200, min: 1, max: 5000, step: 1, whole: true }];
    for (const html of [renderToString(<OptionsForm options={count} values={{ count: 600 }} onChange={() => {}} />), renderToString(<OptionRows options={count} values={{ count: 600 }} onChange={() => {}} />)]) {
      expect(html).toContain('title="A whole number from 1 to 5000"');
      expect(html).toContain('value="600"');
    }
  });
});

describe("a number asked for at once", () => {
  it("is marked as the field asked for, and only it", () => {
    expect(renderToString(<NumberField value={Number.NaN} unsettable autoFocus onChange={() => {}} />)).toContain('data-asked="true"');
    expect(renderToString(<NumberField value={Number.NaN} unsettable onChange={() => {}} />)).not.toContain("data-asked");
  });
  it("is taken with nothing scrolled to it: the card it is in opens as it grows, never jumped in", () => {
    const asked: (FocusOptions | undefined)[] = [];
    askedFocus({ focus: (o) => void asked.push(o) });
    expect(asked).toEqual([{ preventScroll: true }]);
    expect(() => askedFocus(null)).not.toThrow();
  });
});
