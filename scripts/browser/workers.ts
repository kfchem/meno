/**
 * Every worker the element's page starts, with a real question for each and the answer it is to give: Node's own, by the function the worker
 * calls, or a structure known otherwise. Each is started in a browser from the built files and asked (element.ts), those too that nothing in
 * an element comes to by itself: a worker imports the page's own files there (vite.workers.ts), and one that needs what only a page has
 * fails as it starts. workers.test.ts holds the list to the workers the sources start.
 */
import { readFileSync } from "node:fs";
import { minimiseAsked } from "../../src/lib/calc/minimiseWork";
import { menoAnswer } from "../../src/lib/calc/menoReads";
import { pack } from "../../src/lib/calc/packed";
import { floatsText } from "../../src/lib/calc/results";
import { constitutionKey, type IdentityInput } from "../../src/lib/chem/identity";
import { hydrogensByShape, type ShapedAtom } from "../../src/lib/chem/hydrogensByShape";
import { freeOfCage } from "../../src/lib/chem/perception/projection/cageWords";
import { mapOnto, mapReaction } from "../../src/lib/chem/reactionMap";
import { sn2 } from "../../src/lib/chem/reactionMap.fixtures";
import { stereoIn3d } from "../../src/lib/chem/stereoIn3d";
import { superposedEach } from "../../src/lib/chem/superpose";
import { molecule, moved, ring } from "../../src/lib/chem/superpose.fixtures";
import { menoFileBytes } from "../../src/lib/doc/menoFile";
import type { FigureDrawn } from "../../src/lib/figure/drawn";
import gibberellicAt from "../../src/lib/figure/fixtures/pictures/gibberellic-acid-nature-300dpi.json";
import { drawingOf } from "../../src/lib/layout/drawingOf";
import { layout2D } from "../../src/lib/layout/engine";
import { smilesInput } from "../../src/lib/layout/smilesInput";
import type { Box, PageObject } from "../../src/lib/pdf/figures";
import type { PageText } from "../../src/lib/pdf/text";
import { cipAnswersOf, cipJobsOf } from "../../src/ui/features/Workspace/chem/cipMarks";
import { RoundsSeen } from "../../src/ui/features/Workspace/chem/conformerRounds";
import { countedOf } from "../../src/ui/features/Workspace/chem/countedOf";
import { formulaRead } from "../../src/ui/features/Workspace/chem/formulaRead";
import { Growing, roundSent, roundTaken, type ShownWith } from "../../src/ui/features/Workspace/chem/growing";
import { patternPlaces, type PatternAsked } from "../../src/ui/features/Workspace/chem/patternPlaces";
import { identityInputOf, identityOfDrawn } from "../../src/ui/features/Workspace/chem/identityOf";
import { asThePageShows } from "../../src/ui/features/Workspace/chem/pageConformers";
import { CHLOROETHANE, chloroethane, roundOf } from "../../src/ui/features/Workspace/chem/testdata/turnedConformers";
import { rewritten } from "../../src/ui/features/Workspace/conversation/rewriteDraft";
import { sharedAsked, sharedIn } from "../../src/ui/features/Workspace/utils/atomsShared";
import { pictureResult } from "../../src/ui/features/Workspace/utils/figures";
import page from "../../src/ui/features/Workspace/utils/fixtures/lens-scope-page.json";
import type { MeshGrid } from "../../src/ui/features/Workspace/utils/isosurface";
import { kept, Ways } from "../../src/ui/features/Workspace/utils/surfaceWay";
import type { SurfaceQuestion } from "../../src/ui/features/Workspace/utils/surfaceWorker";
import { occlusionOf } from "../../src/ui/features/Workspace/utils/occlusion3d";
import { drawnFromSmiles } from "../../src/ui/features/Workspace/utils/smilesDrawn";
import { figureRead } from "../../src/ui/features/Workspace/utils/structuresRead";
import type { FigureRead } from "../../src/lib/figure/read";
import { measuredOf } from "../../src/ui/features/Workspace/workflow/copies";
import { sameAs } from "./read";

/** A question of a worker: what it is sent, one message after another, and the answer its last message is to be, or whether that is right. */
type Asked = { sent: readonly object[]; answer: object | ((said: Record<string, unknown>) => boolean); /** How many answers it gives, what it says on the way aside: 1 where not said. */ answers?: number };

