// The mark's pencil and tick are the icons the app's own menus and buttons draw, line for line.
import { CheckIcon, PencilIcon } from "@heroicons/react/24/outline";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SWITCH_ICONS } from "./switchIcons";

it("the pencil and the tick are Heroicons' own", () => {
  const lines = (icon: typeof PencilIcon) => / d="([^"]+)"/.exec(renderToStaticMarkup(createElement(icon)))![1];
  expect(SWITCH_ICONS).toEqual({ pencil: lines(PencilIcon), tick: lines(CheckIcon) });
});
