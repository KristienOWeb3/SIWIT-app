import type { Metadata } from "next";
import AccountShell from "../account-shell";
import LogbookWorkspace from "./logbook-workspace";
import "./logbook.css";

export const metadata: Metadata = {
  title: "Logbook | SIWIT app",
  robots: { index: false },
};

export default function LogbookPage() {
  return <AccountShell><LogbookWorkspace /></AccountShell>;
}
