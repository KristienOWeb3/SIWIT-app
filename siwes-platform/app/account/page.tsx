import type { Metadata } from "next";
import AccountShell from "./account-shell";
import AccountHome from "./account-home";

export const metadata: Metadata = {
  title: "Your account | SIWIT app",
  robots: { index: false },
};

export default function AccountPage() {
  return <AccountShell><AccountHome /></AccountShell>;
}
