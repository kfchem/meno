import type { Target } from "../types";

/** A file here is its path: known by this folder alone. */
export const pathOf = (file: Target) => file as unknown as string;
export const targetOf = (path: string) => path as unknown as Target;
