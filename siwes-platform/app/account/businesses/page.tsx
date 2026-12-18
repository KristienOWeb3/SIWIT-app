import type { Metadata } from "next";
import AccountShell from "../account-shell";
import BusinessesDesk from "./businesses-desk";
import "../logbook/logbook.css";
import "../school/school.css";

export const metadata: Metadata = {
  title: "Businesses | SIWIT app",
  robots: { index: false },
};

export default function BusinessesPage() {
  return <AccountShell><BusinessesDesk /></AccountShell>;
}
