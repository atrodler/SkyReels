// The Android app on a tablet (docs/specs/navigation.md, "The phone's bars"): it has the big-screen layout, which stays between
// the tablet's bars instead of behind them. Without `viewport-fit=cover` Capacitor leaves that room itself. It must run before
// the page is first drawn, when Capacitor reads that tag; the page's security policy allows no inline script.
if (window.androidBridge && Math.min(screen.width, screen.height) >= 600) {
  const viewport = document.querySelector('meta[name="viewport"]');
  viewport.content = viewport.content.replace(', viewport-fit=cover', '');
}
