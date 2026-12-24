import { NextResponse } from "next/server";
import { getStoreDeliveryConfig } from "@/lib/maps";

export async function GET() {
  try {
    const config = await getStoreDeliveryConfig();
    return NextResponse.json(
      { success: true, data: config },
      {
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=120",
        },
      }
    );
  } catch (error) {
    console.error("[DELIVERY_CONFIG_GET]", error);
    return NextResponse.json(
      { success: false, error: "Failed to load delivery configuration" },
      { status: 500 }
    );
  }
}
