import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    // Staff pages load the next page in full on purpose when a session starts or
    // ends: it stops the camera and clears everything from the old session.
    files: ["app/\\[scannerSlug\\]/**/*.tsx"],
    rules: { "@next/next/no-location-assign-relative-destination": "off" },
  },
]);

export default eslintConfig;
