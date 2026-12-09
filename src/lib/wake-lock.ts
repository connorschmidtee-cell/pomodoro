let sentinel: WakeLockSentinel | null = null;
let want = false;

/** Hold a screen wake lock only while the timer is running and the page is visible. */
export async function syncWakeLock(enabled: boolean, running: boolean) {
  want = enabled && running;
  const visible = typeof document !== "undefined" && document.visibilityState === "visible";
  if (!want || !visible) {
    const current = sentinel;
    sentinel = null;
    try {
      await current?.release();
    } catch {
      /* already released when the page hid */
    }
    return;
  }
  if (sentinel || !("wakeLock" in navigator)) return;
  try {
    const next = await navigator.wakeLock.request("screen");
    sentinel = next;
    next.addEventListener("release", () => {
      if (sentinel === next) sentinel = null;
      if (want && document.visibilityState === "visible") void syncWakeLock(true, true);
    });
  } catch {
    sentinel = null;
  }
}
