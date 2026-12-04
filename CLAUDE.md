# CLAUDE.md

Instructions for Claude Code working in this repository.

## Language policy

- **Code, database, docs, commits, filenames: English.**
- **User-facing strings, emails, consent texts: Brazilian Portuguese.**
- **Public route segments: Portuguese**, because the URL is content the user reads and shares. This is the one deliberate inconsistency — `src/app/psicoterapia/` maps to `/psicoterapia` while the module behind it is `src/modules/therapy/`.

---

## Context

Âncora — a portal joining several ventures on one shared core: therapy, three health-content pillars, and a book project.

Audience: Brazil and Ireland. UI in pt-BR. Currency EUR.

**Current phase: 1 — Core + MR Psicoterapia.** Nothing else has an implementation. Do not write code for other products unless explicitly asked.

Full architecture in `docs/architecture.md`.

---

## Three axes — do not confuse them

| Axis | What it is | How many |
|---|---|---|
| Module | A unit of code with product-specific logic | Few |
| Product (`product_key`) | A unit of billing and access | Several |
| Navigation section | A unit of wayfinding | Many |

**A product is the smallest thing that can be sold or unlocked on its own.** A menu section that is never sold separately is a content category, not a product.

**A module exists only where there is product-specific logic.** Content-only products need none — `core/content` serves them. Today `therapy` is the only real module.

---

## Products

`therapy` · `physical` · `intellectual` · `spiritual` · `books`

| Product | Brand | Access |
|---|---|---|
| `therapy` | MR Psicoterapia | Granted manually by admin |
| `physical` | Saúde Física | Subscription |
| `intellectual` | Saúde Intelectual | Subscription |
| `spiritual` | Saúde Espiritual | Subscription |
| `books` | Agathos Books | Free content; sales are off-site |

Brand names change; internal keys never do. Brand names and routes live in `src/config/products.ts` — renaming a brand is a one-line edit.

Never rename a `product_key` or an `offerings` slug without an explicit, approved migration.

---

## Stack

Next.js 15 (App Router) · TypeScript strict · Tailwind + shadcn/ui · Supabase (Postgres + Auth + Storage + RLS) · Stripe · Cal.com · Resend · Vercel · **npm**, Node 22

---

## Commands

```bash
npm run dev
npm run build
npm run lint
npm run typecheck
npm test

npx supabase start
npx supabase db reset
npx supabase migration new <name>
npx supabase gen types typescript --local > src/core/db/types.ts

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
  modules/      product-specific logic — therapy (books reserved)
  components/   design system
  lib/
supabase/migrations/
docs/
e2e/
```

### The most important structural rule

**`core/` never imports from `modules/`.** The dependency always runs module → core.

To the core, a product is just a string. If you find yourself writing `if (product === 'therapy')` inside `core/`, the logic is in the wrong layer — move it to `modules/therapy/`.

Modules do not import from each other. If therapy needs to affect another product, that happens through an entitlement.

Enforced by ESLint. If the linter complains, move the code; never disable the rule.

---

## Invariants

Rules not to be broken without explicit discussion.

### 1. There is exactly one way to ask about access

```ts
await hasAccess(userId, 'physical', 'basic')
```

Never write a check derived from origin — nothing like "they're a patient, so show it". If a user should have access, **grant an entitlement**. The check looks at the entitlement, never at its cause.

Being a patient *is* holding a `therapy` entitlement. There is no patients table.

### 2. Cross-product rules live in one file

`src/core/entitlements/rules.ts`. Every automatic cross-product grant goes through it.

### 3. Entitlement writes are server-only

`grantEntitlement` and `revokeEntitlement` use `service_role` and run only in a Route Handler or Server Action. RLS gives the client `SELECT` on their own entitlements and nothing more.

### 4. What an offering unlocks comes from the database

Never hardcode which products a purchase grants. Read `offering_grants` and grant one entitlement per row — `source: 'purchase'` for a single row, `'bundle'` for several.

### 5. Webhooks are always idempotent

Every handler records the external `event_id` in `webhook_events` before processing and returns early if it already exists. Providers resend events.

Return 200 quickly; do heavy work after responding.

### 6. Revocation is surgical

Cancelling a subscription revokes only the entitlements carrying that `source_ref`. Gifts, manual grants and cross-product grants survive. Never `revoke all for user+product`.

### 7. No clinical data in the database

`appointments` stores when, status and a payment reference. **Never** session notes, complaints, diagnoses, history, mood scores or progress tracking. Health data is a special category under GDPR (Art. 9).

Charted psychological follow-up was considered and deliberately deferred. If a task asks you to store anything of that kind, stop and flag it.

### 8. Consent is granular and immutable

`consents` is an append-only log, one row per purpose. Current state via `current_consents`.

Content access and marketing are different things: holding an entitlement does **not** authorise email about another product. Check the specific purpose before any promotional send.

### 9. Paid files are never public URLs

Private bucket, short-lived signed URLs generated **after** an entitlement check.

### 10. RLS on every new table

No exceptions, in the same migration that creates the table.

### 11. Content is born knowing whether it is gated

Every `content_items` row sets `product`, `visibility` and `required_tier` at creation.

### 12. Always store UTC

The practitioner works from Dublin; clients may be in Brazil. Store UTC, convert only for display, use `date-fns-tz`.

---

## Database

- Schema changes **always** through a migration. Never through the Supabase dashboard.
- Regenerate types after any migration.
- Tables and columns in English `snake_case`.
- The local environment never points at the production database.
- Use the stable local stack, not the experimental one.

---

## Code conventions

- Server Components by default. `'use client'` only with state or events.
- Mutations through Server Actions; webhooks through Route Handlers.
- Zod validation at the boundary. Never trust client input.
- Identifiers in English. UI strings in Portuguese.
- No `any`. Use `unknown` and narrow.
- UI components never query the database directly — they go through `core/` or `modules/`.

---

## Security

- Service-role key, Stripe keys and webhook secrets are server-only. **Never** in `NEXT_PUBLIC_*`.
- Verify every webhook signature before parsing the body.
- Charge amounts come from the server, never from the client.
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
- Which products an offering unlocks would be written in code rather than read from `offering_grants`