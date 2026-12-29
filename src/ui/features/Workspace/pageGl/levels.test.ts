import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cutOut } from "../components/cutOut";
import { AS_ITS_OWN, atLevel, hitsOnTop, levelOfObject, OVER_ALL, renderPage, solidAt, topLevel, UNDER_INK } from "./levels";

/** A mesh named `name`, at an order of drawing. */
function mesh(name: string, order = 0, material: THREE.Material = new THREE.MeshBasicMaterial()): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), material);
  m.name = name;
  m.renderOrder = order;
  return m;
}
function group(userData: object, ...of: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.userData = userData;
  g.add(...of);
  return g;
}
/** A renderer that draws nothing, telling what each of its calls would have drawn, as the camera's layers have it. */
function recorder(see: (o: THREE.Mesh) => string = (o) => o.name) {
  const calls: { drawn: string[]; background: unknown; autoClear: boolean; shadows: boolean }[] = [];
  const cleared: boolean[][] = [];
  const camera = new THREE.OrthographicCamera();
  const r = {
    autoClear: true,
    shadowMap: { enabled: true, needsUpdate: true },
    clear: (...of: boolean[]) => void cleared.push(of),
    render(page: THREE.Scene) {
      const drawn: string[] = [];
      page.traverseVisible((o) => {
        if ((o as THREE.Mesh).isMesh && camera.layers.test(o.layers)) drawn.push(see(o as THREE.Mesh));
      });
      calls.push({ drawn, background: page.background, autoClear: this.autoClear, shadows: this.shadowMap.needsUpdate });
      this.shadowMap.needsUpdate = false;
    },
  };
  return { r: r as unknown as THREE.WebGLRenderer, raw: r, calls, cleared, camera };
}

describe("the page drawn by level", () => {
  const page = () => {
    const s = new THREE.Scene();
    s.background = new THREE.Color("#ffffff");
    s.add(group(atLevel(2), mesh("top"), mesh("its handle", 41)), group(atLevel(undefined), mesh("usual"), group(OVER_ALL, mesh("its mark"))), mesh("frame"), group(atLevel(-1), mesh("under"), group(AS_ITS_OWN, mesh("under too"))));
    return s;
  };

  it("is drawn from the back, each level by itself, what lies over everything last", () => {
    const s = page();
    const { r, calls, cleared, camera } = recorder();
    renderPage(r, s, camera, true);
    expect(calls.map((c) => c.drawn)).toEqual([["under", "under too"], ["usual"], ["top"], ["its handle", "its mark", "frame"]]);
    // (the colour drawn so far kept, how deep it lies cleared)
    expect(cleared).toEqual([[false, true, true], [false, true, true], [false, true, true]]);
    expect(calls.map((c) => c.autoClear)).toEqual([true, false, false, false]);
    expect(calls.map((c) => c.background !== null)).toEqual([true, false, false, false]);
  });

  it("leaves everything as it was", () => {
    const s = page();
    const background = s.background;
    const { r, camera } = recorder();
    const masks = () => {
      const out: number[] = [];
      s.traverse((o) => out.push(o.layers.mask));
      return out;
    };
    const was = masks();
    renderPage(r, s, camera, true);
    expect(masks()).toEqual(was);
    expect(s.background).toBe(background);
    expect(s.matrixWorldAutoUpdate).toBe(true);
    expect(r.autoClear).toBe(true);
  });

  it("is drawn in one go where nothing has a level", () => {
    const s = page();
    const { r, calls, cleared, camera } = recorder();
    renderPage(r, s, camera, false);
    expect(calls).toHaveLength(1);
    expect(calls[0].drawn).toHaveLength(7);
    expect(cleared).toEqual([]);
  });

  it("draws nothing that is out of sight, or on a layer of its own", () => {
    const s = page();
    const hidden = group(atLevel(1), mesh("hidden"));
    hidden.visible = false;
    const apart = mesh("apart");
    apart.layers.set(2);
    s.add(hidden, group(atLevel(1), apart));
    const { r, calls, camera } = recorder();
    renderPage(r, s, camera, true);
    expect(calls.flatMap((c) => c.drawn)).not.toContain("hidden");
    expect(calls.flatMap((c) => c.drawn)).not.toContain("apart");
    expect(apart.layers.mask).toBe(4);
  });

  it("casts the shadows with the molecules, and lays their shade on each level that has one", () => {
    const s = page();
    const shade = mesh("shade", 100.5, new THREE.MeshBasicMaterial({ depthTest: false }));
    shade.userData.overSolids = true;
    s.add(group(solidAt(1), mesh("molecule", 100)), shade);
    const material = shade.material as THREE.Material;
    const { r, calls, camera } = recorder((o) => (o === shade ? `shade ${material.depthTest && material.depthFunc === THREE.GreaterDepth}` : o.name));
    renderPage(r, s, camera, true);
    expect(calls.map((c) => c.drawn)).toEqual([["under", "under too"], ["usual"], ["molecule", "shade true"], ["top"], ["its handle", "its mark", "frame"]]);
    expect(calls.map((c) => c.shadows)).toEqual([false, false, true, false, false]);
    expect(material.depthTest).toBe(false);
  });

  it("blends a mark that lies under the ink so, over what is drawn, and as ever where the page is drawn in one go", () => {
    const s = page();
    const faint = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, ...UNDER_INK });
    const solid = new THREE.MeshBasicMaterial({ ...UNDER_INK });
    s.add(mesh("faint", 0, faint), mesh("solid", 0, solid), mesh("plain", 0));
    const says = (o: THREE.Mesh) => {
      const m = o.material as THREE.Material;
      return `${o.name} ${m.blending === THREE.CustomBlending ? (m.blendEquation === THREE.MinEquation ? "darker" : "times") : "over"}`;
    };
    const { r, calls, camera } = recorder(says);
    renderPage(r, s, camera, true);
    expect(calls[calls.length - 1].drawn.slice(-3)).toEqual(["faint times", "solid darker", "plain over"]);
    expect(faint.blending).toBe(THREE.NormalBlending);
    renderPage(r, s, camera, false);
    expect(calls[calls.length - 1].drawn.slice(-3)).toEqual(["faint over", "solid over", "plain over"]);
  });

  it("on no paper blends such a mark with what is drawn, how much there is of it kept, then lays it under that, and all else over", () => {
    const s = page();
    s.userData.noPaper = true;
    const solid = cutOut(new THREE.MeshBasicMaterial({ ...UNDER_INK }), new THREE.Color("#aaccff"));
    const marked = mesh("solid", 0, solid);
    s.add(marked, mesh("plain", 0));
    const { r, calls, camera } = recorder((o) => {
      const m = o.material as THREE.Material;
      if (o !== marked) return o.name;
      const how = m.blendSrc === THREE.OneMinusDstAlphaFactor && m.blendDst === THREE.OneFactor ? "under" : m.blendEquation === THREE.MinEquation && m.blendDstAlpha === THREE.OneFactor && m.blendSrcAlpha === THREE.ZeroFactor ? "darker" : "?";
      return `solid ${how} ${m.userData.cut.value}`;
    });
    renderPage(r, s, camera, true);
    const drawn = calls.map((c) => c.drawn);
    expect(drawn.slice(-3, -1)).toEqual([["solid darker 0"], ["solid under 1"]]);
    expect(drawn[drawn.length - 1]).toContain("plain");
    expect(drawn[drawn.length - 1].join()).not.toMatch(/solid/);
    expect([solid.blendSrc, solid.blendDst, solid.blendSrcAlpha]).toEqual([THREE.OneFactor, THREE.ZeroFactor, null]);
    expect(marked.layers.mask).toBe(1);
  });
});

