/**
 * The words a scheme's conditions are written in beside its reagents: reflux, overnight, then, workup. The one list of them (docs/EDITOR-2D.md,
 * *Quick Add*): one pasted alone is words, not the name of a compound Meno has not (Workspace/chem/fromClipboard), and none typed on an atom
 * is a molecule its letters could spell (./compoundNames `wordOnAtom`: hv, no H and V). No compound's name is among them, known to Meno or not.
 */
const CONDITION_WORDS = new Set(
  (
    // (when, and one after another)
    "overnight o/n o.n. then hour hours day days minutes followed by after before until and or with without under " +
    // (how warm, and under what light)
    "rt r.t. ambient reflux refluxing heat heated heating warm hot cool cooled cooling cold ice bath microwave mw hv light dark irradiation led uv sunlight " +
    // (in what)
    "neat air inert vacuum balloon sealed tube open aq aqueous sat saturated conc dil dilute dry anhydrous wet degassed excess cat catalytic " +
    // (what is done)
    "add addition dropwise portionwise slow slowly stir stirred stirring sonication workup work up quench quenched wash filter filtration extraction evaporation distillation column chromatography recrystallization " +
    // (what comes of it)
    "yield quant quantitative crude isolated recovered conversion racemic one pot step steps"
  ).split(" "),
);

/** Whether a text is one of them, in any case, or several joined by a hyphen or a slash (work-up, one-pot, reflux/overnight), a full stop after it or not (aq.). */
export function isConditionWord(text: string): boolean {
  const t = text.normalize("NFKC").trim().toLowerCase().replace(/\u03bd/g, "v").replace(/[\u2010-\u2015]/g, "-");
  const known = (word: string) => CONDITION_WORDS.has(word) || CONDITION_WORDS.has(word.replace(/\.$/, ""));
  return known(t) || (/[-/]/.test(t) && t.split(/[-/]/).every(known));
}
