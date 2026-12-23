// What text a plugin that looks names up takes, as its manifest declares it (./accepts; docs/PLUGINS.md, *Roles*): each text's kinds
// of character, read in their compatibility form; which declarations it fits; the small part of the syntax of regular expressions a
// pattern is read in, matched as the browser's own engine matches it; and what Settings says of each.
import { describe, expect, it } from "vitest";
import { acceptsOf, acceptsSaid, characterKindsOf, fits, patternFits, patternRead, PATTERN_MOST, type AcceptsDecl } from "./accepts";

/** The kinds of a text, sorted, and "other" where it holds a letter of none. */
const kinds = (t: string) => {
  const { kinds: ks, other } = characterKindsOf(t);
  return [...[...ks].sort(), ...(other ? ["other"] : [])];
};

/** English names, as a plugin of them declares them. */
const ENGLISH: AcceptsDecl = { characters: ["latin", "greek", "digits"] };
/** Japanese names: kana or kanji in them, Latin letters, Greek letters and digits alongside. */
const JAPANESE: AcceptsDecl = { characters: ["kana", "kanji"], alongside: ["latin", "greek", "digits"] };
/** A CAS registry number's form. */
const CAS: AcceptsDecl = { pattern: "\\d{2,7}-\\d{2}-\\d" };

describe("the kinds of character a text is written in", () => {
  it("are its letters' and digits' scripts, each in its compatibility form, punctuation and spaces of none", () => {
    expect(kinds("aspirin")).toEqual(["latin"]);
    expect(kinds("1,2-dichloroethane")).toEqual(["digits", "latin"]);
    expect(kinds("α-tocopherol")).toEqual(["greek", "latin"]);
    expect(kinds("アスピリン")).toEqual(["kana"]);
    expect(kinds("アセチルサリチル酸")).toEqual(["kana", "kanji"]);
    expect(kinds("酢酸エチル")).toEqual(["kana", "kanji"]);
    expect(kinds("ぶどう糖")).toEqual(["kana", "kanji"]);
    expect(kinds("аспирин")).toEqual(["cyrillic"]);
    expect(kinds("아스피린")).toEqual(["hangul"]);
    expect(kinds("50-78-2")).toEqual(["digits"]);
    // (the long-vowel mark kana, the repeat mark kanji - each a letter of its script's; the middle dot no letter)
    expect(kinds("ビタミン・コーヒー")).toEqual(["kana"]);
    expect(kinds("時々")).toEqual(["kanji"]);
    // (full-width Latin letters and digits, half-width kana, the micro sign and a superscript digit: as their compatibility forms)
    expect(kinds("ＡＢＣ１２３")).toEqual(["digits", "latin"]);
    expect(kinds("ｱｽﾋﾟﾘﾝ")).toEqual(["kana"]);
    expect(kinds("µ")).toEqual(["greek"]);
    expect(kinds("²")).toEqual(["digits"]);
    // (a script no plugin can declare; and a text of no letter)
    expect(kinds("أسبرين")).toEqual(["other"]);
    expect(kinds("(+)-[]")).toEqual([]);
    expect(kinds("")).toEqual([]);
  });
});

