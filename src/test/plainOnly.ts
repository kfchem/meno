/**
 * A platform (lib/platform) held to what may cross to a shell: every call's
 * arguments and answer go through a round trip as JSON, bytes as bytes, and
 * the answer comes a tick later. What is not plain data - a map, a date, an
 * object of a class, a function that is no listener - or an answer given at
 * once throws, with where it was. Each part's tests run once through it.
 * What is no call but plain data, known at once (lib/platform/types
 * `Plugins.computer`), crosses the same.
 */
import type { Platform } from "../lib/platform";

/** What never leaves the page by its nature: a file of the clipboard's, the window itself. */
const LEFT_OUT: ReadonlySet<string> = new Set<keyof Platform>(["clipboard", "window"]);

const tick = () => new Promise<void>((done) => setTimeout(done, 0));

/** `value` as it comes out on the other side; throws where it cannot cross. */
export function crossed(value: unknown, where: string): unknown {
  const bytes: (Uint8Array | ArrayBuffer)[] = [];
  const out = (v: unknown, at: string): unknown => {
    if (v === null || typeof v === "boolean" || typeof v === "string") return v;
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (v instanceof Uint8Array || v instanceof ArrayBuffer) return { "bytes of": bytes.push(v.slice()) - 1 };
    if (Array.isArray(v)) return v.map((x, i) => out(x, `${at}[${i}]`));
    if (typeof v === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(v)))
      return Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (x === undefined ? [] : [[k, out(x, `${at}.${k}`)]])));
    throw new Error(`${at} is no plain data: ${Object.prototype.toString.call(v)} ${String(v)}`);
  };
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(out(value, where)), (_, v) => (v && typeof v === "object" && "bytes of" in v ? bytes[v["bytes of"]] : v));
}

export function plainOnly(p: Platform): Platform {
  const part = (name: string, of: unknown): unknown => {
    if (!of || LEFT_OUT.has(name)) return of;
    return Object.fromEntries(
      Object.entries(of as Record<string, (...args: unknown[]) => unknown>).map(([method, run]) => {
        const where = `${name}.${method}`;
        if (typeof run !== "function") return [method, crossed(run, where)];
        return [
          method,
          (...args: unknown[]) => {
            // (a listener goes in, and what it is told crosses back)
            const sent = args.map((a, i) => (typeof a === "function" ? (...told: unknown[]) => void tick().then(() => a(...told.map((t) => crossed(t, `${where} told`)))) : crossed(a, `${where}, argument ${i + 1}`)));
            const answer = run.apply(of, sent);
            if (typeof answer === "function") return answer;
            if (!(answer instanceof Promise)) throw new Error(`${where} answers at once`);
            // (what is told a listener may say when it has begun to listen: then a promise of its end)
            const listens = args.some((x) => typeof x === "function");
            return answer.then(async (a) => (await tick(), listens && typeof a === "function" ? a : crossed(a, `${where}, answer`)));
          },
        ];
      }),
    );
  };
  return Object.fromEntries(Object.entries(p).map(([name, of]) => [name, part(name, of)])) as Platform;
}
