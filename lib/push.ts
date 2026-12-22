import * as webpush from "web-push";
import { prisma } from "@/lib/prisma";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

let vapidConfigured = false;
let vapidWarningLogged = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@sreedharstore.com";

  if (!publicKey || !privateKey) {
    if (!vapidWarningLogged) {
      vapidWarningLogged = true;
      console.warn(
        "[PUSH] VAPID keys are missing (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY). Web push disabled."
      );
    }
    return false;
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

function getErrorStatusCode(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const code = (error as { statusCode?: unknown }).statusCode;
    return typeof code === "number" ? code : undefined;
  }
  return undefined;
}

async function sendPushToSubscriptions(
  subscriptions: PushSubscriptionRecord[],
  payload: PushPayload
): Promise<{ sent: number; removed: number; failed: number }> {
  if (!ensureVapidConfigured() || subscriptions.length === 0) {
    return { sent: 0, removed: 0, failed: 0 };
  }

  const serializedPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/",
    tag: payload.tag,
  });

  const expiredIds: string[] = [];
  let sent = 0;
  let failed = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          serializedPayload,
          { TTL: 60 * 60 * 24 }
        );
        sent += 1;
      } catch (error) {
        const statusCode = getErrorStatusCode(error);
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        } else {
          failed += 1;
          console.error("[PUSH] Delivery failed:", statusCode ?? error);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await prisma.pushSubscription
      .deleteMany({
        where: { id: { in: expiredIds } },
      })
      .catch((err) => console.error("[PUSH] Failed to clean expired subscriptions:", err));
  }

  return { sent, removed: expiredIds.length, failed };
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
  options: { respectPreference?: boolean } = {}
): Promise<{ sent: number; removed: number; failed: number }> {
  const respectPreference = options.respectPreference ?? true;

  if (respectPreference) {
    const pref = await prisma.notificationPreference.findUnique({
      where: { userId },
      select: { push: true },
    });
    if (pref && !pref.push) {
      return { sent: 0, removed: 0, failed: 0 };
    }
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });

  return sendPushToSubscriptions(subscriptions, payload);
}

export async function sendPushToAdmins(
  payload: PushPayload
): Promise<{ sent: number; removed: number; failed: number }> {
  const subscriptions = await prisma.pushSubscription.findMany({
    where: {
      user: {
        role: "ADMIN",
        isBlocked: false,
        OR: [
          { notificationPrefs: { is: null } },
          { notificationPrefs: { is: { push: true } } },
        ],
      },
    },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });

  return sendPushToSubscriptions(subscriptions, payload);
}

export async function sendPushToUsers(
  userIds: string[],
  payload: PushPayload,
  options: { respectPreference?: boolean } = {}
): Promise<{ sent: number; removed: number; failed: number }> {
  if (userIds.length === 0) {
    return { sent: 0, removed: 0, failed: 0 };
  }

  const respectPreference = options.respectPreference ?? true;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: {
      userId: { in: userIds },
      ...(respectPreference
        ? {
            user: {
              OR: [
                { notificationPrefs: { is: null } },
                { notificationPrefs: { is: { push: true } } },
              ],
            },
          }
        : {}),
    },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });

  return sendPushToSubscriptions(subscriptions, payload);
}
