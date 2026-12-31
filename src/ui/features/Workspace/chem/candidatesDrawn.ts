/**
 * Where a structure drawn can carry a configuration that sets something (foundation part 13): its atoms and bonds by id. A
 * place is first one of the core's candidates, by shape (lib/chem/perception/stereo/candidates) - a centre its atom; a double
 * bond itself; a run of cumulated double bonds each of its double bonds; a biaryl's axis the drawing states, its bond - and then
 * a unit by Meno's identity: its configuration, as drawn and turned over, or not drawn and given each way, writes two
 * identities. So a neopentane's C, PPh3's P, a sulfone's S and an acetone oxime's C=N, candidates by shape whose two senses are
 * one structure, are none; a meso form's centres and a pseudoasymmetric centre are. Read as identity reads the structure
 * (chem/identityOf `identityInputOf`), its plain hydrogens counted on their atoms. Each place is asked only when it is asked
 * of, once; a centre two of whose groups are alike (lib/chem/identity `groupsAlike`, the one test) sets nothing with no identity
 * asked, and the rest are asked of identity off the drawing thread (chem/identityOff): one not yet answered is offered by its shape, so the menu opens at once.
 * A cage's atom (lib/chem/perception/cages `cageAtoms`) is offered where the CIP labels it as drawn, whatever identity's
 * turning says: camphor's bridgeheads, not quinuclidin-3-ol's C4 nor a bridgehead with no configuration drawn.
 */
