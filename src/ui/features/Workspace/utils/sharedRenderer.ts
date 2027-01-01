/**
 * One WebGL renderer drawn on by several: the workspaces' pages
 * (./pageRenderer), and the pictures and previews (./pictureRenderer). The
 * system's web view lets a window hold sixteen WebGL contexts, all told -
 * those let go of not leaving the count for a while - and past them takes
 * the one used longest ago away, for good: what it drew, a page or the
 * letters of every page, is blank from then on. So a renderer is kept, and
 * each that draws has a view of it (`ViewOf`): to what draws it is a
 * renderer of its own - its size, its colours, its shadows its own, whoever
 * drew in between - and it makes no context.
 *
 * A context can still be taken away (the system's graphics starting anew):
 * the renderer is then made again, and what is drawn with it goes up to the
 * graphics card again as it is next drawn. What only the card held - a
 * picture drawn into a target - is drawn again by who drew it, which hears
 * of it (`useRenewals`).
 */
import * as THREE from "three";
import { useCallback, useSyncExternalStore } from "react";
import { watchShaderErrors } from "./menoShader";

type Renderer = THREE.WebGLRenderer;

/** What a renderer is set to by what draws with it, each view's own: as three.js makes it, to begin with. */
const asMade = () => ({
  toneMapping: THREE.NoToneMapping as THREE.ToneMapping,
  toneMappingExposure: 1,
  outputColorSpace: THREE.SRGBColorSpace as string,
  autoClear: true,
  autoClearColor: true,
  autoClearDepth: true,
  autoClearStencil: true,
  sortObjects: true,
  clippingPlanes: [] as THREE.Plane[],
  localClippingEnabled: false,
});

/** What draws, or has to do with drawing, on the screen itself: only for the view shown there. */
const ON_SCREEN = new Set<PropertyKey>(["clear", "clearColor", "clearDepth", "clearStencil", "setViewport", "setScissor", "setScissorTest", "copyFramebufferToTexture"]);

/** Waited before a renderer that could not be made is tried again: longer each time, no longer than `RETRY_MOST_MS`. */
const RETRY_MS = 250;
const RETRY_MOST_MS = 8000;

/** A renderer kept, and the views drawn on it. */
export abstract class SharedRenderer {
  private kept: Renderer | null = null;
  /** The view whose settings the renderer has now. */
  private set: ViewOf | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  protected readonly views = new Set<ViewOf>();

  /** `make`: the renderer, on a canvas of its own. */
  constructor(private readonly make: () => Renderer) {}

  /** The renderer: made as it is first asked for (throwing where there is no WebGL). */
  renderer(): Renderer {
    if (!this.kept) this.kept = this.made();
    return this.kept;
  }

  /** The renderer, made again first where its context is gone: heard of only a moment after it is. */
  sound(): Renderer {
    const r = this.renderer();
    if (r.getContext().isContextLost()) this.renew(r, 0);
    return this.renderer();
  }

  /** The renderer where there is one already. */
  protected get now(): Renderer | null {
    return this.kept;
  }

  /** The renderer as `view` has it set. */
  as(view: ViewOf): Renderer {
    const r = this.renderer();
    if (this.set !== view) {
      this.set = view;
      r.setRenderTarget(null);
      r.setScissorTest(false);
      const size = r.getSize(new THREE.Vector2());
      r.setViewport(0, 0, size.x, size.y);
      view.settle(r);
    }
    return r;
  }

  /** Whether `view` has the renderer set as it is now. */
  isSetTo(view: ViewOf): boolean {
    return this.set === view;
  }

  /** The canvas made ready for `view` to draw on; false where it is not to: nothing of it is drawn. */
  abstract ready(view: ViewOf, r: Renderer): boolean;

  /** `view` has drawn on the canvas. */
  drawn(_view: ViewOf, _r: Renderer): void {}

  /** Where the old canvas stood, the new one's to stand. */
  protected replaced(_was: Renderer, _now: Renderer): void {}

  add(view: ViewOf): void {
    this.views.add(view);
  }

  /** `view` draws no more. */
  leave(view: ViewOf): void {
    this.views.delete(view);
    if (this.set === view) this.set = null;
  }

