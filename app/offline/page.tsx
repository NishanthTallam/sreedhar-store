"use client";

import Image from "next/image";
import Link from "next/link";
import { WifiOff, RefreshCw } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-6 text-center">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <div className="mx-auto mb-5 flex items-center justify-center gap-2.5">
          <Image
            src="/sreedhar-logo-color.png"
            alt="Sreedhar Store"
            width={44}
            height={40}
            className="h-10 w-auto object-contain"
          />
          <span className="text-xl font-bold text-brand-700">Sreedhar Store</span>
        </div>

        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <WifiOff className="h-7 w-7" />
        </div>

        <h1 className="text-xl font-bold text-neutral-900">You&apos;re offline</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Please check your internet connection and try again to browse products and place orders.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
          <Link
            prefetch={false}
            href="/"
            className="inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}
