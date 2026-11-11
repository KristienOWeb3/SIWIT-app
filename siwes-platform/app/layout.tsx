import type { Metadata } from "next";
import "./globals.css";
import "./platform-brand.css";

export const metadata: Metadata = {
  title: "SIWIT app | Industrial training, clearly recorded",
  description: "Find a course-related training center, keep a daily logbook, and share your industrial training progress.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      {/* Extensions such as ColorZilla add body attributes before React hydrates. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
