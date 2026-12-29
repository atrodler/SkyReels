// Only in the Android app, before the page is first drawn (the page's security policy allows no inline script).
if (window.androidBridge) {
  // Lighter glass and no endless pulses (src/index.css, docs/specs/navigation.md "Speed of the Android app").
  document.documentElement.dataset.androidApp = '';
  // On a tablet the app has the big-screen layout, which stays between the phone's bars instead of behind them
  // (docs/specs/navigation.md, "The phone's bars"). Without `viewport-fit=cover` Capacitor leaves that room itself.
  if (Math.min(screen.width, screen.height) >= 600) {
    const viewport = document.querySelector('meta[name="viewport"]');
    viewport.content = viewport.content.replace(', viewport-fit=cover', '');
  }
}
