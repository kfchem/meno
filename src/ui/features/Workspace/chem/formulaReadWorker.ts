/** Larger molecules in 3D read as formulas in a worker of its own (./formulaReadOff): one a message, answered by its id. */
import { formulaRead, type FormulaAsked } from "./formulaRead";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; asked: FormulaAsked }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, asked } = e.data;
  try {
    scope.postMessage({ id, ok: true, formula: formulaRead(...asked) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
