# Project: Smart Household Food Management App (MyKitchen)

> Merged specification. Changes from the original: temporary name **MyKitchen**, new section **8a. Voice input for manual registration**, and related edits in sections 2, 6, 8, 17, 19, 21 and 22.

## 1. Project overview

Build a cross-platform mobile application for household food inventory management, expiry date tracking, food waste reduction and intelligent recipe recommendations.

The application will be developed under Zarya Lab as an independent project.

The main purpose of the application is to help users answer three everyday questions:

- What food do I already have at home?
- What food should I consume first?
- What can I cook today using the ingredients I already have?

The application must support both individual users and shared households.

The application name is not yet finalised. Use the temporary name **"MyKitchen"**. Keep the name in one configuration point, such as `app.config.ts` plus a single branding constant, so it can be replaced without changes across the codebase.

## 2. Technical requirements

Use the following technology stack:

- React Native
- Expo
- TypeScript
- Expo Router
- Expo SQLite for local structured storage
- Expo Camera for barcode scanning
- Expo Notifications for local notifications
- Open Food Facts API for product identification
- On-device OCR for expiry date recognition, preferably Google ML Kit or another compatible free solution
- On-device speech recognition via `expo-speech-recognition` or a compatible free alternative (development build required)

Use a modular, maintainable and scalable architecture.

The application must support Android and iOS, with Android as the initial testing platform.

Implement an offline-first architecture with a repository layer that separates the application logic from the database implementation.

Cloud synchronisation is a fundamental product requirement, not an optional architectural afterthought.

Design the data model and synchronisation interfaces from the beginning to support a future cloud backend, such as Supabase or Firebase.

Initially, prioritise free infrastructure and avoid paid APIs or services.

Do not create paid cloud resources without explicit approval.

If native OCR or speech recognition requires an Expo development build, document the setup and provide a manual entry fallback.

### Technical identifiers

- Display name shown to users: `MyKitchen`, taken from the branding config and translatable through the i18n files.
- Expo `name`: `MyKitchen`
- Expo `slug`: `mykitchen`
- App scheme (deep links and household invitation links): `mykitchen://`
- Android package / iOS bundle identifier: a temporary value such as `com.zaryalab.mykitchen`, to be confirmed before any store submission, because it cannot be changed once the app is published.

## 3. Main navigation

Create five primary navigation sections:

1. Home
2. Inventory
3. Scan
4. Recipes
5. Household

Provide additional settings and notification preferences.

## 4. Home dashboard

The home dashboard should provide an immediate overview of the household's food inventory.

Include:

- Food expiring today.
- Food expiring tomorrow.
- Food expiring within the next three days.
- Food expiring within the next seven days.
- Recently added products.
- Inventory summary.
- Recommended recipes.
- A prominent barcode scanning action.
- A "What shall we cook tonight?" action.

Display separate inventory cards for:

- Fridge
- Freezer
- Pantry

Each card should display the total number of inventory entries and an indicator for new items added by other household members.

Prioritise actionable information and avoid overwhelming the user.

## 5. Food inventory management

Allow users to organise food into three default storage locations:

- Fridge
- Freezer
- Pantry

Design the system to support additional custom storage locations in the future.

Each inventory entry should support:

- Unique inventory item ID
- Product name
- Barcode, when available
- Brand
- Product image
- Food category
- Package size
- Unit of measurement
- Quantity remaining
- Storage location
- Expiry or best-before date
- Date type
- Purchase date
- Date added
- Opened or unopened status
- Date opened
- Date frozen, where applicable
- Notes
- Household ID
- User who added the item
- Last updated timestamp
- Inventory status

Allow users to:

- Add products.
- Edit products.
- Adjust quantities.
- Mark products as opened.
- Mark products as consumed.
- Mark products as discarded.
- Move products between storage locations.
- Freeze products.
- Search and filter inventory.
- Sort products by expiry date, name, category or date added.

Support separate batches of the same product with different expiry dates.

For example, two identical yoghurt packages purchased on different days must be able to have different expiry dates.

Do not use the barcode as the unique identifier of an individual inventory item.

## 6. Barcode scanning and product recognition

Implement barcode scanning using the device camera.

Support standard retail barcodes, including EAN-13, EAN-8 and UPC.

Also support relevant GS1 2D barcode formats where technically possible.

When a barcode is scanned:

