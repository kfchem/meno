import { useCallback, useRef, useState } from "react";
import type { Molecule } from "../../../../lib/chem/molecule";
import { valuesOf } from "../../../../lib/options";
import { roleOptionsRole } from "../../../../lib/plugins/roles";
import { chemWorker, rolePlugin } from "../../../../lib/roles/worker";
import type { ChemClient } from "../../../../lib/roles/client";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { sayOfWorkspace } from "../../../notices";
import type { EditorState, Model } from "../store/types";
import type { CycleStep } from "../utils/cycles";
import { linkOf, signatureOf } from "../utils/drawnLink";
import { stereoAsked } from "./asked3d";
import { keptMap, mapMadeSaid, noMapSaid, partialSaid, reactionOf, sideOfMolecule, type Side3D } from "./atomMap";
import { stepStands } from "./cycleMaps";
import { part } from "../parts/registry";
import { cleaningThere } from "./cleaningAsked";
import { bareAtomsOf, blocksOf } from "./blocks3d";
import { mapAtoms, MappingStopped } from "./mapAtoms";

type Store = { getState: () => EditorState };

/** A mapping under way: the arrow it is for (-1: structures on the page, chem/structureMaps); whether its structures are being made in 3D or mapped; since when, and how many searches it has made. */
export type Mapping = { arrowId: number; phase: "3d" | "map"; since: number; searches: number };

/** The arrow a mapping between structures on the page is under way for: none. */
const ON_THE_PAGE = -1;

/** A map to make between structures on the page: those before, onto those after - on the arrow of a catalytic cycle, that cycle's, by its id. */
export type MapToMake = CycleStep & { cycle?: number };

/**
 * A drawn reaction's atom map made (docs/ATOM-MAPPING.md, *On a drawn
 * scheme*): its structures in 3D - the molecules in 3D made from them where
 * they are still theirs, else made now, one conformer each, every hydrogen
 * an atom; a lone ion as it stands - mapped off the drawing's thread, which
 * says how far it has got and can be stopped; and kept on the arrow, what it
 * shows put on the drawing, as one undo step.
 */
