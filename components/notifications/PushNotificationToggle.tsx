"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";

interface PushNotificationToggleProps {
  title?: string;
  description?: string;
  enableLabel?: string;
  disableLabel?: string;
}

type PushStatus =
  | "checking"
  | "unsupported"
  | "ios-install-required"
  | "denied"
  | "unsubscribed"
  | "subscribed";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function isIosSafariWithoutInstall(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}

export function PushNotificationToggle({
  title = "Push Notifications",
  description = "Get instant alerts on this device even when the browser is closed.",
  enableLabel = "Enable Push Alerts",
  disableLabel = "Disable",
}: PushNotificationToggleProps) {
  const [status, setStatus] = useState<PushStatus>("checking");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    let active = true;

    async function checkStatus() {
      if (isIosSafariWithoutInstall()) {
        if (active) setStatus("ios-install-required");
        return;
      }

      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (active) setStatus("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        if (active) setStatus("denied");
        return;
      }

      try {
        const registration =
          (await navigator.serviceWorker.getRegistration("/")) ||
          (await navigator.serviceWorker.getRegistration());
        const existingSub = registration ? await registration.pushManager.getSubscription() : null;
        if (active) {
          setStatus(existingSub ? "subscribed" : "unsubscribed");
        }
      } catch {
        if (active) setStatus("unsubscribed");
      }
    }

    void checkStatus();

    return () => {
      active = false;
    };
  }, []);

  const handleEnable = async () => {
    setBusy(true);
    setFeedback(null);

    try {
      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!publicKey) {
        setFeedback({
          type: "error",
          text: "Push notifications are not configured yet (missing VAPID public key).",
        });
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setStatus("denied");
        setFeedback({
          type: "error",
          text: "Notifications are blocked in your browser settings. Please allow them to enable alerts.",
        });
        return;
      }

      if (permission !== "granted") {
        setFeedback({
          type: "error",
          text: "Notification permission was not granted.",
        });
        return;
      }

      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const registration = await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to save push subscription.");
      }

      setStatus("subscribed");
      setFeedback({ type: "success", text: "Push notifications enabled on this device." });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not enable push notifications.";
      setFeedback({ type: "error", text: message });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setFeedback(null);

    try {
      const registration =
        (await navigator.serviceWorker.getRegistration("/")) ||
        (await navigator.serviceWorker.getRegistration());
      const subscription = registration ? await registration.pushManager.getSubscription() : null;

      if (subscription) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => {});

        await subscription.unsubscribe();
      }

      setStatus("unsubscribed");
      setFeedback({ type: "success", text: "Push notifications disabled for this device." });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not disable push notifications.";
      setFeedback({ type: "error", text: message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              status === "subscribed"
                ? "bg-green-100 text-green-700"
                : "bg-neutral-100 text-neutral-600"
            }`}
          >
            {status === "subscribed" ? (
              <Bell className="h-5 w-5" />
            ) : (
              <BellOff className="h-5 w-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
              {status === "subscribed" && (
                <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700">
                  Active
                </span>
              )}
              {status === "denied" && (
                <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
                  Blocked
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-neutral-500 mt-0.5">{description}</p>

            {status === "ios-install-required" && (
              <p className="text-xs text-amber-700 mt-2">
                On iPhone/iPad (iOS 16.4+), tap Share &rarr; Add to Home Screen first, then open
                the app from your Home Screen to enable push alerts.
              </p>
            )}
            {status === "unsupported" && (
              <p className="text-xs text-neutral-500 mt-2">
                This browser does not support Web Push notifications.
              </p>
            )}
            {status === "denied" && (
              <p className="text-xs text-red-600 mt-2">
                Notifications are blocked. Open your browser site settings and allow Notifications
                for this site.
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0">
          {status === "checking" && (
            <span className="inline-flex items-center gap-2 text-xs text-neutral-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking...
            </span>
          )}
          {status === "unsubscribed" && (
            <button
              type="button"
              onClick={handleEnable}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
              {busy ? "Enabling..." : enableLabel}
            </button>
          )}
          {status === "subscribed" && (
            <button
              type="button"
              onClick={handleDisable}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellOff className="h-4 w-4" />}
              {busy ? "Disabling..." : disableLabel}
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <p
          className={`mt-3 text-xs font-medium ${
            feedback.type === "success" ? "text-green-700" : "text-red-600"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
