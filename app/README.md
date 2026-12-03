# EatSmart mobile

Expo SDK 57 / React Native / TypeScript grocery receipt companion.

## Run

1. `npm install`
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` to your backend.
3. `npm run web` for the browser. Select **Explore a sample basket** for a labeled UI preview without credentials.
4. `npm run android` for an Android development build. ML Kit OCR needs a native development build, not Expo Go. Web supports pasting receipt text.

Android builds use Kotlin 2.3.20 via `expo-build-properties` and a local config plugin to align the Gradle compiler. This version supports Firebase Auth's Kotlin 2.4 metadata and Expo's Pika compiler plugin. After pulling this configuration change, run `npx expo prebuild --platform android --no-install --no-clean` to update an existing generated Android project before building.

Use your computer LAN address for a physical phone, `http://10.0.2.2:8000` for an Android emulator, or `http://localhost:8000` with `adb reverse tcp:8000 tcp:8000` for a USB-connected Android phone.

## Firebase setup

Enable Email/Password and Google providers in Firebase Authentication. Register the Android package `com.shricharan.EatSmart`, add the signing certificate SHA fingerprints, and download `google-services.json`. For iOS, register the bundle ID `com.anonymous.EatSmart` and download `GoogleService-Info.plist`.

Set `EXPO_PUBLIC_FIREBASE_ENABLED=true`, provide native configuration file paths and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, and set the iOS reversed client ID in `GOOGLE_IOS_URL_SCHEME`. Native Firebase configuration changes require regenerating/rebuilding the development app (`npx expo prebuild`, then `npm run android` / `npm run ios`). The Expo build-properties plugin configures static frameworks for RN Firebase on iOS.

For the web preview with live authentication, provide the four `EXPO_PUBLIC_FIREBASE_*` web identifiers and add the preview domain to Firebase authorized domains. Do not put service-account credentials in the app.

## Implemented flows

- Email/Google authentication, refreshed ID tokens on 401, session isolation.
- First-sign-in profile setup and later edits.
- Home with saved receipts and current month's spending.
- Camera/gallery capture, local image compression/rotation, ML Kit OCR, text-only submission.
- Mandatory editable review: names, quantities, line totals, add/remove items.
- Receipt scores, explicit unknown values, food-match suggestions, possible allergen flags.
- Weekly/monthly reports, score trend, spending shares, previous-period change, top purchases and recommendations.
- Sign-out and confirmed permanent account deletion.

Sample preview is separate from live account data; sample scans and edits are disabled.

## Checks and API types

- `npm run typecheck`
- `node scripts/test-ocr-rows.cjs`
- `npm run export:web`
- Export the backend OpenAPI schema to `src/api/openapi.json`, then `npm run api:types`.

The checked-in types are generated from the backend schema. The small generator supports the JSON Schema constructs used by this API and avoids a TypeScript 5-only generator dependency.

Open a receipt to delete it with confirmation. Failed/unconfirmed receipts can retry extraction from their saved text; use a new photo if that text is scrambled. For previously confirmed receipts, choose **Edit receipt items**, correct names and prices, then confirm to run the updated matching. The results display each selected record's nutrients, missing values, and an option to remove an incorrect match. Reports show nutrition coverage separately from recorded spending.

## Current limits

Scores are calculated using nutrition per 100 g, personalized according to your age, sex, and dietary goal (such as less sugar or more protein). USDA matching currently uses conservative lexical confidence with manual alternatives, not sentence embeddings. Firebase/Google sign-in, device OCR, and iOS builds require real project configuration and device testing. Unknown nutrition is never treated as healthy, and unknown-priced items are excluded from spending.


Dependency audit: compatible patches removed the critical build-tool finding. The remaining 23 transitive findings (12 high, 9 moderate, 2 low) include Expo SDK 57 tooling and Firebase's unused Firestore/gRPC dependency tree. npm proposes breaking major-version changes for these; they remain a release-hardening task. No forced SDK upgrade was applied.
