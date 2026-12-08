import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import "./platform-brand.css";

// Clerk's default copy names the auto-generated Clerk app; keep the wording SIWIT's own.
const clerkWording = {
  signIn: {
    start: { title: "Enter your email", subtitle: "We'll send a 6-digit code to it.", titleCombined: "Enter your email", subtitleCombined: "We'll send a 6-digit code to it." },
    emailCode: { subtitle: "Enter the code we sent." },
  },
  signUp: {
    start: { title: "Create your SIWIT sign-in", subtitle: "We'll send a 6-digit code to confirm your email." },
    emailCode: { subtitle: "Enter the code we sent." },
  },
};

export const metadata: Metadata = {
  title: "SIWIT app | SIWES management for Nigerian universities",
  description: "Track SIWES logbooks, workplace supervisor sign-offs, and student readiness for final submission.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      {/* Extensions such as ColorZilla add body attributes before React hydrates. */}
      <body suppressHydrationWarning>
        <ClerkProvider localization={clerkWording}>{children}</ClerkProvider>
      </body>
    </html>
  );
}
