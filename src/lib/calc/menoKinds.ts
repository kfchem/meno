/** The kinds Meno reads itself under the readers' contract, by id: named here for the catalog, which only says so; ./menoReads reads each. */
export const MENO_READ_KINDS = ["rxn", "mol", "sdf", "xyz", "pdb", "cube", "wfx"] as const;
