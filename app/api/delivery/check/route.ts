import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { evaluateDeliveryEligibility, geocodeAddressOnServer } from "@/lib/maps";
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

      if (typeof address.latitude === "number" && typeof address.longitude === "number") {
        lat = address.latitude;
        lng = address.longitude;
      } else {
        // Attempt server-side geocoding for legacy addresses saved without coordinates
        const query = [address.street, address.city, address.state, address.pincode, "India"]
          .filter(Boolean)
          .join(", ");
        const results = await geocodeAddressOnServer(query);
        if (results[0]) {
          lat = results[0].lat;
          lng = results[0].lng;
          // Persist resolved coordinates on the address for faster future checks
          await prisma.address
            .update({
              where: { id: address.id },
              data: {
                latitude: lat,
                longitude: lng,
                formattedAddress: address.formattedAddress || results[0].formattedAddress,
              },
            })
            .catch(() => {});
        } else {
          lat = null;
          lng = null;
        }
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

    return NextResponse.json({ success: true, data: quote });
  } catch (error) {
    console.error("[DELIVERY_CHECK_POST]", error);
    return NextResponse.json(
      { success: false, error: "Failed to verify delivery eligibility" },
      { status: 500 }
    );
  }
}
