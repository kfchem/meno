import { expect, it } from "vitest";
import { unsaidWords } from "./make3d";

it("a reading whose searches ran out of steps says so beside what the formula does not say", () => {
  const none = { axes: 0, metals: [], hands: [], faces: [], ions: [], charge: null, oxygen: false, ran: null };
  expect(unsaidWords(none)).toEqual([]);
  expect(unsaidWords({ ...none, cut: true })).toEqual(["The structure has too many alike groups to tell all that the formula does not say of it."]);
});