const bytes = (path: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(`../../src/${path}`, import.meta.url))).buffer;
const GIBBERELLIC_PNG = "lib/figure/fixtures/pictures/gibberellic-acid-nature-300dpi.png";
const GIBBERELLIC_ACID = "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O";
const ALANINE = "C[C@H](N)C(=O)O";
/** Butan-2-ol with nothing said of its stereocentre. */
const OPEN_BUTANOL = "CC(O)CC";
const NORBORNANE = "C1CC2CCC1C2";
/** Where a carboxylic acid is found in alanine drawn. */
const ALANINE_ASKED: PatternAsked = { smarts: "C(=O)[OX2;H1]", page: 1, model: drawnFromSmiles(ALANINE), molecules: [] };
const input = (smiles: string): IdentityInput => identityInputOf(drawnFromSmiles(smiles)).input;

/** Ethanol's heavy atoms, in angstroms. */
const ETHANOL: { atoms: ShapedAtom[]; bonds: { a1: number; a2: number; order: number }[] } = {
  atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 1.52, y: 0, z: 0 }, { el: "O", x: 2.0, y: 1.34, z: 0 }],
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }],
};
/** Bromochlorofluoromethane, one of its two hands, in angstroms. */
const CHFCLBR: Parameters<typeof stereoIn3d> = [
  ["C", "H", "F", "Cl", "Br"].map((el) => ({ el })),
  [1, 2, 3, 4].map((a2) => ({ a1: 0, a2, order: 1 })),
  [0, 0, 0, 0.63, 0.63, 0.63, -0.79, -0.79, 0.79, -1.01, 1.01, -1.01, 1.12, -1.12, -1.12],
];
const WATER_XYZ = "3\nwater\nO 0 0 0.117\nH 0 0.757 -0.469\nH 0 -0.757 -0.469\n";
/** Chloroethane's methyl turned by 60 degrees and by none, the first the lower. */
const TURNED = { frames: [chloroethane([60, 180, 300]), chloroethane([0, 120, 240])], energies: [-539.1, -539.095] };
/** Nothing left open, one part: nothing to choose, to check or to set side by side. */
const PLAIN = { open: { drawn: { atoms: [], bonds: [] }, configured: { atoms: {}, bonds: {} }, left: { atoms: [], bonds: [] } }, checks: null, parts: [CHLOROETHANE.atoms.map((_, i) => i)], reflect: false } as unknown as ShownWith;

/** The distance from the middle of a grid of 9 points a side: a sphere, at a value. */
const sphere = () => {
  const values = new Float32Array(9 ** 3);
  for (let i = 0; i < values.length; i++) values[i] = Math.hypot(Math.floor(i / 81) - 4, (Math.floor(i / 9) % 9) - 4, (i % 9) - 4);
  return { values, counts: [9, 9, 9], origin: [-4, -4, -4], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] } as MeshGrid;
};

