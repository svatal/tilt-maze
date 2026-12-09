import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  // playwright.local.config.ts je necommitovaný lokální soubor (viz CLAUDE.md).
  { ignores: ["dist/", "dev-dist/", "test-results/", "playwright.local.config.ts"] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname }
    },
    rules: {
      // TypeScript (u scripts/*.mjs přes checkJs) hlídá nedefinované názvy sám.
      "no-undef": "off",
      // Phaser předává `this` jako třetí argument on()/off(); obalení do arrow funkce by rozbilo off().
      "@typescript-eslint/unbound-method": "off",
      // Stejná konvence jako noUnusedParameters v tsc: parametr s `_` je záměrně nepoužitý.
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }]
    }
  },
  {
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "AssignmentExpression > MemberExpression.left[property.name='display'][object.property.name='style'], CallExpression[callee.object.property.name='style'][callee.property.name=/^(setProperty|removeProperty)$/][arguments.0.value='display']",
          message: "Use the hidden attribute and colocated *.module.css layout classes instead of style.display."
        },
        {
          selector: "AssignmentExpression > MemberExpression.left[property.name='cssText'][object.property.name='style']",
          message:
            "Static layout belongs in colocated *.module.css; use element.className and runtime style.setProperty for dynamic geometry only."
        }
      ]
    }
  },
  { files: ["eslint.config.js"], extends: [tseslint.configs.disableTypeChecked] }
);
