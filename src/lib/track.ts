export type TrackEvent = "school_view" | "school_website" | "page_view";
export type PageTarget = "home" | "catalog" | "map" | "assistant";

const PREFIX = "tbilisi-schools-event:";

export function pageTargetFromPath(pathname: string): PageTarget | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 1) return "home";
  if (parts.length === 2 && parts[1] === "schools") return "catalog";
  if (parts.length === 2 && parts[1] === "map") return "map";
  if (parts.length === 2 && parts[1] === "assistant") return "assistant";
  return null;
}

export function trackEvent(event: TrackEvent, target: string): void {
  const key = `${PREFIX}${event}:${target}`;
  try {
    if (sessionStorage.getItem(key) === "1") return;
    sessionStorage.setItem(key, "1");
  } catch {
    return;
  }

  void fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, target }),
  })
    .then((response) => {
      if (response.ok) return;
      try {
        sessionStorage.removeItem(key);
      } catch {
        // The flag is only a same-tab guard, not a user record.
      }
    })
    .catch(() => {
      try {
        sessionStorage.removeItem(key);
      } catch {
        // Tracking must not affect the page.
      }
    });
}
