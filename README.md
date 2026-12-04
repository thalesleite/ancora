# Ancora

A portal joining three ventures on one shared core:

| Product         | Route           | `product_key` |
| --------------- | --------------- | ------------- |
| MR Psicoterapia | `/psicoterapia` | `therapy`     |
| Agathos Books   | `/livros`       | `books`       |
| O Grande Autor  | `/mesa`         | `culinary`    |

A user can hold access to more than one product, and access to one can be granted by activity in
another. Identity, permissions (entitlements), billing and content live in a shared core
(`src/core/`); each product is a module (`src/modules/`) that consumes it. The core never imports
from a module, and modules never import from each other — this is enforced by ESLint.

UI is in Brazilian Portuguese; code and docs are in English. See
[`docs/architecture.md`](docs/architecture.md) for the full design and [`CLAUDE.md`](CLAUDE.md) for
working rules.

## Stack

Next.js 15 (App Router) · TypeScript (strict) · Tailwind CSS · Supabase · Stripe · Cal.com · Resend
· Vercel · npm

## Running locally

Requirements: Node.js 22+ and Docker (for the local Supabase stack).

```bash
npm install
cp .env.example .env.local   # fill in values

npx supabase start           # local Postgres/Auth/Storage; prints URL and keys for .env.local
npm run dev                  # http://localhost:3000
```

The Supabase CLI is installed as a dev dependency, so `npx supabase …` works without a global
install.

## Scripts

| Command             | What it does                    |
| ------------------- | ------------------------------- |
| `npm run dev`       | Start the dev server            |
| `npm run build`     | Production build                |
| `npm run lint`      | ESLint (includes boundary rule) |
| `npm run typecheck` | `tsc --noEmit`                  |
| `npm test`          | Vitest, single run              |
| `npm run format`    | Prettier, write                 |

CI (`.github/workflows/ci.yml`) runs typecheck, lint and test on every push and pull request.

## Layout

```
src/
  config/       products.ts — brand names and public routes
  app/          routes (App Router) — segments in Portuguese
  core/         shared core — auth, consent, entitlements, billing, content, db
  modules/      per-product logic — therapy, books, culinary
  components/   design system
  lib/
supabase/       local config and migrations
e2e/
docs/
```
