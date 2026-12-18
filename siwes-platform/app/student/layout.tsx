import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sample student workspace | SIWIT app",
  robots: { index: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