1. Check the local product cache.
2. If the product is not cached, query the Open Food Facts API.
3. Retrieve available product information.
4. Prepopulate the product registration form.
5. Allow the user to confirm or correct the information.

Retrieve available fields such as:

- Product name
- Brand
- Package size
- Food category
- Product image
- Ingredients
- Allergens
- Nutritional information

If the product cannot be identified, allow manual registration by keyboard or voice, and save the product locally for future scans.

Respect Open Food Facts licensing, attribution, caching and API usage requirements.

Do not make successful product lookup dependent on a paid API.

## 7. Expiry date scanning

Traditional retail barcodes generally do not contain individual package expiry dates.

Implement two complementary approaches.

### GS1 barcode expiry extraction

When a supported barcode contains GS1 application identifiers, attempt to extract:

- AI 17: Expiration date
- AI 15: Best-before date
- AI 10: Batch or lot number
- AI 11: Production date

Validate parsed values before using them.

### Camera-based expiry date recognition

Allow users to point their phone camera at the expiry date printed on the product packaging.

Use on-device OCR to recognise the text and identify potential dates.

Support common European date formats, including:

- DD/MM/YYYY
- DD/MM/YY
- DD-MM-YYYY
- DD.MM.YYYY
- MM/YYYY
- Dates containing written month names

Handle ambiguous dates carefully.

If multiple dates are detected, allow the user to select the correct one.

Always display the recognised date for user confirmation before saving.

Provide a manual date picker as a fallback.

Distinguish between:

- Use-by date
- Best-before date
- User-estimated date
- Unknown date
- No expiry date applicable

Never invent an expiry date or silently assume that an expired product is safe to consume.

## 8. Fast product registration workflow

The product registration process should require as little manual interaction as possible.

Target workflow:

1. Scan the product barcode.
2. Automatically retrieve product information.
3. Extract the expiry date from the barcode if available.
4. Otherwise, scan the printed expiry date using OCR.
5. Confirm the date.
6. Select the storage location.
7. Confirm quantity.
8. Save the product.
9. Immediately allow scanning another product.

Remember the user's previous storage location selection where appropriate.

Suggest a storage location based on the product category, but always allow the user to change it.

Include a continuous shopping-unpacking mode so users can register multiple products without repeatedly returning to the home screen.

Allow manual or voice entry for products without barcodes, including fresh fruit, vegetables, homemade meals and leftovers.

## 8a. Voice input for manual registration

When a product cannot be identified by barcode, or has no barcode (fresh produce, leftovers, homemade meals, loose bakery items), let users register it by speaking instead of typing.

### Entry points

- On the "Product not found" screen after a barcode lookup fails, show "Dictate" next to "Type manually" and give it equal prominence.
- Add a "No barcode? Say it" action on the Scan screen.
- Put a microphone button on the main text fields of the registration form (product name, quantity, notes) so a single field can be dictated.
- Make voice available in continuous shopping-unpacking mode, so users can dictate several items in a row.

### Natural-language parsing

Turn a spoken sentence into a pre-filled registration form, for example:

- "Two white yoghurts, expiry 15 January, in the fridge"
- "Due yogurt bianchi, scadenza 15 gennaio, in frigo"
- "Half a kilo of minced meat in the freezer"
- "Mezzo chilo di macinato in freezer"
- "Leftover lasagne, eat by Thursday"

Pick out these fields where present: product name, quantity and unit, storage location, expiry date, date type, opened status, notes.

Implement the parser as a deterministic, rule-based module in Italian and English. Do not use a paid generative AI API. It should handle:

- **Number words and quantity expressions:** "un/una", "due", "mezzo", "un paio", "half", "a couple of".
- **Units:** grammi, etti (1 etto = 100 g), chili, litri, millilitri, pezzi, confezioni, vasetti, and their English equivalents.
- **Storage location keywords:** frigo/fridge, freezer/congelatore, dispensa/pantry.
- **Explicit dates:** reuse the expiry date parser from the OCR feature.
- **Relative dates:** "oggi", "domani", "dopodomani", "tra tre giorni", weekday names, "today", "tomorrow", "in three days", "next Monday". Always convert them to a concrete date shown in the locale format.
- **Date type phrases:** "da consumarsi entro" / "use by" means a use-by date. "Da consumarsi preferibilmente entro" / "best before" means a best-before date. A spoken date with no qualifier is saved as a user-estimated date.
- **Multi-item dictation:** "milk, two apples and half a kilo of pasta" becomes three separate draft entries in a review list.