/** The question of each, by its file's name before `Worker.ts`. */
export const WORKERS: Readonly<Record<string, () => Asked>> = {
  atomMap: () => {
    const { reactant, product } = sn2();
    const of = { reactants: [reactant], products: [product] };
    return { sent: [of], answer: { kind: "done", result: mapReaction(of) } };
  },
  atomsShared: () => {
    const asked = sharedAsked(drawnFromSmiles("CCCCCCCO"), drawnFromSmiles("CCCCCCCN"));
    return { sent: [asked], answer: { ok: true, of: sharedIn(asked) } };
  },
  builtin: () => {
    const asked = { kind: "xyz", op: "read", name: "water.xyz", text: WATER_XYZ } as const;
    return { sent: [asked], answer: { ok: true, result: pack(menoAnswer(asked)).packed } };
  },
  minimise: () => {
    const asked = { restraints: [], field: "MMFF94", steps: 500 } as const;
    const water = { ...asked, atoms: [{ el: "O" }, { el: "H" }, { el: "H" }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], xyz: [0, 0, 0.117, 0, 0.757, -0.469, 0, -0.757, -0.469] };
    // (one the field asked for has nothing for, done by the other: a silver ion on the middle of ethylene's double bond)
    const silver = { ...asked, atoms: [{ el: "Ag", charge: 1 }, ...["C", "C", "H", "H", "H", "H"].map((el) => ({ el }))], bonds: [[1, 2, 2], [1, 3, 1], [1, 4, 1], [2, 5, 1], [2, 6, 1]].map(([a1, a2, order]) => ({ a1, a2, order })), centres: [{ metal: 0, atoms: [1, 2] }], xyz: [0, 0, 2.3, 0.67, 0, 0, -0.67, 0, 0, 1.24, 0.93, -0.1, 1.24, -0.93, -0.1, -1.24, 0.93, -0.1, -1.24, -0.93, -0.1] };
    return { sent: [water, silver], answers: 2, answer: { ok: true, said: minimiseAsked(silver) } };
  },
  cageTip: () => {
    const { atoms, bonds } = drawingOf(drawnFromSmiles(NORBORNANE));
    return { sent: [{ atoms, bonds }], answer: { ok: true, free: freeOfCage(atoms, bonds) } };
  },
  cip: () => {
    const model = drawnFromSmiles(ALANINE);
    const [job] = cipJobsOf(model, { atoms: [model.atoms[1].id], bonds: [] });
    return { sent: [{ job }], answer: { ok: true, answers: cipAnswersOf(job) } };
  },
  copies: () => {
    const { atoms, bonds } = CHLOROETHANE;
    return { sent: [{ atoms, bonds, xyz: Float64Array.from(TURNED.frames.flat()) }], answer: { ok: true, are: measuredOf({ atoms, bonds, frames: TURNED.frames }) } };
  },
  deciding: () => {
    // (which open places decide, and - where groups are given, here none - the stereoisomers themselves)
    const asked = { input: input(OPEN_BUTANOL), until: Date.now() + 600_000 };
    return { sent: [asked, { ...asked, groups: [] }], answers: 2, answer: { ok: true, counted: countedOf(asked.input, []) } };
  },
  decode: () => {
    const png = new Uint8Array(bytes(GIBBERELLIC_PNG));
    const [width, height] = [16, 20].map((at) => new DataView(png.buffer).getUint32(at));
    return { sent: [{ body: png }], answer: { ok: true, bitmap: { width, height } } };
  },
  formulaRead: () => {
    const { atoms, bonds } = ETHANOL;
    const asked = [atoms, bonds, atoms.flatMap(({ x, y, z }) => [x, y, z])] as unknown as Parameters<typeof formulaRead>;
    return { sent: [{ asked }], answer: { ok: true, formula: formulaRead(...asked) } };
  },
  // (what it takes, timed: no answer known beforehand but that it was read)
  grammar: () => ({ sent: [{ grammar: '@top File { Word+ } @tokens { Word { @asciiLetter+ } space { " " } } @skip { space }', enough: 1000 }], answer: (said) => said.ok === true && typeof said.ms === "number" && said.ms >= 0 }),
  growing: () => {
    const got = roundOf(CHLOROETHANE, TURNED.frames, TURNED.energies);
    const { round } = roundSent(got, TURNED.energies);
    const more = [{ label: "Rounds", text: "one" }];
    const own = new Growing(got.atoms, got.bonds, 5, PLAIN);
    const taken = roundTaken(round);
    own.add(taken.got, taken.energies);
    return { sent: [{ kind: "start", atoms: got.atoms, bonds: got.bonds, window: 5, w: PLAIN }, { kind: "add", round }, { kind: "shown", more }], answers: 2, answer: { kind: "shown", shown: own.shown(more) } };
  },
  hydrogens: () => {
    const asked: Parameters<typeof hydrogensByShape> = [ETHANOL.atoms, ETHANOL.bonds, [3, 2, 1]];
    return { sent: [asked], answer: { hydrogens: hydrogensByShape(...asked) } };
  },
  identity: () => ({ sent: [{ input: input(ALANINE), kind: "constitution" }], answer: { ok: true, found: { text: constitutionKey(input(ALANINE)), complete: true } } }),
  layout: () => ({ sent: [{ input: smilesInput(ALANINE) }], answer: { ok: true, layout: layout2D(smilesInput(ALANINE)) } }),
  menoFile: () => {
    const files = [{ sha256: "a".repeat(64), name: "a.txt", media: "text/plain", data: new TextEncoder().encode("A file kept.") }];
    // (its time of writing is in it: as long as Node's, and a zip)
    return { sent: [{ workspace: "{}", files }], answer: ({ ok, bytes: of }) => ok === true && of instanceof Uint8Array && of.length === menoFileBytes("{}", files).length && of[0] === 0x50 && of[1] === 0x4b };
  },
  occlusion: () => {
    const asked = [Float32Array.of(0, 0, 0, 1.5, 0, 0), Float32Array.of(1.7, 1.5), Float32Array.of(0, 0, 0, 1.5, 0, 0), 4] as const;
    const [places, radii, lines, reach] = asked;
    return { sent: [{ places, radii, lines, reach }], answer: { ok: true, ...occlusionOf(...asked) } };
  },
  pageConformers: () => {
    const round = roundOf(CHLOROETHANE, TURNED.frames, TURNED.energies);
    return { sent: [{ isomers: [round] }], answer: { ok: true, isomers: [asThePageShows(round)] } };
  },
  // (a drawn page's picture of gibberellic acid: the molecule read is that one)
  picture: () => ({
    sent: [{ job: { png: bytes(GIBBERELLIC_PNG), at: gibberellicAt.at, known: [], letters: gibberellicAt.letters } }],
    answer: ({ ok, read }) => {
      if (ok !== true || "none" in (read as object)) return false;
      const got = pictureResult(read as FigureRead, (x, y) => ({ sha256: "a".repeat(64), page: 0, x, y, bond: (read as FigureRead).bond }));
      return !("none" in got) && identityOfDrawn(got.model).text === identityOfDrawn(drawnFromSmiles(GIBBERELLIC_ACID)).text;
    },
  }),
  productsMap: () => {
    const { reactant, product } = sn2();
    const asked = { reference: [reactant], entries: [[product]], o: { bonds: "change" as const } };
    return { sent: [asked], answer: { kind: "done", result: mapOnto(asked.reference, asked.entries, asked.o) } };
  },
  rewrite: () => {
    const model = drawnFromSmiles("CCO");
    const [methyl, methylene] = model.atoms.map((a) => a.id);
    // (its oxygen gone, a nitrogen in its place)
    const asked = { model, nextId: 100, ids: model.atoms.map((a) => a.id), name: "structure:1", text: `[CH3:${methyl}][CH2:${methylene}]N`, where: { room: null, roomSaid: "", inFrame: [] } };
    return { sent: [{ asked }], answer: { ok: true, drafted: rewritten(asked.model, asked.nextId, asked.ids, asked.name, asked.text, asked.where) } };
  },
  rounds: () => {
    const { atoms, bonds } = CHLOROETHANE;
    return { sent: [{ kind: "start", atoms, bonds, window: 5 }, { kind: "add", ...TURNED }], answer: { kind: "added", fresh: new RoundsSeen(atoms, bonds, 5).add(TURNED.frames, TURNED.energies) } };
  },
  pattern: () => ({ sent: [{ asked: ALANINE_ASKED }], answer: { ok: true, found: patternPlaces(ALANINE_ASKED) } }),
  stereo: () => ({ sent: [{ asked: CHFCLBR }], answer: { ok: true, stereo: stereoIn3d(...CHFCLBR) } }),
  // (a page Meno drew, its words invented, with four structures and their numbers)
  structures: () => {
    const text: PageText = { codes: Uint32Array.from(page.text.codes), boxes: Float32Array.from(page.text.boxes), bold: Uint8Array.from(page.text.bold) };
    const job = { objects: page.objects as PageObject[], text, figures: page.figures as Box[], k: 0, drawn: page.drawn[0] as unknown as FigureDrawn, sha256: "b".repeat(64), page: 0 };
    return { sent: [{ job }], answer: { ok: true, read: figureRead(job) } };
  },
  superpose: () => {
    const stays = molecule(ring().map((p) => ["C", p]), ring().map((_, k) => [k, (k + 1) % 6, k % 2 ? 1 : 2]));
    const job = { moves: [moved(stays)], stays };
    return { sent: [{ job }], answer: { answer: superposedEach(job.moves, job.stays) } };
  },
  surface: () => {
    const { values, ...place } = sphere();
    // (on its way from one value to another, as the page asks for each frame of it)
    const at = (iso: number) => ({ grid: 1, iso, signed: false });
    const { seen, sent, pair, look }: SurfaceQuestion = { seen: { was: at(2.5), is: at(3.5), e: 0.5 }, sent: [{ id: 1, data: { ...place, text: floatsText(values as Float32Array) } }], pair: { plus: [1, 0.5, 0], minus: [0, 0.5, 1] }, look: [0, 0, -1] };
    return { sent: [{ seen, sent, pair, look }], answer: { ok: true, drawn: new Ways<number>(() => kept(sphere())).drawn(seen, pair, look) } };
  },
};

