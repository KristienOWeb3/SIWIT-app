import type { Metadata } from "next";
import AccountShell from "../account-shell";
import SchoolsDesk from "./schools-desk";
import "../logbook/logbook.css";
import "../school/school.css";

export const metadata: Metadata = {
  title: "Schools | SIWIT app",
  robots: { index: false },
};

export default function SchoolsPage() {
  return <AccountShell><SchoolsDesk /></AccountShell>;
}
