import { describe, expect, it } from "vitest";
import { hydrogenWritten } from "./labelHydrogen";

/** What a label's H is on, and whether that atom is the one the label is bonded by: "N bonded", "O further"; "none". */
const said = (label: string) => {
  const h = hydrogenWritten(label);
  return h ? `${h.on} ${h.bonded ? "bonded" : "further"}` : "none";
};

describe("the H a group's label writes", () => {
  it.each([
    // on the atom bonded, whatever follows it
    ["NHBoc", "N bonded"], ["NHMe", "N bonded"], ["NHt-Bu", "N bonded"], ["NHiPr", "N bonded"], ["NHn-Bu", "N bonded"], ["NHp-Tol", "N bonded"],
    ["NHSO2CF3", "N bonded"], ["NHHex", "N bonded"], ["CH2OH", "C bonded"], ["CHO", "C bonded"], ["CF2H", "C bonded"], ["SiHMe2", "Si bonded"],
    // turned round with its bond
    ["H2N", "N bonded"], ["BocHN", "N bonded"], ["MeNH", "N bonded"], ["HO2C", "O further"], ["(HO)2B", "O further"],
    // on an atom further in
    ["CO2H", "O further"], ["COOH", "O further"], ["SO3H", "O further"], ["CONH2", "N further"], ["CONHMe", "N further"], ["B(OH)2", "O further"],
    ["OCH2Ph", "C further"], ["OCH3", "C further"], ["CPh2OH", "O further"],
    // in a group's name, or in no name
    ["OTHP", "none"], ["Hex", "none"], ["NHex2", "none"], ["OMe", "none"], ["CO2Me", "none"], ["Ph", "none"], ["PhthN", "none"], ["R1", "none"],
  ])("%s: %s", (label, on) => {
    expect(said(label)).toBe(on);
  });
});
