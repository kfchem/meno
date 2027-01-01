import { readFileSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

// How Meno looks (docs/LOOK.md): the interface draws Meno's own controls
// (src/ui/controls), never the browser's, and takes its colours from the
// tokens (src/App.css @theme, src/ui/theme/colors.ts), never as literals or
// Tailwind's default palette. What is refused, and the files written before
// the rule that do not keep to it yet - each with its count, which
// src/ui/theme/lookRules.test.ts holds as a ceiling - are in lookRules.json.
const LOOK = JSON.parse(readFileSync(new URL("./src/ui/theme/lookRules.json", import.meta.url), "utf8"));
const NATIVE_CONTROLS = LOOK.nativeControls;
const COLOUR_LITERALS = LOOK.colourLiterals;
/** Files written before the look rules that still draw a native control. */
const NATIVE_CONTROLS_NOT_YET = Object.keys(LOOK.notYet.nativeControls);
/** Files written before the look rules that still write a colour out. */
const COLOUR_LITERALS_NOT_YET = Object.keys(LOOK.notYet.colourLiterals);

// Meno also runs in a browser page (docs/ARCHITECTURE.md, "Meno in a browser
// page"), and src/lib/platform is the one place that knows which it is in:
// the desktop shell (@tauri-apps) is reached in src/lib/platform/app and in
// Meno's two entries, and which shell this is (isTauri) is asked in
// src/lib/platform. The files that do so still, from before there was a
// platform, are listed in shellTies.json and shellAsks.json, each with how
// many places it has, which src/lib/platform/shellTies.test.ts holds as a
// ceiling. No other file may.
const SHELL = JSON.parse(readFileSync(new URL("./src/lib/platform/shellTies.json", import.meta.url), "utf8"));
const ASKS = JSON.parse(readFileSync(new URL("./src/lib/platform/shellAsks.json", import.meta.url), "utf8"));

export default tseslint.config(
  { ignores: ["dist", "dist-web", "src-tauri", ".cache"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      // The rules of hooks, as before. Version 7's recommended set adds the
      // React Compiler's rules - no refs read or written while rendering,
      // and the like - which the canvas's three.js parts break on purpose;
      // they are for when Meno takes up the compiler, not before.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-explicit-any": "off",
      // This codebase consistently uses `catch {}` to intentionally swallow
      // best-effort/parsing errors (file import, canvas setup, etc).
      "no-empty": ["error", { allowEmptyCatch: true }],
      // `cond && fn()` / `cond ? a() : b()` are used intentionally for their
      // side effects throughout the Workspace interaction code.
      "@typescript-eslint/no-unused-expressions": [
        "error",
        { allowShortCircuit: true, allowTernary: true },
      ],
      // `const { [id]: _, ...rest } = obj` is used to drop a key immutably;
      // the leading-underscore name marks it as intentionally unused.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { varsIgnorePattern: "^_", argsIgnorePattern: "^_" },
      ],
    },
  }
,
  ...lookRules(),
  sameEverywhere(),
  ...shellRules()
);

/**
 * Code written from now on does not tie itself to the desktop shell without
 * being noticed: an import of a module of @tauri-apps - static, `import()`, a
 * re-export or a type taken with `import()` - is refused in every file but
 * the platform's own for the app, the entries and those listed in
 * shellTies.json; and asking which shell this is - `isTauri`, by whatever way
 * it is had - in every file outside the platform not listed in
 * shellAsks.json. Tests, which stand in for the shell, are exempt. (Rules of
 * their own, as no-restricted-syntax is the look rules' and a later block's
 * would take its place.)
 */
