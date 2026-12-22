import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { evaluateDeliveryEligibility, resolveAddressCoordinates } from "@/lib/maps";
import { checkDeliveryRateLimit } from "@/lib/rate-limit";

const checkSchema = z.object({
  lat: z.coerce.number().min(-90).max(90).nullable().optional(),
  lng: z.coerce.number().min(-180).max(180).nullable().optional(),
  addressId: z.string().min(1).optional(),
  subtotal: z.coerce.number().min(0).max(10_000_000).optional(),
  fulfillmentType: z.enum(["DELIVERY", "PICKUP"]).optional().default("DELIVERY"),
});

export async function POST(req: Request) {
  try {
    const rate = await checkDeliveryRateLimit(req, "delivery-check");
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many delivery check requests. Please try again shortly." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = checkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid delivery check parameters" },
        { status: 400 }
      );
    }

    let { lat, lng } = parsed.data;
    const { addressId, subtotal, fulfillmentType } = parsed.data;

    let resolvedCoords: { lat: number; lng: number; formattedAddress: string | null } | null = null;

    // If addressId is provided, verify ownership and read authoritative coords from DB
    if (addressId && fulfillmentType === "DELIVERY") {
      const session = await auth.api.getSession({ headers: await headers() });
      if (!session) {
        return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
      }
      const address = await prisma.address.findUnique({
        where: { id: addressId, userId: session.user.id },
      });
      if (!address) {
        return NextResponse.json({ success: false, error: "Address not found" }, { status: 404 });
      }

      const resolved = await resolveAddressCoordinates(address);
      if (resolved) {
        lat = resolved.lat;
        lng = resolved.lng;
        resolvedCoords = {
          lat: resolved.lat,
          lng: resolved.lng,
          formattedAddress: resolved.formattedAddress,
        };
      } else {
        lat = null;
        lng = null;
      }
    }

    // Use server cart subtotal when authenticated and subtotal not explicitly passed
    let effectiveSubtotal = subtotal ?? 0;
    if (subtotal === undefined) {
      const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
      if (session) {
        const cart = await prisma.cart.findUnique({
          where: { userId: session.user.id },
          include: { items: { include: { variant: { select: { price: true } } } } },
        });
        if (cart) {
          effectiveSubtotal = cart.items.reduce(
            (sum, item) => sum + Number(item.variant.price) * item.quantity,
            0
          );
        }
      }
    }

    const quote = await evaluateDeliveryEligibility({
      lat,
      lng,
      subtotal: effectiveSubtotal,
      fulfillmentType,
    });

    return NextResponse.json({
      success: true,
      data: quote,
      ...(resolvedCoords ? { resolvedCoords, addressId } : {}),
    });
  } catch (error) {
    console.error("[DELIVERY_CHECK_POST]", error);
    return NextResponse.json(
      { success: false, error: "Failed to verify delivery eligibility" },
      { status: 500 }
    );
  }
}
