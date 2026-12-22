import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";
import { sendEnquiryReplyEmail } from "@/lib/mailer";
import { enquiryReplySchema } from "@/lib/enquiries";

export async function POST(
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
    const parsed = enquiryReplySchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid reply payload";
      return NextResponse.json(
        { success: false, error: firstIssue },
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

    const nextStatus = parsed.data.status ?? "REPLIED";
    const repliedBy = session.user.email || session.user.id;
    const repliedAt = new Date();

    const updated = await prisma.contactEnquiry.update({
      where: { id },
      data: {
        adminReply: parsed.data.reply,
        repliedAt,
        repliedBy,
        status: nextStatus,
      },
    });

    // Send email safely — DB save remains intact even if SMTP fails
    let emailSent = false;
    let emailError: string | undefined;
    try {
      const safeHeaderSubject = existing.subject.replace(/[\r\n]+/g, " ").trim();
      const mailResult = await sendEnquiryReplyEmail({
        to: existing.email,
        name: existing.name,
        subject: safeHeaderSubject,
        originalMessage: existing.message,
        adminReply: parsed.data.reply,
      });
      emailSent = Boolean(mailResult.success);
      if (!emailSent) {
        emailError = "Reply saved, but email delivery failed. You can contact the customer directly.";
      }
    } catch (err) {
      console.error("[ADMIN_ENQUIRY_REPLY_MAIL]", err);
      emailSent = false;
      emailError = "Reply saved, but email delivery failed. You can contact the customer directly.";
    }

    await writeAuditLog({
      userId: session.user.id,
      action: "ENQUIRY_REPLIED",
      entityType: "ContactEnquiry",
      entityId: id,
      metadata: {
        oldStatus: existing.status,
        newStatus: nextStatus,
        repliedBy,
        emailSent,
      },
    });

    return NextResponse.json({
      success: true,
      data: updated,
      emailSent,
      ...(emailError ? { emailError } : {}),
    });
  } catch (error) {
    console.error("[ADMIN_ENQUIRY_REPLY_POST]", error);
    return NextResponse.json(
      { success: false, error: "Failed to save enquiry reply" },
      { status: 500 }
    );
  }
}
