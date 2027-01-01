import { AnimatePresence, motion } from "motion/react";
import { usePresentingWindow } from "../presenting";
import { FADE, RISE } from "../theme/motion";
import { Leaving, type HeldHandlers } from "../theme/leaving";
import {
  ArrowDownTrayIcon,
  CheckCircleIcon,
  InformationCircleIcon,
  NoSymbolIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { noticesWith, useNotices } from "../notices";
import clsx from "clsx";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CornerStack } from "../CornerStack";
import { Elapsed } from "../controls/Elapsed";
import { usePageCorner } from "../pageCorner";
import { usePage } from "../page";
import { formatBytes, purposeName, useNetwork } from "../../lib/net/network";
import { useAppSettings } from "../../lib/settings/appSettings";
import { noticeShown, useUpdate, useUpdateDownloads } from "../../lib/update";
import { useAskedOnPage } from "./askedOnPage";
import { askedKey, cornerCards, type CornerCard } from "./cornerCards";
import { taskLook, wentTo } from "./taskLook";

/**
 * The network as it is used, in the corner of the window: a card for each
 * task while it runs - what it is, where it connects, how much has come in
 * - and for a while after, and a card for each connection refused; what the
 * person asked for that is said on the page (./askedOnPage), on that card
 * with how long, and Stop (./cornerCards). A click opens the full record.
 * With them, Meno's notices (../notices): the window's, and those of the
 * workspace in front, whose tab `front` is.
 */
export default function NetworkToasts({ onOpen, front = null }: { onOpen: () => void; front?: string | null }) {
  // (what is said of a page by its workspace alone: ../features/Workspace/presenting/notInSaid)
  const page = usePage();
  useEffect(() => useNotices.on(page).setState({ front }), [page, front]);
  // (none over a talk given in the window: what it would show comes when it ends - ../presenting)
  const talk = usePresentingWindow();
  const notices = useNotices((s) => s.notices);
  const dismissNotice = useNotices((s) => s.dismiss);
  const tasks = useNetwork((s) => s.tasks);
  const updateNotice = useAppSettings((s) => s.updates.notice);
  // (what tells a look from a download: read again as it changes)
  const updatePhase = useUpdate((u) => u?.phase);
  const downloads = useUpdateDownloads((d) => d.tasks);
  const connections = useNetwork((s) => s.connections);
  const asked = useAskedOnPage((s) => s.all);
  const [now, setNow] = useState(() => Date.now());
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());

  const cards = useMemo(
    () =>
      cornerCards({
        tasks,
        connections,
        asked,
        now,
        dismissed,
        talk: { since: talk.since, ended: talk.ended },
        // (a look for a newer Meno, where its notice was turned off: kept in the record, not shown)
        shown: (task) => noticeShown(task, updateNotice, { phase: updatePhase, downloads }),
      }),
    [tasks, connections, asked, now, dismissed, talk.since, talk.ended, updateNotice, updatePhase, downloads],
  );

  // tick while anything is in view, so finished cards leave on time
  useEffect(() => {
    if (cards.length === 0) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [cards.length]);

  return (
    <AtPageCorner talk={talk.on}>
      {/* each card comes in, and goes, softly; the others make room as it does */}
      <AnimatePresence initial={false}>
      {/* what Meno did of itself, with the way to have it otherwise (../notices) */}
      {/* (going, each does nothing more as it fades - a notice's action is done once: theme/leaving) */}
      {!talk.on && noticesWith(notices, front).map((n) => (
        <Leaving key={`notice-${n.id}`}>
        {(held) => (
        <motion.div
          layout
          {...RISE}
          {...held}
          role="status"
          onContextMenu={(e) => {
            e.preventDefault();
            dismissNotice(n.id);
          }}
          className="pointer-events-auto rounded-lg border border-gh-line bg-white/95 shadow-md px-3 py-2 text-xs text-gh-black"
        >
          <div className="flex items-center gap-2">
            <InformationCircleIcon className="h-4 w-4 shrink-0 text-accel-base" />
            <span className="font-medium truncate flex-1">{n.title}</span>
          </div>
          <div className="mt-1 pl-6 text-gh-gray leading-snug">{n.text}</div>
          {n.action && (
            <div className="mt-1.5 pl-6">
              <button
                onClick={() => {
                  n.action!.run();
                  if (!n.action!.keeps) dismissNotice(n.id);
                }}
                className="h-6 px-2 rounded-md border border-gh-line bg-white text-xs text-gh-black hover:bg-gh-base"
              >
                {n.action.label}
              </button>
            </div>
          )}
        </motion.div>
        )}
        </Leaving>
      ))}
      {!talk.on && cards.map((card) => (
        <Leaving key={card.key}>
          {(held) => (
            <NetworkCard
              card={card}
              held={held}
              onOpen={onOpen}
              onDismiss={() => setDismissed((d) => new Set([...d, card.key, ...(card.asked ? [askedKey(card.key)] : [])]))}
            />
          )}
        </Leaving>
      ))}
      </AnimatePresence>
    </AtPageCorner>
  );
}

