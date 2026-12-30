/**
 * Random numbers that anyone can make again: the counter-based generator Philox4x32-10 (J. K. Salmon, M. A. Moraes, R. O. Dror,
 * D. E. Shaw, "Parallel Random Numbers: As Easy as 1, 2, 3", Proceedings of SC '11, 2011, article 16). It has no state to carry from
 * one number to the next: four 32-bit words out are a function of a counter of four words and a key of two. So each try has a stream
 * of its own - the key its seed and its draw, the counter its index and how far it has gone - and the tries come out the same however
 * they are dealt out to workers, and in whatever order.
 */

/** The multiplier of the first and of the third counter word, and what each key word grows by from round to round. */
const [M0, M1, W0, W1] = [0xd2511f53, 0xcd9e8d57, 0x9e3779b9, 0xbb67ae85];
const ROUNDS = 10;

/** The high 32 bits of a x b, both 32-bit and unsigned: worked out in halves of 16 bits, each product exact in a double. */
function high(a: number, b: number): number {
  const [a0, a1, b0, b1] = [a & 0xffff, a >>> 16, b & 0xffff, b >>> 16];
  const low = a0 * b0;
  const mid = a1 * b0 + (low >>> 16);
  const mid2 = a0 * b1 + (mid % 0x10000);
  return (a1 * b1 + Math.floor(mid / 0x10000) + Math.floor(mid2 / 0x10000)) >>> 0;
}

/** Philox4x32-10: the four words that `counter` and `key` give. */
export function philox(counter: readonly [number, number, number, number], key: readonly [number, number]): [number, number, number, number] {
  let [c0, c1, c2, c3] = counter.map((x) => x >>> 0);
  let [k0, k1] = key.map((x) => x >>> 0);
  for (let round = 0; round < ROUNDS; round++) {
    const [h0, l0, h1, l1] = [high(M0, c0), Math.imul(M0, c0) >>> 0, high(M1, c2), Math.imul(M1, c2) >>> 0];
    [c0, c1, c2, c3] = [(h1 ^ c1 ^ k0) >>> 0, l1, (h0 ^ c3 ^ k1) >>> 0, l0];
    k0 = (k0 + W0) >>> 0;
    k1 = (k1 + W1) >>> 0;
  }
  return [c0, c1, c2, c3];
}

/** The next number of a stream, from 0 up to but not 1. */
export type Random = () => number;

/** The stream of try `index` of `draw` from `seed`: each number of the 2^32 a word can be, over 2^32. */
export function streamOf(seed: number, draw: number, index: number): Random {
  let [block, at] = [0, 4];
  let words: readonly number[] = [];
  return () => {
    if (at === 4) {
      words = philox([block++, index, 0, 0], [seed, draw]);
      at = 0;
    }
    return words[at++] / 0x100000000;
  };
}