import { groupsAlike, waysAt, type IdentityInput, type Place as IdentityPlace } from "../../../../lib/chem/identity";
import type { AlikeTest } from "../../../../lib/chem/perception/stereo/alike";
import { identityKnown } from "./identityOff";
import { candidates } from "../../../../lib/chem/perception/stereo/candidates";
import { cageAtoms } from "../../../../lib/chem/perception/cages";
import { hydrogensFolded, plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import type { Model } from "../store/types";
import { identityInputOf } from "./identityOf";

/** A place of identity's input a configuration can be given at. */
type Place = { kind: "centre"; at: number } | { kind: "bond"; at: number } | { kind: "run"; ends: [number, number]; axis: boolean } | { kind: "biaryl"; atoms: [number, number] };

export function candidatesDrawn(part: Model): { atom: (id: number) => boolean; bond: (id: number) => boolean; axis: (p: number, q: number) => boolean } {
  const { input, bondAt } = identityInputOf(part);
  const folded = plainHydrogenAtoms(input);
  // (each atom of the folded structure, by its place there: its place in identity's input, which is the drawing's order)
  const inputAt: number[] = [];
  input.atoms.forEach((_, i) => folded[i] || inputAt.push(i));
  const g = hydrogensFolded(input);
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const inputBond = new Map(input.bonds.map((b, k) => [pair(b.a, b.b), k]));
  const around: number[][] = input.atoms.map(() => []);
  for (const b of input.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const order = (p: number, q: number) => input.bonds[inputBond.get(pair(p, q)) ?? -1]?.order ?? 0;
  // (the drawing's atom or bond, by id, to the place it is part of)
  const atoms = new Map<number, Place>();
  const bonds = new Map<number, Place>();
  const bondIdOf = new Map<number, number>();
  part.bonds.forEach((b, k) => bondAt[k] >= 0 && bondIdOf.set(bondAt[k], b.id));
  const onBond = (p: number, q: number, place: Place) => {
    const k = inputBond.get(pair(p, q));
    const id = k == null ? undefined : bondIdOf.get(k);
    if (id != null) bonds.set(id, place);
  };
  // (a run's double bonds: from one end along double bonds to the other)
  const along = (from: number, to: number, place: Place) => {
    let at = from;
    let before = -1;
    while (at !== to) {
      const next = around[at].find((n) => n !== before && order(at, n) === 2);
      if (next == null) return;
      onBond(at, next, place);
      before = at;
      at = next;
    }
  };
  for (const c of candidates(g)) {
    if (c.kind === "centre") atoms.set(part.atoms[inputAt[c.at]].id, { kind: "centre", at: inputAt[c.at] });
    else if (c.kind === "bond") {
      const [p, q] = [inputAt[g.bonds[c.at].a], inputAt[g.bonds[c.at].b]];
      onBond(p, q, { kind: "bond", at: inputBond.get(pair(p, q))! });
    } else if (c.kind === "biaryl") {
      const ends: [number, number] = [inputAt[c.atoms[0]], inputAt[c.atoms[1]]];
      onBond(ends[0], ends[1], { kind: "biaryl", atoms: ends });
    } else {
      const ends: [number, number] = [inputAt[c.ends[0]], inputAt[c.ends[1]]];
      along(ends[0], ends[1], { kind: "run", ends, axis: c.kind === "axis" });
    }
  }
  const known = new Map<Place, boolean>();
  // (where two groups at a place are alike - the one test, lib/chem/identity `groupsAlike` - read once, where it is first asked)
  let alikeOf: AlikeTest | null = null;
  const alike = () => (alikeOf ??= groupsAlike(input));
  // (a cage's atom - its configuration tied to the cage's other bridgehead's, so turned alone it makes no structure - is offered
  //  where the CIP labels it as drawn: R, S, r or s; the CIP alone decides there, not identity's turning, the chemistry check's
  //  ruling. Worked out off the drawing thread with the identities; not answered yet, or not in time, offered by its shape)
  let cagedOf: Set<number> | null = null;
  const inCage = (at: number) => (cagedOf ??= cageAtoms(input)).has(at);
  const labelledInCage = (at: number): boolean => {
    if (!input.atoms[at].tetra) return false;
    const said = identityKnown(input, "cage labels");
    return !said || !!said.late || said.text.split(",").includes(String(at));
  };
  const unit = (place: Place | undefined): boolean => {
    if (!place) return false;
    if (!known.has(place)) known.set(place, place.kind === "centre" && inCage(place.at) ? labelledInCage(place.at) : setsSomething(input, place, alike));
    return known.get(place)!;
  };
  // (an axis between two atoms, stated here or not: none where either has two groups alike besides the other - a phenyl's two sides -,
  //  its two senses being one structure)
  const placeOf = new Map(part.atoms.map((a, i) => [a.id, i]));
  const axis = (p: number, q: number): boolean => {
    const [i, j] = [placeOf.get(p), placeOf.get(q)];
    return i != null && j != null && !alike()(i, j) && !alike()(j, i);
  };
  return { atom: (id) => unit(atoms.get(id)), bond: (id) => unit(bonds.get(id)), axis };
}

/**
 * Whether a configuration at `place` sets something: given there as drawn and turned over - or, none drawn, given each way - the
 * structure writes two identities (lib/chem/identity `waysAt`, as its `unitsOf` asks). Where identity's search was not complete two
 * texts may be one structure, so the place is then taken to set something: never the other way.
 */
function setsSomething(input: IdentityInput, place: Place, alike: () => AlikeTest): boolean {
  // (a centre two of whose groups are alike - the structure, with every other configuration as given, maps one onto the other and
  //  keeps the centre: PPh3's P, a neopentane's C - sets nothing, with no identity asked. A pseudoasymmetric centre's two arms, mirror
  //  images, are not alike: asked)
  if (place.kind === "centre" && alike()(place.at)) return false;
  const ways = waysAt(input, asked(place));
  if (ways.length !== 2) return false;
  // (each way's identity off the drawing thread - chem/identityOff, kept per structure: one not yet answered is offered by its
  //  shape, the menu never kept waiting; the next time it opens, as identity says)
  const [a, b] = ways.map((w) => identityKnown(w));
  return !a || !b || a.text !== b.text;
}

/** A place drawn as identity names it (lib/chem/identity `Place`): a run or a biaryl's axis by its two ends. */
function asked(place: Place): IdentityPlace {
  if (place.kind === "centre" || place.kind === "bond") return place;
  if (place.kind === "biaryl") return { kind: "axis", ends: place.atoms };
  return { kind: place.axis ? "axis" : "cumulated", ends: place.ends };
}
