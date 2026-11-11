import type { Metadata } from "next";
import ReviewByLink from "./review-by-link";

// The token is in the URL: keep it out of search indexes and out of Referer headers.
export const metadata: Metadata = {
  title: "Weekly review | SIWIT",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ReviewByLink token={token} />;
}
