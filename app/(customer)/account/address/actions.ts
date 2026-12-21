"use server";

import { requireAuth } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function deleteAddress(id: string) {
  try {
    const session = await requireAuth();
    
    // Ensure the address belongs to the user
    await prisma.address.delete({
      where: {
        id,
        userId: session.user.id
      }
    });
    
    revalidatePath("/account/address");
    return { success: true };
  } catch (error: any) {
    console.error("Failed to delete address", error);
    return { success: false, error: "Failed to delete address" };
  }
}

export async function addAddress(formData: FormData) {
  try {
    const session = await requireAuth();

    // Check if this is the user's first address — if so, make it the default
    const existingCount = await prisma.address.count({
      where: { userId: session.user.id },
    });
    const isDefault = existingCount === 0;

    const rawLat = formData.get("latitude");
    const rawLng = formData.get("longitude");
    const latitude = rawLat ? Number(rawLat) : null;
    const longitude = rawLng ? Number(rawLng) : null;
    const formattedAddress = (formData.get("formattedAddress") as string) || null;

    await prisma.address.create({
      data: {
        userId: session.user.id,
        fullName: formData.get("fullName") as string,
        mobile: formData.get("mobile") as string,
        houseNo: formData.get("houseNo") as string,
        street: formData.get("street") as string,
        landmark: (formData.get("landmark") as string) || null,
        city: formData.get("city") as string,
        state: formData.get("state") as string,
        pincode: formData.get("pincode") as string,
        type: (formData.get("type") as "HOME" | "WORK" | "OTHER") || "HOME",
        latitude: latitude !== null && Number.isFinite(latitude) ? latitude : null,
        longitude: longitude !== null && Number.isFinite(longitude) ? longitude : null,
        formattedAddress,
        isDefault,
      }
    });

    revalidatePath("/account/address");
    return { success: true };
  } catch (error: any) {
    console.error("Failed to add address", error);
    return { success: false, error: error?.message || "Failed to add address" };
  }
}

export async function updateAddress(formData: FormData) {
  try {
    const session = await requireAuth();
    const id = formData.get("id") as string;

    const rawLat = formData.get("latitude");
    const rawLng = formData.get("longitude");
    const latitude = rawLat ? Number(rawLat) : undefined;
    const longitude = rawLng ? Number(rawLng) : undefined;
    const formattedAddress = formData.get("formattedAddress");

    await prisma.address.update({
      where: {
        id,
        userId: session.user.id
      },
      data: {
        fullName: formData.get("fullName") as string,
        mobile: formData.get("mobile") as string,
        houseNo: formData.get("houseNo") as string,
        street: formData.get("street") as string,
        landmark: (formData.get("landmark") as string) || null,
        city: formData.get("city") as string,
        state: formData.get("state") as string,
        pincode: formData.get("pincode") as string,
        type: (formData.get("type") as "HOME" | "WORK" | "OTHER") || "HOME",
        ...(latitude !== undefined && Number.isFinite(latitude) ? { latitude } : {}),
        ...(longitude !== undefined && Number.isFinite(longitude) ? { longitude } : {}),
        ...(typeof formattedAddress === "string" && formattedAddress ? { formattedAddress } : {}),
      }
    });

    revalidatePath("/account/address");
    return { success: true };
  } catch (error: any) {
    console.error("Failed to update address", error);
    return { success: false, error: "Failed to update address" };
  }
}
