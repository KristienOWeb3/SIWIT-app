import type { Metadata } from "next";
import Dashboard from "../dashboard";

export const metadata: Metadata = {
  title: "Sample supervisor workspace | SIWIT app",
  robots: { index: false },
};

export default function SupervisorPage() {
  return <Dashboard role="supervisor" />;
}
