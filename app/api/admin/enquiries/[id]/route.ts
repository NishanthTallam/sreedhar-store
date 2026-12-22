import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";
import { enquiryStatusUpdateSchema } from "@/lib/enquiries";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionUser();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if ((session.user as Record<string, unknown>).role !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const body: unknown = await req.json().catch(() => ({}));
    const parsed = enquiryStatusUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid enquiry status" },
        { status: 400 }
      );
    }

    const existing = await prisma.contactEnquiry.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Enquiry not found" },
        { status: 404 }
      );
    }

    const updated = await prisma.contactEnquiry.update({
      where: { id },
      data: { status: parsed.data.status },
    });

    await writeAuditLog({
      userId: session.user.id,
      action: "ENQUIRY_STATUS_UPDATED",
      entityType: "ContactEnquiry",
      entityId: id,
      metadata: {
        oldStatus: existing.status,
        newStatus: parsed.data.status,
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("[ADMIN_ENQUIRY_PATCH]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update enquiry status" },
      { status: 500 }
    );
  }
}
