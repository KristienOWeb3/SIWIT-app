import type { Metadata } from "next";
import "./globals.css";
import "./platform-brand.css";

export const metadata: Metadata = {
  title: "SIWIT app | SIWES management for Nigerian universities",
  description: "Track SIWES logbooks, workplace supervisor sign-offs, and student readiness for final submission.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      {/* Extensions such as ColorZilla add body attributes before React hydrates. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
