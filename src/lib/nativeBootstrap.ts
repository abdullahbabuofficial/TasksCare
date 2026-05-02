import { Capacitor } from "@capacitor/core";
import { Keyboard, KeyboardResize } from "@capacitor/keyboard";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

/**
 * Status bar, keyboard resize mode, and splash hide after first paint
 * (launchAutoHide is false in capacitor.config.ts).
 */
export function initNativeShell(): void {
  if (!Capacitor.isNativePlatform()) return;

  void (async () => {
    try {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: "#0f172a" });
      await StatusBar.setOverlaysWebView({ overlay: false });
    } catch {
      // Web preview or older WebView
    }

    try {
      await Keyboard.setResizeMode({ mode: KeyboardResize.Body });
    } catch {
      // ignore
    }

    const hide = () => {
      void SplashScreen.hide({ fadeOutDuration: 220 }).catch(() => undefined);
    };
    window.setTimeout(hide, 80);
    window.addEventListener("load", hide, { once: true });
  })();
}
