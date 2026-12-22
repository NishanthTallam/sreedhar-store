import { prisma } from "@/lib/prisma";
import { extractOrderNumber } from "@/lib/enquiries";
import { EnquiriesClient, type SerializedEnquiry } from "./EnquiriesClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Contact Enquiries | Admin",
};

export default async function AdminEnquiriesPage() {
  const rawEnquiries = await prisma.contactEnquiry.findMany({
    orderBy: { createdAt: "desc" },
  });

  // Look up real order IDs for any ORD-xxxxxx mentioned in Subject or Message
  const orderNumbers = Array.from(
    new Set(
      rawEnquiries
        .map((e) => extractOrderNumber(`${e.subject} ${e.message}`))
        .filter((v): v is string => Boolean(v))
    )
  );

  const matchingOrders =
    orderNumbers.length > 0
      ? await prisma.order.findMany({
          where: { orderNumber: { in: orderNumbers } },
          select: { id: true, orderNumber: true },
        })
      : [];

  const orderIdByNumber = new Map(matchingOrders.map((o) => [o.orderNumber.toUpperCase(), o.id]));

  const enquiries: SerializedEnquiry[] = rawEnquiries.map((e) => {
    const orderNumber = extractOrderNumber(`${e.subject} ${e.message}`);
    return {
      id: e.id,
      name: e.name,
      email: e.email,
      phone: e.phone,
      subject: e.subject,
      message: e.message,
      status: e.status,
      adminReply: e.adminReply,
      repliedAt: e.repliedAt ? e.repliedAt.toISOString() : null,
      repliedBy: e.repliedBy,
      createdAt: e.createdAt.toISOString(),
      orderNumber,
      orderId: orderNumber ? orderIdByNumber.get(orderNumber) ?? null : null,
    };
  });

  return <EnquiriesClient initialEnquiries={enquiries} />;
}