/**
 * One card: what goes out, and under it where to and how much has come in.
 * The same card, in its place, from what it is of as the network has it to
 * what the person asked for, and back: its words fade over, its Stop comes
 * and goes. All of it but Stop opens the record.
 */
export function NetworkCard({ card, held, onOpen, onDismiss }: { card: CornerCard; held?: HeldHandlers; onOpen: () => void; onDismiss: () => void }) {
  const { task, conns, asked, waits } = card;
  const blocked = !task && !asked;
  const look = task ? taskLook(task, conns) : null;
  const { hosts, refused } = look ?? wentTo(conns);
  const received = conns.reduce((n, c) => n + c.received, 0);
  const failed = !!look?.failed;
  const running = !!asked || !!look?.running;
  const Icon = blocked ? NoSymbolIcon : running ? ArrowDownTrayIcon : failed ? XCircleIcon : CheckCircleIcon;
  const open = "Open the network record (right-click to dismiss)";
  return (
    <motion.div
      layout
      {...RISE}
      {...held}
      role="status"
      onContextMenu={(e) => {
        e.preventDefault();
        onDismiss();
      }}
      className="relative pointer-events-auto rounded-lg border border-gh-line bg-white/95 shadow-md px-3 py-2 text-xs text-gh-black transition-colors duration-150 ease-meno hover:bg-white"
    >
      {/* (its press taken by the whole card, Stop lying over it) */}
      <button onClick={onOpen} title={asked ? `${asked.said.before}${asked.said.name}${asked.said.after}\n${open}` : open} className="block w-full text-left after:absolute after:inset-0 after:rounded-lg">
        <span className="flex items-center gap-2">
          <Icon className={clsx("h-4 w-4 shrink-0", blocked || failed ? "text-accel-accent" : "text-accel-base", running && "animate-pulse")} />
          <AnimatePresence mode="wait" initial={false}>
            {asked ? (
              // (a long name shortened, the words about it whole)
              <motion.span key="asked" {...FADE} className="flex min-w-0 whitespace-pre font-medium">
                <span>{asked.said.before}</span>
                <span className="truncate">{asked.said.name}</span>
                <span>{asked.said.after}</span>
              </motion.span>
            ) : (
              <motion.span key="its own" {...FADE} className="font-medium truncate">
                {blocked ? `Kept from the network: ${conns[0].host}` : task!.label || purposeName(task!.purpose)}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span className={clsx("mt-1 block pl-6 text-gh-gray leading-snug", asked && "pr-11")}>
          {blocked ? (
            <span>{conns[0].reason ?? "refused"}</span>
          ) : (
            <>
              <span>{hosts.length + refused.length === 0 ? (waits ? "Waiting…" : running ? "Starting…" : "No connections") : hosts.length === 0 ? "" : `${formatBytes(received)} from ${hosts.join(", ")}`}</span>
              {refused.length > 0 && (
                <span className="text-accel-accent">
                  {hosts.length > 0 ? " · " : ""}
                  {refused.length} refused
                  {hosts.length === 0 && `: ${refused[0]?.reason ?? ""}`}
                </span>
              )}
              {asked && <Elapsed since={asked.since} before=" · " />}
              {!running && <span> · {look?.stopped ?? (failed ? "failed" : "done")}</span>}
            </>
          )}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {asked && (
          <motion.button
            key="stop"
            {...FADE}
            onClick={asked.stop}
            className="absolute right-1.5 bottom-1.5 rounded-full px-2 py-0.5 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base"
          >
            Stop
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/**
 * The page's bottom-right corner: left of a panel at the window's right
 * side, moving with it as it slides or is dragged (../pageCorner). Its own
 * part, so the cards are not made again as it moves - each eases only as
 * cards come and go.
 */
function AtPageCorner({ talk, children }: { talk: boolean; children: ReactNode }) {
  const right = usePageCorner((s) => s.right);
  return (
    <CornerStack right={right} talk={talk}>
      {children}
    </CornerStack>
  );
}
