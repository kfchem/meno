/**
 * Where the programs installed separately are, as Meno last looked: kept by
 * ./installed, which looks, and read here by what only asks.
 */
import { create } from "zustand";

/** A program installed separately, as it is known: by its plugin and its name there. */
export const programKey = (plugin: string, name: string) => `${plugin}:${name}`;

/** A copy of a program installed separately, as the backend chose it (jobs.rs `Chosen`): where it is; its version, where it says; why it will not do, where it is too old for Meno. */
export type Chosen = { path: string; version?: string; why?: string };

/**
 * Where each program installed separately is, by key: its path, or null
 * where none fit to run is found; unset, not looked for yet - and the copy
 * chosen, as the backend said (`chosen`): its version, and why it will not
 * do, where it is too old.
 */
export const useInstalled = create<{ where: Record<string, string | null>; chosen: Record<string, Chosen | null> }>(() => ({ where: {}, chosen: {} }));

/** Where Meno last found a program installed separately: its path; null, nowhere fit to run; undefined, not looked for yet. */
export const whereIs = (plugin: string, name: string): string | null | undefined => useInstalled.getState().where[programKey(plugin, name)];

/** Why a program installed separately will not do, as Meno last looked: the copy found is too old ("Meno needs Blender 5.0 or later; this one is 4.1"); undefined where it will, or none is found. */
export const tooOld = (plugin: string, name: string): string | undefined => useInstalled.getState().chosen[programKey(plugin, name)]?.why;
