const TAG = "pomodoro-phase";

export async function notifyPhaseEnd(body: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  const icon = `${import.meta.env.BASE_URL}icons/pwa-192.png`;
  const silent = document.visibilityState === "visible";
  const tag = `${TAG}-${Date.now()}`;
  try {
    const registration = await navigator.serviceWorker?.ready;
    if (registration) {
      await registration.showNotification("Pomodoro", {
        body,
        icon,
        badge: icon,
        tag,
        silent,
      });
      return;
    }
  } catch {
    /* fall through to the page Notification constructor */
  }
  try {
    new Notification("Pomodoro", { body, icon, tag, silent });
  } catch {
    /* notifications are optional */
  }
}
