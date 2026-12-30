// A plugin of the list got by whoever has its entry (./listed): by what read the list, once that is there, and refused in words before.
import { expect, it } from "vitest";
import { useNetwork } from "../net/network";
import type { CatalogueEntry } from "./catalogue";
import { getPlugin } from "./listed";

const far = { id: "far", name: "Far" } as CatalogueEntry;

it("a plugin's files are got by what read the list, and by nothing before it is there", async () => {
  useNetwork.setState({ offline: true });
  await expect(getPlugin(far)).rejects.toThrow("Far was not got: the plugins online were not listed.");
  await import("./online");
  // (its own refusal, asked in its own way)
  await expect(getPlugin(far)).rejects.toThrow("Far was not got: it needs the network, and Meno is offline or the network was not allowed.");
});
