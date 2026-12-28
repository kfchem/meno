/** Imaginary frequencies in plain words, as a molecule is marked with them: "1 imaginary frequency, 391.3i cm⁻¹". */
export function imaginaryWords(cm: readonly number[]): string {
  return `${cm.length} imaginary frequenc${cm.length === 1 ? "y" : "ies"}, ${cm.map((f) => `${Math.abs(f).toFixed(1)}i`).join(", ")} cm⁻¹`;
}
