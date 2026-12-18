/**
 * The account sign-in page, with a note of where to come back to.
 * Only same-site paths are kept, so a crafted link can't send someone elsewhere after sign-in.
 */
export function signInPath(returnTo?: string | null): string {
  if (!returnTo || !returnTo.startsWith("/") || returnTo.startsWith("//") || returnTo.startsWith("/account/sign-in")) return "/account/sign-in";
  return `/account/sign-in?redirect_url=${encodeURIComponent(returnTo)}`;
}

/** The sign-in page that returns to the page the browser is on now. */
export function signInHere(): string {
  if (typeof window === "undefined") return "/account/sign-in";
  return signInPath(`${window.location.pathname}${window.location.search}`);
}
