/**
 * A talk given from the slides on the page (docs/PRESENTING.md) - the
 * canvas's part of it:
 *
 * - begun, the window gives itself over to the talk - the title bar makes
 *   way, the window fills the screen, the column of texts shuts - and the
 *   view goes to the first slide;
 * - from one slide to the next, the view zooms and moves at once along the
 *   way that asks least of the eye (zoomPath), out and in again the farther
 *   apart they are; come to a slide - laid below a Mac's notch - the page
 *   about it goes black, unless the slide shows the page about it; a slide
 *   that comes by a fade comes in its place on the screen, over the one left
 *   (./TalkPage), and the view is on it at once;
 * - while it is given, a drag on a molecule in 3D turns it, coasting as on
 *   the page, and two clicks on one show it in its other look; a click on a
 *   film plays it or pauses it, and a film on a slide plays from its start
 *   as the slide comes, or as its step brings it; a click elsewhere goes on:
 *   to the slide's next step, and after its last to the next slide - or ends
 *   the step under way; a drag elsewhere and the wheel or a pinch move and
 *   zoom the view freely, for a question - the next key goes on from there;
 * - what a slide's steps have not brought yet, or have taken away, is not
 *   there: not to be seen (./TalkPage), and under no press;
 * - the keys: those slides software has, and a clicker sends (presentAct) -
 *   here or in the presenter's view on another screen, which asks for the
 *   same of this one (./talkPresenter);
 * - ended, the view goes to the last slide shown, in the editing view, as
 *   slides software ends a talk; the molecules turn back as they were and
 *   the window is as it was: a talk changes nothing on the page.
 *
 * What it moves over the canvas - the veil, the black screen, the slide's
 * number - is PresentLayer's.
 */
import * as THREE from "three";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditorStore } from "../store";
import type { EditorState, Turn3D } from "../store/types";
import { boxOf, presentAct, slideFit, talkEnd, viewOf, zoomOf, type PresentAct } from "./slides";
import { talkOf } from "./printFrames";
import { columnAgain, openColumnAgain, type ColumnWas } from "./columnAgain";
import { easeInOut, flightMs, zoomPath, type ZoomPath } from "./zoomPath";
import { bandsAbout, frameOnScreen, layVeil, rectBetween, stageOf } from "./stage";
import { besideColumn, setViewDriven, setViewGoal } from "../components/viewGoal";
import { useNotices } from "../../../notices";
import { fullScreenLeft, screensSwapped, setPresentingWindow, windowFullScreen } from "../../../presenting";
import { toPresenter, type Link } from "../../../presenter/link";
import type { Told } from "../../../presenter/talk";
import { styleOf } from "../../../../lib/chem/style";
import { pageSeen } from "../utils/pageRenderer";
import { presenterDeps, SEEN_PX, seenUrl, TalkImages } from "./presenterPictures";
import { drawnAlike, scenePicture } from "./talkPictures";
import { setTalkPresenter, TalkPresenter } from "./talkPresenter";
import { filmPlaying, playFilm, restartFilm } from "../components/pictureTextures";
import { style3dOf } from "../style3dOf";
import { bondRadiusOf } from "../../../../lib/chem/style3d";
import { lookOf, onMolecule, poseOf, solidOf } from "../utils/molecule3d";
import { eyeOf, FRAME_ORDER, pageAt } from "../utils/page";
import { coastFrom, type Coast } from "../utils/coast";
import { useCoasting } from "../components/useCoasting";
import { isPinch, wheelReader } from "../../../../lib/input/wheel";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { MOV_PX } from "../constants";
import { changeBetween, doneOn, thereNow } from "./talk";
import { talkFadesOf } from "./talkFades";
import { dropTurnsOnce, startTurnOnce, turnsBeforeOnce } from "../utils/turnOnce";
import { TAU, follow } from "../../../theme/motion";
import { hostOf, windowHost } from "../../../../lib/page/host";

type ViewNow = { x: number; y: number; zoom: number };