type Written = null | boolean | number | string | Written[] | { [name: string]: Written };

/** A message as text can hold it: what JSON has no form for as `{ "#": its kind, of }`; a picture decoded by its size alone. Read back by `readMessage`. Both run in the page too, by their own text. */
export function writtenMessage(v: unknown): Written {
  const kind = Object.prototype.toString.call(v).slice(8, -1);
  if (kind === "Map" || kind === "Set") return { "#": kind, of: [...(v as Iterable<unknown>)].map(writtenMessage) };
  if (kind === "ArrayBuffer") return { "#": kind, of: [...new Uint8Array(v as ArrayBuffer)] };
  if (kind === "ImageBitmap") return { width: (v as ImageBitmap).width, height: (v as ImageBitmap).height };
  if (ArrayBuffer.isView(v)) return { "#": kind, of: [...(v as Uint8Array)] };
  if (Array.isArray(v)) return v.map(writtenMessage);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).flatMap(([name, x]) => (x === undefined ? [] : [[name, writtenMessage(x)]])));
  return (v ?? null) as Written;
}

export function readMessage(v: Written): unknown {
  if (Array.isArray(v)) return v.map(readMessage);
  if (!v || typeof v !== "object") return v;
  const kind = v["#"];
  if (typeof kind !== "string") return Object.fromEntries(Object.entries(v).map(([name, x]) => [name, readMessage(x)]));
  const of = readMessage(v.of) as unknown[];
  if (kind === "ArrayBuffer") return Uint8Array.from(of as number[]).buffer;
  return new (globalThis as unknown as Record<string, new (of: unknown[]) => unknown>)[kind](of);
}

