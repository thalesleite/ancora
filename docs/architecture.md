# Architecture — Âncora Portal

**Version:** 3.0 — 2026-12-04
**Current phase:** 1 (core + MR Psicoterapia)

---

## 1. Core principle

One shared core (identity + permissions + billing) serving several products.

The core is the part you own and write. Products are access units that consume it. External tools (Cal.com, Stripe, storage) are coupled services — never owners of the customer.

**The rule that settles most future decisions:** no feature ever asks where a user came from. It only asks `hasAccess(userId, product, tier)`.

---

## 2. Three axes, often confused

| Axis | What it is | How many |
|---|---|---|
| **Module** | A unit of code, with product-specific logic | Few |
| **Product** (`product_key`) | A unit of billing and access | Several |
| **Navigation section** | A unit of wayfinding in the UI | Many |

They do not map one to one. The site can have ten menu sections while the database has five products and the codebase has one module.

**A product is the smallest thing that can be sold or unlocked on its own.** If it is never sold or unlocked separately, it is a content category, not a product.

**A module exists only where there is product-specific logic.** Content-only products need none — they are served by `core/content`.

---

## 3. Products

| `product_key` | Brand | How access is obtained |
|---|---|---|
| `therapy` | MR Psicoterapia | Granted manually by admin to actual patients |
| `physical` | Saúde Física | Subscription (standalone or in the bundle) |
| `intellectual` | Saúde Intelectual | Subscription (standalone or in the bundle) |
| `spiritual` | Saúde Espiritual | Subscription (standalone or in the bundle) |
| `books` | Agathos Books | Free portal content; sales happen on the external site |

Saúde Física absorbed the project formerly called O Grande Autor.

Brand names change; `product_key` values never do. Brand names and routes live in `src/config/products.ts`.

---

## 4. Offerings and bundles

An **offering** is something with a price. What it unlocks lives in `offering_grants`, one row per product.

- One grant row → a plain purchase
- Several grant rows → a bundle

This is what lets a single "Assinatura Âncora 360" checkout unlock all three health pillars while each pillar stays separately sellable. Selling a pillar on its own, gifting one, or running a three-month promotion are all rows in the database — never new code.

`single-session` grants nothing: therapy access does not come from a purchase.

---

## 5. How someone becomes a patient

Booking is gated. Only people the practitioner has accepted may reach `/psicoterapia/agendar`.

```
Admin marks someone as a patient
  → grantEntitlement({ product: 'therapy', tier: 'basic', source: 'manual' })
  → the booking page unlocks for that user
```

No separate "patients" table. Being a patient *is* holding a `therapy` entitlement. This is the entitlements model doing exactly what it was built for, and it means Phase 1 exercises the permission core for real rather than leaving it theoretical.

---

## 6. Layers

| Layer | Responsibility | Lives in |
|---|---|---|
| Identity | Who the person is, login, consent | Supabase Auth + `profiles` |
| Permissions | What they may see or do | `entitlements` |
| Commerce | Prices, grants, orders | Stripe + `offerings` / `offering_grants` / `purchases` |
| Content | Articles, chapters, video, audio | `content_items` + Storage |
| Modules | Product-specific logic | `src/modules/` |
| External services | Scheduling, email | Cal.com, Resend |

Dependencies always run downward. A module reads the core; the core never knows a specific product — to it, a product is a string.

---

## 7. Language policy

- Code, database, documentation, commits and filenames: **English**
- UI strings, emails and consent texts: **Brazilian Portuguese**
- Public route segments: **Portuguese** — the URL is content the user reads and shares

The one deliberate inconsistency: `src/app/psicoterapia/` (route) sits in front of `src/modules/therapy/` (module). In the App Router the folder name *is* the URL, so English folders with Portuguese URLs would need rewrites in `next.config` — an indirection not worth the consistency.

---

## 8. Stack

```
Frontend/Backend  Next.js 15 (App Router) + TypeScript strict
Styling           Tailwind + shadcn/ui
Data + Auth       Supabase (Postgres, RLS, Storage) — eu-west-1
Payments          Stripe — the practitioner's own account, EUR
Scheduling        Cal.com via API + webhooks
Email             Resend
Hosting           Vercel
Packages          npm, Node 22
Observability     Sentry
```

**Modular monolith.** One repository, one deployment, one database. Module boundaries live in the code, not in the deployment topology.

**Why Supabase:** RLS is the deciding factor — access rules live in the database, so an application bug cannot leak paid content.

---

## 9. Environments

| Environment | Database | Stripe |
|---|---|---|
| Local | Supabase in Docker (stable stack, not experimental) | Test mode + `stripe listen` |
| Preview (PR) | `ancora` project | Test mode |
| Production | `ancora` project | Live mode |

No staging in Phase 1: the Supabase free plan allows two projects per account in total, and one is already in use. **Create staging before the first real customer.**

The Stripe account belongs to the practitioner, who is the merchant of record.

**The local environment must never point at the production database.**

---

## 10. Folder structure

```
src/
  config/products.ts        brand names and routes
  core/                     ← shared, knows nothing about products
    auth/
    consent/
    entitlements/
      index.ts              hasAccess, grantEntitlement, revokeEntitlement
      rules.ts              cross-product rules (empty in Phase 1)
    billing/
      stripe.ts  checkout.ts  webhook.ts
    content/
    db/
      types.ts              generated by the Supabase CLI
      server.ts             service_role client (server only)
      client.ts             anon client
  modules/
    therapy/                the only module with real logic
      cal.ts  webhook.ts  appointments.ts  schedule.ts  components/
    books/                  reserved; empty in Phase 1
  components/ui/
  lib/
supabase/migrations/
docs/
e2e/
```

