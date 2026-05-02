# TasksCare — Android (Capacitor)

## Plan (what lives where)

| Location | Purpose |
|----------|---------|
| Repo root (`src/`, `vite.config.ts`) | Web app source; same bundle ships inside the APK |
| `capacitor.config.ts` (root) | Capacitor app id, `webDir: dist`, native paths |
| `mobile/android/` | Android Studio / Gradle project (generated; commit the tree, not `build/`) |

## Product rules

- **Admin accounts cannot use the mobile app.** The SPA signs out admin sessions when running inside the Capacitor shell (`src/lib/nativePlatform.ts` + `AppContext`). Server-side RLS remains the real enforcement; this is a surface restriction.
- Workers and agents use the same APK as the public web app.
- **No marketing homepage in the APK:** the public site (`/`, `/about`, …) is disabled in the native shell. Users see the **in-app splash screen**, then **sign-in** (same as web after `AppProvider`), not `PublicSite`.

## One-time setup

1. Install [Android Studio](https://developer.android.com/studio) (includes Android SDK + platform tools).
2. From the repo root (after every clone or when the web app changed, run `mobile:sync` so the WebView gets a fresh `dist` copy):

   ```bash
   npm ci
   npm run mobile:sync
   ```

   This runs `build:mobile` (`CAPACITOR_BUILD=1` so Vite uses relative `base` for WebView assets) and `cap sync android`.

3. If `mobile/android/` does not exist yet:

   ```bash
   npm run build:mobile
   npx cap add android
   npm run mobile:sync
   ```

4. Open the project:

   ```bash
   npm run mobile:open
   ```

5. In Android Studio: **Build → Build Bundle(s) / APK(s)** for debug; use **Generate Signed Bundle / APK** for Play release (configure keystore first).

### Command-line debug APK (install on device)

From the repo root, after `npm run mobile:sync`:

```bash
npm run mobile:apk:debug
```

This runs Gradle `assembleDebug` and copies **`mobile/TasksCare-debug.apk`** (same bytes as `mobile/android/app/build/outputs/apk/debug/app-debug.apk`). Requires **ANDROID_HOME** (Android SDK) and **JAVA_HOME** (JDK 17+). On Windows, the script falls back to `%LOCALAPPDATA%\Android\Sdk` and `C:\Program Files\Android\Android Studio\jbr` when those variables are unset.

Transfer `TasksCare-debug.apk` to your phone and open it to install (enable “Install unknown apps” for your file manager). Debug builds are signed with the default debug keystore, not for Play Store upload.

## Environment

- Embed production Supabase keys the same way as web: `.env` with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_USE_SUPABASE_DATA=true`, etc., **before** `npm run build:mobile` so values are baked into `dist/`.
- Never commit `.env` with secrets; use CI secrets or local files only.

## Troubleshooting

- **Blank screen / 404 assets:** Ensure you built with `CAPACITOR_BUILD=1` (use `npm run build:mobile`, not plain `npm run build`).
- **Gradle / JDK errors:** Use the JDK bundled with Android Studio; set `JAVA_HOME` if the CLI cannot find it.
- **Admin logged in by mistake:** Expected behavior is immediate sign-out with a toast; if not, confirm `@capacitor/core` is bundled and `Capacitor.isNativePlatform()` is true on device.
