# MyKitchen

Household food inventory, expiry tracking and "what shall we cook tonight?" recipe suggestions.
A Zarya Lab project. **MyKitchen** is a temporary name: change it in `src/config/branding.ts` and `app.json`.

- Full specification: [SPEC.md](SPEC.md)
- Architecture, database schema, dependencies, cloud evaluation and phased plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Manual test scenarios: [docs/MANUAL_TESTS.md](docs/MANUAL_TESTS.md)

## Status: Phase 1 (local prototype)

Everything below runs **on the phone only**, in Expo Go, with no account and no server.

| Area | State |
|---|---|
| Home dashboard (expiring today / tomorrow / 3 / 7 days, fridge-freezer-pantry cards with "new" badges, recent items, summary, suggested recipes) | ✅ |
| Inventory: add, edit, quantity, open, eaten, thrown away, move, freeze, undo, delete, search, filter, sort | ✅ |
| Separate batches of the same product with different expiry dates | ✅ |
| Barcode scanning (EAN-13/8, UPC-A/E, GS1 DataMatrix / QR / GS1-128) + typed barcode | ✅ |
| Open Food Facts lookup + local product cache (works offline after the first scan) | ✅ real API |
| GS1 expiry extraction (AI 17, 15, 10, 11, Digital Link) | ✅ parser; pre-fills the date for confirmation |
| Date types (use-by, best-before, estimate, unknown, none) and food-safety labels | ✅ |
| Quick add: type one sentence in Italian or English → several reviewed items | ✅ |
| Voice input | ⏳ Phase 2 — buttons explain it isn't available yet; never fakes a transcript |
| OCR of printed expiry dates | ⏳ Phase 2 — manual date picker always available |
| Recipes: 8 original demo recipes (IT/EN), create, edit, copy, favourite, search, filter, JSON/text/Markdown import | ✅ |
| "What shall we cook tonight?" rule-based engine (synonyms IT/EN, units, staples, allergies, expiry priority) | ✅ |
| Notification preferences | ✅ saved; ⏳ scheduling in Phase 2 |
| Household: names, members, staples, activity | ✅ local; ⏳ accounts/sync/invites in Phase 3 |
| Export data (JSON), delete all data | ✅ |
| Italian / English, light / dark mode | ✅ |

Nothing is mocked as if it were real: Open Food Facts is a live integration; cloud sync, OCR and speech are clearly marked as not available yet.

## Install and run

Requirements: Node 22.13+ (Node 24 recommended), npm, and **Expo Go** on an Android phone (or iOS).

```bash
cd ~/MyKitchen
npm install
npx expo start
```

Scan the QR code with Expo Go (Android) or the Camera app (iOS). Phone and computer must be on the same network; otherwise run `npx expo start --tunnel`.

Emulators: `npx expo start --android` or `--ios`. Emulator cameras usually can't scan, so the Scan tab also has a **Type barcode** field (try `8001505005707`).

To try the app quickly: **Household → Settings → Load sample food**. Sample items have "SAMPLE" in their notes.

## Development commands

```bash
npm test            # Jest: domain logic + repositories against a real SQLite (node:sqlite)
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
npx expo-doctor     # dependency / config checks
```

## Tests

81 automated tests in `src/**/__tests__`:

- **Barcodes**: EAN-13/8, UPC-A/E expansion, GTIN-14, check digits.
- **GS1**: AI 01/10/11/15/17, GS separators, symbology IDs, human-readable form, Digital Link, century rule, DD=00, invalid dates.
- **Expiry dates**: DD/MM/YYYY, DD/MM/YY, dashes, dots, MM/YYYY, IT/EN month names, missing years, ambiguous day/month, multiple dates, impossible dates, never inventing a date.
- **Quick add (typed / voice)**: IT and EN sentences, number words, *mezzo chilo*, *etti*, units, locations, use-by / best-before phrases, relative dates (*domani*, *giovedì*, *in three days*), several items per sentence, missing-date flags.
- **Recipes**: synonyms (tomato/pomodori, courgette/zucchini, aubergine/eggplant…), spaghetti → pasta, staples, unit conversion (never weight ↔ volume), package sizes, ranking, earliest-expiry batch first, use-by exclusion, best-before review, servings scaling, allergies, JSON / schema.org / text import.
- **Repositories** (real SQLite): migrations, CRUD, batches, quantity clamping, undo of every action, persistence across reopening, per-member "new" indicators, household membership checks, private recipes, product cache, export, wipe.
- **Sync rules** (Phase 3 groundwork): delta merging, tombstone / consumed precedence, restore, last-writer-wins.

Not yet covered by automated tests: notification scheduling (Phase 2) and server-side permissions (Phase 3, RLS).

## Architecture in one paragraph

`src/domain` is pure TypeScript (parsers, expiry rules, recommendation engine). `src/repositories` holds all persistence on top of a small `Db` interface; the app implements it with `expo-sqlite`, the tests with Node's built-in SQLite, so the same code is tested for real. Every write also goes into `sync_outbox` with UUIDs, timestamps, versions and tombstones, ready for Phase 3 sync through the `CloudRepository` interface in `src/sync`. Screens (`src/app`, Expo Router) only talk to repositories. All text lives in `src/i18n/{it,en}.ts`. Details and the schema: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Known limitations

- Single phone, single user. No accounts, sharing or sync until Phase 3 (Supabase recommended; free tier, never provisioned without approval).
- Voice and OCR need a development build (Phase 2). Until then use quick add and the date picker.
- Reminders are not scheduled yet; preferences are stored.
- After cooking, the inventory isn't updated automatically yet (Phase 4).
- Open Food Facts doesn't know every product; unknown products are saved locally after the first manual entry.
- The quick-add parser is rule-based: unusual phrasing may need correcting in the review step (that's what the review step is for).
- "Delete all my data" wipes this phone only (there is no server copy).
- Shopping list: database tables exist, no screen yet.

## Next steps

1. **Phase 2**: development build (`npx expo run:android` or EAS free tier); add `expo-speech-recognition` behind `src/services/speech.ts` and ML Kit text recognition feeding `extractDates`; schedule local notifications from the saved preferences; continuous-scan polish.
2. **Phase 3**: Supabase project (free tier, after approval), Postgres schema mirroring `src/db/migrations.ts` with RLS on `household_members`, magic-link auth, outbox push / pull, realtime, conflict handling using `src/sync/conflict.ts`.
3. **Phase 4**: cooking-based inventory updates (earliest batch first, with confirmation and undo), shopping list, PDF / Word / photo / URL recipe import.

## Food safety

MyKitchen is a food organisation assistant, not a guarantee of food safety. Food past a use-by date is never suggested; food past a best-before or estimated date is only shown after review.

## Credits

Product data © Open Food Facts contributors, under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Demo recipes are original.
