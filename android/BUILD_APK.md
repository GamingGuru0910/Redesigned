# Building the Shororitu Resort Android APK

The `/android` directory contains a complete, hardware-accelerated Kotlin Android project (`com.shororitu.resort`) configured with:
- Full WebGL / Three.js 3D hero scene support (`android:hardwareAccelerated="true"`)
- Bundled offline assets via `WebViewAssetLoader` (synced from `/public` + `/src`)
- Optional live server URL mode (`SHORORITU_APP_URL`) with automatic offline fallback
- Pull-to-refresh, native back navigation, external `tel:` / `mailto:` / Maps links, and Shororitu Resort launcher icons

## Option 1 — Build Locally in Android Studio (Fastest)
1. Sync the latest web + 3D bundle into Android:
   ```bash
   npm install
   npm run android:sync
   ```
2. Open the `/android` folder in **Android Studio**.
3. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. Install `android/app/build/outputs/apk/debug/app-debug.apk` on your Android device.

*(Optional CLI build with Gradle 8.7 + JDK 17 + Android SDK installed:)*
```bash
cd android && gradle assembleDebug
```

## Option 2 — Build Automatically in the Cloud (GitHub Actions, No Local SDK Needed)
1. Push this repository to GitHub.
2. Open the **Actions** tab → select **Build Shororitu Resort Android APK** → click **Run workflow**.
3. Download the compiled `shororitu-resort-android-apk` artifact containing `app-debug.apk`.

## Option 3 — Instant Cloud TWA APK (PWABuilder)
Because `/public/manifest.json` and `/public/sw.js` are fully PWA-compliant, you can also paste your deployed HTTPS URL into [pwabuilder.com](https://www.pwabuilder.com) and click **Package for Stores → Android** to download a ready-to-install APK/AAB immediately.