describe("whether a plugin is asked a text", () => {
  it("is asked every text it fits - its letters and digits each of a kind it declares, one of its characters at least", () => {
    for (const t of ["aspirin", "2-butanol", "α-tocopherol", "(R)-carvone", "Ｎ，Ｎ-dimethylformamide", "50-78-2", "  caffeine  "]) expect(fits(t, ENGLISH), t).toBe(true);
    for (const t of ["アスピリン", "ビタミンC", "aspirinアスピリン", "аспирин", "아스피린", "أسبرين", "(+)-", "", "   "]) expect(fits(t, ENGLISH), t).toBe(false);
    for (const t of ["アスピリン", "アセチルサリチル酸", "ビタミンC", "2-ブタノール", "β-カロテン", "ｱｽﾋﾟﾘﾝ", "L-アスコルビン酸"]) expect(fits(t, JAPANESE), t).toBe(true);
    // (Latin letters, Greek letters and digits alone are no Japanese name: alongside, never alone)
    for (const t of ["aspirin", "2-butanol", "α", "50-78-2", "아스피린", ""]) expect(fits(t, JAPANESE), t).toBe(false);
    // (a letter of a script that is no kind here, beside its own: never its name)
    expect(fits("aspirin أ", ENGLISH)).toBe(false);
    expect(fits("アスピリンก", JAPANESE)).toBe(false);
  });

  it("is asked every text where it declares nothing - an empty one never", () => {
    for (const t of ["aspirin", "アスピリン", "أسبرين", "(+)-", "50-78-2"]) expect(fits(t, undefined), t).toBe(true);
    for (const t of ["", "  "]) expect(fits(t, undefined), JSON.stringify(t)).toBe(false);
  });

  it("is asked a text of its pattern's form, whole; with characters too, a text that fits both", () => {
    expect(["50-78-2", "7732-18-5", "1234567-12-3"].map((t) => fits(t, CAS))).toEqual([true, true, true]);
    expect(["5-78-2", "50-78-22", "12345678-12-3", "50-78-2 ", "x50-78-2", "aspirin"].map((t) => fits(t, CAS))).toEqual([false, false, false, true, false, false]);
    const both: AcceptsDecl = { characters: ["latin"], pattern: "[a-z]+" };
    expect(["aspirin", "Aspirin", "2-butanol"].map((t) => fits(t, both))).toEqual([true, false, false]);
  });

  it("is asked nothing where none of the kinds it declares is one this Meno knows", () => {
    const later = acceptsOf({ characters: ["runic"] })!;
    expect(later).toEqual({ characters: [] });
    for (const t of ["aspirin", "アスピリン", "ᚠᚢᚦ"]) expect(fits(t, later), t).toBe(false);
  });
});

describe("a declaration, as a manifest gives it", () => {
  it("is taken where it is as Meno reads one, a kind it does not know left out", () => {
    expect(acceptsOf({ characters: ["latin", "greek", "digits"] })).toEqual(ENGLISH);
    expect(acceptsOf({ characters: ["kana", "kanji"], alongside: ["latin", "greek", "digits"] })).toEqual(JAPANESE);
    expect(acceptsOf({ characters: ["latin", "runic", "latin"] })).toEqual({ characters: ["latin"] });
    // (a kind alongside that is one of its characters already: a character)
    expect(acceptsOf({ characters: ["kana"], alongside: ["kana", "digits"] })).toEqual({ characters: ["kana"], alongside: ["digits"] });
    expect(acceptsOf({ characters: ["kana"], alongside: ["runic"] })).toEqual({ characters: ["kana"] });
    expect(acceptsOf({ pattern: "\\d{2,7}-\\d{2}-\\d" })).toEqual(CAS);
    expect(acceptsOf({ characters: ["latin"], pattern: "[a-z]+" })).toEqual({ characters: ["latin"], pattern: "[a-z]+" });
  });

  it("is amiss - and so none - where it is anything else", () => {
    for (const v of [
      null,
      "latin",
      ["latin"],
      {},
      { characters: [] },
      { characters: "latin" },
      { characters: ["latin", 3] },
      { characters: Array.from({ length: 21 }, () => "latin") },
      { alongside: ["latin"] },
      { characters: ["kana"], alongside: [] },
      { characters: ["kana"], alongside: "latin" },
      { pattern: "" },
      { pattern: 3 },
      { pattern: "(a)+" },
      { characters: ["latin"], pattern: "a|b" },
    ])
      expect(acceptsOf(v), JSON.stringify(v)).toBeNull();
  });
});

