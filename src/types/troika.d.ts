// The part of troika-three-text Meno uses directly; drei, which draws the
// text, brings the rest. The package has no types of its own.
declare module "troika-three-text" {
  import type { InstancedBufferGeometry, Material, Mesh, Texture } from "three";
  /** A text's letters as one mesh: each letter a box, drawn by its number on the sheet. */
  export class GlyphsGeometry extends InstancedBufferGeometry {
    updateGlyphs(bounds: Float32Array, indices: Float32Array, blockBounds: readonly number[], chunkedBounds: null, colors: null): void;
    updateAttributeData(name: string, data: Uint16Array | Float32Array, itemSize: number): void;
  }
  /** A text's letters as they are set, and the sheet they are drawn from. */
  export type TextRenderInfo = { sdfTexture: Texture; glyphBounds: Float32Array; glyphAtlasIndices: Float32Array; blockBounds: number[] };
  /** A text, its letters set off the page's thread (`sync`) and drawn as one mesh. */
  export class Text extends Mesh {
    text: string;
    font: string | null;
    fontSize: number;
    color: string | number | null;
    fillOpacity: number;
    anchorX: number | string;
    anchorY: number | string;
    outlineWidth: number | string;
    outlineColor: string | number;
    outlineOpacity: number;
    strokeOpacity: number;
    material: Material;
    sync(callback?: () => void): void;
    dispose(): void;
    /** Its letters as they are set, and the sheet they are drawn from: none, before they are. */
    readonly textRenderInfo: TextRenderInfo | null;
    _textRenderInfo: TextRenderInfo | null;
    geometry: GlyphsGeometry;
    _needsSync?: boolean;
    _isSyncing?: boolean;
  }
  /** Where a text's letters are among those its batch draws: `index`, which of its members it is, -1 where it is not drawn. */
  export type Packed = { index: number; glyphCount: number; dirty: boolean };
  /** Texts added to it drawn in one draw call, each by its own matrix, colour and opacity. */
  export class BatchedText extends Text {
    addText(text: Text): void;
    createDerivedMaterial(base: import("three").Material): import("three").Material;
    removeText(text: Text): void;
    /** The texts added to it, each with where its letters are among those it draws. */
    _members: Map<Text, Packed>;
    updateBounds(): void;
  }
  export function configureTextBuilder(config: {
    defaultFontURL?: string | null;
    unicodeFontsURL?: string | null;
    sdfGlyphSize?: number;
    useWorker?: boolean;
  }): void;
  /** Reads a font's file, and draws `characters` of it, ahead of the first text set in it: `callback` once done. */
  export function preloadFont(options: { font?: string; characters?: string | string[]; sdfGlyphSize?: number }, callback: () => void): void;
}

// troika-three-text's own helper for materials (a dependency of it): a
// material derived from another, its shaders rewritten.
declare module "troika-three-utils" {
  import type { Material } from "three";
  export function createDerivedMaterial<M extends Material>(
    base: M,
    options: { chained?: boolean; customRewriter?: (shaders: { vertexShader: string; fragmentShader: string }) => { vertexShader: string; fragmentShader: string } },
  ): M;
}
