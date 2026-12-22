import eslint from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "consultant-desk/**/dist/**",
      "mobile/android/**",
      "Build Frontend/**",
      "node_modules",
      "coverage",
      "playwright-report",
      "**/.wrangler/**",
      "**/.wrangler-mailbox-dry-run*/**",
      "**/vite.config.ts",
      "**/vite.config.js",
      "**/vitest.config.ts",
      "eslint.config.mjs",
      "playwright.config.ts",
      "utils/**",
      "supabase/**",
      "e2e/**",
      "scripts/**",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}", "consultant-desk/frontend/src/**/*.{ts,tsx}"],
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-hooks/exhaustive-deps": "warn",
      "react-refresh/only-export-components": "off",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" },
      ],
    },
  },
);
