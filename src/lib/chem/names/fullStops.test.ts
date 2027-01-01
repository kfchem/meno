/** An index's way of typing: letters between full stops, and the cis bonds or "all-trans" in brackets before a carotene (Car-12.3). Each name is the same compound as the plain one. */
import { describe, expect, it } from "vitest";
import { readName } from "./read";

const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? `stopped: ${r.stopped.said}` : r.readings[0].identity;
};
const SAME: [string, string][] = [
  [".beta.-carotene", "beta-carotene"],
  [".beta.,.psi.-carotene", "beta,psi-carotene"],
  [".beta.-D-glucopyranose", "beta-D-glucopyranose"],
  ["METHYL .ALPHA.-D-GLUCOPYRANOSIDE", "methyl alpha-D-glucopyranoside"],
  ["5.alpha.-cholestan-3.beta.-ol", "5alpha-cholestan-3beta-ol"],
  ["(.+-.)-.alpha.-pinene", "(+-)-alpha-pinene"],
  ["(15cis)-beta,beta-carotene", "15-cis-beta,beta-carotene"],
  ["(15-cis)-psi,psi-carotene", "15-cis-psi,psi-carotene"],
  ["(9,15-cis)-beta,beta-carotene", "9,15-di-cis-beta,beta-carotene"],
  ["(all-trans)-beta-carotene", "beta-carotene"],
];
describe("names as an index types them", () => {
  it.each(SAME)("%s is %s", (name, plain) => {
    expect(first(plain)).not.toMatch(/^stopped/);
    expect(first(name)).toBe(first(plain));
  });
  it("a cis bond in brackets is another compound than all trans", () => expect(first("(15cis)-beta,beta-carotene")).not.toBe(first("beta,beta-carotene")));
  it("what is said of a name not read speaks of it as typed", () => expect(readName(".beta.-nosuchthing")).toMatchObject({ stopped: { at: 0 } }));
});
