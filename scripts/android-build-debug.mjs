/**
 * Builds a debug APK (requires Android SDK + JDK). Copies the result to mobile/TasksCare-debug.apk
 *
 * Windows: uses %LOCALAPPDATA%\Android\Sdk and Android Studio's bundled JBR if env vars are unset.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const androidDir = join(root, "mobile", "android");
const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
const apkOut = join(androidDir, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const copyTo = join(root, "mobile", "TasksCare-debug.apk");

if (!existsSync(androidDir)) {
  console.error("Run `npx cap add android` first (mobile/android missing).");
  process.exit(1);
}

const env = { ...process.env };
if (!env.ANDROID_HOME && process.env.LOCALAPPDATA) {
  const sdk = join(process.env.LOCALAPPDATA, "Android", "Sdk");
  if (existsSync(sdk)) {
    env.ANDROID_HOME = sdk;
  }
}
if (!env.JAVA_HOME && process.platform === "win32") {
  const jbr = "C:\\Program Files\\Android\\Android Studio\\jbr";
  if (existsSync(jbr)) {
    env.JAVA_HOME = jbr;
  }
}

if (!env.ANDROID_HOME) {
  console.error("Set ANDROID_HOME to your Android SDK path (e.g. %LOCALAPPDATA%\\Android\\Sdk).");
  process.exit(1);
}

const r = spawnSync(gradlew, ["assembleDebug", "--no-daemon"], {
  cwd: androidDir,
  env,
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (r.status !== 0) {
  process.exit(r.status ?? 1);
}

if (!existsSync(apkOut)) {
  console.error("APK not found at:", apkOut);
  process.exit(1);
}

copyFileSync(apkOut, copyTo);
console.log("\nInstallable debug APK:");
console.log(copyTo);
console.log("\n(Also at:", apkOut + ")");