/** The text a page works out the answer of the worker at `url` by: its last message, written, once it gave as many as it was asked for; why there is none, else. */
export function askedInPage(url: string, { sent, answers = 1 }: Asked): string {
  return `(async () => {
    const __name = (f) => f;
    ${writtenMessage.toString()}
    ${readMessage.toString()}
    const worker = new Worker(${JSON.stringify(url)}, { type: "module" });
    try {
      return await new Promise((done) => {
        let left = ${answers};
        worker.onerror = (e) => done(JSON.stringify({ failed: e.message ?? "it did not start" }));
        worker.onmessage = ({ data }) => { if (data.kind !== "progress" && !--left) done(JSON.stringify(writtenMessage(data))); };
        setTimeout(() => done(JSON.stringify({ failed: "it did not answer" })), 30000);
        ${JSON.stringify(sent.map((message, k) => (Array.isArray(message) ? message : { id: k + 1, ...message })).map(writtenMessage))}.map(readMessage).forEach((message) => worker.postMessage(message));
      });
    } finally {
      worker.terminate();
    }
  })()`;
}

/** Whether `said`, a worker's last message as `askedInPage` writes it, is the answer asked for; in words. */
export function answeredRight(said: string, { sent, answer }: Asked): { same: boolean; said: string } {
  const read = readMessage(JSON.parse(said) as Written) as Record<string, unknown>;
  if ("failed" in read || "error" in read) return { same: false, said: String(read.failed ?? read.error) };
  if (typeof answer === "function") return answer(read) ? { same: true, said: "as it is known" } : { same: false, said: said.slice(0, 200) };
  const own = writtenMessage("id" in read ? { ...answer, id: sent.length } : answer) as Record<string, Written>;
  const inOrder = (of: Record<string, unknown>) => JSON.stringify(Object.fromEntries(Object.entries(of).sort(([a], [b]) => (a < b ? -1 : 1))));
  return sameAs(inOrder(JSON.parse(said) as Record<string, unknown>), inOrder(own));
}
