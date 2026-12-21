import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getStoreDeliveryConfig } from "@/lib/maps";

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const [user, addresses, deliveryConfig] = await Promise.all([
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
    ]);

    return NextResponse.json({
      success: true,
      data: { user, addresses, deliveryConfig },
    });
  } catch (error) {
    console.error("[CHECKOUT_INIT]", error);
    return NextResponse.json(
      { success: false, error: "Failed to initialize checkout" },
      { status: 500 }
    );
  }
}
