import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import {
  evaluateDeliveryEligibility,
  getStoreDeliveryConfig,
  resolveAddressCoordinates,
} from "@/lib/maps";
import type { DeliveryQuote } from "@/lib/delivery";

export async function GET(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const preferredAddressId = searchParams.get("addressId") || undefined;

    const [user, rawAddresses, deliveryConfig, cart] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: {
          name: true,
          email: true,
          phone: true,
        },
      }),
      prisma.address.findMany({
        where: { userId: session.user.id },
        orderBy: { isDefault: "desc" },
      }),
      getStoreDeliveryConfig(),
      prisma.cart.findUnique({
        where: { userId: session.user.id },
        include: { items: { include: { variant: { select: { price: true } } } } },
      }),
    ]);

    const cartSubtotal =
      cart?.items.reduce(
        (sum, item) => sum + Number(item.variant.price) * item.quantity,
        0
      ) ?? 0;

    // Pick preferred address if it still belongs to the user, otherwise default/first address
    const activeAddress =
      (preferredAddressId
        ? rawAddresses.find((a) => a.id === preferredAddressId)
        : undefined) ||
      rawAddresses[0] ||
      null;

    let initialDeliveryQuote: DeliveryQuote | null = null;
    let addresses = rawAddresses;

    if (activeAddress && deliveryConfig.homeDeliveryEnabled) {
      const resolved = await resolveAddressCoordinates(activeAddress);
      if (resolved) {
        if (resolved.persisted) {
          addresses = rawAddresses.map((addr) =>
            addr.id === activeAddress.id
              ? {
                  ...addr,
                  latitude: resolved.lat,
                  longitude: resolved.lng,
                  formattedAddress: resolved.formattedAddress ?? addr.formattedAddress,
                }
              : addr
          );
        }

        initialDeliveryQuote = await evaluateDeliveryEligibility({
          lat: resolved.lat,
          lng: resolved.lng,
          subtotal: cartSubtotal,
          fulfillmentType: "DELIVERY",
          config: deliveryConfig,
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        user,
        addresses,
        deliveryConfig,
        initialAddressId: activeAddress?.id ?? null,
        initialDeliveryQuote,
        cartSubtotal,
      },
    });
  } catch (error) {
    console.error("[CHECKOUT_INIT]", error);
    return NextResponse.json(
      { success: false, error: "Failed to initialize checkout" },
      { status: 500 }
    );
  }
}
