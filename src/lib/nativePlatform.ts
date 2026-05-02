import { Capacitor } from "@capacitor/core";

/** True inside Capacitor iOS/Android shells (not the mobile browser). */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}
