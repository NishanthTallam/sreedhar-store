import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";
import { invalidateCache, CACHE_KEYS } from "@/lib/cache";
import { deliverySettingsSchema } from "@/lib/delivery";
import { getStoreDeliveryConfig } from "@/lib/maps";

export async function GET() {
  try {
    await requireAdmin();
    const config = await getStoreDeliveryConfig();
    return NextResponse.json({ success: true, data: config });
  } catch (error: unknown) {
    console.error("[ADMIN_DELIVERY_SETTINGS_GET]", error);
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Unauthorized") || message.includes("Forbidden")) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json(
      { success: false, error: "Failed to fetch delivery settings" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const session = await requireAdmin();
    const body = await req.json();
    const parsed = deliverySettingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid delivery settings",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const cleanedSlabs =
      data.deliveryFeeSlabs && data.deliveryFeeSlabs.length > 0
        ? [...data.deliveryFeeSlabs].sort((a, b) => a.minKm - b.minKm)
        : null;

    let settings = await prisma.storeSetting.findFirst();

    if (settings) {
      settings = await prisma.storeSetting.update({
        where: { id: settings.id },
        data: {
          ...(data.storeName !== undefined ? { storeName: data.storeName } : {}),
          ...(data.storeAddress !== undefined ? { storeAddress: data.storeAddress } : {}),
          storeLatitude: data.storeLatitude,
          storeLongitude: data.storeLongitude,
          deliveryChargeFlat: data.deliveryChargeFlat,
          baseDeliveryDistanceKm: data.baseDeliveryDistanceKm,
          extraChargePerKm: data.extraChargePerKm,
          maxDeliveryDistanceKm: data.maxDeliveryDistanceKm,
          freeDeliveryAbove: data.freeDeliveryAbove,
          homeDeliveryEnabled: data.homeDeliveryEnabled,
          storePickupEnabled: data.storePickupEnabled,
          deliveryFeeSlabs: cleanedSlabs ?? [],
        },
      });
    } else {
      settings = await prisma.storeSetting.create({
        data: {
          storeName: data.storeName || "Sreedhar Store",
          storeAddress: data.storeAddress || "Bukkapatnam, Puttaparthi, Andhra Pradesh",
          currency: "INR",
          language: "en",
          storeLatitude: data.storeLatitude,
          storeLongitude: data.storeLongitude,
          deliveryChargeFlat: data.deliveryChargeFlat,
          baseDeliveryDistanceKm: data.baseDeliveryDistanceKm,
          extraChargePerKm: data.extraChargePerKm,
          maxDeliveryDistanceKm: data.maxDeliveryDistanceKm,
          freeDeliveryAbove: data.freeDeliveryAbove,
          homeDeliveryEnabled: data.homeDeliveryEnabled,
          storePickupEnabled: data.storePickupEnabled,
          deliveryFeeSlabs: cleanedSlabs ?? [],
        },
      });
    }

    await invalidateCache(CACHE_KEYS.STORE_DELIVERY_CONFIG, CACHE_KEYS.STORE_SETTINGS);

    await writeAuditLog({
      userId: session.user.id,
      action: "DELIVERY_SETTINGS_UPDATED",
      entityType: "StoreSetting",
      entityId: settings.id,
      metadata: {
        storeLatitude: data.storeLatitude,
        storeLongitude: data.storeLongitude,
        maxDeliveryDistanceKm: data.maxDeliveryDistanceKm,
        baseDeliveryDistanceKm: data.baseDeliveryDistanceKm,
        deliveryChargeFlat: data.deliveryChargeFlat,
        extraChargePerKm: data.extraChargePerKm,
        freeDeliveryAbove: data.freeDeliveryAbove,
        homeDeliveryEnabled: data.homeDeliveryEnabled,
        storePickupEnabled: data.storePickupEnabled,
        slabCount: cleanedSlabs?.length ?? 0,
      },
    });

    const refreshed = await getStoreDeliveryConfig();
    return NextResponse.json({ success: true, data: refreshed });
  } catch (error: unknown) {
    console.error("[ADMIN_DELIVERY_SETTINGS_PUT]", error);
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Unauthorized") || message.includes("Forbidden")) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }
    if (message.includes("Unknown argument") || message.includes("Unknown field")) {
      return NextResponse.json(
        {
          success: false,
          error: "Database client is outdated after schema update. Please restart the dev server (npm run dev) and try again.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { success: false, error: "Failed to save delivery settings" },
      { status: 500 }
    );
  }
}
