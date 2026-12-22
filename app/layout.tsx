import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#16a34a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: "Sreedhar Store — Fresh Groceries Delivered Locally",
    template: "%s | Sreedhar Store",
  },
  description:
    "Order fresh groceries, household essentials, and daily needs online. Fast local delivery with cash on delivery. Browse by category, apply coupons, and track your orders.",
  keywords: [
    "general store",
    "grocery delivery",
    "local delivery",
    "fresh groceries",
    "online store",
    "cash on delivery",
  ],
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sreedhar Store",
  },
  formatDetection: {
    telephone: false,
  },
};

import { BottomTabBar } from "@/components/layout/BottomTabBar";
import { Toaster } from "@/components/ui/Toaster";

import { QueryProvider } from "@/components/providers/QueryProvider";
import { CartProvider } from "@/components/providers/CartProvider";
import { NotificationProvider } from "@/components/providers/NotificationProvider";
import { WishlistProvider } from "@/components/providers/WishlistProvider";
import { LocationProvider } from "@/components/providers/LocationProvider";
import { LocationModal } from "@/components/location/LocationModal";
import { PwaRegister } from "@/components/pwa/PwaRegister";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full flex flex-col antialiased">
        <QueryProvider>
          <NotificationProvider>
            <WishlistProvider>
              <CartProvider>
                <LocationProvider>
                  {children}
                  <BottomTabBar />
                  <InstallPrompt />
                  <LocationModal />
                  <PwaRegister />
                  <Toaster />
                </LocationProvider>
              </CartProvider>
            </WishlistProvider>
          </NotificationProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
