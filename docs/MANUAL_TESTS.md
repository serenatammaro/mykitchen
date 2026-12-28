# Manual test scenarios

Run on a real Android phone with Expo Go (`npx expo start`). Tick each one off and note the phone model.

## A. First launch
1. Install and open. Expect: Home with three cards at 0, "Your kitchen is empty", safety note.
2. Recipes tab: 8 demo recipes in the phone's language (Italian or English).
3. Household → Settings → Language → switch language. All labels change.

## B. Barcode scanning with real products
1. Scan → Allow camera. Scan a common Italian product (e.g. pasta, yoghurt).
2. Expect: "Looking up product…", then the form filled in with name, brand, photo, package size, "Open Food Facts (ODbL)".
3. Choose date type and date, check the suggested location, Save → "Scan another".
4. Scan **the same product again**: the form opens instantly (local cache) — also with flight mode on.
5. Scan a product unknown to Open Food Facts (a local bakery label, a store-brand item). Expect "Product not found" with *Type manually* and *Dictate*. Type it, save, scan again: now recognised from your saved products.
6. Turn on flight mode and scan a new product: "Couldn't reach Open Food Facts" with manual fallback.
7. Scan a non-food QR code: "doesn't look valid", scan again.

## C. Unpacking mode (continuous)
1. Scan → turn on *Unpacking mode*. Scan → Save. Expect: back on the scanner immediately, no dialog.
2. Register 5 products in a row. The location chosen last time is preselected when the category has no suggestion.

## D. Quick add (typed; voice uses the same parser in Phase 2)
1. Scan → *No barcode? Type it*. Type: `Due yogurt bianchi scadenza 15 gennaio in frigo, mezzo chilo di macinato in freezer, 2 avocado`.
2. Expect 3 cards: yoghurt (2 pcs, fridge, 15 Jan, "Date: worked out"), mince (0.5 kg, freezer, "Date: not said"), avocado (2 pcs, "Where: not said").
3. Press Save without choosing a place for the avocado → refused. Choose Pantry → saved.
4. English: `milk, two apples and half a kilo of pasta in the pantry` → 3 items, all in pantry ("assumed").
5. `salmon use by 30/12/2026` → date type *Use by*.

## E. Voice input (until Phase 2)
1. Tap any *Dictate* / *Say it* button. Expect an explanation that voice needs a development build; no text appears by itself.
2. Phase 2 scenarios to add then: dictation in a noisy kitchen (extractor fan on), denied microphone permission (falls back to keyboard, keeps partial text), Italian and English.

## F. Expiry tracking
1. Settings → Load sample food. Home shows *Expired*, *Expires today*, *Expires tomorrow*, *Within 3 days*, *Within 7 days* with icons **and** text (check with the phone in greyscale mode: still readable).
2. Spinach (past best-before) reads "check before eating"; nothing past use-by is labelled as safe.
3. Change the phone's date forward one day (or wait until midnight with the app open): groups move.

## G. Inventory actions and undo
1. Open an item: − / + quantity, *Set quantity*, *Mark opened*, *Freeze* (moves to freezer, shows "Frozen"), *Move*, *Eaten*, *Thrown away*.
2. After each, *Undo* restores the previous state. History lists every action, undone ones struck through.
3. Reduce quantity to 0: item disappears from lists (consumed). Undo brings it back.
4. Two identical yoghurts with different dates: add both, check they are separate rows with their own dates.
5. Inventory: search "yog", filter Fridge, sort by name / category / expiry / recent.

## H. Recipes and suggestions
1. With sample food: Home → *What shall we cook tonight?*. Expect *Use these before they expire* led by recipes using mozzarella/salmon; caprese and frittata under *You have everything* or *Missing one or two*.
2. Open a recipe: ingredient list marks have / not enough / missing / staple, and which batch is used. Change servings: quantities and status update.
3. Settings → Allergies → Fish: salmon recipe disappears from suggestions.
4. Household → remove "olive oil" from staples: recipes now list oil as missing.
5. Create a recipe with ingredients like `200 g spaghetti`, `sale q.b.`; favourite it; find it via search and the Favourites chip.
6. Demo recipe → *Save a copy* → edit the copy.
7. Import: paste a text recipe with "Ingredienti" / "Preparazione" headings, and a JSON array of two recipes. Review each before saving; imported recipes are *Private*.

## I. Household, privacy, data
1. Household: rename household and yourself; Activity shows your actions.
2. *Invite someone* is disabled with "Phase 3" — no fake invitation.
3. Settings → Export: share sheet with JSON of household, inventory, recipes.
4. Settings → Delete all my data → confirm. App returns to an empty kitchen with demo recipes.

## J. Appearance and accessibility
1. Switch the phone to dark mode: all screens readable.
2. Largest system font size: buttons and lists still usable.
3. TalkBack: tabs, buttons, location cards and expiry badges are announced with text.