function shellRules() {
  const SHELL_MODULE = /^@tauri-apps\//;
  const tie = {
    meta: {
      type: "problem",
      docs: { description: "Imports of the desktop shell's modules, refused outside src/lib/platform/app, the entries and the files listed in src/lib/platform/shellTies.json" },
      messages: { tie: "{{module}} ties this file to the desktop shell, and Meno also runs in a browser page (docs/ARCHITECTURE.md): ask the platform for the thing (src/lib/platform)." },
      schema: [],
    },
    create(context) {
      const seen = (node, source) => {
        if (source?.type === "Literal" && typeof source.value === "string" && SHELL_MODULE.test(source.value)) context.report({ node, messageId: "tie", data: { module: source.value } });
      };
      return {
        ImportDeclaration: (node) => seen(node, node.source),
        ImportExpression: (node) => seen(node, node.source),
        ExportNamedDeclaration: (node) => seen(node, node.source),
        ExportAllDeclaration: (node) => seen(node, node.source),
        TSImportType: (node) => seen(node, node.source ?? node.argument?.literal ?? node.argument),
      };
    },
  };
  const ask = {
    meta: {
      type: "problem",
      docs: { description: "Asking which shell Meno runs in, refused outside src/lib/platform and the files listed in src/lib/platform/shellAsks.json" },
      messages: { ask: "Which shell this is, the platform alone knows (docs/ARCHITECTURE.md): ask it for the thing, and offer nothing where it has none (src/lib/platform)." },
      schema: [],
    },
    create(context) {
      return {
        Identifier(node) {
          if (node.name !== "isTauri") return;
          // (`{ isTauri }`, imported or exported under its own name, is one place, though the parser has it twice)
          const p = node.parent;
          const other = p.type === "ImportSpecifier" ? p.imported : p.type === "ExportSpecifier" ? p.exported : null;
          if (other && other !== node && other.range[0] === node.range[0]) return;
          context.report({ node, messageId: "ask" });
        },
        "Literal[value='isTauri']": (node) => context.report({ node, messageId: "ask" }),
      };
    },
  };
  const plugins = { shell: { rules: { "no-new-tie": tie, "no-new-ask": ask } } };
  const files = ["**/*.{ts,tsx}"];
  const tests = ["**/*.test.{ts,tsx}", "src/test/**"];
  return [
    { files, ignores: [...tests, "src/lib/platform/app/**", ...Object.keys(SHELL.entries), ...Object.keys(SHELL.files)], plugins, rules: { "shell/no-new-tie": "error" } },
    { files, ignores: [...tests, "src/lib/platform/**", ...Object.keys(ASKS.files)], plugins, rules: { "shell/no-new-ask": "error" } },
  ];
}

/**
 * The same drawing in every engine (docs/LAYOUT-2D.md, "The same drawing in
 * every engine"): the language leaves each engine to round Math.sin,
 * Math.atan2, Math.hypot, x ** y and the like as it will, and the Mac app's
 * web view rounds them otherwise than the Windows app's and the tests'. The
 * 2D layout, and what it is handed and hands back on the one door, take them
 * from src/lib/ownMath instead, which gives the same bits in all; this rule
 * refuses the engine's own there. Every file the layout reaches is held to
 * the same by src/lib/layout/sameEverywhere.test.ts, a file new to it too.
 */
