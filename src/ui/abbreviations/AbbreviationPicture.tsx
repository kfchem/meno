import { useEffect, useMemo, useRef, useState } from "react";
import { NOMINAL_BOND_LENGTH } from "../../lib/chem/acs";
import { drawnSmiles, picturedStructure } from "../../lib/chem/abbreviationPlace";
import type { GroupStructure } from "../../lib/chem/ligands";
import { styleOf, type StyleChoice } from "../../lib/chem/style";
import { useAppSettings } from "../../lib/settings/appSettings";
import { drawingSvg } from "../features/Workspace/fileActions";
import type { Drawn, Model } from "../features/Workspace/store/types";

/**
 * A structure, laid out by Meno, its groups written by name where Clean-up
 * writes them so: atoms with ids from 1, its bonds as the editor holds them.
 */
function modelOf(s: GroupStructure): Model {
  const placed = picturedStructure(s, NOMINAL_BOND_LENGTH);
  return {
    atoms: placed.atoms.map((a, i) => ({ ...a, id: i + 1, r: 0.9 })),
    bonds: placed.bonds.map((b, k) => ({
      id: placed.atoms.length + k + 1,
      a: b.a1 + 1,
      b: b.a2 + 1,
      order: b.order,
      stereo: b.stereo ?? ("none" as const),
      ...(b.narrow != null ? { narrow: b.narrow + 1 } : {}),
      ...(b.display ? { display: b.display } : {}),
      ...(b.coordination ? { coordination: true } : {}),
      ...(b.quadruple ? { quadruple: true as const } : {}),
      ...(b.endpoints ? { endpoints: b.endpoints.map((e) => e + 1), attach: "all" as const } : {}),
    })),
  };
}

/** The picture as SVG, at its own size made larger and never wider than where it is shown; null for SMILES that does not read. */
function pictureSvg(smiles: string | undefined, structure: GroupStructure | undefined, drawn: Drawn | undefined, scale: number, choice: StyleChoice): string | null {
  let model: Drawn | null = null;
  if (drawn) model = drawn;
  else if (structure) model = modelOf(structure);
  else if (smiles) {
    const read = drawnSmiles(smiles, NOMINAL_BOND_LENGTH);
    if (read) {
      model = {
        atoms: read.atoms.map((a) => ({ ...a, r: 0.9 })),
        bonds: read.bonds.map((b) => ({ ...b, stereo: "none" as const })),
      };
    }
  }
  if (!model) return null;
  const text = drawingSvg(model, { aromaticEnabled: false, aromaticRings: {} }, styleOf(choice));
  return text.replace(/^<svg([^>]*?) width="([\d.e+-]+)" height="([\d.e+-]+)"/, (_m, rest, w, h) =>
    `<svg${rest} width="${Number(w) * scale}" height="${Number(h) * scale}" style="max-width:100%;max-height:100%;height:auto"`,
  );
}

// A list of hundreds (Settings › Dictionary) draws each picture only as it
// comes near the view, a few at a time between the page's own work - those
// in view before those only near it - and keeps it: the list opens at once,
// and again without drawing anything.
const kept = new Map<string, string | null>();
const inView: (() => void)[] = [];
const nearIt: (() => void)[] = [];
let draining = false;
/** How far past the view, in px, a picture is drawn before it is scrolled to. */
const NEAR = 800;

function drawSoon(job: () => void, seen: boolean) {
  (seen ? inView : nearIt).push(job);
  if (!draining) {
    draining = true;
    setTimeout(drain, 0);
  }
}

// (those only near the view each after a frame: those in it are shown first, in a frame of their own)
function drain() {
  const queue = inView.length ? inView : nearIt;
  const until = performance.now() + 8;
  while (queue.length && performance.now() < until) queue.shift()!();
  if (inView.length) setTimeout(drain, 0);
  else if (nearIt.length) afterAFrame(drain);
  else draining = false;
}

