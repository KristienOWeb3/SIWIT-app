import type { Metadata } from "next";
import AccountShell from "../account-shell";
import BusinessWorkspace from "./business-workspace";
import "../logbook/logbook.css";
import "../school/school.css";

export const metadata: Metadata = {
  title: "Your business | SIWIT app",
  robots: { index: false },
};

export default function BusinessPage() {
  return <AccountShell><BusinessWorkspace /></AccountShell>;
}
