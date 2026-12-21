import { NextResponse } from "next/server";
import { geocodeAddressOnServer } from "@/lib/maps";
import { checkDeliveryRateLimit } from "@/lib/rate-limit";

export async function GET(req: Request) {
  try {
    const rate = await checkDeliveryRateLimit(req, "delivery-geocode");
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many search requests. Please slow down." },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || "";

    if (q.length < 2) {
      return NextResponse.json({ success: true, data: [] });
    }

    const results = await geocodeAddressOnServer(q.slice(0, 150));
    return NextResponse.json({ success: true, data: results });
  } catch (error) {
    console.error("[DELIVERY_GEOCODE_GET]", error);
    return NextResponse.json(
      { success: false, error: "Failed to search location" },
      { status: 500 }
    );
  }
}