function afterAFrame(f: () => void) {
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(f, 0));
  else setTimeout(f, 0);
}

/**
 * The box `el` scrolls in - Settings' page - or null for the window. How
 * near the view a picture is, is measured in it: what that box hides is
 * out of view however far past the window one looks, and with the window's
 * margin alone each picture was drawn only once it was in view, every row
 * scrolled to showing its boxes empty first. (Found once for each box the
 * pictures are in: hundreds share a few.)
 */
const scroller = new WeakMap<Element, Element | null>();
function scrollsIn(el: Element): Element | null {
  const p = el.parentElement;
  if (!p) return null;
  let found = scroller.get(p);
  if (found === undefined) {
    const { overflowY } = getComputedStyle(p);
    found = overflowY === "auto" || overflowY === "scroll" ? p : scrollsIn(p);
    scroller.set(p, found);
  }
  return found;
}

/** Whether a picture seen near the view is in it: the box it was seen in, less the margin it was looked for in. */
function inTheView(e: IntersectionObserverEntry): boolean {
  const view = e.rootBounds;
  if (!view) return true;
  const r = e.boundingClientRect;
  return r.bottom > view.top + NEAR && r.top < view.bottom - NEAR && r.right > view.left + NEAR && r.left < view.right - NEAR;
}

/**
 * What an abbreviation stands for, drawn by Meno in the application's
 * drawing style - from its SMILES, a "*" where it is attached, or as a
 * structure made for it (a ligand bound to M; a reagent, its stereocentres
 * wedged; `of` makes it only when it is drawn) - or, `drawn`, a drawing as
 * it is laid, a template's - or nothing, for SMILES that does not read;
 * `style`, where one is given, is the style it is drawn in instead. `scale`
 * enlarges the picture from the style's own size. Given a `keep` key, it is
 * drawn when it comes near the view, and kept under that key.
 */
export default function AbbreviationPicture({
  smiles,
  structure,
  of,
  drawn,
  style,
  keep,
  scale = 1.5,
  className,
}: {
  smiles?: string;
  structure?: GroupStructure;
  of?: () => GroupStructure;
  drawn?: Drawn;
  style?: StyleChoice;
  keep?: string;
  scale?: number;
  className?: string;
}) {
  const chosen = useAppSettings((s) => s.drawingStyle);
  const choice = style ?? chosen;
  const key = keep ? `${keep}|${scale}|${JSON.stringify(choice)}` : null;
  const now = useMemo(
    () => (key ? undefined : pictureSvg(smiles, structure ?? of?.(), drawn, scale, choice)),
    // (`of` makes the same structure each time: what it is of is in the key, or in `smiles`/`structure`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, smiles, structure, drawn, scale, choice],
  );
  const [later, setLater] = useState<string | null | undefined>(() => (key ? kept.get(key) : undefined));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!key) return;
    if (kept.has(key)) {
      setLater(kept.get(key));
      return;
    }
    setLater(undefined);
    let gone = false;
    const draw = (seen: boolean) =>
      drawSoon(() => {
        if (gone) return;
        if (!kept.has(key)) kept.set(key, pictureSvg(smiles, structure ?? of?.(), drawn, scale, choice));
        setLater(kept.get(key));
      }, seen);
    if (typeof IntersectionObserver === "undefined" || !box.current) {
      draw(true);
      return () => void (gone = true);
    }
    const near = new IntersectionObserver(
      (entries) => {
        const e = entries.find((x) => x.isIntersecting);
        if (!e) return;
        near.disconnect();
        draw(inTheView(e));
      },
      { root: scrollsIn(box.current), rootMargin: `${NEAR}px` },
    );
    near.observe(box.current);
    return () => {
      gone = true;
      near.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const svg = key ? later : now;
  if (!key && !svg) return null;
  return <div ref={box} className={className} {...(svg ? { dangerouslySetInnerHTML: { __html: svg } } : {})} />;
}
