import { defineConfig } from "oxlint"

export default defineConfig({
  plugins: ["react", "typescript", "import"],
  categories: {
    correctness: "error",
  },
  options: {
    // Type-information rules (floating promises, misused promises, …) via
    // oxlint-tsgolint; each workspace's tsconfig.json supplies the types.
    typeAware: true,
  },
  env: {
    browser: true,
    es2022: true,
  },
  settings: {
    react: { version: "19.1.0" },
  },
  ignorePatterns: [
    "build/",
    "dist/",
    "scripts/",
    "playground/",
    "**/*.schema.js",
    "**/*.config.js",
    "**/*.config.ts",
    "**/*.plugin.js",
    "index.html",
    "**/*.md",
    "**/*.js",
    "**/env.js",
    "node_modules/",
    "__tests__/",
    ".vscode/",
    "android/",
    "coverage/",
    "ios/",
    ".expo/",
    ".expo-shared/",
    "**/*.d.ts",
    "packages/wallet-native/vendor/",
    "packages/wallet-native/rust/target/",
    "packages/wallet-native/src/generated/",
    "packages/wallet-native/src/index.tsx",
    "packages/wallet-native/test/generated/",
    "apps/mobile/.rnstorybook/storybook.requires.ts",
  ],
  overrides: [
    {
      // A CLI: printing to stdout is its output, not logging.
      files: ["tools/release/src/cli.ts"],
      rules: { "eslint/no-console": "off" },
    },
  ],
  rules: {
    // Core — explicit because these are NOT in the "correctness" category
    "eslint/no-var": "error", // Style category
    "eslint/no-console": ["warn", { allow: ["warn", "error"] }], // Restriction category

    // Unused vars — overrides correctness default; covers both no-unused-vars and unused-imports
    "eslint/no-unused-vars": [
      "error",
      {
        vars: "all",
        varsIgnorePattern: "^_",
        args: "after-used",
        argsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_|error",
      },
    ],

    // Pedantic — not covered by the correctness category
    "eslint/no-case-declarations": "error",
    "eslint/no-fallthrough": "error",
    "eslint/no-prototype-builtins": "error",
    "eslint/no-redeclare": "error",
    "eslint/no-array-constructor": "error",

    // Restriction — not covered by the correctness category
    "eslint/no-empty": "error",
    "eslint/no-regex-spaces": "error",

    // Suspicious — not covered by the correctness category
    "typescript/no-unnecessary-type-constraint": "error",

    // TypeScript Pedantic/Restriction — not covered by the correctness category
    "typescript/ban-ts-comment": "error",
    "typescript/no-unsafe-function-type": "error",
    "typescript/no-empty-object-type": "error",

    // TypeScript — explicit off (these would be enabled by the typescript plugin otherwise)
    "typescript/no-require-imports": "off",
    "typescript/no-namespace": "off",
    // TypeScript — not in any category, must be explicit
    "typescript/no-explicit-any": "error",

    // Import
    "import/no-dynamic-require": "warn",
    // False positive: @rn-primitives packages split types across index.d.ts (type defs only)
    // and collapsible.d.ts (components), so namespace resolution fails despite correct runtime exports
    "import/namespace": "off",

    // React — jsx-curly-brace-presence is Style (not covered by correctness category)
    "react/jsx-curly-brace-presence": ["warn", { props: "never", children: "never" }],
    // react/rules-of-hooks is Pedantic (not covered by correctness) — must be explicit
    "react/rules-of-hooks": "error",
    // react/exhaustive-deps is Correctness — covered by category but override to "error"
    "react/exhaustive-deps": "error",
  },
})