Match the recognised product name against the local product cache and earlier manual registrations, using the same name normalisation and synonyms as the recipe matching system. When there is a confident match, fill in brand, category, image and suggested storage location from it.

### Confirmation and safety rules

- Always show the raw transcript and the parsed fields for review before saving. Both must stay editable.
- Never save voice-parsed data without explicit confirmation.
- Never invent or assume an expiry date. If no date was spoken, leave it unset and prompt for one, or mark it as unknown.
- Point out fields the parser could not resolve or was unsure about. Do not fill them silently.
- Resolve ambiguous phrases, such as a bare "the 5th" around a month boundary, to the nearest future date, and show that date for confirmation.

### Speech recognition technology

- Use the platform's free speech recognisers: Android SpeechRecognizer and iOS SFSpeechRecognizer.
- In Expo, use `expo-speech-recognition` or a compatible alternative. Check whether it supports the project's current Expo SDK.
- This needs an Expo development build with a config plugin and will not run in Expo Go. Document the setup alongside the OCR development build.
- Request on-device recognition where the device supports it.
- Recognition language follows the app language, with a manual override.
- Do not use paid cloud speech-to-text APIs.
- Treat on-device Whisper (for example `whisper.rn`) as a possible later improvement, weighing it against app size and performance.

### Fallback and permissions

- Ask for microphone and speech recognition permissions only when the user first taps a voice control, and explain why at that point.
- If permission is denied, no recogniser is available, or recognition fails, fall back cleanly to the keyboard and keep any partial transcript.
- Never report a recognition as successful when it wasn't. Where the speech module is not yet integrated, the voice entry points must say clearly that the feature is unavailable.

## 9. Expiry tracking and notifications

Implement an expiry tracking system.

Group inventory items into:

- Expired
- Expiring today
- Expiring tomorrow
- Expiring within three days
- Expiring within seven days
- Not expiring soon
- Unknown expiry date

Allow users to configure notification preferences.

Example notifications:

- "Your salmon expires tomorrow."
- "You have three products expiring within the next two days."
- "Your mozzarella is approaching its best-before date. Check your recipe suggestions."

Allow users to configure:

- Whether notifications are enabled.
- How many days before expiry to receive reminders.
- Preferred notification time.
- Individual product reminders or daily summaries.
- Which storage locations to include.

Request notification permissions explicitly.

Avoid excessive notifications.

Schedule and update local notifications when inventory items are added, edited, consumed, removed or synchronised.

## 10. Shared household management

The application must support multiple users belonging to the same household.

Examples include couples, families and housemates.

Implement or prepare the architecture for:

- User registration and authentication.
- Household creation.
- Household invitation links or codes.
- Joining an existing household.
- Shared food inventory.
- Shared recipes.
- Household member management.
- Leaving a household.
- Support for multiple households in the future.

All household members must be able to view and update the same inventory.

For example:

- User A purchases salmon and adds it to the fridge.
- User B opens the application and sees the newly added salmon.
- User B consumes the salmon and marks it as consumed.
- The inventory is updated for User A.

Support near-real-time synchronisation when online.

Support offline changes and synchronise them when connectivity returns.

Implement a reliable conflict resolution strategy, particularly for concurrent quantity changes and product deletion.

Prevent unauthorised access to other households' data.

Use appropriate server-side authorisation and row-level security if Supabase is selected.

Do not rely exclusively on client-side security.

## 11. New item indicators and household activity

Avoid sending a push notification every time another household member adds food.

Instead, implement unobtrusive in-app activity indicators.

For example:

- A red dot on the Fridge card.
- A badge displaying "2" when two new fridge items have been added.
- A "New" label beside recently added products.
- An optional recent household activity section.

Track read or seen status separately for each household member.

When a user views the relevant inventory section, clear or update their unread indicators without affecting other household members.

Allow users to see who added or updated an inventory item.

## 12. Recipe management

Create a dedicated recipe section.

Users should be able to:

- Browse available recipes.
- Create personal recipes.
- Edit personal recipes.
- Save favourite recipes.
- Search recipes.
- Filter recipes by category.
- Import recipes.
- Share recipes within their household.

Each recipe should support:

