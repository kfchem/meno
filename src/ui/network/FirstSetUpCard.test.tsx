import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

const drawn = (card: FirstSetUpCard, come: { share?: number; fetched?: number } = {}) => renderToString(<CardBody card={card} {...come} />);
import { CardBody, UpdateBody } from "./FirstSetUpCard";
import { CARD_TITLE, type FirstSetUpCard } from "../../lib/plugins/firstSetUp";

describe("the card that sets chemistry up as Meno first starts", () => {
  it("asks its question with where it fetches from, its buttons taking no focus; shows nothing once answered", () => {
    const html = drawn({ phase: "offered" });
    expect(html).toContain(CARD_TITLE);
    expect(html).toContain("releases.astral.sh");
    expect(html).toContain(">Set up<");
    expect(html).toContain(">Not now<");
    expect(html.match(/<button/g)?.length).toBe(html.match(/tabindex="-1"/g)?.length);
    expect(drawn({ phase: "none" })).toBe("");
  });

  it("says the step under way and the plugin once named, with Stop; a failure with Try again", () => {
    const going = drawn({ phase: "going", step: "environment", plugin: { id: "chem", name: "chem plugin", licence: "BSD-3-Clause", size: "51 KB" } });
    expect(going).toContain("Setting up chemistry: setting up chem plugin&#x27;s environment.");
    expect(going.replace(/<!-- -->/g, "")).toContain("chem plugin · BSD-3-Clause · 51 KB");
    expect(going).toContain(">Stop<");
    // (how far its packages have come: a share, or how much - and no size where none is known)
    const chem = { id: "chem", name: "chem plugin", licence: "BSD-3-Clause" };
    expect(drawn({ phase: "going", step: "environment", plugin: chem }, { share: 0.42 })).toContain("Setting up chemistry: downloading chem plugin (42%).");
    const unsized = drawn({ phase: "going", step: "environment", plugin: chem }, { fetched: 38e6 });
    expect(unsized).toContain("Setting up chemistry: downloading chem plugin (38 MB so far).");
    expect(unsized).toContain(">chem plugin · BSD-3-Clause<");
    const failed = drawn({ phase: "failed", why: "The plugins online could not be listed." });
    expect(failed).toContain("The plugins online could not be listed.");
    expect(failed).toContain(">Try again<");
  });

  it("says it is stopping: at once as the environment is set up, once it ends for any other step - and has no Stop left to press", () => {
    const stopping = (step: "list" | "files" | "environment") => drawn({ phase: "going", step, stopping: true }, { share: 0.42 });
    expect(stopping("environment")).toContain(">Stopping.<");
    expect(stopping("files")).toContain(">Stopping once this step ends.<");
    expect(stopping("list")).toContain(">Stopping once this step ends.<");
    expect(stopping("environment")).not.toContain("<button");
  });

  it("asks Meno's own question about keeping itself up to date on the card, its buttons taking no focus", () => {
    const html = renderToString(<UpdateBody />);
    expect(html).toContain("Keep Meno up to date?");
    expect(html).toContain("github.com");
    expect(html.match(/<button/g)?.length).toBe(html.match(/tabindex="-1"/g)?.length);
  });
});
