/**
 * A window's canvases without a browser, as far as WebGL contexts go: a
 * window holds sixteen, those let go of among them, and past them the one
 * used longest ago is taken away for good - as the system's web view on a
 * Mac does. What a canvas holds is a word for what was drawn on it last:
 * nothing, once it is made another size or its context is gone.
 */
import * as THREE from "three";

const MOST = 16;

export class FakeWindow {
  /** Every context made, in the order made. */
  readonly contexts: FakeContext[] = [];
  /** How many canvases were made. */
  canvases = 0;
  /** No context to be had: the graphics gone for now. */
  refusing = false;
  private clock = 0;

  /** What `document` is, to what makes a canvas. */
  readonly document = { createElement: () => (this.canvases++, new FakeCanvas(this)) };

  get live(): number {
    return this.contexts.filter((c) => !c.lost).length;
  }

  used(c: FakeContext): void {
    c.usedAt = ++this.clock;
  }

  made(canvas: FakeCanvas): FakeContext | null {
    if (this.refusing) return null;
    const c = new FakeContext(canvas);
    this.contexts.push(c);
    this.used(c);
    const held = this.contexts.filter((x) => !x.taken);
    if (held.length > MOST) held.reduce((a, b) => (a.usedAt < b.usedAt ? a : b)).take();
    return c;
  }
}

export class FakeContext {
  readonly MAX_VIEWPORT_DIMS = 1;
  readonly MAX_RENDERBUFFER_SIZE = 2;
  lost = false;
  /** Taken away by the window, not let go of: only then it leaves the count. */
  taken = false;
  usedAt = 0;
  /** The casts of shadows, each by the scene they were cast in. */
  readonly casts: string[] = [];
  /** The shadow maps its graphics memory holds: made as a light first casts (three.js's WebGLShadowMap), given back as they are disposed. */
  readonly shadowMaps = new Set<THREE.WebGLRenderTarget>();
  constructor(readonly canvas: FakeCanvas) {}
  isContextLost(): boolean {
    return this.lost;
  }
  getParameter(of: number): unknown {
    return of === this.MAX_VIEWPORT_DIMS ? [16384, 16384] : 16384;
  }
  /** Gone for good; heard of at once, or - `quietly` - not yet. */
  take(quietly = false): void {
    this.lost = this.taken = true;
    this.canvas.holds = "";
    if (!quietly) this.canvas.dispatchEvent(new Event("webglcontextlost"));
  }
}

export class FakeCanvas extends EventTarget {
  holds = "";
  readonly style: Record<string, string> = {};
  /** The canvases in the same place on the page, this one's among them; none, where it is on no page. */
  place: FakeCanvas[] | null = null;
  /** Seen: what holds it is on the screen. */
  seen = true;
  private size = { width: 300, height: 150 };
  private context: FakeContext | { drawImage: (from: FakeCanvas) => void; globalCompositeOperation: string } | null = null;

  constructor(private readonly win: FakeWindow) {
    super();
  }
  get width(): number {
    return this.size.width;
  }
  set width(n: number) {
    this.size.width = n;
    this.holds = "";
  }
  get height(): number {
    return this.size.height;
  }
  set height(n: number) {
    this.size.height = n;
    this.holds = "";
  }
  setAttribute(): void {}
  getContext(type: string): unknown {
    if (!this.context) this.context = type === "2d" ? { drawImage: (from) => void (this.holds = from.holds), globalCompositeOperation: "" } : this.win.made(this);
    return this.context;
  }
  /** An attribute it, or what it is in, has: none but those a test puts here. */
  within = new Set<string>();
  closest(selector: string) {
    return this.within.has(selector) ? this : null;
  }
  getClientRects(): unknown[] {
    return this.seen ? [{}] : [];
  }
  after(c: FakeCanvas): void {
    c.remove();
    this.place ??= [this];
    this.place.splice(this.place.indexOf(this) + 1, 0, c);
    c.place = this.place;
  }
  remove(): void {
    this.place?.splice(this.place.indexOf(this), 1);
    this.place = null;
  }
  replaceWith(c: FakeCanvas): void {
    if (!this.place) return;
    this.place[this.place.indexOf(this)] = c;
    c.place = this.place;
    this.place = null;
  }
}