  private made(): Renderer {
    const r = this.make();
    watchShaderErrors(r);
    r.domElement.addEventListener("webglcontextlost", () => {
      if (this.kept === r) this.renew(r, 0);
    });
    return r;
  }

  /** `was`, whose context is gone for good, made again - tried until it can be. */
  private renew(was: Renderer, tries: number): void {
    clearTimeout(this.retry);
    let r: Renderer;
    try {
      r = this.made();
    } catch {
      this.retry = setTimeout(() => this.kept === was && this.renew(was, tries + 1), Math.min(RETRY_MS * 2 ** tries, RETRY_MOST_MS));
      return;
    }
    this.kept = r;
    this.set = null;
    this.replaced(was, r);
    was.dispose();
    for (const v of [...this.views]) v.renewed();
  }
}

/** `of`, holding what is given it and nothing more: no method every object has. */
const bare = (of: object) => Object.assign(Object.create(null) as Record<PropertyKey, unknown>, of);

const viewsOf = new WeakMap<object, ViewOf>();

/** The view a renderer given to what draws is (`ViewOf.gl`); none, for a renderer of its own. */
export function viewOf(gl: Renderer): ViewOf | null {
  return viewsOf.get(gl) ?? null;
}

/** One that draws on a renderer kept for several: `gl`, the renderer as it sees it, and what it has set of it. */
export class ViewOf {
  /** The renderer, to what draws in this view. */
  readonly gl: Renderer;
  /** How wide and high it draws, in the page's pixels, and how many of the screen's go to one. */
  width = 300;
  height = 150;
  ratio = 1;
  /** How often the renderer was made again since the view was. */
  renewals = 0;
  private readonly settings: Record<PropertyKey, unknown> = bare(asMade());
  private readonly clear = { colour: new THREE.Color(0x000000), alpha: 0 };
  private readonly shadowMap = { enabled: false, type: THREE.PCFShadowMap as THREE.ShadowMapType, autoUpdate: true, needsUpdate: false };
  private readonly heard = new Set<() => void>();

  /**
   * On `on`; `canvas`, what `gl.domElement` is - the renderer's own, where
   * none is given - `clearAlpha`, what an empty view is: clear (0) or not.
   */
  constructor(
    readonly on: SharedRenderer,
    readonly canvas: HTMLCanvasElement | null,
    clearAlpha: number,
  ) {
    this.clear.alpha = clearAlpha;
    this.gl = this.facade();
    viewsOf.set(this.gl, this);
    on.add(this);
  }

  /** Its size in the screen's pixels, as three.js makes a canvas's. */
  get deviceSize(): { width: number; height: number } {
    return { width: Math.floor(this.width * this.ratio), height: Math.floor(this.height * this.ratio) };
  }

  /** Its canvas in the page as large as it draws. */
  protected sized(): void {
    if (this.canvas) Object.assign(this.canvas.style, { width: `${this.width}px`, height: `${this.height}px` });
  }

  /** `r` set as this view has it, but for the shadows', set as it draws. */
  settle(r: Renderer): void {
    Object.assign(r, this.settings);
    r.setClearColor(this.clear.colour, this.clear.alpha);
  }

  /** Told as the renderer is made again (`heard`); what it gives stops it. */
  onRenewed(heard: () => void): () => void {
    this.heard.add(heard);
    return () => void this.heard.delete(heard);
  }

  /** Its shadows cast anew at its next drawing: what they were cast in is gone, or holds another's. */
  castAnew(): void {
    this.shadowMap.needsUpdate = true;
  }

  /** The renderer was made again: its shadows are cast anew, and those who hear of it told. */
  renewed(): void {
    this.renewals++;
    this.castAnew();
    for (const f of [...this.heard]) f();
  }

  /** `draw` with the renderer as this view has it: on the screen only where it may (`SharedRenderer.ready`). */
  private with<T>(toScreen: boolean, draw: (r: Renderer) => T): T | undefined {
    const r = this.on.as(this);
    if (toScreen && r.getRenderTarget() === null && !this.on.ready(this, r)) return undefined;
    return draw(r);
  }

