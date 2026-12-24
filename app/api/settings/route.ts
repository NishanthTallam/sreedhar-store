import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";
import { invalidateCache, CACHE_KEYS } from "@/lib/cache";

const settingsUpdateSchema = z.object({
  storeName: z.string().trim().min(1).max(120).optional(),
  storeAddress: z.string().trim().max(500).nullable().optional(),
  supportPhone: z.string().trim().max(30).nullable().optional(),
  supportEmail: z.string().trim().email().max(200).nullable().optional(),
  whatsappNumber: z.string().trim().max(30).nullable().optional(),
  currency: z.string().trim().min(3).max(10).optional(),
  language: z.string().trim().min(2).max(10).optional(),
  deliveryChargeFlat: z.coerce.number().min(0).max(10000).optional(),
  freeDeliveryAbove: z.coerce.number().min(0).max(100000).optional(),
  smtpFromEmail: z.string().trim().email().max(200).nullable().optional(),
});

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if ((session.user as Record<string, unknown>).role !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    let settings = await prisma.storeSetting.findFirst();
    if (!settings) {
      settings = await prisma.storeSetting.create({
        data: {
          storeName: "Sreedhar Store",
          currency: "INR",
          language: "en",
        },
      });
    }
    return NextResponse.json({ success: true, data: settings });
  } catch (error) {
    console.error("[SETTINGS_GET]", error);
    return NextResponse.json({ success: false, error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await getSessionUser();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if ((session.user as Record<string, unknown>).role !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body: unknown = await req.json();
    const parsed = settingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid settings data", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let settings = await prisma.storeSetting.findFirst();

    if (settings) {
      settings = await prisma.storeSetting.update({
        where: { id: settings.id },
        data,
      });
    } else {
      settings = await prisma.storeSetting.create({
        data: {
          storeName: data.storeName || "Sreedhar Store",
          storeAddress: data.storeAddress ?? null,
          supportPhone: data.supportPhone ?? null,
          supportEmail: data.supportEmail ?? null,
          whatsappNumber: data.whatsappNumber ?? null,
          currency: data.currency || "INR",
          language: data.language || "en",
          ...(data.deliveryChargeFlat !== undefined
            ? { deliveryChargeFlat: data.deliveryChargeFlat }
            : {}),
          ...(data.freeDeliveryAbove !== undefined
            ? { freeDeliveryAbove: data.freeDeliveryAbove }
            : {}),
          smtpFromEmail: data.smtpFromEmail ?? null,
        },
      });
    }

    await invalidateCache(CACHE_KEYS.STORE_SETTINGS, CACHE_KEYS.STORE_DELIVERY_CONFIG);

    await writeAuditLog({
      userId: session.user.id,
      action: "SETTINGS_UPDATED",
      entityType: "StoreSetting",
      entityId: settings.id,
      metadata: data,
    });

    return NextResponse.json({ success: true, data: settings });
  } catch (error) {
    console.error("[SETTINGS_PUT]", error);
    return NextResponse.json({ success: false, error: "Failed to update settings" }, { status: 500 });
  }
}