describe("what the pointer takes", () => {
  const at = new THREE.Vector3();
  const hit = (object: THREE.Object3D, instanceId?: number) => ({ object, point: at, ...(instanceId === undefined ? {} : { instanceId }) });

  it("finds the level a thing lies on by what it is in, or by which of many it is", () => {
    const own = mesh("own");
    group(atLevel(3), group(AS_ITS_OWN, own));
    expect(levelOfObject(own)).toBe(3);
    own.renderOrder = 42;
    expect(levelOfObject(own)).toBeNull();
    expect(levelOfObject(mesh("loose"))).toBeNull();
    const atoms = mesh("atoms");
    atoms.userData.pageLevelOf = (i: number) => [0, 5][i];
    group(atLevel(0), atoms);
    expect(levelOfObject(atoms, 1)).toBe(5);
  });

  it("is what lies on the highest level there, and what lies over everything before it", () => {
    const [low, high, high2, handle] = [mesh("low"), mesh("high"), mesh("high2"), mesh("handle", 42)];
    group(atLevel(undefined), low);
    group(atLevel(1), high, high2, handle);
    const hits = [hit(low), hit(high), hit(high2), hit(handle)];
    expect(hitsOnTop(hits).map((h) => h.object.name)).toEqual(["handle", "high", "high2"]);
    expect(topLevel(hits)).toBe(1);
    expect(topLevel([hit(handle)])).toBe(-Infinity);
  });

  it("is not a thing met by the box round it that says the point is not on it", () => {
    const [low, box] = [mesh("low"), mesh("box")];
    group(atLevel(0), low);
    group(atLevel(1), box);
    box.userData.takes = () => false;
    expect(hitsOnTop([hit(box), hit(low)]).map((h) => h.object.name)).toEqual(["low"]);
    expect(topLevel([hit(box), hit(low)])).toBe(0);
  });
});
