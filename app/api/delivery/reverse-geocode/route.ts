import { NextResponse } from "next/server";
import { reverseGeocodeOnServer } from "@/lib/maps";
import { checkDeliveryRateLimit } from "@/lib/rate-limit";

export async function GET(req: Request) {
  try {
    const rate = await checkDeliveryRateLimit(req, "delivery-reverse-geocode");
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many location requests. Please slow down." },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(req.url);
    const lat = Number(searchParams.get("lat"));
    const lng = Number(searchParams.get("lng"));

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid coordinates" },
        { status: 400 }
      );
    }

    const result = await reverseGeocodeOnServer(lat, lng);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error("[DELIVERY_REVERSE_GEOCODE_GET]", error);
    return NextResponse.json(
      { success: false, error: "Failed to resolve address for coordinates" },
      { status: 500 }
    );
  }
}
