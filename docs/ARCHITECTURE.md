# MyKitchen — Architecture, schema and plan

This document answers section 23 of [SPEC.md](../SPEC.md): what was reused, the architecture, the database schema, dependencies, paid services and limitations, and the phased plan.

## 1. Existing project directory

`~/MyKitchen` was empty apart from `SPEC.md`. The project was scaffolded with `create-expo-app` (blank TypeScript template, Expo SDK 58). No code was overwritten.

Reuse from the author's other Expo apps (MambApp, MycoForma, GarageAssistant): the same SDK line (58), the same proven module set (`expo-router`, `expo-sqlite`, `expo-notifications`, `@react-native-community/datetimepicker`) and the same Supabase direction for Phase 3. No code is copied across: those apps have unrelated domains.

## 2. Architecture

```
src/
  app/            Expo Router screens only (tabs + stacks)
  config/         branding.ts — name, colours, scheme (single replaceable point)
  i18n/           it.ts, en.ts, t() helper; every user-facing string lives here
  domain/         pure TypeScript, no React Native imports, fully unit-tested
    barcode.ts      GTIN validation (EAN-13/8, UPC-A/E, GTIN-14)
    gs1.ts          GS1 element strings, symbology IDs, Digital Link URLs (AI 01/10/11/15/17)
    dates.ts        calendar helpers + expiry date extraction (OCR/voice/typed text)
    expiry.ts       expiry groups and safety labels
    quickAdd.ts     natural-language item parser (IT/EN) shared by typed and voice input
    ingredients.ts  normalisation, synonyms (IT/EN), hypernyms (spaghetti → pasta)
    units.ts        unit conversion within mass / volume / count; package sizes
    recommend.ts    deterministic recipe recommendation engine
    recipeImport.ts JSON / schema.org / plain-text recipe parsing
    categories.ts   food categories and storage suggestions
  db/
    adapter.ts      Db interface (exec / run / all / first / tx)
    expoAdapter.ts  expo-sqlite implementation (app)
    migrations.ts   ordered migrations, PRAGMA user_version
  repositories/   business persistence on top of Db (inventory, products, recipes,
                  household, activity, settings). Every write also appends to sync_outbox.
  sync/           CloudRepository interface + NotConfiguredCloud (Phase 3 plugs in here)
  services/       openFoodFacts.ts (HTTP), speech.ts (honest "unavailable" stub until Phase 2)
  state/          AppContext: Db, repositories, current user & household, refresh signal
  ui/             theme (light/dark), shared components
  data/           original demo recipes, clearly-labelled sample inventory
```

Rules:

- Screens never write SQL. They call repositories. Repositories never call React Native APIs, so they run under Node in tests through a `node:sqlite` adapter.
- The domain layer is pure and deterministic. "Today" and ID generation are always injected, so tests are reproducible.
- Offline-first: SQLite is the source of truth on the device. Cloud sync (Phase 3) will push the `sync_outbox` and pull remote changes; the UI does not change.

### Sync design (prepared now, implemented in Phase 3)

- Every synced row has `id` (UUID v4, generated on device), `created_at`, `updated_at`, `deleted_at` (soft delete / tombstone) and `version`.
- Every local write appends to `sync_outbox` (table, row id, operation, JSON payload).
- Conflict strategy:
  - **Quantities** are never synced as absolute values only: each change is an `inventory_transactions` row with a `quantity_delta`. The server applies deltas, so two people consuming at the same time both count. The cached `quantity` is recomputed and clamped at 0.
  - **Status changes** (consumed / discarded) and deletions win over concurrent edits of other fields; a later explicit restore (undo) wins over them.
  - **Other fields**: last-writer-wins per row using server timestamps.
- Supabase (recommended) gives Postgres + RLS policies keyed on `household_members`, Auth, and Realtime on the free tier. See section 6.

## 3. Database schema (SQLite, migration 1)

All IDs are UUID text. Timestamps are ISO-8601 UTC text. Calendar dates (expiry, purchase) are `YYYY-MM-DD` text with no time zone, so "expires today" never shifts with time zones. Every synced table also has `created_at`, `updated_at`, `deleted_at`, `version`.

| Table | Purpose / key columns |
|---|---|
| `users` | `display_name`, `email` (null until Phase 3 auth) |
| `households` | `name`, `invite_code` (null until Phase 3) |
| `household_members` | `household_id`, `user_id`, `role` (owner/member), `joined_at` |
| `storage_locations` | `household_id`, `kind` (fridge/freezer/pantry/custom), `name`, `sort_order` |
| `products` | generic catalogue: `barcode` (unique, nullable), `name`, `brand`, `image_url`, `category`, `package_size`, `unit`, `ingredients_text`, `allergens` (JSON), `nutriments` (JSON), `source` (off/manual), `fetched_at` |
| `inventory_items` | **one row = one batch**: `household_id`, `product_id`, `name`, `barcode`, `brand`, `image_url`, `category`, `package_size`, `unit`, `quantity`, `location_id`, `expiry_date`, `date_type`, `purchase_date`, `added_at`, `opened`, `opened_at`, `frozen_at`, `notes`, `added_by`, `updated_by`, `status` (active/consumed/discarded) |
| `inventory_transactions` | `item_id`, `user_id`, `type` (add/adjust/open/consume/discard/move/freeze/edit/restore), `quantity_delta`, `from_location_id`, `to_location_id`, `prev_status`, `undone` |
| `household_activity` | `household_id`, `user_id`, `type`, `item_id`, `location_id` |
| `activity_read_status` | `user_id`, `household_id`, `location_id`, `last_seen_at` — per member, per location |
| `recipes` | `household_id`, `owner_id`, `title`, `description`, `image_url`, `instructions`, `prep_minutes`, `cook_minutes`, `servings`, `difficulty`, `category`, `dietary_tags` (JSON), `allergens` (JSON), `source`, `attribution`, `visibility` (private/household), `is_demo` |
| `recipe_ingredients` | `recipe_id`, `name`, `quantity`, `unit`, `optional`, `sort_order` |
| `recipe_favourites` | `recipe_id`, `user_id` |
| `staples` | `household_id`, `name` (salt, pepper, oil, water…) |
| `shopping_lists`, `shopping_list_items` | schema ready; UI in Phase 4 |
| `notification_preferences` | `user_id`, `enabled`, `days_before`, `time`, `mode` (daily/individual), `location_kinds` (JSON) |
| `app_settings` | local key/value (language, last location, allergies) — not synced |
| `sync_outbox` | `table_name`, `row_id`, `op`, `payload`, `created_at` — not synced itself |

