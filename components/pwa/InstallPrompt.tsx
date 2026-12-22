"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Download, X, Share } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "sreedhar_pwa_install_dismissed_until";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Don't show if already running as installed standalone app
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    if (isStandalone) return;

    // Respect recent dismissal
    try {
      const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) || "0");
      if (dismissedUntil > Date.now()) return;
    } catch {
      // Ignore storage errors
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    // Subtle iOS Safari hint (no native beforeinstallprompt on Safari)
    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
    if (isIos && isSafari) {
      const timer = window.setTimeout(() => {
        setShowIosHint(true);
        setDismissed(false);
      }, 3000);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setShowIosHint(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + SEVEN_DAYS_MS));
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
      setDismissed(true);
    }
  };

  if (dismissed || (!deferredPrompt && !showIosHint)) {
    return null;
  }

  return (
    <div className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md md:bottom-5 md:left-auto md:right-5">
      <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-3 shadow-lg">
        <Image
          src="/icons/icon-192.png"
          alt="Sreedhar Store"
          width={40}
          height={40}
          className="h-10 w-10 shrink-0 rounded-xl border border-neutral-100 object-contain"
        />

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-neutral-900">
            Install Sreedhar Store
          </p>
          {showIosHint ? (
            <p className="text-[11px] leading-snug text-neutral-600">
              Tap <Share className="inline h-3 w-3 text-brand-600" /> then{" "}
              <span className="font-semibold">Add to Home Screen</span>
            </p>
          ) : (
            <p className="truncate text-[11px] text-neutral-500">
              Faster shopping right from your home screen
            </p>
          )}
        </div>

        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstall}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </button>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="shrink-0 rounded-lg p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
