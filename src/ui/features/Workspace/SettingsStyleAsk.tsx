import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import AskCard from "./AskCard";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { usePresentingWindow } from "../../presenting";
import { useEditor, useEditorStore } from "./store";
import { answeredWith, keyOf, settingsStylesOf, styleAsk, type StyleAsk } from "./styleOffer";

/**
 * Asked over a workspace's canvas when a style in Settings - the drawing
 * style, or the 3D styles in their roles - has changed while it was open
 * and is not the workspace's own (docs/WORKSPACE.md, *Drawing style*;
 * styleOffer): whether to apply it to this workspace. Asked once a
 * change - in each workspace open, when it is in front - never in Settings
 * itself, nor over a talk: it waits, and is asked when the workspace is
 * next in front after it. *Apply to this workspace* (Enter) takes
 * Settings' styles as one step, eased; *Keep its style* - and Escape, or a
 * press elsewhere - leaves the workspace as it is, and it is not asked
 * again until Settings' styles change again.
 */
export default function SettingsStyleAsk({ active }: { active: boolean }) {
  const store = useEditorStore();
  const drawing = useAppSettings((s) => s.drawingStyle);
  const style3d = useAppSettings((s) => s.style3d);
  const settings = useMemo(() => settingsStylesOf(drawing, style3d), [drawing, style3d]);
  const style = useEditor((s) => s.docStyle);
  const docStyle3d = useEditor((s) => s.docStyle3d);
  const talking = usePresentingWindow((s) => s.on);
  const loaded = useAppSettings((s) => s.loaded);
  // (Settings' styles as the workspace was opened - and then as it last answered: a change from these is asked about; held from when they are first read, where it was opened before that)
  const [held, setAnswered] = useState<string | null>(() => answeredWith(null, loaded, settings));
  const answered = answeredWith(held, loaded, settings);
  useEffect(() => {
    if (held === null && answered !== null) setAnswered(answered);
  }, [held, answered]);
  const ask = styleAsk({ style, style3d: docStyle3d }, settings, answered);
  const shown = !!ask && active && !talking;
  const answer = (apply: boolean) => {
    if (apply && ask) store.getState().adoptSettingsStyles(ask.drawing ? settings.drawing : null, ask.d3 ? settings.roles : null);
    setAnswered(keyOf(settings));
  };
  return <AnimatePresence>{shown && ask && <Card key="settings-style" ask={ask} onApply={() => answer(true)} onKeep={() => answer(false)} />}</AnimatePresence>;
}

function Card({ ask, onApply, onKeep }: { ask: StyleAsk; onApply: () => void; onKeep: () => void }) {
  return (
    <AskCard id="settings-style-title" title="Settings has a new style" plain={{ label: "Keep its style", on: onKeep }} main={{ label: "Apply to this workspace", on: onApply }} onLetGo={onKeep}>
      {ask.drawing && (
        <p className="text-gh-gray mb-1">
          Drawing: this workspace is drawn in {ask.drawing.now}; Settings now has {ask.drawing.settings}.
        </p>
      )}
      {ask.d3 && (
        <p className="text-gh-gray mb-1">
          3D: this workspace shows {ask.d3.now}; Settings now has {ask.d3.settings}.
        </p>
      )}
    </AskCard>
  );
}
