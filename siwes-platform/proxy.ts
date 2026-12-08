import { clerkMiddleware } from "@clerk/nextjs/server";

// Clerk reads the session cookie on every request. Pages stay public (the sample
// workspaces need no account); each API route checks the caller itself.
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|md|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
