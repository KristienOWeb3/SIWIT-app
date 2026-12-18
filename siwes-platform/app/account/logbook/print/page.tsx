import type { Metadata } from "next";
import PrintLogbook from "./print-logbook";
import "./print.css";

export const metadata: Metadata = {
  title: "Print logbook | SIWIT app",
  robots: { index: false },
};

export default async function PrintLogbookPage({ searchParams }: { searchParams: Promise<{ placement?: string | string[] }> }) {
  const { placement } = await searchParams;
  return <PrintLogbook placementId={typeof placement === "string" ? placement : ""} />;
}
