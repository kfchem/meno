import type { SavedData } from "./index";

/**
 * Data of version 0.1.37 with values worked out of structures, or steps that ran, said to hold some (`valuesToRead`): that version read
 * some structures otherwise than this one does, and what it kept of them is asked of as the data is opened (utils/valuesReadAnew,
 * workflow/flow `keysOfEarlierForm`). Nothing else in the data changes. The mark is never saved.
 */
export function valuesToRead(data: SavedData): SavedData {
  const flow = data.flow as { sets?: unknown; steps?: unknown } | undefined;
  return [data.sets, data.steps, flow?.sets, flow?.steps].some((l) => Array.isArray(l) && l.length > 0) ? { ...data, valuesToRead: true } : data;
}