/** three.js's renderer, as far as Meno sets and asks it: what it draws is a word - the scene's name, and how it was set. */
export class FakeRenderer {
  readonly domElement: FakeCanvas;
  readonly context: FakeContext;
  readonly shadowMap = { enabled: false, type: THREE.PCFShadowMap, autoUpdate: true, needsUpdate: false };
  readonly debug = {};
  readonly xr = { addEventListener: () => undefined, removeEventListener: () => undefined, isPresenting: false };
  readonly capabilities = { isWebGL2: true, getMaxAnisotropy: () => 1 };
  toneMapping: THREE.ToneMapping = THREE.NoToneMapping;
  toneMappingExposure = 1;
  outputColorSpace: string = THREE.SRGBColorSpace;
  autoClear = true;
  /** Where on the canvas it last drew: the viewport, and the scissor where it cuts. */
  drewIn: { viewport: number[]; scissor: number[] | null } | null = null;
  private size = { x: 300, y: 150, ratio: 1 };
  private viewport = [0, 0, 300, 150];
  private scissor = [0, 0, 300, 150];
  private scissored = false;
  private target: object | null = null;
  private clear_ = { colour: new THREE.Color(0), alpha: 1 };

  constructor(of: { canvas?: FakeCanvas } = {}) {
    this.domElement = of.canvas ?? ((globalThis as unknown as { document: FakeWindow["document"] }).document.createElement() as FakeCanvas);
    const context = this.domElement.getContext("webgl2") as FakeContext | null;
    if (!context) throw new Error("no WebGL");
    this.context = context;
  }
  getContext(): FakeContext {
    return this.context;
  }
  getSize(to: THREE.Vector2): THREE.Vector2 {
    return to.set(this.size.x, this.size.y);
  }
  getPixelRatio(): number {
    return this.size.ratio;
  }
  setDrawingBufferSize(x: number, y: number, ratio: number): void {
    this.size = { x, y, ratio };
    this.domElement.width = Math.floor(x * ratio);
    this.domElement.height = Math.floor(y * ratio);
    this.setViewport(0, 0, x, y);
  }
  setSize(x: number, y: number): void {
    this.setDrawingBufferSize(x, y, this.size.ratio);
  }
  setPixelRatio(ratio: number): void {
    this.setDrawingBufferSize(this.size.x, this.size.y, ratio);
  }
  setViewport(...at: number[]): void {
    this.viewport = at;
  }
  setScissor(...at: number[]): void {
    this.scissor = at;
  }
  setScissorTest(on: boolean): void {
    this.scissored = on;
  }
  getRenderTarget(): object | null {
    return this.target;
  }
  setRenderTarget(t: object | null): void {
    this.target = t;
  }
  setClearColor(c: THREE.ColorRepresentation, alpha: number): void {
    this.clear_ = { colour: new THREE.Color(c), alpha };
  }
  setClearAlpha(alpha: number): void {
    this.clear_.alpha = alpha;
  }
  /** The canvas emptied: white, or whatever it is cleared to. */
  clear(): void {
    if (!this.target && !this.context.lost) this.domElement.holds = `empty #${this.clear_.colour.getHexString()}/${this.clear_.alpha}`;
  }
  render(scene: THREE.Object3D): void {
    if (this.context.lost) return;
    (this.domElement as unknown as { win: FakeWindow }).win.used(this.context);
    if (this.shadowMap.enabled && (this.shadowMap.autoUpdate || this.shadowMap.needsUpdate)) this.cast(scene);
    this.shadowMap.needsUpdate = false;
    if (this.target) return;
    this.drewIn = { viewport: this.viewport, scissor: this.scissored ? this.scissor : null };
    this.domElement.holds = `${scene.name} tone ${this.toneMapping} clear ${this.clear_.alpha}`;
  }
  private cast(scene: THREE.Object3D): void {
    const { casts, shadowMaps } = this.context;
    casts.push(scene.name);
    scene.traverse((o) => {
      const light = o as THREE.DirectionalLight;
      if (!light.isDirectionalLight || !light.castShadow) return;
      light.shadow.map ??= new THREE.WebGLRenderTarget(light.shadow.mapSize.x, light.shadow.mapSize.y);
      const map = light.shadow.map as THREE.WebGLRenderTarget;
      if (shadowMaps.has(map)) return;
      shadowMaps.add(map);
      map.addEventListener("dispose", () => void shadowMaps.delete(map));
    });
  }
  compile(): void {}
  compileAsync(): Promise<void> {
    return Promise.resolve();
  }
  initTexture(): void {}
  dispose(): void {}
  forceContextLoss(): void {
    this.context.lost = true;
  }
}
