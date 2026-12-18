import type { Metadata } from "next";
import AccountShell from "../account-shell";
import SchoolWorkspace from "./school-workspace";
import "../logbook/logbook.css";
import "./school.css";

export const metadata: Metadata = {
  title: "Your school | SIWIT app",
  robots: { index: false },
};

export default function SchoolPage() {
  return <AccountShell><SchoolWorkspace /></AccountShell>;
}
