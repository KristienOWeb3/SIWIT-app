import type { Metadata } from "next";
import BusinessDashboard from "@/components/business-dashboard";
import AccountWorkspace from "@/components/account-workspace";

export const metadata: Metadata = {
  title: "Sample business workspace | SIWIT app",
  robots: { index: false },
};

export default function BusinessPage() {
  return <AccountWorkspace path="/business"><BusinessDashboard /></AccountWorkspace>;
}
