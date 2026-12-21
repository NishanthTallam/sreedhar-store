import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/rbac";
import { format } from "date-fns";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const order = await prisma.order.findUnique({
      where: { id: (await context.params).id },
      include: {
        user: true,
        address: true,
        items: {
          include: {
            variant: {
              include: {
                product: true
              }
            }
          }
        }
      }
    });

    if (!order) {
      return new NextResponse("Order not found", { status: 404 });
    }

    if ((session.user as any).role !== "ADMIN" && order.userId !== session.user.id) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    const storeName = "Sreedhar Store";
    const storeAddress = "Bukkapatnam, Puttaparthi, Andhra Pradesh";
    const storePhone = "+91 7989102722";
    const storeEmail = "tallamnishanth@gmail.com";

    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Invoice - ${order.orderNumber}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; color: #333; margin: 0; padding: 40px; }
          .invoice-container { max-width: 800px; margin: 0 auto; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; padding-bottom: 20px; border-bottom: 1px solid #eee; }
          .store-info h1 { margin: 0 0 10px 0; font-size: 24px; color: #111; }
          .store-info p { margin: 0 0 5px 0; color: #666; font-size: 14px; }
          .invoice-details { text-align: right; }
          .invoice-details h2 { margin: 0 0 10px 0; font-size: 20px; color: #111; }
          .invoice-details p { margin: 0 0 5px 0; color: #666; font-size: 14px; }
          .billing-info { display: flex; justify-content: space-between; margin-bottom: 40px; }
          .billing-box { width: 45%; }
          .billing-box h3 { font-size: 14px; text-transform: uppercase; color: #888; letter-spacing: 1px; margin-bottom: 10px; }
          .billing-box p { margin: 0 0 5px 0; font-size: 14px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
          th { background: #f9fafb; text-align: left; padding: 12px; font-size: 12px; text-transform: uppercase; color: #6b7280; letter-spacing: 0.5px; border-bottom: 1px solid #e5e7eb; }
          td { padding: 16px 12px; border-bottom: 1px solid #e5e7eb; font-size: 14px; color: #111; }
          .totals { width: 300px; margin-left: auto; }
          .total-row { display: flex; justify-content: space-between; padding: 10px 0; font-size: 14px; color: #4b5563; }
          .total-row.grand-total { border-top: 2px solid #e5e7eb; margin-top: 10px; padding-top: 15px; font-weight: bold; font-size: 16px; color: #111; }
          .print-btn { display: block; margin: 40px auto; padding: 10px 20px; background: #2563eb; color: white; border: none; border-radius: 6px; font-size: 16px; cursor: pointer; }
          .watermark { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); opacity: 0.04; pointer-events: none; z-index: -1; width: 70%; max-width: 600px; filter: grayscale(100%); }
          @media print {
            .print-btn { display: none; }
            body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <img src="/Sreedhar-store.svg" class="watermark" alt="" />
        <div class="invoice-container">
          <div class="header">
            <div class="store-info">
              <h1>${storeName}</h1>
              <p>${storeAddress}</p>
              <p>Email: ${storeEmail}</p>
              <p>Phone: ${storePhone}</p>
            </div>
            <div class="invoice-details">
              <h2>INVOICE</h2>
              <p><strong>Order #:</strong> ${order.orderNumber}</p>
              <p><strong>Date:</strong> ${format(new Date(order.createdAt), "MMM d, yyyy")}</p>
              <p><strong>Status:</strong> ${order.status}</p>
            </div>
          </div>
          
          <div class="billing-info">
            <div class="billing-box">
              <h3>Billed To</h3>
              <p><strong>${order.user.name}</strong></p>
              <p>${order.user.email}</p>
            </div>
            <div class="billing-box">
              <h3>${order.fulfillmentType === "PICKUP" ? "Store Pickup" : "Shipped To"}</h3>
              ${order.address ? `
                <p><strong>${order.address.fullName}</strong></p>
                <p>${order.address.houseNo}, ${order.address.street}</p>
                ${order.address.landmark ? `<p>${order.address.landmark}</p>` : ''}
                <p>${order.address.city}, ${order.address.state} ${order.address.pincode}</p>
                <p>Phone: ${order.address.mobile}</p>
              ` : `
                <p><strong>${order.user.name}</strong></p>
                <p>Store Pickup at ${storeAddress}</p>
              `}
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Variant</th>
                <th>Qty</th>
                <th style="text-align: right">Price</th>
                <th style="text-align: right">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${order.items.map(item => `
                <tr>
                  <td>
                    <strong>${item.variant.product.name}</strong>
                  </td>
                  <td>${item.variant.label}</td>
                  <td>${item.quantity}</td>
                  <td style="text-align: right">₹${item.priceAtOrder.toString()}</td>
                  <td style="text-align: right">₹${(Number(item.priceAtOrder) * item.quantity).toFixed(2)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="totals">
            <div class="total-row">
              <span>Subtotal:</span>
              <span>₹${order.subtotal.toString()}</span>
            </div>
            ${order.discountAmount && Number(order.discountAmount) > 0 ? `
            <div class="total-row" style="color: #16a34a;">
              <span>Discount:</span>
              <span>-₹${order.discountAmount.toString()}</span>
            </div>` : ''}
            <div class="total-row">
              <span>Delivery Charge:</span>
              <span>${Number(order.deliveryCharge) === 0 ? 'Free' : `₹${order.deliveryCharge.toString()}`}</span>
            </div>
            <div class="total-row grand-total">
              <span>Total Amount:</span>
              <span>₹${order.totalAmount.toString()}</span>
            </div>
            <div class="total-row">
              <span>Payment Method:</span>
              <span>${order.paymentMethod}</span>
            </div>
          </div>

          <div style="margin-top: 60px; display: flex; justify-content: space-between; align-items: flex-end;">
            <div>
              <p style="color: #666; font-size: 14px;">Thank you for shopping with Sreedhar Store</p>
            </div>
            <div style="text-align: center;">
              <img src="/sign.png" alt="Signature" style="height: 60px; display: block; margin: 0 auto 5px;" />
              <div style="border-top: 1px solid #111; width: 200px; padding-top: 5px;"></div>
              <p style="color: #111; font-size: 14px; font-weight: bold; margin: 0;">Authorized Signature</p>
            </div>
          </div>

          <button class="print-btn" onclick="window.print()">Print Invoice</button>
        </div>
      </body>
      </html>
    `;

    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html",
      },
    });
  } catch (error) {
    console.error("[InvoiceError]", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}