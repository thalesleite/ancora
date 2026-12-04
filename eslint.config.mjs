import { readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { FlatCompat } from "@eslint/eslintrc"
import prettier from "eslint-config-prettier"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const compat = new FlatCompat({
  baseDirectory: __dirname,
})

// Every folder under src/modules is a product module.
const modules = readdirSync(join(__dirname, "src/modules"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

/**
 * Architectural boundaries — an invariant, not a style preference.
 *
 *   1. src/core never imports from src/modules (dependencies run module -> core).
 *   2. A module never imports from another module (cross-product effects go
 *      through entitlements).
 *
 * If this rule fires, move the code. Never disable it.
 */
const boundaryZones = [
  {
    target: "./src/core",
    from: "./src/modules",
    message:
      "core/ must never import from modules/. Dependencies run module -> core. Move the logic into the module.",
  },
  ...modules.map((name) => ({
    target: `./src/modules/${name}`,
    from: "./src/modules",
    except: [`./${name}`],
    message: `modules/${name} must not import from another module. Cross-product effects go through an entitlement (src/core/entitlements/rules.ts).`,
  })),
]

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "import/no-restricted-paths": ["error", { zones: boundaryZones }],
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  // Second line of defence: catch alias imports by name even if resolution fails.
  {
    files: ["src/core/**/*.{ts,tsx,js,jsx,mjs}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/modules", "@/modules/*", "**/modules/*"],
              message: "core/ must never import from modules/. Dependencies run module -> core.",
            },
          ],
        },
      ],
    },
  },
  ...modules.map((name) => ({
    files: [`src/modules/${name}/**/*.{ts,tsx,js,jsx,mjs}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: modules
            .filter((other) => other !== name)
            .map((other) => ({
              group: [`@/modules/${other}`, `@/modules/${other}/*`, `**/modules/${other}/*`],
              message: `modules/${name} must not import from modules/${other}. Use an entitlement.`,
            })),
        },
      ],
    },
  })),
  prettier,
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "supabase/.temp/**",
    ],
  },
]

export default eslintConfig