describe("a pattern", () => {
  it("is read only in its small part of the syntax: no group, no choice, no anchor, no lazy or doubled quantifier, no escape it does not know", () => {
    for (const p of ["\\d{2,7}-\\d{2}-\\d", "[A-Z]{2}\\d+", "[^.]+\\.[a-z]?", "a*b+c?.{3}", "[\\d\\-]+", "[-a]", "[a-]", "\\s*\\(\\+\\)", "x{2,}", "ア+", "[ぁ-ゖ]+"])
      expect(patternRead(p), p).not.toBeNull();
    for (const p of ["", "(a)", "(?:a)+", "a|b", "^a", "a$", "a+?", "a**", "a{2}{3}", "a{3,2}", "a{0}", "a{1001}", "a{,3}", "\\w+", "\\b", "\\1", "[]", "[z-a]", "[\\d-z]", "[a", "a]", "{2}", "+a", "a\\", "x".repeat(PATTERN_MOST + 1)])
      expect(patternRead(p), p).toBeNull();
  });

  it("matches a whole text as the browser's own engine does, on every pattern and text tried", () => {
    const patterns = ["\\d{2,7}-\\d{2}-\\d", "[A-Z]{2}\\d+", "[^.]+\\.[a-z]?", "a*b+c?.{3}", "[\\d\\-]+", "[-a]", "x{2,}", "a*a*a*a*b", ".*.*x", "[a-c]{2,3}[c-e]{1,2}", "\\s*\\(\\+\\)", "ア+[ぁ-ゖ]?"];
    const texts = ["", "50-78-2", "7732-18-5", "AB12", "ab12", "file.x", "file.", "file", "abbcxyz", "bbb123", "1-2-3", "-", "a", "aa", "xx", "xxx", "aaab", "aaaa", "x", "abx", "abcd", "abcde", "acce", " (+)", "(+)", "アア", "アアぁ", "ア"];
    let tried = 0;
    for (const p of patterns) {
      const items = patternRead(p)!;
      const engine = new RegExp(`^(?:${p})$`, "u");
      for (const t of texts) {
        expect(patternFits(items, t), `${p} ${JSON.stringify(t)}`).toBe(engine.test(t));
        tried += 1;
      }
    }
    expect(tried).toBe(12 * 28);
  });

  it("is matched in work that grows only with the text, where the engine's own would go back and forth", () => {
    // (a* five times over, then b: past 10^10 ways a backtracking engine may try on a text of a's with no b - here one pass a part)
    const parts = patternRead("a*a*a*a*a*b")!;
    const t = "a".repeat(5000);
    // (counted, not timed: each time a part is asked of a character - one time past a pass of every part is an error at once, as a
    //  search that goes back and forth would not come to its end)
    let asked = 0;
    const once = (text: string) => {
      asked = 0;
      const most = parts.length * text.length;
      const items = parts.map((p) => ({
        ...p,
        fits: (ch: string) => {
          if (++asked > most) throw new Error("a character asked of a part a second time");
          return p.fits(ch);
        },
      }));
      return patternFits(items, text);
    };
    expect(once(t)).toBe(false);
    expect(asked).toBeGreaterThan(0);
    expect(once(`${t}b`)).toBe(true);
    expect(asked).toBeGreaterThan(0);
  });
});

describe("what Settings says a plugin takes", () => {
  it("names its kinds of character, and that it has a form of its own, never the pattern itself", () => {
    expect(acceptsSaid(undefined)).toBe("Any name");
    expect(acceptsSaid(ENGLISH)).toBe("Names in Latin letters, Greek letters and digits");
    expect(acceptsSaid(JAPANESE)).toBe("Names with kana or kanji, and perhaps Latin letters, Greek letters or digits");
    expect(acceptsSaid({ characters: ["hangul"] })).toBe("Names in Hangul");
    expect(acceptsSaid(CAS)).toBe("Names of a form of its own");
    expect(acceptsSaid({ characters: ["latin"], pattern: "[a-z]+" })).toBe("Names in Latin letters, of a form of its own");
    expect(acceptsSaid({ characters: [] })).toBe("None: its names are in characters this Meno does not know");
  });
});