export function useAtomMaps(
  store: Store,
  setChemError: (e: string | null) => void,
  /** Said of atoms, and of an arrow: gone with them (utils/tiedSaying). None given, said as anything else is. */
  sayAbout: (text: string, atoms: Iterable<number>) => void = setChemError,
  sayAboutThing: (text: string, id: number, among: "arrows") => void = setChemError,
  /** The workspace's tab, whose notices they are, whatever is in front as a map comes: none given, the one in front. */
  tab?: string,
) {
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const sideOf = useCallback(async (model: Model, pieces: number[][], signal: AbortSignal): Promise<Side3D[]> => {
    const ids = pieces.flat();
    const st = store.getState();
    const out: Side3D[] = [];
    const blocks = blocksOf(model, ids);
    let chem: ChemClient | null = null;
    for (const block of blocks) {
      // (a molecule in 3D made from the structure, and still its: as it stands, the conformer shown)
      const atoms = new Set(block.atoms);
      const made = st.molecules3d.find(
        (m) => linkOf(m, model) === "live" && m.drawnFrom!.filter((id) => id != null).length === atoms.size && m.drawnFrom!.every((id) => id == null || atoms.has(id)),
      );
      if (made) {
        out.push(sideOfMolecule(made, st.frames3d[made.id] ?? 0));
        continue;
      }
      chem ??= (await chemWorker("conformers")).asking({ signal });
      const declared = rolePlugin("conformers")?.roleOptions.conformers ?? [];
      const options = valuesOf(declared, useAppSettings.getState().options[roleOptionsRole("conformers")]);
      const making = part("cleaning") ?? (await cleaningThere());
      const [c] = await making.conformersOnPage(chem, stereoAsked(signal), block, "one", options, useAppSettings.getState());
      if (!c) throw new Error("A structure of the reaction has no 3D structure.");
      const m = making.moleculeOf(c, block);
      out.push({ molecule: { atoms: m.atoms, bonds: m.bonds }, drawnFrom: m.drawnFrom ?? [] });
    }
    // (a lone ion - Cl-, Na+ - an atom alone in 3D)
    for (const a of bareAtomsOf(model, ids)) {
      out.push({ molecule: { atoms: [{ el: a.el, x: 0, y: 0, z: 0, ...(a.charge ? { charge: a.charge } : {}) }], bonds: [] }, drawnFrom: [a.id] });
    }
    return out;
  }, [store]);

  const makeAtomMap = useCallback(
    async (arrowId: number) => {
      const st = store.getState();
      const arrow = st.arrows.find((a) => a.id === arrowId);
      if (!arrow) return;
      // (an arrow that means no reaction - crossed out, retrosynthetic, headless, two-headed - is mapped by no route)
      const noMap = noMapSaid(arrow);
      if (noMap) {
        sayAboutThing(noMap, arrowId, "arrows");
        return;
      }
      const model = st.model;
      const read = reactionOf(model, arrow, st.pluses, st.arrows, st.cycles);
      const { reactants, products, left, either, doubted } = read;
      if (!reactants.length || !products.length) {
        sayAboutThing("An atom map is made for a reaction drawn with what reacts before its arrow and what it gives after it.", arrowId, "arrows");
        return;
      }
      setChemError(null);
      const ids = [...reactants.flat(), ...products.flat()];
      const drawnAs = signatureOf(model, ids);
      setMapping({ arrowId, phase: "3d", since: Date.now(), searches: 0 });
      // (stopped while its structures are made in 3D: what the plugin was asked for them let go of - the worker on
      // it stopped, started afresh for what else waits on it - and nothing goes on)
      let stopped = false;
      const stop = new AbortController();
      stopRef.current = () => {
        stopped = true;
        stop.abort();
      };
      try {
        const rs = await sideOf(model, reactants, stop.signal);
        const ps = await sideOf(model, products, stop.signal);
        if (stopped) throw new MappingStopped();
        setMapping((m) => (m && m.arrowId === arrowId ? { ...m, phase: "map", since: Date.now() } : m));
        const job = mapAtoms(
          rs.map((s) => s.molecule as Molecule),
          ps.map((s) => s.molecule as Molecule),
          (searches) => setMapping((m) => (m && m.arrowId === arrowId ? { ...m, searches } : m)),
        );
        stopRef.current = job.stop;
        const result = await job.result;
        if ("error" in result) throw new Error(result.message);
        // (the structures changed meanwhile - an undo took them away - nothing is kept)
        const now = store.getState();
        if (signatureOf(now.model, ids) !== drawnAs || !now.arrows.some((a) => a.id === arrowId)) {
          setChemError("The reaction changed while its atoms were being mapped, so no map was kept.");
          return;
        }
        const kept = keptMap(now.model, result, rs, ps, [...left, ...either].flat(), doubted.flat());
        now.setAtomMap(arrowId, kept);
        const said = mapMadeSaid(model, read, kept);
        if (said) sayOfWorkspace({ id: "atom-map", title: "Atom map", text: said }, tab, store);
      } catch (e: unknown) {
        if (!(e instanceof MappingStopped) && !stopped) sayAboutThing(`No atom map could be made: ${e instanceof Error ? e.message : String(e)}`, arrowId, "arrows");
      } finally {
        stopRef.current = null;
        setMapping(null);
      }
    },
    [store, setChemError, sayAboutThing, sideOf, tab],
  );

  /**
   * Atom maps between structures on the page (chem/structureMaps): of each of
   * `maps`, its After's structures mapped onto its Before's, each given by
   * its drawn atoms' ids - as a reaction is mapped (`mapAtoms`), each in 3D.
   * A structure of one between structures with no molecule in 3D of its own
   * yet is given one first, on the page beside it (`place3d`), so that the
   * map's numbers are seen there too; one on a cycle's arrow puts nothing on
   * the page, as a reaction arrow's does not. Kept, all as one step - in the
   * place of the maps `replacing` (by id), where they are made again.
   */
  const makeStructureMaps = useCallback(
    async (maps: readonly MapToMake[], place3d: (ids: number[], signal: AbortSignal) => Promise<void>, replacing: readonly number[] = []) => {
      if (!maps.length || maps.some((m) => !m.before.flat().length || !m.after.flat().length)) return;
      setChemError(null);
      const ids = [...new Set(maps.flatMap((m) => [...m.before, ...m.after].flat()))];
      setMapping({ arrowId: ON_THE_PAGE, phase: "3d", since: Date.now(), searches: 0 });
      let stopped = false;
      const stop = new AbortController();
      stopRef.current = () => {
        stopped = true;
        stop.abort();
      };
      try {
        // (each structure in 3D on the page, where it has none: made as "3D structure" makes it, one conformer)
        for (const structure of maps.flatMap((m) => (m.cycle == null ? [...m.before, ...m.after] : []))) {
          const st = store.getState();
          const atoms = new Set(structure);
          const has = st.molecules3d.some((m) => linkOf(m, st.model) === "live" && m.drawnFrom!.some((id) => id != null && atoms.has(id)));
          if (!has) await place3d(structure, stop.signal);
          if (stopped) throw new MappingStopped();
        }
        const model = store.getState().model;
        const drawnAs = signatureOf(model, ids);
        // (a structure on two sides - one Before onto several Afters - made in 3D once, so that its copies are one geometry)
        const sides = new Map<string, Side3D[]>();
        const side = async (pieces: number[][]) => {
          const key = pieces.flat().join();
          const made = sides.get(key) ?? (await sideOf(model, pieces, stop.signal));
          sides.set(key, made);
          return made;
        };
        const made: ReturnType<typeof keptMap>[] = [];
        for (const { before, after } of maps) {
          const rs = await side(before);
          if (!made.length) setMapping((m) => (m && m.arrowId === ON_THE_PAGE ? { ...m, phase: "map", since: Date.now() } : m));
          if (stopped) throw new MappingStopped();
          const ps = await side(after);
          const job = mapAtoms(
            rs.map((s) => s.molecule as Molecule),
            ps.map((s) => s.molecule as Molecule),
            (searches) => setMapping((m) => (m && m.arrowId === ON_THE_PAGE ? { ...m, searches } : m)),
          );
          stopRef.current = job.stop;
          const result = await job.result;
          if ("error" in result) throw new Error(result.message);
          made.push(keptMap(model, result, rs, ps));
        }
        // (the structures changed meanwhile - an undo took them away - nothing is kept)
        const now = store.getState();
        if (signatureOf(now.model, ids) !== drawnAs) {
          setChemError("The structures changed while their atoms were being mapped, so no map was kept.");
          return;
        }
        // (a cycle turned round meanwhile, taken away, or its structures moved off it: the step mapped is no arrow's now)
        if (maps.some((m) => m.cycle != null && !stepStands(now, m.cycle, m))) {
          setChemError("The cycle changed while the atoms of its step were being mapped, so no map was kept.");
          return;
        }
        now.addStructureMaps(made, replacing, maps.map((m) => m.cycle));
        // (each map's drawn atoms without a counterpart: on the page Before and After, a cycle's step its reactants and products)
        const partial = new Set(made.flatMap((k, i) => partialSaid(k, maps[i].cycle == null ? ["Before", "After"] : ["the reactants", "the products"]) ?? []));
        if (partial.size) sayOfWorkspace({ id: "atom-map", title: "Atom map", text: [...partial].join(" ") }, tab, store);
      } catch (e: unknown) {
        if (!(e instanceof MappingStopped) && !stopped) sayAbout(`No atom map could be made: ${e instanceof Error ? e.message : String(e)}`, ids);
      } finally {
        stopRef.current = null;
        setMapping(null);
      }
    },
    [store, setChemError, sayAbout, sideOf, tab],
  );

  const stopMapping = useCallback(() => stopRef.current?.(), []);

  return { mapping, makeAtomMap, makeStructureMaps, stopMapping };
}
