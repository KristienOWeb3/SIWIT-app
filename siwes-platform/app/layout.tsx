import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIWIT app | Industrial training, clearly recorded",
  description: "Find a course-related training center, keep a daily logbook, and share your industrial training progress.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