- Recipe title
- Description
- Image
- Ingredients
- Ingredient quantities
- Units of measurement
- Preparation instructions
- Preparation time
- Cooking time
- Number of servings
- Difficulty
- Category
- Dietary tags
- Allergens, where known
- Source and attribution
- Recipe ownership
- Favourite status

Support common recipe categories, including:

- Breakfast
- Lunch
- Dinner
- Snacks
- Desserts
- Vegetarian
- Vegan
- Quick meals

Include a small set of original demonstration recipes for initial testing.

## 13. Recipe book import

Allow users to import their own recipe collections and recipe books.

Design the import architecture to support:

- PDF documents
- Word documents
- Plain text files
- Markdown files
- JSON files
- Photographs of handwritten or printed recipes
- Recipe URLs

The user may have personal recipe collections accumulated over several years.

For the initial version, implement manual recipe creation and structured JSON or text import.

Add PDF, Word, image and URL parsing incrementally.

Imported recipes should be converted into structured recipe records.

Always allow users to review and correct extracted ingredients, quantities and instructions before saving.

Keep personal imported recipes private by default.

Respect copyright and licensing requirements.

Do not automatically scrape or redistribute copyrighted recipe books or website content.

Allow downloadable recipe collections in the future using original, public-domain or appropriately licensed recipes.

## 14. Intelligent recipe recommendations

Implement a feature called "What shall we cook tonight?"

The recommendation engine should analyse the household inventory and suggest suitable recipes.

Prioritise recipes based on:

- Available ingredients.
- Ingredients approaching expiry.
- Available quantities.
- Number of missing ingredients.
- User preferences.
- Dietary restrictions.
- Allergies.
- Preparation time.
- Number of servings.

Create a deterministic, rule-based recommendation engine for the initial version.

Do not require a paid generative AI API.

Normalise ingredient names and support synonyms.

For example:

- Tomato and tomatoes.
- Mozzarella and mozzarella cheese.
- Courgette and zucchini.
- Aubergine and eggplant.

Support reasonable unit conversions when sufficient information is available.

Do not assume that weight and volume are interchangeable without an appropriate conversion.

Allow users to define common household staples such as salt, pepper, oil and water.

Display recipe recommendation categories:

- You have everything.
- Missing only one or two ingredients.
- Use these before they expire.
- Quick meals.
- Based on your favourites.

For each recommended recipe, display:

- Percentage of required ingredients available.
- Available ingredients.
- Missing ingredients.
- Expiring ingredients that would be used.
- Estimated preparation and cooking time.
- Number of servings.

Exclude products past their use-by date from automatic recipe recommendations.

Handle products past their best-before date conservatively and do not automatically recommend them without explicit user review.

## 15. Cooking and inventory consumption

When a user selects a recipe, allow them to adjust the number of servings.

After cooking, offer to update the household inventory.

For example:

- Subtract 200 g of pasta.
- Subtract two eggs.
- Subtract 150 g of spinach.
- Mark the salmon as consumed.

Always request confirmation before modifying inventory quantities.

When multiple batches of the same ingredient exist, prioritise the eligible batch with the earliest expiry date.

Allow users to adjust actual quantities consumed.

Provide an undo mechanism where practical.

## 16. Shopping list

Prepare the architecture for a shared shopping list.

Allow users to:

- Manually add shopping items.
- Add missing recipe ingredients.
- Mark items as purchased.
- Share the shopping list with household members.
- Identify products that are already available at home.

This functionality may be implemented after the initial inventory and recipe workflows are stable.

## 17. User interface and design

Create a clean, modern, friendly and intuitive interface.

The application should feel like a practical everyday household assistant rather than an enterprise inventory management system.

Use:

- Clear food category icons.
- Product images where available.
- Accessible typography.
- Simple navigation.
- Large scanning controls.
- Minimal manual data entry.
- Clear expiry status indicators.
- Light and dark mode support.

Use colour and text together to communicate expiry status.

Do not rely on colour alone.

Keep branding, colours, icons and application name configurable. The display name "MyKitchen" comes from a single branding configuration.

## 18. Internationalisation

Implement internationalisation from the beginning.

Support:

- Italian
- English

Keep all user-facing strings in translation files.

Support locale-specific date formats and measurement units.

Use metric measurements by default.

Support multilingual ingredient names and synonyms within the recipe matching system.

## 19. Privacy and security

Follow privacy-by-design principles.