The health pillars have no module: they are content, served by `core/content`.

**Structural rule:** `core/` never imports from `modules/`. Modules never import from each other. Enforced by ESLint, not by discipline.

**Sanity check:** delete `src/modules/` entirely and `src/core/` must still compile.

---

## 11. Routes

```
/                        portal
/entrar  /cadastro       shared auth
/conta                   profile, consent, payments, GDPR
/minha-area              everything the user has access to

/psicoterapia            MR Psicoterapia
  /agendar               Cal.com embed — gated on a therapy entitlement
  /consultas             the client's own appointments

/saude-fisica            physical
/saude-intelectual       intellectual
/saude-espiritual        spiritual
/livros                  Agathos: free content, links out for purchase

/api/webhooks/stripe
/api/webhooks/cal
/admin

Later phases: /quem-somos, /newsletter, /podcast, /eventos, /contato
```

Paths rather than subdomains: one session cookie, one deployment, SEO on one domain.

---

## 12. Entitlements

An entitlement is a fact: *this user has access to this product at this tier, from this origin, until this date.*

Tiers are ranked (`free` 0 · `basic` 10 · `premium` 20 · `lifetime` 30), so a `basic` check also passes for someone holding `premium`.

**Origins:** `purchase`, `subscription`, `bundle`, `cross_product`, `gift`, `manual`.

Cross-product rules live in `src/core/entitlements/rules.ts` — a single file to audit. Empty in Phase 1.

```ts
export async function onAppointmentCompleted(userId: string) {
  const total = await countCompletedAppointments(userId)
  if (total >= 3) {
    await grantEntitlement({
      userId,
      product: 'spiritual',
      tier: 'basic',
      source: 'cross_product',
      sourceRef: 'rule:three-sessions',
      expiresAt: addMonths(new Date(), 12),
    })
  }
}
```

---

## 13. Content

`content_items` is one table shared by every product. Each row carries `product`, `visibility` and `required_tier` from creation, even while everything is open. Gating later is an `UPDATE`, not a migration.

- Short text → `body` (Markdown/MDX)
- Ebook, audio, video → private Storage bucket, served through a **short-lived signed URL** generated only after an entitlement check
- Never serve a paid file from a public URL

Ordering within a product uses `position`. Any further taxonomy (level, theme, series) goes in `metadata` until it is well enough understood to deserve a column.

---

## 14. Key flows

**Signup** — Supabase Auth signup → trigger creates `profiles` → consent screen → `/minha-area`

**Purchase** — Stripe Checkout → `checkout.session.completed` → write `purchases` → read `offering_grants` → grant one entitlement per row (`source: 'purchase'` for a single grant, `'bundle'` for several)

**Becoming a patient** — admin grants a `therapy` entitlement with `source: 'manual'`

**Booking** — entitled user at `/psicoterapia/agendar` → Cal.com embed → `BOOKING_CREATED` webhook → write `appointments` linked to `user_id`

**Subscription cancelled** — `customer.subscription.deleted` → revoke only the entitlements carrying that `source_ref`. Gifts, manual grants and cross-product grants survive.

**Idempotency:** every webhook records the external `event_id` with a `UNIQUE` constraint before processing.

---

## 15. Security and compliance

**RLS enabled on every table, no exceptions.** Clients read only their own rows. Entitlement writes go through `service_role` on the server.

**GDPR:**

1. **Health data is a special category (Art. 9).** `appointments` holds only when, status and payment reference. No session notes, complaints or history.
2. **Granular consent.** `consents` is an append-only log, one row per purpose.
3. **Access ≠ marketing.** Unlocking content is service delivery. Emailing about another product requires a specific opt-in.
4. **Data subject rights.** Export and deletion in `/conta`. Deletion anonymises the profile and preserves payment records required for tax.

**Secrets:** service-role key, Stripe keys and webhook secrets are server-only. Never in `NEXT_PUBLIC_*`.

**Open tax question:** confirm whether psychotherapy in Ireland is a VAT-exempt medical service. If it is, offerings need no tax fields in Phase 1. Resolve before slice 5.

---

## 16. Roadmap

**Phase 1 — Core + MR Psicoterapia.** Auth, profiles, consent, entitlements, Stripe, Cal.com, `/conta`, admin that can grant a therapy entitlement.

**Phase 2 — Health pillars.** `content_items` in practice, the subscription and its bundle, gated reading. Validates the content and commerce layers together.

**Phase 3 — Agathos in the portal.** Book club, introductions, outbound links to the sales site. Light, because commerce stays external.

**Phase 4 — Audience surfaces.** Newsletter, podcast, events, forum.

**Phase 5 — Cross-product.** Switch on `rules.ts`, unified `/minha-area`.

---

## 17. Deliberately deferred

Recorded so nobody rediscovers them as surprises.

- **Psychological progress tracking** (the charted follow-up). Storing a patient's psychological evolution is systematic special-category processing: it would require a DPIA, retention and encryption rules, and access logging across the whole system. Out of scope until the portal is running and someone qualified in data protection has reviewed it.
- **Multiple practitioners.** Single practitioner for now, so `appointments` has no `practitioner_id`. Cheap to add later: one nullable column plus a one-value backfill.
- **Localisation.** `content_items` already carries `locale`.
- **Domain.** Not registered. Use the `.vercel.app` subdomain until slice 9.