  /** `draw` with its shadows as this view has them - and whether they were cast, known after. */
  private shadowed<T>(r: Renderer, draw: () => T): T {
    const { enabled, type, autoUpdate, needsUpdate } = this.shadowMap;
    Object.assign(r.shadowMap, { enabled, type, autoUpdate, needsUpdate });
    try {
      return draw();
    } finally {
      this.shadowMap.needsUpdate = r.shadowMap.needsUpdate;
    }
  }

  private facade(): Renderer {
    const events = new THREE.EventDispatcher();
    const nothing = () => undefined;
    const own: Record<PropertyKey, unknown> = bare({
      shadowMap: this.shadowMap,
      // (no headset: none of the renderer's is this view's)
      xr: Object.assign(events, { enabled: false, isPresenting: false, setAnimationLoop: nothing, getSession: () => null }),
      setSize: (width: number, height: number, updateStyle = true) => {
        // (its canvas as large at its next drawing, not before: made another size it would be blank until then)
        this.width = width;
        this.height = height;
        if (updateStyle) this.sized();
      },
      getSize: (to: THREE.Vector2) => to.set(this.width, this.height),
      setPixelRatio: (ratio: number | undefined) => {
        if (ratio !== undefined) this.ratio = ratio;
      },
      getPixelRatio: () => this.ratio,
      getDrawingBufferSize: (to: THREE.Vector2) => to.set(this.deviceSize.width, this.deviceSize.height),
      setClearColor: (colour: THREE.ColorRepresentation, alpha = 1) => {
        this.clear.colour.set(colour);
        this.clear.alpha = alpha;
        if (this.on.isSetTo(this)) this.on.renderer().setClearColor(this.clear.colour, alpha);
      },
      getClearColor: (to: THREE.Color) => to.copy(this.clear.colour),
      setClearAlpha: (alpha: number) => {
        this.clear.alpha = alpha;
        if (this.on.isSetTo(this)) this.on.renderer().setClearAlpha(alpha);
      },
      getClearAlpha: () => this.clear.alpha,
      render: (scene: THREE.Object3D, camera: THREE.Camera) =>
        this.with(true, (r) => {
          this.shadowed(r, () => r.render(scene, camera));
          if (r.getRenderTarget() === null) this.on.drawn(this, r);
        }),
      compile: (...of: Parameters<Renderer["compile"]>) => this.with(false, (r) => this.shadowed(r, () => r.compile(...of))),
      compileAsync: (...of: Parameters<Renderer["compileAsync"]>) => this.with(false, (r) => this.shadowed(r, () => r.compileAsync(...of))),
      // (the renderer is the others' too: let go of, not disposed)
      dispose: () => this.on.leave(this),
      forceContextLoss: nothing,
      forceContextRestore: nothing,
    });
    if (this.canvas) own.domElement = this.canvas;
    const passed = new Map<PropertyKey, unknown>();
    return new Proxy(own, {
      get: (_, key) => {
        if (key in own) return own[key];
        if (key in this.settings) return this.settings[key];
        const value = Reflect.get(this.on.renderer(), key) as unknown;
        if (typeof value !== "function") return value;
        let f = passed.get(key);
        if (!f) {
          f = (...a: unknown[]) => this.with(ON_SCREEN.has(key), (r) => (Reflect.get(r, key) as (...a: unknown[]) => unknown).apply(r, a));
          passed.set(key, f);
        }
        return f;
      },
      set: (_, key, value) => {
        if (key in this.settings) {
          this.settings[key] = value;
          if (this.on.isSetTo(this)) Reflect.set(this.on.renderer(), key, value);
        } else own[key] = value;
        return true;
      },
      has: (_, key) => key in own || key in this.on.renderer(),
    }) as unknown as Renderer;
  }
}

/** How often the renderer drawn on was made again, since what draws began: what only it held is to be drawn again as this changes. */
export function useRenewals(gl: Renderer): number {
  const view = viewOf(gl);
  const subscribe = useCallback((heard: () => void) => view?.onRenewed(heard) ?? (() => undefined), [view]);
  return useSyncExternalStore(subscribe, () => view?.renewals ?? 0);
}