- Collect only necessary personal information.
- Protect household data.
- Keep OCR processing on-device where possible.
- Do not upload photographs of food packaging unnecessarily.
- Prefer on-device speech recognition. Tell users that when on-device recognition is not available, the platform recogniser may send audio to Apple's or Google's servers.
- Never store audio recordings. Keep only the text the user confirms.
- Store authentication credentials securely.
- Never expose backend service credentials in the mobile application.
- Allow users to delete their account and associated personal data.
- Support household data export in a structured format.

Include appropriate food safety disclaimers.

The application is a food organisation assistant, not a guarantee of food safety.

## 20. Database architecture

Design the database around entities such as:

- Users
- Households
- Household members
- Storage locations
- Product catalogue
- Inventory items
- Inventory batches
- Inventory transactions
- Household activity
- User activity read status
- Recipes
- Recipe ingredients
- Recipe favourites
- Shopping lists
- Shopping list items
- Notification preferences

Use UUIDs and appropriate timestamps.

Prepare synchronisation metadata and deletion handling.

Separate generic product catalogue information from household-specific inventory information.

Create a documented database schema and migration strategy.

Implement a local repository and a cloud repository interface.

Evaluate Supabase and Firebase as potential cloud providers, considering free-tier limits, authentication, security, synchronisation and long-term operating costs.

Do not provision a paid backend.

## 21. Development roadmap

### Phase 1: Local functional prototype

- Project setup.
- Navigation.
- Home dashboard.
- Fridge, freezer and pantry inventories.
- Manual product registration.
- SQLite database.
- Barcode scanning.
- Open Food Facts integration.
- Expiry date entry.
- Basic expiry tracking.
- Basic recipe management.
- Rule-based recipe recommendations.
- Natural-language quick-add parser (Italian and English), usable from a typed text field.

### Phase 2: Smart scanning

- GS1 expiry date extraction.
- On-device OCR.
- Voice input via speech recognition, connected to the quick-add parser, including multi-item dictation in unpacking mode.
- Continuous product scanning.
- Product caching.
- Expiry notifications.
- Improved inventory quantity management.

### Phase 3: Shared household MVP

- Free-tier cloud backend integration.
- Authentication.
- Household creation and invitations.
- Shared inventory.
- Offline synchronisation.
- Household activity indicators.
- Shared recipes.
- Security and access control testing.

### Phase 4: Extended recipe functionality

- Recipe book imports.
- PDF and document parsing.
- Recipe URL imports.
- Improved ingredient matching.
- Cooking-based inventory updates.
- Shared shopping lists.

### Phase 5: Future enhancements

- Food waste statistics.
- Household consumption analytics.
- Shopping receipt recognition.
- Downloadable recipe collections.
- Meal planning.
- Optional AI-assisted recipe generation.

## 22. Testing requirements

Include automated tests for:

- Barcode parsing.
- GS1 application identifier extraction.
- Expiry date parsing.
- Ambiguous date handling.
- Voice/quick-add parsing in Italian and English: quantities, units, etti, number words, storage location keywords, date type phrases.
- Relative date resolution, with a fixed "today" injected in tests.
- Splitting several items in one sentence.
- Sentences with no date, which must leave the expiry date unset.
- Inventory CRUD operations.
- Separate product batches.
- Quantity adjustments.
- Recipe ingredient matching.
- Recipe recommendation ranking.
- Expiry prioritisation.
- Notification scheduling.
- Offline data persistence.
- Household permissions.
- Synchronisation conflict handling.

Provide sample data and documented manual test scenarios, including dictation in a noisy kitchen and denied microphone permission.

## 23. Initial implementation instructions

Before writing code:

1. Inspect the existing project directory.
2. Identify existing functionality that can be reused.
3. Do not overwrite working functionality unnecessarily.
4. Propose the application architecture.
5. Define the database schema.
6. Identify dependencies and their compatibility with Expo.
7. Identify any paid services or technical limitations.
8. Create a phased implementation plan.

Then implement Phase 1 as a working, testable mobile application.

Use mock data only where external integrations are not yet available, and clearly identify mocked functionality.

Do not simulate successful cloud synchronisation or OCR or speech recognition as if they were real integrations.

Provide a README containing installation instructions, development commands, testing instructions, architectural decisions, known limitations and the next implementation steps.

The initial goal is to create a usable prototype that can be tested with real food products in a real household, while preserving a clear path towards a production-ready shared household application.
