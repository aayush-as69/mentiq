import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextCoreWebVitals,
  {
    files: ["src/**/*.{js,jsx}"],
    rules: {
      "react/no-unescaped-entities": "off",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "dist-desktop/**",
    "data/**",
    "packs/**",
    "docs/**",
    "public/ocr/**",
    "test-results/**",
    "playwright-report/**",
    "next-env.d.ts",
  ]),
]);
