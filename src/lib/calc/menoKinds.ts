import { MENO_KINDS as K } from "../io/kindTold";

/** The kinds Meno reads itself under the readers' contract, by id: named here for the catalog, which only says so; ./menoReads reads each. */
export const MENO_READ_KINDS = [K.rxn.id, K.mol.id, K.sdf.id, K.xyz.id, K.pdb.id, K.cube.id, K.wfx.id] as const;
