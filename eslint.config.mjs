import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The dependency rule (docs/ARCHITECTURE.md): a layer imports only from
// the layers below it. From top to bottom: app, processes, screens,
// widgets, features, entities and core, shared, styles.
const above = (layers, message) => ({
  "no-restricted-imports": ["error", { patterns: [{ group: layers.map((l) => `@/src/${l}/*`), message }] }],
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: ["src/shared/**/*.{ts,tsx}"], rules: above(["app", "processes", "screens", "widgets", "features", "entities", "core"], "shared knows nothing about the app: it imports only from shared and styles.") },
  { files: ["src/core/**/*.{ts,tsx}"], rules: above(["app", "processes", "screens", "widgets", "features", "entities"], "The money core (ported from Dreda) never imports UI layers.") },
  // Dreda's ported subscription hooks reset their state when the query
  // changes, and its writes drop fields by naming them with a leading
  // underscore; kept as ported (docs/PORTING.md), so these allow it in core.
  {
    files: ["src/core/**/*.{ts,tsx}"],
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { varsIgnorePattern: "^_", argsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
    },
  },
  { files: ["src/entities/**/*.{ts,tsx}"], rules: above(["app", "processes", "screens", "widgets", "features"], "Entities import only core and shared.") },
  { files: ["src/features/**/*.{ts,tsx}"], rules: above(["app", "processes", "screens", "widgets"], "Features import only entities, core and shared.") },
  { files: ["src/widgets/**/*.{ts,tsx}"], rules: above(["app", "processes", "screens"], "Widgets import only features and below.") },
  { files: ["src/screens/**/*.{ts,tsx}"], rules: above(["app", "processes"], "Screens import only widgets and below.") },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "public/**", "reference/**"]),
]);

export default eslintConfig;
