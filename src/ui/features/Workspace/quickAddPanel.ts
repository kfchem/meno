/** What is open below Quick Add's first row (./QuickAdd): nothing, the calculations, the SMILES field, or a group's row - *Scheme*'s with the orbitals' row under it, or without. */
export type QuickPanel = "none" | "calculations" | "smiles" | "scheme" | "orbitals" | "marks" | "projections";

/** Whether the row of `id` shows, with `open` below the first: the orbitals' opens under *Scheme*'s, which stays. */
export const panelShows = (open: QuickPanel, id: QuickPanel): boolean => open === id || (open === "orbitals" && id === "scheme");

/** What is open below the row once `id`'s button is pressed: its own, or none where it showed already - one at a time; the orbitals' shut, *Scheme*'s that it is under. */
export const toggledPanel = (open: QuickPanel, id: QuickPanel): QuickPanel => (!panelShows(open, id) ? id : id === "orbitals" ? "scheme" : "none");

/**
 * Whether Quick Add's Calculations rows are made, with `open` below its row now and `made` whether they were: from the first
 * time Calculations is open - not as Quick Add opens shut on them - and kept from then on, so that they ease shut whole.
 */
export const calcMadeWith = (open: QuickPanel, made: boolean): boolean => made || open === "calculations";
