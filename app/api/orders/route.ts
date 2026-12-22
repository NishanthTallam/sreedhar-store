import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { calculateDiscount } from "@/lib/coupons";
import { sendMail } from "@/lib/mailer";
import { generateOrderConfirmationEmail } from "@/emails/order-confirmation";
import { pusherServer } from "@/lib/pusher";
import { sendPushToAdmins, sendPushToUser } from "@/lib/push";
import { evaluateDeliveryEligibility, geocodeAddressOnServer } from "@/lib/maps";

export async function POST(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    // Intentionally ignore any client-submitted deliveryCharge, deliveryDistanceKm, or totalAmount
    const addressId = typeof body.addressId === "string" && body.addressId.trim() ? body.addressId.trim() : null;
    const paymentMethod = typeof body.paymentMethod === "string" ? body.paymentMethod : "COD";
    const fulfillmentType: "DELIVERY" | "PICKUP" =
      body.fulfillmentType === "PICKUP" ? "PICKUP" : "DELIVERY";

    const cart = await prisma.cart.findUnique({
      where: { userId: session.user.id },
      include: {
        items: { include: { variant: { include: { product: true } } } },
        coupon: true,
      },
    });

    if (!cart || cart.items.length === 0) {
      return NextResponse.json({ success: false, error: "Cart is empty" }, { status: 400 });
    }

    // Calculate authoritative subtotal server-side
    const subtotal = cart.items.reduce(
      (sum, item) => sum + Number(item.variant.price) * item.quantity,
      0
    );

    let address = null;
    if (addressId) {
      address = await prisma.address.findUnique({
        where: { id: addressId, userId: session.user.id },
      });
      if (!address) {
        return NextResponse.json({ success: false, error: "Invalid address" }, { status: 400 });
      }
    }

    let verifiedLat: number | null = null;
    let verifiedLng: number | null = null;

    if (fulfillmentType === "DELIVERY") {
      if (!address) {
        return NextResponse.json(
          { success: false, error: "Please select a delivery address for home delivery." },
          { status: 400 }
        );
      }

      if (typeof address.latitude === "number" && typeof address.longitude === "number") {
        verifiedLat = address.latitude;
        verifiedLng = address.longitude;
      } else {
        // Attempt server-side geocoding for legacy addresses missing coordinates
        const query = [address.street, address.city, address.state, address.pincode, "India"]
          .filter(Boolean)
          .join(", ");
        const geoResults = await geocodeAddressOnServer(query);
        if (geoResults[0]) {
          verifiedLat = geoResults[0].lat;
          verifiedLng = geoResults[0].lng;
          await prisma.address
            .update({
              where: { id: address.id },
              data: {
                latitude: verifiedLat,
                longitude: verifiedLng,
                formattedAddress: address.formattedAddress || geoResults[0].formattedAddress,
              },
            })
            .catch(() => {});
        }
      }
    }

    // ALWAYS verify delivery eligibility, road distance & charges on the server
    const deliveryQuote = await evaluateDeliveryEligibility({
      lat: verifiedLat,
      lng: verifiedLng,
      subtotal,
      fulfillmentType,
    });

    if (!deliveryQuote.eligible) {
      return NextResponse.json(
        {
          success: false,
          error: deliveryQuote.message,
          errorCode: deliveryQuote.errorCode,
          deliveryQuote,
        },
        { status: 400 }
      );
    }

    const deliveryCharge = deliveryQuote.deliveryCharge;
    let discountAmount = 0;

    if (cart.coupon) {
      discountAmount = calculateDiscount(cart.coupon, subtotal);
    }

    const totalAmount = Math.max(0, subtotal + deliveryCharge - discountAmount);

    // Use Prisma transaction for order placement
    const order = await prisma.$transaction(
      async (tx) => {
        // 1. Check stock
        for (const item of cart.items) {
          if (item.variant.stock < item.quantity) {
            throw new Error(
              `Insufficient stock for ${item.variant.product.name} (${item.variant.label})`
            );
          }
        }

        // 2. Create Order with verified delivery metadata
        const newOrder = await tx.order.create({
          data: {
            orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
            userId: session.user.id,
            addressId: fulfillmentType === "DELIVERY" ? address!.id : address?.id ?? null,
            fulfillmentType,
            subtotal,
            deliveryCharge,
            deliveryDistanceKm: deliveryQuote.distanceKm,
            deliveryDurationMin: deliveryQuote.durationMin,
            deliveryLatitude: fulfillmentType === "DELIVERY" ? verifiedLat : null,
            deliveryLongitude: fulfillmentType === "DELIVERY" ? verifiedLng : null,
            deliveryRouteSource: deliveryQuote.routeSource,
            couponId: cart.couponId,
            discountAmount,
            totalAmount,
            paymentMethod,
            items: {
              create: cart.items.map((item) => ({
                variantId: item.variantId,
                quantity: item.quantity,
                priceAtOrder: item.variant.price,
              })),
            },
            statusHistory: {
              create: { status: "PLACED" },
            },
          },
          include: {
            items: { include: { variant: { include: { product: true } } } },
            user: true,
          },
        });

        // 3. Decrement Stock and write StockHistory
        for (const item of cart.items) {
          await tx.variant.update({
            where: { id: item.variantId },
            data: { stock: { decrement: item.quantity } },
          });

          await tx.stockHistory.create({
            data: {
              variantId: item.variantId,
              change: -item.quantity,
              reason: `Order placed (${newOrder.orderNumber})`,
            },
          });
        }

        // 4. Update coupon usage
        if (cart.couponId) {
          await tx.coupon.update({
            where: { id: cart.couponId },
            data: { usedCount: { increment: 1 } },
          });
        }

        // 5. Clear Cart
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        await tx.cart.update({ where: { id: cart.id }, data: { couponId: null } });

        return newOrder;
      },
      {
        maxWait: 5000,
        timeout: 20000,
      }
    );

    // 6. Send Email Notification (Async)
    const emailHtml = generateOrderConfirmationEmail(
      order.orderNumber,
      order.user.name,
      order.items.map((i) => ({
        name: i.variant.product.name,
        variantLabel: i.variant.label,
        quantity: i.quantity,
        price: Number(i.priceAtOrder) * i.quantity,
      })),
      Number(order.totalAmount)
    );

    await sendMail({
      to: order.user.email,
      subject: `Order Placed: ${order.orderNumber}`,
      html: emailHtml,
    }).catch(console.error);

    // 7. Write Notification record
    await prisma.notification.create({
      data: {
        userId: session.user.id,
        category: "ORDERS",
        title: "Order Placed successfully",
        body:
          fulfillmentType === "PICKUP"
            ? `Your store pickup order ${order.orderNumber} has been placed.`
            : `Your order ${order.orderNumber} has been placed. We'll update you when it ships!`,
      },
    });

    // 8. Fire Real-time Events
    try {
      await Promise.all([
        pusherServer.trigger("private-admin", "new_order", {
          orderId: order.id,
          orderNumber: order.orderNumber,
        }),
        pusherServer.trigger(`private-user-${session.user.id}`, "cart_updated", {}),
        pusherServer.trigger(`private-user-${session.user.id}`, "notification", {
          title: "Order Placed successfully",
        }),
        ...order.items.map((item) =>
          pusherServer.trigger("store-public", "stock_updated", {
            variantId: item.variantId,
          })
        ),
      ]);
    } catch (e) {
      console.error("[Pusher Order Post Error]", e);
    }

    // 9. Send Web Push Notifications (non-blocking)
    const fulfillmentLabel = fulfillmentType === "PICKUP" ? "Store Pickup" : "Home Delivery";
    void Promise.allSettled([
      sendPushToUser(session.user.id, {
        title: "Order Placed Successfully",
        body:
          fulfillmentType === "PICKUP"
            ? `Your store pickup order ${order.orderNumber} (₹${Number(order.totalAmount).toFixed(0)}) has been placed.`
            : `Your order ${order.orderNumber} (₹${Number(order.totalAmount).toFixed(0)}) has been placed.`,
        url: `/account/orders/${order.id}`,
        tag: `order-${order.orderNumber}`,
      }),
      sendPushToAdmins({
        title: `New Order: ${order.orderNumber}`,
        body: `${order.user.name || "Customer"} · ₹${Number(order.totalAmount).toFixed(0)} · ${fulfillmentLabel}`,
        url: `/admin/orders/${order.id}`,
        tag: `admin-new-order-${order.orderNumber}`,
      }),
    ]).catch((err) => console.error("[PUSH_ORDER_POST]", err));

    return NextResponse.json(
      {
        success: true,
        data: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          fulfillmentType: order.fulfillmentType,
          deliveryDistanceKm:
            order.deliveryDistanceKm !== null ? Number(order.deliveryDistanceKm) : null,
          deliveryCharge: Number(order.deliveryCharge),
          totalAmount: Number(order.totalAmount),
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("[ORDERS_POST]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to place order" },
      { status: 500 }
    );
  }
}