/** How long the veil takes to come over the page about a slide, and to go - its time constant, in seconds. */
const VEIL_TAU = 0.08;
/** How long a slide's number shows as it comes, in ms; and the pointer, still, before it hides. */
const COUNT_MS = 1600;
const POINTER_MS = 2000;
/** How far back the moves go that say how fast a molecule was turning when let go, in ms: as on the page (Molecules3D). Let go, it coasts as there (utils/coast). */
const RECENT_MS = 64;
/** How long the molecules take to turn back as they were, as a talk ends, in ms. */
const TURN_BACK_MS = 420;
/** The wheel's zoom, as the page's (PanZoom2D). */
const ZOOM_PER_PX = 0.0016;
const NOTCH_MIN_PX = 40;
const PINCH_PER_PX = 0.01;
const MIN_ZOOM = 1;
const MAX_ZOOM = 300;

type Run = {
  /** The view, the canvas's size, the molecules' turns and the column, as the talk found them. */
  before: ViewNow;
  canvas: { w: number; h: number };
  turns: EditorState["turns3d"];
  texts: ColumnWas;
  /** Whether the talk made the window full screen (and so puts it back). */
  madeFull: boolean;
  /** How far down from the screen's top a slide keeps clear - a Mac's notch - in pixels. */
  top: number;
  /** The view on its way to a slide; or moved freely by the presenter (`free`, where it is going, eased there); or, neither, at the slide. */
  flight: { path: ZoomPath; start: number; ms: number; from: number | null } | null;
  free: ViewNow | null;
  /** Whether the slide is coming by a fade: the view on it already. */
  fading: boolean;
  veil: number;
  /** A press on the talk's surface: on a molecule in 3D (turning it), or not (a click going on, a drag moving the view). */
  press: { pointerId: number; sx: number; sy: number; x: number; y: number; t: number; moved: boolean; on: number | null; axis: THREE.Vector3; recent: { t: number; angle: number; dt: number }[] } | null;
  spins: Map<number, Coast>;
  /** A slide's number typed, to go to with Enter. */
  typed: string;
  screen: "black" | "white" | null;
  /** What tells the presenter where the talk is, and the way to their view, where they have one on another screen. */
  presenter: TalkPresenter;
  /** Whether its screen and the audience's are being swapped. */
  swapping?: boolean;
  images: TalkImages;
  link: Link<Told> | null;
  countTimer: number | null;
  pointerTimer: number | null;
  detach: () => void;
};

