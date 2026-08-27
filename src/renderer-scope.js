export function isDemoModeRendererLocation(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "app:" || url.pathname !== "/index.html") return false;
    const initialRoute = url.searchParams.get("initialRoute") ?? "";
    return !initialRoute.includes("avatar-overlay");
  } catch {
    return false;
  }
}