function sameEverywhere() {
  const ENGINE_ROUNDED = new Set(["sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "exp", "expm1", "log", "log1p", "log2", "log10", "pow", "hypot", "cbrt"]);
  const rule = {
    meta: {
      type: "problem",
      docs: { description: "Math functions each engine rounds as it will, and **, refused where the drawing must be the same in every engine" },
      messages: {
        math: "Math.{{name}} is rounded as each engine will: take ownMath.{{name}} (src/lib/ownMath), which gives the same bits in every engine.",
        power: "** is rounded as each engine will: take ownMath.sq(x) for x ** 2, ownMath.powInt(x, n) for a whole power, ownMath.pow(x, y) for any other.",
      },
      schema: [],
    },
    create(context) {
      const nameOf = (p, computed) => (!computed && p.type === "Identifier" ? p.name : computed && p.type === "Literal" ? String(p.value) : null);
      return {
        MemberExpression(node) {
          const name = node.object.type === "Identifier" && node.object.name === "Math" ? nameOf(node.property, node.computed) : null;
          if (name && ENGINE_ROUNDED.has(name)) context.report({ node, messageId: "math", data: { name } });
        },
        "BinaryExpression[operator='**']"(node) {
          context.report({ node, messageId: "power" });
        },
        "AssignmentExpression[operator='**=']"(node) {
          context.report({ node, messageId: "power" });
        },
      };
    },
  };
  return {
    files: [
      "src/lib/ownMath.ts",
      "src/lib/layout/**/*.ts",
      // outside it, the files the layout reaches that work out coordinates, and the interface's own on the one door (chem/cleanUp)
      "src/lib/chem/abbreviationPlace.ts",
      "src/lib/chem/acs.ts",
      "src/lib/chem/allylArc.ts",
      "src/lib/chem/arrangement.ts",
      "src/lib/chem/doubleSides.ts",
      "src/lib/chem/glyphHull.ts",
      "src/lib/chem/identity.ts",
      "src/lib/chem/labelRead.ts",
      "src/lib/chem/layout2d.ts",
      "src/lib/chem/lonePairsIn3d.ts",
      "src/lib/chem/perception/projection/chairDrawn.ts",
      "src/lib/chem/perception/projection/recognise.ts",
      "src/lib/chem/perception/projection/solids.ts",
      "src/lib/chem/perception/projection/views.ts",
      "src/lib/chem/perception/stereo/configuration.ts",
      "src/lib/chem/perception/stereo/from2d.ts",
      "src/lib/chem/perception/stereo/from3d.ts",
      "src/lib/chem/perception/stereo/senses.ts",
      "src/lib/io/coordinates.ts",
      "src/ui/features/Workspace/chem/cleanUp.ts",
      "src/ui/features/Workspace/chem/drawing.ts",
      "src/ui/features/Workspace/chem/engineLayout.ts",
      "src/ui/features/Workspace/chem/identityOf.ts",
      "src/ui/features/Workspace/chem/labelsWritten.ts",
      "src/ui/features/Workspace/chem/relayout.ts",
      "src/ui/features/Workspace/chem/smilesLaidOut.ts",
      "src/ui/features/Workspace/chem/wayRound.ts",
      "src/ui/features/Workspace/conversation/rewriteDraft.ts",
      "src/ui/features/Workspace/document.ts",
      "src/ui/features/Workspace/projections/haworth.ts",
      "src/ui/features/Workspace/projections/newman.ts",
      "src/ui/features/Workspace/utils/expandPlace.ts",
      "src/ui/features/Workspace/utils/ringBySize.ts",
      "src/utils/importers.ts",
    ],
    ignores: ["**/*.test.ts", "src/lib/layout/testdata/**"],
    plugins: { meno: { rules: { "same-everywhere": rule } } },
    rules: { "meno/same-everywhere": "error" },
  };
}

/**
 * The look rules as blocks of the config (a later block's no-restricted-syntax
 * takes the place of an earlier one's for the same file, so each file gets one
 * block): both rules for the interface; the colour rule alone for Meno's own
 * controls and for the files that still draw a native control; the control
 * rule alone for those that still write a colour out; neither for those that
 * still do both. Tokens (src/ui/theme) and tests are exempt.
 */
function lookRules() {
  const files = ["src/ui/**/*.{ts,tsx}"];
  const exempt = ["src/ui/theme/**", "**/*.test.{ts,tsx}"];
  const both = NATIVE_CONTROLS_NOT_YET.filter((f) => COLOUR_LITERALS_NOT_YET.includes(f));
  const nativeOnly = NATIVE_CONTROLS_NOT_YET.filter((f) => !both.includes(f));
  const colourOnly = COLOUR_LITERALS_NOT_YET.filter((f) => !both.includes(f));
  const rule = (...selectors) => ({ "no-restricted-syntax": ["error", ...selectors] });
  return [
    { files, ignores: [...exempt, "src/ui/controls/**", ...NATIVE_CONTROLS_NOT_YET, ...COLOUR_LITERALS_NOT_YET], rules: rule(...NATIVE_CONTROLS, ...COLOUR_LITERALS) },
    { files: ["src/ui/controls/**/*.{ts,tsx}", ...nativeOnly], ignores: exempt, rules: rule(...COLOUR_LITERALS) },
    ...(colourOnly.length ? [{ files: colourOnly, ignores: exempt, rules: rule(...NATIVE_CONTROLS) }] : []),
  ];
}
