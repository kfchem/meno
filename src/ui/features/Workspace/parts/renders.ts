/**
 * The door (./registry) of rendering (docs/RENDER.md): the card a render is asked in, the scene written of what is rendered, and the renders
 * under way with their frames on the page. A part of no name of its own (../pageParts), needed by a gesture alone - what a render makes is a
 * picture like any other. The page keeps what it asks without it: which plugin renders (render/renderer), and what may be asked of it, a
 * step's options among them (render/renderOptions, presets, filmSteps).
 */
import RenderCard from "../render/RenderCard";
import Renders2D from "../render/Renders2D";
import { moleculeNames, startRender } from "../render/renders";
import { renderScene } from "../render/renderScene";

export const renders = {
  /** On the page: where renders under way will put what they make. */
  Frames: Renders2D,
  /** Over it: what a render is asked in, the molecules by the names it gives them. */
  Card: RenderCard,
  moleculeNames,
  startRender,
  /** For a step, whose jobs are its own. */
  renderScene,
};
