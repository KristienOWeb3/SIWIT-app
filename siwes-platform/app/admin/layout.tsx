import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { signedInPlatformAdmin } from "@/lib/server";

export const metadata: Metadata = {
  title: "Platform admin | SIWIT app",
  robots: { index: false },
};

// Checked on every request: only signed-in platform admins see this page; everyone else gets "Page not found".
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await signedInPlatformAdmin())) notFound();
  return children;
}
