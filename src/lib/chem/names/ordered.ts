/** Lists of numbers as the rules compare them: the one lower at the first difference first, one that ends before the other before it. */
export function order(p: readonly number[], q: readonly number[]): number {
  for (let i = 0; i < Math.min(p.length, q.length); i++) if (p[i] !== q[i]) return p[i] - q[i];
  return p.length - q.length;
}
/** Several such lists, each asked where those before it are alike. */
export const inOrder = (p: readonly number[][], q: readonly number[][]): number => p.reduce((n, x, i) => n || order(x, q[i]), 0);
export const sorted = (p: readonly number[]): number[] => p.slice().sort((a, b) => a - b);
