/**
 * What a chemist writes for the properties whose names in the files are a
 * program's keys (docs/WORKFLOWS.md, *Descriptors*): a table's heads, and
 * the names a Filter says there are. The key is what is kept in a file and
 * what a step reads; one of either is read as the other (`lib/nodes/filter`).
 */
const HEADS: Readonly<Record<string, string>> = {
  mw: "MW",
  logp: "logP",
  tpsa: "TPSA",
  hbd: "H-bond donors",
  hba: "H-bond acceptors",
  rotatable: "rotatable bonds",
};

/** A property's name as a chemist writes it: "logP" for "logp"; any other as it is. */
export const propertyHead = (name: string): string => (Object.prototype.hasOwnProperty.call(HEADS, name) ? HEADS[name] : name);

/** Whether a name typed, key or head and whatever its capitals, is a number the Descriptors step works out: what a Filter without it says to put before it. */
export const givenByDescriptors = (typed: string): boolean => Object.entries(HEADS).some(([key, head]) => [key, head.toLowerCase()].includes(typed.toLowerCase()));
