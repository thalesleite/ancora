# CLAUDE.md

Instructions for Claude Code working in this repository.

## Language policy

- **Code, database, docs, commits, filenames: English.**
- **User-facing strings, emails, consent texts: Brazilian Portuguese.**
- **Public route segments: Portuguese**, because the URL is content the user reads and shares. This is the one deliberate inconsistency in the codebase — `src/app/psicoterapia/` maps to `/psicoterapia` while the module behind it is `src/modules/therapy/`.

---

## Context

Ancora — a portal joining three ventures on one shared core:

- **MR Psicoterapia** (`/psicoterapia`) — scheduling and therapy sessions
- **Agathos Books** (`/livros`) — book sales and digital library
- **O Grande Autor** (`/mesa`) — recipes and culinary reflections

A user can hold access to more than one product, and access to one may be granted by activity in another. The whole architecture exists to make that trivial.

Audience: Brazil and Ireland. UI in pt-BR. Currency EUR.

**Current phase: 1 — Core + MR Psicoterapia.** Books and Culinary have no implementation; do not write code for them unless explicitly asked.

Full architecture in `docs/architecture.md`.

---

## Naming

Brand names change; internal keys do not.

| Layer                         | Value                  | Changeable?         |
| ----------------------------- | ---------------------- | ------------------- |
| Brand name                    | MR Psicoterapia        | Yes                 |
| Public route                  | `/psicoterapia`        | Yes (with redirect) |
| `product_key` (Postgres enum) | `therapy`              | **Never**           |
| Module folder                 | `src/modules/therapy/` | Never               |
| `offerings` slug              | `single-session`       | Never               |

Brand names and routes live in `src/config/products.ts`. Renaming a brand is a one-line edit.

Never rename a `product_key` or an `offerings` slug without an explicit, approved migration.

---

## Stack

Next.js 15 (App Router) · TypeScript strict · Tailwind + shadcn/ui · Supabase (Postgres + Auth + Storage + RLS) · Stripe · Cal.com · Resend · Vercel · **npm**

---

## Commands

```bash
npm run dev
npm run build
npm run lint
npm run typecheck
npm test

supabase start
supabase db reset
supabase migration new <name>
supabase gen types typescript --local > src/core/db/types.ts

stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

**Always run `npm run typecheck` and `npm run lint` before considering a task done.**

---

## Structure

```
src/
  config/       products.ts — brand names and routes
  app/          routes (App Router) — route segments in Portuguese
  core/         shared core — auth, consent, entitlements, billing, content, db
  modules/      per-product logic — therapy, books, culinary
  components/   design system
  lib/
supabase/migrations/
docs/
e2e/
```

### The most important structural rule

**`core/` never imports from `modules/`.** The dependency always runs module → core.

To the core, a product is just a string (`'therapy' | 'books' | 'culinary'`). If you find yourself writing `if (product === 'therapy')` inside `core/`, the logic is in the wrong layer — move it to `modules/therapy/`.

Modules do not import from each other either. If therapy needs to affect books, that happens through an entitlement.

This rule is enforced by ESLint. If the linter complains, the answer is to move the code, never to disable the rule.

---

## Invariants

Rules not to be broken without explicit discussion.

### 1. There is exactly one way to ask about access

```ts
await hasAccess(userId, "books", "basic")
```

Never write a check derived from origin — nothing like "they're a patient, so show it". If a user should have access, **grant an entitlement**. The check always looks at the entitlement, never at its cause.

### 2. Cross-product rules live in one file

`src/core/entitlements/rules.ts`. Every automatic cross-product grant goes through it. Do not scatter them.

### 3. Entitlement writes are server-only

`grantEntitlement` and `revokeEntitlement` use `service_role` and run only in a Route Handler or Server Action. RLS gives the client `SELECT` on their own entitlements and nothing more.

### 4. Webhooks are always idempotent

Every handler records the external `event_id` in `webhook_events` before processing and returns early if it already exists. Providers resend events — without this you get duplicated access or duplicated charges.

Return 200 quickly; do heavy work after responding.

### 5. Revocation is surgical

Cancelling a subscription revokes only the entitlement carrying that `source_ref`. Gifts, cross-product grants and lifetime purchases survive. Never `revoke all for user+product`.

### 6. No clinical data in the database

`appointments` stores when, status and a payment reference. **Never** session notes, complaints, diagnoses or history. Health data is a special category under GDPR (Art. 9); clinical records stay outside this system.

If a task asks you to store session content, stop and flag it before implementing.

### 7. Consent is granular and immutable

`consents` is an append-only log, one row per purpose. Current state comes from the `current_consents` view.

Content access and marketing are different things: being a patient unlocks content, but does **not** authorise email about another product. Check the specific purpose before any promotional send.

### 8. Paid files are never public URLs

Ebooks, video and audio live in a private bucket. Serve them only through short-lived signed URLs generated **after** an entitlement check.

### 9. RLS on every new table

No exceptions, in the same migration that creates the table.

### 10. Content is born knowing whether it is gated

Every `content_items` row sets `product`, `visibility` and `required_tier` at creation.

### 11. Always store UTC

The practitioner works from Dublin; clients may be in Brazil. Store UTC, convert only for display, use `date-fns-tz`.

---

## Database

- Schema changes **always** through a migration in `supabase/migrations/`. Never through the Supabase dashboard.
- Regenerate types after any migration.
- Tables and columns in English `snake_case`.
- The local environment never points at the production database.

---

## Code conventions

- Server Components by default. `'use client'` only with state or events.
- Mutations through Server Actions; webhooks through Route Handlers.
- Zod validation at the boundary (Server Action and Route Handler). Never trust client input.
- Identifiers in English. UI strings in Portuguese.
- No `any`. Use `unknown` and narrow.
- UI components never query the database directly — they go through `core/` or `modules/`.

---

## Security

- `SUPABASE_SERVICE_ROLE_KEY`, Stripe keys and webhook secrets are server-only. **Never** in `NEXT_PUBLIC_*`.
- Verify every webhook signature before parsing the body.
- Charge amounts come from the server (from `offerings`), never from the client.
- Never log full webhook payloads or PII in production.

---

## Before finishing a task

1. `npm run typecheck` and `npm run lint` pass
2. New tables have RLS and policies
3. New webhook handlers are idempotent
4. No secrets in `NEXT_PUBLIC_*`
5. No access check written outside `hasAccess`
6. No clinical data in the schema
7. Works at 375px width

---

## Stop and ask when

- The task would store health data beyond operational metadata
- The task would require `core/` to know about a specific product
- The task would send cross-product communication without checking consent
- A per-product `if` would appear in the permissions layer
- A `product_key` or `offerings` slug would need renaming
