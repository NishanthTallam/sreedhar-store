import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { z } from "zod";
import { resolveAddressCoordinates } from "@/lib/maps";
import { isValidCoords } from "@/lib/delivery";

const addressCreateSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  mobile: z.string().trim().min(6).max(20),
  houseNo: z.string().trim().max(120).optional().default(""),
  street: z.string().trim().min(1).max(300),
  landmark: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  pincode: z.string().trim().min(4).max(12),
  type: z.enum(["HOME", "WORK", "OTHER"]).optional().default("HOME"),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  formattedAddress: z.string().trim().max(500).nullable().optional(),
  isDefault: z.boolean().optional(),
});

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const addresses = await prisma.address.findMany({
      where: { userId: session.user.id },
      orderBy: [{ isDefault: "desc" }],
    });

    return NextResponse.json({ success: true, data: addresses });
  } catch (error) {
    console.error("[ADDRESS_GET]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch addresses" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = addressCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Please fill in all required address fields", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const existingAddresses = await prisma.address.count({ where: { userId: session.user.id } });
    const makeDefault = existingAddresses === 0 || Boolean(data.isDefault);

    const address = await prisma.$transaction(async (tx) => {
      if (makeDefault && existingAddresses > 0) {
        await tx.address.updateMany({
          where: { userId: session.user.id, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId: session.user.id,
          fullName: data.fullName,
          mobile: data.mobile,
          houseNo: data.houseNo,
          street: data.street,
          landmark: data.landmark || null,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          type: data.type,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
          formattedAddress: data.formattedAddress ?? null,
          isDefault: makeDefault,
        },
      });
    });

    // Auto-resolve coordinates if omitted when creating a saved address
    let savedAddress = address;
    if (!isValidCoords(address.latitude, address.longitude)) {
      const resolved = await resolveAddressCoordinates(address).catch(() => null);
      if (resolved) {
        savedAddress = {
          ...address,
          latitude: resolved.lat,
          longitude: resolved.lng,
          formattedAddress: resolved.formattedAddress ?? address.formattedAddress,
        };
      }
    }

    return NextResponse.json({ success: true, data: savedAddress }, { status: 201 });
  } catch (error: unknown) {
    console.error("[ADDRESS_POST]", error);
    const message = error instanceof Error ? error.message : "Failed to create address";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
