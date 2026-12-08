import { NextRequest, NextResponse } from "next/server";
import { caller, fail, paid } from "@/lib/server";
import { maybeOne } from "@/lib/database";

export async function GET(req: NextRequest) {
  const user = await caller(req);
  if (!user?.membership || user.membership.role !== "institution_admin") return fail("Institution access required.", 403);
  const institution = await maybeOne<{ status: string; access_expires_at: string | null }>(
    "select status, access_expires_at::text from public.institutions where id = $1",
    [user.membership.institution_id],
  );
  if (!institution || !paid(institution)) return fail("An active institution payment is required.", 403);
  const query = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 3 || query.length > 120) return fail("Enter a workplace name or address.");
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key) return fail("Google Maps is not configured.", 503);
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location",
    },
    body: JSON.stringify({ textQuery: query, regionCode: "NG", pageSize: 10 }),
    cache: "no-store",
  });
  if (!response.ok) return fail("Google Places search is unavailable.", 502);
  const result = await response.json();
  return NextResponse.json({
    places: (result.places ?? []).map((place: {
      id: string; displayName?: { text: string }; formattedAddress?: string;
      location?: { latitude: number; longitude: number };
    }) => ({
      placeId: place.id, name: place.displayName?.text ?? "",
      address: place.formattedAddress ?? "", latitude: place.location?.latitude,
      longitude: place.location?.longitude,
    })),
  });
}