export default function Presenter() {
  const store = useEditorStore();
  const host = hostOf(store);
  const { camera, gl, invalidate, size } = useThree();
  const run = useRef<Run | null>(null);
  // (the molecules turning back as they were, once a talk has ended)
  const turningBack = useRef<{ from: Map<number, THREE.Quaternion>; to: EditorState["turns3d"]; start: number } | null>(null);
  const sizeNow = useRef(size);
  sizeNow.current = size;

  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    const stage = stageOf(store);
    const fades = talkFadesOf(store);
    const st = () => store.getState();
    const viewNow = (): ViewNow => ({ x: cam.position.x, y: cam.position.y, zoom: cam.zoom });

    const showCount = (r: Run) => {
      const s = st();
      if (!stage.count || !s.presenting) return;
      stage.count.textContent = `${s.presenting.at + 1} / ${talkOf(s.slides).length}`;
      stage.count.style.opacity = "1";
      if (r.countTimer != null) window.clearTimeout(r.countTimer);
      r.countTimer = window.setTimeout(() => {
        if (stage.count) stage.count.style.opacity = "0";
      }, COUNT_MS);
    };
    const showPointer = (r: Run) => {
      if (!stage.layer) return;
      stage.layer.style.cursor = "";
      if (r.pointerTimer != null) window.clearTimeout(r.pointerTimer);
      r.pointerTimer = window.setTimeout(() => {
        if (stage.layer) stage.layer.style.cursor = "none";
      }, POINTER_MS);
    };

    // the view sent to a slide, from wherever it is, along the easy way; and, `anew`, its films there played from their start
    const goTo = (r: Run, at: number, from: number | null = null, anew = true) => {
      const s = talkOf(st().slides)[at];
      if (!s) return;
      const w = sizeNow.current.width;
      const h = sizeNow.current.height;
      r.fading = from != null && !!changeBetween(st().slides, from, at)?.fade;
      if (r.fading) r.flight = null;
      else {
        const path = zoomPath(viewOf(viewNow(), w), viewOf(slideFit(s, w, h, r.top), w));
        const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        // (from the slide left, where there was one: the screen's frame goes from its to the next one's)
        r.flight = { path, start: performance.now(), ms: reduced ? 1 : flightMs(path), from: from !== at ? from : null };
        fades.flies(r.flight.ms);
      }
      r.free = null;
      r.presenter.moved(false);
      const b = boxOf(s);
      const there = thereNow(st());
      if (anew) for (const p of st().pictures) if (p.media === "video/mp4" && p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1 && there(`picture:${p.id}`)) restartFilm(p.sha256);
      showCount(r);
      invalidate();
    };

    // the slide has come, or its flight is let go of: what comes by itself after it does
    const come = () => {
      if (st().presenting) st().presentCome();
    };
    // a click, or a key that goes on: the step under way ended, or the next one
    const goOn = () => fades.goOn(performance.now());

    // what the pointer is on: the page's point, the molecule in 3D there (the last placed, on top), a film there
    const pageOf = (e: { clientX: number; clientY: number }) => {
      const rect = gl.domElement.getBoundingClientRect();
      return pageAt(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1), cam);
    };
    const moleculeAt = (e: { clientX: number; clientY: number }): number | null => {
      const p = pageOf(e);
      const s = st();
      const style = style3dOf(store.getState());
      const there = thereNow(st());
      for (let i = s.molecules3d.length - 1; i >= 0; i--) {
        const m = s.molecules3d[i];
        if (!there(`molecule:${m.id}`)) continue;
        const pose = poseOf(m, solidOf(m, style), lookOf(m), s.turns3d[m.id], s.frames3d[m.id]);
        if (onMolecule(m, pose, eyeOf(cam), p.x, p.y, cam.zoom, bondRadiusOf(style[lookOf(m)]))) return m.id;
      }
      return null;
    };
    const filmAt = (e: { clientX: number; clientY: number }): string | null => {
      const p = pageOf(e);
      const pics = st().pictures;
      const there = thereNow(st());
      for (let i = pics.length - 1; i >= 0; i--) {
        const q = pics[i];
        if (q.media !== "video/mp4" || !there(`picture:${q.id}`)) continue;
        const c = Math.cos(-(q.turn ?? 0));
        const sn = Math.sin(-(q.turn ?? 0));
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        if (Math.abs(dx * c - dy * sn) <= q.w / 2 && Math.abs(dx * sn + dy * c) <= q.h / 2) return q.sha256;
      }
      return null;
    };
    const turnBy = (id: number, axis: THREE.Vector3, angle: number) => {
      const was = st().turns3d[id];
      const q = was ? new THREE.Quaternion(...was) : new THREE.Quaternion();
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle)).normalize();
      st().setTurn3d(id, [q.x, q.y, q.z, q.w] as Turn3D);
    };
    // the view moved freely, for a question: the veil goes, and the next key goes on from here
    const freeOf = (r: Run): ViewNow => {
      if (!r.free) r.free = viewNow();
      r.presenter.moved(true);
      if (r.flight || r.fading) {
        if (r.flight) fades.landed(performance.now());
        r.flight = null;
        r.fading = false;
        come();
      }
      return r.free;
    };
    const zoomAbout = (r: Run, factor: number, clientX: number, clientY: number, eased: boolean) => {
      const f = freeOf(r);
      const rect = gl.domElement.getBoundingClientRect();
      const ox = clientX - rect.left - rect.width / 2;
      const oy = rect.top + rect.height / 2 - clientY;
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, f.zoom * factor));
      // (the point under the pointer stays under it)
      const px = f.x + ox / f.zoom;
      const py = f.y + oy / f.zoom;
      r.free = { x: px - ox / zoom, y: py - oy / zoom, zoom };
      if (!eased) {
        cam.position.x = r.free.x;
        cam.position.y = r.free.y;
        cam.zoom = r.free.zoom;
        cam.updateProjectionMatrix();
      }
      invalidate();
    };

    // how far down from the screen's top a slide is clear of what the screen keeps there, a Mac's notch
    const clear = (r: Run, top: number) => {
      if (top === r.top) return;
      r.top = stage.top = top;
      // (the slide on its way there laid below the notch from where the view now is; at rest, it eases there)
      if (r.flight) {
        const s = talkOf(st().slides)[st().presenting?.at ?? -1];
        const w = sizeNow.current.width;
        const h = sizeNow.current.height;
        if (s) r.flight = { ...r.flight, path: zoomPath(viewOf(viewNow(), w), viewOf(slideFit(s, w, h, top), w)), start: performance.now() };
      }
      invalidate();
    };

    // what a key does, pressed here or in the presenter's view
    const act = (r: Run, act: PresentAct) => {
      const s = st();
      if (!act || !s.presenting) return;
      if ("end" in act) {
        s.endPresenting();
        return;
      }
      if ("notes" in act) {
        r.presenter.hold(true);
        return;
      }
      if ("swap" in act) {
        // (one at a time, and only where the presenter has a screen of their own)
        if (!r.link || r.swapping) return;
        r.swapping = true;
        void screensSwapped().then((now) => {
          r.swapping = false;
          if (now && run.current === r) clear(r, now.top);
        });
        return;
      }
      if ("screen" in act) {
        r.screen = r.screen === act.screen ? null : act.screen;
        if (stage.screen) {
          stage.screen.style.background = act.screen === "black" ? "#000000" : "#ffffff";
          stage.screen.style.opacity = r.screen ? "1" : "0";
        }
        r.presenter.screened(r.screen);
        return;
      }
      if ("digit" in act) {
        r.typed = (r.typed + String(act.digit)).slice(-4);
        return;
      }
      const typed = r.typed;
      r.typed = "";
      // (a black or white screen let go before going anywhere)
      if (r.screen) {
        r.screen = null;
        if (stage.screen) stage.screen.style.opacity = "0";
        r.presenter.screened(null);
        if (!("enter" in act) || !typed) return;
      }
      if ("enter" in act ? !typed : act.go === "next") return goOn();
      if ("go" in act && act.go === "previous") return s.presentBack();
      const n = talkOf(s.slides).length;
      const at = s.presenting.at;
      const to = "enter" in act ? Number(typed) - 1 : act.go === "first" ? 0 : n - 1;
      if (to < 0 || to >= n) return;
      s.presentAt(to);
      // (the same slide: as it comes, and back to it after the view was moved freely)
      if (to === at) goTo(r, at);
    };

    // what the presenter is told, and shown of the slides
    const presenterFor = (images: TalkImages, now: () => Run | null): TalkPresenter => {
      return new TalkPresenter({
        state: st,
        picture: (page, scene, image) => {
          const style = styleOf(page.docStyle);
          return scenePicture(page, scene, style, presenterDeps(page, scene.slide, style, images, image));
        },
        seen: (whole) => seenUrl(pageSeen(gl, whole || !stage.black ? { left: 0, top: 0, width: sizeNow.current.width, height: sizeNow.current.height } : stage.black.frame, SEEN_PX)),
        still: () => {
          const r = now();
          return !!r && !r.flight && !r.fading && !r.press && !r.spins.size && !fades.moving;
        },
        send: (t) => now()?.link?.send(t),
      });
    };

    const attach = (r: Run): (() => void) => {
      const layer = stage.layer;
      const readWheel = wheelReader();
      let pinch: number | null = null;
      const onDown = (e: PointerEvent) => {
        showPointer(r);
        // (a right-press on a molecule - the talk shows no menu - turns it once round, and back as it was: utils/turnOnce)
        if (e.button === 2) {
          const on = moleculeAt(e);
          if (on != null) {
            startTurnOnce(store, [on]);
            invalidate();
          }
          return;
        }
        if (e.button !== 0) return;
        e.preventDefault();
        try {
          layer?.setPointerCapture(e.pointerId);
        } catch {}
        const on = moleculeAt(e);
        if (on != null) r.spins.delete(on);
        r.press = { pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false, on, axis: new THREE.Vector3(0, 1, 0), recent: [] };
      };
      const onMove = (e: PointerEvent) => {
        showPointer(r);
        const g = r.press;
        if (!g || e.pointerId !== g.pointerId) return;
        if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < MOV_PX) return;
        g.moved = true;
        const dx = e.clientX - g.x;
        const dy = e.clientY - g.y;
        if (g.on != null) {
          // a molecule turned, as a drag on it turns it on the page
          const len = Math.hypot(dx, dy);
          if (len > 0) {
            const angle = (style3dOf(store.getState()).turnPerHalfWidth * len) / Math.max(gl.domElement.clientWidth / 2, 1);
            g.axis = new THREE.Vector3(dy, dx, 0).normalize();
            turnBy(g.on, g.axis, angle);
            g.recent = [...g.recent, { t: e.timeStamp, angle, dt: e.timeStamp - g.t }].filter((x) => e.timeStamp - x.t <= RECENT_MS);
          }
        } else {
          // the view moved, as a drag on the page moves it
          const f = freeOf(r);
          f.x -= dx / f.zoom;
          f.y += dy / f.zoom;
          cam.position.x = f.x;
          cam.position.y = f.y;
        }
        g.x = e.clientX;
        g.y = e.clientY;
        g.t = e.timeStamp;
        invalidate();
      };
      const onUp = (e: PointerEvent) => {
        const g = r.press;
        if (!g || e.pointerId !== g.pointerId) return;
        r.press = null;
        try {
          layer?.releasePointerCapture(e.pointerId);
        } catch {}
        if (g.moved) {
          // let go while still turning, it turns on, slowing
          if (g.on != null) {
            const took = g.recent.reduce((a, x) => a + x.dt, 0);
            const speed = g.recent.reduce((a, x) => a + x.angle, 0) / (Math.max(took, 16) / 1000);
            const coast = coastFrom(g.axis, speed, g.t, e.timeStamp, performance.now());
            if (coast) r.spins.set(g.on, coast);
            invalidate();
          }
          return;
        }
        // a click: on a molecule, nothing (two show its other look); on a film, it plays or pauses; elsewhere, on
        if (g.on != null) return;
        const film = filmAt(e);
        if (film) {
          playFilm(film, !(filmPlaying(film) ?? true));
          invalidate();
          return;
        }
        if (r.screen) return;
        goOn();
      };
      const onDouble = (e: MouseEvent) => {
        const on = moleculeAt(e);
        if (on == null) return;
        // (for the talk alone: the view's, gone as it ends - the workspace as it was)
        st().switchTalkLook3d(on);
        invalidate();
      };
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        showPointer(r);
        if (pinch !== null) return;
        if (readWheel(e) === "pan") {
          const f = freeOf(r);
          f.x += e.deltaX / f.zoom;
          f.y -= e.deltaY / f.zoom;
          cam.position.x = f.x;
          cam.position.y = f.y;
          invalidate();
          return;
        }
        if (isPinch(e)) {
          zoomAbout(r, Math.exp(-e.deltaY * PINCH_PER_PX), e.clientX, e.clientY, false);
          return;
        }
        const way = useAppSettings.getState().pointer.wheelUp === "out" ? -1 : 1;
        const step = way * Math.sign(e.deltaY) * Math.max(Math.abs(e.deltaY), NOTCH_MIN_PX);
        zoomAbout(r, Math.exp(-step * ZOOM_PER_PX), e.clientX, e.clientY, true);
      };
      const onGestureStart = (e: Event) => {
        e.preventDefault();
        pinch = 1;
      };
      const onGestureChange = (e: Event) => {
        e.preventDefault();
        const g = e as Event & { scale: number; clientX: number; clientY: number };
        if (pinch === null || !(g.scale > 0)) return;
        zoomAbout(r, g.scale / pinch, g.clientX, g.clientY, false);
        pinch = g.scale;
      };
      const onGestureEnd = (e: Event) => {
        e.preventDefault();
        pinch = null;
      };
      // every key is the talk's while it is given: none edits the page
      const onKey = (e: KeyboardEvent) => {
        e.stopPropagation();
        e.preventDefault();
        act(r, presentAct(e));
      };
      // (the notes held over the slide: gone as S is let go of, or the window is left with it held)
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === "s" || e.key === "S") r.presenter.hold(false);
      };
      const onBlur = () => r.presenter.hold(false);
      layer?.addEventListener("pointerdown", onDown);
      layer?.addEventListener("pointermove", onMove);
      layer?.addEventListener("pointerup", onUp);
      layer?.addEventListener("pointercancel", onUp);
      layer?.addEventListener("dblclick", onDouble);
      layer?.addEventListener("wheel", onWheel, { passive: false });
      layer?.addEventListener("gesturestart", onGestureStart);
      layer?.addEventListener("gesturechange", onGestureChange);
      layer?.addEventListener("gestureend", onGestureEnd);
      host.addEventListener("keydown", onKey, true);
      host.addEventListener("keyup", onKeyUp, true);
      host.addEventListener("blur", onBlur);
      return () => {
        layer?.removeEventListener("pointerdown", onDown);
        layer?.removeEventListener("pointermove", onMove);
        layer?.removeEventListener("pointerup", onUp);
        layer?.removeEventListener("pointercancel", onUp);
        layer?.removeEventListener("dblclick", onDouble);
        layer?.removeEventListener("wheel", onWheel);
        layer?.removeEventListener("gesturestart", onGestureStart);
        layer?.removeEventListener("gesturechange", onGestureChange);
        layer?.removeEventListener("gestureend", onGestureEnd);
        host.removeEventListener("keydown", onKey, true);
        host.removeEventListener("keyup", onKeyUp, true);
        host.removeEventListener("blur", onBlur);
      };
    };

    const begin = (at: number) => {
      const s = st();
      const images = new TalkImages();
      const r: Run = {
        before: viewNow(),
        canvas: { w: sizeNow.current.width, h: sizeNow.current.height },
        // (one turning once round as the talk found it: as it comes back to)
        turns: turnsBeforeOnce(store, s.turns3d),
        texts: { open: s.textsOpen, pdf: s.pdfShown, text: s.textShown, steps: s.stepListShown, cover: s.textsOpen ? s.cover : 0 },
        madeFull: false,
        top: 0,
        flight: null,
        free: null,
        fading: false,
        veil: 0,
        press: null,
        spins: new Map(),
        typed: "",
        screen: null,
        presenter: presenterFor(images, () => run.current),
        images,
        link: null,
        countTimer: null,
        pointerTimer: null,
        detach: () => undefined,
      };
      run.current = r;
      setTalkPresenter(store, r.presenter);
      stage.top = 0;
      turningBack.current = null;
      setViewDriven(cam, true);
      if (s.textsOpen) s.closeTexts();
      setPresentingWindow(true);
      void windowFullScreen(true).then(({ made, top, presenter }) => {
        if (run.current !== r) {
          if (made || presenter) void windowFullScreen(false);
          return;
        }
        r.madeFull = made || presenter;
        r.presenter.given(presenter);
        // (another screen, and the presenter's view on it: told where the talk is, and heard)
        if (presenter) {
          r.images.open();
          r.link = toPresenter((a) => act(r, r.presenter.heard(a)));
          void r.link.ready.then(() => r.presenter.say());
        }
        clear(r, top);
      });
      if (stage.veil) stage.veil.style.transition = "";
      const detach = attach(r);
      const unheard = fullScreenLeft(() => st().endPresenting());
      r.detach = () => (detach(), unheard());
      showPointer(r);
      goTo(r, at);
    };

    // ended - at the slide `last`, if it is there still: the window as it was, the view going to that slide, the molecules turning back
    const finish = (r: Run, settle: boolean, last?: number) => {
      r.detach();
      // (said once the talk is over: src/ui/notices.ts)
      if (r.presenter.missing) useNotices.on(store).getState().show({ id: "presenter's view", title: "No presenter's view", text: "The presenter's view did not open, so the notes were not shown." });
      r.presenter.end();
      setTalkPresenter(store, null);
      r.link?.close();
      // (once the page is back as it was: letting go of it takes a moment)
      setTimeout(() => r.images.close(), 1000);
      // (one turning once is turned back as the others are)
      dropTurnsOnce(store);
      if (r.countTimer != null) window.clearTimeout(r.countTimer);
      if (r.pointerTimer != null) window.clearTimeout(r.pointerTimer);
      run.current = null;
      if (stage.veil) {
        // (the veil going, not gone at once)
        stage.veil.style.transition = "opacity 220ms cubic-bezier(0.4, 0, 0.6, 1)";
      }
      layVeil(stage, 0, false);
      if (stage.count) stage.count.style.opacity = "0";
      if (stage.screen) stage.screen.style.opacity = "0";
      if (stage.layer) stage.layer.style.cursor = "";
      setViewDriven(cam, false);
      setPresentingWindow(false);
      if (r.madeFull)
        void windowFullScreen(false).then(() =>
          // (the page back in its window: nothing on it holding the keys - a tab's close button taken as the page came back, a key would close it)
          requestAnimationFrame(() => {
            // (an element of a site's page keeps the keys it had)
            const a = host === windowHost ? document.activeElement : null;
            if (a instanceof HTMLElement && a !== document.body) a.blur();
          }),
        );
      if (!settle) return;
      // (at the last slide shown, as the editing view has it - or, gone, back where it was - less the half of the column the view goes as the column opens again: FollowCover)
      const s = st();
      const again = columnAgain(s, r.texts);
      const cover = again ? r.texts.cover : 0;
      const slide = last != null ? talkOf(s.slides)[last] : undefined;
      const back = slide ? talkEnd(slide, r.canvas.w, r.canvas.h, cover) : { ...r.before, x: r.before.x - cover / 2 / r.before.zoom };
      setViewGoal(cam, cover > 0 ? besideColumn(back) : back);
      const from = new Map<number, THREE.Quaternion>();
      for (const m of s.molecules3d) {
        const now = s.turns3d[m.id];
        const was = r.turns[m.id];
        if (now === was) continue;
        from.set(m.id, now ? new THREE.Quaternion(...now) : new THREE.Quaternion());
      }
      if (from.size) turningBack.current = { from, to: r.turns, start: performance.now() };
      s.endTalkLooks();
      // (the column as it was, on what it showed - shown there, not flown to: the view stays on its way to the slide)
      if (again) openColumnAgain(s, again);
      invalidate();
    };

    // (a slide that came by a fade is there: seen to in the next frame, and the veil laid again)
    const stopFades = fades.on(() => {
      if (run.current && (run.current.fading || !stage.veiled)) invalidate();
    });
    let was = store.getState().presenting;
    const unsubscribe = store.subscribe((s, last) => {
      const now = s.presenting;
      if (now === was) {
        if (now && run.current && !drawnAlike(s, last)) run.current.presenter.say();
        return;
      }
      const before = was;
      was = now;
      if (now && !before) begin(now.at);
      else if (now && before && run.current) {
        const slide = talkOf(s.slides)[before.at];
        if (now.at !== before.at) goTo(run.current, now.at, before.at);
        // (a step on a slide the view was moved from freely: seen on it, the view back there - but for what comes by itself as it is moved)
        else if (run.current.free && slide && doneOn(before, slide) >= 0) goTo(run.current, now.at, null, false);
      }
      else if (!now && run.current) finish(run.current, true, before?.at);
      if (now) run.current?.presenter.say();
    });
    if (was && !run.current) begin(was.at);
    return () => {
      unsubscribe();
      stopFades();
      if (run.current) finish(run.current, false);
    };
  }, [store, camera, gl, invalidate, host]);

  useFrame((_, dt) => {
    const cam = camera as THREE.OrthographicCamera;
    const back = turningBack.current;
    if (back) {
      const t = Math.min(1, (performance.now() - back.start) / TURN_BACK_MS);
      const k = easeInOut(t);
      const st = store.getState();
      for (const [id, from] of back.from) {
        const to = back.to[id];
        const q = from.clone().slerp(to ? new THREE.Quaternion(...to) : new THREE.Quaternion(), k);
        if (t >= 1 && !to) st.resetTurn3d(id);
        else st.setTurn3d(id, (t >= 1 && to ? to : [q.x, q.y, q.z, q.w]) as Turn3D);
      }
      if (t >= 1) turningBack.current = null;
      invalidate();
    }
    const r = run.current;
    if (!r) return;
    const st = store.getState();
    const s = st.presenting ? talkOf(st.slides)[st.presenting.at] : undefined;
    const w = size.width;
    const h = size.height;
    let moving = false;
    const keeps = talkFadesOf(store).keeps;
    // the view: on its way to a slide, moved freely, or at the slide - following it as the canvas grows to the screen
    // (how far on its way the view is, and from which slide: the screen's frame goes with it)
    let flightT: number | null = null;
    let flightFrom: number | null = null;
    if (r.flight) {
      const t = (performance.now() - r.flight.start) / r.flight.ms;
      flightT = Math.min(1, Math.max(0, t));
      flightFrom = r.flight.from;
      const v = r.flight.path.at(easeInOut(t));
      cam.position.x = v.x;
      cam.position.y = v.y;
      cam.zoom = zoomOf(v, w);
      if (t >= 1) {
        r.flight = null;
        st.presentCome();
      }
      moving = true;
    } else if (r.fading && s) {
      // (at the slide from the first, what was seen before gone from over it as the page is drawn: ./TalkPage)
      const goal = slideFit(s, w, h, r.top);
      cam.position.x = goal.x;
      cam.position.y = goal.y;
      cam.zoom = goal.zoom;
      if (!keeps) {
        r.fading = false;
        st.presentCome();
      }
    } else {
      const goal = r.free ?? (s ? slideFit(s, w, h, r.top) : null);
      if (goal) {
        const d = Math.min(dt, 1 / 20);
        const zoom = Math.exp(follow(Math.log(cam.zoom || 1), Math.log(goal.zoom), d, TAU.move));
        const x = follow(cam.position.x, goal.x, d, TAU.move);
        const y = follow(cam.position.y, goal.y, d, TAU.move);
        const there = Math.abs(Math.log(zoom / goal.zoom)) < 1e-4 && Math.hypot(goal.x - x, goal.y - y) * zoom < 0.05;
        cam.position.x = there ? goal.x : x;
        cam.position.y = there ? goal.y : y;
        cam.zoom = there ? goal.zoom : zoom;
        moving ||= !there;
      }
    }
    cam.updateProjectionMatrix();
    // the veil over the screen about the slide's frame: there at a slide that does not show the page about it - and on the
    // way from one to the next, the frame black about all along (the maintainer, 2026-10-19: it went white as the view
    // went, and black again as it came), unless both show the page about them; gone while the view is moved freely
    const stage = stageOf(store);
    const left = flightFrom != null ? talkOf(st.slides)[flightFrom] : undefined;
    const veilTo = s && !r.free && (flightT != null ? !(s.around && (left?.around ?? true)) : !s.around) ? 1 : 0;
    r.veil = r.fading || Math.abs(r.veil - veilTo) < 0.002 ? veilTo : follow(r.veil, veilTo, Math.min(dt, 1 / 20), VEIL_TAU);
    if (r.veil !== veilTo) moving = true;
    if (stage.veil && s) {
      // (while a slide comes by a fade, the page is drawn with what is black about each of the two: ./TalkPage)
      layVeil(stage, r.veil, keeps);
      const z = cam.zoom;
      // (at a slide, where it is drawn; on the way, the screen's frame - where the slide left was shown, going to where the
      // next one will be, as the view goes - not where the slides are: the page is seen within it as the view moves)
      const rect =
        flightT != null
          ? rectBetween(frameOnScreen(left ?? s, w, h, r.top), frameOnScreen(s, w, h, r.top), easeInOut(flightT))
          : { left: w / 2 + (s.x - s.w / 2 - cam.position.x) * z, top: h / 2 - (s.y + s.h / 2 - cam.position.y) * z, width: s.w * z, height: s.h * z };
      stage.black = { frame: rect, width: w, height: h, dark: r.veil };
      bandsAbout(rect, w, h).forEach(([x, y, bw, bh], i) => {
        const el = stage.bands[i];
        if (!el) return;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.style.width = `${bw}px`;
        el.style.height = `${bh}px`;
      });
    }
    if (moving) invalidate();
  }, FRAME_ORDER.camera);
  // molecules let go while turning, turning on and slowing: drawn in the frame that turns them (../components/useCoasting)
  useCoasting(
    () => run.current?.spins,
    (id, axis, angle) => {
      const was = store.getState().turns3d[id];
      const q = was ? new THREE.Quaternion(...was) : new THREE.Quaternion();
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle)).normalize();
      store.getState().setTurn3d(id, [q.x, q.y, q.z, q.w] as Turn3D);
    },
    () => style3dOf(store.getState()).turnDamping,
  );

  return null;
}