Decision: the spec lists both "inventory items" and "inventory batches". They are one table: each inventory row is a batch with its own expiry date, linked to a shared `products` row. This keeps quantity, location and expiry on the same row, which is what every screen and sync conflict needs. The barcode is never the key.

### Migration strategy

`src/db/migrations.ts` holds an ordered array. On start the app reads `PRAGMA user_version`, runs every newer migration inside a transaction and bumps the version. Migrations are append-only: never edit a shipped one. The Phase 3 Postgres schema will mirror these tables with RLS policies in `supabase/migrations/`.

## 4. Dependencies and Expo compatibility

| Need | Package | Expo Go? |
|---|---|---|
| Navigation | `expo-router` | yes |
| Local DB | `expo-sqlite` | yes |
| Barcode scanning (EAN-13/8, UPC-A/E, DataMatrix, QR, Code 128) | `expo-camera` | yes |
| Notifications (Phase 2 scheduling) | `expo-notifications` | local notifications yes |
| UUIDs | `expo-crypto` `randomUUID` | yes |
| Locale | `expo-localization` | yes |
| Date picker | `@react-native-community/datetimepicker` | yes |
| Images | `expo-image` | yes |
| Haptics | `expo-haptics` | yes |
| OCR (Phase 2) | ML Kit text recognition via a community module, e.g. `@react-native-ml-kit/text-recognition` | **no — development build** |
| Speech (Phase 2) | `expo-speech-recognition` | **no — development build** |
| Tests | `jest`, `babel-jest` + `babel-preset-expo`, Node's built-in `node:sqlite` | n/a |

Phase 1 runs entirely in Expo Go. OCR and speech packages must be checked against SDK 58 when Phase 2 starts.

## 5. Paid services and limitations

- **No paid services are used.** Open Food Facts is free (ODbL data, attribution required, rate limit about 100 product reads per minute; a descriptive User-Agent is sent with no personal data).
- Open Food Facts coverage of Italian products is good but not complete; unknown products fall back to manual or quick-add entry and are saved locally.
- Retail EAN/UPC barcodes never contain expiry dates. Only GS1 DataMatrix / GS1-128 / Digital Link codes can, and they are still rare on consumer packaging.
- OCR and speech need a development build (EAS free tier, or local `npx expo run:android`).
- The Expo Go camera cannot be used on an emulator without a virtual camera; the Scan screen therefore also accepts a typed barcode.
- Cloud sync is not implemented in Phase 1 and is never simulated. The Household tab says so.

## 6. Cloud provider evaluation (for Phase 3)

| | Supabase (free) | Firebase (Spark, free) |
|---|---|---|
| Data model | Postgres, relational — matches this schema 1:1 | Firestore documents — needs denormalisation |
| Authorisation | Row-level security in SQL, testable server-side | Security rules language |
| Realtime | Postgres changes over websockets | Native listeners, very mature |
| Offline | Our own SQLite + outbox (already designed) | Firestore offline cache, but a second local store beside SQLite |
| Free limits | 500 MB DB, 50k MAU, 2 projects; **projects pause after 1 week of inactivity** | 1 GiB storage, 50k reads / 20k writes per day |
| Lock-in / cost growth | Open source, self-hostable, predictable Pro tier | Per-operation billing can grow unexpectedly |

Recommendation: **Supabase** — relational fit, SQL RLS (required by section 10), the author already uses it, and costs are predictable. The inactivity pause is acceptable for testing; a paid plan would only be considered with explicit approval.

## 7. Phased plan

- **Phase 1 (this delivery)**: project setup, navigation, home dashboard, fridge/freezer/pantry, manual and quick-add registration (typed IT/EN sentences, multi-item), SQLite + migrations + repositories + outbox, barcode scanning with GTIN validation and GS1 parsing, Open Food Facts lookup with local cache, expiry entry with date types, expiry groups, per-member "new" indicators, quantity / open / consume / discard / move / freeze with undo, recipes (demo, create, edit, favourite, search, filter, JSON/text import), staples, "What shall we cook tonight?" engine, settings (language, notification preferences stored, allergies, sample data, export), IT/EN, light/dark, automated tests.
- **Phase 2**: OCR expiry scanning (dev build), voice input feeding `quickAdd.ts`, notification scheduling from stored preferences, continuous-scan polish, better quantity management.
- **Phase 3**: Supabase schema + RLS, auth, households and invitations, outbox push / pull, realtime, conflict handling tests.
- **Phase 4**: document/URL recipe import, cooking-based inventory updates, shopping list UI.
- **Phase 5**: statistics, receipts, meal planning, optional AI.
