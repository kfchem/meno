/**
 * The page of the presenter's view (presenter.html; docs/PRESENTING.md, *The presenter's view*): in a window of its own on the
 * presenter's screen, while the talk is given in Meno's own. It holds nothing of the workspace: what it shows it is told, and what its
 * keys and buttons ask for it sends back, numbered, to be done there once.
 */
// Which shell this is, said before anything asks for what it has (lib/platform): the talk is heard through it
import "./lib/platform/start";
import React from "react";
import ReactDOM from "react-dom/client";
import { createStore } from "zustand/vanilla";
import "./window.css";
import "./App.css";
import { loadPageFaces } from "./ui/fonts/pageFaces";
import { presentAct, type PresentAct } from "./ui/features/Workspace/presenting/slides";
import { PresenterView } from "./ui/presenter/PresenterView";
import { toTalk } from "./ui/presenter/link";
import { NOTHING_TOLD, told, type View } from "./ui/presenter/talk";

loadPageFaces();

const shown = createStore<View>(() => NOTHING_TOLD);
// (from the time on: more than any asked by this page before it was loaded again)
let asked = Date.now();
const link = toTalk((t) => {
  // (a talk not heard of yet: all of it asked for)
  const anew = shown.getState().talk !== t.talk;
  shown.setState((v) => told(v, t), true);
  if (anew) link.send({ is: "here" });
});
void link.ready.then(() => link.send({ is: "here" }));

function ask(act: NonNullable<PresentAct>): void {
  const { talk } = shown.getState();
  if (talk) link.send({ is: "act", talk, n: ++asked, act });
}

// every key is the talk's, as in its own window: none presses a button here
window.addEventListener(
  "keydown",
  (e) => {
    e.preventDefault();
    e.stopPropagation();
    const act = presentAct(e);
    if (act && !("notes" in act)) ask(act);
  },
  true,
);
window.addEventListener("keyup", (e) => e.preventDefault(), true);
window.addEventListener("contextmenu", (e) => e.preventDefault());
// (nor is the page zoomed by two fingers)
window.addEventListener("wheel", (e) => e.ctrlKey && e.preventDefault(), { passive: false });

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);
const draw = (view: View) =>
  root.render(
    <React.StrictMode>
      <PresenterView view={view} ask={ask} />
    </React.StrictMode>,
  );
shown.subscribe(draw);
draw(shown.getState());
