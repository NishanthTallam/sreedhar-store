import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const subscribeSchema = z.object({
  endpoint: z
    .string()
    .url()
    .refine((value) => value.startsWith("https://"), {
      message: "Push subscription endpoint must use HTTPS.",
    }),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const [count, pref] = await Promise.all([
      prisma.pushSubscription.count({ where: { userId: session.user.id } }),
      prisma.notificationPreference.findUnique({
        where: { userId: session.user.id },
        select: { push: true },
      }),
    ]);

    return NextResponse.json({
      success: true,
      subscribed: count > 0,
      count,
      pushEnabled: Boolean(pref?.push),
    });
  } catch (error) {
    console.error("[PUSH_SUBSCRIBE_GET]", error);
    return NextResponse.json(
      { success: false, error: "Failed to check push notification status" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body: unknown = await req.json();
    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid push subscription payload" },
        { status: 400 }
      );
    }

    const reqHeaders = await headers();
    const userAgent = reqHeaders.get("user-agent") || null;

    await prisma.$transaction([
      prisma.pushSubscription.upsert({
        where: { endpoint: parsed.data.endpoint },
        create: {
          userId: session.user.id,
          endpoint: parsed.data.endpoint,
          p256dh: parsed.data.keys.p256dh,
          auth: parsed.data.keys.auth,
          userAgent,
        },
        update: {
          userId: session.user.id,
          p256dh: parsed.data.keys.p256dh,
          auth: parsed.data.keys.auth,
          userAgent,
        },
      }),
      prisma.notificationPreference.upsert({
        where: { userId: session.user.id },
        create: {
          userId: session.user.id,
          push: true,
        },
        update: {
          push: true,
        },
      }),
    ]);

    return NextResponse.json({ success: true, subscribed: true });
  } catch (error) {
    console.error("[PUSH_SUBSCRIBE_POST]", error);
    return NextResponse.json(
      { success: false, error: "Failed to save push subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body: unknown = await req.json();
    const parsed = unsubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid unsubscribe payload" },
        { status: 400 }
      );
    }

    await prisma.pushSubscription.deleteMany({
      where: {
        endpoint: parsed.data.endpoint,
        userId: session.user.id,
      },
    });

    const remainingCount = await prisma.pushSubscription.count({
      where: { userId: session.user.id },
    });

    if (remainingCount === 0) {
      await prisma.notificationPreference.updateMany({
        where: { userId: session.user.id },
        data: { push: false },
      });
    }

    return NextResponse.json({
      success: true,
      subscribed: remainingCount > 0,
      remainingCount,
    });
  } catch (error) {
    console.error("[PUSH_SUBSCRIBE_DELETE]", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove push subscription" },
      { status: 500 }
    );
  }
}
